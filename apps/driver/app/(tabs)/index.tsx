import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter, type Href } from 'expo-router';
import {
  ensureSupabaseSession,
  getSupabase,
  rpcDriverClaimFoodOrder,
  rpcDriverCompleteFoodOrder,
  rpcDriverPickupFoodOrder,
  rpcListClaimableFoodOrders,
  rpcListMyActiveFoodOrders,
  subscribeFoodOrdersFeed,
  subscribeRidesFeed,
} from '@ridefood/supabase';
import { OtpModal } from '@ridefood/ui';
import type { Ride } from '@ridefood/types';
import { ApiClientError } from '@ridefood/api';
import {
  useDriverVerification,
  useRefreshVerificationOnFocus,
} from '../../src/features/onboarding/VerificationContext';
import {
  DriverHomeView,
  isFoodOrder,
  type DriverHomeStats,
  type DriverServiceKey,
  type IncomingHomeItem,
} from '../../src/features/home';
import { mapRideToIncoming } from '../../src/features/home/mapRideToIncoming';
import { useDriverMapLocation } from '../../src/features/home/useDriverMapLocation';
import type {
  ActiveFoodDelivery,
  IncomingFoodOrder,
} from '../../src/features/home/incomingTypes';
import { ActiveFoodDeliveryCard } from '../../src/features/home/components/ActiveFoodDeliveryCard';
import { ActiveTripOverlay } from '../../src/features/trip/ActiveTripOverlay';
import {
  clearActiveTripSession,
  getActiveTripSession,
  isMockTripId,
  setActiveTripSession,
} from '../../src/features/trip/activeTripSession';
import type { ActiveTripData, ActiveTripPhase } from '../../src/features/trip';
import { mapRideToActiveTrip } from '../../src/features/trip';
import { useActiveDriverRideSessionOptional } from '../../src/features/trip/context/ActiveDriverRideSessionContext';
import { useBlockLeaveActiveRide } from '../../src/features/trip/hooks/useBlockLeaveActiveRide';
import { phaseForDriverRecovery } from '../../src/features/trip/lib/activeDriverRideSession';
import { useApi, useAuth } from '../../src/providers/AppProviders';
import { BRAND } from '../../src/theme/brand';
import { notifyIncomingFoodOrder, notifyIncomingRide } from '../../src/lib/rideAlerts';
import {
  dropoffAddress,
  isActiveTrip,
  isCancelledRide,
  isIncomingRequest,
  nextTransitionAction,
  pickupAddress,
  RIDER_CANCELLED_ALERT,
  shouldAlertRiderCancelled,
  transitionLabel,
} from '../../src/lib/rideTrip';
import { isRecoverableDriverRide } from '@ridefood/types';
import { useFocusEffect } from '@react-navigation/native';

const EMPTY_STATS: DriverHomeStats = {
  todayEarningsMinor: 0,
  tripCount: 0,
  rating: 0,
};

/** Alert RN-web thường nuốt — dùng window.alert trên web. */
function notifyDriver(title: string, message: string): void {
  console.warn(`[driver] ${title}: ${message}`);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error && error.message.trim()) return error.message;
  return fallback;
}

export default function DriverDashboard() {
  const router = useRouter();
  const { api } = useApi();
  const { user, online, market, tokens } = useAuth();
  const driverSession = useActiveDriverRideSessionOptional();
  /** Khóa overlay — không đóng vì lỗi mạng / refetch (tránh vòng Nhận chuyến). */
  const pinnedRideIdRef = useRef<string | null>(null);
  const {
    canGoOnline,
    verificationStatus,
    setOnlineSafe,
    refresh: refreshVerification,
  } = useDriverVerification();
  useRefreshVerificationOnFocus();

  const [rides, setRides] = useState<Ride[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [otpVisible, setOtpVisible] = useState(false);
  const [otpRide, setOtpRide] = useState<Ride | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [activeService, setActiveService] = useState<DriverServiceKey>('ride');
  const [stats, setStats] = useState<DriverHomeStats>(EMPTY_STATS);
  const [declinedIds, setDeclinedIds] = useState<Set<string>>(() => new Set());
  const [foodItems, setFoodItems] = useState<IncomingFoodOrder[]>([]);
  const [activeFoodDeliveries, setActiveFoodDeliveries] = useState<ActiveFoodDelivery[]>(
    [],
  );
  const [overlayTrip, setOverlayTrip] = useState<ActiveTripData | null>(null);
  const [overlayPhase, setOverlayPhase] =
    useState<ActiveTripPhase>('ARRIVING_PICKUP');
  const [onlineBusy, setOnlineBusy] = useState(false);

  const driverId = user?.id ?? '';
  const notifiedIds = useRef(new Set<string>());
  const { mapCenter } = useDriverMapLocation(market?.center ?? null);

  const unsettledOverlay = Boolean(
    overlayTrip &&
      (driverSession?.activeRide
        ? isRecoverableDriverRide(driverSession.activeRide, driverId)
        : overlayPhase !== 'TRIP_COMPLETE' &&
          overlayPhase !== 'IDLE_SEARCHING'),
  );
  useBlockLeaveActiveRide(unsettledOverlay);

  // Khôi phục: ưu tiên route /ride/[id]; overlay chỉ nếu session RAM còn và chưa navigate
  useEffect(() => {
    const fromCtx = driverSession?.activeRide;
    if (fromCtx && isRecoverableDriverRide(fromCtx, driverId)) {
      pinnedRideIdRef.current = fromCtx.id;
      router.replace(`/ride/${fromCtx.id}` as Href);
      return;
    }
    const session = getActiveTripSession();
    if (!session || overlayTrip) return;
    if (isMockTripId(session.rideId)) return;
    router.replace(`/ride/${session.rideId}` as Href);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hydrate / recovery lần đầu
  }, [driverSession?.activeRide?.id, driverId]);

  useEffect(() => {
    if (canGoOnline || verificationStatus === 'approved') return;
    const t = setInterval(() => {
      void refreshVerification();
    }, 8_000);
    return () => clearInterval(t);
  }, [canGoOnline, verificationStatus, refreshVerification]);

  const load = useCallback(async (opts?: { silent?: boolean }) => {
    if (!canGoOnline) {
      setRides([]);
      setFoodItems([]);
      setActiveFoodDeliveries([]);
      setLoading(false);
      setBusyId(null);
      return;
    }
    if (!opts?.silent) setLoading(true);
    try {
      const res = await api.rides.list();
      setRides((prev) => {
        const byId = new Map(res.data.map((r) => [r.id, r]));
        // Giữ chuyến accepted/local mới hơn nếu list chưa kịp (tránh tụt về searching)
        for (const local of prev) {
          if (!isRecoverableDriverRide(local, driverId)) {
            continue;
          }
          const remote = byId.get(local.id);
          if (
            !remote ||
            remote.status === 'searching' ||
            remote.status === 'bidding' ||
            (Date.parse(local.updatedAt) || 0) > (Date.parse(remote.updatedAt) || 0)
          ) {
            byId.set(local.id, local);
          }
        }
        return [...byId.values()];
      });
      const completedToday = res.data.filter((r) => {
        if (r.status !== 'completed') return false;
        const day = new Date(r.updatedAt ?? r.createdAt).toDateString();
        return day === new Date().toDateString();
      });
      setStats((prev) => ({
        ...prev,
        todayEarningsMinor:
          completedToday.length > 0
            ? completedToday.reduce(
                (sum, r) => sum + (r.finalFareMinor ?? r.estimatedFareMinor ?? 0),
                0,
              ) || prev.todayEarningsMinor
            : prev.todayEarningsMinor,
        tripCount:
          completedToday.length > 0 ? completedToday.length : prev.tripCount,
      }));

      // Đơn đồ ăn claimable + đơn đang giao của tôi
      try {
        await ensureSupabaseSession(tokens);
        const [foodFeed, mine] = await Promise.all([
          rpcListClaimableFoodOrders(20),
          rpcListMyActiveFoodOrders(10),
        ]);
        if (foodFeed.eligible) {
          const mapped: IncomingFoodOrder[] = (foodFeed.orders ?? []).map((raw) => {
            const o = raw as Record<string, unknown>;
            return {
              id: String(o.id ?? ''),
              kind: 'food' as const,
              restaurantName: String(o.restaurant_name ?? 'Quán ăn'),
              rating: Number(o.restaurant_rating ?? 5) || 5,
              distanceKm: 0,
              etaMinutes: Number(o.restaurant_eta ?? 25) || 25,
              payoutMinor: Math.round(Number(o.delivery_fee_minor ?? 15_000) * 0.8),
              itemCount: Number(o.item_count ?? 1) || 1,
              orderCode: String(o.code ?? ''),
              pickupLabel: String(o.restaurant_address ?? o.restaurant_name ?? 'Lấy tại quán'),
              dropoffAddress: String(o.delivery_address ?? 'Điểm giao'),
              createdAt: o.created_at != null ? String(o.created_at) : undefined,
              status: o.status != null ? String(o.status) : undefined,
            };
          }).filter((x) => x.id);
          setFoodItems(mapped);
        } else {
          setFoodItems([]);
        }
        const activeMapped: ActiveFoodDelivery[] = (mine.orders ?? [])
          .map((raw) => {
            const o = raw as Record<string, unknown>;
            return {
              id: String(o.id ?? ''),
              orderCode: String(o.code ?? ''),
              status: String(o.status ?? ''),
              restaurantName: String(o.restaurant_name ?? 'Quán ăn'),
              pickupLabel: String(o.restaurant_address ?? o.restaurant_name ?? 'Lấy tại quán'),
              dropoffAddress: String(o.delivery_address ?? 'Điểm giao'),
              itemCount: Number(o.item_count ?? 1) || 1,
              payoutMinor: Math.round(Number(o.delivery_fee_minor ?? 15_000) * 0.8),
            };
          })
          .filter((x) => x.id);
        setActiveFoodDeliveries(activeMapped);
        if (activeMapped.length > 0) {
          setActiveService('food');
        }
      } catch {
        // Giữ danh sách cũ nếu RPC chưa sẵn sàng
      }
    } catch {
      /* giữ list cũ — luôn tắt spinner ở finally */
    } finally {
      if (!opts?.silent) setLoading(false);
    }
  }, [api.rides, canGoOnline, driverId, tokens]);

  useEffect(() => {
    void load();
  }, [load]);

  // Về Home (focus) → refresh feed + earnings, tắt spinner kẹt
  useFocusEffect(
    useCallback(() => {
      pinnedRideIdRef.current = null;
      setBusyId(null);
      setLoading(false);
      void load({ silent: true });
    }, [load]),
  );

  // Session realtime/poll báo cancelled khi đang ở Home
  useEffect(() => {
    const cancelledId = driverSession?.lastCancelledRideId;
    if (!cancelledId) return;
    pinnedRideIdRef.current = null;
    setBusyId(null);
    setOverlayTrip(null);
    clearActiveTripSession();
    driverSession?.clearActiveRide();
    driverSession?.ackCancelledRide();
    if (shouldAlertRiderCancelled(cancelledId)) {
      notifyDriver(RIDER_CANCELLED_ALERT.title, RIDER_CANCELLED_ALERT.message);
    }
    void load({ silent: true });
  }, [driverSession, driverSession?.lastCancelledRideId, load]);

  useEffect(() => {
    if (!online || !canGoOnline) return;

    const maybeNotifyRide = (row: {
      id?: string;
      code?: string;
      status?: string;
      driver_id?: string | null;
      is_parcel?: boolean | null;
    }) => {
      const id = row.id;
      if (!id || notifiedIds.current.has(id)) return;

      const isBroadcast =
        (row.status === 'searching' || row.status === 'bidding') && row.driver_id == null;
      const isAssignedToMe =
        row.driver_id === driverId && (row.status === 'accepted' || row.status === 'searching');

      if (!isBroadcast && !isAssignedToMe) return;

      notifiedIds.current.add(id);
      notifyIncomingRide({
        code: row.code ?? id.slice(0, 8),
        isParcel: Boolean(row.is_parcel),
        assigned: isAssignedToMe,
      });
      void load({ silent: true });
    };

    const maybeNotifyFood = (row: {
      id?: string;
      code?: string;
      status?: string;
      driver_id?: string | null;
      restaurant_id?: string | null;
    }) => {
      const id = row.id;
      if (!id) return;
      const claimable =
        row.driver_id == null &&
        (row.status === 'pending' || row.status === 'ready');
      // Luôn refresh feed (kể cả đơn đã gán cho tôi khi quán Đã xong)
      void load({ silent: true });
      if (!claimable) return;
      // Cho phép báo lại khi chuyển pending → ready (phase key riêng)
      const phaseKey = `food:${row.status}:${id}`;
      if (notifiedIds.current.has(phaseKey)) return;
      notifiedIds.current.add(phaseKey);
      setActiveService('food');
      notifyIncomingFoodOrder({
        code: row.code ?? id.slice(0, 8),
      });
    };

    const ridesSub = subscribeRidesFeed(({ eventType, row }) => {
      if (eventType !== 'INSERT' && eventType !== 'UPDATE') return;
      maybeNotifyRide(
        row as {
          id?: string;
          code?: string;
          status?: string;
          driver_id?: string | null;
          is_parcel?: boolean | null;
        },
      );
    });

    // Realtime food_orders — cùng kênh Partner dùng; RLS claimable đã mở cho tài xế duyệt
    const foodSub = subscribeFoodOrdersFeed(({ eventType, row }) => {
      if (eventType !== 'INSERT' && eventType !== 'UPDATE') return;
      maybeNotifyFood({
        id: row.id,
        code: row.code,
        status: row.status,
        driver_id: row.driver_id,
        restaurant_id: row.restaurant_id,
      });
    });

    const poll = setInterval(() => {
      void (async () => {
        try {
          const res = await api.rides.list();
          setRides(res.data);
          for (const ride of res.data) {
            if (
              !isIncomingRequest(ride) &&
              !(ride.driverId === driverId && ride.status === 'accepted')
            ) {
              continue;
            }
            if (notifiedIds.current.has(ride.id)) continue;
            const created = Date.parse(ride.createdAt);
            if (!Number.isFinite(created) || Date.now() - created > 120_000) {
              notifiedIds.current.add(ride.id);
              continue;
            }
            notifiedIds.current.add(ride.id);
            notifyIncomingRide({
              code: ride.code,
              isParcel: Boolean(ride.isParcel),
              assigned: ride.driverId === driverId,
            });
          }
        } catch {
          // keep polling
        }

        // Làm mới claimable + đơn đang giao; báo Nhận đơn (ready luôn báo 1 lần)
        try {
          await ensureSupabaseSession(tokens);
          const [foodFeed, mine] = await Promise.all([
            rpcListClaimableFoodOrders(20),
            rpcListMyActiveFoodOrders(10),
          ]);
          if (!foodFeed.eligible) {
            setFoodItems([]);
          } else {
            const mapped: IncomingFoodOrder[] = (foodFeed.orders ?? [])
              .map((raw) => {
                const o = raw as Record<string, unknown>;
                return {
                  id: String(o.id ?? ''),
                  kind: 'food' as const,
                  restaurantName: String(o.restaurant_name ?? 'Quán ăn'),
                  rating: Number(o.restaurant_rating ?? 5) || 5,
                  distanceKm: 0,
                  etaMinutes: Number(o.restaurant_eta ?? 25) || 25,
                  payoutMinor: Math.round(Number(o.delivery_fee_minor ?? 15_000) * 0.8),
                  itemCount: Number(o.item_count ?? 1) || 1,
                  orderCode: String(o.code ?? ''),
                  pickupLabel: String(
                    o.restaurant_address ?? o.restaurant_name ?? 'Lấy tại quán',
                  ),
                  dropoffAddress: String(o.delivery_address ?? 'Điểm giao'),
                  createdAt: o.created_at != null ? String(o.created_at) : undefined,
                  status: o.status != null ? String(o.status) : undefined,
                };
              })
              .filter((x) => x.id);
            setFoodItems(mapped);

            for (const item of mapped) {
              const phase = item.status === 'ready' ? 'ready' : 'pending';
              const phaseKey = `food:${phase}:${item.id}`;
              if (notifiedIds.current.has(phaseKey)) continue;
              if (phase === 'pending') {
                const created = item.createdAt ? Date.parse(item.createdAt) : NaN;
                if (Number.isFinite(created) && Date.now() - created > 120_000) {
                  notifiedIds.current.add(phaseKey);
                  continue;
                }
              }
              notifiedIds.current.add(phaseKey);
              setActiveService('food');
              notifyIncomingFoodOrder({
                code: item.orderCode || item.id.slice(0, 8),
                restaurantName: item.restaurantName,
              });
            }
          }

          const activeMapped: ActiveFoodDelivery[] = (mine.orders ?? [])
            .map((raw) => {
              const o = raw as Record<string, unknown>;
              return {
                id: String(o.id ?? ''),
                orderCode: String(o.code ?? ''),
                status: String(o.status ?? ''),
                restaurantName: String(o.restaurant_name ?? 'Quán ăn'),
                pickupLabel: String(
                  o.restaurant_address ?? o.restaurant_name ?? 'Lấy tại quán',
                ),
                dropoffAddress: String(o.delivery_address ?? 'Điểm giao'),
                itemCount: Number(o.item_count ?? 1) || 1,
                payoutMinor: Math.round(Number(o.delivery_fee_minor ?? 15_000) * 0.8),
              };
            })
            .filter((x) => x.id);
          setActiveFoodDeliveries(activeMapped);
        } catch {
          // keep polling
        }
      })();
    }, 8_000);

    return () => {
      void ridesSub.unsubscribe();
      void foodSub.unsubscribe();
      clearInterval(poll);
    };
  }, [online, load, driverId, api.rides, canGoOnline, tokens]);

  const toggleOnline = async (value: boolean) => {
    if (onlineBusy) return;
    setOnlineBusy(true);
    try {
      // Không await permission — tránh chặn gạt Trực tuyến trên Web
      if (
        value &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'default'
      ) {
        void Notification.requestPermission();
      }
      await setOnlineSafe(value);
    } finally {
      setOnlineBusy(false);
    }
  };

  // Banner hồ sơ chỉ khi chưa duyệt. Đã duyệt (kể cả đang Ngoại tuyến) → không hiện thông báo.
  const isApproved =
    verificationStatus === 'approved' || canGoOnline;
  const locked = !isApproved;
  const lockTitle = !isApproved
    ? verificationStatus === 'rejected'
      ? 'Hồ sơ bị từ chối'
      : verificationStatus === 'pending'
        ? 'Chờ duyệt hồ sơ'
        : 'Hoàn tất hồ sơ'
    : null;
  const lockBody = !isApproved
    ? verificationStatus === 'rejected'
      ? 'Vui lòng cập nhật Giấy tờ hồ sơ và Yêu cầu phương tiện rồi gửi lại.'
      : verificationStatus === 'pending'
        ? 'Tài khoản đang ở chế độ chỉ xem — chưa thể nhận chuyến hoặc bật Trực tuyến.'
        : 'Bạn cần hoàn tất Giấy tờ hồ sơ và Yêu cầu phương tiện trước khi hoạt động.'
    : null;

  const activeTrip = rides.find((r) => isActiveTrip(r, driverId));
  const liveIncoming = useMemo(
    () => rides.filter(isIncomingRequest).filter((r) => !declinedIds.has(r.id)),
    [rides, declinedIds],
  );

  const incomingItems: IncomingHomeItem[] = useMemo(() => {
    const visible = <T extends { id: string }>(list: T[]) =>
      list.filter((x) => !declinedIds.has(x.id));

    if (activeService === 'food') {
      return visible(foodItems);
    }

    // Chỉ hiển thị chuyến thật từ API/Supabase — không fallback mock-ride-*
    // (nhận mock không ghi shared ride_id → Rider đứng yên).
    const liveRides = liveIncoming.filter((r) => {
      if (activeService === 'parcel') return r.isParcel && !r.isIntercity;
      if (activeService === 'intercity') return r.isIntercity;
      return !r.isParcel && !r.isIntercity;
    });

    return liveRides.map((r, i) => mapRideToIncoming(r, i));
  }, [activeService, declinedIds, foodItems, liveIncoming]);

  const runTransition = async (
    ride: Ride,
    action: 'accept' | 'arrive' | 'start' | 'complete',
    otp?: string,
  ) => {
    setActionLoading(true);
    setOtpError(null);
    try {
      await api.rides.transition(ride.id, { action, otp });
      setOtpVisible(false);
      setOtpRide(null);
      await load();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Thao tác thất bại';
      if (action === 'start') setOtpError(message);
      else Alert.alert('Lỗi', message);
    } finally {
      setActionLoading(false);
    }
  };

  const onTripAction = (ride: Ride) => {
    const action = nextTransitionAction(ride);
    if (!action) return;
    // PIN xác thực nằm trên sheet AT_PICKUP — mở overlay thay vì modal riêng
    if (action === 'start') {
      openTripOverlay(mapRideToActiveTrip(ride, 'Khách'), 'AT_PICKUP');
      return;
    }
    if (action === 'arrive') {
      openTripOverlay(mapRideToActiveTrip(ride, 'Khách'), 'ARRIVING_PICKUP');
      return;
    }
    void runTransition(ride, action);
  };

  const onDeclineItem = (item: IncomingHomeItem) => {
    setDeclinedIds((prev) => new Set(prev).add(item.id));
    if (isFoodOrder(item)) {
      setFoodItems((prev) => prev.filter((x) => x.id !== item.id));
    }
  };

  const openTripOverlay = useCallback(
    (
      trip: ActiveTripData,
      phase: ActiveTripPhase = 'ARRIVING_PICKUP',
    ) => {
      setActiveTripSession(trip, phase);
      // Canonical UI: màn /ride/[id] (F5/recovery ổn định)
      router.replace(`/ride/${trip.rideId}` as Href);
    },
    [router],
  );

  const commitAcceptedRide = useCallback(
    (accepted: Ride, customerName: string) => {
      // RPC-first: gắn active trip ngay từ ride trả về (kèm otpCode)
      setRides((prev) => {
        const exists = prev.some((r) => r.id === accepted.id);
        if (!exists) return [accepted, ...prev];
        return prev.map((r) => (r.id === accepted.id ? accepted : r));
      });
      const trip = mapRideToActiveTrip(accepted, customerName);
      setActiveTripSession(trip, 'ARRIVING_PICKUP');
      driverSession?.setActiveRide(accepted);
      router.replace(`/ride/${accepted.id}` as Href);
    },
    [driverSession, router],
  );

  const onAcceptItem = useCallback(
    async (item: IncomingHomeItem) => {
      if (pinnedRideIdRef.current && pinnedRideIdRef.current !== item.id) {
        notifyDriver('Đang có chuyến', 'Hãy hoàn tất chuyến hiện tại trước.');
        return;
      }
      setBusyId(item.id);
      try {
        if (isFoodOrder(item)) {
          try {
            const claim = await rpcDriverClaimFoodOrder(item.id);
            if (!claim.ok) {
              const msg =
                claim.code === 'already_taken'
                  ? 'Đơn đã được tài xế khác nhận'
                  : claim.message || 'Không nhận được đơn.';
              notifyDriver('Không nhận được đơn', msg);
              setFoodItems((prev) => prev.filter((x) => x.id !== item.id));
              setDeclinedIds((prev) => new Set(prev).add(item.id));
              void load({ silent: true });
              return;
            }
            setFoodItems((prev) => prev.filter((x) => x.id !== item.id));
            setActiveService('food');
            notifyDriver(
              'Đã nhận đơn',
              `Bạn đã nhận đơn ${item.orderCode}. Lấy món tại quán rồi bấm Đã lấy món.`,
            );
            void load({ silent: true });
          } catch (e) {
            notifyDriver(
              'Không nhận được đơn',
              e instanceof Error ? e.message : 'Đơn đã được tài xế khác nhận',
            );
            void load({ silent: true });
          }
          return;
        }

        if (isMockTripId(item.id)) {
          notifyDriver(
            'Chuyến demo',
            'Không thể nhận chuyến giả lập. Hãy đợi yêu cầu thật từ khách đang tìm tài xế.',
          );
          return;
        }

        // Session Supabase (persist) hoặc JWT app — bắt buộc trước accept
        let sessionOk = await ensureSupabaseSession(tokens);
        if (!sessionOk) {
          try {
            const { data } = await getSupabase().auth.getUser();
            sessionOk = Boolean(data.user?.id);
          } catch {
            sessionOk = false;
          }
        }
        if (!sessionOk) {
          notifyDriver(
            'Phiên đăng nhập',
            'Chưa có phiên Supabase. Đăng xuất → đăng nhập lại, rồi bấm Nhận chuyến.',
          );
          return;
        }

        let accepted: Ride | null = null;
        let lastError: unknown = null;

        try {
          const res = await api.rides.transition(item.id, {
            action: 'accept',
          });
          if (res?.data?.id) {
            accepted = res.data;
          } else {
            lastError = new Error('Phản hồi nhận chuyến trống');
          }
        } catch (e) {
          lastError = e;
          console.warn('[driver] accept failed', e);
        }

        // Một lần reconcile GET nếu RPC chưa trả ride đủ
        if (!accepted) {
          try {
            const check = await api.rides.get(item.id);
            if (
              ['accepted', 'driver_arrived', 'in_progress'].includes(
                check.data.status,
              ) &&
              (check.data.driverId === driverId || Boolean(check.data.driverId))
            ) {
              accepted = {
                ...check.data,
                driverId: check.data.driverId ?? driverId ?? null,
              };
            } else if (isCancelledRide(check.data)) {
              notifyDriver(
                RIDER_CANCELLED_ALERT.title,
                RIDER_CANCELLED_ALERT.message,
              );
              setDeclinedIds((prev) => new Set(prev).add(item.id));
              void load({ silent: true });
              return;
            }
          } catch {
            /* keep lastError */
          }
        }

        if (!accepted) {
          notifyDriver(
            'Không nhận được chuyến',
            errorMessage(
              lastError,
              'Máy chủ chưa ghi nhận. Rider vẫn đang tìm tài xế — thử lại.',
            ),
          );
          return;
        }

        if (isCancelledRide(accepted)) {
          notifyDriver(
            RIDER_CANCELLED_ALERT.title,
            RIDER_CANCELLED_ALERT.message,
          );
          setDeclinedIds((prev) => new Set(prev).add(accepted!.id));
          void load({ silent: true });
          return;
        }

        pinnedRideIdRef.current = accepted.id;
        setDeclinedIds((prev) => new Set(prev).add(accepted!.id));
        // Tắt spinner trước khi navigate — tránh kẹt 25s+ trên thẻ
        setBusyId(null);
        commitAcceptedRide(accepted, item.customerName);
        void load({ silent: true });
      } catch (e) {
        notifyDriver('Lỗi', errorMessage(e, 'Không nhận được chuyến'));
      } finally {
        setBusyId(null);
      }
    },
    [api.rides, commitAcceptedRide, driverId, load, tokens],
  );

  const onFoodPickup = useCallback(
    async (orderId: string) => {
      setBusyId(orderId);
      try {
        await ensureSupabaseSession(tokens);
        const res = await rpcDriverPickupFoodOrder(orderId);
        if (!res.ok) {
          notifyDriver('Không lấy được món', res.message || 'Thử lại sau.');
        } else {
          notifyDriver('Đã lấy món', 'Hãy giao đến khách rồi bấm Hoàn thành.');
        }
        void load({ silent: true });
      } catch (e) {
        notifyDriver('Lỗi', errorMessage(e, 'Không đánh dấu Đã lấy món được.'));
      } finally {
        setBusyId(null);
      }
    },
    [load, tokens],
  );

  const onFoodComplete = useCallback(
    async (orderId: string, code: string) => {
      setBusyId(orderId);
      try {
        await ensureSupabaseSession(tokens);
        const res = await rpcDriverCompleteFoodOrder(orderId);
        if (!res.ok) {
          notifyDriver('Chưa hoàn thành', res.message || 'Thử lại sau.');
        } else {
          notifyDriver('Hoàn thành', `Đơn ${code} đã giao thành công.`);
          setActiveFoodDeliveries((prev) => prev.filter((x) => x.id !== orderId));
        }
        void load({ silent: true });
      } catch (e) {
        notifyDriver('Lỗi', errorMessage(e, 'Không hoàn thành đơn được.'));
      } finally {
        setBusyId(null);
      }
    },
    [load, tokens],
  );

  const activeTripSlot = (
    <>
      {!locked &&
        activeFoodDeliveries.map((d) => (
          <ActiveFoodDeliveryCard
            key={d.id}
            item={d}
            busy={busyId === d.id}
            onPickup={() => void onFoodPickup(d.id)}
            onComplete={() => void onFoodComplete(d.id, d.orderCode)}
          />
        ))}
      {!locked && activeTrip ? (
        <View style={styles.activeCard}>
          <Text style={styles.activeTitle}>Chuyến đang chạy · {activeTrip.code}</Text>
          <Text style={styles.activeMeta}>
            {pickupAddress(activeTrip)} → {dropoffAddress(activeTrip)}
          </Text>
          {nextTransitionAction(activeTrip) ? (
            <Pressable
              style={styles.activeBtn}
              onPress={() => onTripAction(activeTrip)}
              disabled={actionLoading}
            >
              <Text style={styles.activeBtnLabel}>
                {transitionLabel(nextTransitionAction(activeTrip) ?? 'complete')}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => {
              const phase = phaseForDriverRecovery(activeTrip);
              setActiveTripSession(mapRideToActiveTrip(activeTrip, 'Khách'), phase);
              driverSession?.setActiveRide(activeTrip);
              router.replace(`/ride/${activeTrip.id}` as Href);
            }}
          >
            <Text style={styles.activeLink}>Mở bản đồ chuyến →</Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );

  return (
    <>
      <DriverHomeView
        online={online}
        canGoOnline={canGoOnline}
        locked={locked}
        lockTitle={lockTitle}
        lockBody={lockBody}
        mapCenter={mapCenter}
        stats={stats}
        activeService={activeService}
        incomingItems={incomingItems}
        busyId={busyId}
        feedLoading={loading && online && canGoOnline && activeService !== 'food'}
        onlineBusy={onlineBusy}
        onToggleOnline={(v) => void toggleOnline(v)}
        onSelectService={setActiveService}
        onOpenMenu={() => router.push('/(tabs)/profile' as Href)}
        onDeclineItem={onDeclineItem}
        onAcceptItem={(item) => void onAcceptItem(item)}
        onUpdateDocs={() => router.push('/onboarding/documents' as Href)}
        onUpdateVehicle={() => router.push('/onboarding/vehicle' as Href)}
        sheetHeaderSlot={activeTripSlot}
      />

      {overlayTrip ? (
        <ActiveTripOverlay
          visible
          trip={overlayTrip}
          initialPhase={overlayPhase}
          onPhaseChange={setOverlayPhase}
          onClose={() => {
            // Chỉ thoát sau tất toán / hủy hợp lệ — không nhả chuyến khi Back
            if (unsettledOverlay) {
              notifyDriver(
                'Chuyến đang hoạt động',
                'Hoàn tất «Trượt kết thúc chuyến» → «Đã nhận tiền mặt» hoặc Hủy chuyến hợp lệ để thoát. Chuyến vẫn thuộc về bạn.',
              );
              return;
            }
            pinnedRideIdRef.current = null;
            setBusyId(null);
            setOverlayTrip(null);
            setOverlayPhase('ARRIVING_PICKUP');
            clearActiveTripSession();
            driverSession?.clearActiveRide();
            void load({ silent: true });
          }}
        />
      ) : null}

      <OtpModal
        visible={otpVisible}
        mode="input"
        title="Xác thực mã PIN lên xe"
        subtitle="Nhập mã PIN 4 số khách đọc để bắt đầu chuyến"
        confirmLabel="Bắt đầu chuyến"
        loading={actionLoading}
        error={otpError}
        onClose={() => {
          setOtpVisible(false);
          setOtpRide(null);
          setOtpError(null);
        }}
        onConfirm={(code) => {
          if (otpRide) void runTransition(otpRide, 'start', code);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  activeCard: {
    backgroundColor: BRAND.tealSoft,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#B7E4E9',
    padding: 12,
    marginBottom: 4,
  },
  activeTitle: { fontWeight: '800', fontSize: 14, color: BRAND.tealDark },
  activeMeta: { marginTop: 4, fontSize: 12, color: '#64748B', lineHeight: 17 },
  activeBtn: {
    marginTop: 10,
    backgroundColor: BRAND.tealDark,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  activeBtnLabel: { color: '#fff', fontWeight: '700', fontSize: 13 },
  activeLink: { marginTop: 8, color: BRAND.tealDark, fontWeight: '700', fontSize: 13 },
});
