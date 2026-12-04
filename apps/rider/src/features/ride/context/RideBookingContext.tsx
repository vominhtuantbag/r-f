import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import type { PaymentMethod } from '@ridefood/types';
import { CURRENT_LOCATION_PLACE } from '../data/placesMock';
import type { RideBookingDraft, RidePlace, RidePlaceTarget } from '../types';

interface RideBookingContextValue {
  draft: RideBookingDraft;
  setPickup: (place: RidePlace | null) => void;
  setDropoff: (place: RidePlace | null) => void;
  setPlaceForTarget: (target: RidePlaceTarget, place: RidePlace) => void;
  setVehicleTypeId: (id: string | null) => void;
  setPaymentMethod: (method: PaymentMethod) => void;
  setNotes: (notes: string) => void;
  setPromoCode: (code: string) => void;
  setPreferFamiliarDriver: (value: boolean) => void;
  setIsParcel: (value: boolean) => void;
  setIsIntercity: (value: boolean) => void;
  resetDraft: (opts?: { keepParcel?: boolean }) => void;
  canContinue: boolean;
}

const defaultDraft = (isParcel = false): RideBookingDraft => ({
  pickup: CURRENT_LOCATION_PLACE,
  dropoff: null,
  vehicleTypeId: null,
  paymentMethod: 'cash',
  notes: '',
  promoCode: '',
  preferFamiliarDriver: false,
  isParcel,
  isIntercity: false,
});

const RideBookingContext = createContext<RideBookingContextValue | null>(null);

export function RideBookingProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<RideBookingDraft>(() => defaultDraft());

  const setPickup = useCallback((place: RidePlace | null) => {
    setDraft((d) => ({ ...d, pickup: place }));
  }, []);

  const setDropoff = useCallback((place: RidePlace | null) => {
    setDraft((d) => ({ ...d, dropoff: place }));
  }, []);

  const setPlaceForTarget = useCallback((target: RidePlaceTarget, place: RidePlace) => {
    setDraft((d) =>
      target === 'pickup' ? { ...d, pickup: place } : { ...d, dropoff: place },
    );
  }, []);

  const setVehicleTypeId = useCallback((id: string | null) => {
    setDraft((d) => ({ ...d, vehicleTypeId: id }));
  }, []);

  const setPaymentMethod = useCallback((method: PaymentMethod) => {
    setDraft((d) => ({ ...d, paymentMethod: method }));
  }, []);

  const setNotes = useCallback((notes: string) => {
    setDraft((d) => ({ ...d, notes }));
  }, []);

  const setPromoCode = useCallback((promoCode: string) => {
    setDraft((d) => ({ ...d, promoCode }));
  }, []);

  const setPreferFamiliarDriver = useCallback((preferFamiliarDriver: boolean) => {
    setDraft((d) => ({ ...d, preferFamiliarDriver }));
  }, []);

  const setIsParcel = useCallback((isParcel: boolean) => {
    setDraft((d) => ({ ...d, isParcel }));
  }, []);

  const setIsIntercity = useCallback((isIntercity: boolean) => {
    setDraft((d) => ({ ...d, isIntercity }));
  }, []);

  const resetDraft = useCallback((opts?: { keepParcel?: boolean }) => {
    setDraft(defaultDraft(Boolean(opts?.keepParcel)));
  }, []);

  const value = useMemo<RideBookingContextValue>(
    () => ({
      draft,
      setPickup,
      setDropoff,
      setPlaceForTarget,
      setVehicleTypeId,
      setPaymentMethod,
      setNotes,
      setPromoCode,
      setPreferFamiliarDriver,
      setIsParcel,
      setIsIntercity,
      resetDraft,
      canContinue: Boolean(draft.pickup && draft.dropoff),
    }),
    [
      draft,
      resetDraft,
      setDropoff,
      setIsIntercity,
      setIsParcel,
      setNotes,
      setPaymentMethod,
      setPlaceForTarget,
      setPreferFamiliarDriver,
      setPromoCode,
      setPickup,
      setVehicleTypeId,
    ],
  );

  return (
    <RideBookingContext.Provider value={value}>{children}</RideBookingContext.Provider>
  );
}

export function useRideBooking(): RideBookingContextValue {
  const ctx = useContext(RideBookingContext);
  if (!ctx) throw new Error('useRideBooking requires RideBookingProvider');
  return ctx;
}
