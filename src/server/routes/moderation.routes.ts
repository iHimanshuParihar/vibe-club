import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { AppError, handleError, ok } from '../middleware/errorHandler';
import { readJsonObject } from '../middleware/validation';
import {
  banMemberFromRoom,
  getModerationLogs,
  getModerationReports,
  muteRoomMember,
  removeMemberFromRoom,
  reviewReport,
  submitReport,
} from '../services/ModerationService';

export const moderationRoutes: Hono = new Hono();

moderationRoutes.post('/reports', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const report = await submitReport(auth, body);
    return ok(c, report, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.get('/moderation/reports', async (c) => {
  try {
    const auth = await resolveAuth();
    const status = c.req.query('status') === 'ALL' ? 'ALL' : 'OPEN';
    const reports = await getModerationReports(auth, status);
    return ok(c, reports);
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.patch('/moderation/reports/:reportId', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    if (body.status !== 'RESOLVED' && body.status !== 'DISMISSED') {
      throw new AppError('VALIDATION_ERROR', 'Invalid resolution status.', 400);
    }
    const updated = await reviewReport(
      auth,
      c.req.param('reportId'),
      body.status
    );
    return ok(c, updated);
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.get('/moderation/logs', async (c) => {
  try {
    const auth = await resolveAuth();
    const logs = await getModerationLogs(auth);
    return ok(c, logs);
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.post('/rooms/:roomId/members/:userId/mute', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const duration =
      typeof body.durationMinutes === 'number' ? body.durationMinutes : 10;
    const reason = typeof body.reason === 'string' ? body.reason : '';
    await muteRoomMember(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      true,
      duration,
      reason
    );
    return ok(c, { muted: true });
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.delete('/rooms/:roomId/members/:userId/mute', async (c) => {
  try {
    const auth = await resolveAuth();
    await muteRoomMember(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      false
    );
    return ok(c, { muted: false });
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.post('/rooms/:roomId/members/:userId/remove', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const reason = typeof body.reason === 'string' ? body.reason : '';
    await removeMemberFromRoom(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      reason
    );
    return ok(c, { removed: true });
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.post('/rooms/:roomId/members/:userId/ban', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const reason = typeof body.reason === 'string' ? body.reason : '';
    await banMemberFromRoom(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      true,
      reason
    );
    return ok(c, { banned: true });
  } catch (error) {
    return handleError(c, error);
  }
});

moderationRoutes.delete('/rooms/:roomId/members/:userId/ban', async (c) => {
  try {
    const auth = await resolveAuth();
    await banMemberFromRoom(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      false
    );
    return ok(c, { banned: false });
  } catch (error) {
    return handleError(c, error);
  }
});
