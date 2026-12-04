import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import type { Json } from '@ridefood/supabase';

export type HealthStatus = 'ok' | 'degraded' | 'down';

export interface SystemHealthCheck {
  id: string;
  component: string;
  status: HealthStatus;
  latencyMs: number | null;
  details: Record<string, unknown>;
  checkedAt: string;
  notes: string | null;
}

export const HEALTH_STATUS_LABELS: Record<HealthStatus, string> = {
  ok: 'Ổn định',
  degraded: 'Suy giảm',
  down: 'Ngừng',
};

const HEALTH_SELECT =
  'id, component, status, latency_ms, details, checked_at, notes';

type HealthRow = {
  id: string;
  component: string;
  status: string;
  latency_ms: number | null;
  details: Json;
  checked_at: string;
  notes: string | null;
};

function minutesAgo(n: number): string {
  return new Date(Date.now() - n * 60_000).toISOString();
}

function asStatus(raw: string): HealthStatus {
  if (raw === 'ok' || raw === 'degraded' || raw === 'down') return raw;
  return 'degraded';
}

function detailsObj(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  return {};
}

function rowToAdmin(row: HealthRow): SystemHealthCheck {
  return {
    id: String(row.id),
    component: String(row.component ?? ''),
    status: asStatus(String(row.status)),
    latencyMs: row.latency_ms == null ? null : Number(row.latency_ms),
    details: detailsObj(row.details),
    checkedAt: String(row.checked_at),
    notes: row.notes == null ? null : String(row.notes),
  };
}

const seed: SystemHealthCheck[] = [
  {
    id: 'hc-api',
    component: 'API',
    status: 'ok',
    latencyMs: 42,
    details: { region: 'sin' },
    checkedAt: minutesAgo(1),
    notes: null,
  },
  {
    id: 'hc-db',
    component: 'Postgres',
    status: 'ok',
    latencyMs: 18,
    details: {},
    checkedAt: minutesAgo(1),
    notes: null,
  },
  {
    id: 'hc-realtime',
    component: 'Realtime',
    status: 'ok',
    latencyMs: 65,
    details: { channels: 12 },
    checkedAt: minutesAgo(2),
    notes: 'Kênh admin / rides đang hoạt động',
  },
  {
    id: 'hc-storage',
    component: 'Storage',
    status: 'degraded',
    latencyMs: 310,
    details: { bucket: 'documents' },
    checkedAt: minutesAgo(3),
    notes: 'Độ trễ upload cao hơn bình thường',
  },
  {
    id: 'hc-push',
    component: 'Push notifications',
    status: 'ok',
    latencyMs: 120,
    details: {},
    checkedAt: minutesAgo(5),
    notes: null,
  },
];

export async function loadSystemHealth(): Promise<SystemHealthCheck[]> {
  if (isSupabaseMockMode()) {
    return [...seed].sort(
      (a, b) => new Date(b.checkedAt).getTime() - new Date(a.checkedAt).getTime(),
    );
  }

  const { data, error } = await getSupabase()
    .from('system_health_checks')
    .select(HEALTH_SELECT)
    .order('checked_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(`Không tải trạng thái hệ thống: ${error.message}`);
  return ((data ?? []) as HealthRow[]).map(rowToAdmin);
}

export function overallHealthStatus(rows: SystemHealthCheck[]): HealthStatus {
  if (rows.some((r) => r.status === 'down')) return 'down';
  if (rows.some((r) => r.status === 'degraded')) return 'degraded';
  return 'ok';
}
