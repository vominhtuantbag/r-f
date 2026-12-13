import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, AppState, type AppStateStatus } from 'react-native';
import { useRouter, useSegments, type Href } from 'expo-router';
import type { AssignedDriverInfo, GeoPoint, Ride } from '@ridefood/types';
import {
  isAssignedRideStatus,
  isLiveRideStatus,
  isRecoverableActiveRide,
  isRideReadyForRiderRating,
  isSearchingRideStatus,
  normalizeRideStatus,
} from '@ridefood/types';
import { loadJson, saveJson } from '../../../lib/storage';
import { useRideDriverLocationRealtime } from '../../../hooks/useSupabaseRealtime';
import { useApi, useAuth } from '../../../providers/AppProviders';
import { GOXE } from '../../../theme/goxe';
import {
  useRideLiveSync,
  type RideLivePatch,
} from '../hooks/useRideLiveSync';
import {
  ACTIVE_RIDE_STORAGE_KEY,
  isOnActiveRideScreen,
  pickRecoverableActiveRide,
  remainingSearchMsFromCreatedAt,
  routeForActiveRide,
  type RiderActiveRideRoute,
} from '../lib/activeRideSession';
import {
  deriveRiderRidePhase,
  describeRiderRidePhase,
  ridePinCode,
  shouldPollRide,
  shouldSyncRide,
  type RiderRidePhase,
} from '../lib/ridePhase';

export interface ActiveRideSessionValue {
  ride: Ride | null;
  /** Alias — tương thích banner / book. */
  activeRide: Ride | null;
  driver: AssignedDriverInfo | null;
  driverPoint: GeoPoint | null;
  phase: RiderRidePhase;
  pinCode: string;
  loading: boolean;
  recovering: boolean;
  error: string | null;
  remainingSearchMs: number;
  cancelLockRemainingMs: number;
  driverLoading: boolean;
  ratingReady: boolean;

  refreshActiveRide: (opts?: { navigate?: boolean }) => Promise<Ride | null>;
  /** Seed / cập nhật chuyến (sau create hoặc get) — ưu tiên RPC. */
  setActiveRide: (ride: Ride | null) => void;
  clearActiveRide: () => void;
  openActiveRide: () => void;
  routeFor: (ride: Ride) => RiderActiveRideRoute | null;
  /** Điều hướng idempotent theo status hiện tại. */
  ensureRoute: (ride?: Ride | null) => void;
  cancelActiveRide: (reason: string) => Promise<void>;
  rateActiveRide: (stars: number, note?: string) => Promise<void>;
  refreshDriver: () => Promise<void>;
}

const ActiveRideSessionContext = createContext<ActiveRideSessionValue | null>(
  null,
);

export function useActiveRideSession(): ActiveRideSessionValue {
  const ctx = useContext(ActiveRideSessionContext);
  if (!ctx) {
    throw new Error('useActiveRideSession requires ActiveRideSessionProvider');
  }
  return ctx;
}

export function useActiveRideSessionOptional(): ActiveRideSessionValue | null {
  return useContext(ActiveRideSessionContext);
}

function mergePatch(prev: Ride, patch: RideLivePatch): Ride {
  const paymentStatus = (
    ['unpaid', 'paid', 'failed', 'refunded'].includes(String(patch.paymentStatus ?? ''))
      ? (patch.paymentStatus as Ride['paymentStatus'])
      : prev.paymentStatus
  );
  return {
    ...prev,
    status: patch.status,
    driverId: patch.driverId ?? prev.driverId,
    otpCode: patch.otpCode ?? prev.otpCode,
    cashConfirmedAt: patch.cashConfirmedAt ?? prev.cashConfirmedAt,
    paymentStatus,
    updatedAt: patch.updatedAt ?? prev.updatedAt,
  };
}

const POLL_MS = 3000;

export function ActiveRideSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { api } = useApi();
  const { isAuthenticated, isReady, user } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  const [ride, setRideState] = useState<Ride | null>(null);
  const [driver, setDriver] = useState<AssignedDriverInfo | null>(null);
  const [driverPoint, setDriverPoint] = useState<GeoPoint | null>(null);
  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [driverLoading, setDriverLoading] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const rideRef = useRef<Ride | null>(null);
  rideRef.current = ride;
  const navigatedOnceRef = useRef(false);
  const navKeyRef = useRef<string | null>(null);
  const segmentsRef = useRef(segments);
  segmentsRef.current = segments;
  const searchCancelSentRef = useRef<string | null>(null);
  const cancelInFlightRef = useRef(false);

  const persistId = useCallback(async (id: string | null) => {
    await saveJson<string | null>(ACTIVE_RIDE_STORAGE_KEY, id);
  }, []);

  const wipeLocal = useCallback(() => {
    setRideState(null);
    rideRef.current = null;
    setDriver(null);
    setDriverPoint(null);
    setError(null);
    setLoading(false);
    navKeyRef.current = null;
    searchCancelSentRef.current = null;
    void persistId(null);
  }, [persistId]);

  const refreshDriver = useCallback(
    async (rideId?: string) => {
      const id = rideId ?? rideRef.current?.id;
      if (!id) return;
      setDriverLoading(true);
      try {
        const res = await api.rides.assignedDriver(id);
        setDriver(res.data);
        if (res.data.point) setDriverPoint(res.data.point);
      } catch {
        /* sheet dùng fallback */
      } finally {
        setDriverLoading(false);
      }
    },
    [api.rides],
  );

  const ensureRoute = useCallback(
    (next?: Ride | null) => {
      const target = next ?? rideRef.current;
      if (!target) return;
      const status = normalizeRideStatus(target.status);
      if (status === 'cancelled') return;
      const href = routeForActiveRide(target);
      if (!href) return;
      const key = `${href.pathname}:${href.params.id}`;
      if (navKeyRef.current === key && isOnActiveRideScreen(segmentsRef.current, target.id)) {
        return;
      }
      navKeyRef.current = key;
      router.replace(href as Href);
    },
    [router],
  );

  /**
   * Áp trạng thái từ RPC / Realtime / poll.
   * cancelled → xóa local ngay (không để banner kẹt).
   * completed → giữ để rating / chờ tiền mặt; không hiện «đang tìm / đang đến».
   */
  const applyRide = useCallback(
    (next: Ride, opts?: { navigate?: boolean }) => {
      const status = normalizeRideStatus(next.status);
      const normalized = status === next.status ? next : { ...next, status };

      if (status === 'cancelled') {
        const onRideScreen = isOnActiveRideScreen(
          segmentsRef.current,
          normalized.id,
        );
        wipeLocal();
        // Peer / hệ thống hủy → báo + về home. Self-cancel truyền navigate:false.
        if (opts?.navigate !== false && onRideScreen) {
          alertRideCancelled(() => router.replace('/(tabs)' as Href));
        }
        return;
      }

      setRideState(normalized);
      rideRef.current = normalized;
      setLoading(false);
      setError(null);

      if (
        isRecoverableActiveRide(normalized, { searchTimeoutMs: GOXE.searchTimeoutMs })
      ) {
        void persistId(normalized.id);
      } else if (
        status === 'completed' &&
        (normalized.rating != null || normalized.riderRatedAt)
      ) {
        void persistId(null);
      } else if (isLiveRideStatus(status)) {
        // searching quá cửa sổ client vẫn giữ id đến khi RPC cancel xong
        void persistId(normalized.id);
      }

      if (normalized.driverId && isAssignedRideStatus(status) && status !== 'completed') {
        void refreshDriver(normalized.id);
      }

      if (
        status === 'completed' &&
        (normalized.rating != null || normalized.riderRatedAt)
      ) {
        wipeLocal();
        return;
      }

      if (opts?.navigate) {
        ensureRoute(normalized);
        return;
      }

      if (
        isAssignedRideStatus(status) &&
        isOnActiveRideScreen(segmentsRef.current, normalized.id)
      ) {
        const href = routeForActiveRide(normalized);
        if (href?.pathname.includes('tracking')) {
          const key = `${href.pathname}:${href.params.id}`;
          if (navKeyRef.current !== key) {
            navKeyRef.current = key;
            router.replace(href as Href);
          }
        }
      } else if (
        isSearchingRideStatus(status) &&
        segmentsRef.current.join('/').includes('tracking')
      ) {
        ensureRoute(normalized);
      }
    },
    [ensureRoute, persistId, refreshDriver, router, wipeLocal],
  );

  const setActiveRide = useCallback(
    (next: Ride | null) => {
      if (!next) {
        wipeLocal();
        return;
      }
      applyRide(next);
    },
    [applyRide, wipeLocal],
  );

  const clearActiveRide = useCallback(() => {
    wipeLocal();
  }, [wipeLocal]);

  const openActiveRide = useCallback(() => {
    const current = rideRef.current;
    if (!current) return;
    const status = normalizeRideStatus(current.status);
    if (status === 'cancelled' || status === 'completed') return;
    ensureRoute(current);
  }, [ensureRoute]);

  const onLivePatch = useCallback(
    (patch: RideLivePatch) => {
      const prev = rideRef.current;
      if (!prev || prev.id !== patch.rideId) return;
      applyRide(mergePatch(prev, patch));
    },
    [applyRide],
  );

  const syncEnabled = shouldSyncRide(ride);
  const pollEnabled = shouldPollRide(ride);

  useRideLiveSync(
    syncEnabled ? ride?.id : null,
    (next) => applyRide(next),
    onLivePatch,
    {
      enabled: syncEnabled,
      pollIntervalMs: pollEnabled ? POLL_MS : 0,
    },
  );

  // Tick countdown tìm xe
  useEffect(() => {
    if (!ride || !isSearchingRideStatus(ride.status)) return;
    const t = setInterval(() => setNowMs(Date.now()), 250);
    return () => clearInterval(t);
  }, [ride?.id, ride?.status]);

  // Hết 120s tìm xe → cancel RPC (không để chuyến searching kẹt / banner kẹt)
  useEffect(() => {
    if (!ride || !isSearchingRideStatus(ride.status)) return;
    const remain = remainingSearchMsFromCreatedAt(ride.createdAt, nowMs);
    if (remain > 0) return;
    if (searchCancelSentRef.current === ride.id || cancelInFlightRef.current) return;
    searchCancelSentRef.current = ride.id;
    cancelInFlightRef.current = true;
    const id = ride.id;
    void api.rides
      .cancel(id, 'Hết thời gian tìm tài xế')
      .then((res) => {
        // Không ép về home — màn searching có thể hiện «Tìm lại»
        applyRide(res.data, { navigate: false });
      })
      .catch(() => {
        // Mạng lỗi: vẫn xóa local để không banner kẹt
        wipeLocal();
      })
      .finally(() => {
        cancelInFlightRef.current = false;
      });
  }, [api.rides, applyRide, nowMs, ride, wipeLocal]);

  // GPS tài xế — Realtime + soft poll
  useRideDriverLocationRealtime(
    ride?.id && isAssignedRideStatus(ride.status) && normalizeRideStatus(ride.status) !== 'completed'
      ? ride.id
      : null,
    ride?.driverId ?? null,
    (payload) => {
      setDriverPoint(payload.point);
      setDriver((prev) =>
        prev
          ? { ...prev, point: payload.point, heading: payload.heading }
          : prev,
      );
    },
  );

  useEffect(() => {
    if (!ride?.driverId || !isAssignedRideStatus(ride.status)) return;
    if (normalizeRideStatus(ride.status) === 'completed') return;
    void refreshDriver(ride.id);
    const t = setInterval(() => void refreshDriver(ride.id), 4000);
    return () => clearInterval(t);
  }, [refreshDriver, ride?.driverId, ride?.id, ride?.status]);

  const refreshActiveRide = useCallback(
    async (opts?: { navigate?: boolean }) => {
      if (!isAuthenticated || !user?.id) {
        wipeLocal();
        return null;
      }
      setLoading(true);
      setError(null);
      try {
        const storedId = await loadJson<string>(ACTIVE_RIDE_STORAGE_KEY);
        let found: Ride | null = null;
        if (storedId) {
          try {
            const res = await api.rides.get(storedId);
            const status = normalizeRideStatus(res.data.status);
            if (status === 'cancelled') {
              wipeLocal();
              setLoading(false);
              return null;
            }
            found = pickRecoverableActiveRide([res.data], {
              searchTimeoutMs: GOXE.searchTimeoutMs,
            });
            // searching vừa quá cửa sổ: vẫn giữ nếu đúng id đang theo dõi
            if (
              !found &&
              isSearchingRideStatus(status) &&
              rideRef.current?.id === res.data.id
            ) {
              found = res.data;
            }
          } catch {
            found = null;
          }
        }
        if (!found) {
          const list = await api.rides.list();
          const mine = list.data.filter((r) => r.riderId === user.id);
          found = pickRecoverableActiveRide(mine, {
            searchTimeoutMs: GOXE.searchTimeoutMs,
          });
        }

        if (!found) {
          // Không xóa ride local đang live chỉ vì list trống / mạng chậm
          const current = rideRef.current;
          if (current && shouldSyncRide(current)) {
            setLoading(false);
            return current;
          }
          wipeLocal();
          setLoading(false);
          return null;
        }

        applyRide(found, { navigate: opts?.navigate });
        return found;
      } catch {
        setLoading(false);
        return rideRef.current;
      }
    },
    [api.rides, applyRide, isAuthenticated, user?.id, wipeLocal],
  );

  // Cold start recovery
  useEffect(() => {
    if (!isReady || !isAuthenticated || !user?.id) {
      if (isReady && !isAuthenticated) {
        wipeLocal();
        navigatedOnceRef.current = false;
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      const found = await refreshActiveRide({ navigate: false });
      if (cancelled || !found) return;
      if (navigatedOnceRef.current) return;
      const href = routeForActiveRide(found);
      if (!href) return;
      if (isOnActiveRideScreen(segmentsRef.current, found.id)) {
        navigatedOnceRef.current = true;
        navKeyRef.current = `${href.pathname}:${href.params.id}`;
        return;
      }
      const root = String(segmentsRef.current[0] ?? '');
      if (root === 'auth') return;
      navigatedOnceRef.current = true;
      setRecovering(true);
      navKeyRef.current = `${href.pathname}:${href.params.id}`;
      router.replace(href as Href);
      setRecovering(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isReady, user?.id]);

  // Foreground soft refresh — không race timeout
  useEffect(() => {
    if (!isAuthenticated) return;
    const onChange = (state: AppStateStatus) => {
      if (state === 'active') {
        void refreshActiveRide({ navigate: false }).then((found) => {
          if (!found) return;
          const root = String(segmentsRef.current[0] ?? '');
          if (root === 'ride' && !isOnActiveRideScreen(segmentsRef.current, found.id)) {
            ensureRoute(found);
          }
        });
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [ensureRoute, isAuthenticated, refreshActiveRide]);

  useEffect(() => {
    if (typeof document === 'undefined' || !isAuthenticated) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void refreshActiveRide({ navigate: false });
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isAuthenticated, refreshActiveRide]);

  const cancelActiveRide = useCallback(
    async (reason: string) => {
      const current = rideRef.current;
      if (!current) {
        wipeLocal();
        return;
      }
      if (cancelInFlightRef.current) return;
      cancelInFlightRef.current = true;
      try {
        const res = await api.rides.cancel(current.id, reason);
        // Màn hình gọi cancel tự điều hướng — không alert trùng
        applyRide(res.data, { navigate: false });
      } finally {
        cancelInFlightRef.current = false;
      }
    },
    [api.rides, applyRide, wipeLocal],
  );

  const rateActiveRide = useCallback(
    async (stars: number, note?: string) => {
      const current = rideRef.current;
      if (!current) return;
      const res = await api.rides.rate(current.id, {
        stars,
        note,
        direction: 'rider_to_driver',
      });
      applyRide(res.data);
      wipeLocal();
    },
    [api.rides, applyRide, wipeLocal],
  );

  const phase = useMemo(
    () => deriveRiderRidePhase(ride, { nowMs, searchTimeoutMs: GOXE.searchTimeoutMs }),
    [nowMs, ride],
  );

  const remainingSearchMs = useMemo(() => {
    if (!ride || !isSearchingRideStatus(ride.status)) return 0;
    return remainingSearchMsFromCreatedAt(ride.createdAt, nowMs);
  }, [nowMs, ride]);

  const cancelLockRemainingMs = useMemo(() => {
    if (!ride || !isSearchingRideStatus(ride.status)) return 0;
    const created = Date.parse(ride.createdAt);
    if (!Number.isFinite(created)) return 0;
    return Math.max(0, GOXE.cancelLockMs - (nowMs - created));
  }, [nowMs, ride]);

  const value = useMemo<ActiveRideSessionValue>(
    () => ({
      ride,
      activeRide: ride,
      driver,
      driverPoint,
      phase,
      pinCode: ridePinCode(ride),
      loading,
      recovering,
      error,
      remainingSearchMs,
      cancelLockRemainingMs,
      driverLoading,
      ratingReady: isRideReadyForRiderRating(ride),
      refreshActiveRide,
      setActiveRide,
      clearActiveRide,
      openActiveRide,
      routeFor: routeForActiveRide,
      ensureRoute,
      cancelActiveRide,
      rateActiveRide,
      refreshDriver: () => refreshDriver(),
    }),
    [
      cancelActiveRide,
      cancelLockRemainingMs,
      clearActiveRide,
      driver,
      driverLoading,
      driverPoint,
      ensureRoute,
      error,
      loading,
      openActiveRide,
      phase,
      rateActiveRide,
      recovering,
      refreshActiveRide,
      refreshDriver,
      remainingSearchMs,
      ride,
      setActiveRide,
    ],
  );

  return (
    <ActiveRideSessionContext.Provider value={value}>
      {children}
    </ActiveRideSessionContext.Provider>
  );
}

/** Nhãn banner home — không dùng cho cancelled/completed. */
export function describeActiveRideStatus(ride: Ride): string {
  return describeRiderRidePhase(
    deriveRiderRidePhase(ride, { searchTimeoutMs: GOXE.searchTimeoutMs }),
  );
}

/** Alert hủy chuyến — dùng chung tracking. */
export function alertRideCancelled(onHome: () => void) {
  Alert.alert('Chuyến đã hủy', 'Chuyến đi của bạn đã được hủy.', [
    { text: 'Về trang chủ', onPress: onHome },
  ]);
}
