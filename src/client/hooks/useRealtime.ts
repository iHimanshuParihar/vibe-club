import { connectRealtime, disconnectRealtime } from '@devvit/web/client';
import { useEffect, useRef, useState } from 'react';
import type { RealtimeEnvelope } from '../../shared/types/index';

const isEnvelope = (val: unknown): val is RealtimeEnvelope =>
  typeof val === 'object' &&
  val !== null &&
  'eventId' in val &&
  'type' in val &&
  'timestamp' in val;

export const useRealtime = (
  channel: string | null,
  onEvent: (event: RealtimeEnvelope) => void
) => {
  const [connected, setConnected] = useState(false);
  const seenRef = useRef<Set<string>>(new Set());
  const handlerRef = useRef(onEvent);
  useEffect(() => {
    handlerRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    if (!channel) {
      setConnected(false);
      return;
    }

    let cancelled = false;
    try {
      connectRealtime<RealtimeEnvelope>({
        channel,
        onConnect: () => {
          if (!cancelled) setConnected(true);
        },
        onDisconnect: () => {
          if (!cancelled) setConnected(false);
        },
        onMessage: (data) => {
          if (!isEnvelope(data)) return;
          if (seenRef.current.has(data.eventId)) return;
          seenRef.current.add(data.eventId);
          if (seenRef.current.size > 300) {
            const first = seenRef.current.values().next().value;
            if (typeof first === 'string') seenRef.current.delete(first);
          }
          handlerRef.current(data);
        },
      });
    } catch (err) {
      console.warn('[VIBE CLUB] Realtime connect error:', err);
      setConnected(false);
    }

    return () => {
      cancelled = true;
      try {
        disconnectRealtime(channel);
      } catch {
        // already closed
      }
    };
  }, [channel]);

  return { connected };
};
