import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { assertAdminWritable } from '../lib/adminWriteGate';
import type { LatLng } from '../lib/geo';
import { pointToEwkt } from '../lib/geo';
import { loadMarkets, type AdminMarketOption } from './regionsApi';

export interface AdminIntercityRoute {
  id: string;
  marketId: string;
  marketName: string;
  name: string;
  originLabel: string;
  destinationLabel: string;
  origin: LatLng | null;
  destination: LatLng | null;
  baseFareMinor: number;
  isActive: boolean;
  createdAt: string;
}

export interface IntercityRouteInput {
  marketId: string;
  name: string;
  originLabel: string;
  destinationLabel: string;
  origin: LatLng;
  destination: LatLng;
  baseFareMinor: number;
  isActive: boolean;
}

const ROUTE_SELECT =
  'id, market_id, name, origin_label, destination_label, origin, destination, base_fare_minor, is_active, created_at';

type RouteRow = {
  id: string;
  market_id: string;
  name: string;
  origin_label: string;
  destination_label: string;
  origin: unknown;
  destination: unknown;
  base_fare_minor: number;
  is_active: boolean;
  created_at: string;
};

/** Untyped client — geography columns sit outside generated Database. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function sb(): any {
  return getSupabase() as any;
}

function parsePoint(raw: unknown): LatLng | null {
  if (raw && typeof raw === 'object') {
    const obj = raw as { type?: string; coordinates?: number[]; lat?: number; lng?: number };
    if (typeof obj.lat === 'number' && typeof obj.lng === 'number') {
      return { lat: obj.lat, lng: obj.lng };
    }
    if (obj.type === 'Point' && Array.isArray(obj.coordinates) && obj.coordinates.length >= 2) {
      return { lng: Number(obj.coordinates[0]), lat: Number(obj.coordinates[1]) };
    }
  }
  if (typeof raw === 'string') {
    const m = raw.match(/POINT\s*\(\s*([-\d.]+)\s+([-\d.]+)\s*\)/i);
    if (m) return { lng: Number(m[1]), lat: Number(m[2]) };
  }
  return null;
}

function isoDaysAgo(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

const seed: AdminIntercityRoute[] = [
  {
    id: 'icr-hcm-vt',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    name: 'TP.HCM → Vũng Tàu',
    originLabel: 'Bến xe miền Đông mới',
    destinationLabel: 'Bến xe Vũng Tàu',
    origin: { lat: 10.812, lng: 106.76 },
    destination: { lat: 10.346, lng: 107.084 },
    baseFareMinor: 180_000,
    isActive: true,
    createdAt: isoDaysAgo(40),
  },
  {
    id: 'icr-hcm-dl',
    marketId: 'mkt-hcm-001',
    marketName: 'TP. Hồ Chí Minh',
    name: 'TP.HCM → Đà Lạt',
    originLabel: 'Sân bay Tân Sơn Nhất',
    destinationLabel: 'Chợ Đà Lạt',
    origin: { lat: 10.818, lng: 106.652 },
    destination: { lat: 11.9404, lng: 108.4583 },
    baseFareMinor: 650_000,
    isActive: true,
    createdAt: isoDaysAgo(28),
  },
  {
    id: 'icr-hn-hp',
    marketId: 'mkt-hn-001',
    marketName: 'Hà Nội',
    name: 'Hà Nội → Hải Phòng',
    originLabel: 'Bến xe Giáp Bát',
    destinationLabel: 'Bến xe Niệm Nghĩa',
    origin: { lat: 20.980, lng: 105.841 },
    destination: { lat: 20.8449, lng: 106.6881 },
    baseFareMinor: 220_000,
    isActive: false,
    createdAt: isoDaysAgo(12),
  },
];

let store: AdminIntercityRoute[] = seed.map((r) => ({
  ...r,
  origin: r.origin ? { ...r.origin } : null,
  destination: r.destination ? { ...r.destination } : null,
}));

function marketNameOf(marketId: string, markets: AdminMarketOption[]): string {
  const m = markets.find((x) => x.id === marketId);
  return m?.label.split(' · ')[0] ?? m?.label ?? '—';
}

function rowToAdmin(row: RouteRow, markets: AdminMarketOption[]): AdminIntercityRoute {
  return {
    id: String(row.id),
    marketId: String(row.market_id),
    marketName: marketNameOf(String(row.market_id), markets),
    name: String(row.name),
    originLabel: String(row.origin_label),
    destinationLabel: String(row.destination_label),
    origin: parsePoint(row.origin),
    destination: parsePoint(row.destination),
    baseFareMinor: Number(row.base_fare_minor) || 0,
    isActive: Boolean(row.is_active),
    createdAt: String(row.created_at),
  };
}

function validateInput(input: IntercityRouteInput): void {
  if (!input.name.trim()) throw new Error('Vui lòng nhập tên tuyến.');
  if (!input.marketId) throw new Error('Vui lòng chọn thị trường.');
  if (!input.originLabel.trim()) throw new Error('Vui lòng nhập điểm đi.');
  if (!input.destinationLabel.trim()) throw new Error('Vui lòng nhập điểm đến.');
  if (!Number.isFinite(input.origin.lat) || !Number.isFinite(input.origin.lng)) {
    throw new Error('Tọa độ điểm đi không hợp lệ.');
  }
  if (!Number.isFinite(input.destination.lat) || !Number.isFinite(input.destination.lng)) {
    throw new Error('Tọa độ điểm đến không hợp lệ.');
  }
  if (!Number.isFinite(input.baseFareMinor) || input.baseFareMinor < 0) {
    throw new Error('Giá cơ sở phải là số không âm.');
  }
}

function toDbPayload(input: IntercityRouteInput) {
  return {
    market_id: input.marketId,
    name: input.name.trim(),
    origin_label: input.originLabel.trim(),
    destination_label: input.destinationLabel.trim(),
    origin: pointToEwkt(input.origin),
    destination: pointToEwkt(input.destination),
    base_fare_minor: Math.round(input.baseFareMinor),
    is_active: Boolean(input.isActive),
  };
}

export async function loadIntercityMarkets(): Promise<AdminMarketOption[]> {
  return loadMarkets();
}

export async function loadIntercityRoutes(): Promise<AdminIntercityRoute[]> {
  if (isSupabaseMockMode()) {
    return [...store].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }

  const markets = await loadMarkets();
  const { data, error } = await sb()
    .from('intercity_routes')
    .select(ROUTE_SELECT)
    .order('name', { ascending: true });
  if (error) throw new Error(`Không tải tuyến liên tỉnh: ${error.message}`);
  return ((data ?? []) as RouteRow[]).map((row) => rowToAdmin(row, markets));
}

export async function getIntercityRoute(id: string): Promise<AdminIntercityRoute | null> {
  if (isSupabaseMockMode()) {
    return store.find((r) => r.id === id) ?? null;
  }

  const markets = await loadMarkets();
  const { data, error } = await sb()
    .from('intercity_routes')
    .select(ROUTE_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải tuyến liên tỉnh: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as RouteRow, markets);
}

export async function saveIntercityRoute(
  input: IntercityRouteInput,
  editId?: string | null,
): Promise<AdminIntercityRoute> {
  validateInput(input);
  assertAdminWritable();

  const markets = await loadMarkets();
  const marketName = marketNameOf(input.marketId, markets);

  if (isSupabaseMockMode()) {
    const id = editId ?? `icr-${Date.now()}`;
    const next: AdminIntercityRoute = {
      id,
      marketId: input.marketId,
      marketName,
      name: input.name.trim(),
      originLabel: input.originLabel.trim(),
      destinationLabel: input.destinationLabel.trim(),
      origin: { ...input.origin },
      destination: { ...input.destination },
      baseFareMinor: Math.round(input.baseFareMinor),
      isActive: Boolean(input.isActive),
      createdAt: store.find((r) => r.id === id)?.createdAt ?? new Date().toISOString(),
    };
    const idx = store.findIndex((r) => r.id === id);
    if (idx >= 0) store[idx] = next;
    else store.push(next);
    return next;
  }

  const payload = toDbPayload(input);
  if (editId) {
    const { data, error } = await sb()
      .from('intercity_routes')
      .update(payload)
      .eq('id', editId)
      .select(ROUTE_SELECT)
      .maybeSingle();
    if (error) throw new Error(`Không cập nhật tuyến: ${error.message}`);
    if (!data) throw new Error('Không tìm thấy tuyến liên tỉnh.');
    return rowToAdmin(data as RouteRow, markets);
  }

  const { data, error } = await sb()
    .from('intercity_routes')
    .insert(payload)
    .select(ROUTE_SELECT)
    .maybeSingle();
  if (error) throw new Error(`Không tạo tuyến: ${error.message}`);
  if (!data) throw new Error('Không tạo được tuyến liên tỉnh.');
  return rowToAdmin(data as RouteRow, markets);
}

export async function setIntercityRouteActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable();

  if (isSupabaseMockMode()) {
    const row = store.find((r) => r.id === id);
    if (row) row.isActive = isActive;
    return;
  }

  const { error } = await sb()
    .from('intercity_routes')
    .update({ is_active: isActive })
    .eq('id', id);
  if (error) throw new Error(`Không cập nhật trạng thái: ${error.message}`);
}

export async function deleteIntercityRoute(id: string): Promise<void> {
  assertAdminWritable();

  if (isSupabaseMockMode()) {
    store = store.filter((r) => r.id !== id);
    return;
  }

  const { error } = await sb().from('intercity_routes').delete().eq('id', id);
  if (error) throw new Error(`Không xóa tuyến: ${error.message}`);
}
