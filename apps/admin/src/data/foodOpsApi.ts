import { getMockStore, getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { pointToEwkt } from '../lib/geo';
import { kvLoad, kvSave } from '../lib/localKvStore';
import type { FoodOrderStatus, Restaurant } from '@ridefood/types';
import {
  loadMerchants,
  loadOrders,
  setMerchantFlags,
  type AdminMerchantRow,
  type AdminOrderRow,
} from './adminApi';
import { getFoodRegion, loadFoodRegions } from './foodCatalogApi';
import { maskEmail, maskPhone } from './ridersApi';
import { loadRegions, saveRegion } from './regionsApi';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function slugifyName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return base || `quan-${Date.now()}`;
}

function publicMediaUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (value.startsWith('http://') || value.startsWith('https://')) return value;
  // data: URLs are too large for Postgres text rows — keep them in local extras only
  return null;
}

function parseLocation(raw: unknown): { lat: number; lng: number } {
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

export type RestaurantReviewStatus = 'awaiting' | 'approved' | 'rejected';

export interface AdminFoodOrder extends AdminOrderRow {
  riderPhone: string | null;
  driverName: string | null;
  paid: boolean;
}

export interface AdminRestaurant extends AdminMerchantRow {
  description: string | null;
  phone: string;
  email: string | null;
  ownerName: string;
  ownerEmail: string | null;
  regionId: string | null;
  regionName: string | null;
  orderCount: number;
  ratingCount: number;
  logoUrl: string | null;
  coverUrl: string | null;
  reviewStatus: RestaurantReviewStatus;
  createdAt: string;
  lat: number;
  lng: number;
  prepMinutes: number;
  minOrderMinor: number;
  categories: string[];
  hours: DayHours[];
  phonePrefix: string;
}

export interface DayHours {
  day: string;
  open: string;
  close: string;
}

export interface RestaurantInput {
  name: string;
  regionId: string;
  description: string;
  address: string;
  phonePrefix: string;
  phone: string;
  email: string;
  lat: number;
  lng: number;
  prepMinutes: number;
  minOrderMinor: number;
  reviewStatus: RestaurantReviewStatus;
  isActive: boolean;
  categories: string[];
  hours: DayHours[];
  logoDataUrl: string | null;
  coverDataUrl: string | null;
  /** Mật khẩu đăng nhập apps/partner (khi tạo mới quán ăn). */
  password?: string;
  confirmPassword?: string;
}

export const WEEK_DAYS: string[] = [
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
  'Chủ Nhật',
];

export function emptyHours(): DayHours[] {
  return WEEK_DAYS.map((day) => ({ day, open: '', close: '' }));
}

export const REVIEW_STATUS_LABELS: Record<RestaurantReviewStatus, string> = {
  awaiting: 'Chờ duyệt',
  approved: 'Đã duyệt',
  rejected: 'Từ chối',
};

interface RestaurantExtra {
  phone: string;
  email: string | null;
  ownerName: string;
  ownerEmail: string | null;
  regionId: string | null;
  reviewStatus: RestaurantReviewStatus;
  createdAt: string;
  prepMinutes: number;
  minOrderMinor: number;
  categories: string[];
  hours: DayHours[];
  phonePrefix: string;
  logoDataUrl: string | null;
  coverDataUrl: string | null;
}

const extras = new Map<string, RestaurantExtra>();
const EXTRAS_KV_KEY = 'restaurant-extras';
const RESTAURANT_CATEGORIES_SETTING_KEY = 'admin_restaurant_categories';
let demoSeeded = false;
let extrasHydrated = false;

async function loadLiveRestaurantCategoryMap(): Promise<Record<string, string[]>> {
  if (isSupabaseMockMode()) return {};
  try {
    const sb = getSupabase() as any;
    const { data, error } = await sb
      .from('app_settings')
      .select('value')
      .eq('key', RESTAURANT_CATEGORIES_SETTING_KEY)
      .maybeSingle();
    if (error || !data?.value || typeof data.value !== 'object') return {};
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(data.value as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        out[k] = v.map((item) => String(item)).filter(Boolean);
      }
    }
    return out;
  } catch {
    return {};
  }
}

async function saveLiveRestaurantCategories(
  restaurantId: string,
  categories: string[],
): Promise<void> {
  if (isSupabaseMockMode()) return;
  try {
    const sb = getSupabase() as any;
    const current = await loadLiveRestaurantCategoryMap();
    const next = { ...current, [restaurantId]: [...categories] };
    await sb.from('app_settings').upsert(
      {
        key: RESTAURANT_CATEGORIES_SETTING_KEY,
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );
  } catch (e) {
    console.warn('[restaurants] saveLiveRestaurantCategories', e);
  }
}

function hydrateExtrasFromKv(): void {
  if (extrasHydrated) return;
  extrasHydrated = true;
  const raw = kvLoad<Record<string, RestaurantExtra>>(EXTRAS_KV_KEY, {});
  for (const [id, extra] of Object.entries(raw)) {
    if (!extras.has(id)) extras.set(id, extra);
  }
}

function persistExtras(): void {
  const obj: Record<string, RestaurantExtra> = {};
  extras.forEach((v, k) => {
    obj[k] = v;
  });
  kvSave(EXTRAS_KV_KEY, obj);
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function restaurantInitials(name: string): string {
  return initials(name);
}

export { maskEmail, maskPhone };

function defaultExtra(r: Restaurant, idx: number, regionId: string | null): RestaurantExtra {
  const awaiting = idx % 4 === 1;
  return {
    phone: `090${String(1000000 + idx).slice(0, 7)}`,
    email: `quan${idx}@mail.vn`,
    ownerName: ['Nguyễn Văn A', 'Trần Thị B', 'Lê Minh C', 'Phạm Đức D'][idx % 4]!,
    ownerEmail: `chu${idx}@mail.vn`,
    regionId,
    reviewStatus: awaiting ? 'awaiting' : 'approved',
    createdAt: new Date(Date.now() - (idx + 5) * 86400_000 * 3).toISOString(),
    prepMinutes: r.etaMinutes || 25,
    minOrderMinor: 30_000,
    categories: ['Món Việt', 'Đồ ăn nhanh'].slice(0, 1 + (idx % 2)),
    hours: emptyHours().map((h, i) =>
      i < 5 ? { ...h, open: '08:00', close: '22:00' } : h,
    ),
    phonePrefix: '',
    logoDataUrl: r.logoUrl,
    coverDataUrl: r.coverUrl,
  };
}

function seedDemoRestaurants(): void {
  if (demoSeeded || !isSupabaseMockMode()) return;
  demoSeeded = true;
  const store = getMockStore();
  const zoneId = store.zones[0]?.id ?? 'zone-q1-001';
  const marketId = store.markets[0]?.id ?? 'mkt-hcm-001';
  const names = [
    'Pizza Nhà',
    'Cơm Tấm Sài Gòn',
    'Bánh Mì Huỳnh Hoa',
    'Sushi Tokyo',
    'Gà Rán Vàng',
    'Bún Bò Huế 79',
    'Lẩu Thái Lan',
    'Hải Sản Biển Đông',
    'Chè Khúc Bạch',
    'Salad & Juice',
    'Burger Street',
    'Mì Quảng Đà Nẵng',
    'Dimsum Hong Kong',
    'Phở Gà Ta',
    'Kem Gelato',
    'Trà Sữa Koi',
    'Bò Né 3 Ngon',
    'Pasta Roma',
    'Cơm Niêu',
    'Ốc Đêm',
    'Bánh Cuốn Nóng',
    'Nem Nướng Nha Trang',
    'Cà Phê Vườn',
    'Quán Chay An Lạc',
    'Kebab Thổ Nhĩ Kỳ',
    'Taco Mexico',
    'Cơm Gà Xối Mỡ',
    'Hủ Tiếu Nam Vang',
    'Bánh Xèo Miền Tây',
    'Súp Cua',
  ];
  const existing = new Set(store.restaurants.map((r) => r.id));
  names.forEach((name, i) => {
    const id = `rst-demo-${String(i + 1).padStart(3, '0')}`;
    if (existing.has(id)) return;
    const r: Restaurant = {
      id,
      marketId,
      zoneId,
      name,
      slug: name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      description: `${name} · giao nhanh nội thành`,
      coverUrl: null,
      logoUrl: null,
      ratingAvg: Number((3.8 + (i % 12) * 0.1).toFixed(1)),
      ratingCount: 20 + i * 7,
      etaMinutes: 20 + (i % 20),
      isOpen: i % 7 !== 0,
      currency: store.markets[0]?.currency ?? {
        code: 'VND',
        symbol: '₫',
        decimalPlaces: 0,
        name: 'Vietnamese Dong',
      },
      address: `${10 + i} Nguyễn Trãi, TP.HCM`,
      point: { lat: 10.76 + i * 0.001, lng: 106.68 + i * 0.001 },
    };
    store.restaurants.push(r);
  });
}

export async function loadAdminFoodOrders(): Promise<AdminFoodOrder[]> {
  const store = isSupabaseMockMode() ? getMockStore() : null;
  const base = await loadOrders();
  return base
    .map((o) => {
      const rider = store?.users.find((u) => u.id === o.riderId);
      const driver = o.driverId
        ? store?.users.find((u) => u.id === o.driverId)
        : null;
      return {
        ...o,
        riderPhone: rider?.phone ?? null,
        driverName: driver
          ? `${driver.lastName} ${driver.firstName}`.trim()
          : null,
        paid: o.paymentMethod !== 'cash',
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function setFoodOrderStatus(
  orderId: string,
  status: FoodOrderStatus,
): Promise<void> {
  assertAdminWritable('cập nhật đơn đồ ăn');
  if (!isSupabaseMockMode()) {
    throw new Error(
      'Chưa có bảng đơn đồ ăn trên Supabase để cập nhật. Dùng chế độ mock hoặc kết nối RPC đơn hàng.',
    );
  }
  const store = getMockStore();
  const idx = store.orders.findIndex((o) => o.id === orderId);
  if (idx < 0) throw new Error('Không tìm thấy đơn hàng.');
  store.orders[idx] = {
    ...store.orders[idx]!,
    status,
    updatedAt: new Date().toISOString(),
  };
}

export async function loadAdminRestaurants(): Promise<AdminRestaurant[]> {
  hydrateExtrasFromKv();
  seedDemoRestaurants();
  const [merchants, regions] = await Promise.all([loadMerchants(), loadFoodRegions()]);
  const store = isSupabaseMockMode() ? getMockStore() : null;
  const regionByZone = new Map(
    (store?.zones ?? []).map((z) => {
      return [z.id, z.name] as const;
    }),
  );
  for (const r of regions) regionByZone.set(r.id, r.name);
  const defaultRegion = regions.find((r) => r.isActive)?.id ?? regions[0]?.id ?? null;

  let liveRows = new Map<string, Record<string, unknown>>();
  let liveCategoryMap: Record<string, string[]> = {};
  if (!isSupabaseMockMode()) {
    try {
      const sb = getSupabase() as any;
      const [{ data }, catMap] = await Promise.all([
        sb
          .from('restaurants')
          .select(
            'id, name, description, address, zone_id, market_id, eta_minutes, logo_url, cover_url, rating_count, is_open, is_approved, location, created_at',
          )
          .limit(200),
        loadLiveRestaurantCategoryMap(),
      ]);
      liveCategoryMap = catMap;
      for (const row of data ?? []) {
        liveRows.set(String(row.id), row as Record<string, unknown>);
      }
    } catch (e) {
      console.warn('[restaurants] enrich', e);
    }
  }

  return merchants
    .map((m, idx) => {
      const raw = store?.restaurants.find((r) => r.id === m.id);
      const live = liveRows.get(m.id);
      let meta = extras.get(m.id);
      if (!meta) {
        const zoneId = live ? String(live.zone_id ?? '') : raw?.zoneId ?? defaultRegion;
        meta = defaultExtra(
          raw ??
            ({
              id: m.id,
              marketId: live ? String(live.market_id ?? '') : '',
              zoneId: zoneId || '',
              name: m.name,
              slug: m.name,
              description: live ? (live.description as string | null) : null,
              coverUrl: live ? (live.cover_url as string | null) : null,
              logoUrl: live ? (live.logo_url as string | null) : null,
              ratingAvg: m.ratingAvg,
              ratingCount: live ? Number(live.rating_count ?? 0) : 0,
              etaMinutes: live ? Number(live.eta_minutes ?? 25) : 25,
              isOpen: m.isOpen,
              currency: {
                code: 'VND',
                symbol: '₫',
                decimalPlaces: 0,
                name: 'VND',
              },
              address: m.address,
              point: live ? parseLocation(live.location) : { lat: 10.77, lng: 106.7 },
            } as Restaurant),
          idx,
          zoneId || defaultRegion,
        );
        if (!m.isApproved) meta.reviewStatus = 'awaiting';
        if (live?.created_at) meta.createdAt = String(live.created_at);
        if (live) {
          meta.phone = extras.get(m.id)?.phone ?? '';
          meta.email = extras.get(m.id)?.email ?? null;
          meta.ownerName = extras.get(m.id)?.ownerName ?? 'Chủ quán';
          meta.reviewStatus = m.isApproved ? 'approved' : 'awaiting';
          meta.prepMinutes = Number(live.eta_minutes ?? 25);
          meta.logoDataUrl = (live.logo_url as string | null) ?? null;
          meta.coverDataUrl = (live.cover_url as string | null) ?? null;
          meta.regionId = zoneId || defaultRegion;
        }
        extras.set(m.id, meta);
      } else if (live) {
        meta.regionId = meta.regionId || String(live.zone_id ?? '') || defaultRegion;
        meta.reviewStatus = m.isApproved
          ? 'approved'
          : meta.reviewStatus === 'rejected'
            ? 'rejected'
            : 'awaiting';
        meta.prepMinutes = meta.prepMinutes || Number(live.eta_minutes ?? 25);
      }
      if (liveCategoryMap[m.id]) {
        meta.categories = [...liveCategoryMap[m.id]!];
      }
      const orderCount =
        store?.orders.filter((o) => o.restaurantId === m.id).length ?? 0;
      const point = live
        ? parseLocation(live.location)
        : { lat: raw?.point.lat ?? 10.7769, lng: raw?.point.lng ?? 106.7009 };
      const regionName =
        (meta.regionId && regions.find((r) => r.id === meta!.regionId)?.name) ||
        (meta.regionId ? regionByZone.get(meta.regionId) : null) ||
        (raw ? regionByZone.get(raw.zoneId) : null) ||
        null;
      return {
        ...m,
        description:
          (live?.description as string | null | undefined) ?? raw?.description ?? null,
        phone: meta.phone,
        email: meta.email,
        ownerName: meta.ownerName,
        ownerEmail: meta.ownerEmail,
        regionId: meta.regionId,
        regionName,
        orderCount,
        ratingCount: live ? Number(live.rating_count ?? 0) : (raw?.ratingCount ?? 0),
        logoUrl: meta.logoDataUrl ?? (live?.logo_url as string | null) ?? raw?.logoUrl ?? null,
        coverUrl:
          meta.coverDataUrl ?? (live?.cover_url as string | null) ?? raw?.coverUrl ?? null,
        reviewStatus: meta.reviewStatus,
        createdAt: meta.createdAt,
        lat: point.lat,
        lng: point.lng,
        prepMinutes: meta.prepMinutes,
        minOrderMinor: meta.minOrderMinor,
        categories: meta.categories,
        hours: meta.hours,
        phonePrefix: meta.phonePrefix,
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function getAdminRestaurant(id: string): Promise<AdminRestaurant | null> {
  const all = await loadAdminRestaurants();
  return all.find((r) => r.id === id) ?? null;
}

async function resolveZoneId(regionId: string): Promise<{
  id: string;
  market_id: string;
  currency_code: string;
  currency_symbol: string;
  currency_decimal_places: number;
}> {
  if (!regionId) throw new Error('Vui lòng chọn khu vực giao đồ ăn.');
  const sb = getSupabase() as any;

  if (isUuid(regionId)) {
    const { data, error } = await sb
      .from('delivery_zones')
      .select('id, market_id, currency_code, currency_symbol, currency_decimal_places')
      .eq('id', regionId)
      .maybeSingle();
    if (error) throw new Error(`Không đọc được khu vực: ${error.message}`);
    if (data) {
      return {
        id: String(data.id),
        market_id: String(data.market_id),
        currency_code: String(data.currency_code ?? 'VND'),
        currency_symbol: String(data.currency_symbol ?? '₫'),
        currency_decimal_places: Number(data.currency_decimal_places ?? 0),
      };
    }
  }

  const food = await getFoodRegion(regionId);
  if (food) {
    const zones = await loadRegions();
    const byName = zones.find(
      (z) => z.name.toLowerCase() === food.name.toLowerCase() && isUuid(z.id),
    );
    if (byName) {
      const { data } = await sb
        .from('delivery_zones')
        .select('id, market_id, currency_code, currency_symbol, currency_decimal_places')
        .eq('id', byName.id)
        .maybeSingle();
      if (data) {
        return {
          id: String(data.id),
          market_id: String(data.market_id),
          currency_code: String(data.currency_code ?? 'VND'),
          currency_symbol: String(data.currency_symbol ?? '₫'),
          currency_decimal_places: Number(data.currency_decimal_places ?? 0),
        };
      }
    }

    const polygon =
      food.polygon.length >= 3
        ? food.polygon
        : [
            { lat: 10.76, lng: 106.68 },
            { lat: 10.76, lng: 106.72 },
            { lat: 10.8, lng: 106.72 },
            { lat: 10.8, lng: 106.68 },
          ];
    const saved = await saveRegion(
      {
        name: food.name,
        marketId: food.marketId,
        distanceUnit: food.distanceUnit,
        timezone: food.timezone,
        isActive: food.isActive,
        taxPercent: 0,
        polygon,
      },
      isUuid(food.id) ? food.id : null,
    );
    if (!isUuid(saved.id)) {
      throw new Error(
        'Chưa ghi được khu vực lên Supabase. Thêm vùng tại «Khu vực giao đồ ăn» rồi chọn lại.',
      );
    }
    return {
      id: saved.id,
      market_id: saved.marketId,
      currency_code: saved.currencyCode,
      currency_symbol: saved.currencySymbol,
      currency_decimal_places: saved.currencyCode === 'VND' ? 0 : 2,
    };
  }

  throw new Error(
    'Khu vực chưa có trên Supabase. Thêm tại «Khu vực giao đồ ăn» hoặc «Vùng hoạt động» rồi chọn lại.',
  );
}

function buildExtra(
  input: RestaurantInput,
  phone: string,
  prev?: RestaurantExtra,
  now = new Date().toISOString(),
): RestaurantExtra {
  return {
    phone,
    email: input.email.trim() || null,
    ownerName: prev?.ownerName ?? 'Chủ quán',
    ownerEmail: input.email.trim() || null,
    regionId: input.regionId || null,
    reviewStatus: input.reviewStatus,
    createdAt: prev?.createdAt ?? now,
    prepMinutes: input.prepMinutes,
    minOrderMinor: input.minOrderMinor,
    categories: [...input.categories],
    hours: input.hours.map((h) => ({ ...h })),
    phonePrefix: input.phonePrefix,
    logoDataUrl: input.logoDataUrl,
    coverDataUrl: input.coverDataUrl,
  };
}

async function saveRestaurantLive(
  input: RestaurantInput,
  editId?: string | null,
): Promise<AdminRestaurant> {
  hydrateExtrasFromKv();
  const name = input.name.trim();
  const sb = getSupabase() as any;
  const {
    data: { user },
    error: authError,
  } = await sb.auth.getUser();
  if (authError || !user?.id) {
    throw new Error('Phiên đăng nhập hết hạn. Đăng nhập lại để lưu quán.');
  }

  const zone = await resolveZoneId(input.regionId);
  const now = new Date().toISOString();
  const { normalizeVnPhone, provisionPartnerAccount } = await import('@ridefood/supabase');
  const phone = input.phone.trim() ? normalizeVnPhone(input.phone) : '';
  const slug = `${slugifyName(name)}-${Date.now().toString(36)}`;

  let ownerId = user.id;
  if (!editId) {
    const passwordTrimmed = input.password?.trim() ?? '';
    if (!passwordTrimmed || passwordTrimmed.length < 6) {
      throw new Error('Vui lòng nhập mật khẩu tối thiểu 6 ký tự cho tài khoản quán.');
    }
    if (
      input.confirmPassword !== undefined &&
      passwordTrimmed !== input.confirmPassword.trim()
    ) {
      throw new Error('Mật khẩu xác nhận không khớp.');
    }
    if (!phone) {
      throw new Error('Vui lòng nhập số điện thoại để tạo tài khoản đăng nhập cho quán.');
    }
    const provisioned = await provisionPartnerAccount({
      phone,
      password: passwordTrimmed,
      fullName: name,
      email: input.email.trim() || null,
      marketId: zone.market_id,
    });
    ownerId = provisioned.userId;
  }

  const payload = {
    owner_id: ownerId,
    market_id: zone.market_id,
    zone_id: zone.id,
    name,
    slug: editId ? undefined : slug,
    description: input.description.trim() || null,
    address: input.address.trim() || '—',
    location: pointToEwkt({
      lat: input.lat || 10.7769,
      lng: input.lng || 106.7009,
    }),
    eta_minutes: input.prepMinutes || 25,
    is_open: input.isActive,
    is_approved: input.reviewStatus === 'approved',
    logo_url: publicMediaUrl(input.logoDataUrl),
    cover_url: publicMediaUrl(input.coverDataUrl),
    currency_code: zone.currency_code,
    currency_symbol: zone.currency_symbol,
    currency_decimal_places: zone.currency_decimal_places,
  };

  let id = editId && isUuid(editId) ? editId : null;

  if (id) {
    const updatePayload = {
      market_id: payload.market_id,
      zone_id: payload.zone_id,
      name: payload.name,
      description: payload.description,
      address: payload.address,
      location: payload.location,
      eta_minutes: payload.eta_minutes,
      is_open: payload.is_open,
      is_approved: payload.is_approved,
      logo_url: payload.logo_url,
      cover_url: payload.cover_url,
      currency_code: payload.currency_code,
      currency_symbol: payload.currency_symbol,
      currency_decimal_places: payload.currency_decimal_places,
    };
    const { error } = await sb.from('restaurants').update(updatePayload).eq('id', id);
    if (error) throw new Error(`Không cập nhật quán: ${error.message}`);
  } else {
    const { data, error } = await sb
      .from('restaurants')
      .insert({ ...payload, slug })
      .select('id')
      .single();
    if (error || !data?.id) {
      throw new Error(
        error?.message
          ? `Không tạo quán: ${error.message}`
          : 'Không tạo được quán trên Supabase.',
      );
    }
    id = String(data.id);
  }

  extras.set(id!, buildExtra(input, phone, extras.get(id!), now));
  persistExtras();
  await saveLiveRestaurantCategories(id!, input.categories);
  return (await getAdminRestaurant(id!))!;
}

export async function saveRestaurant(
  input: RestaurantInput,
  editId?: string | null,
): Promise<AdminRestaurant> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên quán.');
  if (!input.regionId) throw new Error('Vui lòng chọn khu vực giao đồ ăn.');
  assertAdminWritable('lưu quán ăn');

  if (!isSupabaseMockMode()) {
    return saveRestaurantLive(input, editId);
  }

  const store = getMockStore();
  const now = new Date().toISOString();
  const marketId = store.markets[0]?.id ?? 'mkt-hcm-001';
  const zoneId = input.regionId || store.zones[0]?.id || 'zone-q1-001';
  const { normalizeVnPhone } = await import('@ridefood/supabase');
  const phone = input.phone.trim() ? normalizeVnPhone(input.phone) : '';

  if (editId) {
    const idx = store.restaurants.findIndex((r) => r.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy quán ăn.');
    const prev = store.restaurants[idx]!;
    store.restaurants[idx] = {
      ...prev,
      name,
      description: input.description.trim() || null,
      address: input.address.trim(),
      point: { lat: input.lat, lng: input.lng },
      etaMinutes: input.prepMinutes,
      isOpen: input.isActive,
      zoneId,
      logoUrl: input.logoDataUrl ?? prev.logoUrl,
      coverUrl: input.coverDataUrl ?? prev.coverUrl,
    };
    extras.set(editId, buildExtra(input, phone, extras.get(editId), now));
    persistExtras();
    await setMerchantFlags(editId, {
      isOpen: input.isActive,
      isApproved: input.reviewStatus === 'approved',
    });
    return (await getAdminRestaurant(editId))!;
  }

  const id = `rst-${Date.now()}`;
  store.restaurants.push({
    id,
    marketId,
    zoneId,
    name,
    slug: slugifyName(name),
    description: input.description.trim() || null,
    coverUrl: input.coverDataUrl,
    logoUrl: input.logoDataUrl,
    ratingAvg: 0,
    ratingCount: 0,
    etaMinutes: input.prepMinutes,
    isOpen: input.isActive,
    currency: store.markets[0]?.currency ?? {
      code: 'VND',
      symbol: '₫',
      decimalPlaces: 0,
      name: 'Vietnamese Dong',
    },
    address: input.address.trim() || '—',
    point: { lat: input.lat || 10.7769, lng: input.lng || 106.7009 },
  });
  extras.set(id, buildExtra(input, phone, undefined, now));
  persistExtras();
  await setMerchantFlags(id, {
    isOpen: input.isActive,
    isApproved: input.reviewStatus === 'approved',
  });
  return (await getAdminRestaurant(id))!;
}

export async function deleteRestaurant(id: string): Promise<void> {
  assertAdminWritable('xóa quán ăn');
  if (!isSupabaseMockMode()) {
    const { error } = await (getSupabase() as any).from('restaurants').delete().eq('id', id);
    if (error) throw new Error(`Không xóa được quán: ${error.message}`);
    extras.delete(id);
    persistExtras();
    return;
  }
  const store = getMockStore();
  store.restaurants = store.restaurants.filter((r) => r.id !== id);
  extras.delete(id);
  persistExtras();
}

export function fileToDataUrl(file: File, maxBytes = 3 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Tệp vượt quá ${Math.round(maxBytes / 1024)} KB.`));
      return;
    }
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp ảnh.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp.'));
    reader.readAsDataURL(file);
  });
}

export function foodOrderStatusVi(status: FoodOrderStatus | string): string {
  switch (status) {
    case 'pending':
      return 'Chờ xử lý';
    case 'accepted':
      return 'Chờ quán xác nhận';
    case 'preparing':
    case 'ready':
      return 'Đang chuẩn bị';
    case 'picked_up':
      return 'Đang giao';
    case 'delivered':
      return 'Đã giao';
    case 'cancelled':
      return 'Đã hủy';
    case 'refunded':
      return 'Hoàn tiền';
    default:
      return status;
  }
}
