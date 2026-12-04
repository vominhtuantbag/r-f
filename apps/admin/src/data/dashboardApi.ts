import type { FoodOrderStatus, RideStatus } from '@ridefood/types';
import { getMockStore, isSupabaseMockMode } from '@ridefood/supabase';
import {
  loadDrivers,
  loadKpis,
  loadMerchants,
  loadOrders,
  loadRecentActivity,
  loadRiders,
  loadRides,
  type AdminDriverRow,
  type AdminOrderRow,
  type AdminRideRow,
} from './adminApi';
import { loadNavBadgeCounts } from './navBadgesApi';

export interface DashboardAlert {
  id: string;
  label: string;
  count: number;
  tone: 'warn' | 'danger' | 'info';
  to: string;
}

export interface WalletPoint {
  label: string;
  depositMinor: number;
  payoutMinor: number;
}

export interface TrendPoint {
  label: string;
  value: number;
}

export interface CurrencyBreakdownRow {
  currency: string;
  grossMinor: number;
  commissionMinor: number;
  netMinor: number;
}

export interface DashboardBundle {
  ridesToday: number;
  ordersToday: number;
  totalRides: number;
  completedRides: number;
  completedRides30d: number;
  activeRides: number;
  waitingRides: number;
  driversCount: number;
  ridersCount: number;
  rideCommissionMinor: number;
  rideRevenueMinor: number;
  foodRevenueMinor: number;
  foodOrdersAll: number;
  restaurantsCount: number;
  restaurantsApproved: number;
  restaurantsPending: number;
  deliveryDrivers: number;
  todayRideRevenueMinor: number;
  todayFoodRevenueMinor: number;
  outcomeCompletedPct: number;
  outcomeCancelledPct: number;
  outcomeWaitingPct: number;
  alerts: DashboardAlert[];
  walletSeries: WalletPoint[];
  recentRides: AdminRideRow[];
  newestDrivers: AdminDriverRow[];
  recentOrders: AdminOrderRow[];
  orderTrend: TrendPoint[];
  userTrend: TrendPoint[];
  currencyRows: CurrencyBreakdownRow[];
}

function dayLabels(n: number): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    out.push(`${d.getDate()}/${d.getMonth() + 1}`);
  }
  return out;
}

function mockWalletSeries(): WalletPoint[] {
  const labels = dayLabels(12);
  return labels.map((label, i) => ({
    label,
    depositMinor: 1_200_000 + ((i * 37) % 9) * 180_000,
    payoutMinor: 800_000 + ((i * 53) % 7) * 140_000,
  }));
}

function mockTrend(seed: number): TrendPoint[] {
  return dayLabels(14).map((label, i) => ({
    label,
    value: 8 + ((i * seed) % 17) + Math.floor(i / 3),
  }));
}

export async function loadDashboardBundle(): Promise<DashboardBundle> {
  const [kpis, rides, orders, drivers, riders, merchants, activity] = await Promise.all([
    loadKpis(),
    loadRides(),
    loadOrders(),
    loadDrivers(),
    loadRiders(),
    loadMerchants(),
    loadRecentActivity(),
  ]);
  void activity;

  const completed = rides.filter((r) => r.status === 'completed');
  const activeStatuses: RideStatus[] = ['accepted', 'driver_arrived', 'in_progress'];
  const waitingStatuses: RideStatus[] = ['searching', 'bidding', 'draft'];
  const activeRides = rides.filter((r) => activeStatuses.includes(r.status)).length;
  const waitingRides = rides.filter((r) => waitingStatuses.includes(r.status)).length;
  const cancelled = rides.filter((r) => r.status === 'cancelled').length;
  const totalForOutcome = Math.max(completed.length + cancelled + waitingRides, 1);
  const outcomeCompletedPct = Math.round((completed.length / totalForOutcome) * 100);

  const rideRevenueMinor =
    rides.reduce((s, r) => s + r.fareMinor, 0) || kpis.revenueMinor * 0.55;
  const foodRevenueMinor =
    orders.reduce((s, o) => s + o.totalMinor, 0) || kpis.revenueMinor * 0.45;
  const rideCommissionMinor = Math.round(rideRevenueMinor * 0.18);

  const restaurantsPending = merchants.filter((m) => !m.isApproved).length;
  const badges = await loadNavBadgeCounts();

  const alerts: DashboardAlert[] = [
    badges.ridesWaiting > 0
      ? {
          id: 'wait',
          label: `${badges.ridesWaiting} chuyến đang chờ tài xế`,
          count: badges.ridesWaiting,
          tone: 'warn' as const,
          to: '/rides',
        }
      : null,
    badges.driversReview > 0
      ? {
          id: 'drv',
          label: `${badges.driversReview} hồ sơ tài xế chờ duyệt`,
          count: badges.driversReview,
          tone: 'danger' as const,
          to: '/drivers',
        }
      : null,
    badges.restaurantsReview > 0
      ? {
          id: 'rest',
          label: `${badges.restaurantsReview} quán chờ duyệt`,
          count: badges.restaurantsReview,
          tone: 'warn' as const,
          to: '/restaurants',
        }
      : null,
    badges.withdrawals > 0
      ? {
          id: 'wd',
          label: `${badges.withdrawals} yêu cầu rút tiền chờ duyệt`,
          count: badges.withdrawals,
          tone: 'info' as const,
          to: '/finance/driver-withdrawals',
        }
      : null,
    badges.disputes > 0
      ? {
          id: 'dsp',
          label: `${badges.disputes} khiếu nại cần xử lý`,
          count: badges.disputes,
          tone: 'danger' as const,
          to: '/disputes',
        }
      : null,
  ].filter((a): a is DashboardAlert => a != null);

  let walletSeries = mockWalletSeries();
  let orderTrend = mockTrend(3);
  let userTrend = mockTrend(5);

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const deposits = store.walletTx.filter((t) => t.type === 'credit');
    if (deposits.length) {
      walletSeries = mockWalletSeries().map((p, i) => ({
        ...p,
        depositMinor: p.depositMinor + (deposits[i % deposits.length]?.amountMinor ?? 0),
      }));
    }
  }

  const currencyRows: CurrencyBreakdownRow[] = [
    {
      currency: 'VND',
      grossMinor: rideRevenueMinor + foodRevenueMinor,
      commissionMinor: rideCommissionMinor + Math.round(foodRevenueMinor * 0.12),
      netMinor:
        rideRevenueMinor +
        foodRevenueMinor -
        (rideCommissionMinor + Math.round(foodRevenueMinor * 0.12)),
    },
  ];

  const cancelledPct = Math.round((cancelled / totalForOutcome) * 100);

  return {
    ridesToday: kpis.ridesToday,
    ordersToday: kpis.ordersToday,
    totalRides: rides.length,
    completedRides: completed.length,
    completedRides30d: completed.length,
    activeRides,
    waitingRides,
    driversCount: drivers.length || kpis.driversOnline,
    ridersCount: riders.length,
    rideCommissionMinor,
    rideRevenueMinor,
    foodRevenueMinor,
    foodOrdersAll: orders.length,
    restaurantsCount: merchants.length,
    restaurantsApproved: merchants.filter((m) => m.isApproved).length,
    restaurantsPending,
    deliveryDrivers: drivers.length,
    todayRideRevenueMinor: Math.round(rideRevenueMinor * 0.12),
    todayFoodRevenueMinor: Math.round(foodRevenueMinor * 0.15),
    outcomeCompletedPct,
    outcomeCancelledPct: cancelledPct,
    outcomeWaitingPct: Math.max(0, 100 - outcomeCompletedPct - cancelledPct),
    alerts,
    walletSeries,
    recentRides: rides.slice(0, 6),
    newestDrivers: drivers.slice(0, 5),
    recentOrders: orders.slice(0, 6),
    orderTrend,
    userTrend,
    currencyRows,
  };
}

export function foodStatusVi(status: FoodOrderStatus | string): string {
  switch (status) {
    case 'pending':
      return 'Chờ quán';
    case 'accepted':
      return 'Quán nhận';
    case 'preparing':
      return 'Đang chuẩn bị';
    case 'ready':
      return 'Sẵn sàng';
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
