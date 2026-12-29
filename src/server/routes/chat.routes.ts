import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { handleError, ok } from '../middleware/errorHandler';
import { readJsonObject } from '../middleware/validation';
import {
  deleteMessage,
  editMessage,
  getRoomMessages,
  reactToMessage,
  sendMessage,
  togglePinMessage,
} from '../services/ChatService';

export const chatRoutes: Hono = new Hono();

chatRoutes.get('/rooms/:roomId/messages', async (c) => {
  try {
    const auth = await resolveAuth();
    const beforeRaw = c.req.query('before');
    const limitRaw = c.req.query('limit');
    const before =
      beforeRaw !== undefined ? Number.parseInt(beforeRaw, 10) : undefined;
    const limit =
      limitRaw !== undefined ? Number.parseInt(limitRaw, 10) : undefined;
    const data = await getRoomMessages(
      auth,
      c.req.param('roomId'),
      before !== undefined && Number.isFinite(before) ? before : undefined,
      limit !== undefined && Number.isFinite(limit) ? limit : undefined
    );
    return ok(c, data);
  } catch (error) {
    return handleError(c, error);
  }
});

chatRoutes.post('/rooms/:roomId/messages', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const msg = await sendMessage(auth, c.req.param('roomId'), body);
    return ok(c, msg, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

chatRoutes.patch('/rooms/:roomId/messages/:messageId', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const msg = await editMessage(
      auth,
      c.req.param('roomId'),
      c.req.param('messageId'),
      body.content
    );
    return ok(c, msg);
  } catch (error) {
    return handleError(c, error);
  }
});

chatRoutes.delete('/rooms/:roomId/messages/:messageId', async (c) => {
  try {
    const auth = await resolveAuth();
    await deleteMessage(auth, c.req.param('roomId'), c.req.param('messageId'));
    return ok(c, { deleted: true });
  } catch (error) {
    return handleError(c, error);
  }
});

chatRoutes.post('/rooms/:roomId/messages/:messageId/react', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const reactions = await reactToMessage(
      auth,
      c.req.param('roomId'),
      c.req.param('messageId'),
      body.emoji
    );
    return ok(c, { reactions });
  } catch (error) {
    return handleError(c, error);
  }
});

chatRoutes.post('/rooms/:roomId/messages/:messageId/pin', async (c) => {
  try {
    const auth = await resolveAuth();
    const result = await togglePinMessage(
      auth,
      c.req.param('roomId'),
      c.req.param('messageId')
    );
    return ok(c, result);
  } catch (error) {
    return handleError(c, error);
  }
});
