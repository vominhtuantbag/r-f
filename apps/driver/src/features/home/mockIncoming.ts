import type { IncomingFoodOrder, IncomingRideRequest } from './incomingTypes';

/**
 * Legacy export stubs — Driver UI không còn dùng dữ liệu giả.
 * Giữ type-compatible empty arrays để tránh import gãy trong tooling cũ.
 */
export const MOCK_RIDE_REQUESTS: IncomingRideRequest[] = [];
export const MOCK_FOOD_ORDERS: IncomingFoodOrder[] = [];
export const MOCK_PARCEL_REQUESTS: IncomingRideRequest[] = [];
export const MOCK_INTERCITY_REQUESTS: IncomingRideRequest[] = [];
