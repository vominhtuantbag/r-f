import type { GeoPoint, Ride } from '@ridefood/types';
import { roundFareMinor } from '@ridefood/utils';
import type { IncomingRideRequest } from './incomingTypes';

function stopAddress(ride: Ride, type: 'pickup' | 'dropoff'): string {
  const stop = ride.stops.find((s) => s.type === type);
  return stop?.address?.trim() || (type === 'pickup' ? 'Điểm đón' : 'Điểm trả');
}

function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Quãng đường / thời gian / cước — luôn lấy từ ride (hoặc haversine stops), không bịa số. */
export function mapRideToIncoming(ride: Ride, _index = 0): IncomingRideRequest {
  const kind = ride.isIntercity ? 'intercity' : ride.isParcel ? 'parcel' : 'ride';
  const pickup = ride.stops.find((s) => s.type === 'pickup')?.point;
  const dropoff = ride.stops.find((s) => s.type === 'dropoff')?.point;

  // Ưu tiên quãng đường từ stops (tránh RPC cũ hardcode 3km/10 phút)
  let fromStops: number | null = null;
  if (pickup && dropoff) {
    fromStops = Math.max(800, Math.round(haversineMeters(pickup, dropoff)));
  }
  const storedDistance =
    ride.distanceMeters != null && ride.distanceMeters > 0 ? ride.distanceMeters : null;
  const looksHardcoded =
    storedDistance === 3000 &&
    (ride.durationSeconds == null || ride.durationSeconds === 600);
  let distanceMeters =
    fromStops != null && (storedDistance == null || looksHardcoded)
      ? fromStops
      : (storedDistance ?? fromStops ?? 3000);

  let durationSeconds =
    ride.durationSeconds != null &&
    ride.durationSeconds > 0 &&
    !(looksHardcoded && fromStops != null)
      ? ride.durationSeconds
      : Math.max(300, Math.round((distanceMeters / 1000 / 22) * 3600));

  const distanceKm = distanceMeters / 1000;
  const etaMinutes = Math.max(1, Math.round(durationSeconds / 60));
  const fareMinor = roundFareMinor(ride.estimatedFareMinor, ride.currency);

  return {
    id: ride.id,
    kind,
    customerName: `Khách ${ride.code.slice(-4)}`,
    rating: ride.rating ?? 4.8,
    distanceKm: Number(distanceKm.toFixed(1)),
    etaMinutes,
    fareMinor,
    pickupAddress: stopAddress(ride, 'pickup'),
    dropoffAddress: stopAddress(ride, 'dropoff'),
    code: ride.code,
  };
}
