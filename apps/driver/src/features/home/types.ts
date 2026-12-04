import type { ReactNode } from 'react';
import type { IncomingHomeItem } from './incomingTypes';

export type DriverServiceKey = 'ride' | 'food' | 'parcel' | 'intercity';

export interface DriverHomeStats {
  todayEarningsMinor: number;
  tripCount: number;
  rating: number;
}

export interface DriverHomeViewProps {
  online: boolean;
  canGoOnline: boolean;
  locked: boolean;
  lockTitle?: string | null;
  lockBody?: string | null;
  mapCenter: { lat: number; lng: number };
  stats: DriverHomeStats;
  activeService: DriverServiceKey;
  incomingItems: IncomingHomeItem[];
  busyId?: string | null;
  feedLoading?: boolean;
  onlineBusy?: boolean;
  onToggleOnline: (next: boolean) => void;
  onSelectService: (service: DriverServiceKey) => void;
  onOpenMenu: () => void;
  onDeclineItem: (item: IncomingHomeItem) => void;
  onAcceptItem: (item: IncomingHomeItem) => void;
  onUpdateDocs?: () => void;
  onUpdateVehicle?: () => void;
  sheetHeaderSlot?: ReactNode;
}
