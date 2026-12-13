import type {
  FoodOrderStatus,
  PromoAppliesTo,
  PromoCode,
  PromoDiscountType,
  RideStatus,
  User,
  UserRole,
  VehicleType,
} from '@ridefood/types';
import {
  fetchMarketKpis,
  getMockStore,
  getSupabase,
  isSupabaseMockMode,
} from '@ridefood/supabase';

export interface AdminKpis {
  ridesToday: number;
  ordersToday: number;
  revenueMinor: number;
  driversOnline: number;
  restaurantsOpen: number;
  currencyCode: string;
}

export interface AdminActivityRow {
  id: string;
  kind: 'ride' | 'order';
  code: string;
  status: string;
  title: string;
  amountMinor: number;
  createdAt: string;
}

export interface AdminRideRow {
  id: string;
  code: string;
  riderId: string;
  riderName: string;
  driverId: string | null;
  driverName: string | null;
  pickup: string;
  dropoff: string;
  distanceMeters: number | null;
  fareMinor: number;
  paymentMethod: string;
  status: RideStatus;
  createdAt: string;
}

export interface AdminOrderRow {
  id: string;
  code: string;
  riderId: string;
  riderName: string;
  restaurantId: string;
  restaurantName: string;
  driverId: string | null;
  status: FoodOrderStatus;
  itemCount: number;
  itemSummary: string;
  totalMinor: number;
  paymentMethod: string;
  createdAt: string;
}

export interface AdminMerchantRow {
  id: string;
  name: string;
  address: string;
  isOpen: boolean;
  isApproved: boolean;
  ratingAvg: number;
  menuCount: number;
}

export interface AdminUserRow {
  id: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  isActive: boolean;
  completedTrips: number;
  orderCount: number;
  createdAt: string;
}

export interface AdminDriverRow extends AdminUserRow {
  isOnline: boolean;
  vehicleLabel: string;
  ratingAvg: number;
  verificationStatus: 'unsubmitted' | 'pending' | 'approved' | 'rejected';
}

export interface AdminPromoRow {
  id: string;
  code: string;
  discountType: PromoDiscountType;
  discountValue: number;
  appliesTo: PromoAppliesTo;
  usedCount: number;
  maxTotalUses: number | null;
  isActive: boolean;
  startsAt: string;
  expiresAt: string;
}

export interface AdminVehicleFareRow {
  id: string;
  name: string;
  slug: string;
  baseFareMinor: number;
  perKmMinor: number;
  perMinuteMinor: number;
  minFareMinor: number;
  isActive: boolean;
  supportsParcel?: boolean;
}

/** In-memory merchant approval flags for mock mode (domain Restaurant has no isApproved). */
const mockMerchantApproved = new Map<string, boolean>();
const mockUserActive = new Map<string, boolean>();
const mockDriverVerification = new Map<string, AdminDriverRow['verificationStatus']>();

function startOfTodayIso(): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

function displayName(user: Pick<User, 'firstName' | 'lastName'> | undefined): string {
  if (!user) return '—';
  const name = `${user.lastName} ${user.firstName}`.trim();
  return name || '—';
}

function userById(id: string | null | undefined): User | undefined {
  if (!id) return undefined;
  return getMockStore().users.find((u) => u.id === id);
}

export async function loadKpis(): Promise<AdminKpis> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const today = startOfTodayIso();
    const ridesTodayList = store.rides.filter((r) => r.createdAt >= today);
    const ordersTodayList = store.orders.filter((o) => o.createdAt >= today);
    const rideRev = ridesTodayList.reduce(
      (s, r) => s + (r.finalFareMinor ?? r.estimatedFareMinor),
      0,
    );
    const foodRev = ordersTodayList.reduce((s, o) => s + o.totalMinor, 0);
    return {
      ridesToday: ridesTodayList.length || store.rides.length,
      ordersToday: ordersTodayList.length || store.orders.length,
      revenueMinor: rideRev + foodRev || 2_450_000,
      driversOnline: store.users.filter((u) => u.role === 'driver').length,
      restaurantsOpen: store.restaurants.filter((r) => r.isOpen).length,
      currencyCode: 'VND',
    };
  }

  const supabase = getSupabase();
  const { data: first } = await supabase.from('v_market_kpis').select('*').limit(1).maybeSingle();
  if (first) {
    const row = await fetchMarketKpis(first.market_id);
    const kpi = row ?? first;
    return {
      ridesToday: kpi.rides_completed_today ?? 0,
      ordersToday: kpi.orders_delivered_today ?? 0,
      revenueMinor:
        (kpi.ride_revenue_minor_today ?? 0) + (kpi.food_revenue_minor_today ?? 0),
      driversOnline: kpi.drivers_online ?? 0,
      restaurantsOpen: kpi.restaurants_open ?? 0,
      currencyCode: kpi.currency_code ?? 'VND',
    };
  }
  return {
    ridesToday: 0,
    ordersToday: 0,
    revenueMinor: 0,
    driversOnline: 0,
    restaurantsOpen: 0,
    currencyCode: 'VND',
  };
}

export async function loadRecentActivity(): Promise<AdminActivityRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const rides: AdminActivityRow[] = store.rides.map((r) => ({
      id: r.id,
      kind: 'ride',
      code: r.code,
      status: r.status,
      title: `Chuyến ${r.code}`,
      amountMinor: r.finalFareMinor ?? r.estimatedFareMinor,
      createdAt: r.createdAt,
    }));
    const orders: AdminActivityRow[] = store.orders.map((o) => ({
      id: o.id,
      kind: 'order',
      code: o.code,
      status: o.status,
      title: `Đơn ${o.code}`,
      amountMinor: o.totalMinor,
      createdAt: o.createdAt,
    }));
    return [...rides, ...orders]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 12);
  }

  const supabase = getSupabase();
  const [{ data: rides }, { data: orders }] = await Promise.all([
    supabase
      .from('rides')
      .select('id, code, status, estimated_fare_minor, final_fare_minor, created_at')
      .order('created_at', { ascending: false })
      .limit(8),
    supabase
      .from('food_orders')
      .select('id, code, status, total_minor, created_at')
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const rows: AdminActivityRow[] = [
    ...(rides ?? []).map((r) => ({
      id: r.id as string,
      kind: 'ride' as const,
      code: String(r.code),
      status: String(r.status),
      title: `Chuyến ${String(r.code)}`,
      amountMinor: Number(r.final_fare_minor ?? r.estimated_fare_minor ?? 0),
      createdAt: String(r.created_at),
    })),
    ...(orders ?? []).map((o) => ({
      id: o.id as string,
      kind: 'order' as const,
      code: String(o.code),
      status: String(o.status),
      title: `Đơn ${String(o.code)}`,
      amountMinor: Number(o.total_minor ?? 0),
      createdAt: String(o.created_at),
    })),
  ];
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 12);
}

export async function loadRides(): Promise<AdminRideRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    return store.rides.map((r) => {
      const pickup = r.stops.find((s) => s.type === 'pickup')?.address ?? '—';
      const dropoff = r.stops.find((s) => s.type === 'dropoff')?.address ?? '—';
      return {
        id: r.id,
        code: r.code,
        riderId: r.riderId,
        riderName: displayName(userById(r.riderId)),
        driverId: r.driverId,
        driverName: displayName(userById(r.driverId)),
        pickup,
        dropoff,
        distanceMeters: r.distanceMeters,
        fareMinor: r.finalFareMinor ?? r.estimatedFareMinor,
        paymentMethod: r.paymentMethod,
        status: r.status,
        createdAt: r.createdAt,
      };
    });
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('rides')
    .select(
      'id, code, rider_id, driver_id, status, distance_meters, estimated_fare_minor, final_fare_minor, payment_method, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;

  const profiles = await loadProfileNameMap(
    (data ?? []).flatMap((r) => [r.rider_id, r.driver_id]),
  );
  return (data ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    riderId: r.rider_id,
    riderName: profiles.get(r.rider_id) ?? '—',
    driverId: r.driver_id,
    driverName: r.driver_id ? profiles.get(r.driver_id) ?? '—' : null,
    pickup: '—',
    dropoff: '—',
    distanceMeters: r.distance_meters,
    fareMinor: r.final_fare_minor ?? r.estimated_fare_minor,
    paymentMethod: r.payment_method,
    status: r.status as RideStatus,
    createdAt: r.created_at,
  }));
}

async function loadProfileNameMap(ids: Array<string | null>): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  const map = new Map<string, string>();
  if (!unique.length) return map;
  const { data } = await getSupabase()
    .from('profiles')
    .select('id, first_name, last_name')
    .in('id', unique);
  for (const row of data ?? []) {
    map.set(row.id, `${row.last_name} ${row.first_name}`.trim() || '—');
  }
  return map;
}

export async function updateRideStatus(rideId: string, status: RideStatus): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const idx = store.rides.findIndex((r) => r.id === rideId);
    if (idx < 0) throw new Error('Không tìm thấy chuyến');
    const ride = store.rides[idx]!;
    store.rides[idx] = {
      ...ride,
      status,
      cancelledAt: status === 'cancelled' ? new Date().toISOString() : ride.cancelledAt,
      completedAt: status === 'completed' ? new Date().toISOString() : ride.completedAt,
      updatedAt: new Date().toISOString(),
    };
    return;
  }
  const { error } = await getSupabase()
    .from('rides')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', rideId);
  if (error) throw error;
}

export async function loadOrders(): Promise<AdminOrderRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    return store.orders.map((o) => {
      const restaurant = store.restaurants.find((r) => r.id === o.restaurantId);
      return {
        id: o.id,
        code: o.code,
        riderId: o.riderId,
        riderName: displayName(userById(o.riderId)),
        restaurantId: o.restaurantId,
        restaurantName: restaurant?.name ?? '—',
        driverId: o.driverId,
        status: o.status,
        itemCount: o.items.reduce((n, i) => n + i.quantity, 0),
        itemSummary: o.items.map((i) => `${i.quantity}× ${i.name}`).join(', '),
        totalMinor: o.totalMinor,
        paymentMethod: o.paymentMethod,
        createdAt: o.createdAt,
      };
    });
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('food_orders')
    .select(
      'id, code, rider_id, restaurant_id, driver_id, status, total_minor, payment_method, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;

  const restaurantIds = [...new Set((data ?? []).map((o) => o.restaurant_id as string))];
  const { data: restaurants } = await supabase
    .from('restaurants')
    .select('id, name')
    .in('id', restaurantIds.length ? restaurantIds : ['00000000-0000-0000-0000-000000000000']);
  const restaurantNames = new Map(
    (restaurants ?? []).map((r) => [r.id as string, String(r.name)]),
  );
  const profiles = await loadProfileNameMap((data ?? []).map((o) => o.rider_id as string));

  return (data ?? []).map((o) => ({
    id: o.id as string,
    code: String(o.code),
    riderId: o.rider_id as string,
    riderName: profiles.get(o.rider_id as string) ?? '—',
    restaurantId: o.restaurant_id as string,
    restaurantName: restaurantNames.get(o.restaurant_id as string) ?? '—',
    driverId: (o.driver_id as string | null) ?? null,
    status: o.status as FoodOrderStatus,
    itemCount: 0,
    itemSummary: '—',
    totalMinor: Number(o.total_minor ?? 0),
    paymentMethod: String(o.payment_method ?? 'cash'),
    createdAt: String(o.created_at),
  }));
}

export async function loadMerchants(): Promise<AdminMerchantRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    return store.restaurants.map((r) => ({
      id: r.id,
      name: r.name,
      address: r.address,
      isOpen: r.isOpen,
      isApproved: mockMerchantApproved.get(r.id) ?? true,
      ratingAvg: r.ratingAvg,
      menuCount: store.menuItems.filter((m) => m.restaurantId === r.id).length,
    }));
  }

  const supabase = getSupabase();
  const { data, error } = await supabase
    .from('restaurants')
    .select('id, owner_id, name, address, is_open, is_approved, rating_avg')
    .order('name', { ascending: true })
    .limit(200);
  if (error) throw error;

  // Lọc bỏ các quán thuộc tài khoản đối tác đã xóa / vô hiệu hóa (profiles.is_active = false)
  const rawRows = (data ?? []) as Array<{
    id: string;
    owner_id: string | null;
    name: string;
    address: string | null;
    is_open: boolean | null;
    is_approved: boolean | null;
    rating_avg: number | null;
  }>;
  const ownerIds = Array.from(
    new Set(rawRows.map((r) => r.owner_id).filter((v): v is string => Boolean(v))),
  );
  const inactiveOwners = new Set<string>();
  if (ownerIds.length > 0) {
    const { data: profs } = await (supabase as any)
      .from('profiles')
      .select('id, is_active')
      .in('id', ownerIds);
    for (const p of (profs ?? []) as Array<{ id: string; is_active: boolean | null }>) {
      if (p.is_active === false) inactiveOwners.add(p.id);
    }
  }
  const activeRows = rawRows.filter(
    (r) => !r.owner_id || !inactiveOwners.has(r.owner_id),
  );

  const ids = activeRows.map((r) => r.id);
  const { data: items } = await supabase
    .from('menu_items')
    .select('id, restaurant_id')
    .in('restaurant_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const counts = new Map<string, number>();
  for (const item of items ?? []) {
    const rid = item.restaurant_id as string;
    counts.set(rid, (counts.get(rid) ?? 0) + 1);
  }

  return activeRows.map((r) => ({
    id: r.id,
    name: String(r.name),
    address: String(r.address ?? ''),
    isOpen: Boolean(r.is_open),
    isApproved: Boolean(r.is_approved),
    ratingAvg: Number(r.rating_avg ?? 0),
    menuCount: counts.get(r.id) ?? 0,
  }));
}

export async function setMerchantFlags(
  restaurantId: string,
  patch: { isOpen?: boolean; isApproved?: boolean },
): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const idx = store.restaurants.findIndex((r) => r.id === restaurantId);
    if (idx < 0) throw new Error('Không tìm thấy quán');
    const current = store.restaurants[idx]!;
    if (patch.isOpen != null) {
      store.restaurants[idx] = { ...current, isOpen: patch.isOpen };
    }
    if (patch.isApproved != null) {
      mockMerchantApproved.set(restaurantId, patch.isApproved);
    }
    return;
  }
  const { error } = await getSupabase()
    .from('restaurants')
    .update({
      ...(patch.isOpen != null ? { is_open: patch.isOpen } : {}),
      ...(patch.isApproved != null ? { is_approved: patch.isApproved } : {}),
    })
    .eq('id', restaurantId);
  if (error) throw error;
}

export async function loadDrivers(): Promise<AdminDriverRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    return store.users
      .filter((u) => u.role === 'driver')
      .map((u) => ({
        id: u.id,
        role: u.role,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        email: u.email,
        isActive: mockUserActive.get(u.id) ?? true,
        completedTrips: store.rides.filter(
          (r) => r.driverId === u.id && r.status === 'completed',
        ).length,
        orderCount: store.orders.filter((o) => o.driverId === u.id).length,
        createdAt: u.createdAt,
        isOnline: store.driverOnline,
        vehicleLabel: 'Xe máy · 59A1-234.56',
        ratingAvg: 4.9,
        verificationStatus: mockDriverVerification.get(u.id) ?? 'approved',
      }));
  }

  const supabase = getSupabase();
  const { data: drivers, error } = await supabase
    .from('drivers')
    .select('id, is_online, vehicle_label, rating_avg, verification_status')
    .limit(200);
  if (error) throw error;

  const ids = (drivers ?? []).map((d) => d.id as string);
  const { data: profiles } = await supabase
    .from('profiles')
    .select('id, role, first_name, last_name, phone, email, is_active, created_at')
    .in('id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);

  const profileMap = new Map((profiles ?? []).map((p) => [p.id as string, p]));
  const { data: rides } = await supabase
    .from('rides')
    .select('driver_id, status')
    .eq('status', 'completed')
    .in('driver_id', ids.length ? ids : ['00000000-0000-0000-0000-000000000000']);
  const tripCounts = new Map<string, number>();
  for (const r of rides ?? []) {
    const did = r.driver_id as string;
    tripCounts.set(did, (tripCounts.get(did) ?? 0) + 1);
  }

  return (drivers ?? []).map((d) => {
    const p = profileMap.get(d.id as string);
    return {
      id: d.id as string,
      role: (p?.role as UserRole) ?? 'driver',
      firstName: String(p?.first_name ?? ''),
      lastName: String(p?.last_name ?? ''),
      phone: String(p?.phone ?? ''),
      email: (p?.email as string | null) ?? null,
      isActive: p?.is_active !== false,
      completedTrips: tripCounts.get(d.id as string) ?? 0,
      orderCount: 0,
      createdAt: String(p?.created_at ?? ''),
      isOnline: Boolean(d.is_online),
      vehicleLabel: String(d.vehicle_label ?? '—'),
      ratingAvg: Number(d.rating_avg ?? 0),
      verificationStatus: (() => {
        const raw = String(
          (d as { verification_status?: string }).verification_status ?? 'unsubmitted',
        );
        if (raw === 'approved') return 'approved' as const;
        if (raw === 'rejected') return 'rejected' as const;
        if (raw === 'pending') return 'pending' as const;
        return 'unsubmitted' as const;
      })(),
    };
  });
}

export async function loadRiders(): Promise<AdminUserRow[]> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    return store.users
      .filter((u) => u.role === 'rider')
      .map((u) => ({
        id: u.id,
        role: u.role,
        firstName: u.firstName,
        lastName: u.lastName,
        phone: u.phone,
        email: u.email,
        isActive: mockUserActive.get(u.id) ?? true,
        completedTrips: store.rides.filter(
          (r) => r.riderId === u.id && r.status === 'completed',
        ).length,
        orderCount: store.orders.filter((o) => o.riderId === u.id).length,
        createdAt: u.createdAt,
      }));
  }

  const { data, error } = await getSupabase()
    .from('profiles')
    .select('id, role, first_name, last_name, phone, email, is_active, created_at')
    .eq('role', 'rider')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id as string,
    role: p.role as UserRole,
    firstName: String(p.first_name ?? ''),
    lastName: String(p.last_name ?? ''),
    phone: String(p.phone ?? ''),
    email: (p.email as string | null) ?? null,
    isActive: p.is_active !== false,
    completedTrips: 0,
    orderCount: 0,
    createdAt: String(p.created_at),
  }));
}

export async function setUserActive(userId: string, isActive: boolean): Promise<void> {
  if (isSupabaseMockMode()) {
    mockUserActive.set(userId, isActive);
    return;
  }
  const { error } = await getSupabase()
    .from('profiles')
    .update({ is_active: isActive })
    .eq('id', userId);
  if (error) throw error;
}

export async function setDriverVerification(
  driverId: string,
  status: AdminDriverRow['verificationStatus'],
): Promise<void> {
  if (isSupabaseMockMode()) {
    mockDriverVerification.set(driverId, status);
    if (status === 'rejected') mockUserActive.set(driverId, false);
    if (status === 'approved') mockUserActive.set(driverId, true);
    try {
      const { setMockDriverOnboarding } = await import('@ridefood/supabase');
      setMockDriverOnboarding(driverId, {
        verificationStatus: status,
        canGoOnline: status === 'approved',
      });
    } catch {
      // ignore — mock helper may be unavailable in some bundles
    }
    return;
  }
  // Live: persist verification_status so Driver app realtime unlocks Online
  try {
    const now = new Date().toISOString();
    const driverPatch: Record<string, unknown> = {
      verification_status: status,
      updated_at: now,
    };
    if (status !== 'approved') driverPatch.is_online = false;
    const { error: drvErr } = await getSupabase()
      .from('drivers')
      .update(driverPatch)
      .eq('id', driverId);
    if (drvErr) {
      console.warn('[setDriverVerification] drivers', drvErr.message);
    }
    // Also mark all pending documents approved/rejected for Admin documents views
    const docStatus = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'pending';
    const { error: docsErr } = await getSupabase()
      .from('driver_documents')
      .update({
        status: docStatus,
        reviewed_at: now,
        updated_at: now,
      })
      .eq('driver_id', driverId);
    if (docsErr) {
      console.warn('[setDriverVerification] documents', docsErr.message);
    }
  } catch (e) {
    console.warn('[setDriverVerification]', e);
  }
  try {
    const { error } = await getSupabase()
      .from('profiles')
      .update({ is_active: status !== 'rejected' })
      .eq('id', driverId);
    if (error) {
      console.warn('[setDriverVerification] profiles', error.message);
    }
  } catch (e) {
    console.warn('[setDriverVerification] profiles', e);
  }
}

export async function loadPromos(): Promise<AdminPromoRow[]> {
  if (isSupabaseMockMode()) {
    return getMockStore().promos.map(promoToRow);
  }
  const { data, error } = await getSupabase()
    .from('promo_codes')
    .select(
      'id, code, discount_type, discount_value, applies_to, used_count, max_total_uses, is_active, starts_at, expires_at',
    )
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id as string,
    code: String(p.code),
    discountType: p.discount_type as PromoDiscountType,
    discountValue: Number(p.discount_value),
    appliesTo: p.applies_to as PromoAppliesTo,
    usedCount: Number(p.used_count ?? 0),
    maxTotalUses: (p.max_total_uses as number | null) ?? null,
    isActive: Boolean(p.is_active),
    startsAt: String(p.starts_at),
    expiresAt: String(p.expires_at),
  }));
}

function promoToRow(p: PromoCode): AdminPromoRow {
  return {
    id: p.id,
    code: p.code,
    discountType: p.discountType,
    discountValue: p.discountValue,
    appliesTo: p.appliesTo,
    usedCount: p.usedCount,
    maxTotalUses: p.maxTotalUses,
    isActive: p.isActive,
    startsAt: p.startsAt,
    expiresAt: p.expiresAt,
  };
}

export async function setPromoActive(promoId: string, isActive: boolean): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const idx = store.promos.findIndex((p) => p.id === promoId);
    if (idx < 0) throw new Error('Không tìm thấy mã');
    store.promos[idx] = { ...store.promos[idx]!, isActive };
    return;
  }
  const { error } = await getSupabase()
    .from('promo_codes')
    .update({ is_active: isActive })
    .eq('id', promoId);
  if (error) throw error;
}

export async function loadVehicleFares(): Promise<AdminVehicleFareRow[]> {
  if (isSupabaseMockMode()) {
    return getMockStore().vehicles.map(vehicleToRow);
  }
  const { data, error } = await getSupabase()
    .from('vehicle_types')
    .select(
      'id, name, slug, base_fare_minor, per_km_minor, per_minute_minor, min_fare_minor, is_active, sort_order',
    )
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return (data ?? []).map((v) => ({
    id: v.id as string,
    name: String(v.name),
    slug: String(v.slug),
    baseFareMinor: Number(v.base_fare_minor ?? 0),
    perKmMinor: Number(v.per_km_minor ?? 0),
    perMinuteMinor: Number(v.per_minute_minor ?? 0),
    minFareMinor: Number(v.min_fare_minor ?? 0),
    isActive: Boolean(v.is_active),
    supportsParcel: /parcel|giao|hàng/i.test(String(v.slug ?? v.name)),
  }));
}

function vehicleToRow(v: VehicleType): AdminVehicleFareRow {
  return {
    id: v.id,
    name: v.name,
    slug: v.slug,
    baseFareMinor: v.baseFareMinor,
    perKmMinor: v.perKmMinor,
    perMinuteMinor: v.perMinuteMinor,
    minFareMinor: v.minFareMinor,
    isActive: v.isActive,
    supportsParcel: Boolean(v.supportsParcel),
  };
}

export async function updateVehicleFares(
  vehicleId: string,
  patch: Partial<
    Pick<
      AdminVehicleFareRow,
      'baseFareMinor' | 'perKmMinor' | 'perMinuteMinor' | 'minFareMinor'
    >
  >,
): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const idx = store.vehicles.findIndex((v) => v.id === vehicleId);
    if (idx < 0) throw new Error('Không tìm thấy loại xe');
    store.vehicles[idx] = { ...store.vehicles[idx]!, ...patch };
    return;
  }
  const { error } = await getSupabase()
    .from('vehicle_types')
    .update({
      ...(patch.baseFareMinor != null ? { base_fare_minor: patch.baseFareMinor } : {}),
      ...(patch.perKmMinor != null ? { per_km_minor: patch.perKmMinor } : {}),
      ...(patch.perMinuteMinor != null ? { per_minute_minor: patch.perMinuteMinor } : {}),
      ...(patch.minFareMinor != null ? { min_fare_minor: patch.minFareMinor } : {}),
    })
    .eq('id', vehicleId);
  if (error) throw error;
}
