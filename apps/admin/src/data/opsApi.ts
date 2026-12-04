import type { PaymentMethod, Ride, RideStatus } from '@ridefood/types';
import { calculateFixedFare } from '@ridefood/utils';
import { getMockStore, getSupabase, isSupabaseMockMode, type Json } from '@ridefood/supabase';
import { loadRides, loadVehicleFares, type AdminRideRow, type AdminVehicleFareRow } from './adminApi';
import { loadMarketOptions } from './marketsRepo';
import { distanceMeters, type LatLng } from '../lib/geo';

export type DispatchServiceKind = 'ride' | 'parcel' | 'ride_and_parcel';

export const DISPATCH_SERVICE_KINDS: Array<{ id: DispatchServiceKind; label: string }> = [
  { id: 'ride', label: 'Đặt xe' },
  { id: 'parcel', label: 'Giao hàng' },
  { id: 'ride_and_parcel', label: 'Đặt xe & Giao hàng' },
];

export function serviceKindIsParcel(kind: DispatchServiceKind): boolean {
  return kind === 'parcel' || kind === 'ride_and_parcel';
}

export interface DispatchVehicleOption {
  id: string;
  name: string;
  supportsParcel: boolean;
  marketId?: string;
}

export type LiveDriverStatus = 'free' | 'busy' | 'offline';

export interface LiveDriver {
  id: string;
  name: string;
  phone: string;
  vehicleLabel: string;
  status: LiveDriverStatus;
  lastSeenAt: string;
  point: LatLng;
  /** True when point comes from driver GPS / RPC — not a fabricated offset. */
  hasGps?: boolean;
}

/** Vietnam geographic midpoint — last resort when no market center exists. */
const VN_FALLBACK_CENTER: LatLng = { lat: 16.0471, lng: 108.2068 };

/** Active market center from Supabase (admin_ops_map_center), else VN midpoint. */
export async function resolveOpsMapCenter(): Promise<LatLng> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const m = store.markets[0];
    if (m?.center) return { lat: m.center.lat, lng: m.center.lng };
    return { ...VN_FALLBACK_CENTER };
  }
  try {
    const { data, error } = await getSupabase().rpc('admin_ops_map_center');
    if (!error && Array.isArray(data) && data[0]) {
      const row = data[0] as { lat?: number; lng?: number };
      if (typeof row.lat === 'number' && typeof row.lng === 'number') {
        return { lat: row.lat, lng: row.lng };
      }
    }
  } catch {
    // fall through
  }
  return { ...VN_FALLBACK_CENTER };
}

export interface PlaceSuggestion {
  id: string;
  title: string;
  address: string;
  point: LatLng;
  /** Google Places place_id when searching via Google. */
  placeId?: string;
}

export interface FareQuote {
  distanceMeters: number;
  durationMinutes: number;
  fareMinor: number;
  vehicleName: string;
}

export interface DispatchInput {
  bookerName: string;
  bookerPhone: string;
  pickupAddress: string;
  pickupDetail?: string;
  pickupPoint: LatLng;
  dropoffAddress: string;
  dropoffDetail?: string;
  dropoffPoint: LatLng;
  /** Optional — defaults to Đặt xe when omitted from UI. */
  serviceKind?: DispatchServiceKind;
  /** Optional — first active vehicle is used when omitted. */
  vehicleTypeId?: string;
  paymentMethod: PaymentMethod;
  when: 'now' | 'schedule';
  scheduledAt?: string | null;
  mode: 'broadcast' | 'assign';
  assignedDriverId?: string | null;
}

export interface DispatchResult {
  rideId: string;
  code: string;
}

export type RideFilterKey =
  | 'all'
  | 'scheduled'
  | 'searching'
  | 'in_progress'
  | 'completed'
  | 'cancelled'
  | 'sos';

export interface OpsRideRow extends AdminRideRow {
  riderPhone: string;
  vehicleLabel: string;
  isSos: boolean;
  scheduledAt: string | null;
  pickupPoint: LatLng | null;
  dropoffPoint: LatLng | null;
}

const MOCK_PLACES: PlaceSuggestion[] = [
  {
    id: 'p1',
    title: 'Bitexco Financial Tower',
    address: 'Bitexco Financial Tower, Quận 1, TP.HCM',
    point: { lat: 10.7719, lng: 106.7042 },
  },
  {
    id: 'p2',
    title: 'Chợ Bến Thành',
    address: 'Chợ Bến Thành, Quận 1, TP.HCM',
    point: { lat: 10.772, lng: 106.698 },
  },
  {
    id: 'p3',
    title: 'Landmark 81',
    address: 'Landmark 81, Bình Thạnh, TP.HCM',
    point: { lat: 10.795, lng: 106.7218 },
  },
  {
    id: 'p4',
    title: 'Sân bay Tân Sơn Nhất',
    address: 'Sân bay Tân Sơn Nhất, Tân Bình, TP.HCM',
    point: { lat: 10.8188, lng: 106.6519 },
  },
  {
    id: 'p5',
    title: 'Nhà thờ Đức Bà',
    address: 'Nhà thờ Đức Bà, Quận 1, TP.HCM',
    point: { lat: 10.7798, lng: 106.699 },
  },
];

function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600_000).toISOString();
}

function mapNominatimRows(
  data: Array<{
    place_id: number;
    display_name: string;
    lat: string;
    lon: string;
    name?: string;
  }>,
): PlaceSuggestion[] {
  return data.map((item) => ({
    id: `osm-${item.place_id}`,
    title: item.name || item.display_name.split(',')[0]?.trim() || 'Địa điểm',
    address: item.display_name,
    point: { lat: Number(item.lat), lng: Number(item.lon) },
  }));
}

/** Photon (OSM) — browser CORS friendly fallback. */
async function searchPlacesPhoton(q: string): Promise<PlaceSuggestion[]> {
  const url = new URL('https://photon.komoot.io/api/');
  url.searchParams.set('q', q);
  url.searchParams.set('lang', 'en');
  url.searchParams.set('limit', '8');
  // Bias to Vietnam bbox (nationwide — not a single city mock)
  url.searchParams.set('bbox', '102.1,8.3,109.5,23.4');
  const res = await fetch(url.toString(), {
    headers: { Accept: 'application/json', 'Accept-Language': 'vi,en' },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as {
    features?: Array<{
      geometry?: { coordinates?: [number, number] };
      properties?: {
        osm_id?: number;
        name?: string;
        street?: string;
        housenumber?: string;
        locality?: string;
        district?: string;
        city?: string;
        state?: string;
        country?: string;
        countrycode?: string;
      };
    }>;
  };
  return (data.features ?? [])
    .filter((f) => {
      const cc = (f.properties?.countrycode ?? '').toLowerCase();
      return !cc || cc === 'vn';
    })
    .map((f, i) => {
      const p = f.properties ?? {};
      const [lng, lat] = f.geometry?.coordinates ?? [0, 0];
      const parts = [
        p.housenumber,
        p.street,
        p.name,
        p.locality,
        p.district,
        p.city,
        p.state,
        'Việt Nam',
      ]
        .filter(Boolean)
        .filter((x, idx, arr) => arr.indexOf(x) === idx);
      const address = parts.join(', ');
      return {
        id: `photon-${p.osm_id ?? i}`,
        title: p.name || p.street || parts[0] || 'Địa điểm',
        address: address || 'Việt Nam',
        point: { lat: Number(lat), lng: Number(lng) },
      } satisfies PlaceSuggestion;
    })
    .filter((p) => Number.isFinite(p.point.lat) && Number.isFinite(p.point.lng));
}

/**
 * Real place autocomplete from OpenStreetMap (Vietnam).
 * Never returns HCM sample places — type at least 2 characters.
 */
export async function searchPlaces(query: string): Promise<PlaceSuggestion[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  // Prefer local Nominatim proxy (dev + Vercel rewrite) to avoid CORS
  try {
    const url = new URL('/api/nominatim/search', window.location.origin);
    url.searchParams.set('q', q);
    url.searchParams.set('format', 'json');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('limit', '8');
    url.searchParams.set('countrycodes', 'vn');
    const res = await fetch(url.toString(), {
      headers: { Accept: 'application/json', 'Accept-Language': 'vi' },
    });
    if (res.ok) {
      const data = (await res.json()) as Array<{
        place_id: number;
        display_name: string;
        lat: string;
        lon: string;
        name?: string;
      }>;
      if (data.length) return mapNominatimRows(data);
    }
  } catch {
    // fall through
  }

  try {
    return await searchPlacesPhoton(q);
  } catch {
    return [];
  }
}

export async function quoteFare(
  pickup: LatLng,
  dropoff: LatLng,
  vehicleTypeId?: string,
): Promise<FareQuote> {
  const vehicles = await loadVehicleFares();
  const vehicle =
    (vehicleTypeId ? vehicles.find((v) => v.id === vehicleTypeId) : undefined) ??
    vehicles[0] ??
    fallbackVehicle();
  const meters = Math.max(800, Math.round(distanceMeters(pickup, dropoff)));
  const km = meters / 1000;
  const durationMinutes = Math.max(5, Math.round((km / 22) * 60));
  const fareMinor = calculateFixedFare({
    baseFareMinor: vehicle.baseFareMinor,
    perKmMinor: vehicle.perKmMinor,
    perMinuteMinor: vehicle.perMinuteMinor,
    minFareMinor: vehicle.minFareMinor,
    distanceKm: km,
    durationMinutes,
  });
  return {
    distanceMeters: meters,
    durationMinutes,
    fareMinor,
    vehicleName: vehicle.name,
  };
}

function fallbackVehicle(): AdminVehicleFareRow {
  return {
    id: 'veh-bike',
    name: 'Xe máy',
    slug: 'bike',
    baseFareMinor: 12_000,
    perKmMinor: 5_000,
    perMinuteMinor: 500,
    minFareMinor: 20_000,
    isActive: true,
  };
}

/** Online / eligible drivers; when `near` is set, keep those within radius (default 8 km). */
export async function loadLiveDrivers(opts?: {
  near?: LatLng | null;
  radiusMeters?: number;
}): Promise<LiveDriver[]> {
  const near = opts?.near ?? null;
  const radius = opts?.radiusMeters ?? 8_000;
  const center = near ?? (await resolveOpsMapCenter());

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const drivers = store.users.filter((u) => u.role === 'driver');
    // Chỉ dùng tài xế trong store — không pad drv-mock-* giả
    const fromStore: LiveDriver[] = drivers.map((d, i) => ({
      id: d.id,
      name: `${d.lastName} ${d.firstName}`.trim(),
      phone: d.phone,
      vehicleLabel: 'Hỏa Tiễn Bike',
      status: (store.driverOnline ? 'busy' : 'free') as LiveDriverStatus,
      lastSeenAt: hoursAgo(i === 0 ? 0.08 : 2 + i),
      hasGps: true,
      point: {
        lat: center.lat + (i % 2 === 0 ? 0.006 : -0.007),
        lng: center.lng + (i % 2 === 0 ? -0.005 : 0.006),
      },
    }));
    return fromStore.filter((d) => {
      if (d.status === 'offline') return false;
      if (!near) return true;
      return distanceMeters(near, d.point) <= radius;
    });
  }

  const byId = new Map<string, LiveDriver>();

  const upsert = (next: LiveDriver) => {
    const prev = byId.get(next.id);
    if (!prev) {
      byId.set(next.id, next);
      return;
    }
    const preferNextOnline = next.status === 'free' && prev.status !== 'free';
    const preferNextName =
      next.name !== 'Tài xế' && (prev.name === 'Tài xế' || prev.name.length < next.name.length);
    const keepGps = Boolean(prev.hasGps) && !next.hasGps;
    byId.set(next.id, {
      ...prev,
      ...next,
      name: preferNextName ? next.name : prev.name || next.name,
      phone: next.phone || prev.phone,
      vehicleLabel:
        next.vehicleLabel && next.vehicleLabel !== 'Xe' ? next.vehicleLabel : prev.vehicleLabel,
      status: preferNextOnline ? next.status : prev.status === 'free' ? prev.status : next.status,
      lastSeenAt: next.lastSeenAt || prev.lastSeenAt,
      hasGps: Boolean(prev.hasGps || next.hasGps),
      point: keepGps ? prev.point : next.point,
    });
  };

  try {
    const sb = getSupabase() as any;

    // 1) Prefer RPC — real lat/lng from PostGIS (no fabricated HCMC offsets)
    const rpc = await sb.rpc('admin_list_live_drivers');
    if (!rpc.error && Array.isArray(rpc.data)) {
      for (const row of rpc.data as Record<string, unknown>[]) {
        const lat = typeof row.lat === 'number' ? row.lat : null;
        const lng = typeof row.lng === 'number' ? row.lng : null;
        const online = Boolean(row.is_online);
        const first = String(row.first_name ?? '');
        const last = String(row.last_name ?? '');
        const hasGps = lat != null && lng != null;
        upsert({
          id: String(row.id),
          name: `${last} ${first}`.trim() || 'Tài xế',
          phone: String(row.phone ?? ''),
          vehicleLabel: String(row.vehicle_label ?? 'Xe'),
          status: (online ? 'free' : 'offline') as LiveDriverStatus,
          lastSeenAt: String(row.last_location_at ?? new Date().toISOString()),
          hasGps,
          // Without GPS sit on market center (not HCMC) — map layer can hide these
          point: hasGps ? { lat: lat!, lng: lng! } : { ...center },
        });
      }
    }

    // 2) Fill gaps from drivers + profiles (still no fake HCMC scatter)
    const driversRes = await sb
      .from('drivers')
      .select('id, is_online, last_location_at, vehicle_label')
      .order('is_online', { ascending: false })
      .limit(200);
    if (!driversRes.error) {
      const driverRows = (driversRes.data ?? []) as Record<string, unknown>[];
      const ids = driverRows.map((d) => String(d.id));
      const profilesRes = ids.length
        ? await sb.from('profiles').select('id, first_name, last_name, phone').in('id', ids)
        : { data: [], error: null };
      if (!profilesRes.error) {
        const profileMap = new Map(
          ((profilesRes.data ?? []) as Record<string, unknown>[]).map((p) => [String(p.id), p]),
        );
        for (const row of driverRows) {
          if (byId.has(String(row.id))) continue;
          const profile = profileMap.get(String(row.id)) ?? {};
          const online = Boolean(row.is_online);
          const first = String(profile.first_name ?? '');
          const last = String(profile.last_name ?? '');
          upsert({
            id: String(row.id),
            name: `${last} ${first}`.trim() || 'Tài xế',
            phone: String(profile.phone ?? ''),
            vehicleLabel: String(row.vehicle_label ?? 'Xe'),
            status: (online ? 'free' : 'offline') as LiveDriverStatus,
            lastSeenAt: String(row.last_location_at ?? new Date().toISOString()),
            hasGps: false,
            point: { ...center },
          });
        }
      }
    }
  } catch {
    // continue to admin-list merge
  }

  // 3) Merge Drivers admin list for names / KV rows (no fabricated city offsets)
  try {
    const { loadAdminDrivers, fullNameOf } = await import('./driversApi');
    const admins = await loadAdminDrivers();
    for (const d of admins.filter((x) => x.isActive).slice(0, 80)) {
      const online = Boolean(d.isOnline);
      upsert({
        id: d.id,
        name: fullNameOf(d) || 'Tài xế',
        phone: d.phone,
        vehicleLabel: d.vehicleLabel || 'Xe',
        status: (online
          ? 'free'
          : byId.has(d.id)
            ? byId.get(d.id)!.status
            : 'offline') as LiveDriverStatus,
        lastSeenAt: d.createdAt,
        hasGps: byId.get(d.id)?.hasGps ?? false,
        point: byId.get(d.id)?.point ?? { ...center },
      });
    }
  } catch {
    // ignore
  }

  const rows = [...byId.values()].sort((a, b) => {
    const rank = (s: LiveDriverStatus) => (s === 'free' ? 0 : s === 'busy' ? 1 : 2);
    const gpsRank = (d: LiveDriver) => (d.hasGps ? 0 : 1);
    return (
      gpsRank(a) - gpsRank(b) ||
      rank(a.status) - rank(b.status) ||
      a.name.localeCompare(b.name, 'vi')
    );
  });

  if (!near) return rows;
  const nearby = rows.filter(
    (d) => d.hasGps && distanceMeters(near, d.point) <= radius,
  );
  if (nearby.length) return nearby;
  const withGps = rows.filter((d) => d.hasGps);
  return withGps.length ? withGps : rows;
}

export async function createDispatchRide(input: DispatchInput): Promise<DispatchResult> {
  const vehicles = await listVehiclesForDispatch();
  const vehicleTypeId = input.vehicleTypeId || vehicles[0]?.id;
  if (!vehicleTypeId) {
    throw new Error('Chưa có loại xe trong hệ thống. Thêm loại xe trước khi điều phối.');
  }
  const serviceKind: DispatchServiceKind = input.serviceKind ?? 'ride';
  const quote = await quoteFare(input.pickupPoint, input.dropoffPoint, vehicleTypeId);
  const pickupAddr = input.pickupDetail
    ? `${input.pickupAddress} (${input.pickupDetail})`
    : input.pickupAddress;
  const dropoffAddr = input.dropoffDetail
    ? `${input.dropoffAddress} (${input.dropoffDetail})`
    : input.dropoffAddress;
  const isParcel = serviceKindIsParcel(serviceKind);
  const serviceLabel =
    DISPATCH_SERVICE_KINDS.find((k) => k.id === serviceKind)?.label ?? 'Đặt xe';
  const notes = `Điều phối bởi admin · ${serviceLabel} · ${input.bookerName} · ${input.bookerPhone}`;

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const id = `ride-dispatch-${Date.now()}`;
    const code = `HT-${String(Math.floor(Math.random() * 90_000) + 10_000)}`;
    const now = new Date().toISOString();
    const status: RideStatus =
      input.mode === 'assign' && input.assignedDriverId
        ? 'accepted'
        : input.when === 'schedule'
          ? 'draft'
          : 'searching';
    const ride: Ride = {
      id,
      code,
      riderId: store.users.find((u) => u.role === 'rider')?.id ?? 'usr-rider-001',
      driverId: input.mode === 'assign' ? input.assignedDriverId ?? null : null,
      marketId: store.markets[0]?.id ?? 'mkt-hcm',
      vehicleTypeId,
      status,
      pricingMode: 'fixed',
      isParcel,
      isIntercity: false,
      scheduledAt: input.when === 'schedule' ? input.scheduledAt ?? now : null,
      stops: [
        { type: 'pickup', address: pickupAddr, point: input.pickupPoint },
        { type: 'dropoff', address: dropoffAddr, point: input.dropoffPoint },
      ],
      distanceMeters: quote.distanceMeters,
      durationSeconds: quote.durationMinutes * 60,
      estimatedFareMinor: quote.fareMinor,
      finalFareMinor: null,
      currency: {
        code: 'VND',
        symbol: '₫',
        decimalPlaces: 0,
        name: 'Vietnamese Dong',
      },
      paymentMethod: input.paymentMethod,
      paymentStatus: 'unpaid',
      cashConfirmedAt: null,
      promoCodeId: null,
      subscriptionDiscountMinor: 0,
      otpCode: null,
      otpRequired: false,
      trackingToken: `trk-${id}`,
      rating: null,
      notes,
      acceptedAt: status === 'accepted' ? now : null,
      arrivedAt: null,
      startedAt: null,
      completedAt: null,
      cancelledAt: null,
      createdAt: now,
      updatedAt: now,
    };
    store.rides.unshift(ride);
    return { rideId: id, code };
  }

  const markets = await loadMarketOptions();
  const vehicleMeta = vehicles.find((v) => v.id === vehicleTypeId);
  // Prefer market of the vehicle type; fall back to first market option
  const marketId = vehicleMeta?.marketId || markets[0]?.id;
  if (!marketId) {
    throw new Error('Chưa có thị trường. Tạo thị trường trong Cài đặt → Thị trường trước.');
  }

  const stops = [
    {
      type: 'pickup',
      address: pickupAddr,
      point: { lat: input.pickupPoint.lat, lng: input.pickupPoint.lng },
      contactName: input.bookerName,
      contactPhone: input.bookerPhone,
    },
    {
      type: 'dropoff',
      address: dropoffAddr,
      point: { lat: input.dropoffPoint.lat, lng: input.dropoffPoint.lng },
      contactName: input.bookerName,
      contactPhone: input.bookerPhone,
    },
  ] as unknown as Json;

  const uuidRe =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const assignId =
    input.mode === 'assign' && input.assignedDriverId && uuidRe.test(input.assignedDriverId)
      ? input.assignedDriverId
      : null;
  if (input.mode === 'assign' && input.assignedDriverId && !assignId) {
    throw new Error(
      'Tài xế được chọn chưa có trên hệ thống live (thiếu UUID). Duyệt/tạo tài xế trên Supabase trước khi chỉ định.',
    );
  }

  const { data, error } = await getSupabase().rpc('admin_dispatch_ride', {
    p_market_id: marketId,
    p_vehicle_type_id: vehicleTypeId,
    p_stops: stops,
    p_payment_method: input.paymentMethod,
    p_is_parcel: isParcel,
    p_scheduled_at: input.when === 'schedule' ? input.scheduledAt ?? null : null,
    p_notes: notes,
    p_assign_driver_id: assignId,
    p_estimated_fare_minor: quote.fareMinor,
    p_distance_meters: Math.round(quote.distanceMeters),
    p_duration_seconds: Math.round(quote.durationMinutes * 60),
  });

  if (error) {
    const msg = error.message || 'Không tạo được chuyến điều phối';
    if (/structure of query does not match function result type/i.test(msg)) {
      throw new Error(
        'RPC admin_dispatch_ride lệch kiểu trả về trên Supabase. Chạy migration 20260324101700_fix_admin_dispatch_ride.sql rồi thử lại.',
      );
    }
    if (/gen_random_bytes/i.test(msg)) {
      throw new Error(
        'Thiếu extension pgcrypto (gen_random_bytes). Chạy migration 20260324101800_fix_pgcrypto_and_live_drivers.sql trên Supabase SQL Editor rồi thử lại.',
      );
    }
    throw new Error(msg);
  }
  const row = (Array.isArray(data) ? data[0] : data) as { id?: string; code?: string } | null;
  if (!row?.id || !row.code) {
    throw new Error('Máy chủ không trả về mã chuyến. Kiểm tra migration admin_dispatch_ride.');
  }
  return { rideId: row.id, code: row.code };
}

export async function loadOpsRides(): Promise<OpsRideRow[]> {
  const base = await loadRides();
  const store = isSupabaseMockMode() ? getMockStore() : null;
  const vehicles = store?.vehicles ?? [];

  const mapped: OpsRideRow[] = base.map((r, idx) => {
    const user = store?.users.find((u) => u.id === r.riderId);
    const full = store?.rides.find((x) => x.id === r.id);
    const vehicle = vehicles.find((v) => v.id === full?.vehicleTypeId);
    return {
      ...r,
      riderPhone: user?.phone ?? '090•••••12',
      vehicleLabel: vehicle?.name ?? 'Xe máy',
      isSos: idx === 0 && r.status === 'searching',
      scheduledAt: full?.scheduledAt ?? null,
      pickupPoint: full?.stops.find((s) => s.type === 'pickup')?.point ?? null,
      dropoffPoint: full?.stops.find((s) => s.type === 'dropoff')?.point ?? null,
      pickup: r.pickup !== '—' ? r.pickup : full?.stops.find((s) => s.type === 'pickup')?.address ?? '—',
      dropoff:
        r.dropoff !== '—' ? r.dropoff : full?.stops.find((s) => s.type === 'dropoff')?.address ?? '—',
    };
  });

  if (!isSupabaseMockMode() || mapped.length >= 30) return mapped;

  // Enrich mock list for pagination / filter demo
  const extras: OpsRideRow[] = [];
  const statuses: RideStatus[] = [
    'searching',
    'accepted',
    'in_progress',
    'completed',
    'cancelled',
    'driver_arrived',
    'bidding',
  ];
  for (let i = 0; i < 40; i += 1) {
    const status = statuses[i % statuses.length]!;
    const createdAt = hoursAgo(6 + i * 5);
    extras.push({
      id: `ops-extra-${i}`,
      code: `HT-${380 - i}`,
      riderId: 'usr-rider-001',
      riderName: i % 3 === 0 ? 'Vũ Chí Hiếu' : i % 3 === 1 ? 'Nguyễn Lan' : 'Trần Minh',
      riderPhone: `090${String(1000000 + i).slice(0, 7)}`,
      driverId: status === 'searching' || status === 'bidding' ? null : 'usr-driver-001',
      driverName:
        status === 'searching' || status === 'bidding'
          ? null
          : i % 2 === 0
            ? 'Trần Hùng'
            : 'Minh Quân',
      pickup: MOCK_PLACES[i % MOCK_PLACES.length]!.address,
      dropoff: MOCK_PLACES[(i + 2) % MOCK_PLACES.length]!.address,
      distanceMeters: 1200 + i * 350,
      fareMinor: status === 'searching' ? 0 : 28_000 + i * 3500,
      paymentMethod: i % 2 === 0 ? 'cash' : 'wallet',
      status,
      createdAt,
      vehicleLabel: i % 2 === 0 ? 'Xe máy' : 'Ô tô tiêu chuẩn',
      isSos: i === 3 || i === 11,
      scheduledAt: i % 11 === 0 ? hoursAgo(-2) : null,
      pickupPoint: MOCK_PLACES[i % MOCK_PLACES.length]!.point,
      dropoffPoint: MOCK_PLACES[(i + 2) % MOCK_PLACES.length]!.point,
    });
  }
  return [...mapped, ...extras];
}

export function countByFilter(rows: OpsRideRow[]): Record<RideFilterKey, number> {
  return {
    all: rows.length,
    scheduled: rows.filter((r) => Boolean(r.scheduledAt)).length,
    searching: rows.filter((r) => r.status === 'searching' || r.status === 'bidding').length,
    in_progress: rows.filter((r) =>
      ['accepted', 'driver_arrived', 'in_progress'].includes(r.status),
    ).length,
    completed: rows.filter((r) => r.status === 'completed').length,
    cancelled: rows.filter((r) => r.status === 'cancelled').length,
    sos: rows.filter((r) => r.isSos).length,
  };
}

export function filterOpsRides(
  rows: OpsRideRow[],
  key: RideFilterKey,
  q: string,
  opts?: { payment?: string; sosOnly?: boolean; service?: string },
): OpsRideRow[] {
  const needle = q.trim().toLowerCase();
  return rows.filter((r) => {
    if (opts?.sosOnly && !r.isSos) return false;
    if (opts?.payment && r.paymentMethod !== opts.payment) return false;
    if (opts?.service && !r.vehicleLabel.toLowerCase().includes(opts.service.toLowerCase())) {
      return false;
    }
    switch (key) {
      case 'scheduled':
        if (!r.scheduledAt) return false;
        break;
      case 'searching':
        if (r.status !== 'searching' && r.status !== 'bidding') return false;
        break;
      case 'in_progress':
        if (!['accepted', 'driver_arrived', 'in_progress'].includes(r.status)) return false;
        break;
      case 'completed':
        if (r.status !== 'completed') return false;
        break;
      case 'cancelled':
        if (r.status !== 'cancelled') return false;
        break;
      case 'sos':
        if (!r.isSos) return false;
        break;
      default:
        break;
    }
    if (!needle) return true;
    const hay = `${r.code} ${r.riderName} ${r.driverName ?? ''} ${r.pickup} ${r.dropoff}`.toLowerCase();
    return hay.includes(needle);
  });
}

export async function listVehiclesForDispatch(): Promise<DispatchVehicleOption[]> {
  try {
    const { loadVehicleTypes } = await import('./vehiclesApi');
    const rows = await loadVehicleTypes();
    return rows
      .filter((v) => v.isActive)
      .map((v) => ({
        id: v.id,
        name: v.name,
        supportsParcel: /giao|xe máy|2 bánh|bike|parcel/i.test(v.name),
        marketId: v.marketId,
      }));
  } catch {
    if (isSupabaseMockMode()) {
      return getMockStore().vehicles.map((v) => ({
        id: v.id,
        name: v.name,
        supportsParcel: Boolean(v.supportsParcel),
        marketId: v.marketId,
      }));
    }
    const rows = await loadVehicleFares();
    return rows
      .filter((v) => v.isActive)
      .map((v) => ({
        id: v.id,
        name: v.name,
        supportsParcel: Boolean(v.supportsParcel),
      }));
  }
}

export function filterVehiclesForService(
  vehicles: DispatchVehicleOption[],
  kind: DispatchServiceKind,
): DispatchVehicleOption[] {
  if (kind === 'ride') return vehicles;
  return vehicles.filter((v) => v.supportsParcel);
}
