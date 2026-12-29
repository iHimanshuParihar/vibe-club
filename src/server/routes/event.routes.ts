import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { AppError, handleError, ok } from '../middleware/errorHandler';
import { checkRateLimit } from '../middleware/rateLimit';
import { getEventById } from '../repositories/EventRepository';
import {
  changeEventStatus,
  createEvent,
  getCommunityEvents,
  rsvpEvent,
} from '../services/EventService';

export const eventRoutes: Hono = new Hono();

eventRoutes.get('/events', async (c) => {
  try {
    const auth = await resolveAuth();
    const data = await getCommunityEvents(auth);
    return ok(c, data);
  } catch (error) {
    return handleError(c, error);
  }
});

eventRoutes.post('/events', async (c) => {
  try {
    const auth = await resolveAuth();
    await checkRateLimit(auth.communityId, 'create_event', auth.redditUserId, 5, 120);
    const body: unknown = await c.req.json();
    const event = await createEvent(auth, body);
    return ok(c, event, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

eventRoutes.get('/events/:eventId', async (c) => {
  try {
    const auth = await resolveAuth();
    const event = await getEventById(
      auth.communityId,
      c.req.param('eventId'),
      auth.redditUserId
    );
    if (!event) throw new AppError('EVENT_NOT_FOUND', 'Event not found.', 404);
    return ok(c, event);
  } catch (error) {
    return handleError(c, error);
  }
});

eventRoutes.patch('/events/:eventId', async (c) => {
  try {
    const auth = await resolveAuth();
    const body: unknown = await c.req.json();
    const status =
      typeof body === 'object' && body !== null && 'status' in body
        ? body.status
        : null;
    if (
      status !== 'SCHEDULED' &&
      status !== 'LIVE' &&
      status !== 'COMPLETED' &&
      status !== 'CANCELLED'
    ) {
      throw new AppError('VALIDATION_ERROR', 'Invalid event status.', 400);
    }
    const event = await changeEventStatus(auth, c.req.param('eventId'), status);
    return ok(c, event);
  } catch (error) {
    return handleError(c, error);
  }
});

eventRoutes.post('/events/:eventId/join', async (c) => {
  try {
    const auth = await resolveAuth();
    const event = await rsvpEvent(auth, c.req.param('eventId'), true);
    return ok(c, event);
  } catch (error) {
    return handleError(c, error);
  }
});

eventRoutes.delete('/events/:eventId/join', async (c) => {
  try {
    const auth = await resolveAuth();
    const event = await rsvpEvent(auth, c.req.param('eventId'), false);
    return ok(c, event);
  } catch (error) {
    return handleError(c, error);
  }
});
