import { redis } from '@devvit/web/server';
import { redisKeys } from '../repositories/redisKeys';
import { AppError } from './errorHandler';

export const checkRateLimit = async (
  communityId: string,
  bucket: string,
  userId: string,
  maxRequests: number,
  windowSeconds: number
): Promise<void> => {
  const key = redisKeys.rateLimit(communityId, bucket, userId);
  const count = await redis.incrBy(key, 1);
  if (count === 1) {
    await redis.expire(key, windowSeconds);
  }
  if (count > maxRequests) {
    throw new AppError(
      'RATE_LIMITED',
      'Whoa, slow down a bit! Try again in a few seconds.',
      429
    );
  }
};
