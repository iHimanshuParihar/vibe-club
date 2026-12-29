import { redis } from '@devvit/web/server';
import { LIMITS } from '../../shared/constants/index';
import type { RoomRankId } from '../../shared/constants/index';
import type {
  ChatMessage,
  MessageAttachment,
  MessageType,
  ReactionSummary,
  RoomRole,
} from '../../shared/types/index';
import { redisKeys } from './redisKeys';
import { parseIntSafe } from './utils';

type StoredMessage = {
  messageId: string;
  roomId: string;
  communityId: string;
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  role: RoomRole;
  rank?: RoomRankId;
  content: string;
  type: MessageType;
  attachment?: MessageAttachment | null;
  replyTo: {
    messageId: string;
    username: string;
    content: string;
  } | null;
  createdAt: number;
  editedAt: number | null;
  deletedAt: number | null;
};

const isStoredMessage = (v: unknown): v is StoredMessage =>
  typeof v === 'object' &&
  v !== null &&
  'messageId' in v &&
  'roomId' in v &&
  'content' in v &&
  'createdAt' in v;

const parseStoredMessage = (raw: string | null | undefined): StoredMessage | null => {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isStoredMessage(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const checkAndSaveNonce = async (
  communityId: string,
  roomId: string,
  userId: string,
  nonce: string
): Promise<boolean> => {
  const key = redisKeys.roomMsgNonce(communityId, roomId, userId, nonce);
  const res = await redis.set(key, '1', {
    nx: true,
    expiration: new Date(Date.now() + 60_000),
  });
  return res === 'OK';
};

export const saveMessage = async (
  msg: StoredMessage
): Promise<void> => {
  const idxKey = redisKeys.roomMessagesIndex(msg.communityId, msg.roomId);
  const dataKey = redisKeys.roomMessageData(msg.communityId, msg.roomId);

  await redis.hSet(dataKey, { [msg.messageId]: JSON.stringify(msg) });
  await redis.zAdd(idxKey, { member: msg.messageId, score: msg.createdAt });

  const total = await redis.zCard(idxKey);
  if (total > LIMITS.MAX_STORED_MESSAGES) {
    const overflow = total - LIMITS.MAX_STORED_MESSAGES;
    const oldRows = await redis.zRange(idxKey, 0, overflow - 1, { by: 'rank' });
    if (oldRows.length > 0) {
      const oldIds = oldRows.map((r) => r.member);
      await redis.zRem(idxKey, oldIds);
      await redis.hDel(dataKey, oldIds);
    }
  }
};

export const getRawMessage = async (
  communityId: string,
  roomId: string,
  messageId: string
): Promise<StoredMessage | null> => {
  const raw = await redis.hGet(
    redisKeys.roomMessageData(communityId, roomId),
    messageId
  );
  return parseStoredMessage(raw);
};

const hydrateReactions = async (
  communityId: string,
  roomId: string,
  messageId: string,
  viewerId: string
): Promise<ReactionSummary[]> => {
  const raw = await redis.hGetAll(
    redisKeys.roomMsgReactions(communityId, roomId, messageId)
  );
  const grouped = new Map<string, { count: number; reactedByMe: boolean }>();

  for (const [field, val] of Object.entries(raw)) {
    if (val !== '1') continue;
    const sep = field.indexOf(':');
    if (sep <= 0) continue;
    const emoji = field.slice(0, sep);
    const userId = field.slice(sep + 1);
    const current = grouped.get(emoji) ?? { count: 0, reactedByMe: false };
    current.count += 1;
    if (userId === viewerId) current.reactedByMe = true;
    grouped.set(emoji, current);
  }

  return Array.from(grouped.entries()).map(([emoji, info]) => ({
    emoji,
    count: info.count,
    reactedByMe: info.reactedByMe,
  }));
};

export const hydrateMessage = async (
  msg: StoredMessage,
  viewerId: string,
  pinnedMessageId: string | null
): Promise<ChatMessage> => {
  const reactions = msg.deletedAt
    ? []
    : await hydrateReactions(msg.communityId, msg.roomId, msg.messageId, viewerId);

  return {
    ...msg,
    content: msg.deletedAt ? 'Message deleted' : msg.content,
    reactions,
    isPinned: pinnedMessageId === msg.messageId && !msg.deletedAt,
  };
};

export const getMessagesPage = async (params: {
  communityId: string;
  roomId: string;
  viewerId: string;
  pinnedMessageId: string | null;
  limit?: number;
  beforeTimestamp?: number;
}): Promise<{ messages: ChatMessage[]; hasMore: boolean; nextCursor: number | null }> => {
  const { communityId, roomId, viewerId, pinnedMessageId } = params;
  const limit = Math.min(80, Math.max(1, params.limit ?? LIMITS.MESSAGES_PER_PAGE));
  const idxKey = redisKeys.roomMessagesIndex(communityId, roomId);
  const dataKey = redisKeys.roomMessageData(communityId, roomId);

  let rows: Array<{ member: string; score: number }>;
  if (params.beforeTimestamp !== undefined && Number.isFinite(params.beforeTimestamp)) {
    rows = await redis.zRange(
      idxKey,
      params.beforeTimestamp - 1,
      0,
      { by: 'score', reverse: true, limit: { offset: 0, count: limit + 1 } }
    );
  } else {
    rows = await redis.zRange(idxKey, 0, limit, { by: 'rank', reverse: true });
  }

  const hasMore = rows.length > limit;
  const sliced = rows.slice(0, limit);
  if (sliced.length === 0) {
    return { messages: [], hasMore: false, nextCursor: null };
  }

  const rawList = await redis.hMGet(
    dataKey,
    sliced.map((r) => r.member)
  );

  const stored: StoredMessage[] = [];
  for (const raw of rawList) {
    const parsed = parseStoredMessage(raw);
    if (parsed) stored.push(parsed);
  }

  stored.reverse();
  const messages = await Promise.all(
    stored.map((m) => hydrateMessage(m, viewerId, pinnedMessageId))
  );

  const oldest = messages[0];
  return {
    messages,
    hasMore,
    nextCursor: hasMore && oldest ? oldest.createdAt : null,
  };
};

export const toggleMessageReaction = async (
  communityId: string,
  roomId: string,
  messageId: string,
  userId: string,
  emoji: string
): Promise<ReactionSummary[]> => {
  const key = redisKeys.roomMsgReactions(communityId, roomId, messageId);
  const field = `${emoji}:${userId}`;
  const existing = await redis.hGet(key, field);
  if (existing === '1') {
    await redis.hDel(key, [field]);
  } else {
    await redis.hSet(key, { [field]: '1' });
  }
  return hydrateReactions(communityId, roomId, messageId, userId);
};

export const incrementRoomMessageCount = async (
  communityId: string,
  roomId: string
): Promise<number> => {
  const key = redisKeys.room(communityId, roomId);
  return redis.hIncrBy(key, 'messageCount', 1);
};

export const getRoomMessageCount = async (
  communityId: string,
  roomId: string
): Promise<number> => {
  const val = await redis.hGet(redisKeys.room(communityId, roomId), 'messageCount');
  return parseIntSafe(val, 0);
};
