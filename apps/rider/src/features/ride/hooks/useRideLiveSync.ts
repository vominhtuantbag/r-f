import { useEffect, useRef } from 'react';
import type { Ride, RideStatus } from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';
import { subscribeRideStatus } from '@ridefood/supabase';
import { useApi } from '../../../providers/AppProviders';

export type RideLivePatch = {
  rideId: string;
  status: RideStatus;
  driverId: string | null;
  otpCode: string | null;
  cashConfirmedAt: string | null;
  paymentStatus: string | null;
  updatedAt: string | null;
};

function rideSyncKey(ride: Ride): string {
  return [
    ride.status,
    ride.updatedAt,
    ride.driverId ?? '',
    ride.otpCode ?? '',
    ride.cashConfirmedAt ?? '',
    ride.paymentStatus ?? '',
  ].join('|');
}

const DEFAULT_POLL_MS = 3000;

/**
 * Đồng bộ một `rideId`:
 * 1. Supabase Realtime `postgres_changes` trên `rides`
 * 2. Soft refetch sau mỗi UPDATE
 * 3. Poll fallback (mặc định 3s) khi `pollIntervalMs > 0`
 */
export function useRideLiveSync(
  rideId: string | null | undefined,
  onRide: (ride: Ride) => void,
  onPatch?: (patch: RideLivePatch) => void,
  options?: { enabled?: boolean; pollIntervalMs?: number },
): void {
  const { api } = useApi();
  const enabled = options?.enabled !== false && Boolean(rideId);
  const pollIntervalMs = options?.pollIntervalMs ?? DEFAULT_POLL_MS;
  const pollEnabled = enabled && pollIntervalMs > 0;

  const onRideRef = useRef(onRide);
  const onPatchRef = useRef(onPatch);
  onRideRef.current = onRide;
  onPatchRef.current = onPatch;

  const lastKeyRef = useRef<string | null>(null);
  const fetchGenRef = useRef(0);
  const apiRef = useRef(api.rides);
  apiRef.current = api.rides;

  const softFetch = useRef((id: string) => {
    const gen = ++fetchGenRef.current;
    void apiRef.current
      .get(id)
      .then((res) => {
        if (gen !== fetchGenRef.current) return;
        const key = rideSyncKey(res.data);
        if (key === lastKeyRef.current) return;
        lastKeyRef.current = key;
        onRideRef.current(res.data);
      })
      .catch(() => undefined);
  });

  useEffect(() => {
    lastKeyRef.current = null;
    fetchGenRef.current += 1;
  }, [rideId]);

  useEffect(() => {
    if (!enabled || !rideId) return;
    const sub = subscribeRideStatus(rideId, (p) => {
      const row = p.row as {
        driver_id?: string | null;
        otp_code?: string | null;
        cash_confirmed_at?: string | null;
        payment_status?: string | null;
        updated_at?: string | null;
      };
      onPatchRef.current?.({
        rideId: p.rideId,
        status: normalizeRideStatus(p.status),
        driverId: row.driver_id ? String(row.driver_id) : null,
        otpCode: row.otp_code != null ? String(row.otp_code) : null,
        cashConfirmedAt: row.cash_confirmed_at ?? null,
        paymentStatus: row.payment_status != null ? String(row.payment_status) : null,
        updatedAt: row.updated_at ?? null,
      });
      softFetch.current(rideId);
    });
    return () => {
      void sub.unsubscribe();
    };
  }, [enabled, rideId]);

  useEffect(() => {
    if (!pollEnabled || !rideId) return;
    softFetch.current(rideId);
    const timer = setInterval(() => softFetch.current(rideId), pollIntervalMs);
    return () => clearInterval(timer);
  }, [pollEnabled, pollIntervalMs, rideId]);
}
