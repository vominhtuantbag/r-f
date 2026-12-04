import type { Ride } from '@ridefood/types';
import {
  isRecoverableActiveRide,
  isRideReadyForRiderRating,
  normalizeRideStatus,
  resolveRiderActiveRideHref,
} from '@ridefood/types';
import { GOXE } from '../../../theme/goxe';

export const ACTIVE_RIDE_STORAGE_KEY = 'rf.rider.activeRideId';

export type RiderActiveRideRoute =
  | { pathname: '/ride/[id]/searching'; params: { id: string } }
  | { pathname: '/ride/[id]/tracking'; params: { id: string } };

/** Chọn chuyến active mới nhất từ danh sách live. */
export function pickRecoverableActiveRide(
  rides: Ride[],
  opts?: { searchTimeoutMs?: number; nowMs?: number },
): Ride | null {
  const searchTimeoutMs = opts?.searchTimeoutMs ?? GOXE.searchTimeoutMs;
  const nowMs = opts?.nowMs ?? Date.now();
  const candidates = rides.filter((r) =>
    isRecoverableActiveRide(r, { searchTimeoutMs, nowMs }),
  );
  if (!candidates.length) return null;

  // Ưu tiên chuyến đang có tài xế / đang chạy / chờ tiền mặt hơn searching
  const rank = (r: Ride): number => {
    const s = normalizeRideStatus(r.status);
    if (s === 'in_progress') return 50;
    if (s === 'driver_arrived') return 40;
    if (s === 'accepted') return 30;
    if (s === 'completed' && !isRideReadyForRiderRating(r)) return 25;
    if (s === 'completed') return 20;
    if (s === 'searching' || s === 'bidding') return 10;
    return 0;
  };

  return [...candidates].sort((a, b) => {
    const d = rank(b) - rank(a);
    if (d !== 0) return d;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  })[0]!;
}

export function routeForActiveRide(ride: Ride): RiderActiveRideRoute | null {
  return resolveRiderActiveRideHref(ride, {
    searchTimeoutMs: GOXE.searchTimeoutMs,
  });
}

/** Đếm ngược tìm xe còn lại dựa trên created_at server. */
export function remainingSearchMsFromCreatedAt(
  createdAt: string,
  nowMs: number = Date.now(),
  timeoutMs: number = GOXE.searchTimeoutMs,
): number {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return timeoutMs;
  return Math.max(0, timeoutMs - (nowMs - created));
}

export function isOnActiveRideScreen(
  segments: readonly string[],
  rideId: string,
): boolean {
  // expo-router segments e.g. ['ride', '[id]', 'tracking'] or with actual id depending on version
  const root = String(segments[0] ?? '');
  if (root !== 'ride') return false;
  const joined = segments.map(String).join('/');
  return (
    joined.includes('tracking') ||
    joined.includes('searching') ||
    segments.includes(rideId)
  );
}
