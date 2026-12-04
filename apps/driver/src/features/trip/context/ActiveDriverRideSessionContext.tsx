import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useRouter, useSegments, type Href } from 'expo-router';
import type { Ride } from '@ridefood/types';
import { isRecoverableDriverRide, normalizeRideStatus } from '@ridefood/types';
import { subscribeRideStatus } from '@ridefood/supabase';
import { loadJson, saveJson } from '../../../lib/storage';
import { useApi, useAuth } from '../../../providers/AppProviders';
import {
  setActiveTripSession,
  clearActiveTripSession,
} from '../activeTripSession';
import { mapRideToActiveTrip } from '../stateMachine';
import {
  ACTIVE_DRIVER_RIDE_STORAGE_KEY,
  isOnDriverActiveRideScreen,
  phaseForDriverRecovery,
  pickRecoverableDriverRide,
  routeForDriverActiveRide,
  type DriverActiveRideRoute,
} from '../lib/activeDriverRideSession';

const ACTIVE_POLL_MS = 3_000;

interface ActiveDriverRideSessionValue {
  activeRide: Ride | null;
  loading: boolean;
  recovering: boolean;
  /** true khi sync gần nhất thấy cancelled (UI hiện alert rồi clear). */
  lastCancelledRideId: string | null;
  ackCancelledRide: () => void;
  refreshActiveRide: (opts?: { navigate?: boolean }) => Promise<Ride | null>;
  setActiveRide: (ride: Ride | null) => void;
  clearActiveRide: () => void;
  openActiveRide: () => void;
  routeFor: (ride: Ride) => DriverActiveRideRoute | null;
}

const ActiveDriverRideSessionContext =
  createContext<ActiveDriverRideSessionValue | null>(null);

export function useActiveDriverRideSession(): ActiveDriverRideSessionValue {
  const ctx = useContext(ActiveDriverRideSessionContext);
  if (!ctx) {
    throw new Error(
      'useActiveDriverRideSession requires ActiveDriverRideSessionProvider',
    );
  }
  return ctx;
}

export function useActiveDriverRideSessionOptional(): ActiveDriverRideSessionValue | null {
  return useContext(ActiveDriverRideSessionContext);
}

function shouldSyncActiveRide(ride: Ride, driverId: string): boolean {
  // Poll/realtime tới khi terminal thật (cancelled) hoặc UI clear sau next-trip
  if (normalizeRideStatus(ride.status) === 'cancelled') return false;
  return isRecoverableDriverRide(ride, driverId);
}

export function ActiveDriverRideSessionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { api } = useApi();
  const { isAuthenticated, isReady, user } = useAuth();
  const router = useRouter();
  const segments = useSegments();
  const [activeRide, setActiveRideState] = useState<Ride | null>(null);
  const [loading, setLoading] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [lastCancelledRideId, setLastCancelledRideId] = useState<string | null>(
    null,
  );
  const navigatedOnceRef = useRef(false);
  const rideRef = useRef<Ride | null>(null);
  rideRef.current = activeRide;

  const persistId = useCallback(async (id: string | null) => {
    await saveJson<string | null>(ACTIVE_DRIVER_RIDE_STORAGE_KEY, id);
  }, []);

  const syncLocalSession = useCallback((ride: Ride | null) => {
    if (!ride) {
      clearActiveTripSession();
      return;
    }
    setActiveTripSession(
      mapRideToActiveTrip(ride, 'Khách'),
      phaseForDriverRecovery(ride),
    );
  }, []);

  const setActiveRide = useCallback(
    (ride: Ride | null) => {
      setActiveRideState(ride);
      rideRef.current = ride;
      void persistId(ride?.id ?? null);
      syncLocalSession(ride);
    },
    [persistId, syncLocalSession],
  );

  const clearActiveRide = useCallback(() => {
    setActiveRide(null);
  }, [setActiveRide]);

  const ackCancelledRide = useCallback(() => {
    setLastCancelledRideId(null);
  }, []);

  const applyRemoteRide = useCallback(
    (ride: Ride, driverId: string) => {
      const status = normalizeRideStatus(ride.status);
      if (status === 'cancelled') {
        setLastCancelledRideId(ride.id);
        setActiveRide(null);
        return null;
      }
      if (isRecoverableDriverRide(ride, driverId)) {
        setActiveRide(ride);
        return ride;
      }
      // completed sau cash / terminal khác → giữ tới khi next-trip clear
      if (status === 'completed' && rideRef.current?.id === ride.id) {
        setActiveRide(ride);
        return ride;
      }
      if (rideRef.current?.id === ride.id && !isRecoverableDriverRide(ride, driverId)) {
        // Không còn recoverable (đã cash) — giữ state tới clearActiveRide từ UI
        setActiveRideState(ride);
        rideRef.current = ride;
        syncLocalSession(ride);
        return ride;
      }
      return rideRef.current;
    },
    [setActiveRide, syncLocalSession],
  );

  const openActiveRide = useCallback(() => {
    const ride = rideRef.current;
    const driverId = user?.id;
    if (!ride || !driverId) return;
    const href = routeForDriverActiveRide(ride, driverId);
    if (!href) return;
    router.replace(href as Href);
  }, [router, user?.id]);

  const refreshActiveRide = useCallback(
    async (opts?: { navigate?: boolean }) => {
      const driverId = user?.id;
      if (!isAuthenticated || !driverId) {
        setActiveRide(null);
        return null;
      }
      setLoading(true);
      try {
        const storedId = await loadJson<string>(ACTIVE_DRIVER_RIDE_STORAGE_KEY);
        let found: Ride | null = null;

        if (storedId) {
          try {
            const res = await api.rides.get(storedId);
            const status = normalizeRideStatus(res.data.status);
            if (status === 'cancelled') {
              setLastCancelledRideId(res.data.id);
              setActiveRide(null);
              return null;
            }
            if (isRecoverableDriverRide(res.data, driverId)) {
              found = res.data;
            } else if (
              status === 'completed' &&
              rideRef.current?.id === storedId
            ) {
              found = res.data;
            }
          } catch {
            found = null;
          }
        }

        if (!found) {
          const list = await api.rides.list();
          const mine = list.data.filter((r) => r.driverId === driverId);
          found = pickRecoverableDriverRide(mine, driverId);
        }

        setActiveRide(found);

        if (opts?.navigate && found) {
          const href = routeForDriverActiveRide(found, driverId);
          if (href && !isOnDriverActiveRideScreen(segments, found.id)) {
            setRecovering(true);
            router.replace(href as Href);
            setRecovering(false);
          }
        }

        return found;
      } catch {
        return rideRef.current;
      } finally {
        setLoading(false);
      }
    },
    [api.rides, isAuthenticated, router, segments, setActiveRide, user?.id],
  );

  // Cold start / F5 / login
  useEffect(() => {
    if (!isReady || !isAuthenticated || !user?.id) {
      if (isReady && !isAuthenticated) {
        setActiveRide(null);
        navigatedOnceRef.current = false;
      }
      return;
    }
    let cancelled = false;
    void (async () => {
      const ride = await refreshActiveRide({ navigate: false });
      if (cancelled || !ride) return;
      if (navigatedOnceRef.current) return;
      const href = routeForDriverActiveRide(ride, user.id);
      if (!href) return;
      if (isOnDriverActiveRideScreen(segments, ride.id)) {
        navigatedOnceRef.current = true;
        return;
      }
      const root = String(segments[0] ?? '');
      if (root === 'auth' || root === 'onboarding') return;
      navigatedOnceRef.current = true;
      setRecovering(true);
      router.replace(href as Href);
      setRecovering(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- cold-start once per auth
  }, [isAuthenticated, isReady, user?.id]);

  // Foreground / resume
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return;
    const onChange = (state: AppStateStatus) => {
      if (state !== 'active') return;
      void refreshActiveRide({ navigate: false }).then((ride) => {
        if (!ride) return;
        const root = String(segments[0] ?? '');
        if (root === 'ride' && !isOnDriverActiveRideScreen(segments, ride.id)) {
          const href = routeForDriverActiveRide(ride, user.id);
          if (href) router.replace(href as Href);
          return;
        }
        if (root === '(tabs)' || root === '') {
          const href = routeForDriverActiveRide(ride, user.id);
          if (href) router.replace(href as Href);
        }
      });
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [isAuthenticated, refreshActiveRide, router, segments, user?.id]);

  // Web: visibility / F5 soft resume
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

  // Realtime + 3s poll — chỉ phụ thuộc rideId (không re-subscribe mỗi lần đổi status)
  useEffect(() => {
    const driverId = user?.id;
    const rideId = activeRide?.id ?? null;
    if (!isAuthenticated || !driverId || !rideId) return;

    const seed = rideRef.current;
    if (!seed || seed.id !== rideId) return;
    if (!shouldSyncActiveRide(seed, driverId)) return;

    let alive = true;

    const applyGet = async () => {
      try {
        const res = await api.rides.get(rideId);
        if (!alive) return;
        applyRemoteRide(res.data, driverId);
      } catch {
        /* giữ state */
      }
    };

    const sub = subscribeRideStatus(rideId, ({ status, row }) => {
      if (!alive) return;
      const nextStatus = normalizeRideStatus(status);
      if (nextStatus === 'cancelled') {
        setLastCancelledRideId(rideId);
        setActiveRide(null);
        return;
      }
      const base =
        rideRef.current && rideRef.current.id === rideId
          ? rideRef.current
          : seed;
      const merged: Ride = {
        ...base,
        status: nextStatus,
        updatedAt:
          typeof row.updated_at === 'string'
            ? row.updated_at
            : new Date().toISOString(),
      };
      void applyGet();
      if (isRecoverableDriverRide(merged, driverId)) {
        setActiveRideState(merged);
        rideRef.current = merged;
        syncLocalSession(merged);
      }
    });

    const poll = setInterval(() => {
      const current = rideRef.current;
      if (!current || current.id !== rideId) return;
      if (!shouldSyncActiveRide(current, driverId)) return;
      void applyGet();
    }, ACTIVE_POLL_MS);

    return () => {
      alive = false;
      void sub.unsubscribe();
      clearInterval(poll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ theo rideId; callback qua refs/state ổn định
  }, [activeRide?.id, api.rides, applyRemoteRide, isAuthenticated, setActiveRide, syncLocalSession, user?.id]);

  const value = useMemo<ActiveDriverRideSessionValue>(
    () => ({
      activeRide,
      loading,
      recovering,
      lastCancelledRideId,
      ackCancelledRide,
      refreshActiveRide,
      setActiveRide,
      clearActiveRide,
      openActiveRide,
      routeFor: (ride) =>
        user?.id ? routeForDriverActiveRide(ride, user.id) : null,
    }),
    [
      ackCancelledRide,
      activeRide,
      clearActiveRide,
      lastCancelledRideId,
      loading,
      openActiveRide,
      recovering,
      refreshActiveRide,
      setActiveRide,
      user?.id,
    ],
  );

  return (
    <ActiveDriverRideSessionContext.Provider value={value}>
      {children}
    </ActiveDriverRideSessionContext.Provider>
  );
}
