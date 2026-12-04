import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { pointToEwkt } from '../lib/geo';
import { kvLoad, kvSave } from '../lib/localKvStore';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';

export interface MarketRow {
  id: string;
  name: string;
  countryCode: string;
  dialCode: string;
  currencyCode: string;
  currencySymbol: string;
  timeZone: string;
  taxPercent: number;
  rideRegions: number;
  foodRegions: number;
  gatewaysLabel: string;
  isDefault: boolean;
}

export interface AdminMarketOption {
  id: string;
  label: string;
  timezone: string;
  currencyCode: string;
  currencySymbol: string;
  countryLabel: string;
}

interface MarketMeta {
  dialCode: string;
  taxPercent: number;
  isDefault: boolean;
  gatewaysLabel: string;
}

const META_KEY = 'markets-meta';
const STORE_KEY = 'markets-rows';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const SEED: MarketRow[] = [
  {
    id: 'm-vn',
    name: 'Việt Nam',
    countryCode: 'VN',
    dialCode: '',
    currencyCode: 'VND',
    currencySymbol: 'đ',
    timeZone: 'Asia/Ho_Chi_Minh',
    taxPercent: 8,
    rideRegions: 0,
    foodRegions: 0,
    gatewaysLabel: 'Tất cả đã bật',
    isDefault: true,
  },
];

function isUuid(value: string): boolean {
  return UUID_RE.test(value);
}

function slugify(value: string): string {
  const base = value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `market-${Date.now()}`;
}

function defaultCenter(countryCode: string): { lat: number; lng: number } {
  const cc = countryCode.toUpperCase();
  if (cc === 'SG') return { lat: 1.3521, lng: 103.8198 };
  if (cc === 'TH') return { lat: 13.7563, lng: 100.5018 };
  return { lat: 10.7769, lng: 106.7009 };
}

function countryLabel(_code: string): string {
  return 'Việt Nam';
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sb(): any {
  return getSupabase() as any;
}

function loadMetaMap(): Record<string, MarketMeta> {
  return kvLoad<Record<string, MarketMeta>>(META_KEY, {});
}

function saveMetaMap(map: Record<string, MarketMeta>): void {
  kvSave(META_KEY, map);
  if (canUseAppSettings()) {
    void upsertAppSetting(META_KEY, map).catch((e) =>
      console.warn('[markets-meta]', e instanceof Error ? e.message : e),
    );
  }
}

async function hydrateMetaFromRemote(): Promise<Record<string, MarketMeta>> {
  let map = loadMetaMap();
  if (canUseAppSettings()) {
    try {
      const remote = await fetchAppSetting<Record<string, MarketMeta>>(META_KEY);
      if (remote && typeof remote === 'object') {
        map = { ...map, ...remote };
        kvSave(META_KEY, map);
      }
    } catch (e) {
      console.warn('[markets-meta]', e instanceof Error ? e.message : e);
    }
  }
  return map;
}

function persistLocalRows(rows: MarketRow[]): void {
  kvSave(STORE_KEY, rows);
}

function readLocalRows(): MarketRow[] {
  return kvLoad<MarketRow[]>(STORE_KEY, SEED.map((r) => ({ ...r })));
}

async function countZonesByMarket(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (isSupabaseMockMode()) return counts;
  try {
    const { data, error } = await sb().from('delivery_zones').select('market_id');
    if (error || !data) return counts;
    for (const row of data as Array<{ market_id: string }>) {
      const id = String(row.market_id);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  } catch {
    /* ignore */
  }
  return counts;
}

function toOption(row: MarketRow): AdminMarketOption {
  return {
    id: row.id,
    label: `${row.name} · ${row.currencyCode}`,
    timezone: row.timeZone,
    currencyCode: row.currencyCode,
    currencySymbol: row.currencySymbol,
    countryLabel: countryLabel(row.countryCode),
  };
}

export async function loadMarketRows(): Promise<MarketRow[]> {
  if (isSupabaseMockMode()) {
    return readLocalRows().map((m) => ({ ...m }));
  }

  const meta = await hydrateMetaFromRemote();
  const zoneCounts = await countZonesByMarket();

  try {
    const { data, error } = await sb()
      .from('markets')
      .select(
        'id, name, slug, country_code, timezone, currency_code, currency_symbol, currency_decimal_places, is_active',
      )
      .order('name', { ascending: true });
    if (error) throw new Error(error.message);

    if (data?.length) {
      const rows: MarketRow[] = (data as Array<Record<string, unknown>>).map((m) => {
        const id = String(m.id);
        const mmeta = meta[id];
        const zones = zoneCounts.get(id) ?? 0;
        return {
          id,
          name: String(m.name),
          countryCode: String(m.country_code ?? 'VN'),
          dialCode: mmeta?.dialCode ?? '',
          currencyCode: String(m.currency_code ?? 'VND'),
          currencySymbol: String(m.currency_symbol ?? '₫'),
          timeZone: String(m.timezone ?? 'Asia/Ho_Chi_Minh'),
          taxPercent: mmeta?.taxPercent ?? 0,
          rideRegions: zones,
          foodRegions: zones,
          gatewaysLabel: mmeta?.gatewaysLabel ?? 'Chưa cấu hình',
          isDefault: Boolean(mmeta?.isDefault),
        };
      });
      if (!rows.some((r) => r.isDefault) && rows[0]) {
        rows[0] = { ...rows[0], isDefault: true };
      }
      persistLocalRows(rows);
      return rows;
    }
  } catch (e) {
    console.warn('[markets]', e instanceof Error ? e.message : e);
  }

  // Fallback: local rows (may include markets saved before Supabase write succeeded)
  return readLocalRows().map((m) => ({ ...m }));
}

/** Options for region / food-region selects — same source as Cài đặt → Thị trường. */
export async function loadMarketOptions(): Promise<AdminMarketOption[]> {
  const rows = await loadMarketRows();
  if (rows.length) return rows.map(toOption);

  // Last resort so forms aren't empty while DB is empty
  return SEED.map(toOption);
}

export async function saveMarketRow(
  input: Omit<MarketRow, 'id' | 'rideRegions' | 'foodRegions' | 'gatewaysLabel'>,
  id?: string,
): Promise<MarketRow> {
  assertAdminWritable('lưu thị trường');
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên thị trường');

  const name = input.name.trim();
  const countryCode = (input.countryCode || 'VN').toUpperCase().slice(0, 2);
  const currencyCode = (input.currencyCode || 'VND').toUpperCase().slice(0, 3);
  const currencySymbol = input.currencySymbol || (currencyCode === 'VND' ? '₫' : currencyCode);
  const timeZone = input.timeZone || 'Asia/Ho_Chi_Minh';
  const dialCode = input.dialCode || '';
  const taxPercent = Number(input.taxPercent) || 0;
  const isDefault = Boolean(input.isDefault);

  if (isSupabaseMockMode()) {
    const local = readLocalRows();
    if (id) {
      const next = local.map((m) =>
        m.id === id
          ? {
              ...m,
              name,
              countryCode,
              dialCode,
              currencyCode,
              currencySymbol,
              timeZone,
              taxPercent,
              isDefault,
            }
          : isDefault
            ? { ...m, isDefault: false }
            : m,
      );
      persistLocalRows(next);
      const row = next.find((m) => m.id === id);
      if (!row) throw new Error('Không tìm thấy thị trường.');
      return { ...row };
    }
    const row: MarketRow = {
      id: `m-${Date.now()}`,
      name,
      countryCode,
      dialCode,
      currencyCode,
      currencySymbol,
      timeZone,
      taxPercent,
      rideRegions: 0,
      foodRegions: 0,
      gatewaysLabel: 'Chưa cấu hình',
      isDefault,
    };
    const next = isDefault
      ? [...local.map((m) => ({ ...m, isDefault: false })), row]
      : [...local, row];
    persistLocalRows(next);
    return { ...row };
  }

  const center = pointToEwkt(defaultCenter(countryCode));
  const payload = {
    name,
    slug: `${slugify(name)}-${Date.now().toString(36)}`,
    country_code: countryCode,
    timezone: timeZone,
    currency_code: currencyCode,
    currency_symbol: currencySymbol,
    currency_decimal_places: currencyCode === 'VND' ? 0 : 2,
    is_active: true,
    center,
  };

  let savedId = id && isUuid(id) ? id : null;

  if (savedId) {
    const { error } = await sb()
      .from('markets')
      .update({
        name: payload.name,
        country_code: payload.country_code,
        timezone: payload.timezone,
        currency_code: payload.currency_code,
        currency_symbol: payload.currency_symbol,
        currency_decimal_places: payload.currency_decimal_places,
        is_active: true,
      })
      .eq('id', savedId);
    if (error) throw new Error(`Không cập nhật thị trường: ${error.message}`);
  } else {
    const { data, error } = await sb().from('markets').insert(payload).select('id').single();
    if (error || !data?.id) {
      throw new Error(
        error?.message ? `Không tạo thị trường: ${error.message}` : 'Không tạo được thị trường.',
      );
    }
    savedId = String(data.id);
  }

  const meta = await hydrateMetaFromRemote();
  if (isDefault) {
    for (const key of Object.keys(meta)) {
      meta[key] = { ...meta[key]!, isDefault: false };
    }
  }
  meta[savedId!] = {
    dialCode,
    taxPercent,
    isDefault,
    gatewaysLabel: meta[savedId!]?.gatewaysLabel ?? 'Chưa cấu hình',
  };
  saveMetaMap(meta);

  const rows = await loadMarketRows();
  const row = rows.find((m) => m.id === savedId);
  if (!row) {
    return {
      id: savedId!,
      name,
      countryCode,
      dialCode,
      currencyCode,
      currencySymbol,
      timeZone,
      taxPercent,
      rideRegions: 0,
      foodRegions: 0,
      gatewaysLabel: 'Chưa cấu hình',
      isDefault,
    };
  }
  return { ...row };
}

export async function deleteMarketRow(id: string): Promise<void> {
  assertAdminWritable('xóa thị trường');

  if (isSupabaseMockMode()) {
    const local = readLocalRows();
    const row = local.find((m) => m.id === id);
    if (!row) throw new Error('Không tìm thấy thị trường.');
    if (row.isDefault && local.length > 1) {
      throw new Error(
        'Không thể xóa thị trường mặc định. Đặt thị trường khác làm mặc định trước.',
      );
    }
    persistLocalRows(local.filter((m) => m.id !== id));
    return;
  }

  const rows = await loadMarketRows();
  const row = rows.find((m) => m.id === id);
  if (!row) throw new Error('Không tìm thấy thị trường.');
  if (row.isDefault && rows.length > 1) {
    throw new Error(
      'Không thể xóa thị trường mặc định. Đặt thị trường khác làm mặc định trước.',
    );
  }

  if (isUuid(id)) {
    const { error } = await sb().from('markets').delete().eq('id', id);
    if (error) throw new Error(`Không xóa được thị trường: ${error.message}`);
  }

  const meta = loadMetaMap();
  delete meta[id];
  saveMetaMap(meta);

  const local = readLocalRows().filter((m) => m.id !== id);
  persistLocalRows(local);
}
