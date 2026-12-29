import type { EventItem, EventStatus } from '../../shared/types/index';
import { validateCreateEventInput } from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  getEventById,
  hasEventRsvp,
  listEvents,
  saveEvent,
  setEventRsvp,
  updateEventStatus,
} from '../repositories/EventRepository';
import {
  getFollowerIds,
  incrementUserStat,
  pushNotification,
  pushSocialActivity,
} from '../repositories/UserRepository';
import { makeId } from '../repositories/utils';
import { publishCommunityEvent } from './RealtimeService';
import { createRoom } from './RoomService';
import { evaluateAndAwardBadges } from './UserService';

export const createEvent = async (
  auth: AuthContext,
  rawBody: unknown
): Promise<EventItem> => {
  const parsed = validateCreateEventInput(rawBody);
  if (!parsed.ok) {
    throw new AppError('VALIDATION_ERROR', parsed.message, 400);
  }
  const input = parsed.value;

  let linkedRoomId: string | null = input.roomId;
  if (input.createRoom && !linkedRoomId) {
    const room = await createRoom(auth, {
      title: input.title.slice(0, 60),
      description: input.description.slice(0, 300),
      category: input.category,
      visibility: 'COMMUNITY',
      maxParticipants: Math.min(200, input.maxAttendees),
      slowModeSec: 0,
      rules: 'Event hangout — be respectful and have fun!',
      scheduledStartAt: input.startAt,
    });
    linkedRoomId = room.roomId;
  }

  const eventId = makeId('event');
  const event: EventItem = {
    eventId,
    communityId: auth.communityId,
    title: input.title,
    description: input.description,
    category: input.category,
    hostId: auth.redditUserId,
    hostUsername: auth.username,
    hostAvatarUrl: auth.avatarUrl,
    roomId: linkedRoomId,
    startAt: input.startAt,
    endAt: input.endAt,
    maxAttendees: input.maxAttendees,
    rsvpCount: 1,
    status: 'SCHEDULED',
    createdAt: Date.now(),
  };

  await saveEvent(event);
  await setEventRsvp(auth.communityId, eventId, auth.redditUserId, true);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'eventsCreated', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 20);
  await evaluateAndAwardBadges(auth.communityId, auth.redditUserId);

  await pushSocialActivity(auth.communityId, {
    type: 'EVENT_CREATED',
    actorId: auth.redditUserId,
    actorUsername: auth.username,
    actorAvatarUrl: auth.avatarUrl,
    title: event.title,
    subtitle: `${event.category} event scheduled`,
    entityId: eventId,
  });

  const followers = await getFollowerIds(auth.communityId, auth.redditUserId, 50);
  await Promise.all(
    followers.map((fId) =>
      pushNotification(auth.communityId, fId, {
        type: 'EVENT_CREATED',
        title: `u/${auth.username} posted an event 🎉`,
        body: event.title,
        entityId: eventId,
      })
    )
  );

  await publishCommunityEvent(auth.communityId, 'EVENT_UPDATED', eventId, {
    status: 'SCHEDULED',
  });

  return { ...event, isRsvped: true };
};

export const getCommunityEvents = async (
  auth: AuthContext
): Promise<{ upcoming: EventItem[]; past: EventItem[] }> => {
  const all = await listEvents(auth.communityId, auth.redditUserId, 50);
  const upcoming = all
    .filter((e) => e.status === 'SCHEDULED' || e.status === 'LIVE')
    .sort((a, b) => a.startAt - b.startAt);
  const past = all
    .filter((e) => e.status === 'COMPLETED' || e.status === 'CANCELLED')
    .sort((a, b) => b.startAt - a.startAt);
  return { upcoming, past };
};

export const rsvpEvent = async (
  auth: AuthContext,
  eventId: string,
  join: boolean
): Promise<EventItem> => {
  const event = await getEventById(auth.communityId, eventId, auth.redditUserId);
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.', 404);
  if (event.status === 'CANCELLED' || event.status === 'COMPLETED') {
    throw new AppError('EVENT_CLOSED', 'This event is no longer open for RSVP.', 409);
  }
  const already = await hasEventRsvp(auth.communityId, eventId, auth.redditUserId);
  if (join && !already && event.rsvpCount >= event.maxAttendees) {
    throw new AppError('EVENT_FULL', 'This event is full.', 409);
  }
  if (join !== already) {
    await setEventRsvp(auth.communityId, eventId, auth.redditUserId, join);
    await publishCommunityEvent(auth.communityId, 'EVENT_UPDATED', eventId, {});
  }
  const updated = await getEventById(auth.communityId, eventId, auth.redditUserId);
  return updated ?? event;
};

export const changeEventStatus = async (
  auth: AuthContext,
  eventId: string,
  status: EventStatus
): Promise<EventItem> => {
  const event = await getEventById(auth.communityId, eventId, auth.redditUserId);
  if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.', 404);
  if (event.hostId !== auth.redditUserId && !auth.isSubredditMod) {
    throw new AppError('FORBIDDEN', 'Only the event host can update status.', 403);
  }
  await updateEventStatus(auth.communityId, eventId, status);
  await publishCommunityEvent(auth.communityId, 'EVENT_UPDATED', eventId, { status });
  const updated = await getEventById(auth.communityId, eventId, auth.redditUserId);
  return updated ?? { ...event, status };
};
