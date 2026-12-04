import { getMockStore, getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { LatLng } from '../lib/geo';
import { defaultMapCenter, pointToEwkt, polygonToEwkt } from '../lib/geo';
import { kvLoad, kvSave } from '../lib/localKvStore';
import { loadMarketOptions } from './marketsRepo';

export type DistanceUnit = 'km' | 'mi';

export interface AdminRegion {
  id: string;
  name: string;
  countryLabel: string;
  marketId: string;
  marketName: string;
  currencyCode: string;
  currencySymbol: string;
  distanceUnit: DistanceUnit;
  timezone: string;
  isActive: boolean;
  taxPercent: number;
  polygon: LatLng[];
}

export interface RegionInput {
  name: string;
  marketId: string;
  distanceUnit: DistanceUnit;
  timezone: string;
  isActive: boolean;
  taxPercent: number;
  polygon: LatLng[];
}

export interface AdminMarketOption {
  id: string;
  label: string;
  timezone: string;
  currencyCode: string;
  currencySymbol: string;
  countryLabel: string;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const REGIONS_KV_KEY = 'regions-custom';

/** Extra mock fields not on DeliveryZone domain. */
const extras = new Map<
  string,
  { distanceUnit: DistanceUnit; timezone: string; taxPercent: number; countryLabel: string }
>();

const customRegions: AdminRegion[] = kvLoad<AdminRegion[]>(REGIONS_KV_KEY, []);
let demoSeeded = false;

function persistCustomRegions(): void {
  kvSave(REGIONS_KV_KEY, customRegions);
}

function rect(center: LatLng, dLat = 0.012, dLng = 0.012): LatLng[] {
  return [
    { lat: center.lat - dLat, lng: center.lng - dLng },
    { lat: center.lat - dLat, lng: center.lng + dLng },
    { lat: center.lat + dLat, lng: center.lng + dLng },
    { lat: center.lat + dLat, lng: center.lng - dLng },
  ];
}

function ensureSeedExtras() {
  if (extras.size > 0) return;
  extras.set('zone-q1-001', {
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    taxPercent: 0,
    countryLabel: 'Việt Nam',
  });
  extras.set('zone-q3-001', {
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    taxPercent: 0,
    countryLabel: 'Việt Nam',
  });
}

function fromStoreZones(): AdminRegion[] {
  ensureSeedExtras();
  const store = getMockStore();
  return store.zones.map((z) => {
    const market = store.markets.find((m) => m.id === z.marketId);
    const meta = extras.get(z.id) ?? {
      distanceUnit: 'km' as const,
      timezone: market?.timezone ?? 'Asia/Ho_Chi_Minh',
      taxPercent: 0,
      countryLabel: market?.countryCode === 'VN' ? 'Việt Nam' : market?.countryCode ?? '—',
    };
    const polygon =
      z.polygon.length >= 3
        ? z.polygon.map((p) => ({ lat: p.lat, lng: p.lng }))
        : rect(market?.center ?? { lat: 10.7769, lng: 106.7009 });
    return {
      id: z.id,
      name: z.name,
      countryLabel: meta.countryLabel,
      marketId: z.marketId,
      marketName: market?.name ?? '—',
      currencyCode: z.currency.code,
      currencySymbol: z.currency.symbol === '₫' ? '₫' : z.currency.symbol,
      distanceUnit: meta.distanceUnit,
      timezone: meta.timezone,
      isActive: z.isActive,
      taxPercent: meta.taxPercent,
      polygon,
    };
  });
}

const demoExtras: AdminRegion[] = [
  {
    id: 'zone-demo-td',
    name: 'Thủ Đức',
    countryLabel: 'Việt Nam',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    currencySymbol: '₫',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    taxPercent: 0,
    polygon: rect({ lat: 10.8494, lng: 106.7537 }, 0.02, 0.02),
  },
  {
    id: 'zone-demo-btn',
    name: 'Bình Thạnh',
    countryLabel: 'Việt Nam',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    currencyCode: 'VND',
    currencySymbol: '₫',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    taxPercent: 8,
    polygon: rect({ lat: 10.8106, lng: 106.7091 }),
  },
  {
    id: 'zone-demo-hn',
    name: 'Hoàn Kiếm',
    countryLabel: 'Việt Nam',
    marketId: 'mkt-hn-001',
    marketName: 'Hà Nội',
    currencyCode: 'VND',
    currencySymbol: '₫',
    distanceUnit: 'km',
    timezone: 'Asia/Ho_Chi_Minh',
    isActive: true,
    taxPercent: 0,
    polygon: rect({ lat: 21.0285, lng: 105.8542 }),
  },
];

const FALLBACK_MARKETS: AdminMarketOption[] = [
  {
    id: 'mkt-hcm-001',
    label: 'TP. Hồ Chí Minh · VND',
    timezone: 'Asia/Ho_Chi_Minh',
    currencyCode: 'VND',
    currencySymbol: '₫',
    countryLabel: 'Việt Nam',
  },
  {
    id: 'mkt-hn-001',
    label: 'Hà Nội · VND',
    timezone: 'Asia/Ho_Chi_Minh',
    currencyCode: 'VND',
    currencySymbol: '₫',
    countryLabel: 'Việt Nam',
  },
];

function mapMockMarkets(): AdminMarketOption[] {
  try {
    return getMockStore().markets.map((m) => ({
      id: m.id,
      label: `${m.name} · ${m.currency.code}`,
      timezone: m.timezone,
      currencyCode: m.currency.code,
      currencySymbol: m.currency.symbol,
      countryLabel: m.countryCode === 'VN' ? 'Việt Nam' : m.countryCode,
    }));
  } catch {
    return FALLBACK_MARKETS.map((m) => ({ ...m }));
  }
}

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

/** Untyped client — delivery_zones / markets geography cols are outside generated Database. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sb(): any {
  return getSupabase() as any;
}

function upsertLocalRegion(region: AdminRegion): void {
  const idx = customRegions.findIndex((r) => r.id === region.id);
  if (idx >= 0) customRegions[idx] = region;
  else customRegions.push(region);
  persistCustomRegions();
}

function removeLocalRegion(id: string): void {
  const i = customRegions.findIndex((r) => r.id === id);
  if (i >= 0) {
    customRegions.splice(i, 1);
    persistCustomRegions();
  }
}

/** Same source as Cài đặt → Thị trường (Supabase + local). */
export async function loadMarkets(): Promise<AdminMarketOption[]> {
  try {
    const options = await loadMarketOptions();
    if (options.length) return options;
  } catch (e) {
    console.warn('[markets]', e instanceof Error ? e.message : e);
  }

  if (isSupabaseMockMode()) {
    const mock = mapMockMarkets();
    if (mock.length) return mock;
  }

  return FALLBACK_MARKETS.map((m) => ({ ...m }));
}

async function ensureLiveMarketId(
  preferredId: string,
  market: AdminMarketOption,
): Promise<string> {
  if (isUuid(preferredId)) return preferredId;

  const supabase = sb();
  const existing = await supabase
    .from('markets')
    .select('id, name, currency_code, currency_symbol, timezone, country_code')
    .limit(50);
  if (!existing.error && existing.data?.length) {
    const nameHint = market.label.split(' · ')[0]?.trim() ?? '';
    const byName = existing.data.find((row: Record<string, unknown>) => {
      const name = String(row.name);
      return name === nameHint || name.includes(nameHint) || nameHint.includes(name);
    });
    return String((byName ?? existing.data[0]!).id);
  }

  const center = defaultMapCenter();
  const name = market.label.split(' · ')[0]?.trim() || 'Thị trường mới';
  const inserted = await supabase
    .from('markets')
    .insert({
      name,
      slug: `${slugify(name)}-${Date.now().toString(36)}`,
      country_code: 'VN',
      timezone: market.timezone || 'Asia/Ho_Chi_Minh',
      currency_code: market.currencyCode || 'VND',
      currency_symbol: market.currencySymbol || '₫',
      currency_decimal_places: market.currencyCode === 'VND' ? 0 : 2,
      is_active: true,
      center: pointToEwkt(center),
    })
    .select('id')
    .single();

  if (inserted.error || !inserted.data?.id) {
    throw new Error(
      inserted.error?.message
        ? `Không tạo được thị trường trên Supabase: ${inserted.error.message}`
        : 'Chưa có thị trường trên Supabase. Tạo thị trường trước khi thêm vùng.',
    );
  }
  return String(inserted.data.id);
}

function buildRegionFromMarket(
  id: string,
  input: RegionInput,
  market: AdminMarketOption,
  marketId: string,
): AdminRegion {
  return {
    id,
    name: input.name.trim(),
    countryLabel: market.countryLabel,
    marketId,
    marketName: market.label.split(' · ')[0] ?? market.label,
    currencyCode: market.currencyCode,
    currencySymbol: market.currencySymbol,
    distanceUnit: input.distanceUnit,
    timezone: input.timezone,
    isActive: input.isActive,
    taxPercent: input.taxPercent,
    polygon: input.polygon.map((p) => ({ ...p })),
  };
}

function mergeRegions(primary: AdminRegion[], secondary: AdminRegion[]): AdminRegion[] {
  const map = new Map<string, AdminRegion>();
  for (const r of secondary) map.set(r.id, r);
  for (const r of primary) map.set(r.id, r);
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
}

export async function loadRegions(): Promise<AdminRegion[]> {
  if (isSupabaseMockMode()) {
    if (!demoSeeded) {
      for (const r of demoExtras) {
        if (!customRegions.some((c) => c.id === r.id)) customRegions.push(r);
      }
      demoSeeded = true;
      persistCustomRegions();
    }
    const storeIds = new Set(fromStoreZones().map((r) => r.id));
    return [
      ...fromStoreZones(),
      ...customRegions.filter((r) => !storeIds.has(r.id)),
    ];
  }

  const demoIds = new Set(demoExtras.map((r) => r.id));
  const local = kvLoad<AdminRegion[]>(REGIONS_KV_KEY, customRegions).filter(
    (r) => !demoIds.has(r.id),
  );
  // Keep in-memory array in sync with KV (other tabs / cold start)
  customRegions.splice(0, customRegions.length, ...local);

  let dbRows: AdminRegion[] = [];
  try {
    const supabase = sb();
    const { data, error } = await supabase
      .from('delivery_zones')
      .select('id, name, market_id, currency_code, currency_symbol, is_active')
      .order('name', { ascending: true });
    if (error) {
      console.warn('[regions]', error.message);
    } else {
      const markets = await loadMarkets();
      const marketMap = new Map(markets.map((m) => [m.id, m]));
      dbRows = (data ?? []).map((z: Record<string, unknown>) => {
        const m = marketMap.get(String(z.market_id));
        return {
          id: String(z.id),
          name: String(z.name),
          countryLabel: m?.countryLabel ?? '—',
          marketId: String(z.market_id),
          marketName: m?.label.split(' · ')[0] ?? '—',
          currencyCode: String(z.currency_code ?? m?.currencyCode ?? 'VND'),
          currencySymbol: String(z.currency_symbol ?? m?.currencySymbol ?? '₫'),
          distanceUnit: 'km' as const,
          timezone: m?.timezone ?? 'Asia/Ho_Chi_Minh',
          isActive: Boolean(z.is_active),
          taxPercent: 0,
          polygon: [] as LatLng[],
        };
      });
    }
  } catch (e) {
    console.warn('[regions]', e instanceof Error ? e.message : e);
  }

  return mergeRegions(dbRows, customRegions);
}

export async function getRegion(id: string): Promise<AdminRegion | null> {
  const all = await loadRegions();
  return all.find((r) => r.id === id) ?? null;
}

export async function saveRegion(
  input: RegionInput,
  editId?: string | null,
): Promise<AdminRegion> {
  if (input.polygon.length < 3) {
    throw new Error('Vùng cần tối thiểu 3 điểm mốc để khép kín đa giác.');
  }
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên vùng.');
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường.');

  const markets = await loadMarkets();
  const market = markets.find((m) => m.id === input.marketId);
  if (!market) throw new Error('Không tìm thấy thị trường đã chọn.');

  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const id = editId ?? `zone-${Date.now()}`;
    const region = buildRegionFromMarket(id, input, market, market.id);
    extras.set(id, {
      distanceUnit: input.distanceUnit,
      timezone: input.timezone,
      taxPercent: input.taxPercent,
      countryLabel: market.countryLabel,
    });

    const zonePayload = {
      id,
      marketId: market.id,
      name: region.name,
      currency: {
        code: market.currencyCode,
        symbol: market.currencySymbol,
        decimalPlaces: 0,
        name: 'Vietnamese Dong',
      },
      deliveryFeeMinor: 15_000,
      freeDeliveryMinOrderMinor: 150_000 as number | null,
      minOrderMinor: 30_000,
      polygon: input.polygon.map((p) => ({ lat: p.lat, lng: p.lng })),
      isActive: input.isActive,
    };

    const zoneIdx = store.zones.findIndex((z) => z.id === id);
    const customIdx = customRegions.findIndex((r) => r.id === id);
    if (zoneIdx >= 0) {
      store.zones[zoneIdx] = zonePayload;
    } else if (customIdx >= 0) {
      customRegions[customIdx] = region;
      persistCustomRegions();
    } else {
      store.zones.push(zonePayload);
    }
    return region;
  }

  const marketId = await ensureLiveMarketId(input.marketId, market);
  const polygonEwkt = polygonToEwkt(input.polygon);
  const payload = {
    market_id: marketId,
    name: input.name.trim(),
    currency_code: market.currencyCode || 'VND',
    currency_symbol: market.currencySymbol || '₫',
    currency_decimal_places: market.currencyCode === 'VND' ? 0 : 2,
    delivery_fee_minor: 15_000,
    min_order_minor: 30_000,
    free_delivery_min_order_minor: 150_000,
    polygon: polygonEwkt,
    is_active: input.isActive,
  };

  const supabase = sb();
  let savedId = editId && isUuid(editId) ? editId : null;
  let dbError: string | null = null;

  try {
    if (savedId) {
      const updated = await supabase
        .from('delivery_zones')
        .update(payload)
        .eq('id', savedId)
        .select('id')
        .maybeSingle();
      if (updated.error) {
        dbError = updated.error.message;
      } else if (!updated.data?.id) {
        // Row missing locally-only id — insert new
        savedId = null;
      }
    }

    if (!savedId) {
      const inserted = await supabase
        .from('delivery_zones')
        .insert(payload)
        .select('id')
        .single();
      if (inserted.error || !inserted.data?.id) {
        dbError = inserted.error?.message ?? 'Không ghi được delivery_zones';
      } else {
        savedId = String(inserted.data.id);
        dbError = null;
        // Drop previous local-only id if we upgraded to UUID
        if (editId && editId !== savedId) removeLocalRegion(editId);
      }
    }
  } catch (e) {
    dbError = e instanceof Error ? e.message : String(e);
  }

  const localId = savedId ?? editId ?? `zone-local-${Date.now()}`;
  const region = buildRegionFromMarket(localId, input, market, marketId);
  upsertLocalRegion(region);

  if (dbError) {
    console.warn('[regions] live write issue, local copy kept:', dbError);
  }

  return region;
}

export async function setRegionActive(id: string, isActive: boolean): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    const idx = store.zones.findIndex((z) => z.id === id);
    if (idx >= 0) {
      store.zones[idx] = { ...store.zones[idx]!, isActive };
      return;
    }
    const c = customRegions.find((r) => r.id === id);
    if (c) {
      c.isActive = isActive;
      persistCustomRegions();
    }
    return;
  }

  const local = customRegions.find((r) => r.id === id);
  if (local) {
    local.isActive = isActive;
    persistCustomRegions();
  }

  if (!isUuid(id)) return;

  const { error } = await sb()
    .from('delivery_zones')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) {
    console.warn('[regions] setActive', error.message);
    if (!local) throw new Error(`Không cập nhật được vùng: ${error.message}`);
  }
}

export async function deleteRegion(id: string): Promise<void> {
  if (isSupabaseMockMode()) {
    const store = getMockStore();
    store.zones = store.zones.filter((z) => z.id !== id);
    removeLocalRegion(id);
    extras.delete(id);
    return;
  }

  removeLocalRegion(id);
  if (!isUuid(id)) return;

  const { error } = await sb().from('delivery_zones').delete().eq('id', id);
  if (error) {
    console.warn('[regions] delete', error.message);
    throw new Error(`Không xóa được vùng: ${error.message}`);
  }
}
