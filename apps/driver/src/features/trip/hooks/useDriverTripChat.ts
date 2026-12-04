import { useCallback, useEffect, useRef, useState } from 'react';
import type { RideChatMessage } from '@ridefood/types';
import { useApi } from '../../../providers/AppProviders';
import { useRideChatRealtime } from '../../../hooks/useRideChatRealtime';

function mergeMessage(
  prev: RideChatMessage[],
  next: RideChatMessage,
): RideChatMessage[] {
  if (prev.some((m) => m.id === next.id)) return prev;
  return [...prev, next].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/** Chat tài xế ↔ khách theo ride_id (+ poll khi Realtime no-op). */
export function useDriverTripChat(
  rideId: string | null | undefined,
  opts?: { open?: boolean; live?: boolean },
) {
  const { api } = useApi();
  const [messages, setMessages] = useState<RideChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const openRef = useRef(Boolean(opts?.open));
  openRef.current = Boolean(opts?.open);
  const live = opts?.live !== false && Boolean(rideId) && !String(rideId).startsWith('mock-');

  const refresh = useCallback(async () => {
    if (!rideId || !live) return;
    try {
      const res = await api.rides.listMessages(rideId);
      setMessages(res.data);
    } catch {
      /* giữ danh sách */
    }
  }, [api.rides, live, rideId]);

  useEffect(() => {
    if (!rideId || !live) {
      setMessages([]);
      setUnread(0);
      return;
    }
    let alive = true;
    setLoading(true);
    void api.rides
      .listMessages(rideId)
      .then((res) => {
        if (alive) setMessages(res.data);
      })
      .catch(() => undefined)
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [api.rides, live, rideId]);

  useEffect(() => {
    if (!rideId || !live || !opts?.open) return;
    const t = setInterval(() => void refresh(), 2500);
    return () => clearInterval(t);
  }, [live, opts?.open, refresh, rideId]);

  useEffect(() => {
    if (!rideId || !live || opts?.open) return;
    const t = setInterval(() => {
      void api.rides
        .listMessages(rideId)
        .then((res) => {
          setMessages((prev) => {
            const incoming = res.data.filter(
              (m) => !prev.some((p) => p.id === m.id) && m.senderRole === 'rider',
            );
            if (incoming.length > 0 && !openRef.current) {
              setUnread((u) => u + incoming.length);
            }
            return res.data;
          });
        })
        .catch(() => undefined);
    }, 4000);
    return () => clearInterval(t);
  }, [api.rides, live, opts?.open, rideId]);

  useRideChatRealtime(live ? rideId : null, ({ message }) => {
    setMessages((prev) => mergeMessage(prev, message));
    if (message.senderRole === 'rider' && !openRef.current) {
      setUnread((u) => u + 1);
    }
  });

  useEffect(() => {
    if (opts?.open) setUnread(0);
  }, [opts?.open]);

  const send = useCallback(
    async (body: string) => {
      const trimmed = body.trim();
      if (!rideId || !trimmed) return;
      if (!live) {
        const local: RideChatMessage = {
          id: `local-${Date.now()}`,
          rideId,
          senderId: 'driver',
          senderRole: 'driver',
          body: trimmed,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => mergeMessage(prev, local));
        return;
      }
      setSending(true);
      try {
        const res = await api.rides.sendMessage(rideId, { body: trimmed });
        setMessages((prev) => mergeMessage(prev, res.data));
        setTimeout(() => void refresh(), 500);
      } finally {
        setSending(false);
      }
    },
    [api.rides, live, refresh, rideId],
  );

  return { messages, loading, sending, unread, send, refresh };
}
