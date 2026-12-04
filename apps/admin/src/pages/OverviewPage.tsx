import { useEffect, useState } from 'react';
import {
  loadKpis,
  loadRecentActivity,
  type AdminActivityRow,
  type AdminKpis,
} from '../data/adminApi';
import { formatVnd, shortDate } from '../lib/format';
import { orderStatusLabel, rideStatusLabel, statusTone } from '../lib/status';

export function OverviewPage() {
  const [kpis, setKpis] = useState<AdminKpis | null>(null);
  const [rows, setRows] = useState<AdminActivityRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [k, a] = await Promise.all([loadKpis(), loadRecentActivity()]);
        if (!alive) return;
        setKpis(k);
        setRows(a);
      } catch (e) {
        if (!alive) return;
        setError(e instanceof Error ? e.message : 'Không tải được tổng quan');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <p className="muted">Đang tải tổng quan…</p>;
  if (error) return <p className="error-text">{error}</p>;
  if (!kpis) return <p className="empty">Chưa có dữ liệu KPI</p>;

  const cards = [
    { label: 'Tổng chuyến xe hôm nay', value: String(kpis.ridesToday) },
    { label: 'Tổng đơn đồ ăn hôm nay', value: String(kpis.ordersToday) },
    { label: 'Doanh thu gộp', value: formatVnd(kpis.revenueMinor) },
    { label: 'Tài xế đang hoạt động', value: String(kpis.driversOnline) },
    { label: 'Quán đang mở cửa', value: String(kpis.restaurantsOpen) },
  ];

  return (
    <div>
      <div className="kpi-grid">
        {cards.map((c) => (
          <div key={c.label} className="kpi-card">
            <div className="label">{c.label}</div>
            <div className="value">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 0.75rem', fontSize: '1.05rem' }}>Hoạt động gần đây</h2>
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Loại</th>
                <th>Trạng thái</th>
                <th>Số tiền</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="empty">
                    Chưa có hoạt động
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={`${r.kind}-${r.id}`}>
                    <td>
                      <strong>{r.code}</strong>
                    </td>
                    <td>{r.kind === 'ride' ? 'Chuyến xe' : 'Đơn đồ ăn'}</td>
                    <td>
                      <span className={`badge badge-${statusTone(r.status)}`}>
                        {r.kind === 'ride'
                          ? rideStatusLabel(r.status)
                          : orderStatusLabel(r.status)}
                      </span>
                    </td>
                    <td>{formatVnd(r.amountMinor)}</td>
                    <td>{shortDate(r.createdAt)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
