import { getSupabase, isSupabaseMockMode, rpcPartnerCreateStorePromo } from '@ridefood/supabase';

export interface OpeningDay {
  key: string;
  label: string;
  enabled: boolean;
  open: string;
  close: string;
}

export const DEFAULT_OPENING_HOURS: OpeningDay[] = [
  { key: 'mon', label: 'Thứ Hai', enabled: true, open: '06:00', close: '22:00' },
  { key: 'tue', label: 'Thứ Ba', enabled: true, open: '06:00', close: '22:00' },
  { key: 'wed', label: 'Thứ Tư', enabled: true, open: '06:00', close: '22:00' },
  { key: 'thu', label: 'Thứ Năm', enabled: true, open: '06:00', close: '22:00' },
  { key: 'fri', label: 'Thứ Sáu', enabled: true, open: '06:00', close: '22:00' },
  { key: 'sat', label: 'Thứ Bảy', enabled: true, open: '06:00', close: '22:00' },
  { key: 'sun', label: 'Chủ Nhật', enabled: true, open: '06:00', close: '22:00' },
];

export interface AdminFoodCategoryOption {
  id: string;
  name: string;
  sortOrder: number;
}

/**
 * Tải danh sách Danh mục món toàn hệ thống do Admin quản lý (`public.food_categories`).
 * Tách biệt hoàn toàn với Nhóm thực đơn riêng của từng quán (`public.menu_categories`).
 */
export async function loadAdminFoodCategories(): Promise<AdminFoodCategoryOption[]> {
  if (isSupabaseMockMode()) return [];
  const sb = getSupabase() as any;
  const { data, error } = await sb
    .from('food_categories')
    .select('id, name, sort_order')
    .eq('is_active', true)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });
  if (error) {
    throw new Error(`Không tải được danh mục món: ${error.message}`);
  }
  return ((data ?? []) as Array<{ id: string; name: string; sort_order: number }>).map(
    (r) => ({
      id: String(r.id),
      name: String(r.name ?? '').trim(),
      sortOrder: Number(r.sort_order ?? 0),
    }),
  );
}

export interface PartnerStoreMeta {
  ownerName: string;
  cuisines: string[];
  openingHours: OpeningDay[];
  deliveryRadiusKm: number;
  documentsStatus: 'approved' | 'pending' | 'none';
  bankSummary: string | null;
}

export interface PartnerRestaurant {
  id: string;
  ownerId: string;
  marketId: string;
  zoneId: string;
  name: string;
  description: string | null;
  address: string;
  lat: number;
  lng: number;
  logoUrl: string | null;
  coverUrl: string | null;
  isOpen: boolean;
  isApproved: boolean;
  etaMinutes: number;
  ratingAvg: number;
  ratingCount: number;
  /** Gói đối tác: mac_dinh | co_ban | tieu_chuan | cao_cap */
  partnerPlanTier: 'mac_dinh' | 'co_ban' | 'tieu_chuan' | 'cao_cap';
  partnerPlanStatus: 'mac_dinh' | 'pending_approval' | 'active' | 'expired' | 'rejected';
  partnerPlanRegisteredAt: string | null;
  partnerPlanExpiresAt: string | null;
  partnerPlanVoucherMinor: number;
  meta: PartnerStoreMeta;
}

export type PartnerMembershipTier = 'co_ban' | 'tieu_chuan' | 'cao_cap';

export interface PartnerMembershipPackage {
  tier: PartnerMembershipTier;
  name: string;
  priceMinor: number;
  voucherMinor: number;
  rank: 1 | 2 | 3;
  perks: string[];
}

export const PARTNER_MEMBERSHIP_PACKAGES: PartnerMembershipPackage[] = [
  {
    tier: 'co_ban',
    name: 'Gói Cơ bản',
    priceMinor: 50_000,
    voucherMinor: 50_000,
    rank: 3,
    perks: [
      'Bật nút Nhận đơn sau 2 phút nếu chưa có tài xế',
      'Luồng Hàng chờ → Đã xong',
      'Vị trí thứ 3 trong Gợi ý trên ứng dụng khách',
      'Nhận voucher giảm giá tổng 50.000đ',
    ],
  },
  {
    tier: 'tieu_chuan',
    name: 'Gói Tiêu chuẩn',
    priceMinor: 100_000,
    voucherMinor: 100_000,
    rank: 2,
    perks: [
      'Bật nút Nhận đơn sau 2 phút nếu chưa có tài xế',
      'Luồng Hàng chờ → Đã xong',
      'Vị trí thứ 2 trong Gợi ý trên ứng dụng khách',
      'Nhận voucher giảm giá tổng 100.000đ',
    ],
  },
  {
    tier: 'cao_cap',
    name: 'Gói Cao cấp',
    priceMinor: 150_000,
    voucherMinor: 150_000,
    rank: 1,
    perks: [
      'Bật nút Nhận đơn sau 2 phút nếu chưa có tài xế',
      'Luồng Hàng chờ → Đã xong',
      'Vị trí thứ 1 trong Gợi ý trên ứng dụng khách',
      'Nhận voucher giảm giá tổng 150.000đ',
    ],
  },
];

export function normalizePartnerPlanTier(
  raw: unknown,
): PartnerRestaurant['partnerPlanTier'] {
  const t = String(raw ?? 'mac_dinh');
  if (t === 'vip_pro') return 'cao_cap';
  if (t === 'co_ban' || t === 'tieu_chuan' || t === 'cao_cap') return t;
  return 'mac_dinh';
}

export function normalizePartnerPlanStatus(
  raw: unknown,
): PartnerRestaurant['partnerPlanStatus'] {
  const s = String(raw ?? 'mac_dinh');
  if (
    s === 'pending_approval' ||
    s === 'active' ||
    s === 'expired' ||
    s === 'rejected' ||
    s === 'mac_dinh'
  ) {
    return s;
  }
  return 'mac_dinh';
}

export function partnerPlanStatusLabel(
  status: PartnerRestaurant['partnerPlanStatus'],
): string {
  switch (status) {
    case 'pending_approval':
      return 'Chờ duyệt';
    case 'active':
      return 'Đang hoạt động';
    case 'expired':
      return 'Hết hạn';
    case 'rejected':
      return 'Đã từ chối';
    default:
      return 'Mặc định';
  }
}

export function partnerPlanTierLabel(
  tier: PartnerRestaurant['partnerPlanTier'],
): string {
  switch (tier) {
    case 'co_ban':
      return 'Gói Cơ bản';
    case 'tieu_chuan':
      return 'Gói Tiêu chuẩn';
    case 'cao_cap':
      return 'Gói Cao cấp';
    default:
      return 'Mặc định';
  }
}

export interface PartnerMenuSection {
  id: string;
  restaurantId: string | null;
  name: string;
  sortOrder: number;
}

export interface PartnerMenuItemVariant {
  id?: string;
  name: string;
  priceDeltaMinor: number;
  isAvailable?: boolean;
}

export interface PartnerMenuItemAddon {
  id?: string;
  name: string;
  priceMinor: number;
  isRequired?: boolean;
  isAvailable?: boolean;
}

export interface PartnerMenuItem {
  id: string;
  restaurantId: string;
  /** Nhóm thực đơn của quán (`public.menu_categories`). */
  categoryId: string | null;
  /** Danh mục món hệ thống do Admin quản lý (`public.food_categories`). */
  catalogueId: string | null;
  name: string;
  description: string | null;
  imageUrl: string | null;
  priceMinor: number;
  salePriceMinor?: number | null;
  isAvailable: boolean;
  isFeatured?: boolean;
  prepTimeMinutes?: number;
  variants?: PartnerMenuItemVariant[];
  addons?: PartnerMenuItemAddon[];
}

export interface PartnerOrder {
  id: string;
  code: string;
  status: string;
  totalMinor: number;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  paymentMethod: string;
  createdAt: string;
  driverId?: string | null;
  acceptedBy?: 'driver' | 'partner' | null;
  partnerAcceptedAt?: string | null;
  driverAcceptedAt?: string | null;
  readyAt?: string | null;
  customerNote?: string | null;
  voucherDiscountMinor?: number;
  voucherFundingSource?: 'admin' | 'partner' | null;
}

/** Doanh thu quán: voucher sàn (admin) không trừ; voucher quán trừ khỏi doanh thu. */
export function partnerOrderNetRevenueMinor(o: PartnerOrder): number {
  const base = o.totalMinor;
  if (o.voucherFundingSource === 'admin') {
    return base + Math.max(0, o.voucherDiscountMinor ?? 0);
  }
  return base;
}

export type InsightPeriod = 'week' | 'month' | 'year';

export interface InsightBucket {
  label: string;
  revenueMinor: number;
  orders: number;
  isCurrent: boolean;
}

export interface PartnerInsights {
  period: InsightPeriod;
  totalRevenueMinor: number;
  totalOrders: number;
  avgOrderMinor: number;
  declinedPercent: number;
  availableBalanceMinor: number;
  ratingAvg: number;
  ratingCount: number;
  buckets: InsightBucket[];
}

export function formatVnd(minor: number): string {
  const n = Math.round(Number(minor) || 0);
  return `${n.toLocaleString('vi-VN')}đ`;
}

export function getGreetingVi(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Chào buổi sáng';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function getTodayHoursLabel(hours: OpeningDay[]): string {
  const dayIdx = new Date().getDay(); // 0 = Sun
  const mapIdx = dayIdx === 0 ? 6 : dayIdx - 1;
  const today = hours[mapIdx];
  if (!today || !today.enabled) return 'Hôm nay đóng cửa';
  return `Hôm nay ${today.open} – ${today.close}`;
}

function defaultMeta(ownerName = ''): PartnerStoreMeta {
  return {
    ownerName,
    cuisines: [],
    openingHours: DEFAULT_OPENING_HOURS.map((d) => ({ ...d })),
    deliveryRadiusKm: 5,
    documentsStatus: 'approved',
    bankSummary: null,
  };
}

function parsePoint(raw: unknown): { lat: number; lng: number } {
  if (raw && typeof raw === 'object') {
    const obj = raw as { coordinates?: [number, number]; lat?: number; lng?: number };
    if (Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
      return { lat: Number(obj.coordinates[1]), lng: Number(obj.coordinates[0]) };
    }
    if (typeof obj.lat === 'number' && typeof obj.lng === 'number') {
      return { lat: obj.lat, lng: obj.lng };
    }
  }
  if (typeof raw === 'string') {
    const m = raw.match(/POINT\(([-\d.]+)\s+([-\d.]+)\)/i);
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) };
  }
  return { lat: 10.7769, lng: 106.7009 };
}

function slugifyVi(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

async function loadStoreMeta(restaurantId: string): Promise<PartnerStoreMeta> {
  if (isSupabaseMockMode()) return defaultMeta();
  try {
    const sb = getSupabase() as any;
    const { data } = await sb
      .from('app_settings')
      .select('value')
      .eq('key', `partner_store_meta:${restaurantId}`)
      .maybeSingle();
    if (!data?.value || typeof data.value !== 'object') return defaultMeta();
    const v = data.value as Partial<PartnerStoreMeta>;
    return {
      ownerName: typeof v.ownerName === 'string' ? v.ownerName : '',
      cuisines: Array.isArray(v.cuisines) ? v.cuisines.map(String) : [],
      openingHours:
        Array.isArray(v.openingHours) && v.openingHours.length === 7
          ? v.openingHours
          : DEFAULT_OPENING_HOURS.map((d) => ({ ...d })),
      deliveryRadiusKm:
        typeof v.deliveryRadiusKm === 'number' && v.deliveryRadiusKm > 0
          ? v.deliveryRadiusKm
          : 5,
      documentsStatus:
        v.documentsStatus === 'pending' || v.documentsStatus === 'none'
          ? v.documentsStatus
          : 'approved',
      bankSummary: typeof v.bankSummary === 'string' ? v.bankSummary : null,
    };
  } catch {
    return defaultMeta();
  }
}

export async function saveStoreMeta(
  restaurantId: string,
  meta: PartnerStoreMeta,
): Promise<void> {
  if (isSupabaseMockMode()) return;
  const sb = getSupabase() as any;
  await sb.from('app_settings').upsert(
    {
      key: `partner_store_meta:${restaurantId}`,
      value: meta,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' },
  );
}

export async function loadMyRestaurant(ownerId: string): Promise<PartnerRestaurant | null> {
  if (isSupabaseMockMode() || !ownerId) return null;
  const sb = getSupabase() as any;
  const { data, error } = await sb
    .from('restaurants')
    .select(
      'id, owner_id, market_id, zone_id, name, description, address, location, logo_url, cover_url, is_open, is_approved, eta_minutes, rating_avg, rating_count, partner_plan_tier, partner_plan_status, partner_plan_registered_at, partner_plan_expires_at, partner_plan_voucher_minor',
    )
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    // Fallback nếu cột partner_plan_tier chưa migrate
    const fallback = await sb
      .from('restaurants')
      .select(
        'id, owner_id, market_id, zone_id, name, description, address, location, logo_url, cover_url, is_open, is_approved, eta_minutes, rating_avg, rating_count',
      )
      .eq('owner_id', ownerId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (fallback.error || !fallback.data) return null;
    const d = fallback.data;
    const pt = parsePoint(d.location);
    const meta = await loadStoreMeta(String(d.id));
    return {
      id: String(d.id),
      ownerId: String(d.owner_id),
      marketId: String(d.market_id),
      zoneId: String(d.zone_id),
      name: String(d.name ?? ''),
      description: (d.description as string | null) ?? null,
      address: String(d.address ?? ''),
      lat: pt.lat,
      lng: pt.lng,
      logoUrl: (d.logo_url as string | null) ?? null,
      coverUrl: (d.cover_url as string | null) ?? null,
      isOpen: Boolean(d.is_open),
      isApproved: Boolean(d.is_approved),
      etaMinutes: Number(d.eta_minutes ?? 25),
      ratingAvg: Number(d.rating_avg ?? 0),
      ratingCount: Number(d.rating_count ?? 0),
      partnerPlanTier: 'mac_dinh' as const,
      partnerPlanStatus: 'mac_dinh' as const,
      partnerPlanRegisteredAt: null,
      partnerPlanExpiresAt: null,
      partnerPlanVoucherMinor: 0,
      meta,
    };
  }
  const pt = parsePoint(data.location);
  const meta = await loadStoreMeta(String(data.id));
  const partnerPlanTier = normalizePartnerPlanTier(data.partner_plan_tier);
  const partnerPlanStatus = normalizePartnerPlanStatus(
    data.partner_plan_status ??
      (partnerPlanTier === 'mac_dinh' ? 'mac_dinh' : 'active'),
  );
  return {
    id: String(data.id),
    ownerId: String(data.owner_id),
    marketId: String(data.market_id),
    zoneId: String(data.zone_id),
    name: String(data.name ?? ''),
    description: (data.description as string | null) ?? null,
    address: String(data.address ?? ''),
    lat: pt.lat,
    lng: pt.lng,
    logoUrl: (data.logo_url as string | null) ?? null,
    coverUrl: (data.cover_url as string | null) ?? null,
    isOpen: Boolean(data.is_open),
    isApproved: Boolean(data.is_approved),
    etaMinutes: Number(data.eta_minutes ?? 25),
    ratingAvg: Number(data.rating_avg ?? 0),
    ratingCount: Number(data.rating_count ?? 0),
    partnerPlanTier,
    partnerPlanStatus,
    partnerPlanRegisteredAt: data.partner_plan_registered_at
      ? String(data.partner_plan_registered_at)
      : null,
    partnerPlanExpiresAt: data.partner_plan_expires_at
      ? String(data.partner_plan_expires_at)
      : null,
    partnerPlanVoucherMinor: Number(data.partner_plan_voucher_minor ?? 0),
    meta,
  };
}

export interface SaveRestaurantSetupInput {
  restaurantId?: string | null;
  ownerId: string;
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

export async function saveRestaurantSetup(
  input: SaveRestaurantSetupInput,
): Promise<PartnerRestaurant> {
  const sb = getSupabase() as any;
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên quán');

  const location = `SRID=4326;POINT(${input.lng || 106.7009} ${input.lat || 10.7769})`;
  let restaurantId = input.restaurantId ?? null;

  if (restaurantId) {
    const { error } = await sb
      .from('restaurants')
      .update({
        name,
        address: input.address.trim() || 'TP. Hồ Chí Minh',
        location,
        logo_url: input.logoUrl,
        cover_url: input.coverUrl,
      })
      .eq('id', restaurantId);
    if (error) throw new Error(error.message);
  } else {
    // Resolve first active market & delivery zone
    const { data: zone } = await sb
      .from('delivery_zones')
      .select('id, market_id')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    const { data: market } = await sb
      .from('markets')
      .select('id, currency_code, currency_symbol, currency_decimal_places')
      .eq('is_active', true)
      .limit(1)
      .maybeSingle();

    const marketId = zone?.market_id ?? market?.id;
    if (!marketId || !zone?.id) {
      throw new Error('Hệ thống chưa có khu vực giao đồ ăn. Vui lòng liên hệ hỗ trợ.');
    }

    const slug = `${slugifyVi(name) || 'quan'}-${Date.now().toString(36)}`;
    const { data, error } = await sb
      .from('restaurants')
      .insert({
        owner_id: input.ownerId,
        market_id: marketId,
        zone_id: zone.id,
        name,
        slug,
        address: input.address.trim() || 'TP. Hồ Chí Minh',
        location,
        logo_url: input.logoUrl,
        cover_url: input.coverUrl,
        eta_minutes: 25,
        is_open: true,
        is_approved: false,
        currency_code: market?.currency_code ?? 'VND',
        currency_symbol: market?.currency_symbol ?? '₫',
        currency_decimal_places: market?.currency_decimal_places ?? 0,
      })
      .select('id')
      .single();

    if (error || !data?.id) {
      throw new Error(error?.message || 'Không tạo được hồ sơ quán ăn');
    }
    restaurantId = String(data.id);
  }

  const prevMeta = await loadStoreMeta(restaurantId);
  await saveStoreMeta(restaurantId, {
    ...prevMeta,
    ownerName: input.ownerName.trim() || prevMeta.ownerName,
    cuisines: input.cuisines,
    openingHours: input.openingHours,
  });

  // Đồng bộ danh mục quán với `admin_restaurant_categories` để Admin & Rider đọc thống nhất
  try {
    const { data: existingSetting } = await sb
      .from('app_settings')
      .select('value')
      .eq('key', 'admin_restaurant_categories')
      .maybeSingle();
    const map =
      existingSetting?.value && typeof existingSetting.value === 'object'
        ? { ...(existingSetting.value as Record<string, unknown>) }
        : {};
    map[restaurantId] = [...input.cuisines];
    await sb.from('app_settings').upsert(
      {
        key: 'admin_restaurant_categories',
        value: map,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' },
    );
  } catch {
    // non-blocking
  }

  const saved = await loadMyRestaurant(input.ownerId);
  if (!saved) throw new Error('Không tải lại được hồ sơ quán ăn');
  return saved;
}

export async function toggleRestaurantOpen(
  restaurantId: string,
  isOpen: boolean,
): Promise<void> {
  if (isSupabaseMockMode()) return;
  const sb = getSupabase() as any;
  const { error } = await sb
    .from('restaurants')
    .update({ is_open: isOpen })
    .eq('id', restaurantId);
  if (error) throw new Error(error.message);
}

/* ─── Menu Sections & Items ─── */

export async function loadPartnerMenu(restaurantId: string): Promise<{
  sections: PartnerMenuSection[];
  items: PartnerMenuItem[];
}> {
  if (isSupabaseMockMode()) return { sections: [], items: [] };
  const sb = getSupabase() as any;
  let itemRes = await sb
    .from('menu_items')
    .select(
      'id, restaurant_id, category_id, catalogue_id, name, description, image_url, price_minor, sale_price_minor, is_available, is_featured, prep_time_minutes',
    )
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: true });

  if (itemRes.error) {
    // Fallback nếu cột mở rộng chưa được chạy migration
    itemRes = await sb
      .from('menu_items')
      .select(
        'id, restaurant_id, category_id, catalogue_id, name, description, image_url, price_minor, is_available',
      )
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: true });
  }

  const secRes = await sb
    .from('menu_categories')
    .select('id, restaurant_id, name, sort_order')
    .eq('restaurant_id', restaurantId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  const itemIds = (itemRes.data ?? []).map((r: any) => String(r.id));
  const variantsByItem = new Map<string, PartnerMenuItemVariant[]>();
  const addonsByItem = new Map<string, PartnerMenuItemAddon[]>();
  if (itemIds.length > 0) {
    const [varRes, addonRes] = await Promise.all([
      sb
        .from('menu_item_variants')
        .select('id, menu_item_id, name, price_delta_minor, is_available')
        .in('menu_item_id', itemIds),
      sb
        .from('menu_addons')
        .select('id, menu_item_id, name, price_minor, is_available')
        .in('menu_item_id', itemIds),
    ]);
    for (const v of (varRes.data ?? []) as any[]) {
      const mid = String(v.menu_item_id);
      const arr = variantsByItem.get(mid) ?? [];
      arr.push({
        id: String(v.id),
        name: String(v.name ?? ''),
        priceDeltaMinor: Number(v.price_delta_minor ?? 0),
        isAvailable: v.is_available !== false,
      });
      variantsByItem.set(mid, arr);
    }
    for (const a of (addonRes.data ?? []) as any[]) {
      const mid = String(a.menu_item_id);
      const arr = addonsByItem.get(mid) ?? [];
      const rawName = String(a.name ?? '');
      const isReq = rawName.startsWith('[Bắt buộc] ');
      arr.push({
        id: String(a.id),
        name: isReq ? rawName.replace(/^\[Bắt buộc\]\s*/, '') : rawName,
        priceMinor: Number(a.price_minor ?? 0),
        isRequired: isReq,
        isAvailable: a.is_available !== false,
      });
      addonsByItem.set(mid, arr);
    }
  }

  const sections: PartnerMenuSection[] = (secRes.data ?? []).map((r: any) => ({
    id: String(r.id),
    restaurantId: r.restaurant_id ? String(r.restaurant_id) : null,
    name: String(r.name ?? ''),
    sortOrder: Number(r.sort_order ?? 0),
  }));

  const items: PartnerMenuItem[] = (itemRes.data ?? []).map((r: any) => ({
    id: String(r.id),
    restaurantId: String(r.restaurant_id),
    categoryId: r.category_id ? String(r.category_id) : null,
    catalogueId: r.catalogue_id ? String(r.catalogue_id) : null,
    name: String(r.name ?? ''),
    description: (r.description as string | null) ?? null,
    imageUrl: (r.image_url as string | null) ?? null,
    priceMinor: Number(r.price_minor ?? 0),
    salePriceMinor:
      r.sale_price_minor == null ? null : Number(r.sale_price_minor),
    isAvailable: Boolean(r.is_available),
    isFeatured: Boolean(r.is_featured),
    prepTimeMinutes:
      r.prep_time_minutes == null ? 15 : Number(r.prep_time_minutes),
    variants: variantsByItem.get(String(r.id)) ?? [],
    addons: addonsByItem.get(String(r.id)) ?? [],
  }));

  return { sections, items };
}

export async function createMenuSection(
  restaurantId: string,
  name: string,
  sortOrder = 0,
): Promise<PartnerMenuSection> {
  const sb = getSupabase() as any;
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Vui lòng nhập tên danh mục');
  const { data, error } = await sb
    .from('menu_categories')
    .insert({ restaurant_id: restaurantId, name: trimmed, sort_order: sortOrder })
    .select('id, restaurant_id, name, sort_order')
    .single();
  if (error || !data) throw new Error(error?.message || 'Không tạo được danh mục');
  return {
    id: String(data.id),
    restaurantId: data.restaurant_id ? String(data.restaurant_id) : null,
    name: String(data.name),
    sortOrder: Number(data.sort_order ?? 0),
  };
}

export async function deleteMenuSection(sectionId: string): Promise<void> {
  const sb = getSupabase() as any;
  const { error } = await sb.from('menu_categories').delete().eq('id', sectionId);
  if (error) throw new Error(error.message);
}

export async function saveMenuItem(input: {
  id?: string | null;
  restaurantId: string;
  categoryId: string | null;
  catalogueId: string | null;
  name: string;
  description?: string;
  imageUrl?: string | null;
  priceMinor: number;
  salePriceMinor?: number | null;
  isAvailable?: boolean;
  isFeatured?: boolean;
  prepTimeMinutes?: number;
  variants?: PartnerMenuItemVariant[];
  addons?: PartnerMenuItemAddon[];
}): Promise<PartnerMenuItem> {
  const sb = getSupabase() as any;
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error('Vui lòng nhập tên món');
  if (!input.categoryId) throw new Error('Vui lòng chọn nhóm thực đơn của quán');
  if (!input.catalogueId) throw new Error('Vui lòng chọn danh mục món hệ thống');
  const price = Math.max(0, Math.round(Number(input.priceMinor) || 0));
  const salePrice =
    input.salePriceMinor != null && input.salePriceMinor > 0
      ? Math.round(Number(input.salePriceMinor))
      : null;
  const prepTime = Math.max(0, Math.min(240, Math.round(Number(input.prepTimeMinutes ?? 15) || 0)));

  const fullPayload = {
    category_id: input.categoryId,
    catalogue_id: input.catalogueId,
    name: trimmed,
    description: input.description?.trim() || null,
    image_url: input.imageUrl ?? null,
    price_minor: price,
    sale_price_minor: salePrice,
    is_available: input.isAvailable ?? true,
    is_featured: Boolean(input.isFeatured),
    prep_time_minutes: prepTime,
  };

  const corePayload = {
    category_id: input.categoryId,
    catalogue_id: input.catalogueId,
    name: trimmed,
    description: input.description?.trim() || null,
    image_url: input.imageUrl ?? null,
    price_minor: price,
    is_available: input.isAvailable ?? true,
  };

  const fullSelect =
    'id, restaurant_id, category_id, catalogue_id, name, description, image_url, price_minor, sale_price_minor, is_available, is_featured, prep_time_minutes';
  const coreSelect =
    'id, restaurant_id, category_id, catalogue_id, name, description, image_url, price_minor, is_available';

  let savedRow: any = null;
  if (input.id) {
    let res = await sb
      .from('menu_items')
      .update(fullPayload)
      .eq('id', input.id)
      .select(fullSelect)
      .single();
    if (res.error) {
      res = await sb
        .from('menu_items')
        .update(corePayload)
        .eq('id', input.id)
        .select(coreSelect)
        .single();
    }
    if (res.error || !res.data) {
      throw new Error(res.error?.message || 'Không cập nhật được món');
    }
    savedRow = res.data;
  } else {
    let res = await sb
      .from('menu_items')
      .insert({ restaurant_id: input.restaurantId, ...fullPayload })
      .select(fullSelect)
      .single();
    if (res.error) {
      res = await sb
        .from('menu_items')
        .insert({ restaurant_id: input.restaurantId, ...corePayload })
        .select(coreSelect)
        .single();
    }
    if (res.error || !res.data) {
      throw new Error(res.error?.message || 'Không thêm được món');
    }
    savedRow = res.data;
  }

  const itemId = String(savedRow.id);
  const cleanVariants = (input.variants ?? [])
    .map((v) => ({
      name: v.name.trim(),
      priceDeltaMinor: Math.max(0, Math.round(Number(v.priceDeltaMinor) || 0)),
      isAvailable: v.isAvailable !== false,
    }))
    .filter((v) => v.name.length > 0);

  if (input.variants !== undefined) {
    await sb.from('menu_item_variants').delete().eq('menu_item_id', itemId);
    if (cleanVariants.length > 0) {
      await sb.from('menu_item_variants').insert(
        cleanVariants.map((v) => ({
          menu_item_id: itemId,
          name: v.name,
          price_delta_minor: v.priceDeltaMinor,
          is_available: v.isAvailable,
        })),
      );
    }
  }

  const cleanAddons = (input.addons ?? [])
    .map((a) => ({
      name: a.name.trim(),
      priceMinor: Math.max(0, Math.round(Number(a.priceMinor) || 0)),
      isRequired: Boolean(a.isRequired),
      isAvailable: a.isAvailable !== false,
    }))
    .filter((a) => a.name.length > 0);

  if (input.addons !== undefined) {
    await sb.from('menu_addons').delete().eq('menu_item_id', itemId);
    if (cleanAddons.length > 0) {
      await sb.from('menu_addons').insert(
        cleanAddons.map((a) => ({
          menu_item_id: itemId,
          name: a.isRequired ? `[Bắt buộc] ${a.name}` : a.name,
          price_minor: a.priceMinor,
          is_available: a.isAvailable,
        })),
      );
    }
  }

  return {
    id: itemId,
    restaurantId: String(savedRow.restaurant_id),
    categoryId: savedRow.category_id ? String(savedRow.category_id) : null,
    catalogueId: savedRow.catalogue_id ? String(savedRow.catalogue_id) : null,
    name: String(savedRow.name),
    description: (savedRow.description as string | null) ?? null,
    imageUrl: (savedRow.image_url as string | null) ?? null,
    priceMinor: Number(savedRow.price_minor ?? 0),
    salePriceMinor:
      savedRow.sale_price_minor == null ? salePrice : Number(savedRow.sale_price_minor),
    isAvailable: Boolean(savedRow.is_available),
    isFeatured:
      savedRow.is_featured == null ? Boolean(input.isFeatured) : Boolean(savedRow.is_featured),
    prepTimeMinutes:
      savedRow.prep_time_minutes == null ? prepTime : Number(savedRow.prep_time_minutes),
    variants: cleanVariants,
    addons: cleanAddons,
  };
}

export async function toggleMenuItemAvailable(
  itemId: string,
  isAvailable: boolean,
): Promise<void> {
  const sb = getSupabase() as any;
  const { error } = await sb
    .from('menu_items')
    .update({ is_available: isAvailable })
    .eq('id', itemId);
  if (error) throw new Error(error.message);
}

/* ─── Orders & Insights ─── */

export async function loadPartnerOrders(restaurantId: string): Promise<PartnerOrder[]> {
  if (isSupabaseMockMode()) return [];
  const sb = getSupabase() as any;
  let { data, error } = await sb
    .from('food_orders')
    .select(
      'id, code, status, total_minor, subtotal_minor, delivery_fee_minor, payment_method, created_at, driver_id, accepted_by, partner_accepted_at, driver_accepted_at, ready_at, notes, voucher_discount_minor, voucher_funding_source',
    )
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    const fallback = await sb
      .from('food_orders')
      .select('id, code, status, total_minor, subtotal_minor, delivery_fee_minor, payment_method, created_at')
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false })
      .limit(100);
    data = fallback.data;
    error = fallback.error;
  }
  if (error || !data) return [];
  return data.map((r: any) => ({
    id: String(r.id),
    code: String(r.code ?? ''),
    status: String(r.status ?? 'pending'),
    totalMinor: Number(r.total_minor ?? 0),
    subtotalMinor: Number(r.subtotal_minor ?? 0),
    deliveryFeeMinor: Number(r.delivery_fee_minor ?? 0),
    paymentMethod: String(r.payment_method ?? 'cash'),
    createdAt: r.created_at ? String(r.created_at) : '',
    driverId: r.driver_id ? String(r.driver_id) : null,
    acceptedBy:
      r.accepted_by === 'driver' || r.accepted_by === 'partner'
        ? r.accepted_by
        : null,
    partnerAcceptedAt: r.partner_accepted_at ? String(r.partner_accepted_at) : null,
    driverAcceptedAt: r.driver_accepted_at ? String(r.driver_accepted_at) : null,
    readyAt: r.ready_at ? String(r.ready_at) : null,
    customerNote: (r.notes as string | null) ?? null,
    voucherDiscountMinor: Number(r.voucher_discount_minor ?? 0),
    voucherFundingSource:
      r.voucher_funding_source === 'admin' || r.voucher_funding_source === 'partner'
        ? r.voucher_funding_source
        : null,
  }));
}

export async function updatePartnerOrderStatus(
  orderId: string,
  status: 'accepted' | 'preparing' | 'ready' | 'cancelled',
): Promise<void> {
  const sb = getSupabase() as any;
  const { error } = await sb
    .from('food_orders')
    .update({ status })
    .eq('id', orderId);
  if (error) throw new Error(error.message);
}

/** Partner (gói trả phí) nhận đơn sau 2 phút — atomic RPC. */
export async function partnerClaimFoodOrder(orderId: string): Promise<void> {
  const { rpcPartnerClaimFoodOrder } = await import('@ridefood/supabase');
  const res = await rpcPartnerClaimFoodOrder(orderId);
  if (!res.ok) {
    throw new Error(res.message || 'Không nhận được đơn.');
  }
}

/** Partner đánh dấu Đã xong món → Chờ tài xế giao. */
export async function partnerMarkFoodReady(orderId: string): Promise<void> {
  const { rpcPartnerMarkFoodReady } = await import('@ridefood/supabase');
  const res = await rpcPartnerMarkFoodReady(orderId);
  if (!res.ok) {
    throw new Error(res.message || 'Không đánh dấu Đã xong được.');
  }
}

export function isPaidPartnerTier(
  tier: PartnerRestaurant['partnerPlanTier'] | undefined,
): boolean {
  return tier === 'co_ban' || tier === 'tieu_chuan' || tier === 'cao_cap';
}

/** Gói đang hoạt động và chưa hết hạn — mới được Nhận đơn. */
export function partnerHasActivePaidPlan(
  restaurant: Pick<
    PartnerRestaurant,
    'partnerPlanTier' | 'partnerPlanStatus' | 'partnerPlanExpiresAt'
  > | null | undefined,
  nowMs = Date.now(),
): boolean {
  if (!restaurant || !isPaidPartnerTier(restaurant.partnerPlanTier)) return false;
  if (restaurant.partnerPlanStatus !== 'active') return false;
  if (restaurant.partnerPlanExpiresAt) {
    const exp = Date.parse(restaurant.partnerPlanExpiresAt);
    if (Number.isFinite(exp) && exp <= nowMs) return false;
  }
  return true;
}

/** True nếu đơn pending đã qua 2 phút và chưa ai nhận. */
export function partnerCanClaimOrder(
  order: PartnerOrder,
  restaurant:
    | Pick<
        PartnerRestaurant,
        'partnerPlanTier' | 'partnerPlanStatus' | 'partnerPlanExpiresAt'
      >
    | PartnerRestaurant['partnerPlanTier']
    | undefined,
  nowMs = Date.now(),
): boolean {
  const active =
    typeof restaurant === 'string'
      ? isPaidPartnerTier(restaurant)
      : partnerHasActivePaidPlan(restaurant, nowMs);
  if (!active) return false;
  if (order.status !== 'pending') return false;
  if (order.driverId || order.acceptedBy) return false;
  const created = Date.parse(order.createdAt);
  if (!Number.isFinite(created)) return false;
  return nowMs - created >= 120_000;
}

export async function requestPartnerMembership(
  tier: PartnerMembershipTier,
  note?: string,
): Promise<{ ok: boolean; message: string }> {
  const { rpcPartnerRequestMembership } = await import('@ridefood/supabase');
  const res = await rpcPartnerRequestMembership(tier, note ?? null);
  if (!res.ok) {
    throw new Error(res.message || 'Không gửi được yêu cầu đăng ký gói.');
  }
  return {
    ok: true,
    message:
      res.message ||
      'Đã gửi yêu cầu đăng ký gói. Quản trị viên sẽ liên hệ và duyệt trong thời gian sớm nhất.',
  };
}

export async function loadMyMembershipRequests(
  restaurantId: string,
): Promise<
  Array<{
    id: string;
    tier: PartnerMembershipTier;
    status: string;
    priceMinor: number;
    createdAt: string;
  }>
> {
  if (isSupabaseMockMode()) return [];
  const sb = getSupabase() as any;
  const { data, error } = await sb
    .from('partner_membership_requests')
    .select('id, requested_tier, status, price_minor, created_at')
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false })
    .limit(20);
  if (error || !data) return [];
  return data.map((r: any) => ({
    id: String(r.id),
    tier: normalizePartnerPlanTier(r.requested_tier) as PartnerMembershipTier,
    status: String(r.status ?? 'pending_approval'),
    priceMinor: Number(r.price_minor ?? 0),
    createdAt: String(r.created_at ?? ''),
  }));
}

export function partnerCanMarkReady(order: PartnerOrder): boolean {
  return (
    (order.status === 'accepted' || order.status === 'preparing') &&
    (order.acceptedBy === 'partner' || order.acceptedBy === 'driver')
  );
}

export function computePartnerInsights(
  orders: PartnerOrder[],
  period: InsightPeriod,
  ratingAvg: number,
  ratingCount: number,
  walletBalanceMinor: number,
): PartnerInsights {
  const now = new Date();
  let buckets: InsightBucket[] = [];

  if (period === 'week') {
    const labels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const todayIdx = now.getDay() === 0 ? 6 : now.getDay() - 1;
    buckets = labels.map((label, i) => ({
      label,
      revenueMinor: 0,
      orders: 0,
      isCurrent: i === todayIdx,
    }));
  } else if (period === 'month') {
    const labels = ['T1', 'T2', 'T3', 'T4', 'T5'];
    const weekOfMonth = Math.min(4, Math.floor((now.getDate() - 1) / 7));
    buckets = labels.map((label, i) => ({
      label,
      revenueMinor: 0,
      orders: 0,
      isCurrent: i === weekOfMonth,
    }));
  } else {
    const labels = [
      'Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6',
      'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12',
    ];
    const curMonth = now.getMonth();
    buckets = labels.map((label, i) => ({
      label,
      revenueMinor: 0,
      orders: 0,
      isCurrent: i === curMonth,
    }));
  }

  let totalRevenueMinor = 0;
  let totalOrders = 0;
  let declined = 0;
  let decided = 0;

  const startOfPeriod = new Date(now);
  if (period === 'week') {
    const diff = now.getDay() === 0 ? 6 : now.getDay() - 1;
    startOfPeriod.setDate(now.getDate() - diff);
    startOfPeriod.setHours(0, 0, 0, 0);
  } else if (period === 'month') {
    startOfPeriod.setDate(1);
    startOfPeriod.setHours(0, 0, 0, 0);
  } else {
    startOfPeriod.setMonth(0, 1);
    startOfPeriod.setHours(0, 0, 0, 0);
  }

  // Doanh thu / số đơn kỳ — chỉ Hoàn thành (delivered). Đã xong / đang giao không tính.
  for (const o of orders) {
    const d = new Date(o.createdAt);
    if (Number.isNaN(d.getTime()) || d < startOfPeriod) continue;

    if (o.status === 'cancelled' || o.status === 'refunded') {
      declined += 1;
      decided += 1;
      continue;
    }
    if (o.status !== 'delivered') continue;

    decided += 1;
    totalOrders += 1;
    totalRevenueMinor += partnerOrderNetRevenueMinor(o);
    let idx = 0;
    if (period === 'week') {
      idx = d.getDay() === 0 ? 6 : d.getDay() - 1;
    } else if (period === 'month') {
      idx = Math.min(4, Math.floor((d.getDate() - 1) / 7));
    } else {
      idx = d.getMonth();
    }
    if (buckets[idx]) {
      buckets[idx]!.revenueMinor += partnerOrderNetRevenueMinor(o);
      buckets[idx]!.orders += 1;
    }
  }

  // Số dư khả dụng: ưu tiên ví; nếu ví trống thì cộng doanh thu món (subtotal) các đơn đã Hoàn thành
  const deliveredEarnings = orders
    .filter((o) => o.status === 'delivered')
    .reduce((sum, o) => sum + o.subtotalMinor, 0);
  const availableBalanceMinor =
    walletBalanceMinor > 0 ? walletBalanceMinor : deliveredEarnings;

  return {
    period,
    totalRevenueMinor,
    totalOrders,
    avgOrderMinor: totalOrders > 0 ? Math.round(totalRevenueMinor / totalOrders) : 0,
    declinedPercent: decided > 0 ? Math.round((declined / decided) * 100) : 0,
    availableBalanceMinor,
    ratingAvg,
    ratingCount,
    buckets,
  };
}

/* ─── Partner Restaurant Discounts (public.restaurant_discounts — tách biệt với Admin promo_codes) ─── */

export interface PartnerDiscount {
  id: string;
  restaurantId: string;
  menuItemId: string | null;
  title: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderMinor: number;
  maxDiscountMinor: number | null;
  startsAt: string;
  expiresAt: string;
  isActive: boolean;
  totalQuantity: number | null;
  redeemedCount: number;
  reservedCount: number;
  maxUsesPerRider: number;
  termsDescription: string | null;
  voucherCode: string | null;
}

export async function loadPartnerDiscounts(
  restaurantId: string,
): Promise<PartnerDiscount[]> {
  if (isSupabaseMockMode()) return [];
  const sb = getSupabase() as any;
  let { data, error } = await sb
    .from('restaurant_discounts')
    .select(
      'id, restaurant_id, menu_item_id, title, discount_type, discount_value, min_order_minor, max_discount_minor, starts_at, expires_at, is_active, total_quantity, redeemed_count, reserved_count, max_uses_per_rider, terms_description, voucher_code',
    )
    .eq('restaurant_id', restaurantId)
    .order('created_at', { ascending: false });
  if (error) {
    const fallback = await sb
      .from('restaurant_discounts')
      .select(
        'id, restaurant_id, menu_item_id, title, discount_type, discount_value, min_order_minor, max_discount_minor, starts_at, expires_at, is_active',
      )
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false });
    data = fallback.data;
    error = fallback.error;
  }
  if (error || !data) return [];
  return (data as any[]).map((r) => ({
    id: String(r.id),
    restaurantId: String(r.restaurant_id),
    menuItemId: r.menu_item_id ? String(r.menu_item_id) : null,
    title: String(r.title ?? ''),
    discountType: r.discount_type === 'fixed' ? 'fixed' : 'percentage',
    discountValue: Number(r.discount_value ?? 0),
    minOrderMinor: Number(r.min_order_minor ?? 0),
    maxDiscountMinor: r.max_discount_minor == null ? null : Number(r.max_discount_minor),
    startsAt: String(r.starts_at),
    expiresAt: String(r.expires_at),
    isActive: Boolean(r.is_active),
    totalQuantity: r.total_quantity == null ? null : Number(r.total_quantity),
    redeemedCount: Number(r.redeemed_count ?? 0),
    reservedCount: Number(r.reserved_count ?? 0),
    maxUsesPerRider: Number(r.max_uses_per_rider ?? 1),
    termsDescription: r.terms_description ? String(r.terms_description) : null,
    voucherCode: r.voucher_code ? String(r.voucher_code) : null,
  }));
}

export async function savePartnerDiscount(input: {
  restaurantId: string;
  title: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderMinor?: number;
  validFrom: string;
  validTo: string;
  totalQuantity: number | null;
  maxUsesPerRider: number;
  terms: string;
}): Promise<void> {
  const from = new Date(input.validFrom);
  const to = new Date(input.validTo);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw new Error('Ngày áp dụng hoặc ngày hết hạn không hợp lệ.');
  }
  if (to.getTime() <= from.getTime()) {
    throw new Error('Ngày hết hạn phải sau ngày áp dụng.');
  }
  let res: { ok: boolean; message?: string };
  try {
    res = await rpcPartnerCreateStorePromo({
      title: input.title,
      discountType: input.discountType,
      discountValue: input.discountValue,
      minOrderMinor: Math.max(0, Math.round(input.minOrderMinor ?? 0)),
      validFrom: from.toISOString(),
      validTo: to.toISOString(),
      totalQuantity: input.totalQuantity,
      maxUsesPerRider: input.maxUsesPerRider,
      terms: input.terms,
    });
  } catch (e) {
    const raw = e instanceof Error ? e.message : '';
    if (/partner_create_store_promo|PGRST202|schema cache/i.test(raw)) {
      throw new Error(
        'Máy chủ chưa có chức năng tạo ưu đãi. Hãy chạy migration ưu đãi quán rồi thử lại.',
      );
    }
    throw new Error(raw || 'Không tạo được ưu đãi của quán.');
  }
  if (!res.ok) {
    throw new Error(res.message || 'Không tạo được ưu đãi của quán.');
  }
}

export async function togglePartnerDiscountActive(
  id: string,
  isActive: boolean,
): Promise<void> {
  const sb = getSupabase() as any;
  const { error } = await sb
    .from('restaurant_discounts')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deletePartnerDiscount(id: string): Promise<void> {
  const sb = getSupabase() as any;
  const { error } = await sb.from('restaurant_discounts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deletePartnerAccount(ownerId: string): Promise<void> {
  if (isSupabaseMockMode()) return;
  const sb = getSupabase() as any;

  // Ưu tiên gọi RPC SECURITY DEFINER để xóa / vô hiệu hóa tài khoản, quán và thu hồi phiên
  const rpcRes = await sb.rpc('delete_my_partner_account');
  if (!rpcRes.error) return;

  const msg = String(rpcRes.error.message ?? '');
  const code = String(rpcRes.error.code ?? '');
  const isMissingRpc =
    code === '42883' ||
    code === 'PGRST202' ||
    msg.includes('delete_my_partner_account');

  if (!isMissingRpc) {
    throw new Error(msg || 'Không thể xóa tài khoản đối tác lúc này.');
  }

  // Fallback an toàn nếu migration RPC chưa được chạy: tắt quán, tắt ưu đãi và vô hiệu hóa hồ sơ
  const { data: rests } = await sb
    .from('restaurants')
    .select('id')
    .eq('owner_id', ownerId);
  const restIds = ((rests ?? []) as { id: string }[]).map((r) => r.id);

  if (restIds.length > 0) {
    await sb
      .from('restaurant_discounts')
      .update({ is_active: false })
      .in('restaurant_id', restIds);
    const { error: restErr } = await sb
      .from('restaurants')
      .update({ is_open: false, is_approved: false })
      .eq('owner_id', ownerId);
    if (restErr) {
      throw new Error(restErr.message || 'Không thể đóng cửa quán khi xóa tài khoản.');
    }
  }

  const { error: profErr } = await sb
    .from('profiles')
    .update({ is_active: false })
    .eq('id', ownerId);
  if (profErr) {
    throw new Error(profErr.message || 'Không thể vô hiệu hóa tài khoản đối tác.');
  }
}
