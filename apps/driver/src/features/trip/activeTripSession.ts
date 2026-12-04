import type { IncomingRideRequest } from '../home/incomingTypes';
import { saveJson } from '../../lib/storage';
import { ACTIVE_DRIVER_RIDE_STORAGE_KEY } from './lib/activeDriverRideSession';
import type { ActiveTripData, ActiveTripPhase } from './types';

/** Session chuyến đang chạy (RAM + persist id cho F5/recovery). */
let sessionTrip: ActiveTripData | null = null;
let sessionPhase: ActiveTripPhase = 'ARRIVING_PICKUP';

function persistRideId(rideId: string | null): void {
  void saveJson<string | null>(ACTIVE_DRIVER_RIDE_STORAGE_KEY, rideId);
}

export function setActiveTripSession(
  trip: ActiveTripData,
  phase: ActiveTripPhase = 'ARRIVING_PICKUP',
): void {
  sessionTrip = trip;
  sessionPhase = phase;
  if (!isMockTripId(trip.rideId)) {
    persistRideId(trip.rideId);
  }
}

export function getActiveTripSession(): ActiveTripData | null {
  return sessionTrip;
}

export function getActiveTripSessionPhase(): ActiveTripPhase {
  return sessionPhase;
}

export function setActiveTripSessionPhase(phase: ActiveTripPhase): void {
  sessionPhase = phase;
  if (sessionTrip && !isMockTripId(sessionTrip.rideId)) {
    persistRideId(sessionTrip.rideId);
  }
}

export function clearActiveTripSession(): void {
  sessionTrip = null;
  sessionPhase = 'ARRIVING_PICKUP';
  persistRideId(null);
}

export function isMockTripId(id: string | undefined | null): boolean {
  return Boolean(id && (id.startsWith('mock-') || id.startsWith('demo-')));
}

/** Map thẻ incoming → ActiveTrip (toạ độ lấy từ market/GPS ở caller khi có). */
export function incomingRideToActiveTrip(item: IncomingRideRequest): ActiveTripData {
  const first =
    item.customerName.trim().split(/\s+/).filter(Boolean).slice(-1)[0] || 'Khách';
  const distanceM = Math.round(item.distanceKm * 1000);
  const baseFare = Math.max(5_000, Math.round(item.fareMinor * 0.07));

  return {
    rideId: item.id,
    code: item.code ?? item.id.slice(0, 8).toUpperCase(),
    customerName: item.customerName,
    customerFirstName: first,
    paymentMethod: 'cash',
    pickupAddress: item.pickupAddress,
    dropoffAddress: item.dropoffAddress,
    pickupPoint: { lat: 0, lng: 0 },
    dropoffPoint: { lat: 0, lng: 0 },
    etaMinutes: item.etaMinutes,
    distanceMeters: distanceM,
    fareMinor: item.fareMinor,
    baseFareMinor: baseFare,
    distanceFareMinor: Math.max(0, item.fareMinor - baseFare),
    currencySymbol: 'đ',
    commissionPercent: 10,
    completedAtLabel: undefined,
    otpCode: null,
    otpRequired: true,
    riderPhone: null,
  };
}
