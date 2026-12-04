import { useCallback, useEffect, useRef, useState } from 'react';
import type { RideChatMessage } from '@ridefood/types';
import { useApi } from '../../../providers/AppProviders';
import { useRideChatRealtime } from '../../../hooks/useSupabaseRealtime';

function mergeMessage(
  prev: RideChatMessage[],
  next: RideChatMessage,
): RideChatMessage[] {
  if (prev.some((m) => m.id === next.id)) return prev;
  return [...prev, next].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

/**
 * Lịch sử + realtime chat theo `ride_id`.
 * Mock mode: polling API (Supabase Realtime no-op).
 */
export function useRideChat(rideId: string | null | undefined, opts?: { open?: boolean }) {
  const { api } = useApi();
  const [messages, setMessages] = useState<RideChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [unread, setUnread] = useState(0);
  const openRef = useRef(Boolean(opts?.open));
  openRef.current = Boolean(opts?.open);

  const refresh = useCallback(async () => {
    if (!rideId) return;
    try {
      const res = await api.rides.listMessages(rideId);
      setMessages(res.data);
    } catch {
      /* giữ danh sách cũ */
    }
  }, [api.rides, rideId]);

  useEffect(() => {
    if (!rideId) {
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
  }, [api.rides, rideId]);

  // Mock / mạng yếu: polling bổ sung khi chat mở
  useEffect(() => {
    if (!rideId || !opts?.open) return;
    const t = setInterval(() => {
      void refresh();
    }, 2500);
    return () => clearInterval(t);
  }, [opts?.open, refresh, rideId]);

  // Background unread polling (mock fallback khi Realtime no-op)
  useEffect(() => {
    if (!rideId || opts?.open) return;
    const t = setInterval(() => {
      void api.rides
        .listMessages(rideId)
        .then((res) => {
          setMessages((prev) => {
            const incoming = res.data.filter(
              (m) => !prev.some((p) => p.id === m.id) && m.senderRole === 'driver',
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
  }, [api.rides, opts?.open, rideId]);

  useRideChatRealtime(rideId, ({ message }) => {
    setMessages((prev) => mergeMessage(prev, message));
    if (message.senderRole === 'driver' && !openRef.current) {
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
      setSending(true);
      try {
        const res = await api.rides.sendMessage(rideId, { body: trimmed });
        setMessages((prev) => mergeMessage(prev, res.data));
        // Mock auto-reply có thể đã ghi thêm — refresh nhẹ
        setTimeout(() => {
          void refresh();
        }, 600);
      } finally {
        setSending(false);
      }
    },
    [api.rides, refresh, rideId],
  );

  return { messages, loading, sending, unread, send, refresh };
}
