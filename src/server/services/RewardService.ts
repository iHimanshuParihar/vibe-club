import { redis } from '@devvit/web/server';
import { GIFT_CATALOG } from '../../shared/constants/index';
import type { GiftId } from '../../shared/constants/index';
import type { GiftTransaction, RewardStatus } from '../../shared/types/index';
import { sanitizePlainText } from '../../shared/validators/index';
import type { AuthContext } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { saveMessage } from '../repositories/ChatRepository';
import { redisKeys } from '../repositories/redisKeys';
import {
  getPublicUser,
  incrementUserStat,
  pushNotification,
} from '../repositories/UserRepository';
import { makeId, parseIntSafe, todayKey } from '../repositories/utils';
import { publishRoomEvent } from './RealtimeService';

const DAILY_BONUS_COINS = 50;

const findGift = (id: unknown) =>
  typeof id === 'string' ? GIFT_CATALOG.find((g) => g.id === id) : undefined;

export const getRewardStatus = async (auth: AuthContext): Promise<RewardStatus> => {
  const raw = await redis.hGetAll(redisKeys.user(auth.communityId, auth.redditUserId));
  const lastClaim = raw.lastDailyClaim ?? null;
  return {
    coins: parseIntSafe(raw.coins, 100),
    reputation: parseIntSafe(raw.reputation, 10),
    canClaimDaily: lastClaim !== todayKey(),
    lastClaimDay: lastClaim,
    giftsSent: parseIntSafe(raw.giftsSent, 0),
    giftsReceived: parseIntSafe(raw.giftsReceived, 0),
  };
};

export const claimDailyReward = async (auth: AuthContext): Promise<RewardStatus> => {
  const today = todayKey();
  const key = redisKeys.user(auth.communityId, auth.redditUserId);
  const lastClaim = await redis.hGet(key, 'lastDailyClaim');
  if (lastClaim === today) {
    throw new AppError(
      'ALREADY_CLAIMED',
      'You already claimed today’s Vibe Coins! Come back tomorrow.',
      409
    );
  }
  await redis.hSet(key, { lastDailyClaim: today });
  await incrementUserStat(auth.communityId, auth.redditUserId, 'coins', DAILY_BONUS_COINS);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 10);
  return getRewardStatus(auth);
};

export const sendGift = async (
  auth: AuthContext,
  body: Record<string, unknown>
): Promise<{ tx: GiftTransaction; newBalance: number }> => {
  const gift = findGift(body.giftId);
  if (!gift) {
    throw new AppError('VALIDATION_ERROR', 'Choose a valid gift.', 400);
  }
  const toUserId = typeof body.toUserId === 'string' ? body.toUserId.trim() : '';
  if (!toUserId) {
    throw new AppError('VALIDATION_ERROR', 'Recipient is required.', 400);
  }
  if (toUserId === auth.redditUserId) {
    throw new AppError('INVALID_ACTION', 'You cannot send a gift to yourself!', 400);
  }
  const recipient = await getPublicUser(auth.communityId, toUserId);
  if (!recipient) {
    throw new AppError('USER_NOT_FOUND', 'Recipient not found.', 404);
  }
  const note =
    typeof body.message === 'string' ? sanitizePlainText(body.message).slice(0, 100) : '';
  const roomId =
    typeof body.roomId === 'string' && body.roomId.trim() ? body.roomId.trim() : null;

  const senderKey = redisKeys.user(auth.communityId, auth.redditUserId);
  const currentCoins = parseIntSafe(await redis.hGet(senderKey, 'coins'), 100);
  if (currentCoins < gift.cost) {
    throw new AppError(
      'INSUFFICIENT_COINS',
      `You need ${gift.cost} Vibe Coins (you have ${currentCoins}). Claim daily rewards or win games!`,
      400
    );
  }

  const newBalance = await redis.hIncrBy(senderKey, 'coins', -gift.cost);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'giftsSent', 1);
  await incrementUserStat(auth.communityId, auth.redditUserId, 'reputation', 5);
  await incrementUserStat(auth.communityId, toUserId, 'coins', Math.floor(gift.cost * 0.6));
  await incrementUserStat(auth.communityId, toUserId, 'reputation', gift.repBonus);
  await incrementUserStat(auth.communityId, toUserId, 'giftsReceived', 1);

  const giftId: GiftId = gift.id;
  const tx: GiftTransaction = {
    txId: makeId('gift'),
    giftId,
    fromUserId: auth.redditUserId,
    fromUsername: auth.username,
    toUserId,
    toUsername: recipient.username,
    cost: gift.cost,
    message: note,
    createdAt: Date.now(),
  };

  await redis.zAdd(redisKeys.userGifts(auth.communityId, toUserId), {
    member: JSON.stringify(tx),
    score: tx.createdAt,
  });

  await pushNotification(auth.communityId, toUserId, {
    type: 'BADGE_EARNED',
    title: `${gift.emoji} u/${auth.username} sent you ${gift.label}!`,
    body: note || `+${Math.floor(gift.cost * 0.6)} Vibe Coins & +${gift.repBonus} Rep`,
    entityId: auth.redditUserId,
  });

  if (roomId) {
    const giftMsg = {
      messageId: makeId('gmsg'),
      roomId,
      communityId: auth.communityId,
      redditUserId: auth.redditUserId,
      username: auth.username,
      avatarUrl: auth.avatarUrl,
      role: 'MEMBER' as const,
      content: `${gift.emoji} u/${auth.username} gifted ${gift.label} to u/${recipient.username}${note ? ` — "${note}"` : ''}`,
      type: 'GIFT' as const,
      replyTo: null,
      createdAt: tx.createdAt,
      editedAt: null,
      deletedAt: null,
    };
    await saveMessage(giftMsg);
    await publishRoomEvent(roomId, 'CHAT_MESSAGE', giftMsg.messageId, {
      roomId,
      type: 'GIFT',
    });
  }

  return { tx, newBalance };
};
