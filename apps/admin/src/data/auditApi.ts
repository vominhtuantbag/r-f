import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { Json } from '@ridefood/supabase';
import { createAdminModuleStore, cloneJson } from '../lib/adminModuleStore';

export type AuditRecordType = 'driver' | 'restaurant' | 'settings' | 'levels' | 'rider' | 'team';

export interface AuditChange {
  field: string;
  from: string;
  to: string;
}

export interface AuditEntry {
  id: string;
  at: string;
  adminName: string;
  summary: string;
  eventKey: string;
  recordType: AuditRecordType;
  recordId: string;
  recordLabel: string;
  recordPath: string | null;
  changes: AuditChange[];
  requestMeta: string;
}

export const AUDIT_RECORD_TYPE_LABELS: Record<AuditRecordType, string> = {
  driver: 'Tài xế',
  restaurant: 'Quán ăn',
  settings: 'Cài đặt',
  levels: 'Cấp bậc',
  rider: 'Khách hàng',
  team: 'Nhân sự',
};

const AUDIT_SELECT =
  'id, at, admin_name, summary, event_key, record_type, record_id, record_label, record_path, changes, request_meta';

type AuditRow = {
  id: string;
  at: string;
  admin_name: string | null;
  summary: string;
  event_key: string;
  record_type: string;
  record_id: string;
  record_label: string;
  record_path: string | null;
  changes: Json;
  request_meta: string | null;
};

const KNOWN_TYPES = new Set<AuditRecordType>([
  'driver',
  'restaurant',
  'settings',
  'levels',
  'rider',
  'team',
]);

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86400000).toISOString();
}

function weeksAgo(n: number): string {
  return new Date(Date.now() - n * 7 * 86400000).toISOString();
}

function asRecordType(raw: string): AuditRecordType {
  return KNOWN_TYPES.has(raw as AuditRecordType) ? (raw as AuditRecordType) : 'settings';
}

function parseChanges(raw: unknown): AuditChange[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const o = item as Record<string, unknown>;
      return {
        field: String(o.field ?? ''),
        from: String(o.from ?? ''),
        to: String(o.to ?? ''),
      } satisfies AuditChange;
    })
    .filter((c): c is AuditChange => c != null && Boolean(c.field));
}

function rowToAdmin(row: AuditRow): AuditEntry {
  return {
    id: String(row.id),
    at: String(row.at),
    adminName: String(row.admin_name ?? 'Admin'),
    summary: String(row.summary ?? ''),
    eventKey: String(row.event_key ?? ''),
    recordType: asRecordType(String(row.record_type ?? 'settings')),
    recordId: String(row.record_id ?? ''),
    recordLabel: String(row.record_label ?? ''),
    recordPath: row.record_path ? String(row.record_path) : null,
    changes: parseChanges(row.changes),
    requestMeta: String(row.request_meta ?? ''),
  };
}

const seed: AuditEntry[] = [
  {
    id: 'a1',
    at: daysAgo(1),
    adminName: 'Admin',
    summary: 'Đã duyệt phương tiện và toàn bộ giấy tờ',
    eventKey: 'driver.vehicle_approved',
    recordType: 'driver',
    recordId: '38',
    recordLabel: 'Tài xế #38',
    recordPath: '/drivers/edit/38',
    changes: [
      { field: 'Trạng thái phương tiện', from: 'Chờ duyệt', to: 'Đã duyệt' },
      { field: 'Giấy tờ', from: 'Chờ xác minh', to: 'Đã xác minh' },
    ],
    requestMeta: 'POST /admin/drivers/38/approve · 200 · 42ms',
  },
  {
    id: 'a2',
    at: weeksAgo(1),
    adminName: 'Admin',
    summary: 'Đã cập nhật cấu hình cấp bậc',
    eventKey: 'levels.config_updated',
    recordType: 'levels',
    recordId: '1',
    recordLabel: 'Cấp bậc #1',
    recordPath: '/levels',
    changes: [
      { field: 'Ngưỡng chuyến', from: '50', to: '60' },
      { field: 'Thưởng', from: '100.000 đ', to: '120.000 đ' },
    ],
    requestMeta: 'PUT /admin/levels/config · 200 · 61ms',
  },
  {
    id: 'a3',
    at: weeksAgo(2),
    adminName: 'Admin',
    summary: 'Đã duyệt quán ăn',
    eventKey: 'restaurant.approved',
    recordType: 'restaurant',
    recordId: '28',
    recordLabel: 'Quán ăn #28',
    recordPath: '/restaurants/edit/28',
    changes: [{ field: 'Trạng thái', from: 'Chờ duyệt', to: 'Đang hoạt động' }],
    requestMeta: 'POST /admin/restaurants/28/approve · 200 · 38ms',
  },
  {
    id: 'a4',
    at: weeksAgo(2),
    adminName: 'Admin',
    summary: 'Đã cập nhật thông tin hồ sơ quản trị',
    eventKey: 'team.profile_updated',
    recordType: 'team',
    recordId: '1',
    recordLabel: 'Nhân sự #1',
    recordPath: '/profile',
    changes: [{ field: 'Email', from: 'admin@old.local', to: 'admin@demo.com' }],
    requestMeta: 'PATCH /admin/profile · 200 · 27ms',
  },
];

const auditModule = createAdminModuleStore({
  key: 'audit-log',
  seed,
  clone: cloneJson,
});

function delay(ms = 150): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function loadAuditLog(): Promise<AuditEntry[]> {
  if (isSupabaseMockMode()) {
    await delay();
    return auditModule
      .load()
      .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  }

  const { data, error } = await getSupabase()
    .from('audit_logs')
    .select(AUDIT_SELECT)
    .order('at', { ascending: false })
    .limit(500);
  if (error) throw new Error(`Không tải nhật ký kiểm toán: ${error.message}`);
  return ((data ?? []) as AuditRow[]).map(rowToAdmin);
}

export async function getAuditEntry(id: string): Promise<AuditEntry | null> {
  if (isSupabaseMockMode()) {
    await delay(60);
    const row = auditModule.load().find((e) => e.id === id);
    return row ? cloneJson(row) : null;
  }

  const { data, error } = await getSupabase()
    .from('audit_logs')
    .select(AUDIT_SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`Không tải nhật ký kiểm toán: ${error.message}`);
  if (!data) return null;
  return rowToAdmin(data as AuditRow);
}
