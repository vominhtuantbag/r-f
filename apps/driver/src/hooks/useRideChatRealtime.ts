import { useEffect, useRef } from 'react';
import { subscribeRideChat } from '@ridefood/supabase';
import type { RideChatMessagePayload } from '@ridefood/types';

/** Realtime INSERT tin nhắn theo ride_id (mock → no-op, dùng poll). */
export function useRideChatRealtime(
  rideId: string | null | undefined,
  onMessage: (payload: RideChatMessagePayload) => void,
): void {
  const cb = useRef(onMessage);
  cb.current = onMessage;

  useEffect(() => {
    if (!rideId) return;
    const sub = subscribeRideChat(rideId, (payload) => cb.current(payload));
    return () => {
      void sub.unsubscribe();
    };
  }, [rideId]);
}
