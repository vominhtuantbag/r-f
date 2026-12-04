import { assertAdminWritable } from '../lib/adminWriteGate';
import { cloneJson, createAdminModuleStore } from '../lib/adminModuleStore';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';

export type RequirementDataType = 'text' | 'file' | 'number' | 'date';

export interface AdminVehicleRequirement {
  id: string;
  key: string;
  name: string;
  dataType: RequirementDataType;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface VehicleRequirementInput {
  name: string;
  dataType: RequirementDataType;
  isActive: boolean;
}

export const REQUIREMENT_TYPE_LABELS: Record<RequirementDataType, string> = {
  text: 'Văn bản',
  file: 'Tệp đính kèm',
  number: 'Số',
  date: 'Ngày tháng',
};

const SETTINGS_KEY = 'driver_vehicle_requirements';

function slugifyKey(name: string, fallback: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
  return base || fallback;
}

function withKey(row: AdminVehicleRequirement): AdminVehicleRequirement {
  if (row.key) return row;
  const known: Record<string, string> = {
    'vreq-service': 'service_kind',
    'vreq-make': 'make',
    'vreq-model': 'model',
    'vreq-make-model': 'make_model',
    'vreq-photo': 'photo',
    'vreq-plate': 'plate',
    'vreq-year': 'year',
    'vreq-color': 'color',
  };
  return { ...row, key: known[row.id] ?? slugifyKey(row.name, row.id) };
}

const seed: AdminVehicleRequirement[] = [
  {
    id: 'vreq-service',
    key: 'service_kind',
    name: 'Loại dịch vụ',
    dataType: 'text',
    isActive: true,
    sortOrder: 1,
    createdAt: '2025-01-10T08:00:00.000Z',
    updatedAt: '2025-01-10T08:00:00.000Z',
  },
  {
    id: 'vreq-make-model',
    key: 'make_model',
    name: 'Hãng & dòng xe',
    dataType: 'text',
    isActive: true,
    sortOrder: 2,
    createdAt: '2025-01-10T08:00:00.000Z',
    updatedAt: '2025-01-10T08:00:00.000Z',
  },
  {
    id: 'vreq-plate',
    key: 'plate',
    dataType: 'text',
    name: 'Biển số xe',
    isActive: true,
    sortOrder: 3,
    createdAt: '2025-01-10T08:10:00.000Z',
    updatedAt: '2025-01-10T08:10:00.000Z',
  },
  {
    id: 'vreq-color',
    key: 'color',
    name: 'Màu sắc xe',
    dataType: 'text',
    isActive: true,
    sortOrder: 4,
    createdAt: '2025-01-10T08:12:00.000Z',
    updatedAt: '2025-01-10T08:12:00.000Z',
  },
  {
    id: 'vreq-photo',
    key: 'photo',
    name: 'Hình ảnh phương tiện',
    dataType: 'file',
    isActive: true,
    sortOrder: 5,
    createdAt: '2025-01-10T08:05:00.000Z',
    updatedAt: '2025-01-10T08:05:00.000Z',
  },
];

const store = createAdminModuleStore<AdminVehicleRequirement[]>({
  key: 'vehicle-requirements',
  seed: seed.map((r) => ({ ...r })),
  clone: cloneJson,
});

async function syncSettings(rows: AdminVehicleRequirement[]): Promise<void> {
  if (!canUseAppSettings()) return;
  const payload = rows.map((r) => {
    const row = withKey(r);
    return {
      id: row.id,
      key: row.key,
      name: row.name,
      dataType: row.dataType,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    };
  });
  try {
    await upsertAppSetting(SETTINGS_KEY, payload);
  } catch (e) {
    console.warn('[vehicleRequirementsApi] sync', e);
  }
}

async function hydrateFromAppSettings(): Promise<void> {
  if (!canUseAppSettings()) return;
  try {
    const remote = await fetchAppSetting<
      Array<Partial<AdminVehicleRequirement> & { id: string; name: string }>
    >(SETTINGS_KEY);
    if (!remote?.length) {
      await syncSettings(store.load());
      return;
    }
    store.save(
      remote.map((r) =>
        withKey({
          id: r.id,
          key: r.key ?? '',
          name: r.name,
          dataType: (r.dataType as RequirementDataType) ?? 'text',
          isActive: r.isActive !== false,
          sortOrder: r.sortOrder ?? 0,
          createdAt: r.createdAt ?? new Date().toISOString(),
          updatedAt: r.updatedAt ?? new Date().toISOString(),
        }),
      ),
    );
  } catch (e) {
    console.warn('[vehicleRequirementsApi] hydrate', e);
  }
}

export async function loadVehicleRequirements(): Promise<AdminVehicleRequirement[]> {
  await hydrateFromAppSettings();
  return store
    .load()
    .map(withKey)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'));
}

export async function getVehicleRequirement(
  id: string,
): Promise<AdminVehicleRequirement | null> {
  await hydrateFromAppSettings();
  const row = store.load().find((r) => r.id === id);
  return row ? withKey(row) : null;
}

export async function saveVehicleRequirement(
  input: VehicleRequirementInput,
  editId?: string | null,
): Promise<AdminVehicleRequirement> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên yêu cầu.');

  assertAdminWritable('lưu yêu cầu phương tiện');

  const now = new Date().toISOString();
  const rows = store.load().map(withKey);

  if (editId) {
    const idx = rows.findIndex((r) => r.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy yêu cầu cần cập nhật.');
    const prev = rows[idx]!;
    const next: AdminVehicleRequirement = {
      ...prev,
      name,
      dataType: input.dataType,
      isActive: input.isActive,
      updatedAt: now,
    };
    rows[idx] = next;
    store.save(rows);
    await syncSettings(rows);
    return next;
  }

  const id = `vreq-${Date.now()}`;
  const row: AdminVehicleRequirement = {
    id,
    key: slugifyKey(name, id),
    name,
    dataType: input.dataType,
    isActive: input.isActive,
    sortOrder: rows.length + 1,
    createdAt: now,
    updatedAt: now,
  };
  const nextRows = [...rows, row];
  store.save(nextRows);
  await syncSettings(nextRows);
  return row;
}

export async function setVehicleRequirementActive(
  id: string,
  isActive: boolean,
): Promise<void> {
  assertAdminWritable('cập nhật trạng thái yêu cầu');
  const rows = store.load().map(withKey);
  const idx = rows.findIndex((r) => r.id === id);
  if (idx < 0) throw new Error('Không tìm thấy yêu cầu.');
  rows[idx] = { ...rows[idx]!, isActive, updatedAt: new Date().toISOString() };
  store.save(rows);
  await syncSettings(rows);
}

export async function deleteVehicleRequirement(id: string): Promise<void> {
  assertAdminWritable('xóa yêu cầu phương tiện');
  const rows = store.load().map(withKey);
  if (!rows.some((r) => r.id === id)) throw new Error('Không tìm thấy yêu cầu.');
  const next = rows.filter((r) => r.id !== id);
  store.save(next);
  await syncSettings(next);
}
