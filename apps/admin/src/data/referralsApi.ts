import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { Json } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { loadFoodMarkets } from './foodCatalogApi';
import type { AdminMarketOption } from './regionsApi';

export type ReferralRecordStatus = 'rewarded' | 'pending_first' | 'expired';

export interface MarketReward {
  marketId: string;
  marketName: string;
  currencyCode: string;
  inviterMinor: number;
  inviteeMinor: number;
}

export interface ReferralSettings {
  enabled: boolean;
  daysToEnterCode: number;
  rewards: MarketReward[];
  updatedAt: string;
}

export interface AdminReferral {
  id: string;
  code: string;
  inviterName: string;
  inviterPhone: string | null;
  inviteeName: string;
  inviteePhone: string | null;
  rewardMinor: number;
  currencyCode: string;
  status: ReferralRecordStatus;
  joinedAt: string;
  marketId: string;
  marketName: string;
}

export const REFERRAL_STATUS_LABELS: Record<ReferralRecordStatus, string> = {
  rewarded: 'Đã nhận thưởng',
  pending_first: 'Chờ hoàn thành chuyến đầu',
  expired: 'Hết hạn nhập mã',
};

const SETTINGS_SELECT = 'id, enabled, days_to_enter_code, rewards, updated_at';
const RECORD_SELECT =
  'id, code, inviter_name, inviter_phone, invitee_name, invitee_phone, reward_minor, currency_code, status, market_id, market_name, joined_at, created_at';

type SettingsRow = {
  id: string;
  enabled: boolean;
  days_to_enter_code: number;
  rewards: Json;
  updated_at: string;
};

type RecordRow = {
  id: string;
  code: string;
  inviter_name: string | null;
  inviter_phone: string | null;
  invitee_name: string | null;
  invitee_phone: string | null;
  reward_minor: number;
  currency_code: string;
  status: string;
  market_id: string | null;
  market_name: string | null;
  joined_at: string | null;
  created_at: string;
};

let settings: ReferralSettings = {
  enabled: false,
  daysToEnterCode: 30,
  rewards: [],
  updatedAt: new Date().toISOString(),
};

/** Empty by default to match empty-state screenshot; seed can be added via ensureDemoReferrals. */
let referralStore: AdminReferral[] = [];
let demoSeeded = false;

function parseRewards(raw: unknown): MarketReward[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const o = item as Record<string, unknown>;
      const marketId = String(o.marketId ?? o.market_id ?? '');
      if (!marketId) return null;
      return {
        marketId,
        marketName: String(o.marketName ?? o.market_name ?? ''),
        currencyCode: String(o.currencyCode ?? o.currency_code ?? 'VND'),
        inviterMinor: Math.max(0, Number(o.inviterMinor ?? o.inviter_minor ?? 0) || 0),
        inviteeMinor: Math.max(0, Number(o.inviteeMinor ?? o.invitee_minor ?? 0) || 0),
      } satisfies MarketReward;
    })
    .filter((r): r is MarketReward => r != null);
}

function rewardsToJson(rewards: MarketReward[]): Json {
  return rewards.map((r) => ({
    marketId: r.marketId,
    marketName: r.marketName,
    currencyCode: r.currencyCode,
    inviterMinor: r.inviterMinor,
    inviteeMinor: r.inviteeMinor,
  }));
}

function asStatus(raw: string): ReferralRecordStatus {
  if (raw === 'rewarded' || raw === 'pending_first' || raw === 'expired') return raw;
  return 'pending_first';
}

function rowToAdmin(row: RecordRow): AdminReferral {
  return {
    id: String(row.id),
    code: String(row.code ?? ''),
    inviterName: String(row.inviter_name ?? ''),
    inviterPhone: row.inviter_phone ? String(row.inviter_phone) : null,
    inviteeName: String(row.invitee_name ?? ''),
    inviteePhone: row.invitee_phone ? String(row.invitee_phone) : null,
    rewardMinor: Number(row.reward_minor) || 0,
    currencyCode: String(row.currency_code ?? 'VND'),
    status: asStatus(String(row.status)),
    joinedAt: String(row.joined_at ?? row.created_at),
    marketId: row.market_id ? String(row.market_id) : '',
    marketName: String(row.market_name ?? ''),
  };
}

async function defaultRewardsFromMarkets(): Promise<MarketReward[]> {
  const markets = await loadFoodMarkets();
  if (!markets.length) {
    return [
      {
        marketId: 'mkt-vn',
        marketName: 'Việt Nam',
        currencyCode: 'VND',
        inviterMinor: 0,
        inviteeMinor: 0,
      },
    ];
  }
  return markets.map((m) => ({
    marketId: m.id,
    marketName: m.label.split(' · ')[0] ?? m.countryLabel,
    currencyCode: m.currencyCode,
    inviterMinor: 0,
    inviteeMinor: 0,
  }));
}

export async function loadReferralMarkets(): Promise<AdminMarketOption[]> {
  return loadFoodMarkets();
}

export async function loadReferralSettings(): Promise<ReferralSettings> {
  if (isSupabaseMockMode()) {
    if (settings.rewards.length === 0) {
      settings = {
        ...settings,
        rewards: await defaultRewardsFromMarkets(),
      };
    }
    return {
      ...settings,
      rewards: settings.rewards.map((r) => ({ ...r })),
    };
  }

  const { data, error } = await getSupabase()
    .from('referral_program_settings')
    .select(SETTINGS_SELECT)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Không tải cài đặt giới thiệu: ${error.message}`);

  if (!data) {
    const rewards = await defaultRewardsFromMarkets();
    return {
      enabled: false,
      daysToEnterCode: 30,
      rewards,
      updatedAt: new Date().toISOString(),
    };
  }

  const row = data as SettingsRow;
  const rewards = parseRewards(row.rewards);
  return {
    enabled: Boolean(row.enabled),
    daysToEnterCode: Math.max(1, Number(row.days_to_enter_code) || 30),
    rewards: rewards.length ? rewards : await defaultRewardsFromMarkets(),
    updatedAt: String(row.updated_at),
  };
}

export async function saveReferralSettings(
  input: Omit<ReferralSettings, 'updatedAt'>,
): Promise<ReferralSettings> {
  assertAdminWritable('lưu cài đặt giới thiệu');
  if (input.daysToEnterCode < 1) {
    throw new Error('Số ngày được phép nhập mã phải từ 1 trở lên.');
  }

  const rewards = input.rewards.map((r) => ({
    ...r,
    inviterMinor: Math.max(0, r.inviterMinor),
    inviteeMinor: Math.max(0, r.inviteeMinor),
  }));

  if (isSupabaseMockMode()) {
    settings = {
      enabled: input.enabled,
      daysToEnterCode: input.daysToEnterCode,
      rewards,
      updatedAt: new Date().toISOString(),
    };
    return loadReferralSettings();
  }

  const sb = getSupabase();
  const { data: existing, error: loadErr } = await sb
    .from('referral_program_settings')
    .select('id')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (loadErr) throw new Error(`Không tải cài đặt giới thiệu: ${loadErr.message}`);

  const payload = {
    enabled: input.enabled,
    days_to_enter_code: input.daysToEnterCode,
    rewards: rewardsToJson(rewards),
    updated_at: new Date().toISOString(),
  };

  if (existing?.id) {
    const { error } = await sb
      .from('referral_program_settings')
      .update(payload)
      .eq('id', existing.id);
    if (error) throw new Error(`Không lưu cài đặt giới thiệu: ${error.message}`);
  } else {
    const { error } = await sb.from('referral_program_settings').insert(payload);
    if (error) throw new Error(`Không lưu cài đặt giới thiệu: ${error.message}`);
  }

  return loadReferralSettings();
}

export async function loadReferrals(): Promise<AdminReferral[]> {
  if (isSupabaseMockMode()) {
    return [...referralStore].sort(
      (a, b) => new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime(),
    );
  }

  const { data, error } = await getSupabase()
    .from('referral_records')
    .select(RECORD_SELECT)
    .order('joined_at', { ascending: false });
  if (error) throw new Error(`Không tải danh sách giới thiệu: ${error.message}`);
  return ((data ?? []) as RecordRow[]).map(rowToAdmin);
}

/** Optional: populate a few demo rows for table UI checks. */
export async function ensureDemoReferrals(): Promise<AdminReferral[]> {
  if (!isSupabaseMockMode()) return loadReferrals();
  if (demoSeeded || referralStore.length > 0) return loadReferrals();
  demoSeeded = true;
  const now = Date.now();
  referralStore = [
    {
      id: 'ref-1',
      code: 'MINH8K',
      inviterName: 'Nguyễn Văn Minh',
      inviterPhone: '09••••123',
      inviteeName: 'Trần Thị Hoa',
      inviteePhone: '09••••456',
      rewardMinor: 50_000,
      currencyCode: 'VND',
      status: 'rewarded',
      joinedAt: new Date(now - 3 * 86400000).toISOString(),
      marketId: 'mkt-hcm-001',
      marketName: 'TP. Hồ Chí Minh',
    },
    {
      id: 'ref-2',
      code: 'LAN22Q',
      inviterName: 'Lê Thị Lan',
      inviterPhone: '09••••789',
      inviteeName: 'Phạm Quốc Anh',
      inviteePhone: null,
      rewardMinor: 50_000,
      currencyCode: 'VND',
      status: 'pending_first',
      joinedAt: new Date(now - 1 * 86400000).toISOString(),
      marketId: 'mkt-hn-001',
      marketName: 'Hà Nội',
    },
  ];
  return loadReferrals();
}

export function formatRewardMoney(amountMinor: number, currencyCode: string): string {
  if (amountMinor <= 0) return '—';
  const formatted = new Intl.NumberFormat('vi-VN').format(amountMinor);
  if (currencyCode === 'VND') return `${formatted} đ`;
  return `${formatted} ${currencyCode}`;
}

export function formatDateInputValue(isoOrEmpty: string): string {
  if (!isoOrEmpty) return '';
  const d = new Date(isoOrEmpty);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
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
