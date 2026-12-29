import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import type { TaskResponse } from '@devvit/web/server';
import { getActiveRoomIds, refreshRoomTrending } from '../repositories/RoomRepository';
import { listEvents, updateEventStatus } from '../repositories/EventRepository';

export const schedulerRoutes: Hono = new Hono();

schedulerRoutes.post('/room-cleanup', async (c) => {
  const communityId = context.subredditId;
  if (!communityId) {
    return c.json<TaskResponse>({}, 200);
  }
  try {
    // Refresh trending scores for active rooms
    const { ids } = await getActiveRoomIds(communityId, 0, 50, 'active');
    await Promise.all(ids.map((id) => refreshRoomTrending(communityId, id)));

    // Sync event statuses (scheduled -> live -> completed)
    const now = Date.now();
    const events = await listEvents(communityId, 'system', 50);
    for (const evt of events) {
      if (evt.status === 'SCHEDULED' && now >= evt.startAt && now < evt.endAt) {
        await updateEventStatus(communityId, evt.eventId, 'LIVE');
      } else if (
        (evt.status === 'SCHEDULED' || evt.status === 'LIVE') &&
        now >= evt.endAt
      ) {
        await updateEventStatus(communityId, evt.eventId, 'COMPLETED');
      }
    }
  } catch (err) {
    console.warn('[VIBE CLUB] Scheduler cleanup error:', err);
  }
  return c.json<TaskResponse>({}, 200);
});
