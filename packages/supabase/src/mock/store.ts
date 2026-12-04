import type {
  DriverDocument,
  DriverOnboardingStatus,
  FareBid,
  FoodOrder,
  FoodOrderStatus,
  GamificationProfile,
  MenuItem,
  MergedOrderBatch,
  Ride,
  RideChatMessage,
  SupportTicket,
  SupportTicketMessage,
  User,
  UserSubscription,
  WalletTransaction,
} from '@ridefood/types';
import {
  createSeedBatches,
  createSeedBids,
  createSeedGamification,
  createSeedOrders,
  createSeedRides,
  createSeedSubscription,
  createSeedTicket,
  createSeedWalletTx,
  demoUsers,
  markets,
  menuCategories,
  menuItems,
  mergeRules,
  plans,
  promos,
  restaurants,
  vehicles,
  zones,
  IDS,
  VND,
} from './seed';

export interface MockStore {
  users: User[];
  markets: typeof markets;
  zones: typeof zones;
  vehicles: typeof vehicles;
  restaurants: typeof restaurants;
  menuItems: MenuItem[];
  menuCategories: typeof menuCategories;
  rides: Ride[];
  bids: FareBid[];
  orders: FoodOrder[];
  batches: MergedOrderBatch[];
  promos: typeof promos;
  plans: typeof plans;
  subscription: UserSubscription | null;
  gamification: GamificationProfile;
  tickets: SupportTicket[];
  /** Tin nhắn trong chuyến (mock realtime qua polling API). */
  rideMessages: RideChatMessage[];
  walletTx: WalletTransaction[];
  driverOnline: boolean;
  mergeRules: typeof mergeRules;
  /** Last authenticated user id (mock session). */
  currentUserId: string;
  /** Per-driver documents + onboarding (mock). */
  driverDocuments: DriverDocument[];
  driverOnboarding: Record<string, DriverOnboardingStatus>;
}

let store: MockStore | null = null;
let bridgeListening = false;

const BRIDGE_KEY = 'hoatien_mock_rides_v1';

/**
 * Đồng bộ mock rides giữa Rider/Driver trên cùng host (kể cả khác cổng).
 * Cookie localhost không gắn port → hai app Expo Web chia sẻ được trạng thái chuyến.
 */
function canUseDomStorage(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function readBridgeRaw(): string | null {
  if (!canUseDomStorage()) return null;
  try {
    const fromLs = window.localStorage?.getItem(BRIDGE_KEY);
    if (fromLs) return fromLs;
  } catch {
    /* ignore */
  }
  try {
    const match = document.cookie.match(
      new RegExp(`(?:^|; )${BRIDGE_KEY}=([^;]*)`),
    );
    if (match?.[1]) return decodeURIComponent(match[1]);
  } catch {
    /* ignore */
  }
  return null;
}

function writeBridgeRaw(payload: string): void {
  if (!canUseDomStorage()) return;
  try {
    window.localStorage?.setItem(BRIDGE_KEY, payload);
  } catch {
    /* quota */
  }
  try {
    const encoded = encodeURIComponent(payload);
    if (encoded.length < 3500) {
      document.cookie = `${BRIDGE_KEY}=${encoded};path=/;SameSite=Lax;max-age=86400`;
    }
  } catch {
    /* ignore */
  }
}

function mergeRides(local: Ride[], incoming: Ride[]): Ride[] {
  const byId = new Map<string, Ride>();
  for (const r of local) byId.set(r.id, r);
  for (const r of incoming) {
    const prev = byId.get(r.id);
    if (!prev) {
      byId.set(r.id, r);
      continue;
    }
    const prevTs = Date.parse(prev.updatedAt) || 0;
    const nextTs = Date.parse(r.updatedAt) || 0;
    if (nextTs >= prevTs) byId.set(r.id, r);
  }
  return [...byId.values()].sort(
    (a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0),
  );
}

/** Ghi rides mock ra bridge (localStorage + cookie). */
export function persistMockRideBridge(): void {
  if (!store || !canUseDomStorage()) return;
  try {
    const liveStatuses = new Set([
      'searching',
      'bidding',
      'accepted',
      'driver_arrived',
      'in_progress',
      'completed',
      'cancelled',
    ]);
    const payload = store.rides
      .filter((r) => liveStatuses.has(r.status))
      .slice(0, 16);
    writeBridgeRaw(JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

/** Đọc bridge vào store — gọi trước mỗi mock API / poll. */
export function hydrateMockRideBridge(): void {
  if (!store || !canUseDomStorage()) return;
  const raw = readBridgeRaw();
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw) as Ride[];
    if (!Array.isArray(parsed) || parsed.length === 0) return;
    store.rides = mergeRides(store.rides, parsed);
  } catch {
    /* ignore corrupt */
  }
}

function ensureBridgeListener(): void {
  if (bridgeListening || !canUseDomStorage()) return;
  bridgeListening = true;
  window.addEventListener('storage', (event) => {
    if (event.key !== BRIDGE_KEY || !store) return;
    hydrateMockRideBridge();
  });
}

export function getMockStore(): MockStore {
  if (!store) {
    store = {
      users: Object.values(demoUsers),
      markets: [...markets],
      zones: [...zones],
      vehicles: [...vehicles],
      restaurants: [...restaurants],
      menuItems: menuItems.map((m) => ({
        ...m,
        variants: m.variants.map((v) => ({ ...v })),
        addons: m.addons.map((a) => ({ ...a })),
      })),
      menuCategories: [...menuCategories],
      rides: createSeedRides(),
      bids: createSeedBids(),
      orders: createSeedOrders(),
      batches: createSeedBatches(),
      promos: [...promos],
      plans: [...plans],
      subscription: createSeedSubscription(),
      gamification: createSeedGamification(),
      tickets: [createSeedTicket()],
      rideMessages: [],
      walletTx: createSeedWalletTx(),
      driverOnline: false,
      mergeRules: { ...mergeRules },
      currentUserId: IDS.rider,
      driverDocuments: [],
      driverOnboarding: {},
    };
    hydrateMockRideBridge();
    ensureBridgeListener();
  } else {
    hydrateMockRideBridge();
  }
  return store;
}

export function getMockDriverOnboarding(driverId: string): DriverOnboardingStatus {
  const s = getMockStore();
  const existing = s.driverOnboarding[driverId];
  if (existing) return existing;
  const docs = s.driverDocuments.filter((d) => d.driverId === driverId);
  const required = ['license', 'id_card', 'vehicle_registration', 'profile_photo'] as const;
  const have = new Set(docs.map((d) => d.type));
  const documentsComplete = required.every((t) => have.has(t));
  const fallback: DriverOnboardingStatus = {
    verificationStatus: 'unsubmitted',
    documentsComplete,
    vehicleComplete: false,
    documentsSubmittedAt: null,
    vehicleSubmittedAt: null,
    vehicle: null,
    canGoOnline: false,
    onboardingSubmitted: false,
    isOnline: false,
  };
  s.driverOnboarding[driverId] = fallback;
  return fallback;
}

export function setMockDriverOnboarding(
  driverId: string,
  patch: Partial<DriverOnboardingStatus>,
): DriverOnboardingStatus {
  const s = getMockStore();
  const prev = getMockDriverOnboarding(driverId);
  const verificationStatus = patch.verificationStatus ?? prev.verificationStatus;
  const documentsSubmittedAt =
    patch.documentsSubmittedAt !== undefined
      ? patch.documentsSubmittedAt
      : prev.documentsSubmittedAt;
  const vehicleSubmittedAt =
    patch.vehicleSubmittedAt !== undefined
      ? patch.vehicleSubmittedAt
      : prev.vehicleSubmittedAt;
  const next: DriverOnboardingStatus = {
    ...prev,
    ...patch,
    verificationStatus,
    documentsSubmittedAt,
    vehicleSubmittedAt,
    canGoOnline: verificationStatus === 'approved',
    onboardingSubmitted: Boolean(documentsSubmittedAt && vehicleSubmittedAt),
    isOnline:
      patch.isOnline !== undefined
        ? Boolean(patch.isOnline)
        : Boolean(prev.isOnline) && verificationStatus === 'approved',
  };
  s.driverOnboarding[driverId] = next;
  return next;
}

export function resetMockStore(): void {
  store = null;
  if (canUseDomStorage()) {
    try {
      window.localStorage?.removeItem(BRIDGE_KEY);
    } catch {
      /* ignore */
    }
    try {
      document.cookie = `${BRIDGE_KEY}=;path=/;max-age=0`;
    } catch {
      /* ignore */
    }
  }
  getMockStore();
}

export function findUserByRole(role: User['role']): User {
  const s = getMockStore();
  return s.users.find((u) => u.role === role) ?? demoUsers.rider;
}

export function findUserByPhone(phone: string): User | undefined {
  const digits = phone.replace(/\D/g, '');
  const local =
    digits.startsWith('84') && digits.length >= 11
      ? `0${digits.slice(2)}`
      : digits.startsWith('0')
        ? digits.slice(0, 10)
        : digits.length === 9
          ? `0${digits}`
          : digits;
  const tail = local.slice(-9);
  return getMockStore().users.find((u) => {
    const ud = u.phone.replace(/\D/g, '');
    const ul =
      ud.startsWith('84') && ud.length >= 11
        ? `0${ud.slice(2)}`
        : ud.startsWith('0')
          ? ud.slice(0, 10)
          : ud;
    return ul === local || ud.endsWith(tail) || ul.endsWith(tail);
  });
}

export function transitionRideStatus(
  ride: Ride,
  action: 'accept' | 'arrive' | 'start' | 'complete' | 'confirm_cash' | 'cancel',
  otp?: string | null,
  meta?: { reason?: string; cancelledBy?: Ride['cancelledBy'] } | null,
): Ride {
  const ts = new Date().toISOString();

  if (ride.status === 'cancelled' && action !== 'cancel') {
    throw new Error('Chuyến đã bị hủy');
  }
  if (ride.status === 'completed' && action !== 'confirm_cash' && action !== 'complete') {
    throw new Error('Chuyến đã hoàn tất');
  }

  const next: Ride = {
    ...ride,
    paymentStatus: ride.paymentStatus ?? 'unpaid',
    cashConfirmedAt: ride.cashConfirmedAt ?? null,
    updatedAt: ts,
  };

  switch (action) {
    case 'accept': {
      if (ride.status === 'accepted' || ride.status === 'driver_arrived' || ride.status === 'in_progress') {
        if (ride.driverId && ride.driverId === (getMockStore().currentUserId || IDS.driver)) {
          return ride;
        }
        throw new Error('Chuyến đã có tài xế khác nhận');
      }
      if (ride.status !== 'searching' && ride.status !== 'bidding') {
        throw new Error('Không thể nhận chuyến ở trạng thái hiện tại');
      }
      const actorId = getMockStore().currentUserId || IDS.driver;
      next.status = 'accepted';
      next.driverId = actorId;
      next.acceptedAt = ts;
      next.otpRequired = true;
      next.otpCode = String(Math.floor(1000 + Math.random() * 9000));
      break;
    }
    case 'arrive':
      if (ride.status === 'driver_arrived') return ride;
      if (ride.status !== 'accepted') throw new Error('Chỉ báo đã đến khi đang đón khách');
      next.status = 'driver_arrived';
      next.arrivedAt = ts;
      break;
    case 'start': {
      if (ride.status === 'in_progress') return ride;
      if (ride.status !== 'driver_arrived') {
        throw new Error('Chỉ bắt đầu chuyến khi đã đến điểm đón');
      }
      const expected = next.otpCode || '4829';
      if (!otp || otp !== expected) {
        throw new Error('Mã PIN không đúng');
      }
      next.status = 'in_progress';
      next.startedAt = ts;
      break;
    }
    case 'complete':
      if (ride.status === 'completed') return ride;
      if (ride.status !== 'in_progress') throw new Error('Chỉ kết thúc khi đang trong chuyến');
      next.status = 'completed';
      next.completedAt = ts;
      next.finalFareMinor = next.finalFareMinor ?? next.estimatedFareMinor;
      if (next.paymentMethod !== 'cash') {
        next.paymentStatus = 'paid';
        next.cashConfirmedAt = ts;
      }
      break;
    case 'confirm_cash':
      if (ride.status !== 'completed') {
        throw new Error('Chỉ xác nhận tiền mặt sau khi kết thúc chuyến');
      }
      next.paymentStatus = 'paid';
      next.cashConfirmedAt = ts;
      break;
    case 'cancel':
      if (ride.status === 'cancelled') return ride;
      if (ride.status === 'in_progress' || ride.status === 'completed') {
        throw new Error('Không thể hủy chuyến đang chạy hoặc đã hoàn tất');
      }
      next.status = 'cancelled';
      next.cancelledAt = ts;
      next.cancelledBy = meta?.cancelledBy ?? 'rider';
      next.cancelReason = meta?.reason ?? null;
      break;
    default:
      break;
  }
  return next;
}

export function updateOrderStatus(order: FoodOrder, status: FoodOrderStatus): FoodOrder {
  return { ...order, status, updatedAt: new Date().toISOString() };
}

export function appendTicketMessage(
  ticket: SupportTicket,
  message: SupportTicketMessage,
): SupportTicket {
  return {
    ...ticket,
    messages: [...ticket.messages, message],
    updatedAt: new Date().toISOString(),
  };
}

export { IDS, VND, demoUsers };
