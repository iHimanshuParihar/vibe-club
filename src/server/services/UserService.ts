import type { BadgeId } from '../../shared/constants/index';
import type {
  CommunityInfo,
  CurrentUserProfile,
  HomeFeedData,
  PublicUser,
  Room,
} from '../../shared/types/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { redis } from '@devvit/web/server';
import { redisKeys } from '../repositories/redisKeys';
import {
  awardBadgeIfMissing,
  getCommunityMemberCount,
  getFavoriteRoomIds,
  getFollowingIds,
  getHistoryRoomIds,
  getPublicUser,
  getSocialActivity,
  getTopHostIds,
  getUnreadNotificationCount,
  getUserPreferredCategories,
  pushNotification,
  setFavoriteRoom,
  setFollow,
  upsertUser,
} from '../repositories/UserRepository';
import { todayKey } from '../repositories/utils';
import { getActiveRoomIds, getActiveRoomsCount, getRoomById } from '../repositories/RoomRepository';
import { listEvents } from '../repositories/EventRepository';

export const evaluateAndAwardBadges = async (
  communityId: string,
  redditUserId: string
): Promise<BadgeId[]> => {
  const profile = await getPublicUser(communityId, redditUserId);
  if (!profile) return [];

  const newlyEarned: BadgeId[] = [];
  const checks: Array<[BadgeId, boolean]> = [
    ['first_room', profile.stats.roomsHosted >= 1],
    ['great_host', profile.stats.roomsHosted >= 3],
    ['first_conversation', profile.stats.messagesSent >= 1],
    ['social_butterfly', profile.stats.roomsJoined >= 3],
    ['regular', profile.stats.daysActive >= 3],
    ['event_host', profile.stats.eventsCreated >= 1],
    ['game_champion', profile.stats.gamesPlayed >= 1],
  ];

  for (const [badgeId, qualifies] of checks) {
    if (!qualifies) continue;
    const awarded = await awardBadgeIfMissing(communityId, redditUserId, badgeId);
    if (awarded) {
      newlyEarned.push(badgeId);
      await pushNotification(communityId, redditUserId, {
        type: 'BADGE_EARNED',
        title: 'New badge unlocked! ✨',
        body: `You earned the ${badgeId.replace(/_/g, ' ')} badge.`,
        entityId: badgeId,
      });
    }
  }
  return newlyEarned;
};

export const getOrCreateCurrentUser = async (
  auth: AuthContext
): Promise<CurrentUserProfile> => {
  const base = await upsertUser({
    communityId: auth.communityId,
    redditUserId: auth.redditUserId,
    username: auth.username,
    avatarUrl: auth.avatarUrl,
    isSubredditMod: auth.isSubredditMod,
  });

  await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);

  const [favoriteRoomIds, recentRoomIds, unreadNotifications, refreshed, lastClaimDay] =
    await Promise.all([
      getFavoriteRoomIds(auth.communityId, auth.redditUserId),
      getHistoryRoomIds(auth.communityId, auth.redditUserId),
      getUnreadNotificationCount(auth.communityId, auth.redditUserId),
      getPublicUser(auth.communityId, auth.redditUserId),
      redis.hGet(redisKeys.user(auth.communityId, auth.redditUserId), 'lastDailyClaim'),
    ]);

  const user = refreshed ?? base;
  return {
    ...user,
    communityId: auth.communityId,
    subredditName: auth.subredditName,
    coins: user.coins ?? 100,
    canClaimDaily: lastClaimDay !== todayKey(),
    favoriteRoomIds,
    recentRoomIds,
    unreadNotifications,
  };
};

export const getCommunityInfo = async (
  auth: AuthContext
): Promise<CommunityInfo> => {
  const [activeRoomsCount, totalMembersSeen, events, activeGamesCount] =
    await Promise.all([
      getActiveRoomsCount(auth.communityId),
      getCommunityMemberCount(auth.communityId),
      listEvents(auth.communityId, auth.redditUserId, 30),
      redis.zCard(redisKeys.gamesActive(auth.communityId)),
    ]);

  const upcomingEventsCount = events.filter(
    (e) => e.status === 'SCHEDULED' || e.status === 'LIVE'
  ).length;

  return {
    communityId: auth.communityId,
    subredditName: auth.subredditName,
    activeRoomsCount,
    upcomingEventsCount,
    totalMembersSeen,
    activeGamesCount,
  };
};

export const toggleFollowUser = async (
  auth: AuthContext,
  targetUserId: string,
  follow: boolean
): Promise<{ isFollowing: boolean; target: PublicUser }> => {
  if (targetUserId === auth.redditUserId) {
    throw new AppError('INVALID_ACTION', 'You cannot follow yourself.', 400);
  }
  const target = await getPublicUser(auth.communityId, targetUserId);
  if (!target) {
    throw new AppError('USER_NOT_FOUND', 'User not found in this community.', 404);
  }
  await setFollow(auth.communityId, auth.redditUserId, targetUserId, follow);
  if (follow) {
    await pushNotification(auth.communityId, targetUserId, {
      type: 'FOLLOWED_YOU',
      title: 'New follower 💜',
      body: `u/${auth.username} started following you.`,
      entityId: auth.redditUserId,
    });
  }
  const updated = await getPublicUser(
    auth.communityId,
    targetUserId,
    auth.redditUserId
  );
  return {
    isFollowing: follow,
    target: updated ?? { ...target, isFollowing: follow },
  };
};

export const getFollowingProfiles = async (
  auth: AuthContext
): Promise<PublicUser[]> => {
  const ids = await getFollowingIds(auth.communityId, auth.redditUserId);
  if (ids.length === 0) return [];
  const users = await Promise.all(
    ids.map((id) => getPublicUser(auth.communityId, id, auth.redditUserId))
  );
  return users.filter((u): u is PublicUser => u !== null);
};

export const getPopularHosts = async (
  auth: AuthContext,
  limit = 8
): Promise<PublicUser[]> => {
  const ids = await getTopHostIds(auth.communityId, limit);
  if (ids.length === 0) return [];
  const users = await Promise.all(
    ids.map((id) => getPublicUser(auth.communityId, id, auth.redditUserId))
  );
  return users.filter((u): u is PublicUser => u !== null);
};

export const toggleFavorite = async (
  auth: AuthContext,
  roomId: string,
  fav: boolean
): Promise<{ roomId: string; isFavorited: boolean }> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room || room.status === 'ENDED') {
    throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  }
  if (room.visibility === 'PRIVATE' && room.hostId !== auth.redditUserId) {
    throw new AppError('FORBIDDEN', 'Cannot favourite this private room.', 403);
  }
  await setFavoriteRoom(auth.communityId, auth.redditUserId, roomId, fav);
  return { roomId, isFavorited: fav };
};

export const getHomeFeed = async (
  auth: AuthContext
): Promise<HomeFeedData> => {
  const [
    community,
    activeRes,
    trendingRes,
    allEvents,
    socialActivity,
    favIds,
    followingIds,
    preferredCategories,
  ] = await Promise.all([
    getCommunityInfo(auth),
    getActiveRoomIds(auth.communityId, 0, 12, 'active'),
    getActiveRoomIds(auth.communityId, 0, 12, 'trending'),
    listEvents(auth.communityId, auth.redditUserId, 20),
    getSocialActivity(auth.communityId, 12),
    getFavoriteRoomIds(auth.communityId, auth.redditUserId),
    getFollowingIds(auth.communityId, auth.redditUserId),
    getUserPreferredCategories(auth.communityId, auth.redditUserId),
  ]);

  const favSet = new Set(favIds);
  const followingSet = new Set(followingIds);
  const prefSet = new Set(preferredCategories);

  const uniqueIds = Array.from(new Set([...activeRes.ids, ...trendingRes.ids]));
  const roomMap = new Map<string, Room>();
  if (uniqueIds.length > 0) {
    const rooms = await Promise.all(
      uniqueIds.map((id) => getRoomById(auth.communityId, id))
    );
    for (const r of rooms) {
      if (r && r.visibility === 'COMMUNITY' && r.status !== 'ENDED') {
        roomMap.set(r.roomId, { ...r, isFavorited: favSet.has(r.roomId) });
      }
    }
  }

  const liveRooms = activeRes.ids
    .map((id) => roomMap.get(id))
    .filter((r): r is Room => r !== undefined)
    .slice(0, 6);

  const trendingRooms = trendingRes.ids
    .map((id) => roomMap.get(id))
    .filter((r): r is Room => r !== undefined)
    .slice(0, 6);

  // Deterministic recommendation scoring with fallback
  const scoredRecs = Array.from(roomMap.values()).map((room) => {
    let score = room.trendingScore;
    let reasonTag: string | null;
    if (followingSet.has(room.hostId)) {
      score += 50;
      reasonTag = 'Followed host';
    } else if (prefSet.has(room.category)) {
      score += 30;
      reasonTag = 'Your vibe';
    } else if (room.participantCount >= 3) {
      reasonTag = 'Active now';
    } else {
      reasonTag = `In r/${auth.subredditName}`;
    }
    return { room: { ...room, reasonTag }, score };
  });

  scoredRecs.sort((a, b) => b.score - a.score);
  const recommendedRooms = scoredRecs.slice(0, 6).map((x) => x.room);

  const upcomingEvents = allEvents
    .filter((e) => e.status === 'SCHEDULED' || e.status === 'LIVE')
    .sort((a, b) => a.startAt - b.startAt)
    .slice(0, 4);

  return {
    community,
    liveRooms,
    trendingRooms,
    recommendedRooms,
    upcomingEvents,
    socialActivity,
  };
};
