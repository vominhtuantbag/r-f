import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { loadDrivers, loadMerchants, loadRides } from './adminApi';
import { loadDisputes } from './disputesApi';
import { loadDriverWithdrawals } from './financeOpsApi';

export type NavBadgeKey =
  | 'ridesWaiting'
  | 'driversReview'
  | 'restaurantsReview'
  | 'withdrawals'
  | 'disputes';

export type NavBadgeCounts = Record<NavBadgeKey, number>;

const EMPTY: NavBadgeCounts = {
  ridesWaiting: 0,
  driversReview: 0,
  restaurantsReview: 0,
  withdrawals: 0,
  disputes: 0,
};

async function countDriversAwaitingReview(): Promise<number> {
  if (isSupabaseMockMode()) {
    const drivers = await loadDrivers().catch(() => []);
    return drivers.filter((d) => d.verificationStatus === 'pending').length;
  }
  try {
    const sb = getSupabase() as any;
    const { data, error } = await sb
      .from('driver_documents')
      .select('driver_id')
      .eq('status', 'pending');
    if (error) {
      console.warn('[nav-badges] drivers', error.message);
      return 0;
    }
    return new Set((data ?? []).map((r: { driver_id: string }) => r.driver_id)).size;
  } catch {
    return 0;
  }
}

/** Real pending counts for sidebar badges — never invent placeholder numbers. */
export async function loadNavBadgeCounts(): Promise<NavBadgeCounts> {
  try {
    const [rides, merchants, driversReview, withdrawals, disputes] = await Promise.all([
      loadRides().catch(() => []),
      loadMerchants().catch(() => []),
      countDriversAwaitingReview(),
      loadDriverWithdrawals().catch(() => []),
      isSupabaseMockMode()
        ? loadDisputes().catch(() => [])
        : Promise.resolve([]),
    ]);

    const waitingStatuses = new Set(['searching', 'bidding', 'draft']);

    return {
      ridesWaiting: rides.filter((r) => waitingStatuses.has(r.status)).length,
      driversReview,
      restaurantsReview: merchants.filter((m) => !m.isApproved).length,
      withdrawals: withdrawals.filter((w) => w.status === 'pending').length,
      disputes: disputes.filter((d) => d.status === 'open' || d.status === 'in_progress')
        .length,
    };
  } catch (e) {
    console.warn('[nav-badges]', e instanceof Error ? e.message : e);
    return { ...EMPTY };
  }
}
