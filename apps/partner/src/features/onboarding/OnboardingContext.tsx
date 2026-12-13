import React, { createContext, useContext, useState } from 'react';
import {
  DEFAULT_OPENING_HOURS,
  type OpeningDay,
  type PartnerRestaurant,
} from '../partner/partnerApi';

export interface OnboardingDraft {
  restaurantId: string | null;
  name: string;
  ownerName: string;
  cuisines: string[];
  address: string;
  lat: number;
  lng: number;
  logoUrl: string | null;
  coverUrl: string | null;
  openingHours: OpeningDay[];
}

const INITIAL_DRAFT: OnboardingDraft = {
  restaurantId: null,
  name: '',
  ownerName: '',
  cuisines: [],
  address: '',
  lat: 10.7769,
  lng: 106.7009,
  logoUrl: null,
  coverUrl: null,
  openingHours: DEFAULT_OPENING_HOURS.map((d) => ({ ...d })),
};

interface OnboardingContextValue {
  draft: OnboardingDraft;
  patchDraft: (patch: Partial<OnboardingDraft>) => void;
  hydrateFromRestaurant: (r: PartnerRestaurant) => void;
  resetDraft: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<OnboardingDraft>(INITIAL_DRAFT);

  const patchDraft = (patch: Partial<OnboardingDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const hydrateFromRestaurant = (r: PartnerRestaurant) => {
    setDraft({
      restaurantId: r.id,
      name: r.name,
      ownerName: r.meta.ownerName,
      cuisines: [...r.meta.cuisines],
      address: r.address,
      lat: r.lat,
      lng: r.lng,
      logoUrl: r.logoUrl,
      coverUrl: r.coverUrl,
      openingHours: r.meta.openingHours.map((d) => ({ ...d })),
    });
  };

  const resetDraft = () => {
    setDraft({
      ...INITIAL_DRAFT,
      openingHours: DEFAULT_OPENING_HOURS.map((d) => ({ ...d })),
    });
  };

  return (
    <OnboardingContext.Provider
      value={{ draft, patchDraft, hydrateFromRestaurant, resetDraft }}
    >
      {children}
    </OnboardingContext.Provider>
  );
}

export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx) throw new Error('useOnboarding requires OnboardingProvider');
  return ctx;
}
