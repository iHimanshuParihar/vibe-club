import { LIMITS } from '../../shared/constants/index';
import type { ChatMessage, MessageAttachment } from '../../shared/types/index';
import {
  isValidReaction,
  sanitizePlainText,
  validateChatMessage,
} from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { checkRateLimit } from '../middleware/rateLimit';
import {
  checkAndSaveNonce,
  getMessagesPage,
  getRawMessage,
  hydrateMessage,
  incrementRoomMessageCount,
  saveMessage,
  toggleMessageReaction,
} from '../repositories/ChatRepository';
import {
  checkSlowModeCooldown,
  getRoomById,
  getRoomMember,
  isUserBannedFromRoom,
  refreshRoomTrending,
  updateRoomFields,
} from '../repositories/RoomRepository';
import { incrementUserStat } from '../repositories/UserRepository';
import { makeId } from '../repositories/utils';
import { publishRoomEvent } from './RealtimeService';
import { hasModPower } from './RoomService';
import { evaluateAndAwardBadges } from './UserService';

export const getRoomMessages = async (
  auth: AuthContext,
  roomId: string,
  beforeTimestamp?: number,
  limit?: number
): Promise<{
  messages: ChatMessage[];
  pinnedMessage: ChatMessage | null;
  hasMore: boolean;
  nextCursor: number | null;
}> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);

  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (
    room.visibility === 'PRIVATE' &&
    room.hostId !== auth.redditUserId &&
    !member &&
    !auth.isSubredditMod
  ) {
    throw new AppError('FORBIDDEN', 'Join this private room to read messages.', 403);
  }

  const page = await getMessagesPage({
    communityId: auth.communityId,
    roomId,
    viewerId: auth.redditUserId,
    pinnedMessageId: room.pinnedMessageId,
    ...(limit !== undefined ? { limit } : {}),
    ...(beforeTimestamp !== undefined ? { beforeTimestamp } : {}),
  });

  let pinnedMessage: ChatMessage | null = null;
  if (room.pinnedMessageId) {
    const rawPinned = await getRawMessage(
      auth.communityId,
      roomId,
      room.pinnedMessageId
    );
    if (rawPinned && !rawPinned.deletedAt) {
      pinnedMessage = await hydrateMessage(
        rawPinned,
        auth.redditUserId,
        room.pinnedMessageId
      );
    }
  }

  return {
    messages: page.messages,
    pinnedMessage,
    hasMore: page.hasMore,
    nextCursor: page.nextCursor,
  };
};

const parseAttachment = (raw: unknown): MessageAttachment | null => {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;
  if (!('url' in raw) || typeof raw.url !== 'string') return null;
  const trimmedUrl = raw.url.trim();
  if (!trimmedUrl.startsWith('https://') && !trimmedUrl.startsWith('http://')) {
    return null;
  }
  if (trimmedUrl.length > 500) return null;
  const kind =
    'kind' in raw && (raw.kind === 'POST' || raw.kind === 'VIDEO' || raw.kind === 'LINK')
      ? raw.kind
      : /youtube\.com|youtu\.be|vimeo\.com|v\.redd\.it|tiktok\.com/i.test(trimmedUrl)
        ? 'VIDEO'
        : /reddit\.com\/r\//i.test(trimmedUrl)
          ? 'POST'
          : 'LINK';
  const title =
    'title' in raw && typeof raw.title === 'string' && raw.title.trim()
      ? sanitizePlainText(raw.title).slice(0, 120)
      : kind === 'VIDEO'
        ? 'Shared Video'
        : kind === 'POST'
          ? 'Shared Reddit Post'
          : 'Shared Link';
  return { kind, url: trimmedUrl, title };
};

export const sendMessage = async (
  auth: AuthContext,
  roomId: string,
  rawBody: unknown
): Promise<ChatMessage> => {
  const parsed = validateChatMessage(rawBody);
  if (!parsed.ok) {
    throw new AppError('VALIDATION_ERROR', parsed.message, 400);
  }
  const input = parsed.value;
  const attachment =
    typeof rawBody === 'object' && rawBody !== null && 'attachment' in rawBody
      ? parseAttachment(rawBody.attachment)
      : null;

  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  if (room.status === 'ENDED') {
    throw new AppError('ROOM_ENDED', 'This room has ended.', 409);
  }

  const banned = await isUserBannedFromRoom(auth.communityId, roomId, auth.redditUserId);
  if (banned && !auth.isSubredditMod) {
    throw new AppError('ROOM_BANNED', 'You are banned from this room.', 403);
  }

  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!member) {
    throw new AppError('NOT_JOINED', 'Join the room before sending messages.', 403);
  }

  const isMod = hasModPower(member.role, auth.isSubredditMod);
  if (room.status === 'PAUSED' && !isMod) {
    throw new AppError('ROOM_PAUSED', 'Chat is temporarily paused by the host.', 403);
  }
  if (room.chatMode === 'SPEAKERS_ONLY' && !isMod && member.canSpeak !== true) {
    throw new AppError(
      'SPEAKERS_ONLY',
      'Stage-only chat is active. Raise your hand to ask a mod for speak permission!',
      403
    );
  }
  if (member.role === 'RESTRICTED' && !isMod) {
    throw new AppError('RESTRICTED', 'Your account is read-only in this room.', 403);
  }
  if (member.isMuted && !isMod) {
    throw new AppError('MUTED', 'You are currently muted in this room.', 403);
  }

  // Rate limit: max 10 messages per 10 seconds per user
  await checkRateLimit(auth.communityId, `chat_${roomId}`, auth.redditUserId, 10, 10);

  // Slow mode enforcement (mods exempt)
  if (!isMod && room.slowModeSec > 0) {
    const waitSec = await checkSlowModeCooldown(
      auth.communityId,
      roomId,
      auth.redditUserId,
      room.slowModeSec
    );
    if (waitSec > 0) {
      throw new AppError(
        'SLOW_MODE',
        `Slow mode active — wait ${waitSec}s before sending.`,
        429
      );
    }
  }

  // Duplicate submission guard
  if (input.clientNonce) {
    const accepted = await checkAndSaveNonce(
      auth.communityId,
      roomId,
      auth.redditUserId,
      input.clientNonce
    );
    if (!accepted) {
      throw new AppError('DUPLICATE_MESSAGE', 'Duplicate message ignored.', 409);
    }
  }

  let replyTo: ChatMessage['replyTo'] = null;
  if (input.replyToId) {
    const target = await getRawMessage(auth.communityId, roomId, input.replyToId);
    if (target && !target.deletedAt) {
      replyTo = {
        messageId: target.messageId,
        username: target.username,
        content: target.content.slice(0, 120),
      };
    }
  }

  const now = Date.now();
  const stored = {
    messageId: makeId('msg'),
    roomId,
    communityId: auth.communityId,
    redditUserId: auth.redditUserId,
    username: auth.username,
    avatarUrl: auth.avatarUrl,
    role: member.role,
    rank: member.rank ?? 'NEWBIE',
    content: input.content,
    type: 'USER' as const,
    attachment,
    replyTo,
    createdAt: now,
    editedAt: null,
    deletedAt: null,
  };

  await saveMessage(stored);
  await incrementRoomMessageCount(auth.communityId, roomId);
  await refreshRoomTrending(auth.communityId, roomId);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'messagesSent', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'coins', 2);
  await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);

  await publishRoomEvent(roomId, 'CHAT_MESSAGE', stored.messageId, {
    roomId,
    redditUserId: auth.redditUserId,
    username: auth.username,
  });

  return hydrateMessage(stored, auth.redditUserId, room.pinnedMessageId);
};

export const editMessage = async (
  auth: AuthContext,
  roomId: string,
  messageId: string,
  rawContent: unknown
): Promise<ChatMessage> => {
  const content = typeof rawContent === 'string' ? sanitizePlainText(rawContent) : '';
  if (!content || content.length > LIMITS.MESSAGE_MAX_LENGTH) {
    throw new AppError(
      'VALIDATION_ERROR',
      `Message must be 1–${LIMITS.MESSAGE_MAX_LENGTH} characters.`,
      400
    );
  }
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const existing = await getRawMessage(auth.communityId, roomId, messageId);
  if (!existing || existing.deletedAt || existing.type !== 'USER') {
    throw new AppError('MESSAGE_NOT_FOUND', 'Message cannot be edited.', 404);
  }
  if (existing.redditUserId !== auth.redditUserId) {
    throw new AppError('FORBIDDEN', 'You can only edit your own messages.', 403);
  }
  const updated = { ...existing, content, editedAt: Date.now() };
  await saveMessage(updated);
  await publishRoomEvent(roomId, 'MESSAGE_UPDATED', messageId, { roomId });
  return hydrateMessage(updated, auth.redditUserId, room.pinnedMessageId);
};

export const deleteMessage = async (
  auth: AuthContext,
  roomId: string,
  messageId: string
): Promise<void> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const existing = await getRawMessage(auth.communityId, roomId, messageId);
  if (!existing || existing.deletedAt) {
    throw new AppError('MESSAGE_NOT_FOUND', 'Message not found.', 404);
  }
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  const isOwner = existing.redditUserId === auth.redditUserId;
  const isMod = hasModPower(member?.role, auth.isSubredditMod);
  if (!isOwner && !isMod) {
    throw new AppError('FORBIDDEN', 'Not permitted to delete this message.', 403);
  }
  const updated = { ...existing, content: '', deletedAt: Date.now() };
  await saveMessage(updated);
  if (room.pinnedMessageId === messageId) {
    await updateRoomFields(auth.communityId, roomId, { pinnedMessageId: '' });
  }
  await publishRoomEvent(roomId, 'MESSAGE_DELETED', messageId, { roomId });
};

export const reactToMessage = async (
  auth: AuthContext,
  roomId: string,
  messageId: string,
  emoji: unknown
): Promise<ChatMessage['reactions']> => {
  if (!isValidReaction(emoji)) {
    throw new AppError('VALIDATION_ERROR', 'Unsupported reaction emoji.', 400);
  }
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!member) {
    throw new AppError('NOT_JOINED', 'Join the room to react.', 403);
  }
  const msg = await getRawMessage(auth.communityId, roomId, messageId);
  if (!msg || msg.deletedAt) {
    throw new AppError('MESSAGE_NOT_FOUND', 'Message not found.', 404);
  }
  const reactions = await toggleMessageReaction(
    auth.communityId,
    roomId,
    messageId,
    auth.redditUserId,
    emoji
  );
  await publishRoomEvent(roomId, 'REACTION_UPDATED', messageId, { roomId });
  return reactions;
};

export const togglePinMessage = async (
  auth: AuthContext,
  roomId: string,
  messageId: string
): Promise<{ pinnedMessageId: string | null }> => {
  const room = await getRoomById(auth.communityId, roomId);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found.', 404);
  const member = await getRoomMember(auth.communityId, roomId, auth.redditUserId);
  if (!hasModPower(member?.role, auth.isSubredditMod)) {
    throw new AppError('FORBIDDEN', 'Only hosts or moderators can pin messages.', 403);
  }
  const msg = await getRawMessage(auth.communityId, roomId, messageId);
  if (!msg || msg.deletedAt) {
    throw new AppError('MESSAGE_NOT_FOUND', 'Message not found.', 404);
  }
  const nextPin = room.pinnedMessageId === messageId ? null : messageId;
  await updateRoomFields(auth.communityId, roomId, {
    pinnedMessageId: nextPin ?? '',
  });
  await publishRoomEvent(roomId, 'PIN_UPDATED', messageId, {
    pinnedMessageId: nextPin,
  });
  return { pinnedMessageId: nextPin };
};
