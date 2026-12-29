import { Hono } from 'hono';
import { resolveAuth } from '../middleware/auth';
import { handleError, ok } from '../middleware/errorHandler';
import { readJsonObject } from '../middleware/validation';
import {
  claimDailyReward,
  getRewardStatus,
  sendGift,
} from '../services/RewardService';

export const rewardRoutes: Hono = new Hono();

rewardRoutes.get('/rewards', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await getRewardStatus(auth));
  } catch (error) {
    return handleError(c, error);
  }
});

rewardRoutes.post('/rewards/claim', async (c) => {
  try {
    const auth = await resolveAuth();
    return ok(c, await claimDailyReward(auth));
  } catch (error) {
    return handleError(c, error);
  }
});

rewardRoutes.post('/gifts', async (c) => {
  try {
    const auth = await resolveAuth();
    const body = await readJsonObject(c);
    return ok(c, await sendGift(auth, body), 201);
  } catch (error) {
    return handleError(c, error);
  }
});
