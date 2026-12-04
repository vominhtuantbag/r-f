import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { loadMarkets, type AdminMarketOption } from './regionsApi';

export type SubscriptionInterval = 'monthly' | 'yearly';

export interface AdminSubscriptionPlan {
  id: string;
  name: string;
  interval: SubscriptionInterval;
  priceMinor: number;
  currencyCode: string;
  currencySymbol: string;
  currencyDecimalPlaces: number;
  rideDiscountPercent: number;
  freeFoodDelivery: boolean;
  freeDeliveryMaxOrdersPerMonth: number | null;
  marketIds: string[];
  marketLabels: string[];
  features: string[];
  isActive: boolean;
  createdAt: string;
}

export interface SubscriptionPlanInput {
  name: string;
  interval: SubscriptionInterval;
  priceMinor: number;
  currencyCode: string;
  currencySymbol: string;
  currencyDecimalPlaces: number;
  rideDiscountPercent: number;
  freeFoodDelivery: boolean;
  freeDeliveryMaxOrdersPerMonth: number | null;
  marketIds: string[];
  features: string[];
  isActive: boolean;
}

export const INTERVAL_LABELS: Record<SubscriptionInterval, string> = {
  monthly: 'Hàng tháng',
  yearly: 'Hàng năm',
};

const PLAN_SELECT =
  'id, name, interval, price_minor, currency_code, currency_symbol, currency_decimal_places, ride_discount_percent, free_food_delivery, free_delivery_max_orders_per_month, market_ids, features, is_active, created_at';

type PlanRow = {
  id: string;
  name: string;
  interval: string;
  price_minor: number;
  currency_code: string;
  currency_symbol: string;
  currency_decimal_places: number;
  ride_discount_percent: number;
  free_food_delivery: boolean;
  free_delivery_max_orders_per_month: number | null;
  market_ids: string[] | null;
  features: string[] | null;
  is_active: boolean;
  created_at: string;
};

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

const seed: AdminSubscriptionPlan[] = [
  {
    id: 'sub-go-plus',
    name: 'Hỏa Tiễn Plus',
    interval: 'monthly',
    priceMinor: 99_000,
    currencyCode: 'VND',
    currencySymbol: '₫',
    currencyDecimalPlaces: 0,
    rideDiscountPercent: 10,
    freeFoodDelivery: true,
    freeDeliveryMaxOrdersPerMonth: 8,
    marketIds: ['mkt-hcm-001'],
    marketLabels: ['TP. Hồ Chí Minh'],
    features: ['Giảm 10% cước xe', 'Miễn phí giao đồ ăn (8 đơn/tháng)'],
    isActive: true,
    createdAt: isoDaysAgo(60),
  },
  {
    id: 'sub-go-pro',
    name: 'Hỏa Tiễn Pro',
    interval: 'yearly',
    priceMinor: 899_000,
    currencyCode: 'VND',
    currencySymbol: '₫',
    currencyDecimalPlaces: 0,
    rideDiscountPercent: 15,
    freeFoodDelivery: true,
    freeDeliveryMaxOrdersPerMonth: 20,
    marketIds: ['mkt-hcm-001', 'mkt-hn-001'],
    marketLabels: ['TP. Hồ Chí Minh', 'Hà Nội'],
    features: ['Giảm 15% cước xe', 'Miễn phí giao đồ ăn (20 đơn/tháng)', 'Ưu tiên hỗ trợ'],
    isActive: true,
    createdAt: isoDaysAgo(45),
  },
  {
    id: 'sub-paused',
    name: 'Gói dùng thử',
    interval: 'monthly',
    priceMinor: 49_000,
    currencyCode: 'VND',
    currencySymbol: '₫',
    currencyDecimalPlaces: 0,
    rideDiscountPercent: 5,
    freeFoodDelivery: false,
    freeDeliveryMaxOrdersPerMonth: null,
    marketIds: [],
    marketLabels: [],
    features: ['Giảm 5% cước xe'],
    isActive: false,
    createdAt: isoDaysAgo(10),
  },
];

let store: AdminSubscriptionPlan[] = seed.map((p) => ({
  ...p,
  marketIds: [...p.marketIds],
  marketLabels: [...p.marketLabels],
  features: [...p.features],
}));

function labelsForMarkets(ids: string[], markets: AdminMarketOption[]): string[] {
  return ids.map((id) => {
    const m = markets.find((x) => x.id === id);
    return m?.label.split(' · ')[0] ?? m?.label ?? id;
  });
}

function rowToAdmin(row: PlanRow, markets: AdminMarketOption[]): AdminSubscriptionPlan {
  const marketIds = Array.isArray(row.market_ids) ? row.market_ids.map(String) : [];
  const features = Array.isArray(row.features) ? row.features.map(String) : [];
  const interval: SubscriptionInterval = row.interval === 'yearly' ? 'yearly' : 'monthly';
  return {
    id: String(row.id),
    name: String(row.name),
    interval,
    priceMinor: Number(row.price_minor) || 0,
    currencyCode: String(row.currency_code || 'VND'),
    currencySymbol: String(row.currency_symbol || '₫'),
    currencyDecimalPlaces: Number(row.currency_decimal_places ?? 0),
    rideDiscountPercent: Number(row.ride_discount_percent) || 0,
    freeFoodDelivery: Boolean(row.free_food_delivery),
    freeDeliveryMaxOrdersPerMonth:
      row.free_delivery_max_orders_per_month == null
        ? null
        : Number(row.free_delivery_max_orders_per_month),
    marketIds,
    marketLabels: labelsForMarkets(marketIds, markets),
    features,
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
  };
}

function validateInput(input: SubscriptionPlanInput): void {
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên gói.');
  if (input.interval !== 'monthly' && input.interval !== 'yearly') {
    throw new Error('Chu kỳ gói không hợp lệ.');
  }
  if (!Number.isFinite(input.priceMinor) || input.priceMinor < 0) {
    throw new Error('Giá gói phải là số không âm.');
  }
  if (!input.currencyCode.trim()) throw new Error('Vui lòng nhập mã tiền tệ.');
  if (
    !Number.isFinite(input.rideDiscountPercent) ||
    input.rideDiscountPercent < 0 ||
    input.rideDiscountPercent > 100
  ) {
    throw new Error('Phần trăm giảm cước phải từ 0 đến 100.');
  }
  if (
    input.freeDeliveryMaxOrdersPerMonth != null &&
    (!Number.isFinite(input.freeDeliveryMaxOrdersPerMonth) ||
      input.freeDeliveryMaxOrdersPerMonth < 0)
  ) {
    throw new Error('Số đơn miễn phí giao mỗi tháng phải là số không âm.');
  }
}

function toDbPayload(input: SubscriptionPlanInput) {
  return {
    name: input.name.trim(),
    interval: input.interval,
    price_minor: Math.round(input.priceMinor),
    currency_code: input.currencyCode.trim().toUpperCase().slice(0, 3),
    currency_symbol: input.currencySymbol.trim() || '₫',
    currency_decimal_places: Math.max(0, Math.floor(input.currencyDecimalPlaces) || 0),
    ride_discount_percent: Number(input.rideDiscountPercent) || 0,
    free_food_delivery: Boolean(input.freeFoodDelivery),
    free_delivery_max_orders_per_month: input.freeDeliveryMaxOrdersPerMonth,
    market_ids: [...new Set(input.marketIds.filter(Boolean))],
    features: input.features.map((f) => f.trim()).filter(Boolean),
    is_active: Boolean(input.isActive),
  };
}

export async function loadSubscriptionMarkets(): Promise<AdminMarketOption[]> {
  return loadMarkets();
}

export async function loadSubscriptionPlans(): Promise<AdminSubscriptionPlan[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  const markets = await loadMarkets();
  const { data, error } = await getSupabase()
    .from('subscription_plans')
    .select(PLAN_SELECT)
    .order('name', { ascending: true });
  if (error) throw new Error(`Không tải gói hội viên: ${error.message}`);
  return ((data ?? []) as PlanRow[]).map((row) => rowToAdmin(row, markets));
}

export async function getSubscriptionPlan(id: string): Promise<AdminSubscriptionPlan | null> {
  if (isSupabaseMockMode()) {
    return store.find((p) => p.id === id) ?? null;
  }

  const markets = await loadMarkets();
  const { data, error } = await getSupabase()
    .from('subscription_plans')
    .select(PLAN_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải gói hội viên: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as PlanRow, markets);
}

export async function saveSubscriptionPlan(
  input: SubscriptionPlanInput,
  editId?: string | null,
): Promise<AdminSubscriptionPlan> {
  validateInput(input);
  assertAdminWritable();

  const markets = await loadMarkets();
  const marketIds = [...new Set(input.marketIds.filter(Boolean))];
  const marketLabels = labelsForMarkets(marketIds, markets);
  const features = input.features.map((f) => f.trim()).filter(Boolean);

  if (isSupabaseMockMode()) {
    const id = editId ?? `sub-${Date.now()}`;
    const next: AdminSubscriptionPlan = {
      id,
      name: input.name.trim(),
      interval: input.interval,
      priceMinor: Math.round(input.priceMinor),
      currencyCode: input.currencyCode.trim().toUpperCase().slice(0, 3),
      currencySymbol: input.currencySymbol.trim() || '₫',
      currencyDecimalPlaces: Math.max(0, Math.floor(input.currencyDecimalPlaces) || 0),
      rideDiscountPercent: Number(input.rideDiscountPercent) || 0,
      freeFoodDelivery: Boolean(input.freeFoodDelivery),
      freeDeliveryMaxOrdersPerMonth: input.freeDeliveryMaxOrdersPerMonth,
      marketIds,
      marketLabels,
      features,
      isActive: Boolean(input.isActive),
      createdAt: store.find((p) => p.id === id)?.createdAt ?? new Date().toISOString(),
    };
    const idx = store.findIndex((p) => p.id === id);
    if (idx >= 0) store[idx] = next;
    else store.push(next);
    return next;
  }

  const payload = toDbPayload(input);
  const sb = getSupabase();
  if (editId) {
    const { data, error } = await sb
      .from('subscription_plans')
      .update(payload)
      .eq('id', editId)
      .select(PLAN_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật gói: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy gói hội viên.');
    return rowToAdmin(data as PlanRow, markets);
  }

  const { data, error } = await sb
    .from('subscription_plans')
    .insert(payload)
    .select(PLAN_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Không tạo gói: ${error.message}`);
  if (!data) throw new Error('Không tạo được gói hội viên.');
  return rowToAdmin(data as PlanRow, markets);
}

export async function setSubscriptionPlanActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable();

  if (isSupabaseMockMode()) {
    const row = store.find((p) => p.id === id);
    if (row) row.isActive = isActive;
    return;
  }

  const { error } = await getSupabase()
    .from('subscription_plans')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật trạng thái: ${error.message}`);
}

export async function deleteSubscriptionPlan(id: string): Promise<void> {
  assertAdminWritable();

  if (isSupabaseMockMode()) {
    store = store.filter((p) => p.id !== id);
    return;
  }

  const { error } = await getSupabase().from('subscription_plans').delete().eq('id', id);
  if (error) throw new Error(`Không xóa gói: ${error.message}`);
}

export function formatPlanPrice(p: AdminSubscriptionPlan): string {
  const amount = new Intl.NumberFormat('vi-VN').format(p.priceMinor);
  const sym = p.currencySymbol === '₫' ? 'đ' : p.currencySymbol;
  return `${amount} ${sym}`;
}
