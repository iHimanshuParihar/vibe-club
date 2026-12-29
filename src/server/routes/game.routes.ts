import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { handleError, ok } from '../middleware/errorHandler';
import { checkRateLimit } from '../middleware/rateLimit';
import { readJsonObject } from '../middleware/validation';
import {
  createGame,
  getGame,
  listGames,
  listPendingScenarios,
  performGameAction,
  reviewScenario,
  submitScenario,
} from '../services/GameService';

export const gameRoutes: Hono = new Hono();

gameRoutes.get('/games', async (c) => {
  try {
    const auth = await resolveAuth();
    const roomId = c.req.query('roomId');
    const games = await listGames(auth, roomId);
    return ok(c, games);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.post('/games', async (c) => {
  try {
    const auth = await resolveAuth();
    await checkRateLimit(auth.communityId, 'create_game', auth.redditUserId, 6, 60);
    const body = await readJsonObject(c);
    const game = await createGame(auth, body);
    return ok(c, game, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.get('/games/scenarios', async (c) => {
  try {
    const auth = await resolveAuth();
    const pending = await listPendingScenarios(auth);
    return ok(c, pending);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.post('/games/scenarios', async (c) => {
  try {
    const auth = await resolveAuth();
    await checkRateLimit(auth.communityId, 'scenario', auth.redditUserId, 5, 120);
    const body = await readJsonObject(c);
    const scenario = await submitScenario(auth, body.text);
    return ok(c, scenario, 201);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.post('/games/scenarios/:scenarioId/review', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const updated = await reviewScenario(
      auth,
      c.req.param('scenarioId'),
      body.approve === true
    );
    return ok(c, updated);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.get('/games/:gameId', async (c) => {
  try {
    const auth = await resolveAuth();
    const game = await getGame(auth, c.req.param('gameId'));
    return ok(c, game);
  } catch (error) {
    return handleError(c, error);
  }
});

gameRoutes.post('/games/:gameId/action', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    const game = await performGameAction(auth, c.req.param('gameId'), body);
    return ok(c, game);
  } catch (error) {
    return handleError(c, error);
  }
});
