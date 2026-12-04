import { useEffect, useMemo, useState } from 'react';
import {
  HEALTH_STATUS_LABELS,
  loadSystemHealth,
  overallHealthStatus,
  type HealthStatus,
  type SystemHealthCheck,
} from '../data/systemHealthApi';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

function statusBadgeClass(status: HealthStatus): string {
  if (status === 'ok') return 'badge-success';
  if (status === 'degraded') return 'badge-warn';
  return 'badge-danger';
}

export function SystemHealthPage() {
  const [rows, setRows] = useState<SystemHealthCheck[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadSystemHealth());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được trạng thái hệ thống');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const overall = useMemo(() => overallHealthStatus(rows), [rows]);
  const byStatus = useMemo(() => {
    const counts: Record<HealthStatus, number> = { ok: 0, degraded: 0, down: 0 };
    for (const r of rows) counts[r.status] += 1;
    return counts;
  }, [rows]);

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Trạng thái hệ thống <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
            Làm mới
          </button>
        </div>
      </div>

      <div className="status-pills">
        <span className={`status-pill active`}>
          Tổng quan{' '}
          <span className={`badge ${statusBadgeClass(overall)}`}>
            {HEALTH_STATUS_LABELS[overall]}
          </span>
        </span>
        <span className="status-pill">
          Ổn định <span className="n">{byStatus.ok}</span>
        </span>
        <span className="status-pill">
          Suy giảm <span className="n">{byStatus.degraded}</span>
        </span>
        <span className="status-pill">
          Ngừng <span className="n">{byStatus.down}</span>
        </span>
      </div>

      {loading ? <p className="muted">Đang tải kiểm tra sức khỏe…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Thành phần</th>
              <th>Trạng thái</th>
              <th>Độ trễ</th>
              <th>Ghi chú</th>
              <th>Kiểm tra lúc</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.component}</strong>
                </td>
                <td>
                  <span className={`badge ${statusBadgeClass(r.status)}`}>
                    {HEALTH_STATUS_LABELS[r.status]}
                  </span>
                </td>
                <td>{r.latencyMs == null ? '—' : `${r.latencyMs} ms`}</td>
                <td>{r.notes?.trim() || '—'}</td>
                <td title={r.checkedAt}>{formatRelativeVi(r.checkedAt)}</td>
              </tr>
            ))}
            {!loading && rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty">
                  Chưa có kết quả kiểm tra sức khỏe
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
