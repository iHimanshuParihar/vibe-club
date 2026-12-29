import { redis } from '@devvit/web/server';
import { isValidCategory, isValidRoomRole, isValidVisibility } from '../../shared/validators/index';
import type { RoomRankId } from '../../shared/constants/index';
import type {
  Room,
  RoomChatMode,
  RoomMember,
  RoomRole,
  RoomStatus,
} from '../../shared/types/index';
import { redisKeys } from './redisKeys';
import { parseFloatSafe, parseIntSafe } from './utils';

const isRoomRank = (v: string | undefined): v is RoomRankId =>
  v === 'NEWBIE' ||
  v === 'REGULAR' ||
  v === 'TRUSTED' ||
  v === 'VIP' ||
  v === 'LEGEND';

const isRoomStatus = (v: string | undefined): v is RoomStatus =>
  v === 'LIVE' || v === 'PAUSED' || v === 'LOCKED' || v === 'ENDED';

const isChatMode = (v: string | undefined): v is RoomChatMode =>
  v === 'ALL' || v === 'SPEAKERS_ONLY';

const splitCsv = (raw: string | undefined): string[] =>
  raw ? raw.split(',').filter((x) => x.length > 0) : [];

const mapRoom = (
  raw: Record<string, string>,
  includeInviteCode = false
): Room | null => {
  if (!raw.roomId || !raw.communityId) return null;
  const category = isValidCategory(raw.category) ? raw.category : 'General';
  const visibility = isValidVisibility(raw.visibility) ? raw.visibility : 'COMMUNITY';
  const status: RoomStatus = isRoomStatus(raw.status) ? raw.status : 'LIVE';

  const room: Room = {
    roomId: raw.roomId,
    communityId: raw.communityId,
    title: raw.title ?? 'Untitled Room',
    description: raw.description ?? '',
    category,
    visibility,
    hostId: raw.hostId ?? '',
    hostUsername: raw.hostUsername ?? 'host',
    hostAvatarUrl: raw.hostAvatarUrl ? raw.hostAvatarUrl : null,
    coHostIds: splitCsv(raw.coHostIds),
    moderatorIds: splitCsv(raw.moderatorIds),
    maxParticipants: parseIntSafe(raw.maxParticipants, 50),
    participantCount: parseIntSafe(raw.participantCount, 0),
    messageCount: parseIntSafe(raw.messageCount, 0),
    slowModeSec: parseIntSafe(raw.slowModeSec, 0),
    rules: raw.rules ?? '',
    status,
    chatMode: isChatMode(raw.chatMode) ? raw.chatMode : 'ALL',
    pinnedMessageId: raw.pinnedMessageId ? raw.pinnedMessageId : null,
    scheduledStartAt: raw.scheduledStartAt ? parseIntSafe(raw.scheduledStartAt) : null,
    trendingScore: parseFloatSafe(raw.trendingScore, 0),
    createdAt: parseIntSafe(raw.createdAt, Date.now()),
    updatedAt: parseIntSafe(raw.updatedAt, Date.now()),
    endedAt: raw.endedAt ? parseIntSafe(raw.endedAt) : null,
  };

  if (includeInviteCode && raw.inviteCode) {
    room.inviteCode = raw.inviteCode;
  }

  return room;
};

export const computeTrendingScore = (room: {
  participantCount: number;
  messageCount: number;
  createdAt: number;
  updatedAt: number;
  status: RoomStatus;
  penalty?: number;
}): number => {
  if (room.status === 'ENDED') return 0;
  const now = Date.now();
  const ageHours = Math.max(0.25, (now - room.createdAt) / 3_600_000);
  const idleMinutes = Math.max(0, (now - room.updatedAt) / 60_000);
  const participantSignal = room.participantCount * 14;
  // Cap message signal to avoid rewarding spam bursts
  const messageSignal = Math.min(80, Math.sqrt(Math.max(0, room.messageCount)) * 12);
  const freshnessBoost = Math.max(0, 24 / (1 + ageHours * 0.4));
  const recencyBoost = Math.max(0, 18 / (1 + idleMinutes * 0.08));
  const penalty = room.penalty ?? 0;
  return Number(
    Math.max(0, participantSignal + messageSignal + freshnessBoost + recencyBoost - penalty).toFixed(2)
  );
};

export const saveRoom = async (room: Room, inviteCode?: string | null): Promise<void> => {
  const key = redisKeys.room(room.communityId, room.roomId);
  const hash: Record<string, string> = {
    roomId: room.roomId,
    communityId: room.communityId,
    title: room.title,
    description: room.description,
    category: room.category,
    visibility: room.visibility,
    hostId: room.hostId,
    hostUsername: room.hostUsername,
    hostAvatarUrl: room.hostAvatarUrl ?? '',
    coHostIds: room.coHostIds.join(','),
    moderatorIds: room.moderatorIds.join(','),
    maxParticipants: String(room.maxParticipants),
    participantCount: String(room.participantCount),
    messageCount: String(room.messageCount),
    slowModeSec: String(room.slowModeSec),
    rules: room.rules,
    status: room.status,
    chatMode: room.chatMode ?? 'ALL',
    pinnedMessageId: room.pinnedMessageId ?? '',
    scheduledStartAt: room.scheduledStartAt ? String(room.scheduledStartAt) : '',
    trendingScore: String(room.trendingScore),
    createdAt: String(room.createdAt),
    updatedAt: String(room.updatedAt),
    endedAt: room.endedAt ? String(room.endedAt) : '',
  };
  if (inviteCode) {
    hash.inviteCode = inviteCode;
    await redis.set(redisKeys.roomInvite(room.communityId, inviteCode), room.roomId);
  }
  await redis.hSet(key, hash);
  await redis.zAdd(redisKeys.roomsAll(room.communityId), {
    member: room.roomId,
    score: room.createdAt,
  });

  if (room.visibility === 'COMMUNITY' && room.status !== 'ENDED') {
    await Promise.all([
      redis.zAdd(redisKeys.roomsActive(room.communityId), {
        member: room.roomId,
        score: room.updatedAt,
      }),
      redis.zAdd(redisKeys.roomsTrending(room.communityId), {
        member: room.roomId,
        score: room.trendingScore,
      }),
      redis.zAdd(redisKeys.roomsByCategory(room.communityId, room.category), {
        member: room.roomId,
        score: room.updatedAt,
      }),
    ]);
  }
};

export const getRoomById = async (
  communityId: string,
  roomId: string,
  includeInviteCode = false
): Promise<Room | null> => {
  const raw = await redis.hGetAll(redisKeys.room(communityId, roomId));
  return mapRoom(raw, includeInviteCode);
};

export const getRoomIdByInviteCode = async (
  communityId: string,
  inviteCode: string
): Promise<string | null> => {
  const normalized = inviteCode.trim().toUpperCase();
  if (!normalized) return null;
  const id = await redis.get(redisKeys.roomInvite(communityId, normalized));
  return id ?? null;
};

export const updateRoomFields = async (
  communityId: string,
  roomId: string,
  fields: Record<string, string>
): Promise<void> => {
  await redis.hSet(redisKeys.room(communityId, roomId), fields);
};

export const refreshRoomTrending = async (
  communityId: string,
  roomId: string
): Promise<Room | null> => {
  const room = await getRoomById(communityId, roomId);
  if (!room) return null;
  const score = computeTrendingScore(room);
  const now = Date.now();
  await redis.hSet(redisKeys.room(communityId, roomId), {
    trendingScore: String(score),
    updatedAt: String(now),
  });
  if (room.visibility === 'COMMUNITY' && room.status !== 'ENDED') {
    await Promise.all([
      redis.zAdd(redisKeys.roomsActive(communityId), { member: roomId, score: now }),
      redis.zAdd(redisKeys.roomsTrending(communityId), { member: roomId, score }),
      redis.zAdd(redisKeys.roomsByCategory(communityId, room.category), {
        member: roomId,
        score: now,
      }),
    ]);
  }
  return { ...room, trendingScore: score, updatedAt: now };
};

export const removeRoomFromPublicIndexes = async (
  communityId: string,
  roomId: string,
  category: string
): Promise<void> => {
  await Promise.all([
    redis.zRem(redisKeys.roomsActive(communityId), [roomId]),
    redis.zRem(redisKeys.roomsTrending(communityId), [roomId]),
    redis.zRem(redisKeys.roomsByCategory(communityId, category), [roomId]),
  ]);
};

export const getActiveRoomIds = async (
  communityId: string,
  offset = 0,
  limit = 20,
  sort: 'active' | 'trending' | 'newest' = 'active',
  category?: string
): Promise<{ ids: string[]; total: number }> => {
  let key = redisKeys.roomsActive(communityId);
  if (category) {
    key = redisKeys.roomsByCategory(communityId, category);
  } else if (sort === 'trending') {
    key = redisKeys.roomsTrending(communityId);
  } else if (sort === 'newest') {
    key = redisKeys.roomsActive(communityId);
  }

  const total = await redis.zCard(key);
  if (total === 0 || offset >= total) return { ids: [], total };
  const stop = Math.min(total - 1, offset + limit - 1);
  const rows = await redis.zRange(key, offset, stop, { by: 'rank', reverse: true });
  return { ids: rows.map((r) => r.member), total };
};

export const getActiveRoomsCount = async (
  communityId: string
): Promise<number> => redis.zCard(redisKeys.roomsActive(communityId));

export const addOrUpdateRoomMember = async (
  communityId: string,
  member: RoomMember
): Promise<void> => {
  const hashKey = redisKeys.roomMemberHash(communityId, member.roomId, member.redditUserId);
  const autoSpeak =
    member.role === 'HOST' ||
    member.role === 'CO_HOST' ||
    member.role === 'MODERATOR';
  const canSpeak = autoSpeak || member.canSpeak === true;
  await redis.hSet(hashKey, {
    roomId: member.roomId,
    redditUserId: member.redditUserId,
    username: member.username,
    avatarUrl: member.avatarUrl ?? '',
    role: member.role,
    rank: member.rank ?? 'NEWBIE',
    joinedAt: String(member.joinedAt),
    isMuted: member.isMuted ? '1' : '0',
    muteExpiresAt: member.muteExpiresAt ? String(member.muteExpiresAt) : '',
    canSpeak: canSpeak ? '1' : '0',
    handRaised: member.handRaised === true ? '1' : '0',
  });
  await redis.zAdd(redisKeys.roomMembersIndex(communityId, member.roomId), {
    member: member.redditUserId,
    score: member.joinedAt,
  });
  const count = await redis.zCard(redisKeys.roomMembersIndex(communityId, member.roomId));
  await redis.hSet(redisKeys.room(communityId, member.roomId), {
    participantCount: String(count),
  });
};

export const removeRoomMember = async (
  communityId: string,
  roomId: string,
  userId: string
): Promise<void> => {
  await Promise.all([
    redis.del(redisKeys.roomMemberHash(communityId, roomId, userId)),
    redis.zRem(redisKeys.roomMembersIndex(communityId, roomId), [userId]),
  ]);
  const count = await redis.zCard(redisKeys.roomMembersIndex(communityId, roomId));
  await redis.hSet(redisKeys.room(communityId, roomId), {
    participantCount: String(count),
  });
};

export const getRoomMember = async (
  communityId: string,
  roomId: string,
  userId: string
): Promise<RoomMember | null> => {
  const raw = await redis.hGetAll(redisKeys.roomMemberHash(communityId, roomId, userId));
  if (!raw.redditUserId) return null;
  const role: RoomRole = isValidRoomRole(raw.role) ? raw.role : 'MEMBER';
  const muteExpiresAt = raw.muteExpiresAt ? parseIntSafe(raw.muteExpiresAt) : null;
  const isMuted =
    raw.isMuted === '1' && (muteExpiresAt === null || muteExpiresAt > Date.now());
  const autoSpeak =
    role === 'HOST' || role === 'CO_HOST' || role === 'MODERATOR';

  return {
    roomId,
    redditUserId: raw.redditUserId,
    username: raw.username ?? 'user',
    avatarUrl: raw.avatarUrl ? raw.avatarUrl : null,
    role,
    rank: isRoomRank(raw.rank) ? raw.rank : 'NEWBIE',
    joinedAt: parseIntSafe(raw.joinedAt, Date.now()),
    isMuted,
    muteExpiresAt: isMuted ? muteExpiresAt : null,
    canSpeak: autoSpeak || raw.canSpeak === '1',
    handRaised: raw.handRaised === '1',
  };
};

export const getRoomMembers = async (
  communityId: string,
  roomId: string,
  limit = 100
): Promise<RoomMember[]> => {
  const rows = await redis.zRange(
    redisKeys.roomMembersIndex(communityId, roomId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank' }
  );
  if (rows.length === 0) return [];
  const members = await Promise.all(
    rows.map((r) => getRoomMember(communityId, roomId, r.member))
  );
  const roleOrder: Record<RoomRole, number> = {
    HOST: 0,
    CO_HOST: 1,
    MODERATOR: 2,
    MEMBER: 3,
    RESTRICTED: 4,
  };
  return members
    .filter((m): m is RoomMember => m !== null)
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role] || a.joinedAt - b.joinedAt);
};

export const setRoomBan = async (
  communityId: string,
  roomId: string,
  userId: string,
  reason: string | null
): Promise<void> => {
  if (reason !== null) {
    await redis.hSet(redisKeys.roomBans(communityId, roomId), { [userId]: reason || 'Banned' });
  } else {
    await redis.hDel(redisKeys.roomBans(communityId, roomId), [userId]);
  }
};

export const isUserBannedFromRoom = async (
  communityId: string,
  roomId: string,
  userId: string
): Promise<boolean> => {
  const val = await redis.hGet(redisKeys.roomBans(communityId, roomId), userId);
  return val !== undefined;
};

export const checkSlowModeCooldown = async (
  communityId: string,
  roomId: string,
  userId: string,
  slowModeSec: number
): Promise<number> => {
  if (slowModeSec <= 0) return 0;
  const key = redisKeys.roomSlowMode(communityId, roomId, userId);
  const lastRaw = await redis.get(key);
  const now = Date.now();
  if (lastRaw) {
    const last = parseIntSafe(lastRaw, 0);
    const remainingMs = last + slowModeSec * 1000 - now;
    if (remainingMs > 0) return Math.ceil(remainingMs / 1000);
  }
  await redis.set(key, String(now), {
    expiration: new Date(now + (slowModeSec + 5) * 1000),
  });
  return 0;
};
