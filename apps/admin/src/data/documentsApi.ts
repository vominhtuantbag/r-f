import { assertAdminWritable } from '../lib/adminWriteGate';
import { cloneJson, createAdminModuleStore } from '../lib/adminModuleStore';
import { canUseAppSettings, fetchAppSetting, upsertAppSetting } from './appSettingsRepo';
import { loadRegions } from './regionsApi';

export type DocumentAudience = 'driver' | 'restaurant';

export interface AdminDocumentType {
  id: string;
  /** Stable slug used by Driver app / driver_documents.doc_type */
  key: string;
  audience: DocumentAudience;
  name: string;
  description: string;
  isActive: boolean;
  requiresExpiry: boolean;
  requiredInAllRegions: boolean;
  regionIds: string[];
  regionLabels: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentTypeInput {
  audience: DocumentAudience;
  name: string;
  description: string;
  isActive: boolean;
  requiresExpiry: boolean;
  requiredInAllRegions: boolean;
  regionIds: string[];
}

export const AUDIENCE_LABELS: Record<DocumentAudience, string> = {
  driver: 'Tài xế',
  restaurant: 'Quán ăn / Đối tác',
};

const SETTINGS_KEY = 'driver_document_types';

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

function withKey(row: AdminDocumentType): AdminDocumentType {
  if (row.key) return row;
  const known: Record<string, string> = {
    'doc-cccd': 'id_card',
    'doc-gplx': 'license',
    'doc-cavet': 'vehicle_registration',
    'doc-portrait': 'profile_photo',
  };
  return {
    ...row,
    key: known[row.id] ?? slugifyKey(row.name, row.id),
  };
}

const seed: AdminDocumentType[] = [
  {
    id: 'doc-gplx',
    key: 'license',
    audience: 'driver',
    name: 'Giấy phép lái xe',
    description: 'Mặt trước, chụp rõ nét',
    isActive: true,
    requiresExpiry: true,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 1,
    createdAt: '2025-01-08T08:00:00.000Z',
    updatedAt: '2025-01-08T08:00:00.000Z',
  },
  {
    id: 'doc-cccd',
    key: 'id_card',
    audience: 'driver',
    name: 'CCCD / CMND',
    description: 'Chụp rõ nét hai mặt trên một ảnh hoặc tải lên từng mặt',
    isActive: true,
    requiresExpiry: false,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 2,
    createdAt: '2025-01-08T08:05:00.000Z',
    updatedAt: '2025-01-08T08:05:00.000Z',
  },
  {
    id: 'doc-cavet',
    key: 'vehicle_registration',
    audience: 'driver',
    name: 'Giấy đăng ký xe (Cà vẹt)',
    description: 'Giấy chứng nhận đăng ký phương tiện',
    isActive: true,
    requiresExpiry: false,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 3,
    createdAt: '2025-01-08T08:10:00.000Z',
    updatedAt: '2025-01-08T08:10:00.000Z',
  },
  {
    id: 'doc-portrait',
    key: 'profile_photo',
    audience: 'driver',
    name: 'Ảnh chân dung',
    description: 'Ảnh chụp rõ khuôn mặt của bạn',
    isActive: true,
    requiresExpiry: false,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 4,
    createdAt: '2025-01-08T08:15:00.000Z',
    updatedAt: '2025-01-08T08:15:00.000Z',
  },
  {
    id: 'doc-food-hygiene',
    key: 'food_hygiene',
    audience: 'restaurant',
    name: 'Giấy chứng nhận vệ sinh an toàn thực phẩm',
    description: 'Giấy chứng nhận ATTP còn hiệu lực do cơ quan có thẩm quyền cấp',
    isActive: true,
    requiresExpiry: true,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 1,
    createdAt: '2025-01-09T08:00:00.000Z',
    updatedAt: '2025-01-09T08:00:00.000Z',
  },
  {
    id: 'doc-business-license',
    key: 'business_license',
    audience: 'restaurant',
    name: 'Giấy phép kinh doanh',
    description: 'Giấy đăng ký hộ kinh doanh hoặc giấy phép doanh nghiệp',
    isActive: true,
    requiresExpiry: false,
    requiredInAllRegions: true,
    regionIds: [],
    regionLabels: [],
    sortOrder: 2,
    createdAt: '2025-01-09T08:05:00.000Z',
    updatedAt: '2025-01-09T08:05:00.000Z',
  },
];

const store = createAdminModuleStore<AdminDocumentType[]>({
  key: 'document-types',
  seed: seed.map((d) => ({ ...d })),
  clone: cloneJson,
});

async function syncDriverDocs(rows: AdminDocumentType[]): Promise<void> {
  if (!canUseAppSettings()) return;
  const payload = rows
    .filter((d) => d.audience === 'driver')
    .map((d) => {
      const row = withKey(d);
      return {
        id: row.id,
        key: row.key,
        audience: row.audience,
        name: row.name,
        description: row.description,
        isActive: row.isActive,
        requiresExpiry: row.requiresExpiry,
        requiredInAllRegions: row.requiredInAllRegions,
        regionIds: row.regionIds,
        sortOrder: row.sortOrder,
      };
    });
  try {
    await upsertAppSetting(SETTINGS_KEY, payload);
  } catch (e) {
    console.warn('[documentsApi] sync app_settings', e);
  }
}

async function hydrateFromAppSettings(): Promise<void> {
  if (!canUseAppSettings()) return;
  try {
    const remote = await fetchAppSetting<
      Array<Partial<AdminDocumentType> & { id: string; name: string }>
    >(SETTINGS_KEY);
    if (!remote?.length) {
      await syncDriverDocs(store.load());
      return;
    }
    const local = store.load();
    const restaurant = local.filter((d) => d.audience === 'restaurant');
    const drivers = remote.map((r) =>
      withKey({
        id: r.id,
        key: r.key ?? '',
        audience: 'driver',
        name: r.name,
        description: r.description ?? '',
        isActive: r.isActive !== false,
        requiresExpiry: Boolean(r.requiresExpiry),
        requiredInAllRegions: r.requiredInAllRegions !== false,
        regionIds: r.regionIds ?? [],
        regionLabels: [],
        sortOrder: r.sortOrder ?? 0,
        createdAt: r.createdAt ?? new Date().toISOString(),
        updatedAt: r.updatedAt ?? new Date().toISOString(),
      }),
    );
    store.save([...drivers, ...restaurant]);
  } catch (e) {
    console.warn('[documentsApi] hydrate', e);
  }
}

async function withRegionLabels(row: AdminDocumentType): Promise<AdminDocumentType> {
  if (row.requiredInAllRegions) {
    return { ...withKey(row), regionLabels: [], regionIds: [] };
  }
  const regions = await loadRegions();
  const labels = row.regionIds
    .map((id) => regions.find((r) => r.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  return { ...withKey(row), regionLabels: labels };
}

export function requiredInLabel(doc: AdminDocumentType): string {
  if (doc.requiredInAllRegions) return 'Tất cả vùng hoạt động';
  if (!doc.regionLabels.length) return '—';
  return doc.regionLabels.join(', ');
}

export function expiryLabel(doc: AdminDocumentType): string {
  return doc.requiresExpiry ? 'Bắt buộc nhập' : '—';
}

export async function loadDocumentTypes(
  audience?: DocumentAudience,
): Promise<AdminDocumentType[]> {
  await hydrateFromAppSettings();
  const all = store.load().map(withKey);
  const list = audience ? all.filter((d) => d.audience === audience) : all;
  const enriched = await Promise.all(list.map((d) => withRegionLabels(d)));
  return enriched.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'vi'));
}

export async function getDocumentType(id: string): Promise<AdminDocumentType | null> {
  await hydrateFromAppSettings();
  const row = store.load().find((d) => d.id === id);
  if (!row) return null;
  return withRegionLabels(withKey(row));
}

export async function saveDocumentType(
  input: DocumentTypeInput,
  editId?: string | null,
): Promise<AdminDocumentType> {
  const name = input.name.trim();
  if (!name) throw new Error('Vui lòng nhập tên giấy tờ.');
  if (!input.requiredInAllRegions && input.regionIds.length === 0) {
    throw new Error(
      'Vui lòng chọn ít nhất một vùng hoạt động, hoặc bật «Bắt buộc ở tất cả các vùng».',
    );
  }

  assertAdminWritable('lưu loại giấy tờ');

  const now = new Date().toISOString();
  const regions = await loadRegions();
  const regionIds = input.requiredInAllRegions ? [] : [...input.regionIds];
  const regionLabels = regionIds
    .map((id) => regions.find((r) => r.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  const rows = store.load().map(withKey);

  if (editId) {
    const idx = rows.findIndex((d) => d.id === editId);
    if (idx < 0) throw new Error('Không tìm thấy loại giấy tờ.');
    const prev = rows[idx]!;
    const next: AdminDocumentType = {
      ...prev,
      audience: input.audience,
      name,
      description: input.description.trim(),
      isActive: input.isActive,
      requiresExpiry: input.requiresExpiry,
      requiredInAllRegions: input.requiredInAllRegions,
      regionIds,
      regionLabels,
      updatedAt: now,
    };
    rows[idx] = next;
    store.save(rows);
    await syncDriverDocs(rows);
    return next;
  }

  const id = `doc-${Date.now()}`;
  const row: AdminDocumentType = {
    id,
    key: slugifyKey(name, id),
    audience: input.audience,
    name,
    description: input.description.trim(),
    isActive: input.isActive,
    requiresExpiry: input.requiresExpiry,
    requiredInAllRegions: input.requiredInAllRegions,
    regionIds,
    regionLabels,
    sortOrder: rows.filter((d) => d.audience === input.audience).length + 1,
    createdAt: now,
    updatedAt: now,
  };
  const nextRows = [...rows, row];
  store.save(nextRows);
  await syncDriverDocs(nextRows);
  return row;
}

export async function setDocumentTypeActive(id: string, isActive: boolean): Promise<void> {
  assertAdminWritable('cập nhật trạng thái giấy tờ');
  const rows = store.load().map(withKey);
  const idx = rows.findIndex((d) => d.id === id);
  if (idx < 0) throw new Error('Không tìm thấy loại giấy tờ.');
  rows[idx] = { ...rows[idx]!, isActive, updatedAt: new Date().toISOString() };
  store.save(rows);
  await syncDriverDocs(rows);
}

export async function deleteDocumentType(id: string): Promise<void> {
  assertAdminWritable('xóa loại giấy tờ');
  const rows = store.load().map(withKey);
  if (!rows.some((d) => d.id === id)) throw new Error('Không tìm thấy loại giấy tờ.');
  const next = rows.filter((d) => d.id !== id);
  store.save(next);
  await syncDriverDocs(next);
}

/** Names of active driver docs that apply to a region (or all regions). */
export async function requiredDriverDocNamesForRegion(regionId: string | null): Promise<string[]> {
  if (!regionId) return [];
  const docs = await loadDocumentTypes('driver');
  return docs
    .filter(
      (d) => d.isActive && (d.requiredInAllRegions || d.regionIds.includes(regionId)),
    )
    .map((d) => d.name);
}
