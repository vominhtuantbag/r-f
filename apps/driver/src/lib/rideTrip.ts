import type { Ride, TripTransitionRequest } from '@ridefood/types';
import { isRecoverableDriverRide, normalizeRideStatus } from '@ridefood/types';
import type { ActiveTripPhase } from '../features/trip/types';

export function pickupAddress(ride: Ride): string {
  return ride.stops.find((s) => s.type === 'pickup')?.address ?? 'Điểm đón';
}

export function dropoffAddress(ride: Ride): string {
  return ride.stops.find((s) => s.type === 'dropoff')?.address ?? 'Điểm đến';
}

export function nextTransitionAction(
  ride: Ride,
): 'accept' | 'arrive' | 'start' | 'complete' | null {
  switch (normalizeRideStatus(ride.status)) {
    case 'searching':
    case 'bidding':
      return 'accept';
    case 'accepted':
      return 'arrive';
    case 'driver_arrived':
      return 'start';
    case 'in_progress':
      return 'complete';
    default:
      return null;
  }
}

export function transitionLabel(action: TripTransitionRequest['action']): string {
  const labels: Record<TripTransitionRequest['action'], string> = {
    accept: 'Nhận chuyến',
    arrive: 'Đã đến điểm đón',
    start: 'Bắt đầu chuyến',
    complete: 'Hoàn thành',
    confirm_cash: 'Đã nhận tiền mặt',
    cancel: 'Hủy',
  };
  return labels[action];
}

export function isActiveTrip(ride: Ride, driverId: string): boolean {
  return isRecoverableDriverRide(ride, driverId);
}

export function isIncomingRequest(ride: Ride): boolean {
  const status = normalizeRideStatus(ride.status);
  return (status === 'bidding' || status === 'searching') && ride.driverId == null;
}

export function isCancelledRide(ride: Pick<Ride, 'status'> | null | undefined): boolean {
  return normalizeRideStatus(ride?.status) === 'cancelled';
}

export function isTerminalRideStatus(status: Ride['status'] | string | null | undefined): boolean {
  const s = normalizeRideStatus(status);
  return s === 'cancelled' || s === 'completed';
}

/** Phase UI từ ride RPC — không giữ local soft-fail. */
export function phaseFromRpcRide(ride: Pick<Ride, 'status'>): ActiveTripPhase | null {
  switch (normalizeRideStatus(ride.status)) {
    case 'accepted':
      return 'ARRIVING_PICKUP';
    case 'driver_arrived':
      return 'AT_PICKUP';
    case 'in_progress':
      return 'ON_TRIP';
    case 'completed':
      return 'COLLECT_PAYMENT';
    case 'cancelled':
      return null;
    default:
      return null;
  }
}

export const RIDER_CANCELLED_ALERT = {
  title: 'Chuyến đã hủy',
  message: 'Khách hàng đã hủy chuyến',
} as const;

const alertedCancelIds = new Set<string>();

/** Tránh double Alert khi Home + Ride cùng nhận cancelled. */
export function shouldAlertRiderCancelled(rideId: string): boolean {
  if (!rideId || alertedCancelIds.has(rideId)) return false;
  alertedCancelIds.add(rideId);
  // Giới hạn bộ nhớ
  if (alertedCancelIds.size > 40) {
    const first = alertedCancelIds.values().next().value;
    if (first) alertedCancelIds.delete(first);
  }
  return true;
}
