import {
  getSupabase,
  rpcCreateRide,
  rpcEstimateFare,
  rpcSubmitRideRating,
  rpcTransitionRide,
} from '@ridefood/supabase';
import type {
  AssignedDriverInfo,
  CreateRideRequest,
  Currency,
  DeliveryZone,
  FareEstimateResponse,
  FoodOrder,
  FoodOrderItem,
  Market,
  MenuItem,
  Restaurant,
  Ride,
  RideChatMessage,
  RideRatingDirection,
  RideStop,
  VehicleType,
} from '@ridefood/types';
import { normalizeRideStatus } from '@ridefood/types';
import { roundFareMinor } from '@ridefood/utils';
import { ApiClientError } from './errors';

const RIDE_ROW_SELECT =
  'id, code, rider_id, driver_id, market_id, vehicle_type_id, status, pricing_mode, is_parcel, is_intercity, scheduled_at, distance_meters, duration_seconds, estimated_fare_minor, final_fare_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, payment_status, cash_confirmed_at, promo_code_id, subscription_discount_minor, otp_required, otp_code, tracking_token, notes, rating, rider_rated_at, driver_rating, driver_rated_at, accepted_at, arrived_at, started_at, completed_at, cancelled_at, created_at, updated_at';

function haversineMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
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

function stopsDistanceDuration(stops: RideStop[]): {
  distanceMeters: number;
  durationSeconds: number;
} {
  const pickup = stops.find((s) => s.type === 'pickup')?.point;
  const dropoff = stops.find((s) => s.type === 'dropoff')?.point;
  if (!pickup || !dropoff) {
    return { distanceMeters: 3000, durationSeconds: 600 };
  }
  const distanceMeters = Math.max(800, Math.round(haversineMeters(pickup, dropoff)));
  // ~22 km/h xe máy nội thành
  const durationSeconds = Math.max(
    300,
    Math.round((distanceMeters / 1000 / 22) * 3600),
  );
  return { distanceMeters, durationSeconds };
}

async function fetchRideWithStops(sb: any, rideId: string): Promise<Ride> {
  const { data: row, error } = await sb
    .from('rides')
    .select(RIDE_ROW_SELECT)
    .eq('id', rideId)
    .maybeSingle();
  if (error) {
    throw new ApiClientError({ message: error.message, status: 500 }, 500);
  }
  if (!row) {
    throw new ApiClientError({ message: 'Không tìm thấy chuyến', status: 404 }, 404);
  }
  const { data: stops } = await sb
    .from('ride_stops')
    .select('id, ride_id, stop_type, sequence, address, location, contact_name, contact_phone')
    .eq('ride_id', rideId)
    .order('sequence', { ascending: true });
  const mappedStops: RideStop[] = (stops ?? []).map((s: Record<string, unknown>) => ({
    type: String(s.stop_type) as RideStop['type'],
    address: String(s.address ?? ''),
    point: parsePoint(s.location),
    contactName: (s.contact_name as string | undefined) || undefined,
    contactPhone: (s.contact_phone as string | undefined) || undefined,
  }));
  return mapRide(row as Record<string, unknown>, mappedStops);
}

/** Accept UUID v1–v8 (incl. Supabase gen_random_uuid / UUIDv7). */
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function ok<T>(data: T, meta?: Record<string, unknown>) {
  return { data, meta };
}

function extractThrownMessage(e: unknown, fallback: string): string {
  if (e instanceof ApiClientError && e.message.trim()) return e.message;
  if (e instanceof Error && e.message.trim()) return e.message;
  if (e && typeof e === 'object') {
    const o = e as {
      message?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    const parts = [o.message, o.details, o.hint]
      .map((x) => (typeof x === 'string' ? x.trim() : ''))
      .filter(Boolean);
    if (parts.length) return parts.join(' — ');
  }
  if (typeof e === 'string' && e.trim()) return e.trim();
  return fallback;
}

function localizeTransitionError(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes('chưa đăng nhập') || m.includes('not authenticated')) {
    return 'Chưa đăng nhập tài xế. Đăng xuất rồi đăng nhập lại.';
  }
  if (m.includes('hồ sơ tài xế') || m.includes('driver profile')) {
    return 'Tài khoản chưa có hồ sơ tài xế trên máy chủ. Liên hệ admin duyệt lại.';
  }
  if (m.includes('invalid status') || m.includes('trạng thái')) {
    return 'Chuyến không còn ở trạng thái tìm tài xế (có thể đã được nhận).';
  }
  if (m.includes('foreign key') || m.includes('rides_driver_id')) {
    return 'Tài khoản chưa gắn bảng drivers — không gán được chuyến.';
  }
  if (m.includes('ride not found') || m.includes('không tìm thấy')) {
    return 'Không tìm thấy chuyến trên máy chủ.';
  }
  if (m.includes('not your ride')) {
    return 'Đây không phải chuyến của bạn.';
  }
  if (m.includes('could not find') && m.includes('function')) {
    return 'RPC transition_ride chưa có trên project (cần apply migration).';
  }
  if (
    m.includes('could not choose the best candidate') ||
    m.includes('function overloading')
  ) {
    return 'RPC transition_ride bị trùng overload — apply migration 20260324103300 rồi thử lại.';
  }
  return raw;
}

function pageMeta(total: number, page = 1, perPage = 50) {
  return {
    currentPage: page,
    lastPage: Math.max(1, Math.ceil(total / perPage)),
    perPage,
    total,
  };
}

function currencyFromRow(row: Record<string, unknown>, fallback?: Currency): Currency {
  const code = String(row.currency_code ?? fallback?.code ?? 'VND');
  return {
    code,
    symbol: String(row.currency_symbol ?? fallback?.symbol ?? (code === 'VND' ? '₫' : code)),
    decimalPlaces: Number(
      row.currency_decimal_places ?? fallback?.decimalPlaces ?? (code === 'VND' ? 0 : 2),
    ),
    name: code === 'VND' ? 'Vietnamese Dong' : code,
  };
}

function parsePoint(raw: unknown): { lat: number; lng: number } {
  if (raw && typeof raw === 'object') {
    const obj = raw as { type?: string; coordinates?: number[] };
    if (obj.type === 'Point' && Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
      return { lng: Number(obj.coordinates[0]), lat: Number(obj.coordinates[1]) };
    }
  }
  if (typeof raw === 'string') {
    const m = raw.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) };
  }
  return { lat: 10.7769, lng: 106.7009 };
}

function mapMarket(row: Record<string, unknown>): Market {
  const center = parsePoint(row.center);
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug ?? ''),
    countryCode: String(row.country_code ?? 'VN'),
    timezone: String(row.timezone ?? 'Asia/Ho_Chi_Minh'),
    currency: currencyFromRow(row),
    pricingMode: (row.pricing_mode as Market['pricingMode']) ?? 'fixed',
    otpTripStartEnabled: Boolean(row.otp_trip_start_enabled),
    biddingEnabled: Boolean(row.bidding_enabled),
    surgeEnabled: Boolean(row.surge_enabled),
    isActive: row.is_active !== false,
    bounds: null,
    center,
  };
}

function mapRestaurant(row: Record<string, unknown>): Restaurant {
  const tierRaw = String(row.partner_plan_tier ?? 'mac_dinh');
  const tier =
    tierRaw === 'vip_pro'
      ? 'cao_cap'
      : tierRaw === 'co_ban' || tierRaw === 'tieu_chuan' || tierRaw === 'cao_cap'
        ? tierRaw
        : 'mac_dinh';
  const statusRaw = String(row.partner_plan_status ?? 'mac_dinh');
  let status: NonNullable<Restaurant['partnerPlanStatus']> =
    statusRaw === 'pending_approval' ||
    statusRaw === 'active' ||
    statusRaw === 'expired' ||
    statusRaw === 'rejected' ||
    statusRaw === 'mac_dinh'
      ? (statusRaw as NonNullable<Restaurant['partnerPlanStatus']>)
      : tier === 'mac_dinh'
        ? 'mac_dinh'
        : 'active';
  const expiresAt = row.partner_plan_expires_at
    ? Date.parse(String(row.partner_plan_expires_at))
    : NaN;
  if (status === 'active' && Number.isFinite(expiresAt) && expiresAt <= Date.now()) {
    status = 'expired';
  }
  return {
    id: String(row.id),
    marketId: String(row.market_id),
    zoneId: String(row.zone_id),
    name: String(row.name),
    slug: String(row.slug ?? ''),
    description: (row.description as string | null) ?? null,
    coverUrl: (row.cover_url as string | null) ?? null,
    logoUrl: (row.logo_url as string | null) ?? null,
    ratingAvg: Number(row.rating_avg ?? 5),
    ratingCount: Number(row.rating_count ?? 0),
    etaMinutes: Number(row.eta_minutes ?? 30),
    isOpen: Boolean(row.is_open),
    currency: currencyFromRow(row),
    address: String(row.address ?? ''),
    point: parsePoint(row.location),
    partnerPlanTier: tier,
    partnerPlanStatus: status,
  };
}

function mapZone(row: Record<string, unknown>): DeliveryZone {
  return {
    id: String(row.id),
    marketId: String(row.market_id),
    name: String(row.name),
    currency: currencyFromRow(row),
    deliveryFeeMinor: Number(row.delivery_fee_minor ?? 0),
    freeDeliveryMinOrderMinor:
      row.free_delivery_min_order_minor == null
        ? null
        : Number(row.free_delivery_min_order_minor),
    minOrderMinor: Number(row.min_order_minor ?? 0),
    polygon: [],
    isActive: row.is_active !== false,
  };
}

function mapMenuItem(row: Record<string, unknown>): MenuItem {
  return {
    id: String(row.id),
    restaurantId: String(row.restaurant_id),
    categoryId: String(row.category_id ?? ''),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    imageUrl: (row.image_url as string | null) ?? null,
    priceMinor: Number(row.price_minor ?? 0),
    isAvailable: row.is_available !== false,
    variants: [],
    addons: [],
  };
}

/**
 * Handle selected REST-shaped paths against Supabase tables.
 * Returns null when the path is not handled here (caller may fall through).
 */
export async function handleLiveSupabaseRequest<T>(options: {
  method: string;
  path: string;
  query?: Record<string, string | number | boolean | null | undefined>;
  body?: unknown;
}): Promise<T | null> {
  const method = options.method.toUpperCase();
  const clean = options.path.replace(/^\//, '').split('?')[0] ?? '';
  const segments = clean.split('/').filter(Boolean);
  const q = options.query ?? {};
  const body =
    options.body && typeof options.body === 'object'
      ? (options.body as Record<string, unknown>)
      : {};
  const sb = getSupabase() as any;

  // GET /realtime/poll?channel=private-ride.{rideId}
  // Fallback khi AppProviders dùng PollingRealtimeClient (kể cả realtimeDriver=supabase)
  if (segments[0] === 'realtime' && segments[1] === 'poll' && method === 'GET') {
    const channel = String(q.channel ?? '');
    const rideMatch = /^private-ride\.(.+)$/.exec(channel);
    if (rideMatch?.[1]) {
      try {
        const ride = await fetchRideWithStops(sb, rideMatch[1]);
        return ok([
          {
            event: 'ride.status_changed',
            channel,
            data: {
              rideId: ride.id,
              status: ride.status,
              ride,
            },
            occurredAt: new Date().toISOString(),
          },
        ]) as T;
      } catch {
        return ok([]) as T;
      }
    }
    return ok([]) as T;
  }

  // GET /markets
  if (segments[0] === 'markets' && !segments[1] && method === 'GET') {
    const { data, error } = await sb
      .from('markets')
      .select(
        'id, name, slug, country_code, timezone, currency_code, currency_symbol, currency_decimal_places, pricing_mode, otp_trip_start_enabled, bidding_enabled, surge_enabled, is_active, center',
      )
      .eq('is_active', true)
      .order('name', { ascending: true });
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    return ok((data ?? []).map((row: Record<string, unknown>) => mapMarket(row))) as T;
  }

  // GET /markets/:id/vehicle-types
  if (
    segments[0] === 'markets' &&
    segments[1] &&
    segments[2] === 'vehicle-types' &&
    !segments[3] &&
    method === 'GET'
  ) {
    const marketId = segments[1];
    const { data, error } = await sb
      .from('vehicle_types')
      .select(
        'id, market_id, name, slug, capacity, icon_url, base_fare_minor, per_km_minor, per_minute_minor, min_fare_minor, supports_parcel, supports_intercity, sort_order, is_active',
      )
      .eq('market_id', marketId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });
    if (error) {
      // fallback: một số schema thiếu market_id filter
      const retry = await sb
        .from('vehicle_types')
        .select(
          'id, market_id, name, slug, capacity, icon_url, base_fare_minor, per_km_minor, per_minute_minor, min_fare_minor, supports_parcel, supports_intercity, sort_order, is_active',
        )
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (retry.error) {
        throw new ApiClientError({ message: retry.error.message, status: 500 }, 500);
      }
      const mapped = (retry.data ?? []).map((row: Record<string, unknown>) =>
        mapVehicleType(row, marketId),
      );
      return ok(mapped) as T;
    }
    return ok(
      (data ?? []).map((row: Record<string, unknown>) => mapVehicleType(row, marketId)),
    ) as T;
  }

  // GET /markets/:id/zones
  if (
    segments[0] === 'markets' &&
    segments[1] &&
    segments[2] === 'zones' &&
    !segments[3] &&
    method === 'GET'
  ) {
    let query = sb
      .from('delivery_zones')
      .select(
        'id, market_id, name, currency_code, currency_symbol, currency_decimal_places, delivery_fee_minor, free_delivery_min_order_minor, min_order_minor, is_active',
      )
      .eq('is_active', true)
      .order('name', { ascending: true });
    if (isUuid(segments[1])) {
      query = query.eq('market_id', segments[1]);
    }
    const { data, error } = await query;
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    return ok((data ?? []).map((row: Record<string, unknown>) => mapZone(row))) as T;
  }

  // GET /food/restaurants
  if (
    segments[0] === 'food' &&
    segments[1] === 'restaurants' &&
    !segments[2] &&
    method === 'GET'
  ) {
    const marketId = q.marketId != null ? String(q.marketId) : '';
    const search = q.q != null ? String(q.q).trim().toLowerCase() : '';
    const page = Math.max(1, Number(q.page ?? 1) || 1);
    const perPage = 50;

    let query = sb
      .from('restaurants')
      .select(
        'id, market_id, zone_id, name, slug, description, cover_url, logo_url, rating_avg, rating_count, eta_minutes, is_open, is_approved, address, location, currency_code, currency_symbol, currency_decimal_places, partner_plan_tier, partner_plan_status, partner_plan_expires_at',
      )
      .eq('is_approved', true)
      .order('name', { ascending: true })
      .limit(perPage);

    // Only filter by market when we have a real UUID (mock ids like mkt-hcm-001 must not hide live rows)
    if (marketId && isUuid(marketId)) {
      query = query.eq('market_id', marketId);
    }

    const { data, error } = await query;
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }

    let list = (data ?? []).map((row: Record<string, unknown>) => mapRestaurant(row));
    if (search) {
      list = list.filter((r: Restaurant) => r.name.toLowerCase().includes(search));
    }
    return { data: list, meta: pageMeta(list.length, page, perPage) } as T;
  }

  // GET /food/restaurants/:id
  if (
    segments[0] === 'food' &&
    segments[1] === 'restaurants' &&
    segments[2] &&
    !segments[3] &&
    method === 'GET'
  ) {
    const id = segments[2];
    const { data: row, error } = await sb
      .from('restaurants')
      .select(
        'id, market_id, zone_id, name, slug, description, cover_url, logo_url, rating_avg, rating_count, eta_minutes, is_open, is_approved, address, location, currency_code, currency_symbol, currency_decimal_places, partner_plan_tier, partner_plan_status, partner_plan_expires_at',
      )
      .eq('id', id)
      .maybeSingle();
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    if (!row) {
      throw new ApiClientError({ message: 'Không tìm thấy quán', status: 404 }, 404);
    }

    const restaurant = mapRestaurant(row as Record<string, unknown>);

    const [{ data: categories }, { data: items }] = await Promise.all([
      sb
        .from('menu_categories')
        .select('id, name, sort_order')
        .eq('restaurant_id', id)
        .order('sort_order', { ascending: true }),
      sb
        .from('menu_items')
        .select(
          'id, restaurant_id, category_id, name, description, image_url, price_minor, is_available',
        )
        .eq('restaurant_id', id)
        .order('name', { ascending: true }),
    ]);

    const menu = (items ?? []).map((item: Record<string, unknown>) => mapMenuItem(item));
    const cats = (categories ?? []).map((c: Record<string, unknown>) => ({
      id: String(c.id),
      name: String(c.name),
    }));

    return ok({ ...restaurant, menu, categories: cats }) as T;
  }

  // GET /food/orders — Rider lịch sử Food & Giao + Driver queue
  if (segments[0] === 'food' && segments[1] === 'orders' && !segments[2] && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const page = Math.max(1, Number(q.page ?? 1) || 1);
    const perPage = Math.min(50, Math.max(1, Number(q.perPage ?? 30) || 30));

    // Rider: đơn của mình. Driver: đơn đang gán / đã giao gần đây.
    const roleRes = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
    const role = String((roleRes.data as { role?: string } | null)?.role ?? '');

    let query = sb
      .from('food_orders')
      .select(
        'id, code, rider_id, restaurant_id, driver_id, market_id, zone_id, status, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, promo_code_id, subscription_free_delivery, merged_batch_id, delivery_address, delivery_location, notes, tracking_token, estimated_delivery_at, accepted_by, partner_accepted_at, driver_accepted_at, ready_at, cancel_available_at, auto_cancel_at, created_at, updated_at',
      )
      .order('created_at', { ascending: false })
      .limit(perPage);

    if (role === 'driver') {
      query = query.eq('driver_id', user.id);
    } else {
      query = query.eq('rider_id', user.id);
    }

    const { data, error } = await query;
    if (error) {
      // Fallback columns nếu migration lifecycle chưa đủ cột
      const fallback = await sb
        .from('food_orders')
        .select(
          'id, code, rider_id, restaurant_id, driver_id, market_id, zone_id, status, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, promo_code_id, subscription_free_delivery, merged_batch_id, delivery_address, delivery_location, notes, tracking_token, estimated_delivery_at, created_at, updated_at',
        )
        .eq(role === 'driver' ? 'driver_id' : 'rider_id', user.id)
        .order('created_at', { ascending: false })
        .limit(perPage);
      if (fallback.error) {
        throw new ApiClientError({ message: fallback.error.message, status: 500 }, 500);
      }
      const list = (fallback.data ?? []).map((row: Record<string, unknown>) =>
        mapFoodOrder(row, []),
      );
      return { data: list, meta: pageMeta(list.length, page, perPage) } as T;
    }

    const list = (data ?? []).map((row: Record<string, unknown>) => mapFoodOrder(row, []));
    return { data: list, meta: pageMeta(list.length, page, perPage) } as T;
  }

  // GET /food/orders/:id
  if (
    segments[0] === 'food' &&
    segments[1] === 'orders' &&
    segments[2] &&
    !segments[3] &&
    method === 'GET'
  ) {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const orderId = segments[2];
    const { data, error } = await sb
      .from('food_orders')
      .select(
        'id, code, rider_id, restaurant_id, driver_id, market_id, zone_id, status, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, promo_code_id, subscription_free_delivery, merged_batch_id, delivery_address, delivery_location, notes, tracking_token, estimated_delivery_at, accepted_by, created_at, updated_at',
      )
      .eq('id', orderId)
      .maybeSingle();
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    if (!data) {
      throw new ApiClientError({ message: 'Không tìm thấy đơn', status: 404 }, 404);
    }
    const row = data as Record<string, unknown>;
    if (String(row.rider_id) !== user.id && String(row.driver_id ?? '') !== user.id) {
      throw new ApiClientError({ message: 'Không có quyền xem đơn này', status: 403 }, 403);
    }
    return ok(mapFoodOrder(row, [])) as T;
  }

  // GET /rides
  if (segments[0] === 'rides' && !segments[1] && method === 'GET') {
    const { data, error } = await sb
      .from('rides')
      .select(
        RIDE_ROW_SELECT,
      )
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    const ids = (data ?? []).map((r: Record<string, unknown>) => String(r.id));
    const stopsByRide = new Map<string, RideStop[]>();
    if (ids.length) {
      const { data: stops } = await sb
        .from('ride_stops')
        .select('id, ride_id, stop_type, sequence, address, location, contact_name, contact_phone')
        .in('ride_id', ids)
        .order('sequence', { ascending: true });
      for (const s of stops ?? []) {
        const rideId = String(s.ride_id);
        const list = stopsByRide.get(rideId) ?? [];
        list.push({
          type: String(s.stop_type) as RideStop['type'],
          address: String(s.address ?? ''),
          point: parsePoint(s.location),
          contactName: (s.contact_name as string | undefined) || undefined,
          contactPhone: (s.contact_phone as string | undefined) || undefined,
        });
        stopsByRide.set(rideId, list);
      }
    }
    const list = (data ?? []).map((row: Record<string, unknown>) =>
      mapRide(row, stopsByRide.get(String(row.id)) ?? []),
    );
    return { data: list, meta: pageMeta(list.length) } as T;
  }

  // GET /rides/:id
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    !segments[2] &&
    method === 'GET' &&
    isUuid(segments[1])
  ) {
    const { data: row, error } = await sb
      .from('rides')
      .select(
        RIDE_ROW_SELECT,
      )
      .eq('id', segments[1])
      .maybeSingle();
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    if (!row) {
      throw new ApiClientError({ message: 'Không tìm thấy chuyến', status: 404 }, 404);
    }
    const { data: stops } = await sb
      .from('ride_stops')
      .select('id, ride_id, stop_type, sequence, address, location, contact_name, contact_phone')
      .eq('ride_id', segments[1])
      .order('sequence', { ascending: true });
    const mappedStops: RideStop[] = (stops ?? []).map((s: Record<string, unknown>) => ({
      type: String(s.stop_type) as RideStop['type'],
      address: String(s.address ?? ''),
      point: parsePoint(s.location),
      contactName: (s.contact_name as string | undefined) || undefined,
      contactPhone: (s.contact_phone as string | undefined) || undefined,
    }));
    return ok(mapRide(row as Record<string, unknown>, mappedStops)) as T;
  }

  // GET /rides/:id/messages — lịch sử chat trong chuyến
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'messages' &&
    !segments[3] &&
    method === 'GET' &&
    isUuid(segments[1])
  ) {
    const { data: rows, error } = await sb
      .from('ride_messages')
      .select('id, ride_id, sender_id, sender_role, body, created_at')
      .eq('ride_id', segments[1])
      .order('created_at', { ascending: true });
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    const list: RideChatMessage[] = ((rows ?? []) as Array<Record<string, unknown>>).map(
      (row) => ({
        id: String(row.id),
        rideId: String(row.ride_id),
        senderId: String(row.sender_id),
        senderRole: row.sender_role as RideChatMessage['senderRole'],
        body: String(row.body ?? ''),
        createdAt: String(row.created_at),
      }),
    );
    return ok(list) as T;
  }

  // POST /rides/:id/messages — gửi tin nhắn trong chuyến
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'messages' &&
    !segments[3] &&
    method === 'POST' &&
    isUuid(segments[1])
  ) {
    const bodyText = String(body.body ?? '').trim();
    if (!bodyText) {
      throw new ApiClientError({ message: 'Tin nhắn trống', status: 400 }, 400);
    }
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Vui lòng đăng nhập', status: 401 }, 401);
    }
    const { data: rideRow, error: rideErr } = await sb
      .from('rides')
      .select('id, rider_id, driver_id, status')
      .eq('id', segments[1])
      .maybeSingle();
    if (rideErr) {
      throw new ApiClientError({ message: rideErr.message, status: 500 }, 500);
    }
    if (!rideRow) {
      throw new ApiClientError({ message: 'Không tìm thấy chuyến', status: 404 }, 404);
    }
    const isRider = String(rideRow.rider_id) === user.id;
    const isDriver = rideRow.driver_id != null && String(rideRow.driver_id) === user.id;
    if (!isRider && !isDriver) {
      throw new ApiClientError({ message: 'Không có quyền nhắn tin', status: 403 }, 403);
    }
    const status = String(rideRow.status);
    if (!['accepted', 'driver_arrived', 'in_progress'].includes(status)) {
      throw new ApiClientError(
        { message: 'Chuyến không còn nhận tin nhắn', status: 400 },
        400,
      );
    }
    const senderRole: RideChatMessage['senderRole'] = isDriver ? 'driver' : 'rider';
    const { data: inserted, error: insertErr } = await sb
      .from('ride_messages')
      .insert({
        ride_id: segments[1],
        sender_id: user.id,
        sender_role: senderRole,
        body: bodyText.slice(0, 2000),
      })
      .select('id, ride_id, sender_id, sender_role, body, created_at')
      .single();
    if (insertErr || !inserted) {
      throw new ApiClientError(
        { message: insertErr?.message ?? 'Không gửi được tin nhắn', status: 500 },
        500,
      );
    }
    const message: RideChatMessage = {
      id: String(inserted.id),
      rideId: String(inserted.ride_id),
      senderId: String(inserted.sender_id),
      senderRole: inserted.sender_role as RideChatMessage['senderRole'],
      body: String(inserted.body ?? ''),
      createdAt: String(inserted.created_at),
    };
    return ok(message) as T;
  }

  // GET /rides/:id/driver — snapshot tài xế cho Rider tracking
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'driver' &&
    !segments[3] &&
    method === 'GET' &&
    isUuid(segments[1])
  ) {
    const { data: rideRow, error: rideErr } = await sb
      .from('rides')
      .select('driver_id')
      .eq('id', segments[1])
      .maybeSingle();
    if (rideErr) {
      throw new ApiClientError({ message: rideErr.message, status: 500 }, 500);
    }
    const driverId = rideRow?.driver_id ? String(rideRow.driver_id) : null;
    if (!driverId) {
      throw new ApiClientError({ message: 'Chưa có tài xế nhận chuyến', status: 404 }, 404);
    }
    const [{ data: drv }, { data: profile }] = await Promise.all([
      sb
        .from('drivers')
        .select(
          'id, vehicle_label, rating_avg, last_location, heading, vehicle_make_model, vehicle_plate, vehicle_color, vehicle_photo_path',
        )
        .eq('id', driverId)
        .maybeSingle(),
      sb
        .from('profiles')
        .select('id, first_name, last_name, phone')
        .eq('id', driverId)
        .maybeSingle(),
    ]);
    if (!drv && !profile) {
      throw new ApiClientError({ message: 'Không tìm thấy tài xế', status: 404 }, 404);
    }
    const firstName = String(profile?.first_name ?? 'Tài');
    const lastName = String(profile?.last_name ?? 'xế');
    const makeModel = (drv?.vehicle_make_model as string | null) ?? null;
    const color = (drv?.vehicle_color as string | null) ?? null;
    const plate = (drv?.vehicle_plate as string | null) ?? null;
    const vehicleLabel =
      (drv?.vehicle_label as string | null) ||
      [makeModel, color ? `Màu ${color}` : null].filter(Boolean).join(' • ') ||
      'Xe máy Hỏa Tiễn';
    const info: AssignedDriverInfo = {
      id: driverId,
      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),
      phone: (profile?.phone as string | null) ?? null,
      avatarUrl: (drv?.vehicle_photo_path as string | null) ?? null,
      ratingAvg: Number(drv?.rating_avg ?? 4.9),
      vehicleLabel,
      vehicleMakeModel: makeModel,
      vehicleColor: color,
      vehiclePlate: plate,
      point: drv?.last_location ? parsePoint(drv.last_location) : null,
      heading: drv?.heading == null ? null : Number(drv.heading),
    };
    return ok(info) as T;
  }

  // POST /rides/estimate
  if (segments[0] === 'rides' && segments[1] === 'estimate' && method === 'POST') {
    const marketId = String(body.marketId ?? '');
    const vehicleTypeId = String(body.vehicleTypeId ?? '');
    const stops = (Array.isArray(body.stops) ? body.stops : []) as RideStop[];
    if (!marketId || !vehicleTypeId) {
      throw new ApiClientError({ message: 'Thiếu marketId hoặc vehicleTypeId', status: 400 }, 400);
    }
    const { distanceMeters, durationSeconds } = stopsDistanceDuration(stops);
    try {
      const est = (await rpcEstimateFare({
        marketId,
        vehicleTypeId,
        distanceMeters,
        durationSeconds,
      })) as Record<string, unknown> | null;
      if (!est) {
        throw new ApiClientError({ message: 'Không ước tính được giá', status: 500 }, 500);
      }
      const currency: Currency = {
        code: String(est.currency_code ?? 'VND'),
        symbol: String(est.currency_symbol ?? '₫'),
        decimalPlaces: Number(est.currency_decimal_places ?? 0),
        name: 'Vietnamese Dong',
      };
      const payload: FareEstimateResponse = {
        estimatedFareMinor: roundFareMinor(Number(est.estimated_fare_minor ?? 0), currency),
        minBidMinor:
          est.min_bid_minor == null
            ? null
            : roundFareMinor(Number(est.min_bid_minor), currency),
        maxBidMinor:
          est.max_bid_minor == null
            ? null
            : roundFareMinor(Number(est.max_bid_minor), currency),
        currency,
        pricingMode: (est.pricing_mode as FareEstimateResponse['pricingMode']) ?? 'fixed',
        distanceMeters,
        durationSeconds,
        etaMinutes: Math.max(1, Math.round(durationSeconds / 60)),
        otpRequired: Boolean(est.otp_required),
        promoDiscountMinor: 0,
        subscriptionDiscountMinor: 0,
      };
      return ok(payload) as T;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Không ước tính được giá';
      throw new ApiClientError({ message, status: 500 }, 500);
    }
  }

  // POST /rides — tạo chuyến (RPC create_ride)
  if (segments[0] === 'rides' && !segments[1] && method === 'POST') {
    const req = body as unknown as CreateRideRequest;
    if (!req?.marketId || !req?.vehicleTypeId || !Array.isArray(req.stops)) {
      throw new ApiClientError(
        { message: 'Thiếu thông tin đặt xe (market / xe / điểm dừng)', status: 400 },
        400,
      );
    }
    try {
      const { distanceMeters, durationSeconds } = stopsDistanceDuration(req.stops);
      const created = await rpcCreateRide({
        p_market_id: req.marketId,
        p_vehicle_type_id: req.vehicleTypeId,
        p_stops: req.stops,
        p_payment_method: req.paymentMethod,
        p_is_parcel: Boolean(req.isParcel),
        p_is_intercity: Boolean(req.isIntercity),
        p_scheduled_at: req.scheduledAt ?? null,
        p_offered_fare_minor: req.offeredFareMinor ?? null,
        p_notes: req.notes ?? null,
      });
      const rideId =
        created && typeof created === 'object' && 'id' in (created as object)
          ? String((created as { id: string }).id)
          : String(created);

      // Đồng bộ distance/fare với estimate (patch nếu RPC cũ còn hardcode 3km/10 phút)
      const patch: Record<string, number> = {
        distance_meters: distanceMeters,
        duration_seconds: durationSeconds,
      };
      try {
        const est = (await rpcEstimateFare({
          marketId: req.marketId,
          vehicleTypeId: req.vehicleTypeId,
          distanceMeters,
          durationSeconds,
        })) as Record<string, unknown> | null;
        if (est) {
          const currency: Currency = {
            code: String(est.currency_code ?? 'VND'),
            symbol: String(est.currency_symbol ?? '₫'),
            decimalPlaces: Number(est.currency_decimal_places ?? 0),
            name: 'Vietnamese Dong',
          };
          patch.estimated_fare_minor = roundFareMinor(
            Number(est.estimated_fare_minor ?? 0),
            currency,
          );
        }
      } catch {
        /* vẫn patch distance/duration bên dưới */
      }
      await sb.from('rides').update(patch).eq('id', rideId);

      const ride = await fetchRideWithStops(sb, rideId);
      return ok(ride) as T;
    } catch (e) {
      const message =
        e instanceof Error
          ? e.message
          : typeof e === 'object' && e && 'message' in e
            ? String((e as { message: unknown }).message)
            : 'Không tạo được chuyến';
      const status = /unauth|đăng nhập|jwt/i.test(message) ? 401 : 500;
      throw new ApiClientError({ message, status }, status);
    }
  }

  // POST /rides/:id/cancel
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'cancel' &&
    method === 'POST' &&
    isUuid(segments[1])
  ) {
    try {
      await rpcTransitionRide({
        p_ride_id: segments[1],
        p_action: 'cancel',
        p_meta: {
          source: 'api.cancel',
          reason:
            typeof body.reason === 'string' && body.reason.trim()
              ? body.reason.trim()
              : null,
        },
      });
      const ride = await fetchRideWithStops(sb, segments[1]);
      return ok(ride) as T;
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Không hủy được chuyến';
      throw new ApiClientError({ message, status: 500 }, 500);
    }
  }

  // POST /rides/:id/transition
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'transition' &&
    method === 'POST' &&
    isUuid(segments[1])
  ) {
    const action = String(body.action ?? '') as
      | 'accept'
      | 'arrive'
      | 'start'
      | 'complete'
      | 'confirm_cash'
      | 'cancel';
    if (!action) {
      throw new ApiClientError({ message: 'Thiếu action', status: 400 }, 400);
    }
    try {
      const {
        data: { user: authUser },
        error: authErr,
      } = await sb.auth.getUser();
      if (authErr) {
        console.warn('[liveSupabase] transition getUser', authErr.message);
      }
      if (
        !authUser?.id &&
        (action === 'accept' ||
          action === 'arrive' ||
          action === 'start' ||
          action === 'complete' ||
          action === 'confirm_cash')
      ) {
        throw new ApiClientError(
          {
            message:
              'Phiên tài xế hết hạn hoặc chưa đồng bộ Supabase. Đăng nhập lại rồi nhận chuyến.',
            status: 401,
            code: 'DRIVER_SESSION_REQUIRED',
          },
          401,
        );
      }

      if (action === 'accept' && authUser?.id) {
        const { data: drv, error: drvErr } = await sb
          .from('drivers')
          .select('id')
          .eq('id', authUser.id)
          .maybeSingle();
        if (drvErr) {
          console.warn('[liveSupabase] drivers lookup', drvErr.message);
        }
        if (!drv?.id) {
          throw new ApiClientError(
            {
              message:
                'Tài khoản chưa có hồ sơ tài xế trên máy chủ. Liên hệ admin duyệt / tạo lại tài xế.',
              status: 403,
              code: 'DRIVER_ROW_MISSING',
            },
            403,
          );
        }
      }

      const rpcRow = await rpcTransitionRide({
        p_ride_id: segments[1],
        p_action: action,
        p_otp: typeof body.otp === 'string' ? body.otp : null,
        p_lat: typeof body.lat === 'number' ? body.lat : null,
        p_lng: typeof body.lng === 'number' ? body.lng : null,
        p_meta:
          body.meta && typeof body.meta === 'object' && !Array.isArray(body.meta)
            ? (body.meta as Record<string, unknown>)
            : { source: 'api.transition', action },
      });
      // Ưu tiên GET kèm stops; nếu RLS/trễ sau accept → vẫn trả row từ RPC
      try {
        const ride = await fetchRideWithStops(sb, segments[1]);
        return ok(ride) as T;
      } catch (fetchErr) {
        console.warn(
          '[liveSupabase] fetch after transition',
          extractThrownMessage(fetchErr, 'fetch failed'),
        );
        const row =
          rpcRow && typeof rpcRow === 'object'
            ? Array.isArray(rpcRow)
              ? (rpcRow[0] as Record<string, unknown> | undefined)
              : (rpcRow as Record<string, unknown>)
            : null;
        if (row && row.id) {
          return ok(mapRide(row, [])) as T;
        }
        throw new ApiClientError(
          { message: 'Không tải được chuyến sau khi cập nhật', status: 500 },
          500,
        );
      }
    } catch (e) {
      if (e instanceof ApiClientError) throw e;
      const raw = extractThrownMessage(e, 'Không cập nhật được chuyến');
      console.warn('[liveSupabase] transition_ride failed', raw, e);
      throw new ApiClientError(
        { message: localizeTransitionError(raw), status: 500 },
        500,
      );
    }
  }

  // GET /driver/presence — hydrate Trực tuyến / Ngoại tuyến sau F5 / app kill
  if (segments[0] === 'driver' && segments[1] === 'presence' && method === 'GET') {
    const {
      data: { session },
    } = await sb.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const { data: drv, error } = await sb
      .from('drivers')
      .select('is_online, verification_status')
      .eq('id', userId)
      .maybeSingle();
    if (error) {
      throw new ApiClientError({ message: error.message, status: 400 }, 400);
    }
    const verificationStatus = String(
      (drv as { verification_status?: string } | null)?.verification_status ??
        'unsubmitted',
    );
    const canGoOnline = verificationStatus === 'approved';
    const online = canGoOnline
      ? Boolean((drv as { is_online?: boolean } | null)?.is_online)
      : false;
    return ok({
      online,
      canGoOnline,
      verificationStatus,
    }) as T;
  }

  // POST /driver/presence — Online lock until Admin approves hồ sơ
  if (segments[0] === 'driver' && segments[1] === 'presence' && method === 'POST') {
    const online = Boolean(body.online);
    // getSession = cache local (nhanh). Không gọi getUser() mạng trên mỗi lần gạt Trực tuyến.
    const {
      data: { session },
    } = await sb.auth.getSession();
    const userId = session?.user?.id;
    if (!userId) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }

    if (online) {
      const { data: drv } = await sb
        .from('drivers')
        .select('verification_status')
        .eq('id', userId)
        .maybeSingle();
      const status = String(
        (drv as { verification_status?: string } | null)?.verification_status ??
          'unsubmitted',
      );
      if (status !== 'approved') {
        throw new ApiClientError(
          {
            message:
              'Hồ sơ của bạn đang chờ quản trị viên duyệt. Bạn chưa thể bật trạng thái Trực tuyến.',
            status: 403,
            code: 'DRIVER_NOT_APPROVED',
          },
          403,
        );
      }
    }

    const hasPoint =
      typeof body.lat === 'number' &&
      typeof body.lng === 'number' &&
      Number.isFinite(body.lat) &&
      Number.isFinite(body.lng);

    const patch: Record<string, unknown> = { is_online: online };
    if (hasPoint) {
      patch.last_location = `SRID=4326;POINT(${body.lng} ${body.lat})`;
      patch.last_location_at = new Date().toISOString();
    }

    const { error: onlineErr } = await sb
      .from('drivers')
      .update(patch)
      .eq('id', userId);
    if (onlineErr) {
      // Fallback POINT không SRID nếu geography parse lỗi
      if (hasPoint && /parse|geography|geometry|point/i.test(onlineErr.message)) {
        const { error: retryErr } = await sb
          .from('drivers')
          .update({
            is_online: online,
            last_location: `POINT(${body.lng} ${body.lat})`,
            last_location_at: new Date().toISOString(),
          })
          .eq('id', userId);
        if (retryErr) {
          throw new ApiClientError({ message: retryErr.message, status: 400 }, 400);
        }
      } else {
        throw new ApiClientError({ message: onlineErr.message, status: 400 }, 400);
      }
    }
    return ok({ online }) as T;
  }

  // GET /driver/onboarding
  if (segments[0] === 'driver' && segments[1] === 'onboarding' && !segments[2] && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    return ok(await loadDriverOnboarding(sb, user.id)) as T;
  }

  // GET /driver/onboarding/config — active Admin document + vehicle requirement fields
  if (
    segments[0] === 'driver' &&
    segments[1] === 'onboarding' &&
    segments[2] === 'config' &&
    method === 'GET'
  ) {
    return ok(await loadOnboardingConfig(sb)) as T;
  }

  // POST /driver/onboarding/documents — mark giấy tờ đã gửi, sang bước phương tiện
  if (
    segments[0] === 'driver' &&
    segments[1] === 'onboarding' &&
    segments[2] === 'documents' &&
    method === 'POST'
  ) {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const status = await loadDriverOnboarding(sb, user.id);
    if (!status.documentsComplete) {
      throw new ApiClientError(
        { message: 'Vui lòng tải lên đầy đủ các giấy tờ bắt buộc.', status: 400 },
        400,
      );
    }
    const now = new Date().toISOString();
    await sb
      .from('drivers')
      .update({
        documents_submitted_at: now,
        verification_status: status.vehicleComplete ? 'pending' : 'unsubmitted',
        updated_at: now,
      })
      .eq('id', user.id);
    return ok(await loadDriverOnboarding(sb, user.id)) as T;
  }

  // POST /driver/onboarding/vehicle
  if (
    segments[0] === 'driver' &&
    segments[1] === 'onboarding' &&
    segments[2] === 'vehicle' &&
    method === 'POST'
  ) {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const config = await loadOnboardingConfig(sb);
    const answersRaw =
      body.answers && typeof body.answers === 'object'
        ? (body.answers as Record<string, unknown>)
        : {};
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(answersRaw)) {
      answers[k] = String(v ?? '').trim();
    }
    // Legacy fields
    if (body.serviceKind) answers.service_kind = String(body.serviceKind).trim();
    if (body.makeModel) answers.make_model = String(body.makeModel).trim();
    if (body.plate) answers.plate = String(body.plate).trim().toUpperCase();
    if (body.color) answers.color = String(body.color).trim();
    if (body.photoUrl) answers.photo = String(body.photoUrl).trim();
    if (answers.plate) answers.plate = answers.plate.toUpperCase();

    const missing = config.vehicleFields.filter((f) => !answers[f.key]);
    if (missing.length) {
      throw new ApiClientError(
        {
          message: `Vui lòng điền: ${missing.map((m) => m.name).join(', ')}.`,
          status: 400,
        },
        400,
      );
    }

    const serviceKind = answers.service_kind ?? '';
    const makeModel = answers.make_model ?? answers.make ?? answers.model ?? '';
    const plate = answers.plate ?? '';
    const color = answers.color ?? '';
    const photoUrl = answers.photo ?? answers.vehicle_photo ?? '';
    const now = new Date().toISOString();
    const vehicleLabel =
      [makeModel, plate].filter(Boolean).join(' · ') || serviceKind || 'Phương tiện';
    const { error } = await sb
      .from('drivers')
      .update({
        service_kind: serviceKind || null,
        vehicle_make_model: makeModel || null,
        vehicle_plate: plate || null,
        vehicle_color: color || null,
        vehicle_photo_path: photoUrl || null,
        vehicle_answers: answers,
        vehicle_label: vehicleLabel,
        vehicle_submitted_at: now,
        verification_status: 'pending',
        is_online: false,
        updated_at: now,
      })
      .eq('id', user.id);
    if (error) {
      throw new ApiClientError({ message: error.message, status: 400 }, 400);
    }
    return ok(await loadDriverOnboarding(sb, user.id)) as T;
  }

  // GET /partner/orders
  if (segments[0] === 'partner' && segments[1] === 'orders' && !segments[2] && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    let restaurantIds: string[] = [];
    if (user?.id) {
      const { data: owned } = await sb.from('restaurants').select('id').eq('owner_id', user.id);
      restaurantIds = (owned ?? []).map((r: { id: string }) => String(r.id));
    }
    let query = sb
      .from('food_orders')
      .select(
        'id, code, rider_id, restaurant_id, driver_id, market_id, zone_id, status, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, promo_code_id, subscription_free_delivery, merged_batch_id, delivery_address, delivery_location, notes, tracking_token, estimated_delivery_at, created_at, updated_at',
      )
      .order('created_at', { ascending: false })
      .limit(50);
    if (restaurantIds.length) {
      query = query.in('restaurant_id', restaurantIds);
    }
    const { data, error } = await query;
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    const orderIds = (data ?? []).map((o: Record<string, unknown>) => String(o.id));
    const itemsByOrder = new Map<string, FoodOrderItem[]>();
    if (orderIds.length) {
      const { data: items } = await sb
        .from('food_order_items')
        .select(
          'id, order_id, menu_item_id, name, quantity, unit_price_minor, variant_id, variant_name, addon_ids, addon_names, notes, line_total_minor',
        )
        .in('order_id', orderIds);
      for (const item of items ?? []) {
        const oid = String(item.order_id);
        const list = itemsByOrder.get(oid) ?? [];
        list.push({
          id: String(item.id),
          menuItemId: String(item.menu_item_id),
          name: String(item.name),
          quantity: Number(item.quantity ?? 1),
          unitPriceMinor: Number(item.unit_price_minor ?? 0),
          variantId: (item.variant_id as string | null) ?? null,
          variantName: (item.variant_name as string | null) ?? null,
          addonIds: Array.isArray(item.addon_ids) ? item.addon_ids.map(String) : [],
          addonNames: Array.isArray(item.addon_names) ? item.addon_names.map(String) : [],
          notes: (item.notes as string | null) ?? null,
          lineTotalMinor: Number(item.line_total_minor ?? 0),
        });
        itemsByOrder.set(oid, list);
      }
    }
    const list = (data ?? []).map((row: Record<string, unknown>) =>
      mapFoodOrder(row, itemsByOrder.get(String(row.id)) ?? []),
    );
    return { data: list, meta: pageMeta(list.length) } as T;
  }

  // GET /partner/menu
  if (segments[0] === 'partner' && segments[1] === 'menu' && !segments[2] && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    let restaurantQuery = sb
      .from('restaurants')
      .select(
        'id, market_id, zone_id, name, slug, description, cover_url, logo_url, rating_avg, rating_count, eta_minutes, is_open, is_approved, address, location, currency_code, currency_symbol, currency_decimal_places',
      )
      .limit(1);
    if (user?.id) {
      restaurantQuery = restaurantQuery.eq('owner_id', user.id);
    }
    const { data: rows, error } = await restaurantQuery;
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    const row = rows?.[0];
    if (!row) {
      // No owned restaurant yet — empty shell so UI can load
      return ok({
        id: '00000000-0000-0000-0000-000000000000',
        marketId: '',
        zoneId: '',
        name: 'Chưa có quán',
        slug: 'empty',
        description: null,
        coverUrl: null,
        logoUrl: null,
        ratingAvg: 5,
        ratingCount: 0,
        etaMinutes: 30,
        isOpen: false,
        currency: currencyFromRow({ currency_code: 'VND' }),
        address: '',
        point: { lat: 10.7769, lng: 106.7009 },
        menu: [],
        categories: [],
      }) as T;
    }
    const restaurant = mapRestaurant(row as Record<string, unknown>);
    const id = restaurant.id;
    const [{ data: categories }, { data: items }] = await Promise.all([
      sb
        .from('menu_categories')
        .select('id, name, sort_order')
        .eq('restaurant_id', id)
        .order('sort_order', { ascending: true }),
      sb
        .from('menu_items')
        .select(
          'id, restaurant_id, category_id, name, description, image_url, price_minor, is_available',
        )
        .eq('restaurant_id', id)
        .order('name', { ascending: true }),
    ]);
    return ok({
      ...restaurant,
      menu: (items ?? []).map((item: Record<string, unknown>) => mapMenuItem(item)),
      categories: (categories ?? []).map((c: Record<string, unknown>) => ({
        id: String(c.id),
        name: String(c.name),
      })),
    }) as T;
  }

  // POST /rides/:id/rate — đánh giá 2 chiều (rider_to_driver | driver_to_rider)
  if (
    segments[0] === 'rides' &&
    segments[1] &&
    segments[2] === 'rate' &&
    method === 'POST' &&
    isUuid(segments[1])
  ) {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const stars = Number(body.stars ?? body.rating ?? 0);
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
      throw new ApiClientError(
        { message: 'Điểm đánh giá phải từ 1 đến 5 sao', status: 400 },
        400,
      );
    }
    const rawDir = String(body.direction ?? 'rider_to_driver');
    const direction: RideRatingDirection =
      rawDir === 'driver_to_rider' ? 'driver_to_rider' : 'rider_to_driver';
    const note =
      typeof body.note === 'string' && body.note.trim()
        ? body.note.trim().slice(0, 500)
        : null;
    const tags = Array.isArray(body.tags)
      ? (body.tags as unknown[])
          .map((t) => String(t ?? '').trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];

    try {
      await rpcSubmitRideRating(
        {
          rideId: segments[1],
          direction,
          rating: Math.round(stars),
          comment: note,
          tags,
        },
        sb,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Không gửi được đánh giá';
      const lower = msg.toLowerCase();
      const status =
        lower.includes('tiền mặt') || lower.includes('cash')
          ? 409
          : lower.includes('quyền')
            ? 403
            : lower.includes('không tìm thấy')
              ? 404
              : 400;
      throw new ApiClientError(
        {
          message: msg,
          status,
          code: status === 409 ? 'CASH_NOT_CONFIRMED' : undefined,
        },
        status,
      );
    }

    const ride = await fetchRideWithStops(sb, segments[1]);
    return ok(ride) as T;
  }

  // GET /auth/me
  if (segments[0] === 'auth' && segments[1] === 'me' && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const { data: profile } = await sb
      .from('profiles')
      .select(
        'id, role, email, phone, first_name, last_name, locale, market_id, wallet_balance_minor, created_at, updated_at',
      )
      .eq('id', user.id)
      .maybeSingle();
    if (!profile) {
      throw new ApiClientError({ message: 'Không tìm thấy hồ sơ', status: 404 }, 404);
    }
    return ok({
      id: String(profile.id),
      role: profile.role,
      email: profile.email,
      phone: String(profile.phone ?? ''),
      phoneVerified: Boolean(profile.phone),
      firstName: String(profile.first_name ?? ''),
      lastName: String(profile.last_name ?? ''),
      avatarUrl: null,
      locale: String(profile.locale ?? 'vi'),
      marketId: profile.market_id,
      walletBalanceMinor: Number(profile.wallet_balance_minor ?? 0),
      createdAt: String(profile.created_at ?? new Date().toISOString()),
      updatedAt: String(profile.updated_at ?? new Date().toISOString()),
    }) as T;
  }

  // GET /driver/documents
  if (segments[0] === 'driver' && segments[1] === 'documents' && method === 'GET') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const { data, error } = await sb
      .from('driver_documents')
      .select(
        'id, driver_id, doc_type, file_path, status, rejection_reason, expires_at, reviewed_at',
      )
      .eq('driver_id', user.id)
      .order('created_at', { ascending: true });
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    return ok((data ?? []).map(mapDriverDocumentRow)) as T;
  }

  // POST /driver/documents — JSON { type, fileUrl } (Web + native)
  if (segments[0] === 'driver' && segments[1] === 'documents' && method === 'POST') {
    const {
      data: { user },
    } = await sb.auth.getUser();
    if (!user?.id) {
      throw new ApiClientError({ message: 'Chưa đăng nhập', status: 401 }, 401);
    }
    const docType = String(body.type ?? body.doc_type ?? '').trim();
    const fileUrl = String(body.fileUrl ?? body.file_path ?? '').trim();
    if (!docType || !fileUrl) {
      throw new ApiClientError(
        { message: 'Loại giấy tờ hoặc tệp không hợp lệ.', status: 400 },
        400,
      );
    }

    // Ensure drivers row exists (Admin-provisioned accounts already have one)
    await sb.from('drivers').upsert({ id: user.id }, { onConflict: 'id' });

    const now = new Date().toISOString();
    const { data: existing } = await sb
      .from('driver_documents')
      .select('id')
      .eq('driver_id', user.id)
      .eq('doc_type', docType)
      .maybeSingle();

    if (existing?.id) {
      const { error } = await sb
        .from('driver_documents')
        .update({
          file_path: fileUrl,
          status: 'pending',
          rejection_reason: null,
          reviewed_at: null,
          updated_at: now,
        })
        .eq('id', existing.id);
      if (error) {
        throw new ApiClientError({ message: error.message, status: 400 }, 400);
      }
    } else {
      const { error } = await sb.from('driver_documents').insert({
        driver_id: user.id,
        doc_type: docType,
        file_path: fileUrl,
        status: 'pending',
        created_at: now,
        updated_at: now,
      });
      if (error) {
        throw new ApiClientError({ message: error.message, status: 400 }, 400);
      }
    }

    const { data: docs } = await sb
      .from('driver_documents')
      .select(
        'id, driver_id, doc_type, file_path, status, rejection_reason, expires_at, reviewed_at',
      )
      .eq('driver_id', user.id);
    return ok((docs ?? []).map(mapDriverDocumentRow)) as T;
  }
  if (
    segments[0] === 'partner' &&
    segments[1] === 'orders' &&
    segments[3] === 'status' &&
    method === 'POST'
  ) {
    const orderId = segments[2];
    const status = body.status;
    const { data, error } = await sb
      .from('food_orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', orderId)
      .select(
        'id, code, rider_id, restaurant_id, driver_id, market_id, zone_id, status, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, currency_code, currency_symbol, currency_decimal_places, payment_method, promo_code_id, subscription_free_delivery, merged_batch_id, delivery_address, delivery_location, notes, tracking_token, estimated_delivery_at, created_at, updated_at',
      )
      .maybeSingle();
    if (error) {
      throw new ApiClientError({ message: error.message, status: 500 }, 500);
    }
    if (!data) {
      throw new ApiClientError({ message: 'Không tìm thấy đơn', status: 404 }, 404);
    }
    return ok(mapFoodOrder(data as Record<string, unknown>, [])) as T;
  }
  if (
    segments[0] === 'partner' &&
    segments[1] === 'menu' &&
    segments[2] === 'availability' &&
    method === 'PATCH'
  ) {
    if (body.menuItemId) {
      await sb
        .from('menu_items')
        .update({ is_available: Boolean(body.isAvailable) })
        .eq('id', body.menuItemId);
    }
    return ok({ ok: true }) as T;
  }

  return null;
}

function mapVehicleType(row: Record<string, unknown>, fallbackMarketId: string): VehicleType {
  return {
    id: String(row.id),
    marketId: String(row.market_id ?? fallbackMarketId),
    name: String(row.name ?? 'Xe máy'),
    slug: String(row.slug ?? 'bike'),
    capacity: Number(row.capacity ?? 1),
    iconUrl: (row.icon_url as string | null) ?? null,
    baseFareMinor: Number(row.base_fare_minor ?? 0),
    perKmMinor: Number(row.per_km_minor ?? 0),
    perMinuteMinor: Number(row.per_minute_minor ?? 0),
    minFareMinor: Number(row.min_fare_minor ?? 0),
    supportsParcel: row.supports_parcel !== false,
    supportsIntercity: Boolean(row.supports_intercity),
    sortOrder: Number(row.sort_order ?? 0),
    isActive: row.is_active !== false,
  };
}

function mapRide(row: Record<string, unknown>, stops: RideStop[]): Ride {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    riderId: String(row.rider_id),
    driverId: row.driver_id ? String(row.driver_id) : null,
    marketId: String(row.market_id),
    vehicleTypeId: String(row.vehicle_type_id),
    status: normalizeRideStatus(String(row.status ?? 'searching')),
    pricingMode: (row.pricing_mode as Ride['pricingMode']) ?? 'fixed',
    isParcel: Boolean(row.is_parcel),
    isIntercity: Boolean(row.is_intercity),
    scheduledAt: (row.scheduled_at as string | null) ?? null,
    stops,
    distanceMeters: row.distance_meters == null ? null : Number(row.distance_meters),
    durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
    estimatedFareMinor: roundFareMinor(Number(row.estimated_fare_minor ?? 0), {
      code: String(row.currency_code ?? 'VND'),
    }),
    finalFareMinor: row.final_fare_minor == null ? null : Number(row.final_fare_minor),
    currency: currencyFromRow(row),
    paymentMethod: (row.payment_method as Ride['paymentMethod']) ?? 'cash',
    paymentStatus: (['unpaid', 'paid', 'failed', 'refunded'].includes(
      String(row.payment_status ?? ''),
    )
      ? (String(row.payment_status) as Ride['paymentStatus'])
      : 'unpaid'),
    cashConfirmedAt: (row.cash_confirmed_at as string | null) ?? null,
    promoCodeId: row.promo_code_id ? String(row.promo_code_id) : null,
    subscriptionDiscountMinor: Number(row.subscription_discount_minor ?? 0),
    otpCode: (row.otp_code as string | null) ?? null,
    otpRequired: Boolean(row.otp_required),
    trackingToken: String(row.tracking_token ?? ''),
    rating: row.rating == null ? null : Number(row.rating),
    riderRatedAt: (row.rider_rated_at as string | null) ?? null,
    driverRating: row.driver_rating == null ? null : Number(row.driver_rating),
    driverRatedAt: (row.driver_rated_at as string | null) ?? null,
    notes: (row.notes as string | null) ?? null,
    acceptedAt: (row.accepted_at as string | null) ?? null,
    arrivedAt: (row.arrived_at as string | null) ?? null,
    startedAt: (row.started_at as string | null) ?? null,
    completedAt: (row.completed_at as string | null) ?? null,
    cancelledAt: (row.cancelled_at as string | null) ?? null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapFoodOrder(row: Record<string, unknown>, items: FoodOrderItem[]): FoodOrder {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    riderId: String(row.rider_id),
    restaurantId: String(row.restaurant_id),
    driverId: row.driver_id ? String(row.driver_id) : null,
    marketId: String(row.market_id),
    zoneId: String(row.zone_id),
    status: row.status as FoodOrder['status'],
    items,
    subtotalMinor: Number(row.subtotal_minor ?? 0),
    deliveryFeeMinor: Number(row.delivery_fee_minor ?? 0),
    discountMinor: Number(row.discount_minor ?? 0),
    totalMinor: Number(row.total_minor ?? 0),
    currency: currencyFromRow(row),
    paymentMethod: (row.payment_method as FoodOrder['paymentMethod']) ?? 'cash',
    promoCodeId: row.promo_code_id ? String(row.promo_code_id) : null,
    subscriptionFreeDelivery: Boolean(row.subscription_free_delivery),
    mergedBatchId: row.merged_batch_id ? String(row.merged_batch_id) : null,
    deliveryAddress: String(row.delivery_address ?? ''),
    deliveryPoint: parsePoint(row.delivery_location),
    notes: (row.notes as string | null) ?? null,
    trackingToken: String(row.tracking_token ?? ''),
    estimatedDeliveryAt: (row.estimated_delivery_at as string | null) ?? null,
    acceptedBy:
      row.accepted_by === 'driver' || row.accepted_by === 'partner'
        ? row.accepted_by
        : null,
    partnerAcceptedAt: (row.partner_accepted_at as string | null) ?? null,
    driverAcceptedAt: (row.driver_accepted_at as string | null) ?? null,
    readyAt: (row.ready_at as string | null) ?? null,
    cancelAvailableAt: (row.cancel_available_at as string | null) ?? null,
    autoCancelAt: (row.auto_cancel_at as string | null) ?? null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

const FALLBACK_DOC_KEYS = [
  'license',
  'id_card',
  'vehicle_registration',
  'profile_photo',
] as const;

const FALLBACK_VEHICLE_KEYS = [
  'service_kind',
  'make_model',
  'plate',
  'color',
  'photo',
] as const;

function mapDriverDocumentRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    driverId: String(row.driver_id),
    type: String(row.doc_type ?? ''),
    fileUrl: String(row.file_path ?? ''),
    status: (row.status as 'pending' | 'approved' | 'rejected' | 'expired') ?? 'pending',
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    expiresAt: (row.expires_at as string | null) ?? null,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
  };
}

async function loadOnboardingConfig(sb: ReturnType<typeof getSupabase>): Promise<{
  documents: Array<{
    id: string;
    key: string;
    name: string;
    description: string;
    requiresExpiry: boolean;
    sortOrder: number;
  }>;
  vehicleFields: Array<{
    id: string;
    key: string;
    name: string;
    dataType: 'text' | 'file' | 'number' | 'date';
    sortOrder: number;
  }>;
}> {
  const { data: docSetting } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', 'driver_document_types')
    .maybeSingle();
  const { data: vehSetting } = await sb
    .from('app_settings')
    .select('value')
    .eq('key', 'driver_vehicle_requirements')
    .maybeSingle();

  const rawDocs = Array.isArray(docSetting?.value) ? (docSetting!.value as unknown[]) : [];
  const rawVeh = Array.isArray(vehSetting?.value) ? (vehSetting!.value as unknown[]) : [];

  const documents = rawDocs
    .map((item) => {
      const r = item as Record<string, unknown>;
      if (r.isActive === false) return null;
      if (r.audience && String(r.audience) !== 'driver') return null;
      const key = String(r.key ?? r.id ?? '').trim();
      const name = String(r.name ?? '').trim();
      if (!key || !name) return null;
      return {
        id: String(r.id ?? key),
        key,
        name,
        description: String(r.description ?? ''),
        requiresExpiry: Boolean(r.requiresExpiry),
        sortOrder: Number(r.sortOrder ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const vehicleFields = rawVeh
    .map((item) => {
      const r = item as Record<string, unknown>;
      if (r.isActive === false) return null;
      const key = String(r.key ?? r.id ?? '').trim();
      const name = String(r.name ?? '').trim();
      if (!key || !name) return null;
      const dataType = String(r.dataType ?? 'text') as 'text' | 'file' | 'number' | 'date';
      return {
        id: String(r.id ?? key),
        key,
        name,
        dataType: ['text', 'file', 'number', 'date'].includes(dataType) ? dataType : 'text',
        sortOrder: Number(r.sortOrder ?? 0),
      };
    })
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  return {
    documents: documents.length
      ? documents
      : FALLBACK_DOC_KEYS.map((key, i) => ({
          id: key,
          key,
          name:
            key === 'license'
              ? 'Giấy phép lái xe'
              : key === 'id_card'
                ? 'CCCD / CMND'
                : key === 'vehicle_registration'
                  ? 'Giấy đăng ký xe (Cà vẹt)'
                  : 'Ảnh chân dung',
          description: '',
          requiresExpiry: false,
          sortOrder: i + 1,
        })),
    vehicleFields: vehicleFields.length
      ? vehicleFields
      : FALLBACK_VEHICLE_KEYS.map((key, i) => ({
          id: key,
          key,
          name:
            key === 'service_kind'
              ? 'Loại dịch vụ'
              : key === 'make_model'
                ? 'Hãng & dòng xe'
                : key === 'plate'
                  ? 'Biển số xe'
                  : key === 'color'
                    ? 'Màu sắc xe'
                    : 'Hình ảnh phương tiện',
          dataType: (key === 'photo' ? 'file' : 'text') as 'text' | 'file',
          sortOrder: i + 1,
        })),
  };
}

async function loadDriverOnboarding(
  sb: ReturnType<typeof getSupabase>,
  driverId: string,
): Promise<{
  verificationStatus: 'unsubmitted' | 'pending' | 'approved' | 'rejected';
  documentsComplete: boolean;
  vehicleComplete: boolean;
  documentsSubmittedAt: string | null;
  vehicleSubmittedAt: string | null;
  vehicle: {
    serviceKind: string;
    makeModel: string;
    plate: string;
    color: string;
    photoUrl: string | null;
  } | null;
  canGoOnline: boolean;
  onboardingSubmitted: boolean;
  isOnline: boolean;
}> {
  const config = await loadOnboardingConfig(sb);
  const requiredDocKeys = config.documents.map((d) => d.key);
  const requiredVehicleKeys = config.vehicleFields.map((f) => f.key);

  const { data: drv, error: drvError } = await sb
    .from('drivers')
    .select(
      'verification_status, documents_submitted_at, vehicle_submitted_at, service_kind, vehicle_make_model, vehicle_plate, vehicle_color, vehicle_photo_path, vehicle_answers, is_online',
    )
    .eq('id', driverId)
    .maybeSingle();

  // Không map lỗi RLS/mạng thành «chưa nộp hồ sơ» (tránh ép Cập nhật hồ sơ giả)
  if (drvError) {
    throw new ApiClientError(
      { message: drvError.message || 'Không tải được hồ sơ tài xế', status: 500 },
      500,
    );
  }

  const { data: docs, error: docsError } = await sb
    .from('driver_documents')
    .select('doc_type')
    .eq('driver_id', driverId);

  if (docsError) {
    throw new ApiClientError(
      { message: docsError.message || 'Không tải được giấy tờ tài xế', status: 500 },
      500,
    );
  }

  const have = new Set((docs ?? []).map((d) => String((d as { doc_type: string }).doc_type)));
  const documentsComplete =
    requiredDocKeys.length === 0
      ? Boolean((drv as { documents_submitted_at?: string | null } | null)?.documents_submitted_at)
      : requiredDocKeys.every((t) => have.has(t));

  const row = drv as {
    verification_status?: string;
    documents_submitted_at?: string | null;
    vehicle_submitted_at?: string | null;
    service_kind?: string | null;
    vehicle_make_model?: string | null;
    vehicle_plate?: string | null;
    vehicle_color?: string | null;
    vehicle_photo_path?: string | null;
    vehicle_answers?: Record<string, string> | null;
    is_online?: boolean | null;
  } | null;

  const answers: Record<string, string> = {
    ...(row?.vehicle_answers ?? {}),
  };
  if (row?.service_kind) answers.service_kind = row.service_kind;
  if (row?.vehicle_make_model) answers.make_model = row.vehicle_make_model;
  if (row?.vehicle_plate) answers.plate = row.vehicle_plate;
  if (row?.vehicle_color) answers.color = row.vehicle_color;
  if (row?.vehicle_photo_path) answers.photo = row.vehicle_photo_path;

  const vehicleComplete =
    requiredVehicleKeys.length === 0
      ? Boolean(row?.vehicle_submitted_at)
      : requiredVehicleKeys.every((k) => Boolean(answers[k]?.trim()));

  const verificationStatus = (row?.verification_status ??
    'unsubmitted') as 'unsubmitted' | 'pending' | 'approved' | 'rejected';

  const onboardingSubmitted = Boolean(
    row?.documents_submitted_at && row?.vehicle_submitted_at,
  );

  return {
    verificationStatus,
    documentsComplete,
    vehicleComplete,
    documentsSubmittedAt: row?.documents_submitted_at ?? null,
    vehicleSubmittedAt: row?.vehicle_submitted_at ?? null,
    vehicle: vehicleComplete
      ? {
          serviceKind: answers.service_kind ?? '',
          makeModel: answers.make_model ?? '',
          plate: answers.plate ?? '',
          color: answers.color ?? '',
          photoUrl: answers.photo ?? null,
        }
      : null,
    canGoOnline: verificationStatus === 'approved',
    onboardingSubmitted,
    isOnline: Boolean(row?.is_online),
  };
}
