import type { Ride } from '@ridefood/types';
import {
  isRecoverableDriverRide,
  normalizeRideStatus,
  resolveDriverActiveRideHref,
} from '@ridefood/types';
import type { ActiveTripPhase } from '../types';
import { phaseFromRideStatus } from '../stateMachine';

export const ACTIVE_DRIVER_RIDE_STORAGE_KEY = 'rf.driver.activeRideId';

export type DriverActiveRideRoute = {
  pathname: '/ride/[id]';
  params: { id: string };
};

/** Chọn chuyến recoverable mới nhất thuộc tài xế. */
export function pickRecoverableDriverRide(
  rides: Ride[],
  driverId: string,
): Ride | null {
  const candidates = rides.filter((r) => isRecoverableDriverRide(r, driverId));
  if (!candidates.length) return null;

  const rank = (r: Ride): number => {
    const s = normalizeRideStatus(r.status);
    if (s === 'in_progress') return 50;
    if (s === 'driver_arrived') return 40;
    if (s === 'accepted') return 30;
    if (s === 'completed') return 20;
    return 0;
  };

  return [...candidates].sort((a, b) => {
    const d = rank(b) - rank(a);
    if (d !== 0) return d;
    return Date.parse(b.updatedAt || b.createdAt) - Date.parse(a.updatedAt || a.createdAt);
  })[0]!;
}

export function routeForDriverActiveRide(
  ride: Ride,
  driverId: string,
): DriverActiveRideRoute | null {
  return resolveDriverActiveRideHref(ride, driverId);
}

export function phaseForDriverRecovery(ride: Ride): ActiveTripPhase {
  // Recovery theo status server — không giữ phase UI cũ lệch stage
  return phaseFromRideStatus(ride.status, null);
}

export function isOnDriverActiveRideScreen(
  segments: readonly string[],
  rideId: string,
): boolean {
  const root = String(segments[0] ?? '');
  if (root !== 'ride') return false;
  const joined = segments.map(String).join('/');
  return joined.includes(rideId) || segments.includes(rideId) || segments.includes('[id]');
}

export function describeDriverActiveRideStatus(ride: Ride): string {
  const s = normalizeRideStatus(ride.status);
  switch (s) {
    case 'accepted':
      return 'Đang trên đường đón khách';
    case 'driver_arrived':
      return 'Đã tới điểm đón';
    case 'in_progress':
      return 'Đang chở khách';
    case 'completed':
      return 'Chờ xác nhận tiền mặt';
    default:
      return 'Chuyến đang hoạt động';
  }
}
