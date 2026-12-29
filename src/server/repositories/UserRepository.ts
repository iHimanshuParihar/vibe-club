import { redis } from '@devvit/web/server';
import { LIMITS } from '../../shared/constants/index';
import type { BadgeId } from '../../shared/constants/index';
import type {
  BadgeRecord,
  NotificationItem,
  PublicUser,
  SocialActivityItem,
  UserStats,
} from '../../shared/types/index';
import { redisKeys } from './redisKeys';
import { makeId, parseIntSafe, todayKey } from './utils';

const isBadgeId = (val: string): val is BadgeId =>
  val === 'first_room' ||
  val === 'first_conversation' ||
  val === 'social_butterfly' ||
  val === 'great_host' ||
  val === 'regular' ||
  val === 'event_host' ||
  val === 'game_champion';

const parseBadges = (raw: Record<string, string>): BadgeRecord[] => {
  const out: BadgeRecord[] = [];
  for (const [id, ts] of Object.entries(raw)) {
    if (isBadgeId(id)) {
      out.push({ id, earnedAt: parseIntSafe(ts, Date.now()) });
    }
  }
  out.sort((a, b) => b.earnedAt - a.earnedAt);
  return out;
};

const parseStats = (
  raw: Record<string, string>,
  followersCount: number,
  followingCount: number
): UserStats => ({
  roomsHosted: parseIntSafe(raw.roomsHosted),
  roomsJoined: parseIntSafe(raw.roomsJoined),
  messagesSent: parseIntSafe(raw.messagesSent),
  eventsCreated: parseIntSafe(raw.eventsCreated),
  gamesPlayed: parseIntSafe(raw.gamesPlayed),
  gamesWon: parseIntSafe(raw.gamesWon),
  daysActive: parseIntSafe(raw.daysActive, 1),
  followersCount,
  followingCount,
});

export const upsertUser = async (params: {
  communityId: string;
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  isSubredditMod: boolean;
}): Promise<PublicUser> => {
  const { communityId, redditUserId, username, avatarUrl, isSubredditMod } = params;
  const now = Date.now();
  const key = redisKeys.user(communityId, redditUserId);
  const existing = await redis.hGetAll(key);
  const isNew = !existing.redditUserId;

  const updates: Record<string, string> = {
    redditUserId,
    username,
    lastActiveAt: String(now),
    isSubredditMod: isSubredditMod ? '1' : '0',
  };

  if (avatarUrl) {
    updates.avatarUrl = avatarUrl;
  } else if (isNew) {
    updates.avatarUrl = '';
  }

  if (isNew) {
    updates.createdAt = String(now);
    updates.reputation = '10';
    updates.coins = '100';
    updates.roomsHosted = '0';
    updates.roomsJoined = '0';
    updates.messagesSent = '0';
    updates.eventsCreated = '0';
    updates.gamesPlayed = '0';
    updates.gamesWon = '0';
    updates.daysActive = '1';
    updates.giftsSent = '0';
    updates.giftsReceived = '0';
  }

  await redis.hSet(key, updates);
  await redis.zAdd(redisKeys.communityMembers(communityId), {
    member: redditUserId,
    score: now,
  });

  // Track unique UTC day visits
  const day = todayKey(now);
  const daysKey = redisKeys.userDays(communityId, redditUserId);
  const added = await redis.hSetNX(daysKey, day, '1');
  if (added === 1) {
    const dayCount = await redis.hLen(daysKey);
    await redis.hSet(key, { daysActive: String(dayCount) });
  }

  const [fresh, badgesRaw, followersCount, followingCount] = await Promise.all([
    redis.hGetAll(key),
    redis.hGetAll(redisKeys.userBadges(communityId, redditUserId)),
    redis.zCard(redisKeys.userFollowers(communityId, redditUserId)),
    redis.zCard(redisKeys.userFollowing(communityId, redditUserId)),
  ]);

  return {
    redditUserId,
    username: fresh.username ?? username,
    avatarUrl: fresh.avatarUrl ? fresh.avatarUrl : null,
    createdAt: parseIntSafe(fresh.createdAt, now),
    lastActiveAt: parseIntSafe(fresh.lastActiveAt, now),
    reputation: parseIntSafe(fresh.reputation, 10),
    coins: parseIntSafe(fresh.coins, 100),
    badges: parseBadges(badgesRaw),
    stats: parseStats(fresh, followersCount, followingCount),
    isSubredditMod: fresh.isSubredditMod === '1',
  };
};

export const getPublicUser = async (
  communityId: string,
  redditUserId: string,
  viewerId?: string
): Promise<PublicUser | null> => {
  const key = redisKeys.user(communityId, redditUserId);
  const raw = await redis.hGetAll(key);
  if (!raw.redditUserId) return null;

  const [badgesRaw, followersCount, followingCount, followScore] =
    await Promise.all([
      redis.hGetAll(redisKeys.userBadges(communityId, redditUserId)),
      redis.zCard(redisKeys.userFollowers(communityId, redditUserId)),
      redis.zCard(redisKeys.userFollowing(communityId, redditUserId)),
      viewerId && viewerId !== redditUserId
        ? redis.zScore(redisKeys.userFollowing(communityId, viewerId), redditUserId)
        : Promise.resolve(undefined),
    ]);

  const user: PublicUser = {
    redditUserId: raw.redditUserId,
    username: raw.username ?? 'user',
    avatarUrl: raw.avatarUrl ? raw.avatarUrl : null,
    createdAt: parseIntSafe(raw.createdAt),
    lastActiveAt: parseIntSafe(raw.lastActiveAt),
    reputation: parseIntSafe(raw.reputation),
    coins: parseIntSafe(raw.coins, 100),
    badges: parseBadges(badgesRaw),
    stats: parseStats(raw, followersCount, followingCount),
    isSubredditMod: raw.isSubredditMod === '1',
  };

  if (viewerId && viewerId !== redditUserId) {
    user.isFollowing = followScore !== undefined;
  }

  return user;
};

export const incrementUserStat = async (
  communityId: string,
  redditUserId: string,
  field:
    | 'roomsHosted'
    | 'roomsJoined'
    | 'messagesSent'
    | 'eventsCreated'
    | 'gamesPlayed'
    | 'gamesWon'
    | 'reputation'
    | 'coins'
    | 'giftsSent'
    | 'giftsReceived',
  amount = 1
): Promise<number> => {
  return redis.hIncrBy(redisKeys.user(communityId, redditUserId), field, amount);
};

export const awardBadgeIfMissing = async (
  communityId: string,
  redditUserId: string,
  badgeId: BadgeId
): Promise<boolean> => {
  const added = await redis.hSetNX(
    redisKeys.userBadges(communityId, redditUserId),
    badgeId,
    String(Date.now())
  );
  if (added === 1) {
    await incrementUserStat(communityId, redditUserId, 'reputation', 25);
    return true;
  }
  return false;
};

export const setFollow = async (
  communityId: string,
  followerId: string,
  targetId: string,
  follow: boolean
): Promise<void> => {
  const followingKey = redisKeys.userFollowing(communityId, followerId);
  const followersKey = redisKeys.userFollowers(communityId, targetId);
  if (follow) {
    const now = Date.now();
    await Promise.all([
      redis.zAdd(followingKey, { member: targetId, score: now }),
      redis.zAdd(followersKey, { member: followerId, score: now }),
    ]);
  } else {
    await Promise.all([
      redis.zRem(followingKey, [targetId]),
      redis.zRem(followersKey, [followerId]),
    ]);
  }
};

export const getFollowingIds = async (
  communityId: string,
  userId: string
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userFollowing(communityId, userId),
    0,
    99,
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const getFollowerIds = async (
  communityId: string,
  userId: string,
  limit = 100
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userFollowers(communityId, userId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const setFavoriteRoom = async (
  communityId: string,
  userId: string,
  roomId: string,
  fav: boolean
): Promise<void> => {
  const key = redisKeys.userFavorites(communityId, userId);
  if (fav) {
    await redis.zAdd(key, { member: roomId, score: Date.now() });
  } else {
    await redis.zRem(key, [roomId]);
  }
};

export const getFavoriteRoomIds = async (
  communityId: string,
  userId: string
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userFavorites(communityId, userId),
    0,
    49,
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const addHistoryRoom = async (
  communityId: string,
  userId: string,
  roomId: string,
  category: string
): Promise<void> => {
  const key = redisKeys.userHistory(communityId, userId);
  await redis.zAdd(key, { member: roomId, score: Date.now() });
  await redis.zRemRangeByRank(key, 0, -51);
  await redis.zIncrBy(redisKeys.userCategories(communityId, userId), category, 1);
};

export const getHistoryRoomIds = async (
  communityId: string,
  userId: string
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userHistory(communityId, userId),
    0,
    29,
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const addHostedRoom = async (
  communityId: string,
  userId: string,
  roomId: string
): Promise<void> => {
  await redis.zAdd(redisKeys.userHosted(communityId, userId), {
    member: roomId,
    score: Date.now(),
  });
  await redis.zIncrBy(redisKeys.communityHosts(communityId), userId, 1);
};

export const getHostedRoomIds = async (
  communityId: string,
  userId: string
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userHosted(communityId, userId),
    0,
    29,
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const getTopHostIds = async (
  communityId: string,
  limit = 10
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.communityHosts(communityId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const getUserPreferredCategories = async (
  communityId: string,
  userId: string
): Promise<string[]> => {
  const rows = await redis.zRange(
    redisKeys.userCategories(communityId, userId),
    0,
    4,
    { by: 'rank', reverse: true }
  );
  return rows.map((r) => r.member);
};

export const pushNotification = async (
  communityId: string,
  userId: string,
  input: Omit<NotificationItem, 'notificationId' | 'createdAt' | 'read'>
): Promise<void> => {
  const id = makeId('ntf');
  const item: NotificationItem = {
    notificationId: id,
    ...input,
    createdAt: Date.now(),
    read: false,
  };
  const idxKey = redisKeys.userNotifications(communityId, userId);
  const dataKey = redisKeys.userNotificationData(communityId, userId);
  await redis.hSet(dataKey, { [id]: JSON.stringify(item) });
  await redis.zAdd(idxKey, { member: id, score: item.createdAt });
  const total = await redis.zCard(idxKey);
  if (total > LIMITS.MAX_NOTIFICATIONS) {
    const stale = await redis.zRange(
      idxKey,
      0,
      total - LIMITS.MAX_NOTIFICATIONS - 1,
      { by: 'rank' }
    );
    if (stale.length > 0) {
      const ids = stale.map((s) => s.member);
      await redis.zRem(idxKey, ids);
      await redis.hDel(dataKey, ids);
    }
  }
};

export const getNotifications = async (
  communityId: string,
  userId: string
): Promise<NotificationItem[]> => {
  const idxKey = redisKeys.userNotifications(communityId, userId);
  const dataKey = redisKeys.userNotificationData(communityId, userId);
  const rows = await redis.zRange(idxKey, 0, LIMITS.MAX_NOTIFICATIONS - 1, {
    by: 'rank',
    reverse: true,
  });
  if (rows.length === 0) return [];
  const rawValues = await redis.hMGet(
    dataKey,
    rows.map((r) => r.member)
  );
  const out: NotificationItem[] = [];
  for (const raw of rawValues) {
    if (!raw) continue;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (isNotificationItem(parsed)) {
        out.push(parsed);
      }
    } catch {
      // skip corrupt record
    }
  }
  return out;
};

const isNotificationItem = (v: unknown): v is NotificationItem =>
  typeof v === 'object' &&
  v !== null &&
  'notificationId' in v &&
  'title' in v &&
  'body' in v &&
  'createdAt' in v;

export const markAllNotificationsRead = async (
  communityId: string,
  userId: string
): Promise<void> => {
  const items = await getNotifications(communityId, userId);
  if (items.length === 0) return;
  const updates: Record<string, string> = {};
  for (const item of items) {
    if (!item.read) {
      updates[item.notificationId] = JSON.stringify({ ...item, read: true });
    }
  }
  if (Object.keys(updates).length > 0) {
    await redis.hSet(redisKeys.userNotificationData(communityId, userId), updates);
  }
};

export const getUnreadNotificationCount = async (
  communityId: string,
  userId: string
): Promise<number> => {
  const items = await getNotifications(communityId, userId);
  return items.filter((n) => !n.read).length;
};

export const pushSocialActivity = async (
  communityId: string,
  input: Omit<SocialActivityItem, 'activityId' | 'createdAt'>
): Promise<void> => {
  const id = makeId('act');
  const item: SocialActivityItem = {
    activityId: id,
    ...input,
    createdAt: Date.now(),
  };
  const key = redisKeys.communityActivity(communityId);
  await redis.zAdd(key, { member: JSON.stringify(item), score: item.createdAt });
  await redis.zRemRangeByRank(key, 0, -(LIMITS.MAX_ACTIVITY_ITEMS + 1));
};

const isSocialActivityItem = (v: unknown): v is SocialActivityItem =>
  typeof v === 'object' &&
  v !== null &&
  'activityId' in v &&
  'type' in v &&
  'actorUsername' in v &&
  'title' in v;

export const getSocialActivity = async (
  communityId: string,
  limit = 15
): Promise<SocialActivityItem[]> => {
  const rows = await redis.zRange(
    redisKeys.communityActivity(communityId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank', reverse: true }
  );
  const out: SocialActivityItem[] = [];
  for (const r of rows) {
    try {
      const parsed: unknown = JSON.parse(r.member);
      if (isSocialActivityItem(parsed)) {
        out.push(parsed);
      }
    } catch {
      // skip corrupt entry
    }
  }
  return out;
};

export const getCommunityMemberCount = async (
  communityId: string
): Promise<number> => redis.zCard(redisKeys.communityMembers(communityId));
