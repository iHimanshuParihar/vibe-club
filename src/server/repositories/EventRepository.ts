import { redis } from '@devvit/web/server';
import { isValidCategory } from '../../shared/validators/index';
import type { EventItem, EventStatus } from '../../shared/types/index';
import { redisKeys } from './redisKeys';
import { parseIntSafe } from './utils';

const isEventStatus = (v: string | undefined): v is EventStatus =>
  v === 'SCHEDULED' || v === 'LIVE' || v === 'COMPLETED' || v === 'CANCELLED';

const mapEvent = (raw: Record<string, string>): EventItem | null => {
  if (!raw.eventId || !raw.communityId) return null;
  const now = Date.now();
  const startAt = parseIntSafe(raw.startAt, now);
  const endAt = parseIntSafe(raw.endAt, now + 3_600_000);
  let status: EventStatus = isEventStatus(raw.status) ? raw.status : 'SCHEDULED';

  // Derive live/completed state automatically without requiring a browser open
  if (status === 'SCHEDULED' && now >= startAt && now < endAt) {
    status = 'LIVE';
  } else if ((status === 'SCHEDULED' || status === 'LIVE') && now >= endAt) {
    status = 'COMPLETED';
  }

  return {
    eventId: raw.eventId,
    communityId: raw.communityId,
    title: raw.title ?? 'Community Event',
    description: raw.description ?? '',
    category: isValidCategory(raw.category) ? raw.category : 'General',
    hostId: raw.hostId ?? '',
    hostUsername: raw.hostUsername ?? 'host',
    hostAvatarUrl: raw.hostAvatarUrl ? raw.hostAvatarUrl : null,
    roomId: raw.roomId ? raw.roomId : null,
    startAt,
    endAt,
    maxAttendees: parseIntSafe(raw.maxAttendees, 100),
    rsvpCount: parseIntSafe(raw.rsvpCount, 0),
    status,
    createdAt: parseIntSafe(raw.createdAt, now),
  };
};

export const saveEvent = async (event: EventItem): Promise<void> => {
  await redis.hSet(redisKeys.event(event.communityId, event.eventId), {
    eventId: event.eventId,
    communityId: event.communityId,
    title: event.title,
    description: event.description,
    category: event.category,
    hostId: event.hostId,
    hostUsername: event.hostUsername,
    hostAvatarUrl: event.hostAvatarUrl ?? '',
    roomId: event.roomId ?? '',
    startAt: String(event.startAt),
    endAt: String(event.endAt),
    maxAttendees: String(event.maxAttendees),
    rsvpCount: String(event.rsvpCount),
    status: event.status,
    createdAt: String(event.createdAt),
  });
  await redis.zAdd(redisKeys.eventsIndex(event.communityId), {
    member: event.eventId,
    score: event.startAt,
  });
};

export const getEventById = async (
  communityId: string,
  eventId: string,
  viewerId?: string
): Promise<EventItem | null> => {
  const raw = await redis.hGetAll(redisKeys.event(communityId, eventId));
  const event = mapEvent(raw);
  if (!event) return null;
  if (viewerId) {
    const score = await redis.zScore(redisKeys.eventRsvps(communityId, eventId), viewerId);
    event.isRsvped = score !== undefined;
  }
  return event;
};

export const listEvents = async (
  communityId: string,
  viewerId: string,
  limit = 40
): Promise<EventItem[]> => {
  const rows = await redis.zRange(
    redisKeys.eventsIndex(communityId),
    0,
    Math.max(0, limit - 1),
    { by: 'rank', reverse: true }
  );
  if (rows.length === 0) return [];
  const items = await Promise.all(
    rows.map((r) => getEventById(communityId, r.member, viewerId))
  );
  return items.filter((e): e is EventItem => e !== null);
};

export const setEventRsvp = async (
  communityId: string,
  eventId: string,
  userId: string,
  join: boolean
): Promise<number> => {
  const rsvpKey = redisKeys.eventRsvps(communityId, eventId);
  const userRsvpKey = redisKeys.userRsvps(communityId, userId);
  if (join) {
    const now = Date.now();
    await Promise.all([
      redis.zAdd(rsvpKey, { member: userId, score: now }),
      redis.zAdd(userRsvpKey, { member: eventId, score: now }),
    ]);
  } else {
    await Promise.all([
      redis.zRem(rsvpKey, [userId]),
      redis.zRem(userRsvpKey, [eventId]),
    ]);
  }
  const count = await redis.zCard(rsvpKey);
  await redis.hSet(redisKeys.event(communityId, eventId), { rsvpCount: String(count) });
  return count;
};

export const hasEventRsvp = async (
  communityId: string,
  eventId: string,
  userId: string
): Promise<boolean> => {
  const score = await redis.zScore(redisKeys.eventRsvps(communityId, eventId), userId);
  return score !== undefined;
};

export const updateEventStatus = async (
  communityId: string,
  eventId: string,
  status: EventStatus
): Promise<void> => {
  await redis.hSet(redisKeys.event(communityId, eventId), { status });
};

export const getRsvpUserIds = async (
  communityId: string,
  eventId: string
): Promise<string[]> => {
  const rows = await redis.zRange(redisKeys.eventRsvps(communityId, eventId), 0, 199, {
    by: 'rank',
  });
  return rows.map((r) => r.member);
};
