import type { ActiveTripData } from './types';

/**
 * @deprecated Không dùng trong UI live. Giữ type-check cho tooling cũ.
 * Active trip phải đến từ `mapRideToActiveTrip(api.rides.get(...))`.
 */
export const MOCK_ACTIVE_TRIP: ActiveTripData = {
  rideId: '',
  code: '',
  customerName: '',
  customerFirstName: '',
  paymentMethod: 'cash',
  pickupAddress: '',
  dropoffAddress: '',
  pickupPoint: { lat: 0, lng: 0 },
  dropoffPoint: { lat: 0, lng: 0 },
  etaMinutes: 0,
  distanceMeters: 0,
  fareMinor: 0,
  baseFareMinor: 0,
  distanceFareMinor: 0,
  currencySymbol: 'đ',
  commissionPercent: 10,
  otpCode: null,
  otpRequired: true,
  riderPhone: null,
};
