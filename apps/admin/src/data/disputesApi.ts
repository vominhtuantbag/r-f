import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { createAdminModuleStore, cloneJson } from '../lib/adminModuleStore';

export type DisputeStatus = 'open' | 'in_progress' | 'resolved';
export type DisputeSource = 'ride' | 'food' | 'ticket';

export interface Dispute {
  id: string;
  code: string;
  source: DisputeSource;
  /** e.g. #246 or #931580 */
  refCode: string;
  riderName: string;
  /** Driver name or restaurant name depending on source */
  counterpartName: string;
  status: DisputeStatus;
  openedAt: string;
  reason: string;
  note: string;
}

type DisputeRow = {
  id: string;
  code: string;
  source: DisputeSource;
  ref_code: string;
  rider_name: string;
  counterpart_name: string;
  status: DisputeStatus;
  opened_at: string;
  reason: string;
  note: string;
};

export const DISPUTE_STATUS_LABELS: Record<DisputeStatus, string> = {
  open: 'Đang mở',
  in_progress: 'Đang xử lý',
  resolved: 'Đã giải quyết',
};

export const DISPUTE_SOURCE_LABELS: Record<DisputeSource, string> = {
  ride: 'Chuyến xe',
  food: 'Đơn đồ ăn',
  ticket: 'Ticket',
};

export function disputeRefLabel(d: Dispute): string {
  if (d.source === 'food') return `Đơn đồ ăn ${d.refCode}`;
  if (d.source === 'ride') return `Chuyến xe ${d.refCode}`;
  return `Ticket ${d.refCode}`;
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

const disputesSeed: Dispute[] = [
  {
    id: 'd1',
    code: 'DSP-8K2M1A',
    source: 'ride',
    refCode: '#246',
    riderName: 'Nguyễn Minh',
    counterpartName: 'Trần Văn Tài',
    status: 'open',
    openedAt: daysAgo(2),
    reason: 'Tài xế đi đường vòng / tính phí cao hơn dự kiến',
    note: 'Mở từ trang chuyến xe #246',
  },
  {
    id: 'd2',
    code: 'DSP-FOOD4X',
    source: 'food',
    refCode: '#931580',
    riderName: 'Trần Thị Hoa',
    counterpartName: 'Phở 24 – Hai Bà Trưng',
    status: 'in_progress',
    openedAt: daysAgo(5),
    reason: 'Thiếu món / chất lượng không đạt',
    note: 'Tiếp nhận từ ticket hỗ trợ SUP-FOOD9K2A',
  },
];

const disputesModule = createAdminModuleStore({
  // New key drops any previously persisted demo disputes in browser KV.
  key: 'disputes-v2',
  seed: isSupabaseMockMode() ? disputesSeed : [],
  clone: cloneJson,
});

function delay(ms = 180): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function mapRow(row: DisputeRow): Dispute {
  return {
    id: row.id,
    code: row.code,
    source: row.source,
    refCode: row.ref_code,
    riderName: row.rider_name,
    counterpartName: row.counterpart_name,
    status: row.status,
    openedAt: row.opened_at,
    reason: row.reason ?? '',
    note: row.note ?? '',
  };
}

const DISPUTE_SELECT =
  'id, code, source, ref_code, rider_name, counterpart_name, status, opened_at, reason, note';

async function loadDbDisputes(id?: string): Promise<Dispute[]> {
  let q = getSupabase()
    .from('disputes')
    .select(DISPUTE_SELECT)
    .order('opened_at', { ascending: false });
  if (id) q = q.eq('id', id);
  const { data, error } = await q;
  if (error) throw new Error(`Không tải được khiếu nại: ${error.message}`);
  return ((data ?? []) as DisputeRow[]).map(mapRow);
}

export async function loadDisputes(): Promise<Dispute[]> {
  await delay();
  if (isSupabaseMockMode()) {
    return disputesModule.load();
  }
  return loadDbDisputes();
}

export async function getDispute(id: string): Promise<Dispute | null> {
  await delay(80);
  if (isSupabaseMockMode()) {
    const row = disputesModule.load().find((d) => d.id === id);
    return row ? { ...row } : null;
  }
  const rows = await loadDbDisputes(id);
  return rows[0] ?? null;
}

export async function resolveDispute(id: string): Promise<void> {
  await delay(120);
  assertAdminWritable('giải quyết khiếu nại');
  if (isSupabaseMockMode()) {
    const store = disputesModule.load().map((d) =>
      d.id === id ? { ...d, status: 'resolved' as const } : d,
    );
    disputesModule.save(store);
    return;
  }
  const { error } = await getSupabase()
    .from('disputes')
    .update({ status: 'resolved' })
    .eq('id', id);
  if (error) throw new Error(`Không giải quyết khiếu nại: ${error.message}`);
}

export async function setDisputeStatus(id: string, status: DisputeStatus): Promise<void> {
  await delay(120);
  assertAdminWritable('cập nhật khiếu nại');
  if (isSupabaseMockMode()) {
    const store = disputesModule.load().map((d) => (d.id === id ? { ...d, status } : d));
    disputesModule.save(store);
    return;
  }
  const { error } = await getSupabase().from('disputes').update({ status }).eq('id', id);
  if (error) throw new Error(`Không cập nhật khiếu nại: ${error.message}`);
}
