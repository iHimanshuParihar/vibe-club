import { realtime } from '@devvit/web/server';
import { communityChannel, roomChannel } from '../../shared/constants/index';
import type { RealtimeEnvelope, RealtimeEventType } from '../../shared/types/index';
import { makeId } from '../repositories/utils';

type Payload = Record<string, string | number | boolean | null>;

const sendSafe = async (
  channel: string,
  type: RealtimeEventType,
  entityId: string,
  payload: Payload
): Promise<void> => {
  const envelope: RealtimeEnvelope = {
    eventId: makeId('evt'),
    type,
    entityId,
    timestamp: Date.now(),
    payload,
  };
  try {
    await realtime.send(channel, envelope);
  } catch (err) {
    console.warn('[VIBE CLUB] Realtime send failed:', channel, type, err);
  }
};

export const publishCommunityEvent = (
  communityId: string,
  type: RealtimeEventType,
  entityId: string,
  payload: Payload = {}
): Promise<void> =>
  sendSafe(communityChannel(communityId), type, entityId, payload);

export const publishRoomEvent = (
  roomId: string,
  type: RealtimeEventType,
  entityId: string,
  payload: Payload = {}
): Promise<void> =>
  sendSafe(roomChannel(roomId), type, entityId, payload);
