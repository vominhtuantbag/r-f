import { useCallback, useEffect, useRef, useState } from 'react';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';

export interface ActiveFoodOrderSummary {
  id: string;
  code: string;
  status: string;
  restaurantId: string;
  restaurantName: string;
  acceptedBy: 'driver' | 'partner' | null;
  driverId: string | null;
  totalMinor: number;
  createdAt: string;
  cancelAvailableAt: string | null;
  autoCancelAt: string | null;
}

const OPEN_STATUSES = new Set([
  'pending',
  'accepted',
  'preparing',
  'ready',
  'picked_up',
]);

export function describeFoodOrderStatus(order: ActiveFoodOrderSummary): string {
  switch (order.status) {
    case 'pending':
      return 'Chờ nhận đơn';
    case 'accepted':
      return order.acceptedBy === 'partner'
        ? 'Quán đã nhận đơn'
        : 'Tài xế đã nhận đơn';
    case 'preparing':
      return 'Quán đang chuẩn bị';
    case 'ready':
      return 'Đã xong món · Chờ tài xế giao';
    case 'picked_up':
      return 'Tài xế đang giao';
    default:
      return 'Đơn đang xử lý';
  }
}

function sameOrder(a: ActiveFoodOrderSummary | null, b: ActiveFoodOrderSummary | null) {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.status === b.status &&
    a.restaurantName === b.restaurantName &&
    a.driverId === b.driverId &&
    a.acceptedBy === b.acceptedBy &&
    a.totalMinor === b.totalMinor
  );
}

export function useActiveFoodOrder(riderId: string | undefined) {
  const [order, setOrder] = useState<ActiveFoodOrderSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const requestSeq = useRef(0);
  const seenOnce = useRef(false);

  const refresh = useCallback(async () => {
    const ticket = ++requestSeq.current;
    if (!riderId || isSupabaseMockMode()) {
      setOrder((prev) => (prev == null ? prev : null));
      return;
    }
    if (!seenOnce.current) setLoading(true);
    try {
      const sb = getSupabase() as any;
      let { data, error } = await sb
        .from('food_orders')
        .select(
          'id, code, status, restaurant_id, total_minor, created_at, driver_id, accepted_by, cancel_available_at, auto_cancel_at',
        )
        .eq('rider_id', riderId)
        .in('status', Array.from(OPEN_STATUSES))
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) {
        const fallback = await sb
          .from('food_orders')
          .select('id, code, status, restaurant_id, total_minor, created_at, driver_id')
          .eq('rider_id', riderId)
          .in('status', Array.from(OPEN_STATUSES))
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        data = fallback.data;
        error = fallback.error;
      }

      if (ticket !== requestSeq.current) return;

      if (error) return;

      if (!data || !OPEN_STATUSES.has(String(data.status ?? ''))) {
        setOrder((prev) => (prev == null ? prev : null));
        return;
      }

      let restaurantName = 'Quán ăn';
      const restRes = await sb
        .from('restaurants')
        .select('name')
        .eq('id', data.restaurant_id)
        .maybeSingle();
      if (restRes.data?.name) restaurantName = String(restRes.data.name);

      const next: ActiveFoodOrderSummary = {
        id: String(data.id),
        code: String(data.code ?? ''),
        status: String(data.status ?? 'pending'),
        restaurantId: String(data.restaurant_id),
        restaurantName,
        acceptedBy:
          data.accepted_by === 'driver' || data.accepted_by === 'partner'
            ? data.accepted_by
            : null,
        driverId: data.driver_id ? String(data.driver_id) : null,
        totalMinor: Number(data.total_minor ?? 0),
        createdAt: String(data.created_at),
        cancelAvailableAt: data.cancel_available_at
          ? String(data.cancel_available_at)
          : null,
        autoCancelAt: data.auto_cancel_at ? String(data.auto_cancel_at) : null,
      };
      if (ticket !== requestSeq.current) return;
      setOrder((prev) => (sameOrder(prev, next) ? prev : next));
    } catch {
      // Giữ thẻ đang ghim. Lỗi mạng không được làm banner nhấp nháy rồi biến mất.
    } finally {
      if (ticket === requestSeq.current) {
        seenOnce.current = true;
        setLoading(false);
      }
    }
  }, [riderId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!riderId || isSupabaseMockMode()) return;
    const sb = getSupabase();
    // A stable topic is returned already subscribed on the next effect run
    // (StrictMode remount or refresh identity change). joinedOnce then rejects .on().
    const topic = `rider-active-food-${riderId}-${Math.random().toString(36).slice(2, 10)}`;
    const channel = sb.channel(topic);
    channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'food_orders',
        filter: `rider_id=eq.${riderId}`,
      },
      (payload) => {
        const eventType = (payload as { eventType?: string }).eventType;
        const source = eventType === 'DELETE' ? payload.old : payload.new;
        const row = (source ?? {}) as { id?: string; status?: string };
        const nextStatus = row.status;
        const terminal =
          eventType === 'DELETE' ||
          (Boolean(nextStatus) && !OPEN_STATUSES.has(String(nextStatus)));
        if (terminal) {
          requestSeq.current += 1;
          setOrder((prev) => {
            if (!prev) return prev;
            if (row.id && prev.id !== row.id) return prev;
            return null;
          });
          return;
        }
        void refresh();
      },
    );
    channel.subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [refresh, riderId]);

  return { order, loading, refresh };
}
