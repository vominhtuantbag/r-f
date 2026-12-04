import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { Json } from '@ridefood/supabase';

export type EarningsMode = 'drivers' | 'restaurants';

export interface EarningsKpis {
  owedToDriversMinor: number;
  owedToRestaurantsMinor: number;
  pendingWithdrawalsMinor: number;
  driversOwePlatformMinor: number;
  currencyCode: string;
}

export interface DriverEarningRow {
  id: string;
  driverId: string;
  name: string;
  phone: string | null;
  code: string;
  currencyCode: string;
  balanceMinor: number;
  netEarnedMinor: number;
  paidOutMinor: number;
  pendingMinor: number;
  lastPayoutAt: string | null;
  bankSummary: string | null;
}

export interface RestaurantEarningRow {
  id: string;
  restaurantId: string;
  name: string;
  phone: string | null;
  code: string;
  currencyCode: string;
  balanceMinor: number;
  earnedMinor: number;
  paidOutMinor: number;
  pendingMinor: number;
  lastPayoutAt: string | null;
  bankSummary: string | null;
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const driverSeed: DriverEarningRow[] = [
  {
    id: 'de-1',
    driverId: 'drv-001',
    name: 'Nguyễn Văn Hùng',
    phone: '09••••901',
    code: '#TX-1024',
    currencyCode: 'VND',
    balanceMinor: 2_450_000,
    netEarnedMinor: 18_200_000,
    paidOutMinor: 15_000_000,
    pendingMinor: 500_000,
    lastPayoutAt: daysAgo(4),
    bankSummary: 'Vietcombank · ****4521',
  },
  {
    id: 'de-2',
    driverId: 'drv-002',
    name: 'Trần Minh Tuấn',
    phone: '09••••334',
    code: '#TX-0881',
    currencyCode: 'VND',
    balanceMinor: 1_120_000,
    netEarnedMinor: 9_850_000,
    paidOutMinor: 8_400_000,
    pendingMinor: 0,
    lastPayoutAt: daysAgo(11),
    bankSummary: 'Techcombank · ****7782',
  },
  {
    id: 'de-3',
    driverId: 'drv-003',
    name: 'Lê Thị Mai',
    phone: '09••••210',
    code: '#TX-0456',
    currencyCode: 'VND',
    balanceMinor: 860_000,
    netEarnedMinor: 6_420_000,
    paidOutMinor: 5_200_000,
    pendingMinor: 250_000,
    lastPayoutAt: daysAgo(2),
    bankSummary: null,
  },
  {
    id: 'de-4',
    driverId: 'drv-004',
    name: 'Phạm Quốc Bảo',
    phone: '09••••667',
    code: '#TX-1203',
    currencyCode: 'VND',
    balanceMinor: 320_000,
    netEarnedMinor: 4_100_000,
    paidOutMinor: 3_780_000,
    pendingMinor: 0,
    lastPayoutAt: daysAgo(21),
    bankSummary: 'MB Bank · ****1099',
  },
  {
    id: 'de-5',
    driverId: 'drv-005',
    name: 'Hoàng Anh Đức',
    phone: '09••••442',
    code: '#TX-0312',
    currencyCode: 'USD',
    balanceMinor: 85_00,
    netEarnedMinor: 420_00,
    paidOutMinor: 300_00,
    pendingMinor: 35_00,
    lastPayoutAt: daysAgo(7),
    bankSummary: 'Wise · ****8821',
  },
];

const restaurantSeed: RestaurantEarningRow[] = [
  {
    id: 're-1',
    restaurantId: 'rst-001',
    name: 'Phở Bình Dân Q1',
    phone: '09••••118',
    code: '#QA-2201',
    currencyCode: 'VND',
    balanceMinor: 5_800_000,
    earnedMinor: 42_500_000,
    paidOutMinor: 35_000_000,
    pendingMinor: 1_200_000,
    lastPayoutAt: daysAgo(3),
    bankSummary: 'VietinBank · ****3310',
  },
  {
    id: 're-2',
    restaurantId: 'rst-002',
    name: 'Cơm tấm Sài Gòn',
    phone: '09••••552',
    code: '#QA-1188',
    currencyCode: 'VND',
    balanceMinor: 3_250_000,
    earnedMinor: 28_900_000,
    paidOutMinor: 25_000_000,
    pendingMinor: 0,
    lastPayoutAt: daysAgo(9),
    bankSummary: null,
  },
  {
    id: 're-3',
    restaurantId: 'rst-003',
    name: 'Trà sữa Bông',
    phone: '09••••770',
    code: '#QA-0904',
    currencyCode: 'VND',
    balanceMinor: 1_980_000,
    earnedMinor: 15_600_000,
    paidOutMinor: 13_200_000,
    pendingMinor: 450_000,
    lastPayoutAt: daysAgo(1),
    bankSummary: 'ACB · ****6642',
  },
  {
    id: 're-4',
    restaurantId: 'rst-004',
    name: 'Pizza Napoli',
    phone: '09••••901',
    code: '#QA-0440',
    currencyCode: 'VND',
    balanceMinor: 740_000,
    earnedMinor: 9_200_000,
    paidOutMinor: 8_460_000,
    pendingMinor: 0,
    lastPayoutAt: daysAgo(18),
    bankSummary: 'Sacombank · ****2291',
  },
];

let drivers = isSupabaseMockMode() ? driverSeed.map((r) => ({ ...r })) : [];
let restaurants = isSupabaseMockMode() ? restaurantSeed.map((r) => ({ ...r })) : [];

export function formatMoneyMinor(amount: number, currencyCode: string): string {
  if (currencyCode === 'VND') {
    return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
  }
  const major = amount / 100;
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(major)} ${currencyCode}`;
}

export function shortInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase() || '??';
}

function viErr(error: { message?: string } | null, fallback: string): Error {
  return new Error(error?.message?.trim() || fallback);
}

function fullName(last: string, first: string): string {
  return `${last} ${first}`.trim() || '—';
}

function bankSummaryFromDetails(raw: Json | null | undefined): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  const bank = typeof d.bank_name === 'string' ? d.bank_name : typeof d.bankName === 'string' ? d.bankName : null;
  const account =
    typeof d.account_number === 'string'
      ? d.account_number
      : typeof d.accountNumber === 'string'
        ? d.accountNumber
        : null;
  if (bank && account) {
    const masked = account.length > 4 ? `****${account.slice(-4)}` : account;
    return `${bank} · ${masked}`;
  }
  if (bank) return bank;
  return null;
}

const FOOD_PLATFORM_FEE_RATE = 0.12;

async function loadLiveDriverEarnings(): Promise<DriverEarningRow[]> {
  const sb = getSupabase();
  const { data: driverRows, error: dErr } = await sb
    .from('drivers')
    .select('id')
    .limit(500);
  if (dErr) throw viErr(dErr, 'Không tải được danh sách tài xế.');

  const ids = (driverRows ?? []).map((d) => String(d.id));
  if (!ids.length) return [];

  const [profilesRes, withdrawalsRes, creditsRes] = await Promise.all([
    sb
      .from('profiles')
      .select('id, first_name, last_name, phone, wallet_balance_minor')
      .in('id', ids),
    sb
      .from('withdrawal_requests')
      .select('driver_id, amount_minor, status, processed_at, payout_details, created_at')
      .in('driver_id', ids)
      .limit(2000),
    sb
      .from('wallet_transactions')
      .select('user_id, amount_minor, tx_type')
      .in('user_id', ids)
      .eq('tx_type', 'credit')
      .limit(5000),
  ]);

  if (profilesRes.error) throw viErr(profilesRes.error, 'Không tải được số dư tài xế.');
  if (withdrawalsRes.error) throw viErr(withdrawalsRes.error, 'Không tải được rút tiền tài xế.');
  if (creditsRes.error) throw viErr(creditsRes.error, 'Không tải được giao dịch ví tài xế.');

  const profileMap = new Map(
    (profilesRes.data ?? []).map((p) => [String(p.id), p] as const),
  );

  const paidOut = new Map<string, number>();
  const pending = new Map<string, number>();
  const lastPayout = new Map<string, string>();
  const bankByDriver = new Map<string, string | null>();

  for (const w of withdrawalsRes.data ?? []) {
    const did = String(w.driver_id);
    const amount = Number(w.amount_minor ?? 0);
    const status = String(w.status);
    if (status === 'paid') {
      paidOut.set(did, (paidOut.get(did) ?? 0) + amount);
      const at = String(w.processed_at ?? w.created_at ?? '');
      const prev = lastPayout.get(did);
      if (!prev || new Date(at).getTime() > new Date(prev).getTime()) {
        lastPayout.set(did, at);
      }
    } else if (status === 'pending' || status === 'approved') {
      pending.set(did, (pending.get(did) ?? 0) + amount);
    }
    if (!bankByDriver.has(did)) {
      bankByDriver.set(did, bankSummaryFromDetails(w.payout_details as Json));
    }
  }

  const credited = new Map<string, number>();
  for (const tx of creditsRes.data ?? []) {
    const uid = String(tx.user_id);
    credited.set(uid, (credited.get(uid) ?? 0) + Number(tx.amount_minor ?? 0));
  }

  return ids
    .map((id) => {
      const p = profileMap.get(id);
      const name = p
        ? fullName(String(p.last_name ?? ''), String(p.first_name ?? ''))
        : 'Tài xế';
      const balanceMinor = Number(p?.wallet_balance_minor ?? 0);
      const paidOutMinor = paidOut.get(id) ?? 0;
      const pendingMinor = pending.get(id) ?? 0;
      const netEarnedMinor = credited.get(id) ?? Math.max(0, balanceMinor + paidOutMinor);
      return {
        id,
        driverId: id,
        name,
        phone: (p?.phone as string | null) ?? null,
        code: `#TX-${id.slice(0, 4).toUpperCase()}`,
        currencyCode: 'VND',
        balanceMinor,
        netEarnedMinor,
        paidOutMinor,
        pendingMinor,
        lastPayoutAt: lastPayout.get(id) ?? null,
        bankSummary: bankByDriver.get(id) ?? null,
      } satisfies DriverEarningRow;
    })
    .sort((a, b) => b.balanceMinor - a.balanceMinor);
}

async function loadLiveRestaurantEarnings(): Promise<RestaurantEarningRow[]> {
  const sb = getSupabase();
  const { data: restaurantsData, error: rErr } = await sb
    .from('restaurants')
    .select('id, name, owner_id, currency_code')
    .limit(500);
  if (rErr) throw viErr(rErr, 'Không tải được danh sách nhà hàng.');

  const restRows = restaurantsData ?? [];
  if (!restRows.length) return [];

  const restIds = restRows.map((r) => String(r.id));
  const ownerIds = [...new Set(restRows.map((r) => String(r.owner_id)))];

  const [ordersRes, ownersRes] = await Promise.all([
    sb
      .from('food_orders')
      .select('restaurant_id, subtotal_minor, status')
      .in('restaurant_id', restIds)
      .eq('status', 'delivered')
      .limit(5000),
    ownerIds.length
      ? sb.from('profiles').select('id, phone').in('id', ownerIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  if (ordersRes.error) throw viErr(ordersRes.error, 'Không tải được doanh thu nhà hàng.');
  if (ownersRes.error) throw viErr(ownersRes.error, 'Không tải được liên hệ nhà hàng.');

  const earnedByRest = new Map<string, number>();
  for (const o of ordersRes.data ?? []) {
    const rid = String(o.restaurant_id);
    earnedByRest.set(rid, (earnedByRest.get(rid) ?? 0) + Number(o.subtotal_minor ?? 0));
  }

  const phoneByOwner = new Map(
    (ownersRes.data ?? []).map((p) => [String(p.id), (p.phone as string | null) ?? null] as const),
  );

  return restRows
    .map((r) => {
      const id = String(r.id);
      const earnedMinor = earnedByRest.get(id) ?? 0;
      const commission = Math.round(earnedMinor * FOOD_PLATFORM_FEE_RATE);
      const balanceMinor = Math.max(0, earnedMinor - commission);
      return {
        id,
        restaurantId: id,
        name: String(r.name ?? 'Nhà hàng'),
        phone: phoneByOwner.get(String(r.owner_id)) ?? null,
        code: `#QA-${id.slice(0, 4).toUpperCase()}`,
        currencyCode: String(r.currency_code ?? 'VND'),
        // No restaurant withdrawal table — treat unsettled net as balance.
        balanceMinor,
        earnedMinor,
        paidOutMinor: 0,
        pendingMinor: 0,
        lastPayoutAt: null,
        bankSummary: null,
      } satisfies RestaurantEarningRow;
    })
    .sort((a, b) => b.balanceMinor - a.balanceMinor);
}

export async function loadEarningsKpis(): Promise<EarningsKpis> {
  if (isSupabaseMockMode()) {
    const owedDrivers = drivers
      .filter((d) => d.currencyCode === 'VND')
      .reduce((s, d) => s + Math.max(0, d.balanceMinor), 0);
    const owedRestaurants = restaurants
      .filter((r) => r.currencyCode === 'VND')
      .reduce((s, r) => s + Math.max(0, r.balanceMinor), 0);
    const pending =
      drivers.reduce((s, d) => s + (d.currencyCode === 'VND' ? d.pendingMinor : 0), 0) +
      restaurants.reduce((s, r) => s + (r.currencyCode === 'VND' ? r.pendingMinor : 0), 0);
    return {
      owedToDriversMinor: owedDrivers,
      owedToRestaurantsMinor: owedRestaurants,
      pendingWithdrawalsMinor: pending,
      driversOwePlatformMinor: 1_285_000,
      currencyCode: 'VND',
    };
  }

  const [driverRows, restaurantRows, pendingRes] = await Promise.all([
    loadLiveDriverEarnings(),
    loadLiveRestaurantEarnings(),
    getSupabase()
      .from('withdrawal_requests')
      .select('amount_minor, status, currency_code')
      .in('status', ['pending', 'approved'])
      .limit(2000),
  ]);

  if (pendingRes.error) throw viErr(pendingRes.error, 'Không tải được KPI rút tiền.');

  const pendingWithdrawalsMinor = (pendingRes.data ?? [])
    .filter((w) => String(w.currency_code ?? 'VND') === 'VND')
    .reduce((s, w) => s + Number(w.amount_minor ?? 0), 0);

  return {
    owedToDriversMinor: driverRows
      .filter((d) => d.currencyCode === 'VND')
      .reduce((s, d) => s + Math.max(0, d.balanceMinor), 0),
    owedToRestaurantsMinor: restaurantRows
      .filter((r) => r.currencyCode === 'VND')
      .reduce((s, r) => s + Math.max(0, r.balanceMinor), 0),
    pendingWithdrawalsMinor,
    driversOwePlatformMinor: 0,
    currencyCode: 'VND',
  };
}

export async function loadDriverEarnings(): Promise<DriverEarningRow[]> {
  if (isSupabaseMockMode()) {
    return [...drivers].sort((a, b) => b.balanceMinor - a.balanceMinor);
  }
  return loadLiveDriverEarnings();
}

export async function loadRestaurantEarnings(): Promise<RestaurantEarningRow[]> {
  if (isSupabaseMockMode()) {
    return [...restaurants].sort((a, b) => b.balanceMinor - a.balanceMinor);
  }
  return loadLiveRestaurantEarnings();
}
