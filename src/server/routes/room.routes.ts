import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { handleError, ok } from '../middleware/errorHandler';
import { checkRateLimit } from '../middleware/rateLimit';
import { readJsonObject } from '../middleware/validation';
import {
  createRoom,
  endRoom,
  getRoomDetails,
  joinByInviteCode,
  joinRoom,
  leaveRoom,
  listRoomMembers,
  listRooms,
  setHandRaised,
  setMemberRank,
  setSpeakerPermission,
  updateMemberRole,
  updateRoomSettings,
} from '../services/RoomService';

export const roomRoutes: Hono = new Hono();

roomRoutes.get('/rooms', async (c) => {
  try {
    const auth = await resolveAuth();
    const search = c.req.query('search');
    const category = c.req.query('category');
    const sortRaw = c.req.query('sort');
    const sort =
      sortRaw === 'trending' || sortRaw === 'newest' ? sortRaw : 'active';
    const offsetRaw = Number.parseInt(c.req.query('offset') ?? '0', 10);
    const limitRaw = Number.parseInt(c.req.query('limit') ?? '12', 10);
    const data = await listRooms(auth, {
      ...(search !== undefined ? { search } : {}),
      ...(category !== undefined ? { category } : {}),
      sort,
      offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
      limit: Number.isFinite(limitRaw) ? limitRaw : 12,
    });
    return ok(c, data);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms', async (c) => {
  try {
    const auth = await resolveAuth();
    await checkRateLimit(auth.communityId, 'create_room', auth.redditUserId, 5, 60);
    const body = await readJsonObject(c);
    const room = await createRoom(auth, body);
    return ok(c, room, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms/join-by-code', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const code = typeof body.inviteCode === 'string' ? body.inviteCode : '';
    const room = await joinByInviteCode(auth, code);
    return ok(c, room);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.get('/rooms/:roomId', async (c) => {
  try {
    const auth = await resolveAuth();
    const inviteCode = c.req.query('inviteCode');
    const room = await getRoomDetails(auth, c.req.param('roomId'), inviteCode);
    return ok(c, room);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.patch('/rooms/:roomId', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const room = await updateRoomSettings(auth, c.req.param('roomId'), body);
    return ok(c, room);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms/:roomId/join', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const inviteCode =
      typeof body.inviteCode === 'string' ? body.inviteCode : undefined;
    const room = await joinRoom(auth, c.req.param('roomId'), inviteCode);
    return ok(c, room);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms/:roomId/leave', async (c) => {
  try {
    const auth = await resolveAuth();
    await leaveRoom(auth, c.req.param('roomId'));
    return ok(c, { left: true });
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms/:roomId/end', async (c) => {
  try {
    const auth = await resolveAuth();
    const room = await endRoom(auth, c.req.param('roomId'));
    return ok(c, room);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.get('/rooms/:roomId/members', async (c) => {
  try {
    const auth = await resolveAuth();
    const members = await listRoomMembers(auth, c.req.param('roomId'));
    return ok(c, members);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.patch('/rooms/:roomId/members/:userId/role', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const member = await updateMemberRole(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      body.role
    );
    return ok(c, member);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.post('/rooms/:roomId/hand', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const member = await setHandRaised(
      auth,
      c.req.param('roomId'),
      body.raised === true
    );
    return ok(c, member);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.patch('/rooms/:roomId/members/:userId/speak', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const member = await setSpeakerPermission(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      body.canSpeak === true
    );
    return ok(c, member);
  } catch (error) {
    return handleError(c, error);
  }
});

roomRoutes.patch('/rooms/:roomId/members/:userId/rank', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const member = await setMemberRank(
      auth,
      c.req.param('roomId'),
      c.req.param('userId'),
      body.rank
    );
    return ok(c, member);
  } catch (error) {
    return handleError(c, error);
  }
});
