import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { loadFoodMarkets } from './foodCatalogApi';
import type { AdminMarketOption } from './regionsApi';

export type CampaignAudience = 'all' | 'riders' | 'drivers' | 'restaurants';
export type CampaignTiming = 'now' | 'schedule';
export type CampaignFrequency = 'once' | 'daily' | 'weekdays' | 'custom';
export type CampaignStatus = 'sent' | 'scheduled' | 'draft';

export type WeekdayKey =
  | 'mon'
  | 'tue'
  | 'wed'
  | 'thu'
  | 'fri'
  | 'sat'
  | 'sun';

export interface AdminCampaign {
  id: string;
  title: string;
  message: string;
  audience: CampaignAudience;
  marketId: string | null;
  marketLabel: string;
  timing: CampaignTiming;
  frequency: CampaignFrequency | null;
  sendAt: string | null;
  customWeekdays: WeekdayKey[];
  customDates: string[];
  estimatedRecipients: number;
  status: CampaignStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignInput {
  title: string;
  message: string;
  audience: CampaignAudience;
  marketId: string | null;
  timing: CampaignTiming;
  frequency: CampaignFrequency | null;
  sendAt: string | null;
  customWeekdays: WeekdayKey[];
  customDates: string[];
}

export const AUDIENCE_LABELS: Record<CampaignAudience, string> = {
  all: 'Tất cả',
  riders: 'Khách hàng',
  drivers: 'Tài xế',
  restaurants: 'Đối tác quán ăn',
};

export const AUDIENCE_HINTS: Record<CampaignAudience, string> = {
  all: 'Gửi tới khách hàng, tài xế và đối tác quán ăn.',
  riders: 'Ứng dụng khách hàng.',
  drivers: 'Ứng dụng tài xế; tài xế bị khóa sẽ không nhận.',
  restaurants: 'Ứng dụng đối tác quán ăn / cửa hàng.',
};

export const FREQUENCY_LABELS: Record<CampaignFrequency, string> = {
  once: 'Một lần',
  daily: 'Hàng ngày',
  weekdays: 'Thứ 2 - Thứ 6',
  custom: 'Tùy chỉnh ngày',
};

export const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  mon: 'Thứ 2',
  tue: 'Thứ 3',
  wed: 'Thứ 4',
  thu: 'Thứ 5',
  fri: 'Thứ 6',
  sat: 'Thứ 7',
  sun: 'Chủ Nhật',
};

export const STATUS_LABELS: Record<CampaignStatus, string> = {
  sent: 'Đã gửi',
  scheduled: 'Đã lên lịch',
  draft: 'Bản nháp',
};

export const MESSAGE_MAX = 500;

const AUDIENCE_BASE: Record<CampaignAudience, number> = {
  all: 206,
  riders: 146,
  drivers: 38,
  restaurants: 22,
};

const CAMPAIGN_SELECT =
  'id, title, message, audience, market_id, timing, frequency, send_at, custom_weekdays, custom_dates, estimated_recipients, status, created_at, updated_at';

type CampaignRow = {
  id: string;
  title: string;
  message: string;
  audience: string;
  market_id: string | null;
  timing: string;
  frequency: string | null;
  send_at: string | null;
  custom_weekdays: string[] | null;
  custom_dates: string[] | null;
  estimated_recipients: number;
  status: string;
  created_at: string;
  updated_at: string;
};

const WEEKDAY_SET = new Set<WeekdayKey>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
const AUDIENCE_SET = new Set<CampaignAudience>(['all', 'riders', 'drivers', 'restaurants']);
const TIMING_SET = new Set<CampaignTiming>(['now', 'schedule']);
const FREQ_SET = new Set<CampaignFrequency>(['once', 'daily', 'weekdays', 'custom']);
const STATUS_SET = new Set<CampaignStatus>(['sent', 'scheduled', 'draft']);

let store: AdminCampaign[] = [];

function asAudience(raw: string): CampaignAudience {
  return AUDIENCE_SET.has(raw as CampaignAudience) ? (raw as CampaignAudience) : 'all';
}

function asTiming(raw: string): CampaignTiming {
  return TIMING_SET.has(raw as CampaignTiming) ? (raw as CampaignTiming) : 'now';
}

function asFrequency(raw: string | null): CampaignFrequency | null {
  if (!raw) return null;
  return FREQ_SET.has(raw as CampaignFrequency) ? (raw as CampaignFrequency) : null;
}

function asStatus(raw: string): CampaignStatus {
  return STATUS_SET.has(raw as CampaignStatus) ? (raw as CampaignStatus) : 'draft';
}

function asWeekdays(raw: string[] | null | undefined): WeekdayKey[] {
  if (!raw?.length) return [];
  return raw.filter((d): d is WeekdayKey => WEEKDAY_SET.has(d as WeekdayKey));
}

function marketLabelOf(
  marketId: string | null,
  markets: AdminMarketOption[],
): string {
  if (!marketId) return 'Mọi thị trường';
  return markets.find((m) => m.id === marketId)?.label ?? 'Mọi thị trường';
}

function rowToAdmin(row: CampaignRow, markets: AdminMarketOption[]): AdminCampaign {
  return {
    id: String(row.id),
    title: String(row.title ?? ''),
    message: String(row.message ?? ''),
    audience: asAudience(String(row.audience)),
    marketId: row.market_id ? String(row.market_id) : null,
    marketLabel: marketLabelOf(row.market_id ? String(row.market_id) : null, markets),
    timing: asTiming(String(row.timing)),
    frequency: asFrequency(row.frequency),
    sendAt: row.send_at ? String(row.send_at) : null,
    customWeekdays: asWeekdays(row.custom_weekdays),
    customDates: (row.custom_dates ?? []).map(String),
    estimatedRecipients: Number(row.estimated_recipients) || 0,
    status: asStatus(String(row.status)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function toDbPayload(
  input: CampaignInput,
  estimatedRecipients: number,
  status: CampaignStatus,
  sendAt: string | null,
) {
  return {
    title: input.title.trim(),
    message: input.message.trim(),
    audience: input.audience,
    market_id: input.marketId,
    timing: input.timing,
    frequency: input.timing === 'schedule' ? input.frequency : null,
    send_at: sendAt,
    custom_weekdays: [...input.customWeekdays],
    custom_dates: [...input.customDates],
    estimated_recipients: estimatedRecipients,
    status,
  };
}

function validateInput(input: CampaignInput): { title: string; message: string } {
  const title = input.title.trim();
  const message = input.message.trim();
  if (!title) throw new Error('Vui lòng nhập tiêu đề thông báo.');
  if (message.length > MESSAGE_MAX) {
    throw new Error(`Nội dung tối đa ${MESSAGE_MAX} ký tự.`);
  }
  if (input.timing === 'schedule') {
    if (!input.sendAt) throw new Error('Vui lòng chọn thời gian gửi.');
    if (!input.frequency) throw new Error('Vui lòng chọn tần suất lịch trình.');
    if (input.frequency === 'custom') {
      if (input.customWeekdays.length === 0 && input.customDates.length === 0) {
        throw new Error('Vui lòng chọn ít nhất một thứ trong tuần hoặc một ngày cụ thể.');
      }
    }
  }
  return { title, message };
}

export async function loadCampaignMarkets(): Promise<AdminMarketOption[]> {
  return loadFoodMarkets();
}

export function estimateRecipients(
  audience: CampaignAudience,
  marketId: string | null,
): number {
  const base = AUDIENCE_BASE[audience];
  if (!marketId) return base;
  return Math.max(3, Math.round(base * 0.55));
}

export function formatScheduleSummary(c: AdminCampaign): string {
  if (c.timing === 'now') return 'Gửi ngay';
  if (!c.frequency) return 'Lịch trình';
  const freq = FREQUENCY_LABELS[c.frequency];
  if (c.frequency === 'custom') {
    const days = c.customWeekdays.map((d) => WEEKDAY_LABELS[d]).join(', ');
    const dates = c.customDates.length ? `; ${c.customDates.length} ngày cụ thể` : '';
    return `${freq}${days ? `: ${days}` : ''}${dates}`;
  }
  return freq;
}

export function toDatetimeLocalValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(local: string): string {
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) throw new Error('Thời gian gửi không hợp lệ.');
  return d.toISOString();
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

export async function loadCampaigns(): Promise<AdminCampaign[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  const markets = await loadCampaignMarkets();
  const { data, error } = await getSupabase()
    .from('marketing_campaigns')
    .select(CAMPAIGN_SELECT)
    .order('created_at', { ascending: false });
  if (error) throw new Error(`Không tải chiến dịch: ${error.message}`);
  return ((data ?? []) as CampaignRow[]).map((row) => rowToAdmin(row, markets));
}

export async function getCampaign(id: string): Promise<AdminCampaign | null> {
  if (isSupabaseMockMode()) {
    return store.find((c) => c.id === id) ?? null;
  }

  const markets = await loadCampaignMarkets();
  const { data, error } = await getSupabase()
    .from('marketing_campaigns')
    .select(CAMPAIGN_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải chiến dịch: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as CampaignRow, markets);
}

export async function saveCampaign(
  input: CampaignInput,
  editId?: string | null,
): Promise<AdminCampaign> {
  const { title, message } = validateInput(input);
  assertAdminWritable('lưu chiến dịch');

  const markets = await loadCampaignMarkets();
  const market =
    input.marketId == null ? null : markets.find((m) => m.id === input.marketId) ?? null;
  const now = new Date().toISOString();
  const status: CampaignStatus = input.timing === 'now' ? 'sent' : 'scheduled';
  const estimatedRecipients = estimateRecipients(input.audience, input.marketId);
  const sendAt = input.timing === 'schedule' ? input.sendAt : now;

  if (isSupabaseMockMode()) {
    if (editId) {
      const idx = store.findIndex((c) => c.id === editId);
      if (idx < 0) throw new Error('Không tìm thấy chiến dịch.');
      const next: AdminCampaign = {
        ...store[idx]!,
        title,
        message,
        audience: input.audience,
        marketId: input.marketId,
        marketLabel: market?.label ?? 'Mọi thị trường',
        timing: input.timing,
        frequency: input.timing === 'schedule' ? input.frequency : null,
        sendAt,
        customWeekdays: [...input.customWeekdays],
        customDates: [...input.customDates],
        estimatedRecipients,
        status,
        updatedAt: now,
      };
      store[idx] = next;
      return next;
    }

    const row: AdminCampaign = {
      id: `camp-${Date.now()}`,
      title,
      message,
      audience: input.audience,
      marketId: input.marketId,
      marketLabel: market?.label ?? 'Mọi thị trường',
      timing: input.timing,
      frequency: input.timing === 'schedule' ? input.frequency : null,
      sendAt,
      customWeekdays: [...input.customWeekdays],
      customDates: [...input.customDates],
      estimatedRecipients,
      status,
      createdAt: now,
      updatedAt: now,
    };
    store = [row, ...store];
    return row;
  }

  const payload = toDbPayload(input, estimatedRecipients, status, sendAt);
  if (editId) {
    const { data, error } = await getSupabase()
      .from('marketing_campaigns')
      .update(payload)
      .eq('id', editId)
      .select(CAMPAIGN_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật chiến dịch: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy chiến dịch.');
    return rowToAdmin(data as CampaignRow, markets);
  }

  const { data, error } = await getSupabase()
    .from('marketing_campaigns')
    .insert(payload)
    .select(CAMPAIGN_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Không tạo chiến dịch: ${error.message}`);
  if (!data) throw new Error('Không tạo được chiến dịch.');
  return rowToAdmin(data as CampaignRow, markets);
}

export async function deleteCampaign(id: string): Promise<void> {
  assertAdminWritable('xóa chiến dịch');

  if (isSupabaseMockMode()) {
    store = store.filter((c) => c.id !== id);
    return;
  }

  const { error } = await getSupabase().from('marketing_campaigns').delete().eq('id', id);
  if (error) throw new Error(`Không xóa chiến dịch: ${error.message}`);
}

export async function setCampaignStatus(
  id: string,
  status: CampaignStatus,
): Promise<void> {
  assertAdminWritable('cập nhật trạng thái chiến dịch');

  if (isSupabaseMockMode()) {
    const idx = store.findIndex((c) => c.id === id);
    if (idx < 0) throw new Error('Không tìm thấy chiến dịch.');
    store[idx] = { ...store[idx]!, status, updatedAt: new Date().toISOString() };
    return;
  }

  const { error } = await getSupabase()
    .from('marketing_campaigns')
    .update({ status })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật trạng thái: ${error.message}`);
}
