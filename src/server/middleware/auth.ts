import { context, redis, reddit } from '@devvit/web/server';
import { redisKeys } from '../repositories/redisKeys';
import { AppError } from './errorHandler';

export type AuthContext = {
  redditUserId: string;
  username: string;
  avatarUrl: string | null;
  communityId: string;
  subredditName: string;
  isSubredditMod: boolean;
};

const checkIsSubredditMod = async (
  communityId: string,
  subredditName: string,
  userId: string,
  username: string
): Promise<boolean> => {
  const cacheKey = redisKeys.userModCache(communityId, userId);
  const cached = await redis.get(cacheKey);
  if (cached === '1') return true;
  if (cached === '0') return false;

  try {
    const mods = await reddit
      .getModerators({ subredditName, username })
      .all();
    const isMod = mods.some((m) => m.username.toLowerCase() === username.toLowerCase());
    await redis.set(cacheKey, isMod ? '1' : '0', {
      expiration: new Date(Date.now() + 5 * 60_000),
    });
    return isMod;
  } catch {
    return false;
  }
};

export const resolveAuth = async (): Promise<AuthContext> => {
  const communityId = context.subredditId;
  const subredditName = context.subredditName ?? 'community';

  if (!communityId) {
    throw new AppError(
      'MISSING_COMMUNITY',
      'Community context is required.',
      400
    );
  }

  let redditUserId = context.userId;
  let username = context.username;

  if (!redditUserId || !username) {
    const currentUser = await reddit.getCurrentUser();
    if (currentUser) {
      redditUserId = currentUser.id;
      username = currentUser.username;
    }
  }

  if (!redditUserId || !username) {
    throw new AppError(
      'UNAUTHENTICATED',
      'Please log in to Reddit to join VIBE CLUB.',
      401
    );
  }

  let avatarUrl: string | null = null;
  const existingAvatar = await redis.hGet(
    redisKeys.user(communityId, redditUserId),
    'avatarUrl'
  );
  if (existingAvatar && existingAvatar !== '') {
    avatarUrl = existingAvatar;
  } else {
    try {
      const snoo = await reddit.getSnoovatarUrl(username);
      if (snoo) avatarUrl = snoo;
    } catch {
      avatarUrl = null;
    }
  }

  const isSubredditMod = await checkIsSubredditMod(
    communityId,
    subredditName,
    redditUserId,
    username
  );

  return {
    redditUserId,
    username,
    avatarUrl,
    communityId,
    subredditName,
    isSubredditMod,
  };
};
