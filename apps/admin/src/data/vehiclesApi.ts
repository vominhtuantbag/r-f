import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import { adminUsesSampleData } from '../lib/adminDataMode';
import { kvLoad, kvSave } from '../lib/localKvStore';
import { loadMarketOptions } from './marketsRepo';
import type { AdminRegion } from './regionsApi';

export type CommissionType = 'fixed' | 'percent';

export interface RegionPricingRow {
  regionId: string;
  regionName: string;
  currencyCode: string;
  currencySymbol: string;
  baseFareMinor: number;
  perKmMinor: number;
  waitingPerMinuteMinor: number;
}

export interface AdminVehicleType {
  id: string;
  name: string;
  slug: string;
  capacity: number;
  regionIds: string[];
  regionNames: string[];
  baseFareMinor: number;
  perKmMinor: number;
  perMinuteMinor: number;
  waitingStartMinutes: number;
  extraStopFeeMinor: number;
  minFareMinor: number;
  commissionType: CommissionType;
  commissionValue: number;
  isActive: boolean;
  description: string;
  imageDataUrl: string | null;
  mapIconDataUrl: string | null;
  regionPricing: RegionPricingRow[];
  sortOrder: number;
  marketId: string;
}

export interface VehicleInput {
  name: string;
  capacity: number;
  regionIds?: string[];
  baseFareMinor: number;
  perKmMinor: number;
  perMinuteMinor: number;
  waitingStartMinutes: number;
  extraStopFeeMinor: number;
  commissionType: CommissionType;
  commissionValue: number;
  isActive: boolean;
  description: string;
  imageDataUrl: string | null;
  mapIconDataUrl: string | null;
  regionPricing?: RegionPricingRow[];
}

type VehicleExtras = {
  waitingStartMinutes: number;
  extraStopFeeMinor: number;
  commissionType: CommissionType;
  commissionValue: number;
  description: string;
  imageDataUrl: string | null;
  mapIconDataUrl: string | null;
};

/** Known seed / demo vehicle ids — never show on Phương tiện. */
const SAMPLE_VEHICLE_IDS = new Set([
  'veh-bike-001',
  'veh-car-001',
  'veh-truck-001',
  'veh-economy-demo',
]);

const HIDDEN_IDS_KEY = 'vehicles-hidden-ids';

function loadHiddenIds(): Set<string> {
  return new Set(kvLoad<string[]>(HIDDEN_IDS_KEY, []));
}

function persistHiddenIds(ids: Set<string>): void {
  if (adminUsesSampleData()) return;
  kvSave(HIDDEN_IDS_KEY, [...ids]);
}

function hideVehicleId(id: string): void {
  const ids = loadHiddenIds();
  ids.add(id);
  persistHiddenIds(ids);
}

/** Normalize Vietnamese for name compare (Xe Ôm / Xe Om / xe ôm). */
function normalizeVehicleName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Vehicles named "Xe Ôm" that should be removed from the list. */
export function isXeOmVehicleName(name: string): boolean {
  const n = normalizeVehicleName(name);
  return n === 'xe om' || n.startsWith('xe om ') || /^xe\s*om\b/.test(n);
}

function shouldHideVehicle(v: Pick<AdminVehicleType, 'id' | 'name'>): boolean {
  if (SAMPLE_VEHICLE_IDS.has(v.id)) return true;
  if (loadHiddenIds().has(v.id)) return true;
  if (isXeOmVehicleName(v.name)) return true;
  return false;
}

const extrasById = new Map<string, VehicleExtras>();
const customVehicles: AdminVehicleType[] = kvLoad<AdminVehicleType[]>('vehicles-custom', []).filter(
  (v) => !SAMPLE_VEHICLE_IDS.has(v.id) && !isXeOmVehicleName(v.name),
);

// Persist cleaned list (drops leftover Xe Ôm samples from older sessions)
if (typeof localStorage !== 'undefined') {
  kvSave('vehicles-custom', customVehicles);
}

function persistCustomVehicles(): void {
  if (adminUsesSampleData()) return;
  kvSave(
    'vehicles-custom',
    customVehicles.filter((v) => !SAMPLE_VEHICLE_IDS.has(v.id) && !isXeOmVehicleName(v.name)),
  );
}

function persistExtras(): void {
  if (adminUsesSampleData()) return;
  const obj: Record<string, VehicleExtras> = {};
  for (const [id, meta] of extrasById) obj[id] = meta;
  kvSave('vehicles-extras', obj);
}

function hydrateExtras(): void {
  if (extrasById.size) return;
  const raw = kvLoad<Record<string, VehicleExtras>>('vehicles-extras', {});
  for (const [id, meta] of Object.entries(raw)) extrasById.set(id, meta);
}

function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || `xe-${Date.now()}`;
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `veh-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

function defaultExtras(): VehicleExtras {
  return {
    waitingStartMinutes: 3,
    extraStopFeeMinor: 0,
    commissionType: 'percent',
    commissionValue: 20,
    description: '',
    imageDataUrl: null,
    mapIconDataUrl: null,
  };
}

function withExtras(base: AdminVehicleType): AdminVehicleType {
  hydrateExtras();
  const meta = extrasById.get(base.id);
  if (!meta) return base;
  return {
    ...base,
    waitingStartMinutes: meta.waitingStartMinutes,
    extraStopFeeMinor: meta.extraStopFeeMinor,
    commissionType: meta.commissionType,
    commissionValue: meta.commissionValue,
    description: meta.description || base.description,
    imageDataUrl: meta.imageDataUrl ?? base.imageDataUrl,
    mapIconDataUrl: meta.mapIconDataUrl ?? base.mapIconDataUrl,
  };
}

function rememberExtras(vehicle: AdminVehicleType): void {
  hydrateExtras();
  extrasById.set(vehicle.id, {
    waitingStartMinutes: vehicle.waitingStartMinutes,
    extraStopFeeMinor: vehicle.extraStopFeeMinor,
    commissionType: vehicle.commissionType,
    commissionValue: vehicle.commissionValue,
    description: vehicle.description,
    imageDataUrl: vehicle.imageDataUrl,
    mapIconDataUrl: vehicle.mapIconDataUrl,
  });
  persistExtras();
}

function upsertCustom(vehicle: AdminVehicleType): void {
  const idx = customVehicles.findIndex((v) => v.id === vehicle.id);
  if (idx >= 0) customVehicles[idx] = vehicle;
  else customVehicles.push(vehicle);
  persistCustomVehicles();
}

async function resolveMarketId(): Promise<string> {
  const markets = await loadMarketOptions();
  if (markets[0]?.id) return markets[0].id;
  throw new Error('Chưa có thị trường. Tạo thị trường trong Cài đặt → Thị trường trước.');
}

function mapLiveRow(row: Record<string, unknown>): AdminVehicleType {
  return withExtras({
    id: String(row.id),
    name: String(row.name ?? ''),
    slug: String(row.slug ?? ''),
    capacity: Number(row.capacity ?? 1),
    regionIds: [],
    regionNames: [],
    baseFareMinor: Number(row.base_fare_minor ?? 0),
    perKmMinor: Number(row.per_km_minor ?? 0),
    perMinuteMinor: Number(row.per_minute_minor ?? 0),
    waitingStartMinutes: 3,
    extraStopFeeMinor: 0,
    minFareMinor: Number(row.min_fare_minor ?? 0),
    commissionType: 'percent',
    commissionValue: 20,
    isActive: Boolean(row.is_active ?? true),
    description: '',
    imageDataUrl: (row.icon_url as string | null) ?? null,
    mapIconDataUrl: null,
    regionPricing: [],
    sortOrder: Number(row.sort_order ?? 0),
    marketId: String(row.market_id ?? ''),
  });
}

/**
 * Hide/remove "Xe Ôm" leftovers (user cannot hard-delete when rides still reference them).
 * Soft-hides in KV and deactivates in Supabase when possible.
 */
async function purgeXeOmVehicles(rows: AdminVehicleType[]): Promise<void> {
  const targets = rows.filter((v) => isXeOmVehicleName(v.name));
  if (!targets.length) return;

  for (const v of targets) {
    hideVehicleId(v.id);
    const idx = customVehicles.findIndex((c) => c.id === v.id);
    if (idx >= 0) customVehicles.splice(idx, 1);
    extrasById.delete(v.id);

    if (!isSupabaseMockMode()) {
      try {
        const sb = getSupabase();
        const { error: delErr } = await sb.from('vehicle_types').delete().eq('id', v.id);
        if (delErr) {
          // FK from rides — deactivate instead so it stays out of active catalogs
          await sb.from('vehicle_types').update({ is_active: false }).eq('id', v.id);
        }
      } catch {
        // ignore — already hidden locally
      }
    }
  }
  persistCustomVehicles();
  persistExtras();
}

/** Only real/admin-created vehicles — no seed/demo / Xe Ôm leftovers. */
export async function loadVehicleTypes(): Promise<AdminVehicleType[]> {
  hydrateExtras();

  let rows: AdminVehicleType[] = [];

  if (!isSupabaseMockMode()) {
    try {
      const { data, error } = await getSupabase()
        .from('vehicle_types')
        .select(
          'id, name, slug, base_fare_minor, per_km_minor, per_minute_minor, min_fare_minor, is_active, sort_order',
        )
        .order('sort_order', { ascending: true });
      if (error) throw error;
      const live = (data ?? []).map((row) =>
        mapLiveRow(row as unknown as Record<string, unknown>),
      );
      const liveIds = new Set(live.map((v) => v.id));
      const localOnly = customVehicles
        .filter((v) => !liveIds.has(v.id))
        .map(withExtras);
      rows = [...live, ...localOnly];
    } catch (e) {
      console.warn('[vehicles] live load failed, using local', e);
      rows = customVehicles.map(withExtras);
    }
  } else {
    rows = customVehicles.map(withExtras);
  }

  await purgeXeOmVehicles(rows);
  return rows.filter((v) => !shouldHideVehicle(v));
}

export async function getVehicleType(id: string): Promise<AdminVehicleType | null> {
  const all = await loadVehicleTypes();
  return all.find((v) => v.id === id) ?? null;
}

export async function saveVehicleType(
  input: VehicleInput,
  editId?: string | null,
): Promise<AdminVehicleType> {
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên loại xe.');
  if (input.capacity < 1) throw new Error('Số chỗ ngồi phải từ 1 trở lên.');

  assertAdminWritable('lưu loại xe');
  hydrateExtras();

  const id = editId || newId();
  const existingCustom = customVehicles.find((v) => v.id === id);
  const existingExtra = extrasById.get(id) ?? defaultExtras();
  const marketId = existingCustom?.marketId || (await resolveMarketId());
  const sortOrder =
    existingCustom?.sortOrder ??
    customVehicles.length + 1;

  const resolvedImage =
    input.imageDataUrl ?? existingExtra.imageDataUrl ?? existingCustom?.imageDataUrl ?? null;
  const resolvedMapIcon =
    input.mapIconDataUrl ?? existingExtra.mapIconDataUrl ?? existingCustom?.mapIconDataUrl ?? null;

  const vehicle: AdminVehicleType = {
    id,
    name: input.name.trim(),
    slug: slugify(input.name),
    capacity: input.capacity,
    regionIds: [],
    regionNames: [],
    baseFareMinor: Number(input.baseFareMinor) || 0,
    perKmMinor: Number(input.perKmMinor) || 0,
    perMinuteMinor: Number(input.perMinuteMinor) || 0,
    waitingStartMinutes: Number(input.waitingStartMinutes) || 0,
    extraStopFeeMinor: Number(input.extraStopFeeMinor) || 0,
    minFareMinor: Math.max(
      Number(input.baseFareMinor) || 0,
      Math.round((Number(input.baseFareMinor) || 0) * 0.8),
    ),
    commissionType: input.commissionType,
    commissionValue: Number(input.commissionValue) || 0,
    isActive: Boolean(input.isActive),
    description: input.description.trim(),
    imageDataUrl: resolvedImage,
    mapIconDataUrl: resolvedMapIcon,
    regionPricing: [],
    sortOrder,
    marketId,
  };

  if (!isSupabaseMockMode()) {
    const payload = {
      market_id: vehicle.marketId,
      name: vehicle.name,
      slug: vehicle.slug,
      capacity: vehicle.capacity,
      icon_url: vehicle.imageDataUrl,
      base_fare_minor: vehicle.baseFareMinor,
      per_km_minor: vehicle.perKmMinor,
      per_minute_minor: vehicle.perMinuteMinor,
      min_fare_minor: vehicle.minFareMinor,
      supports_parcel: /giao|xe máy|2 bánh|bike|parcel/i.test(vehicle.name),
      supports_intercity: /ô tô|car|sedan/i.test(vehicle.name),
      sort_order: vehicle.sortOrder,
      is_active: vehicle.isActive,
    };

    if (editId) {
      const { error } = await getSupabase()
        .from('vehicle_types')
        .update(payload)
        .eq('id', id);
      if (error) throw new Error(error.message || 'Không cập nhật được loại xe');
    } else {
      const { data, error } = await getSupabase()
        .from('vehicle_types')
        .insert({ id, ...payload })
        .select('id')
        .maybeSingle();
      if (error) {
        // Retry without forcing id (let DB generate uuid) if custom id rejected
        const retry = await getSupabase()
          .from('vehicle_types')
          .insert(payload)
          .select('id')
          .maybeSingle();
        if (retry.error) throw new Error(retry.error.message || 'Không tạo được loại xe');
        vehicle.id = String((retry.data as { id?: string } | null)?.id ?? vehicle.id);
      } else if (data && (data as { id?: string }).id) {
        vehicle.id = String((data as { id: string }).id);
      }
    }
  }

  rememberExtras(vehicle);
  upsertCustom(vehicle);
  return vehicle;
}

export async function setVehicleActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable('cập nhật trạng thái xe');
  if (!isSupabaseMockMode()) {
    const { error } = await getSupabase()
      .from('vehicle_types')
      .update({ is_active: isActive })
      .eq('id', id);
    if (error) throw new Error(error.message || 'Không cập nhật được trạng thái');
  }
  const c = customVehicles.find((v) => v.id === id);
  if (c) {
    c.isActive = isActive;
    persistCustomVehicles();
  }
}

export async function deleteVehicleType(id: string): Promise<void> {
  assertAdminWritable('xóa loại xe');

  let hardDeleted = false;
  if (!isSupabaseMockMode()) {
    const sb = getSupabase();
    const { error } = await sb.from('vehicle_types').delete().eq('id', id);
    if (error) {
      // Likely FK from rides.vehicle_type_id — soft-remove from admin list instead
      await sb.from('vehicle_types').update({ is_active: false }).eq('id', id);
    } else {
      hardDeleted = true;
    }
  } else {
    hardDeleted = true;
  }

  hideVehicleId(id);
  const i = customVehicles.findIndex((v) => v.id === id);
  if (i >= 0) customVehicles.splice(i, 1);
  extrasById.delete(id);
  persistCustomVehicles();
  persistExtras();

  if (!hardDeleted) {
    // Still removed from UI; no throw so admin can clear stuck rows
    return;
  }
}

export function buildRegionPricing(
  regionIds: string[],
  regions: AdminRegion[],
  defaults: { baseFareMinor: number; perKmMinor: number; perMinuteMinor: number },
  previous: RegionPricingRow[],
): RegionPricingRow[] {
  return regionIds.map((id) => {
    const prev = previous.find((p) => p.regionId === id);
    const r = regions.find((x) => x.id === id);
    return {
      regionId: id,
      regionName: r?.name ?? prev?.regionName ?? '—',
      currencyCode: r?.currencyCode ?? prev?.currencyCode ?? 'VND',
      currencySymbol: r?.currencySymbol ?? prev?.currencySymbol ?? '₫',
      baseFareMinor: prev?.baseFareMinor ?? defaults.baseFareMinor,
      perKmMinor: prev?.perKmMinor ?? defaults.perKmMinor,
      waitingPerMinuteMinor: prev?.waitingPerMinuteMinor ?? defaults.perMinuteMinor,
    };
  });
}

export function fileToDataUrl(file: File, maxBytes: number): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Tệp vượt quá dung lượng cho phép (${Math.round(maxBytes / 1024)} KB).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không đọc được tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}
