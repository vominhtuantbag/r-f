import type { GeoPoint, PaymentMethod } from '@ridefood/types';

export type RidePlaceTarget = 'pickup' | 'dropoff';

export interface RidePlace {
  id: string;
  title: string;
  address: string;
  point: GeoPoint;
  kind?: 'home' | 'work' | 'current' | 'recent' | 'search' | 'map' | 'saved';
}

export interface RideBookingDraft {
  pickup: RidePlace | null;
  dropoff: RidePlace | null;
  vehicleTypeId: string | null;
  paymentMethod: PaymentMethod;
  notes: string;
  promoCode: string;
  preferFamiliarDriver: boolean;
  isParcel: boolean;
  isIntercity: boolean;
}

