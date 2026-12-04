import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { loadMarkets, type AdminMarketOption } from './regionsApi';

export interface AdminHourlySlot {
  id: string;
  marketId: string;
  marketName: string;
  name: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  baseFareMinor: number;
  capacity: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HourlySlotInput {
  marketId: string;
  name: string;
  startTime: string;
  endTime: string;
  daysOfWeek: number[];
  baseFareMinor: number;
  capacity: number | null;
  isActive: boolean;
}

export const DAY_LABELS: Record<number, string> = {
  1: 'T2',
  2: 'T3',
  3: 'T4',
  4: 'T5',
  5: 'T6',
  6: 'T7',
  7: 'CN',
};

const SLOT_SELECT =
  'id, market_id, name, start_time, end_time, days_of_week, base_fare_minor, capacity, is_active, created_at, updated_at';

type SlotRow = {
  id: string;
  market_id: string;
  name: string;
  start_time: string;
  end_time: string;
  days_of_week: number[] | null;
  base_fare_minor: number;
  capacity: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function normalizeTime(raw: string): string {
  const v = raw.trim();
  const m = v.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return v;
  const hh = String(Number(m[1])).padStart(2, '0');
  const mm = String(Number(m[2])).padStart(2, '0');
  return `${hh}:${mm}`;
}

function marketNameOf(marketId: string, markets: AdminMarketOption[]): string {
  const m = markets.find((x) => x.id === marketId);
  return m?.label.split(' · ')[0] ?? m?.label ?? '—';
}

function rowToAdmin(row: SlotRow, markets: AdminMarketOption[]): AdminHourlySlot {
  return {
    id: String(row.id),
    marketId: String(row.market_id),
    marketName: marketNameOf(String(row.market_id), markets),
    name: String(row.name),
    startTime: normalizeTime(String(row.start_time)),
    endTime: normalizeTime(String(row.end_time)),
    daysOfWeek: [...(row.days_of_week ?? [1, 2, 3, 4, 5, 6, 7])],
    baseFareMinor: Number(row.base_fare_minor) || 0,
    capacity: row.capacity == null ? null : Number(row.capacity),
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

const seed: AdminHourlySlot[] = [
  {
    id: 'hs-morning',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    name: 'Ca sáng',
    startTime: '06:00',
    endTime: '10:00',
    daysOfWeek: [1, 2, 3, 4, 5],
    baseFareMinor: 80_000,
    capacity: 40,
    isActive: true,
    createdAt: isoDaysAgo(20),
    updatedAt: isoDaysAgo(20),
  },
  {
    id: 'hs-evening',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    name: 'Ca tối',
    startTime: '17:00',
    endTime: '21:00',
    daysOfWeek: [1, 2, 3, 4, 5, 6, 7],
    baseFareMinor: 120_000,
    capacity: 60,
    isActive: true,
    createdAt: isoDaysAgo(18),
    updatedAt: isoDaysAgo(5),
  },
  {
    id: 'hs-hn-noon',
    marketId: 'mkt-hn-001',
    marketName: 'Hà Nội',
    name: 'Ca trưa',
    startTime: '11:00',
    endTime: '14:00',
    daysOfWeek: [1, 2, 3, 4, 5],
    baseFareMinor: 70_000,
    capacity: null,
    isActive: false,
    createdAt: isoDaysAgo(8),
    updatedAt: isoDaysAgo(2),
  },
];

let store: AdminHourlySlot[] = seed.map((r) => ({
  ...r,
  daysOfWeek: [...r.daysOfWeek],
}));

function validateInput(input: HourlySlotInput): void {
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên khung giờ.');
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường.');
  if (!/^\d{1,2}:\d{2}$/.test(normalizeTime(input.startTime))) {
    throw new Error('Giờ bắt đầu không hợp lệ (HH:MM).');
  }
  if (!/^\d{1,2}:\d{2}$/.test(normalizeTime(input.endTime))) {
    throw new Error('Giờ kết thúc không hợp lệ (HH:MM).');
  }
  if (!input.daysOfWeek.length) throw new Error('Vui lòng chọn ít nhất một ngày trong tuần.');
  for (const d of input.daysOfWeek) {
    if (!Number.isInteger(d) || d < 1 || d > 7) {
      throw new Error('Ngày trong tuần phải từ 1 (Thứ 2) đến 7 (Chủ Nhật).');
    }
  }
  if (!Number.isFinite(input.baseFareMinor) || input.baseFareMinor < 0) {
    throw new Error('Giá cơ sở phải là số không âm.');
  }
  if (input.capacity != null && (!Number.isFinite(input.capacity) || input.capacity < 0)) {
    throw new Error('Sức chứa phải là số không âm hoặc để trống.');
  }
}

function toDbPayload(input: HourlySlotInput) {
  return {
    market_id: input.marketId,
    name: input.name.trim(),
    start_time: normalizeTime(input.startTime),
    end_time: normalizeTime(input.endTime),
    days_of_week: [...input.daysOfWeek].sort((a, b) => a - b),
    base_fare_minor: Math.round(input.baseFareMinor),
    capacity: input.capacity,
    is_active: Boolean(input.isActive),
  };
}

export function formatDaysOfWeek(days: number[]): string {
  return [...days]
    .sort((a, b) => a - b)
    .map((d) => DAY_LABELS[d] ?? String(d))
    .join(', ');
}

export async function loadHourlySlotMarkets(): Promise<AdminMarketOption[]> {
  return loadMarkets();
}

export async function loadHourlySlots(): Promise<AdminHourlySlot[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.startTime.localeCompare(b.startTime));
  }

  const markets = await loadMarkets();
  const { data, error } = await getSupabase()
    .from('hourly_ride_slots')
    .select(SLOT_SELECT)
    .order('start_time', { ascending: true });
  if (error) throw new Error(`Không tải khung giờ: ${error.message}`);
  return ((data ?? []) as SlotRow[]).map((row) => rowToAdmin(row, markets));
}

export async function getHourlySlot(id: string): Promise<AdminHourlySlot | null> {
  if (isSupabaseMockMode()) {
    return store.find((r) => r.id === id) ?? null;
  }

  const markets = await loadMarkets();
  const { data, error } = await getSupabase()
    .from('hourly_ride_slots')
    .select(SLOT_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải khung giờ: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as SlotRow, markets);
}

export async function saveHourlySlot(
  input: HourlySlotInput,
  editId?: string | null,
): Promise<AdminHourlySlot> {
  validateInput(input);
  assertAdminWritable('lưu khung giờ');

  const markets = await loadMarkets();
  const marketName = marketNameOf(input.marketId, markets);
  const now = new Date().toISOString();

  if (isSupabaseMockMode()) {
    const id = editId ?? `hs-${Date.now()}`;
    const next: AdminHourlySlot = {
      id,
      marketId: input.marketId,
      marketName,
      name: input.name.trim(),
      startTime: normalizeTime(input.startTime),
      endTime: normalizeTime(input.endTime),
      daysOfWeek: [...input.daysOfWeek].sort((a, b) => a - b),
      baseFareMinor: Math.round(input.baseFareMinor),
      capacity: input.capacity,
      isActive: Boolean(input.isActive),
      createdAt: store.find((r) => r.id === id)?.createdAt ?? now,
      updatedAt: now,
    };
    const idx = store.findIndex((r) => r.id === id);
    if (idx >= 0) store[idx] = next;
    else store.push(next);
    return next;
  }

  const payload = toDbPayload(input);
  if (editId) {
    const { data, error } = await getSupabase()
      .from('hourly_ride_slots')
      .update(payload)
      .eq('id', editId)
      .select(SLOT_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật khung giờ: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy khung giờ.');
    return rowToAdmin(data as SlotRow, markets);
  }

  const { data, error } = await getSupabase()
    .from('hourly_ride_slots')
    .insert(payload)
    .select(SLOT_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Không tạo khung giờ: ${error.message}`);
  if (!data) throw new Error('Không tạo được khung giờ.');
  return rowToAdmin(data as SlotRow, markets);
}

export async function setHourlySlotActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable('cập nhật trạng thái khung giờ');

  if (isSupabaseMockMode()) {
    const row = store.find((r) => r.id === id);
    if (row) {
      row.isActive = isActive;
      row.updatedAt = new Date().toISOString();
    }
    return;
  }

  const { error } = await getSupabase()
    .from('hourly_ride_slots')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật trạng thái: ${error.message}`);
}

export async function deleteHourlySlot(id: string): Promise<void> {
  assertAdminWritable('xóa khung giờ');

  if (isSupabaseMockMode()) {
    store = store.filter((r) => r.id !== id);
    return;
  }

  const { error } = await getSupabase().from('hourly_ride_slots').delete().eq('id', id);
  if (error) throw new Error(`Không xóa khung giờ: ${error.message}`);
}
