import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { handleError, ok } from '../middleware/errorHandler';
import { readJsonObject } from '../middleware/validation';
import {
  createClan,
  getClanDetails,
  joinOrLeaveClan,
  listClans,
  postClanUpdate,
  updateClanMemberRole,
} from '../services/ClanService';

export const clanRoutes: Hono = new Hono();

clanRoutes.get('/clans', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await listClans(auth));
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.post('/clans', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    return ok(c, await createClan(auth, body), 201);
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.get('/clans/:clanId', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await getClanDetails(auth, c.req.param('clanId')));
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.post('/clans/:clanId/join', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await joinOrLeaveClan(auth, c.req.param('clanId'), true));
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.delete('/clans/:clanId/join', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await joinOrLeaveClan(auth, c.req.param('clanId'), false));
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.post('/clans/:clanId/updates', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    return ok(c, await postClanUpdate(auth, c.req.param('clanId'), body), 201);
  } catch (error) {
    return handleError(c, error);
  }
});

clanRoutes.patch('/clans/:clanId/members/:userId/role', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    return ok(
      c,
      await updateClanMemberRole(
        auth,
        c.req.param('clanId'),
        c.req.param('userId'),
        body.role
      )
    );
  } catch (error) {
    return handleError(c, error);
  }
});
