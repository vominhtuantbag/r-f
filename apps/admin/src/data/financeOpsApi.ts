import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { loadFoodMarkets } from './foodCatalogApi';
import type { AdminMarketOption } from './regionsApi';

/* ─── Withdrawals ─── */

export type WithdrawalStatus = 'pending' | 'paid' | 'rejected';
export type PayoutMethod = 'bank' | 'manual' | 'wallet' | '';

export interface WithdrawalRequest {
  id: string;
  requestNo: number;
  partyId: string;
  partyName: string;
  partyPhone: string | null;
  amountMinor: number;
  currencyCode: string;
  payoutMethod: PayoutMethod;
  status: WithdrawalStatus;
  requestedAt: string;
  payoutRef: string | null;
  rejectReason: string | null;
  kind: 'driver' | 'restaurant';
}

export const WITHDRAWAL_STATUS_LABELS: Record<WithdrawalStatus, string> = {
  pending: 'Chờ duyệt',
  paid: 'Đã chi',
  rejected: 'Từ chối',
};

export const PAYOUT_METHOD_LABELS: Record<Exclude<PayoutMethod, ''>, string> = {
  bank: 'Chuyển khoản ngân hàng',
  manual: 'Thủ công',
  wallet: 'Ví nội bộ',
};

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const driverWithdrawalsSeed: WithdrawalRequest[] = [
  {
    id: 'dw-7',
    requestNo: 7,
    partyId: 'drv-001',
    partyName: 'Nguyễn Văn Hùng',
    partyPhone: '09••••••••34',
    amountMinor: 1_300_000,
    currencyCode: 'VND',
    payoutMethod: '',
    status: 'pending',
    requestedAt: daysAgo(90),
    payoutRef: null,
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-6',
    requestNo: 6,
    partyId: 'drv-002',
    partyName: 'Trần Minh Tuấn',
    partyPhone: '09••••••••91',
    amountMinor: 850_000,
    currencyCode: 'VND',
    payoutMethod: 'manual',
    status: 'pending',
    requestedAt: daysAgo(95),
    payoutRef: null,
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-5',
    requestNo: 5,
    partyId: 'drv-003',
    partyName: 'Lê Thị Mai',
    partyPhone: '09••••••••12',
    amountMinor: 500_000,
    currencyCode: 'VND',
    payoutMethod: 'bank',
    status: 'pending',
    requestedAt: daysAgo(100),
    payoutRef: null,
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-4',
    requestNo: 4,
    partyId: 'drv-004',
    partyName: 'Phạm Quốc Bảo',
    partyPhone: '09••••••••67',
    amountMinor: 2_000_000,
    currencyCode: 'VND',
    payoutMethod: '',
    status: 'pending',
    requestedAt: daysAgo(110),
    payoutRef: null,
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-3',
    requestNo: 3,
    partyId: 'drv-005',
    partyName: 'Hoàng Anh Đức',
    partyPhone: '09••••••••44',
    amountMinor: 320_000,
    currencyCode: 'VND',
    payoutMethod: 'bank',
    status: 'pending',
    requestedAt: daysAgo(120),
    payoutRef: null,
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-2',
    requestNo: 2,
    partyId: 'drv-001',
    partyName: 'Nguyễn Văn Hùng',
    partyPhone: '09••••••••34',
    amountMinor: 1_500_000,
    currencyCode: 'VND',
    payoutMethod: 'manual',
    status: 'paid',
    requestedAt: daysAgo(200),
    payoutRef: 'PAY-2025-8821',
    rejectReason: null,
    kind: 'driver',
  },
  {
    id: 'dw-1',
    requestNo: 1,
    partyId: 'drv-006',
    partyName: 'Vũ Thành Nam',
    partyPhone: '09••••••••08',
    amountMinor: 400_000,
    currencyCode: 'VND',
    payoutMethod: 'bank',
    status: 'rejected',
    requestedAt: daysAgo(365),
    payoutRef: null,
    rejectReason: 'Thông tin ngân hàng không khớp',
    kind: 'driver',
  },
];

const restaurantWithdrawalsSeed: WithdrawalRequest[] = [
  {
    id: 'rw-2',
    requestNo: 2,
    partyId: 'rst-001',
    partyName: 'Phở Bình Dân Q1',
    partyPhone: '09••••••••18',
    amountMinor: 2_500_000,
    currencyCode: 'VND',
    payoutMethod: '',
    status: 'pending',
    requestedAt: daysAgo(60),
    payoutRef: null,
    rejectReason: null,
    kind: 'restaurant',
  },
  {
    id: 'rw-1',
    requestNo: 1,
    partyId: 'rst-002',
    partyName: 'Cơm tấm Sài Gòn',
    partyPhone: '09••••••••52',
    amountMinor: 1_800_000,
    currencyCode: 'VND',
    payoutMethod: '',
    status: 'pending',
    requestedAt: daysAgo(62),
    payoutRef: null,
    rejectReason: null,
    kind: 'restaurant',
  },
];

/** Live ops: no seeded fake withdrawals. Mock env keeps demo rows. */
let driverStore = isSupabaseMockMode()
  ? driverWithdrawalsSeed.map((r) => ({ ...r }))
  : [];
let restaurantStore = isSupabaseMockMode()
  ? restaurantWithdrawalsSeed.map((r) => ({ ...r }))
  : [];

export function formatMoneyMinor(amount: number, currencyCode: string): string {
  if (currencyCode === 'VND') {
    return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
  }
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount / 100)} ${currencyCode}`;
}

export function formatSignedMoney(amount: number, currencyCode: string): string {
  const abs = formatMoneyMinor(Math.abs(amount), currencyCode);
  return amount >= 0 ? `+${abs}` : `-${abs}`;
}

export function parseDateStart(yyyyMmDd: string): number | null {
  if (!yyyyMmDd) return null;
  const d = new Date(`${yyyyMmDd}T00:00:00`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

export function parseDateEnd(yyyyMmDd: string): number | null {
  if (!yyyyMmDd) return null;
  const d = new Date(`${yyyyMmDd}T23:59:59.999`);
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function viErr(error: { message?: string } | null, fallback: string): Error {
  return new Error(error?.message?.trim() || fallback);
}

function fullName(last: string, first: string): string {
  return `${last} ${first}`.trim() || '—';
}

function mapPayoutMethod(raw: unknown): PayoutMethod {
  const v = String(raw ?? '').toLowerCase();
  if (v === 'bank' || v === 'manual' || v === 'wallet') return v;
  return '';
}

function mapWithdrawalStatus(raw: unknown): WithdrawalStatus {
  const v = String(raw ?? '');
  if (v === 'paid') return 'paid';
  if (v === 'rejected') return 'rejected';
  // pending + approved both treated as awaiting payout in admin UI
  return 'pending';
}

function detailsObj(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

async function loadLiveDriverWithdrawals(): Promise<WithdrawalRequest[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('withdrawal_requests')
    .select(
      'id, driver_id, amount_minor, currency_code, status, payout_method, payout_details, processed_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw viErr(error, 'Không tải được yêu cầu rút tiền tài xế.');

  const rows = data ?? [];
  const driverIds = [...new Set(rows.map((r) => String(r.driver_id)))];
  const profileMap = new Map<string, { first_name: string; last_name: string; phone: string | null }>();
  if (driverIds.length) {
    const { data: profiles, error: pErr } = await sb
      .from('profiles')
      .select('id, first_name, last_name, phone')
      .in('id', driverIds);
    if (pErr) throw viErr(pErr, 'Không tải được hồ sơ tài xế.');
    for (const p of profiles ?? []) {
      profileMap.set(String(p.id), {
        first_name: String(p.first_name ?? ''),
        last_name: String(p.last_name ?? ''),
        phone: (p.phone as string | null) ?? null,
      });
    }
  }

  // Ascending created_at for stable request numbers
  const chronological = [...rows].sort(
    (a, b) => new Date(String(a.created_at)).getTime() - new Date(String(b.created_at)).getTime(),
  );
  const requestNoById = new Map<string, number>();
  chronological.forEach((r, i) => requestNoById.set(String(r.id), i + 1));

  return rows.map((r) => {
    const profile = profileMap.get(String(r.driver_id));
    const details = detailsObj(r.payout_details);
    const payoutRef =
      typeof details.payout_ref === 'string'
        ? details.payout_ref
        : typeof details.payoutRef === 'string'
          ? details.payoutRef
          : null;
    const rejectReason =
      typeof details.reject_reason === 'string'
        ? details.reject_reason
        : typeof details.rejectReason === 'string'
          ? details.rejectReason
          : null;
    return {
      id: String(r.id),
      requestNo: requestNoById.get(String(r.id)) ?? 0,
      partyId: String(r.driver_id),
      partyName: profile ? fullName(profile.last_name, profile.first_name) : 'Tài xế',
      partyPhone: profile?.phone ?? null,
      amountMinor: Number(r.amount_minor ?? 0),
      currencyCode: String(r.currency_code ?? 'VND'),
      payoutMethod: mapPayoutMethod(r.payout_method),
      status: mapWithdrawalStatus(r.status),
      requestedAt: String(r.created_at),
      payoutRef,
      rejectReason,
      kind: 'driver' as const,
    };
  });
}

export async function loadDriverWithdrawals(): Promise<WithdrawalRequest[]> {
  if (isSupabaseMockMode()) {
    return [...driverStore].sort((a, b) => b.requestNo - a.requestNo);
  }
  return loadLiveDriverWithdrawals();
}

async function loadLiveRestaurantWithdrawals(): Promise<WithdrawalRequest[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('restaurant_withdrawal_requests')
    .select(
      'id, restaurant_id, amount_minor, currency_code, status, payout_method, payout_details, review_note, processed_at, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw viErr(error, 'Không tải được yêu cầu rút tiền quán ăn.');

  const rows = data ?? [];
  const restaurantIds = [...new Set(rows.map((r) => String(r.restaurant_id)))];
  const restaurantMap = new Map<string, { name: string; phone: string | null }>();
  if (restaurantIds.length) {
    const { data: restaurants, error: rErr } = await sb
      .from('restaurants')
      .select('id, name')
      .in('id', restaurantIds);
    if (rErr) throw viErr(rErr, 'Không tải được danh sách quán ăn.');
    for (const r of restaurants ?? []) {
      restaurantMap.set(String(r.id), {
        name: String(r.name ?? 'Quán ăn'),
        phone: null,
      });
    }
  }

  const chronological = [...rows].sort(
    (a, b) => new Date(String(a.created_at)).getTime() - new Date(String(b.created_at)).getTime(),
  );
  const requestNoById = new Map<string, number>();
  chronological.forEach((r, i) => requestNoById.set(String(r.id), i + 1));

  return rows.map((r) => {
    const shop = restaurantMap.get(String(r.restaurant_id));
    const details = detailsObj(r.payout_details);
    const payoutRef =
      typeof details.payout_ref === 'string'
        ? details.payout_ref
        : typeof details.payoutRef === 'string'
          ? details.payoutRef
          : null;
    const rejectReason =
      (typeof r.review_note === 'string' && r.review_note.trim()
        ? r.review_note
        : null) ??
      (typeof details.reject_reason === 'string'
        ? details.reject_reason
        : typeof details.rejectReason === 'string'
          ? details.rejectReason
          : null);
    return {
      id: String(r.id),
      requestNo: requestNoById.get(String(r.id)) ?? 0,
      partyId: String(r.restaurant_id),
      partyName: shop?.name ?? 'Quán ăn',
      partyPhone: shop?.phone ?? null,
      amountMinor: Number(r.amount_minor ?? 0),
      currencyCode: String(r.currency_code ?? 'VND'),
      payoutMethod: mapPayoutMethod(r.payout_method),
      status: mapWithdrawalStatus(r.status),
      requestedAt: String(r.created_at),
      payoutRef,
      rejectReason,
      kind: 'restaurant' as const,
    };
  });
}

export async function loadRestaurantWithdrawals(): Promise<WithdrawalRequest[]> {
  if (isSupabaseMockMode()) {
    return [...restaurantStore].sort((a, b) => b.requestNo - a.requestNo);
  }
  return loadLiveRestaurantWithdrawals();
}

export async function reviewWithdrawal(
  kind: 'driver' | 'restaurant',
  id: string,
  decision: 'paid' | 'rejected',
  opts: { payoutMethod?: PayoutMethod; payoutRef?: string; rejectReason?: string },
): Promise<void> {
  assertAdminWritable(decision === 'paid' ? 'duyệt rút tiền' : 'từ chối rút tiền');

  if (isSupabaseMockMode()) {
    const store = kind === 'driver' ? driverStore : restaurantStore;
    const idx = store.findIndex((r) => r.id === id);
    if (idx < 0) throw new Error('Không tìm thấy yêu cầu rút tiền.');
    const prev = store[idx]!;
    if (decision === 'paid') {
      store[idx] = {
        ...prev,
        status: 'paid',
        payoutMethod: opts.payoutMethod || prev.payoutMethod || 'manual',
        payoutRef: opts.payoutRef?.trim() || prev.payoutRef,
        rejectReason: null,
      };
    } else {
      if (!opts.rejectReason?.trim()) {
        throw new Error('Vui lòng nhập lý do từ chối.');
      }
      store[idx] = {
        ...prev,
        status: 'rejected',
        rejectReason: opts.rejectReason.trim(),
      };
    }
    if (kind === 'driver') driverStore = [...store];
    else restaurantStore = [...store];
    return;
  }

  const sb = getSupabase();
  const processedAt = new Date().toISOString();

  if (kind === 'restaurant') {
    const { data: existing, error: loadErr } = await sb
      .from('restaurant_withdrawal_requests')
      .select('id, status, payout_method, payout_details, review_note')
      .eq('id', id)
      .maybeSingle();
    if (loadErr) throw viErr(loadErr, 'Không tải được yêu cầu rút tiền.');
    if (!existing) throw new Error('Không tìm thấy yêu cầu rút tiền.');

    const currentStatus = String(existing.status);
    if (currentStatus === 'paid' || currentStatus === 'rejected') {
      throw new Error('Yêu cầu này đã được xử lý.');
    }

    const prevDetails = detailsObj(existing.payout_details);
    if (decision === 'paid') {
      const method = opts.payoutMethod || mapPayoutMethod(existing.payout_method) || 'manual';
      const payoutRef = opts.payoutRef?.trim() || null;
      const { error } = await sb
        .from('restaurant_withdrawal_requests')
        .update({
          status: 'paid',
          payout_method: method || 'manual',
          payout_details: {
            ...prevDetails,
            payout_ref: payoutRef,
            reject_reason: null,
          },
          review_note: null,
          processed_at: processedAt,
        })
        .eq('id', id);
      if (error) throw viErr(error, 'Không duyệt được yêu cầu rút tiền.');
      return;
    }

    if (!opts.rejectReason?.trim()) {
      throw new Error('Vui lòng nhập lý do từ chối.');
    }
    const { error } = await sb
      .from('restaurant_withdrawal_requests')
      .update({
        status: 'rejected',
        payout_details: {
          ...prevDetails,
          reject_reason: opts.rejectReason.trim(),
          payout_ref: null,
        },
        review_note: opts.rejectReason.trim(),
        processed_at: processedAt,
      })
      .eq('id', id);
    if (error) throw viErr(error, 'Không từ chối được yêu cầu rút tiền.');
    return;
  }

  const { data: existing, error: loadErr } = await sb
    .from('withdrawal_requests')
    .select('id, status, payout_method, payout_details')
    .eq('id', id)
    .maybeSingle();
  if (loadErr) throw viErr(loadErr, 'Không tải được yêu cầu rút tiền.');
  if (!existing) throw new Error('Không tìm thấy yêu cầu rút tiền.');

  const currentStatus = String(existing.status);
  if (currentStatus === 'paid' || currentStatus === 'rejected') {
    throw new Error('Yêu cầu này đã được xử lý.');
  }

  const prevDetails = detailsObj(existing.payout_details);

  if (decision === 'paid') {
    const method = opts.payoutMethod || mapPayoutMethod(existing.payout_method) || 'manual';
    const payoutRef = opts.payoutRef?.trim() || null;
    const nextDetails = {
      ...prevDetails,
      payout_ref: payoutRef,
      reject_reason: null,
    };
    const { error } = await sb
      .from('withdrawal_requests')
      .update({
        status: 'paid',
        payout_method: method || 'manual',
        payout_details: nextDetails,
        processed_at: processedAt,
      })
      .eq('id', id);
    if (error) throw viErr(error, 'Không duyệt được yêu cầu rút tiền.');
    return;
  }

  if (!opts.rejectReason?.trim()) {
    throw new Error('Vui lòng nhập lý do từ chối.');
  }
  const nextDetails = {
    ...prevDetails,
    reject_reason: opts.rejectReason.trim(),
    payout_ref: null,
  };
  const { error } = await sb
    .from('withdrawal_requests')
    .update({
      status: 'rejected',
      payout_details: nextDetails,
      processed_at: processedAt,
    })
    .eq('id', id);
  if (error) throw viErr(error, 'Không từ chối được yêu cầu rút tiền.');
}

/* ─── Finance reports ─── */

export type ReportPeriod = 'today' | '7d' | 'this_month' | 'last_month' | 'custom';

export interface FinanceReportBundle {
  periodLabel: string;
  ride: {
    trips: number;
    grossFaresMinor: number;
    platformCommissionMinor: number;
    driverEarningsMinor: number;
  };
  food: {
    ordersDelivered: number;
    itemSubtotalMinor: number;
    deliveryFeesMinor: number;
    platformFeesMinor: number;
    taxMinor: number;
    orderTotalsMinor: number;
  };
  restaurantSettlement: {
    ordersCredited: number;
    restaurantCount: number;
    itemSubtotalCreditedMinor: number;
    commissionKeptMinor: number;
    owedToRestaurantsMinor: number;
  };
  paymentsByMethod: Array<{ method: string; amountMinor: number; count: number }>;
  driverCash: {
    cashTrips: number;
    cashCollectedOnTripsMinor: number;
    commissionFromWalletsMinor: number;
    cashFoodOrders: number;
    cashCollectedOnFoodMinor: number;
    remittanceFromWalletsMinor: number;
    driversBelowZero: number;
    owedByDriversMinor: number;
  };
  walletLiability: {
    heldForRidersMinor: number;
    ridersWithBalance: number;
    heldForDriversMinor: number;
    driversWithBalance: number;
    totalHeldMinor: number;
    owedByDriversMinor: number;
  };
}

export const PERIOD_LABELS: Record<ReportPeriod, string> = {
  today: 'Hôm nay',
  '7d': '7 ngày qua',
  this_month: 'Tháng này',
  last_month: 'Tháng trước',
  custom: 'Tùy chỉnh',
};

const RIDE_COMMISSION_RATE = 0.18;
const FOOD_PLATFORM_FEE_RATE = 0.12;
const FOOD_TAX_RATE = 0.05;

function periodBounds(period: ReportPeriod): { from: Date; to: Date } {
  const now = new Date();
  const to = new Date(now);
  if (period === 'today') {
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { from, to };
  }
  if (period === '7d') {
    const from = new Date(now);
    from.setDate(from.getDate() - 6);
    from.setHours(0, 0, 0, 0);
    return { from, to };
  }
  if (period === 'last_month') {
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return { from, to: end };
  }
  // this_month + custom fallback → month to date
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return { from, to };
}

function periodRangeLabel(period: ReportPeriod): string {
  const now = new Date();
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('vi-VN', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  if (period === 'today') return `${fmt(now)} · Asia/Ho_Chi_Minh`;
  if (period === '7d') {
    const from = new Date(now);
    from.setDate(from.getDate() - 6);
    return `${fmt(from)} – ${fmt(now)} · Asia/Ho_Chi_Minh`;
  }
  if (period === 'last_month') {
    const from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const end = new Date(now.getFullYear(), now.getMonth(), 0);
    return `${fmt(from)} – ${fmt(end)} · Asia/Ho_Chi_Minh`;
  }
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  return `${fmt(from)} – ${fmt(now)} · Asia/Ho_Chi_Minh`;
}

function paymentMethodLabel(raw: string): string {
  const v = raw.toLowerCase();
  if (v === 'cash') return 'Tiền mặt';
  if (v === 'wallet') return 'Ví / Chuyển khoản';
  if (v === 'card' || v === 'stripe' || v === 'paypal' || v === 'razorpay' || v === 'myfatoorah') {
    return 'Thẻ / Cổng thanh toán';
  }
  return raw || 'Khác';
}

function mockFinanceReport(period: ReportPeriod, convertToVnd: boolean): FinanceReportBundle {
  const scale = convertToVnd ? 1 : 1;
  const base = period === 'today' ? 0.12 : period === '7d' ? 0.35 : period === 'last_month' ? 0.92 : 1;
  return {
    periodLabel: periodRangeLabel(period),
    ride: {
      trips: Math.round(1280 * base),
      grossFaresMinor: Math.round(186_500_000 * base * scale),
      platformCommissionMinor: Math.round(28_000_000 * base * scale),
      driverEarningsMinor: Math.round(158_500_000 * base * scale),
    },
    food: {
      ordersDelivered: Math.round(920 * base),
      itemSubtotalMinor: Math.round(142_000_000 * base * scale),
      deliveryFeesMinor: Math.round(18_400_000 * base * scale),
      platformFeesMinor: Math.round(12_600_000 * base * scale),
      taxMinor: Math.round(8_200_000 * base * scale),
      orderTotalsMinor: Math.round(181_200_000 * base * scale),
    },
    restaurantSettlement: {
      ordersCredited: Math.round(880 * base),
      restaurantCount: Math.round(64 * Math.max(base, 0.5)),
      itemSubtotalCreditedMinor: Math.round(135_000_000 * base * scale),
      commissionKeptMinor: Math.round(20_250_000 * base * scale),
      owedToRestaurantsMinor: Math.round(114_750_000 * base * scale),
    },
    paymentsByMethod: [
      {
        method: 'Tiền mặt',
        amountMinor: Math.round(98_400_000 * base * scale),
        count: Math.round(740 * base),
      },
      {
        method: 'Ví / Chuyển khoản',
        amountMinor: Math.round(269_300_000 * base * scale),
        count: Math.round(1460 * base),
      },
    ],
    driverCash: {
      cashTrips: Math.round(420 * base),
      cashCollectedOnTripsMinor: Math.round(52_000_000 * base * scale),
      commissionFromWalletsMinor: Math.round(7_800_000 * base * scale),
      cashFoodOrders: Math.round(210 * base),
      cashCollectedOnFoodMinor: Math.round(31_500_000 * base * scale),
      remittanceFromWalletsMinor: Math.round(4_200_000 * base * scale),
      driversBelowZero: 3,
      owedByDriversMinor: 1_285_000 * scale,
    },
    walletLiability: {
      heldForRidersMinor: Math.round(24_600_000 * scale),
      ridersWithBalance: 186,
      heldForDriversMinor: Math.round(48_900_000 * scale),
      driversWithBalance: 94,
      totalHeldMinor: Math.round(73_500_000 * scale),
      owedByDriversMinor: 1_285_000 * scale,
    },
  };
}

async function loadLiveFinanceReport(
  period: ReportPeriod,
  marketId: string,
): Promise<FinanceReportBundle> {
  const sb = getSupabase();
  const { from, to } = periodBounds(period);
  const fromIso = from.toISOString();
  const toIso = to.toISOString();
  const marketFilter = marketId && marketId !== 'all' ? marketId : null;

  let ridesQuery = sb
    .from('rides')
    .select('id, final_fare_minor, estimated_fare_minor, payment_method, driver_id, market_id')
    .eq('status', 'completed')
    .gte('created_at', fromIso)
    .lte('created_at', toIso)
    .limit(5000);
  if (marketFilter) ridesQuery = ridesQuery.eq('market_id', marketFilter);

  let foodQuery = sb
    .from('food_orders')
    .select(
      'id, restaurant_id, subtotal_minor, delivery_fee_minor, discount_minor, total_minor, payment_method, market_id',
    )
    .eq('status', 'delivered')
    .gte('created_at', fromIso)
    .lte('created_at', toIso)
    .limit(5000);
  if (marketFilter) foodQuery = foodQuery.eq('market_id', marketFilter);

  const [ridesRes, foodRes, profilesRes] = await Promise.all([
    ridesQuery,
    foodQuery,
    sb
      .from('profiles')
      .select('id, role, wallet_balance_minor')
      .in('role', ['rider', 'driver'])
      .limit(5000),
  ]);

  if (ridesRes.error) throw viErr(ridesRes.error, 'Không tải được báo cáo chuyến xe.');
  if (foodRes.error) throw viErr(foodRes.error, 'Không tải được báo cáo đơn đồ ăn.');
  if (profilesRes.error) throw viErr(profilesRes.error, 'Không tải được số dư ví.');

  const rides = ridesRes.data ?? [];
  const orders = foodRes.data ?? [];
  const profiles = profilesRes.data ?? [];

  const fareOf = (r: (typeof rides)[number]) =>
    Number(r.final_fare_minor ?? r.estimated_fare_minor ?? 0);

  const grossFaresMinor = rides.reduce((s, r) => s + fareOf(r), 0);
  const platformCommissionMinor = Math.round(grossFaresMinor * RIDE_COMMISSION_RATE);
  const driverEarningsMinor = grossFaresMinor - platformCommissionMinor;

  const itemSubtotalMinor = orders.reduce((s, o) => s + Number(o.subtotal_minor ?? 0), 0);
  const deliveryFeesMinor = orders.reduce((s, o) => s + Number(o.delivery_fee_minor ?? 0), 0);
  const orderTotalsMinor = orders.reduce((s, o) => s + Number(o.total_minor ?? 0), 0);
  const platformFeesMinor = Math.round(itemSubtotalMinor * FOOD_PLATFORM_FEE_RATE);
  const taxMinor = Math.round(itemSubtotalMinor * FOOD_TAX_RATE);
  const restaurantIds = new Set(orders.map((o) => String(o.restaurant_id)));
  const owedToRestaurantsMinor = Math.max(0, itemSubtotalMinor - platformFeesMinor);

  const methodMap = new Map<string, { amountMinor: number; count: number }>();
  const bumpMethod = (raw: string, amount: number) => {
    const label = paymentMethodLabel(raw);
    const prev = methodMap.get(label) ?? { amountMinor: 0, count: 0 };
    methodMap.set(label, {
      amountMinor: prev.amountMinor + amount,
      count: prev.count + 1,
    });
  };
  for (const r of rides) bumpMethod(String(r.payment_method ?? 'cash'), fareOf(r));
  for (const o of orders) bumpMethod(String(o.payment_method ?? 'cash'), Number(o.total_minor ?? 0));

  const cashRides = rides.filter((r) => String(r.payment_method).toLowerCase() === 'cash');
  const cashFood = orders.filter((o) => String(o.payment_method).toLowerCase() === 'cash');
  const cashTripsMinor = cashRides.reduce((s, r) => s + fareOf(r), 0);
  const cashFoodMinor = cashFood.reduce((s, o) => s + Number(o.total_minor ?? 0), 0);

  const riders = profiles.filter((p) => p.role === 'rider');
  const drivers = profiles.filter((p) => p.role === 'driver');
  const riderBalances = riders.map((p) => Number(p.wallet_balance_minor ?? 0));
  const driverBalances = drivers.map((p) => Number(p.wallet_balance_minor ?? 0));
  const heldForRidersMinor = riderBalances.reduce((s, n) => s + Math.max(0, n), 0);
  const heldForDriversMinor = driverBalances.reduce((s, n) => s + Math.max(0, n), 0);
  // Schema enforces wallet_balance_minor >= 0; keep field for UI parity.
  const owedByDriversMinor = 0;

  return {
    periodLabel: periodRangeLabel(period),
    ride: {
      trips: rides.length,
      grossFaresMinor,
      platformCommissionMinor,
      driverEarningsMinor,
    },
    food: {
      ordersDelivered: orders.length,
      itemSubtotalMinor,
      deliveryFeesMinor,
      platformFeesMinor,
      taxMinor,
      orderTotalsMinor,
    },
    restaurantSettlement: {
      ordersCredited: orders.length,
      restaurantCount: restaurantIds.size,
      itemSubtotalCreditedMinor: itemSubtotalMinor,
      commissionKeptMinor: platformFeesMinor,
      owedToRestaurantsMinor,
    },
    paymentsByMethod: [...methodMap.entries()].map(([method, v]) => ({
      method,
      amountMinor: v.amountMinor,
      count: v.count,
    })),
    driverCash: {
      cashTrips: cashRides.length,
      cashCollectedOnTripsMinor: cashTripsMinor,
      commissionFromWalletsMinor: Math.round(cashTripsMinor * RIDE_COMMISSION_RATE),
      cashFoodOrders: cashFood.length,
      cashCollectedOnFoodMinor: cashFoodMinor,
      remittanceFromWalletsMinor: Math.round(cashFoodMinor * FOOD_PLATFORM_FEE_RATE),
      driversBelowZero: 0,
      owedByDriversMinor,
    },
    walletLiability: {
      heldForRidersMinor,
      ridersWithBalance: riderBalances.filter((n) => n > 0).length,
      heldForDriversMinor,
      driversWithBalance: driverBalances.filter((n) => n > 0).length,
      totalHeldMinor: heldForRidersMinor + heldForDriversMinor,
      owedByDriversMinor,
    },
  };
}

export async function loadFinanceMarkets(): Promise<AdminMarketOption[]> {
  return loadFoodMarkets();
}

export async function loadFinanceReport(
  period: ReportPeriod,
  marketId: string,
  convertToVnd: boolean,
): Promise<FinanceReportBundle> {
  if (isSupabaseMockMode()) {
    return mockFinanceReport(period, convertToVnd);
  }
  void convertToVnd;
  return loadLiveFinanceReport(period, marketId);
}

/* ─── Wallet ledger ─── */

export type LedgerDirection = 'credit' | 'debit';
export type LedgerOwnerRole = 'rider' | 'driver';
export type LedgerStatus = 'completed' | 'processing' | 'failed';

export interface WalletLedgerEntry {
  id: string;
  ownerName: string;
  ownerRole: LedgerOwnerRole;
  ownerPhone: string | null;
  description: string;
  reference: string;
  amountMinor: number;
  currencyCode: string;
  direction: LedgerDirection;
  status: LedgerStatus;
  createdAt: string;
}

export const LEDGER_STATUS_LABELS: Record<LedgerStatus, string> = {
  completed: 'Hoàn tất',
  processing: 'Đang xử lý',
  failed: 'Thất bại',
};

export const OWNER_ROLE_LABELS: Record<LedgerOwnerRole, string> = {
  rider: 'Khách hàng',
  driver: 'Tài xế',
};

const ledgerSeed: WalletLedgerEntry[] = [
  {
    id: 'wl-1',
    ownerName: 'Nguyễn Văn Hùng',
    ownerRole: 'driver',
    ownerPhone: '09••••••••37',
    description: 'Đối soát COD đơn đồ ăn #121',
    reference: 'Tiền mặt · Đơn đồ ăn #121',
    amountMinor: -345_000,
    currencyCode: 'VND',
    direction: 'debit',
    status: 'completed',
    createdAt: daysAgo(14),
  },
  {
    id: 'wl-2',
    ownerName: 'Trần Thị Hoa',
    ownerRole: 'rider',
    ownerPhone: '09••••••••12',
    description: 'Hoàn tiền hỗ trợ chuyến #358',
    reference: 'Hỗ trợ · Chuyến #358',
    amountMinor: 50_000,
    currencyCode: 'VND',
    direction: 'credit',
    status: 'completed',
    createdAt: daysAgo(14),
  },
  {
    id: 'wl-3',
    ownerName: 'Lê Thị Mai',
    ownerRole: 'driver',
    ownerPhone: '09••••••••91',
    description: 'Thu nhập chuyến #902',
    reference: 'Ví · Chuyến #902',
    amountMinor: 128_000,
    currencyCode: 'VND',
    direction: 'credit',
    status: 'completed',
    createdAt: daysAgo(16),
  },
  {
    id: 'wl-4',
    ownerName: 'Phạm Quốc Bảo',
    ownerRole: 'driver',
    ownerPhone: '09••••••••67',
    description: 'Hoa hồng chuyến tiền mặt #771',
    reference: 'Hoa hồng · Chuyến #771',
    amountMinor: -22_000,
    currencyCode: 'VND',
    direction: 'debit',
    status: 'completed',
    createdAt: daysAgo(20),
  },
  {
    id: 'wl-5',
    ownerName: 'An Nguyễn',
    ownerRole: 'rider',
    ownerPhone: '09••••••••55',
    description: 'Nạp ví khách hàng',
    reference: 'Nạp tiền · Ví',
    amountMinor: 500_000,
    currencyCode: 'VND',
    direction: 'credit',
    status: 'completed',
    createdAt: daysAgo(22),
  },
  {
    id: 'wl-6',
    ownerName: 'Hoàng Anh Đức',
    ownerRole: 'driver',
    ownerPhone: '09••••••••44',
    description: 'Chi trả rút tiền #2',
    reference: 'Rút tiền · PAY-2025-8821',
    amountMinor: -1_500_000,
    currencyCode: 'VND',
    direction: 'debit',
    status: 'completed',
    createdAt: daysAgo(30),
  },
  {
    id: 'wl-7',
    ownerName: 'Minh Rider',
    ownerRole: 'rider',
    ownerPhone: '09••••••••02',
    description: 'Thanh toán đơn đồ ăn #440',
    reference: 'Ví · Đơn đồ ăn #440',
    amountMinor: -186_000,
    currencyCode: 'VND',
    direction: 'debit',
    status: 'completed',
    createdAt: daysAgo(35),
  },
  {
    id: 'wl-8',
    ownerName: 'Vũ Thành Nam',
    ownerRole: 'driver',
    ownerPhone: '09••••••••08',
    description: 'Tiền boa chuyến #512',
    reference: 'Boa · Chuyến #512',
    amountMinor: 20_000,
    currencyCode: 'VND',
    direction: 'credit',
    status: 'processing',
    createdAt: daysAgo(2),
  },
];

let ledgerStore = isSupabaseMockMode() ? ledgerSeed.map((e) => ({ ...e })) : [];

export interface LedgerTotals {
  creditsByCurrency: Record<string, number>;
  debitsByCurrency: Record<string, number>;
}

function referenceLabel(referenceType: string | null, referenceId: string | null): string {
  const type = (referenceType ?? '').trim();
  const idShort = referenceId ? referenceId.slice(0, 8) : '';
  if (!type && !idShort) return '—';
  if (type === 'ride') return `Chuyến · ${idShort}`;
  if (type === 'food_order' || type === 'order') return `Đơn đồ ăn · ${idShort}`;
  if (type === 'withdrawal') return `Rút tiền · ${idShort}`;
  if (type) return idShort ? `${type} · ${idShort}` : type;
  return idShort;
}

async function loadLiveWalletLedger(): Promise<WalletLedgerEntry[]> {
  const sb = getSupabase();
  const { data, error } = await sb
    .from('wallet_transactions')
    .select(
      'id, user_id, tx_type, amount_minor, currency_code, reason, reference_type, reference_id, created_at',
    )
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw viErr(error, 'Không tải được sổ cái ví.');

  const rows = data ?? [];
  const userIds = [...new Set(rows.map((r) => String(r.user_id)))];
  const profileMap = new Map<
    string,
    { first_name: string; last_name: string; phone: string | null; role: string }
  >();
  if (userIds.length) {
    const { data: profiles, error: pErr } = await sb
      .from('profiles')
      .select('id, first_name, last_name, phone, role')
      .in('id', userIds);
    if (pErr) throw viErr(pErr, 'Không tải được hồ sơ chủ ví.');
    for (const p of profiles ?? []) {
      profileMap.set(String(p.id), {
        first_name: String(p.first_name ?? ''),
        last_name: String(p.last_name ?? ''),
        phone: (p.phone as string | null) ?? null,
        role: String(p.role ?? 'rider'),
      });
    }
  }

  return rows.map((r) => {
    const profile = profileMap.get(String(r.user_id));
    const direction: LedgerDirection = r.tx_type === 'debit' ? 'debit' : 'credit';
    const abs = Math.abs(Number(r.amount_minor ?? 0));
    const ownerRole: LedgerOwnerRole = profile?.role === 'driver' ? 'driver' : 'rider';
    return {
      id: String(r.id),
      ownerName: profile ? fullName(profile.last_name, profile.first_name) : 'Người dùng',
      ownerRole,
      ownerPhone: profile?.phone ?? null,
      description: String(r.reason ?? 'Giao dịch ví'),
      reference: referenceLabel(
        (r.reference_type as string | null) ?? null,
        (r.reference_id as string | null) ?? null,
      ),
      amountMinor: direction === 'debit' ? -abs : abs,
      currencyCode: String(r.currency_code ?? 'VND'),
      direction,
      status: 'completed' as const,
      createdAt: String(r.created_at),
    };
  });
}

export async function loadWalletLedger(): Promise<WalletLedgerEntry[]> {
  if (isSupabaseMockMode()) {
    return [...ledgerStore].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }
  return loadLiveWalletLedger();
}

export function computeLedgerTotals(entries: WalletLedgerEntry[]): LedgerTotals {
  const creditsByCurrency: Record<string, number> = {};
  const debitsByCurrency: Record<string, number> = {};
  for (const e of entries) {
    if (e.direction === 'credit') {
      creditsByCurrency[e.currencyCode] =
        (creditsByCurrency[e.currencyCode] ?? 0) + Math.abs(e.amountMinor);
    } else {
      debitsByCurrency[e.currencyCode] =
        (debitsByCurrency[e.currencyCode] ?? 0) + Math.abs(e.amountMinor);
    }
  }
  return { creditsByCurrency, debitsByCurrency };
}
