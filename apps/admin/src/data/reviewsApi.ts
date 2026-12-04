import { getMockStore, getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';

export type ReviewKind = 'driver' | 'rider' | 'restaurant';

export interface AdminReview {
  id: string;
  kind: ReviewKind;
  stars: number;
  comment: string | null;
  /** Primary subject name (driver / rider / restaurant). */
  subjectName: string;
  subjectInitials: string;
  /** Who left the rating (rider/driver/customer). */
  fromName: string;
  /** Ride or order reference, e.g. #366 or Đơn #117641 */
  refLabel: string;
  refCode: string;
  ratedAt: string;
  isHidden: boolean;
}

const REVIEW_SELECT =
  'id, kind, stars, comment, subject_name, from_name, ref_label, ref_code, is_hidden, rated_at, created_at';

type ReviewRow = {
  id: string;
  kind: string;
  stars: number;
  comment: string | null;
  subject_name: string;
  from_name: string;
  ref_label: string;
  ref_code: string;
  is_hidden: boolean;
  rated_at: string | null;
  created_at: string;
};

const hidden = new Map<string, boolean>();
let seedCache: AdminReview[] | null = null;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400_000).toISOString();
}

function asKind(raw: string): ReviewKind | null {
  if (raw === 'driver' || raw === 'rider' || raw === 'restaurant') return raw;
  return null;
}

function rowToAdmin(row: ReviewRow): AdminReview | null {
  const kind = asKind(String(row.kind));
  if (!kind) return null;
  const subjectName = String(row.subject_name ?? '');
  return {
    id: String(row.id),
    kind,
    stars: Math.min(5, Math.max(1, Number(row.stars) || 1)),
    comment: row.comment == null ? null : String(row.comment),
    subjectName,
    subjectInitials: initials(subjectName),
    fromName: String(row.from_name ?? ''),
    refLabel: String(row.ref_label ?? ''),
    refCode: String(row.ref_code ?? ''),
    ratedAt: String(row.rated_at ?? row.created_at),
    isHidden: Boolean(row.is_hidden),
  };
}

function buildSeed(): AdminReview[] {
  const store = getMockStore();
  const drivers = store.users.filter((u) => u.role === 'driver');
  const riders = store.users.filter((u) => u.role === 'rider');
  const restaurants = store.restaurants;
  const rides = store.rides;
  const orders = store.orders;

  const driverName = (i: number) => {
    const d = drivers[i % Math.max(drivers.length, 1)];
    return d ? `${d.lastName} ${d.firstName}`.trim() : `Tài xế ${i + 1}`;
  };
  const riderName = (i: number) => {
    const r = riders[i % Math.max(riders.length, 1)];
    return r ? `${r.lastName} ${r.firstName}`.trim() : `Khách ${i + 1}`;
  };
  const shopName = (i: number) => {
    const s = restaurants[i % Math.max(restaurants.length, 1)];
    return s?.name ?? `Quán ${i + 1}`;
  };

  const rows: AdminReview[] = [];

  for (let i = 0; i < 40; i++) {
    const stars = i === 3 ? 2 : i === 7 ? 1 : i % 6 === 0 ? 4 : 5;
    const ride = rides[i % Math.max(rides.length, 1)];
    const code = ride?.code ?? String(300 + i);
    rows.push({
      id: `rev-drv-${i + 1}`,
      kind: 'driver',
      stars,
      comment: stars <= 2 ? 'Tài xế đến muộn và thái độ không tốt.' : null,
      subjectName: driverName(i),
      subjectInitials: initials(driverName(i)),
      fromName: riderName(i + 2),
      refLabel: `Chuyến #${code.replace(/^#/, '')}`,
      refCode: code.replace(/^#/, ''),
      ratedAt: daysAgo((i % 55) + 1),
      isHidden: false,
    });
  }

  for (let i = 0; i < 28; i++) {
    const stars = i % 5 === 0 ? 4 : 5;
    const isOrder = i % 3 === 0;
    const order = orders[i % Math.max(orders.length, 1)];
    const ride = rides[i % Math.max(rides.length, 1)];
    const code = isOrder
      ? String(order?.code ?? 117000 + i)
      : String(ride?.code ?? 340 + i);
    rows.push({
      id: `rev-rdr-${i + 1}`,
      kind: 'rider',
      stars,
      comment: null,
      subjectName: riderName(i),
      subjectInitials: initials(riderName(i)),
      fromName: driverName(i + 1),
      refLabel: isOrder ? `Đơn #${code.replace(/^#/, '')}` : `Chuyến #${code.replace(/^#/, '')}`,
      refCode: code.replace(/^#/, ''),
      ratedAt: daysAgo((i % 70) + 5),
      isHidden: false,
    });
  }

  const comments = [
    'Món ngon, giao nhanh',
    'Rất ổn',
    'Đóng gói cẩn thận',
    null,
    'the best',
    null,
    'Ngon nhưng hơi mặn',
    null,
    'Sẽ đặt lại',
    null,
    'Nice food',
    null,
  ];
  for (let i = 0; i < 12; i++) {
    const stars = i % 4 === 0 ? 4 : i === 2 ? 3 : 5;
    const order = orders[i % Math.max(orders.length, 1)];
    const code = String(order?.code ?? 680000 + i);
    const name = shopName(i);
    rows.push({
      id: `rev-rst-${i + 1}`,
      kind: 'restaurant',
      stars,
      comment: comments[i] ?? null,
      subjectName: name,
      subjectInitials: initials(name),
      fromName: riderName(i + 1),
      refLabel: `Đơn #${code.replace(/^#/, '')}`,
      refCode: code.replace(/^#/, ''),
      ratedAt: daysAgo((i % 90) + 10),
      isHidden: false,
    });
  }

  return rows;
}

function allReviews(): AdminReview[] {
  if (!seedCache) seedCache = buildSeed();
  return seedCache.map((r) => ({
    ...r,
    isHidden: hidden.get(r.id) ?? r.isHidden,
  }));
}

export async function loadReviews(kind: ReviewKind): Promise<AdminReview[]> {
  if (isSupabaseMockMode()) {
    return allReviews()
      .filter((r) => r.kind === kind)
      .sort((a, b) => new Date(b.ratedAt).getTime() - new Date(a.ratedAt).getTime());
  }

  const { data, error } = await getSupabase()
    .from('reviews')
    .select(REVIEW_SELECT)
    .eq('kind', kind)
    .order('rated_at', { ascending: false });
  if (error) throw new Error(`Không tải đánh giá: ${error.message}`);
  return ((data ?? []) as ReviewRow[])
    .map(rowToAdmin)
    .filter((r): r is AdminReview => r != null);
}

export async function setReviewHidden(id: string, isHidden: boolean): Promise<void> {
  assertAdminWritable(isHidden ? 'ẩn đánh giá' : 'hiện đánh giá');

  if (isSupabaseMockMode()) {
    hidden.set(id, isHidden);
    if (seedCache) {
      const row = seedCache.find((r) => r.id === id);
      if (row) row.isHidden = isHidden;
    }
    return;
  }

  const { error } = await getSupabase()
    .from('reviews')
    .update({ is_hidden: isHidden })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật đánh giá: ${error.message}`);
}

export async function getReview(id: string): Promise<AdminReview | null> {
  if (isSupabaseMockMode()) {
    return allReviews().find((r) => r.id === id) ?? null;
  }

  const { data, error } = await getSupabase()
    .from('reviews')
    .select(REVIEW_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải đánh giá: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as ReviewRow);
}
