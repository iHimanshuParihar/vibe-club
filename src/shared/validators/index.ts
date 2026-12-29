import { LIMITS, QUICK_REACTIONS, ROOM_CATEGORIES } from '../constants/index';
import type { RoomCategory } from '../constants/index';
import type { GameType, ReportReason, RoomRole, RoomVisibility } from '../types/index';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; message: string };

export const sanitizePlainText = (raw: string): string => {
  const normalized = raw.replace(/\r\n/g, '\n');
  let out = '';
  for (let i = 0; i < normalized.length; i += 1) {
    const code = normalized.charCodeAt(i);
    if (
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31) ||
      code === 127
    ) {
      continue;
    }
    out += normalized[i] ?? '';
  }
  return out.trim();
};

export const isValidCategory = (value: unknown): value is RoomCategory =>
  typeof value === 'string' &&
  ROOM_CATEGORIES.some((cat) => cat === value);

export const isValidVisibility = (value: unknown): value is RoomVisibility =>
  value === 'COMMUNITY' || value === 'PRIVATE';

export const isValidReportReason = (value: unknown): value is ReportReason =>
  value === 'SPAM' ||
  value === 'HARASSMENT' ||
  value === 'HATE_SPEECH' ||
  value === 'INAPPROPRIATE' ||
  value === 'OFF_TOPIC' ||
  value === 'OTHER';

export const isValidReaction = (value: unknown): value is string =>
  typeof value === 'string' &&
  QUICK_REACTIONS.some((emoji) => emoji === value);

export const isValidRoomRole = (value: unknown): value is RoomRole =>
  value === 'HOST' ||
  value === 'CO_HOST' ||
  value === 'MODERATOR' ||
  value === 'MEMBER' ||
  value === 'RESTRICTED';

export const isValidGameType = (value: unknown): value is GameType =>
  value === 'WOULD_YOU_RATHER' ||
  value === 'RED_GREEN_FLAG' ||
  value === 'QUICK_QUIZ' ||
  value === 'GUESS_THE_WORD';

export type CreateRoomInput = {
  title: string;
  description: string;
  category: RoomCategory;
  visibility: RoomVisibility;
  maxParticipants: number;
  slowModeSec: number;
  rules: string;
  scheduledStartAt: number | null;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export const validateCreateRoomInput = (
  raw: unknown
): ValidationResult<CreateRoomInput> => {
  if (!isRecord(raw)) {
    return { ok: false, message: 'Invalid room payload.' };
  }

  const title = typeof raw.title === 'string' ? sanitizePlainText(raw.title) : '';
  if (title.length < 3 || title.length > LIMITS.ROOM_TITLE_MAX) {
    return {
      ok: false,
      message: `Room title must be 3–${LIMITS.ROOM_TITLE_MAX} characters.`,
    };
  }

  const description =
    typeof raw.description === 'string' ? sanitizePlainText(raw.description) : '';
  if (description.length > LIMITS.ROOM_DESC_MAX) {
    return {
      ok: false,
      message: `Description must be ${LIMITS.ROOM_DESC_MAX} characters or less.`,
    };
  }

  const category = raw.category;
  if (!isValidCategory(category)) {
    return { ok: false, message: 'Please pick a valid room category.' };
  }

  const visibility: RoomVisibility =
    raw.visibility === undefined
      ? 'COMMUNITY'
      : isValidVisibility(raw.visibility)
        ? raw.visibility
        : 'COMMUNITY';

  const maxRaw =
    typeof raw.maxParticipants === 'number'
      ? Math.floor(raw.maxParticipants)
      : 50;
  if (
    Number.isNaN(maxRaw) ||
    maxRaw < LIMITS.ROOM_MIN_PARTICIPANTS ||
    maxRaw > LIMITS.ROOM_MAX_PARTICIPANTS
  ) {
    return {
      ok: false,
      message: `Max participants must be between ${LIMITS.ROOM_MIN_PARTICIPANTS} and ${LIMITS.ROOM_MAX_PARTICIPANTS}.`,
    };
  }

  const slowModeRaw =
    typeof raw.slowModeSec === 'number' ? Math.floor(raw.slowModeSec) : 0;
  const slowModeSec = Math.max(0, Math.min(60, Number.isNaN(slowModeRaw) ? 0 : slowModeRaw));

  const rules = typeof raw.rules === 'string' ? sanitizePlainText(raw.rules) : '';
  if (rules.length > LIMITS.ROOM_RULES_MAX) {
    return {
      ok: false,
      message: `Room rules must be ${LIMITS.ROOM_RULES_MAX} characters or less.`,
    };
  }

  let scheduledStartAt: number | null = null;
  if (typeof raw.scheduledStartAt === 'number' && Number.isFinite(raw.scheduledStartAt)) {
    if (raw.scheduledStartAt > Date.now() - 60_000) {
      scheduledStartAt = raw.scheduledStartAt;
    } else {
      return { ok: false, message: 'Scheduled start time must be in the future.' };
    }
  }

  return {
    ok: true,
    value: {
      title,
      description,
      category,
      visibility,
      maxParticipants: maxRaw,
      slowModeSec,
      rules,
      scheduledStartAt,
    },
  };
};

export const validateChatMessage = (
  raw: unknown
): ValidationResult<{
  content: string;
  replyToId: string | null;
  clientNonce: string | null;
}> => {
  if (!isRecord(raw)) {
    return { ok: false, message: 'Invalid message payload.' };
  }
  const content =
    typeof raw.content === 'string' ? sanitizePlainText(raw.content) : '';
  if (content.length === 0) {
    return { ok: false, message: 'Message cannot be empty.' };
  }
  if (content.length > LIMITS.MESSAGE_MAX_LENGTH) {
    return {
      ok: false,
      message: `Message cannot exceed ${LIMITS.MESSAGE_MAX_LENGTH} characters.`,
    };
  }
  const replyToId =
    typeof raw.replyToId === 'string' && raw.replyToId.trim().length > 0
      ? raw.replyToId.trim().slice(0, 80)
      : null;
  const clientNonce =
    typeof raw.clientNonce === 'string' && raw.clientNonce.trim().length > 0
      ? raw.clientNonce.trim().slice(0, 80)
      : null;

  return { ok: true, value: { content, replyToId, clientNonce } };
};

export type CreateEventInput = {
  title: string;
  description: string;
  category: RoomCategory;
  startAt: number;
  endAt: number;
  maxAttendees: number;
  roomId: string | null;
  createRoom: boolean;
};

export const validateCreateEventInput = (
  raw: unknown
): ValidationResult<CreateEventInput> => {
  if (!isRecord(raw)) {
    return { ok: false, message: 'Invalid event payload.' };
  }
  const title = typeof raw.title === 'string' ? sanitizePlainText(raw.title) : '';
  if (title.length < 3 || title.length > LIMITS.EVENT_TITLE_MAX) {
    return {
      ok: false,
      message: `Event title must be 3–${LIMITS.EVENT_TITLE_MAX} characters.`,
    };
  }
  const description =
    typeof raw.description === 'string' ? sanitizePlainText(raw.description) : '';
  if (description.length > LIMITS.EVENT_DESC_MAX) {
    return {
      ok: false,
      message: `Event description must be ${LIMITS.EVENT_DESC_MAX} characters or less.`,
    };
  }
  if (!isValidCategory(raw.category)) {
    return { ok: false, message: 'Choose a valid event category.' };
  }
  const startAt = typeof raw.startAt === 'number' ? raw.startAt : 0;
  const endAt = typeof raw.endAt === 'number' ? raw.endAt : 0;
  if (!Number.isFinite(startAt) || !Number.isFinite(endAt)) {
    return { ok: false, message: 'Valid start and end times are required.' };
  }
  if (startAt < Date.now() - 5 * 60_000) {
    return { ok: false, message: 'Event start time must be in the future.' };
  }
  if (endAt <= startAt + 10 * 60_000) {
    return { ok: false, message: 'Event must last at least 10 minutes.' };
  }
  const maxRaw =
    typeof raw.maxAttendees === 'number' ? Math.floor(raw.maxAttendees) : 100;
  const maxAttendees = Math.max(
    2,
    Math.min(LIMITS.EVENT_MAX_RSVP, Number.isNaN(maxRaw) ? 100 : maxRaw)
  );
  const roomId =
    typeof raw.roomId === 'string' && raw.roomId.trim().length > 0
      ? raw.roomId.trim().slice(0, 80)
      : null;
  const createRoom = raw.createRoom === true;

  return {
    ok: true,
    value: {
      title,
      description,
      category: raw.category,
      startAt,
      endAt,
      maxAttendees,
      roomId,
      createRoom,
    },
  };
};

export const validateReportInput = (
  raw: unknown
): ValidationResult<{
  roomId: string | null;
  reportedUserId: string | null;
  messageId: string | null;
  reason: ReportReason;
  details: string;
}> => {
  if (!isRecord(raw)) {
    return { ok: false, message: 'Invalid report payload.' };
  }
  if (!isValidReportReason(raw.reason)) {
    return { ok: false, message: 'Please choose a valid report reason.' };
  }
  const details =
    typeof raw.details === 'string' ? sanitizePlainText(raw.details) : '';
  if (details.length > LIMITS.REPORT_DETAILS_MAX) {
    return {
      ok: false,
      message: `Details must be ${LIMITS.REPORT_DETAILS_MAX} characters or less.`,
    };
  }
  const roomId =
    typeof raw.roomId === 'string' && raw.roomId.trim().length > 0
      ? raw.roomId.trim()
      : null;
  const reportedUserId =
    typeof raw.reportedUserId === 'string' && raw.reportedUserId.trim().length > 0
      ? raw.reportedUserId.trim()
      : null;
  const messageId =
    typeof raw.messageId === 'string' && raw.messageId.trim().length > 0
      ? raw.messageId.trim()
      : null;

  if (!roomId && !reportedUserId && !messageId) {
    return {
      ok: false,
      message: 'A room, user, or message must be specified.',
    };
  }

  return {
    ok: true,
    value: { roomId, reportedUserId, messageId, reason: raw.reason, details },
  };
};
