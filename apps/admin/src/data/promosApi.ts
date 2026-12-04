import { getMockStore, getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import type { PromoAppliesTo, PromoDiscountType } from '@ridefood/types';
import { loadFoodMarkets, loadFoodRegions } from './foodCatalogApi';
import { loadRegions, type AdminMarketOption, type AdminRegion } from './regionsApi';

export type PromoServiceFilter = 'all' | PromoAppliesTo;
export type PromoStatus = 'live' | 'paused' | 'expired';

export interface AdminPromo {
  id: string;
  code: string;
  description: string;
  discountType: PromoDiscountType;
  discountValue: number;
  marketId: string | null; // null = mọi thị trường (chỉ %)
  marketLabel: string;
  appliesTo: PromoAppliesTo;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  startsAt: string;
  expiresAt: string;
  maxTotalUses: number | null;
  maxUsesPerUser: number;
  usedCount: number;
  isActive: boolean;
  /** UI-only — not stored on promo_codes */
  firstOrderOnly: boolean;
  /** UI-only — not stored on promo_codes */
  grantedOnly: boolean;
  restrictRegions: boolean;
  taxiRegionIds: string[];
  foodRegionIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PromoInput {
  code: string;
  description: string;
  discountType: PromoDiscountType;
  discountValue: number;
  marketId: string | null;
  appliesTo: PromoAppliesTo;
  maxDiscountMinor: number | null;
  minOrderMinor: number | null;
  startsAt: string;
  expiresAt: string;
  maxTotalUses: number | null;
  maxUsesPerUser: number;
  isActive: boolean;
  firstOrderOnly: boolean;
  grantedOnly: boolean;
  restrictRegions: boolean;
  taxiRegionIds: string[];
  foodRegionIds: string[];
}

export const APPLIES_TO_LABELS: Record<PromoAppliesTo, string> = {
  both: 'Mọi dịch vụ',
  rides: 'Đặt xe (taxi, bưu kiện, liên tỉnh)',
  food: 'Giao đồ ăn',
};

export const DISCOUNT_TYPE_LABELS: Record<PromoDiscountType, string> = {
  percentage: 'Phần trăm (%)',
  fixed: 'Số tiền cố định',
};

const EVERY_MARKET_ID = '__every__';

export const EVERY_MARKET_OPTION = {
  id: EVERY_MARKET_ID,
  label: 'Mọi thị trường (chỉ áp dụng giảm theo %)',
} as const;

const PROMO_SELECT =
  'id, code, discount_type, discount_value, applies_to, market_ids, zone_ids, max_total_uses, max_uses_per_user, used_count, min_order_minor, max_discount_minor, starts_at, expires_at, is_active, created_at';

type PromoCodeRow = {
  id: string;
  code: string;
  discount_type: string;
  discount_value: number;
  applies_to: string;
  market_ids: string[] | null;
  zone_ids: string[] | null;
  max_total_uses: number | null;
  max_uses_per_user: number;
  used_count: number;
  min_order_minor: number | null;
  max_discount_minor: number | null;
  starts_at: string;
  expires_at: string;
  is_active: boolean;
  created_at: string;
};

function assertMockWritable(): void {
  assertAdminWritable();
}

function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

const seed: AdminPromo[] = [
  {
    id: 'promo-welcome50',
    code: 'WELCOME50',
    description: 'Giảm 50% cho chuyến xe đầu tiên',
    discountType: 'percentage',
    discountValue: 50,
    marketId: null,
    marketLabel: 'Mọi thị trường',
    appliesTo: 'both',
    maxDiscountMinor: 100_000,
    minOrderMinor: 30_000,
    startsAt: isoDaysAgo(30),
    expiresAt: '2028-10-23T23:59:00.000Z',
    maxTotalUses: null,
    maxUsesPerUser: 1,
    usedCount: 5,
    isActive: true,
    firstOrderOnly: true,
    grantedOnly: false,
    restrictRegions: false,
    taxiRegionIds: [],
    foodRegionIds: [],
    createdAt: isoDaysAgo(60),
    updatedAt: isoDaysAgo(1),
  },
  {
    id: 'promo-goxe20',
    code: 'GOXE20',
    description: 'Giảm 20% cho đặt xe và giao đồ ăn',
    discountType: 'percentage',
    discountValue: 20,
    marketId: 'mkt-hcm-001',
    marketLabel: 'TP. Hồ Chí Minh · VND',
    appliesTo: 'both',
    maxDiscountMinor: 50_000,
    minOrderMinor: 50_000,
    startsAt: isoDaysAgo(10),
    expiresAt: isoDaysFromNow(30),
    maxTotalUses: null,
    maxUsesPerUser: 5,
    usedCount: 42,
    isActive: true,
    firstOrderOnly: false,
    grantedOnly: false,
    restrictRegions: true,
    taxiRegionIds: ['zone-q1-001'],
    foodRegionIds: ['fr-hcm-q1', 'fr-hcm-td'],
    createdAt: isoDaysAgo(20),
    updatedAt: isoDaysAgo(2),
  },
  {
    id: 'promo-food15k',
    code: 'FOOD15K',
    description: 'Giảm 15.000 đ cho đơn đồ ăn',
    discountType: 'fixed',
    discountValue: 15_000,
    marketId: 'mkt-hcm-001',
    marketLabel: 'TP. Hồ Chí Minh · VND',
    appliesTo: 'food',
    maxDiscountMinor: null,
    minOrderMinor: 80_000,
    startsAt: isoDaysAgo(5),
    expiresAt: isoDaysFromNow(14),
    maxTotalUses: 500,
    maxUsesPerUser: 2,
    usedCount: 87,
    isActive: true,
    firstOrderOnly: false,
    grantedOnly: false,
    restrictRegions: true,
    taxiRegionIds: [],
    foodRegionIds: ['fr-hcm-q1', 'fr-hcm-btn'],
    createdAt: isoDaysAgo(7),
    updatedAt: isoDaysAgo(1),
  },
  {
    id: 'promo-paused',
    code: 'TAMNGUNG10',
    description: 'Mã tạm dừng — kiểm thử nội bộ',
    discountType: 'percentage',
    discountValue: 10,
    marketId: null,
    marketLabel: 'Mọi thị trường',
    appliesTo: 'rides',
    maxDiscountMinor: 30_000,
    minOrderMinor: null,
    startsAt: isoDaysAgo(2),
    expiresAt: isoDaysFromNow(60),
    maxTotalUses: 100,
    maxUsesPerUser: 1,
    usedCount: 0,
    isActive: false,
    firstOrderOnly: false,
    grantedOnly: true,
    restrictRegions: false,
    taxiRegionIds: [],
    foodRegionIds: [],
    createdAt: isoDaysAgo(3),
    updatedAt: isoDaysAgo(1),
  },
];

let store: AdminPromo[] = seed.map((p) => ({
  ...p,
  taxiRegionIds: [...p.taxiRegionIds],
  foodRegionIds: [...p.foodRegionIds],
}));

export function promoStatus(p: AdminPromo, now = new Date()): PromoStatus {
  if (new Date(p.expiresAt).getTime() < now.getTime()) return 'expired';
  if (!p.isActive) return 'paused';
  if (new Date(p.startsAt).getTime() > now.getTime()) return 'paused';
  return 'live';
}

export function promoStatusLabel(status: PromoStatus): string {
  switch (status) {
    case 'live':
      return 'Đang chạy';
    case 'paused':
      return 'Tạm dừng';
    case 'expired':
      return 'Hết hạn';
  }
}

export function formatDiscount(p: AdminPromo): string {
  if (p.discountType === 'percentage') return `${p.discountValue}%`;
  return `${new Intl.NumberFormat('vi-VN').format(p.discountValue)} đ`;
}

export function formatEndDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(local: string): string {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) throw new Error('Ngày giờ không hợp lệ.');
  return d.toISOString();
}

export async function loadPromoMarkets(): Promise<AdminMarketOption[]> {
  return loadFoodMarkets();
}

export async function loadTaxiRegionsForPromo(): Promise<AdminRegion[]> {
  return loadRegions();
}

export async function loadFoodRegionsForPromo() {
  return loadFoodRegions();
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids.filter(Boolean))];
}

function marketLabelOf(marketId: string | null, markets: AdminMarketOption[]): string {
  if (marketId == null) return 'Mọi thị trường';
  return markets.find((m) => m.id === marketId)?.label ?? marketId;
}

/** Map DB row → AdminPromo. UI-only fields default; description is not a DB column. */
function rowToAdminPromo(row: PromoCodeRow, markets: AdminMarketOption[]): AdminPromo {
  const marketIds = Array.isArray(row.market_ids) ? row.market_ids.map(String) : [];
  const zoneIds = Array.isArray(row.zone_ids) ? row.zone_ids.map(String) : [];
  const marketId = marketIds[0] ?? null;
  const appliesTo = (row.applies_to as PromoAppliesTo) || 'both';
  const restrictRegions = zoneIds.length > 0;
  const taxiRegionIds = restrictRegions && appliesTo !== 'food' ? [...zoneIds] : [];
  const foodRegionIds = restrictRegions && appliesTo !== 'rides' ? [...zoneIds] : [];
  const createdAt = String(row.created_at);

  return {
    id: String(row.id),
    code: String(row.code),
    description: '',
    discountType: row.discount_type as PromoDiscountType,
    discountValue: Number(row.discount_value),
    marketId,
    marketLabel: marketLabelOf(marketId, markets),
    appliesTo,
    maxDiscountMinor: row.max_discount_minor == null ? null : Number(row.max_discount_minor),
    minOrderMinor: row.min_order_minor == null ? null : Number(row.min_order_minor),
    startsAt: String(row.starts_at),
    expiresAt: String(row.expires_at),
    maxTotalUses: row.max_total_uses == null ? null : Number(row.max_total_uses),
    maxUsesPerUser: Number(row.max_uses_per_user ?? 1),
    usedCount: Number(row.used_count ?? 0),
    isActive: Boolean(row.is_active),
    firstOrderOnly: false,
    grantedOnly: false,
    restrictRegions,
    taxiRegionIds,
    foodRegionIds,
    createdAt,
    updatedAt: createdAt,
  };
}

function validatePromoInput(input: PromoInput, editId?: string | null): string {
  const code = input.code.trim().toUpperCase().replace(/\s+/g, '');
  if (!code) throw new Error('Vui lòng nhập mã khuyến mãi.');
  if (!/^[A-Z0-9_-]+$/.test(code)) {
    throw new Error('Mã khuyến mãi chỉ gồm chữ in hoa, số, gạch ngang hoặc gạch dưới.');
  }
  if (input.discountValue <= 0) throw new Error('Giá trị giảm phải lớn hơn 0.');
  if (input.discountType === 'percentage' && input.discountValue > 100) {
    throw new Error('Giảm theo phần trăm không được vượt quá 100%.');
  }
  if (input.discountType === 'fixed' && input.marketId == null) {
    throw new Error('Giảm số tiền cố định yêu cầu chọn một thị trường cụ thể.');
  }
  if (!input.startsAt || !input.expiresAt) {
    throw new Error('Vui lòng chọn ngày bắt đầu và ngày kết thúc.');
  }
  const starts = new Date(input.startsAt).getTime();
  const ends = new Date(input.expiresAt).getTime();
  if (Number.isNaN(starts) || Number.isNaN(ends)) {
    throw new Error('Ngày giờ không hợp lệ.');
  }
  if (ends <= starts) throw new Error('Ngày kết thúc phải sau ngày bắt đầu.');
  if (input.maxUsesPerUser < 1) {
    throw new Error('Số lượt dùng mỗi khách phải từ 1 trở lên.');
  }
  if (input.restrictRegions && input.taxiRegionIds.length === 0 && input.foodRegionIds.length === 0) {
    throw new Error('Vui lòng chọn ít nhất một vùng đặt xe hoặc khu vực giao đồ ăn.');
  }
  void editId;
  return code;
}

function toDbPayload(input: PromoInput, code: string) {
  const zoneIds = input.restrictRegions
    ? uniqueIds([...input.taxiRegionIds, ...input.foodRegionIds])
    : [];
  return {
    code,
    discount_type: input.discountType,
    discount_value: input.discountValue,
    applies_to: input.appliesTo,
    market_ids: input.marketId ? [input.marketId] : [],
    zone_ids: zoneIds,
    max_total_uses: input.maxTotalUses,
    max_uses_per_user: input.maxUsesPerUser,
    min_order_minor: input.minOrderMinor,
    max_discount_minor: input.maxDiscountMinor,
    starts_at: input.startsAt,
    expires_at: input.expiresAt,
    is_active: input.isActive,
  };
}

export async function loadPromosAdmin(): Promise<AdminPromo[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.code.localeCompare(b.code, 'vi'));
  }

  const markets = await loadPromoMarkets();
  const { data, error } = await getSupabase()
    .from('promo_codes')
    .select(PROMO_SELECT)
    .order('code', { ascending: true });
  if (error) throw new Error(`Không tải mã khuyến mãi: ${error.message}`);
  return (data as PromoCodeRow[] | null ?? []).map((row) => rowToAdminPromo(row, markets));
}

export async function getPromo(id: string): Promise<AdminPromo | null> {
  if (isSupabaseMockMode()) {
    return store.find((p) => p.id === id) ?? null;
  }

  const markets = await loadPromoMarkets();
  const { data, error } = await getSupabase()
    .from('promo_codes')
    .select(PROMO_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải mã khuyến mãi: ${error.message}`);
  if (!data) return null;
  return rowToAdminPromo(data as PromoCodeRow, markets);
}

export async function savePromo(input: PromoInput, editId?: string | null): Promise<AdminPromo> {
  const code = validatePromoInput(input, editId);
  assertMockWritable();

  if (!isSupabaseMockMode()) {
    const sb = getSupabase();
    const { data: dupRows, error: dupErr } = await sb
      .from('promo_codes')
      .select('id')
      .eq('code', code)
      .limit(5);
    if (dupErr) throw new Error(`Không kiểm tra mã trùng: ${dupErr.message}`);
    const conflict = (dupRows ?? []).find((r) => String(r.id) !== editId);
    if (conflict) throw new Error('Mã khuyến mãi đã tồn tại. Vui lòng chọn mã khác.');

    const payload = toDbPayload(input, code);
    const markets = await loadPromoMarkets();

    if (editId) {
      const { data, error } = await sb
        .from('promo_codes')
        .update(payload)
        .eq('id', editId)
        .select(PROMO_SELECT)
        .maybeSingle();
      if (error) throw new Error(`Không cập nhật mã khuyến mãi: ${error.message}`);
      if (!data) throw new Error('Không tìm thấy mã khuyến mãi.');
      const mapped = rowToAdminPromo(data as PromoCodeRow, markets);
      // Preserve UI-only form fields for the returned row (not persisted).
      mapped.description = input.description.trim();
      mapped.firstOrderOnly = input.firstOrderOnly;
      mapped.grantedOnly = input.grantedOnly;
      return mapped;
    }

    const { data, error } = await sb
      .from('promo_codes')
      .insert(payload)
      .select(PROMO_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không tạo mã khuyến mãi: ${error.message}`);
    if (!data) throw new Error('Không tạo được mã khuyến mãi.');
    const mapped = rowToAdminPromo(data as PromoCodeRow, markets);
    mapped.description = input.description.trim();
    mapped.firstOrderOnly = input.firstOrderOnly;
    mapped.grantedOnly = input.grantedOnly;
    return mapped;
  }

  const dup = store.find((p) => p.code === code && p.id !== editId);
  if (dup) throw new Error('Mã khuyến mãi đã tồn tại. Vui lòng chọn mã khác.');

  const markets = await loadPromoMarkets();
  const market =
    input.marketId == null ? null : markets.find((m) => m.id === input.marketId) ?? null;
  const now = new Date().toISOString();
  const marketLabel =
    input.marketId == null ? 'Mọi thị trường' : market?.label ?? input.marketId;

  if (editId) {
    const idx = store.findIndex((p) => p.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy mã khuyến mãi.');
    const prev = store[idx]!;
    const next: AdminPromo = {
      ...prev,
      code,
      description: input.description.trim(),
      discountType: input.discountType,
      discountValue: input.discountValue,
      marketId: input.marketId,
      marketLabel,
      appliesTo: input.appliesTo,
      maxDiscountMinor: input.maxDiscountMinor,
      minOrderMinor: input.minOrderMinor,
      startsAt: input.startsAt,
      expiresAt: input.expiresAt,
      maxTotalUses: input.maxTotalUses,
      maxUsesPerUser: input.maxUsesPerUser,
      isActive: input.isActive,
      firstOrderOnly: input.firstOrderOnly,
      grantedOnly: input.grantedOnly,
      restrictRegions: input.restrictRegions,
      taxiRegionIds: [...input.taxiRegionIds],
      foodRegionIds: [...input.foodRegionIds],
      updatedAt: now,
    };
    store[idx] = next;
    syncMockDomain(next);
    return next;
  }

  const row: AdminPromo = {
    id: `promo-${Date.now()}`,
    code,
    description: input.description.trim(),
    discountType: input.discountType,
    discountValue: input.discountValue,
    marketId: input.marketId,
    marketLabel,
    appliesTo: input.appliesTo,
    maxDiscountMinor: input.maxDiscountMinor,
    minOrderMinor: input.minOrderMinor,
    startsAt: input.startsAt,
    expiresAt: input.expiresAt,
    maxTotalUses: input.maxTotalUses,
    maxUsesPerUser: input.maxUsesPerUser,
    usedCount: 0,
    isActive: input.isActive,
    firstOrderOnly: input.firstOrderOnly,
    grantedOnly: input.grantedOnly,
    restrictRegions: input.restrictRegions,
    taxiRegionIds: [...input.taxiRegionIds],
    foodRegionIds: [...input.foodRegionIds],
    createdAt: now,
    updatedAt: now,
  };
  store = [...store, row];
  syncMockDomain(row);
  return row;
}

export async function setPromoActiveAdmin(id: string, isActive: boolean): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('promo_codes')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) throw new Error(`Không cập nhật trạng thái mã: ${error.message}`);
    return;
  }
  const idx = store.findIndex((p) => p.id === id);
  if (idx < 0) throw new Error('Không tìm thấy mã khuyến mãi.');
  const next = { ...store[idx]!, isActive, updatedAt: new Date().toISOString() };
  store[idx] = next;
  syncMockDomain(next);
}

export async function deletePromo(id: string): Promise<void> {
  assertMockWritable();
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase().from('promo_codes').delete().eq('id', id);
    if (error) throw new Error(`Không xóa mã khuyến mãi: ${error.message}`);
    return;
  }
  store = store.filter((p) => p.id !== id);
  if (isSupabaseMockMode()) {
    const mock = getMockStore();
    mock.promos = mock.promos.filter((p) => p.id !== id);
  }
}

function syncMockDomain(p: AdminPromo): void {
  if (!isSupabaseMockMode()) return;
  const mock = getMockStore();
  const domain = {
    id: p.id,
    code: p.code,
    discountType: p.discountType,
    discountValue: p.discountValue,
    appliesTo: p.appliesTo,
    marketIds: p.marketId ? [p.marketId] : [],
    zoneIds: p.restrictRegions ? uniqueIds([...p.taxiRegionIds, ...p.foodRegionIds]) : [],
    maxTotalUses: p.maxTotalUses,
    maxUsesPerUser: p.maxUsesPerUser,
    usedCount: p.usedCount,
    minOrderMinor: p.minOrderMinor,
    maxDiscountMinor: p.maxDiscountMinor,
    startsAt: p.startsAt,
    expiresAt: p.expiresAt,
    isActive: p.isActive,
  };
  const idx = mock.promos.findIndex((x) => x.id === p.id || x.code === p.code);
  if (idx >= 0) mock.promos[idx] = { ...mock.promos[idx]!, ...domain };
  else mock.promos.push(domain);
}
