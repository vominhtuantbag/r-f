import type { GeoPoint, Ride } from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';
import type { ActiveTripData, ActiveTripPhase } from './types';
import { firstNameOf } from './formatTrip';

function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Map trạng thái Ride → phase UI (payment/complete là phase cục bộ sau complete). */
export function phaseFromRideStatus(
  status: Ride['status'],
  localPhase?: ActiveTripPhase | null,
): ActiveTripPhase {
  // Ưu tiên phase UI cục bộ (PIN sheet / thanh toán) trước status server
  if (
    localPhase === 'AT_PICKUP' ||
    localPhase === 'ON_TRIP' ||
    localPhase === 'COLLECT_PAYMENT' ||
    localPhase === 'TRIP_COMPLETE' ||
    localPhase === 'IDLE_SEARCHING'
  ) {
    return localPhase;
  }

  switch (normalizeRideStatus(status)) {
    case 'accepted':
      return 'ARRIVING_PICKUP';
    case 'driver_arrived':
      return 'AT_PICKUP';
    case 'in_progress':
      return 'ON_TRIP';
    case 'completed':
      return 'COLLECT_PAYMENT';
    case 'cancelled':
      // Caller phải exit — không soft-map về ARRIVING
      return localPhase ?? 'IDLE_SEARCHING';
    default:
      return 'ARRIVING_PICKUP';
  }
}

export function statusPillLabel(phase: ActiveTripPhase): string {
  switch (phase) {
    case 'ARRIVING_PICKUP':
      return 'Sắp tới điểm đón';
    case 'AT_PICKUP':
      return 'Đã đến điểm đón';
    case 'ON_TRIP':
      return 'Đang trên chuyến';
    case 'COLLECT_PAYMENT':
    case 'TRIP_COMPLETE':
      return 'Đã kết thúc chuyến';
    default:
      return 'Đang tìm chuyến';
  }
}

export function mapRideToActiveTrip(ride: Ride, customerName?: string): ActiveTripData {
  const pickup = ride.stops.find((s) => s.type === 'pickup');
  const dropoff = ride.stops.find((s) => s.type === 'dropoff');
  const fare = ride.finalFareMinor ?? ride.estimatedFareMinor;
  const haversine =
    pickup?.point && dropoff?.point
      ? Math.max(800, Math.round(haversineMeters(pickup.point, dropoff.point)))
      : null;
  const stored =
    ride.distanceMeters != null && ride.distanceMeters > 0 ? ride.distanceMeters : null;
  const looksHardcoded =
    stored === 3000 && (ride.durationSeconds == null || ride.durationSeconds === 600);
  const distanceM =
    haversine != null && (stored == null || looksHardcoded)
      ? haversine
      : (stored ?? haversine ?? 3000);
  const baseFare = Math.round(fare * 0.07) || 5_000;
  const distanceFare = Math.max(0, fare - baseFare);
  const name = customerName?.trim() || `Khách ${ride.code.slice(-4)}`;
  const etaMin =
    ride.durationSeconds != null &&
    ride.durationSeconds > 0 &&
    !(looksHardcoded && haversine != null)
      ? Math.max(1, Math.round(ride.durationSeconds / 60))
      : Math.max(1, Math.round((distanceM / 1000 / 22) * 60));

  return {
    rideId: ride.id,
    code: ride.code,
    customerName: name,
    customerFirstName: firstNameOf(name),
    paymentMethod:
      ride.paymentMethod === 'cash'
        ? 'cash'
        : ride.paymentMethod === 'card' ||
            ride.paymentMethod === 'stripe' ||
            ride.paymentMethod === 'paypal' ||
            ride.paymentMethod === 'razorpay' ||
            ride.paymentMethod === 'myfatoorah'
          ? 'card'
          : 'wallet',
    pickupAddress: pickup?.address ?? 'Điểm đón',
    dropoffAddress: dropoff?.address ?? 'Điểm trả',
    pickupPoint: pickup?.point ?? { lat: 10.7769, lng: 106.7009 },
    dropoffPoint: dropoff?.point ?? { lat: 10.79, lng: 106.72 },
    etaMinutes: etaMin,
    distanceMeters: distanceM,
    fareMinor: fare,
    baseFareMinor: baseFare,
    distanceFareMinor: distanceFare,
    currencySymbol: 'đ',
    commissionPercent: 10,
    otpCode: ride.otpCode,
    /** Chỉ tắt PIN khi market/ride set rõ `false`. */
    otpRequired: ride.otpRequired !== false,
    riderPhone: null,
  };
}

export function computeEarnings(trip: ActiveTripData): {
  gross: number;
  commission: number;
  net: number;
} {
  const gross = trip.fareMinor;
  const commission = Math.round((gross * trip.commissionPercent) / 100);
  return { gross, commission, net: Math.max(0, gross - commission) };
}
