import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import {
  foodStatusVi,
  loadDashboardBundle,
  type DashboardBundle,
} from '../data/dashboardApi';
import { formatLongDateVi } from '../lib/dateVi';
import { formatVnd, shortDate } from '../lib/format';
import { rideStatusLabel, statusTone } from '../lib/status';
import './DashboardPage.css';

function AreaTrend({ points }: { points: Array<{ label: string; value: number }> }) {
  const max = Math.max(...points.map((p) => p.value), 1);
  const w = 320;
  const h = 110;
  const step = w / Math.max(points.length - 1, 1);
  const coords = points
    .map((p, i) => {
      const x = i * step;
      const y = h - (p.value / max) * (h - 8) - 4;
      return `${x},${y}`;
    })
    .join(' ');
  const area = `0,${h} ${coords} ${w},${h}`;
  return (
    <svg className="area-chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <polyline fill="rgba(15,118,110,0.12)" stroke="none" points={area} />
      <polyline
        fill="none"
        stroke="#0f766e"
        strokeWidth="2.5"
        points={coords}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const todayLabel = useMemo(() => formatLongDateVi(), []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const bundle = await loadDashboardBundle();
        if (alive) setData(bundle);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được bảng điều khiển');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (loading) return <p className="muted">Đang tải bảng điều khiển…</p>;
  if (error) return <p className="error-text">{error}</p>;
  if (!data) return <p className="empty">Chưa có dữ liệu vận hành</p>;

  const maxWallet = Math.max(
    ...data.walletSeries.flatMap((p) => [p.depositMinor, p.payoutMinor]),
    1,
  );
  const p1 = `${data.outcomeCompletedPct}%`;
  const p2 = `${data.outcomeCompletedPct + data.outcomeCancelledPct}%`;

  return (
    <div>
      <div className="dash-head">
        <div>
          <h1>Bảng điều khiển</h1>
          <p className="muted">
            {todayLabel} · Hôm nay có {data.ridesToday} chuyến xe, {data.ordersToday} đơn đồ ăn
          </p>
        </div>
        <div className="dash-actions">
          <Link to="/dispatch" className="btn">
            + Điều phối chuyến
          </Link>
          <Link to="/finance/reports" className="btn btn-ghost">
            Xem báo cáo
          </Link>
        </div>
      </div>

      {data.alerts.length > 0 ? (
        <div className="alert-strip">
          <span className="alert-strip-label">Cần xử lý ngay</span>
          {data.alerts.map((a) => (
            <Link key={a.id} to={a.to} className={`alert-pill ${a.tone}`}>
              {a.label}
            </Link>
          ))}
        </div>
      ) : null}

      <div className="kpi-row">
        <div className="kpi-tile accent">
          <div className="k-label">Tổng chuyến xe</div>
          <div className="k-value">{data.totalRides}</div>
          <div className="k-sub">{data.completedRides} chuyến đã hoàn thành</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Chuyến hoàn thành</div>
          <div className="k-value">{data.completedRides}</div>
          <div className="k-sub">{data.completedRides30d} trong 30 ngày</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Đang di chuyển</div>
          <div className="k-value">{data.activeRides}</div>
          <div className="k-sub">Đang trong hành trình</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Chờ tài xế</div>
          <div className="k-value">{data.waitingRides}</div>
          <div className="k-sub">Cần điều phối</div>
        </div>
      </div>

      <div className="kpi-row">
        <div className="kpi-tile">
          <div className="k-label">Tài xế</div>
          <div className="k-value">{data.driversCount}</div>
          <div className="k-sub">Đã đăng ký trên hệ thống</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Khách hàng</div>
          <div className="k-value">{data.ridersCount}</div>
          <div className="k-sub">Người dùng đặt dịch vụ</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Hoa hồng chuyến xe</div>
          <div className="k-value" style={{ fontSize: '1.25rem' }}>
            {formatVnd(data.rideCommissionMinor)}
          </div>
          <div className="k-sub">Phần nền tảng giữ lại</div>
        </div>
        <div className="kpi-tile">
          <div className="k-label">Tổng doanh thu chuyến</div>
          <div className="k-value" style={{ fontSize: '1.25rem' }}>
            {formatVnd(data.rideRevenueMinor)}
          </div>
          <div className="k-sub">Gồm cước hoàn thành</div>
        </div>
      </div>

      <div className="grid-2">
        <section className="panel">
          <div className="panel-head">
            <h2>Biến động ví</h2>
            <span className="range-pill">30 ngày qua</span>
          </div>
          <div className="chart-legend">
            <span>
              <i className="dot deposit" /> Nạp tiền
            </span>
            <span>
              <i className="dot payout" /> Chi trả
            </span>
          </div>
          <div className="bar-chart">
            {data.walletSeries.map((p) => (
              <div key={p.label} className="bar-col" title={p.label}>
                <div
                  className="bar deposit"
                  style={{ height: `${(p.depositMinor / maxWallet) * 100}%` }}
                />
                <div
                  className="bar payout"
                  style={{ height: `${(p.payoutMinor / maxWallet) * 100}%` }}
                />
              </div>
            ))}
          </div>
          <div className="bar-labels">
            {data.walletSeries.map((p) => (
              <span key={p.label}>{p.label}</span>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Chuyến xe gần đây</h2>
            <Link to="/dispatch" className="panel-link">
              + Điều phối
            </Link>
          </div>
          <div className="feed-list">
            {data.recentRides.length === 0 ? (
              <p className="empty">Chưa có chuyến gần đây</p>
            ) : (
              data.recentRides.map((r) => (
                <div key={r.id} className="feed-item">
                  <div className="feed-avatar">{r.code.slice(-2)}</div>
                  <div>
                    <strong>{r.code}</strong>
                    <div className="feed-meta">
                      {r.riderName} ·{' '}
                      <span className={`badge badge-${statusTone(r.status)}`}>
                        {rideStatusLabel(r.status)}
                      </span>
                    </div>
                  </div>
                  <div className="feed-meta">{shortDate(r.createdAt)}</div>
                </div>
              ))
            )}
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <Link to="/rides" className="panel-link">
              Xem tất cả chuyến →
            </Link>
          </div>
        </section>
      </div>

      <div className="grid-3">
        <section className="panel">
          <div className="panel-head">
            <h2>Tài xế mới nhất</h2>
            <Link to="/drivers" className="panel-link">
              + Thêm mới
            </Link>
          </div>
          {data.newestDrivers.map((d) => (
            <div key={d.id} className="driver-row">
              <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center' }}>
                <div className="feed-avatar">
                  {(d.lastName || d.firstName || 'T').slice(0, 1)}
                </div>
                <div>
                  <strong>
                    {d.lastName} {d.firstName}
                  </strong>
                  <div className="feed-meta">
                    {d.phone.replace(/(\d{4})\d+(\d{3})/, '$1***$2')} · {shortDate(d.createdAt)}
                  </div>
                </div>
              </div>
              <span
                className={`badge badge-${
                  d.verificationStatus === 'approved' ? 'success' : 'warn'
                }`}
              >
                {d.verificationStatus === 'approved' ? 'Đang hoạt động' : 'Chờ duyệt hồ sơ'}
              </span>
            </div>
          ))}
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Tỷ lệ chuyến</h2>
            <span className="range-pill">Tổng quan</span>
          </div>
          <div className="donut-wrap">
            <div
              className="donut"
              style={
                {
                  ['--p1']: p1,
                  ['--p2']: p2,
                } as CSSProperties
              }
            >
              <div className="donut-inner">{data.outcomeCompletedPct}%</div>
            </div>
            <div className="outcome-legend">
              <div>
                <i className="dot deposit" /> Hoàn thành — {data.outcomeCompletedPct}%
              </div>
              <div>
                <i className="dot payout" /> Đã hủy — {data.outcomeCancelledPct}%
              </div>
              <div>
                <i className="dot" style={{ background: '#cbd5e1' }} /> Chờ xử lý —{' '}
                {data.outcomeWaitingPct}%
              </div>
            </div>
          </div>
        </section>

        <section className="panel dark">
          <div className="panel-head">
            <h2>Hôm nay</h2>
          </div>
          <div className="today-stats">
            <div>
              <div className="muted">Chuyến xe</div>
              <strong>{data.ridesToday}</strong>
            </div>
            <div>
              <div className="muted">Đơn đồ ăn</div>
              <strong>{data.ordersToday}</strong>
            </div>
            <div>
              <div className="muted">Doanh thu chuyến</div>
              <strong>{formatVnd(data.todayRideRevenueMinor)}</strong>
            </div>
            <div>
              <div className="muted">Doanh thu đồ ăn</div>
              <strong>{formatVnd(data.todayFoodRevenueMinor)}</strong>
            </div>
          </div>
          <div className="today-actions">
            <Link to="/dispatch" className="btn" style={{ background: '#fff', color: '#0f766e' }}>
              Tạo chuyến mới
            </Link>
            <Link to="/food-orders" className="btn btn-ghost" style={{ borderColor: 'rgba(255,255,255,0.35)', color: '#fff' }}>
              Xem đơn đồ ăn
            </Link>
          </div>
        </section>
      </div>

      <div className="grid-2-equal">
        <section className="panel">
          <div className="panel-head">
            <h2>Đơn mới 30 ngày qua</h2>
            <Link to="/food-orders" className="panel-link">
              Xem tất cả →
            </Link>
          </div>
          <AreaTrend points={data.orderTrend} />
        </section>
        <section className="panel">
          <div className="panel-head">
            <h2>Người dùng mới 30 ngày qua</h2>
            <Link to="/riders" className="panel-link">
              Xem tất cả →
            </Link>
          </div>
          <AreaTrend points={data.userTrend} />
        </section>
      </div>

      <div className="grid-food">
        <section className="panel">
          <div className="panel-head">
            <h2>Đơn đồ ăn gần đây</h2>
            <Link to="/food-orders" className="panel-link">
              Xem tất cả →
            </Link>
          </div>
          <div className="table-wrap" style={{ border: 'none' }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách hàng</th>
                  <th>Quán ăn</th>
                  <th>Thời gian</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.code}</strong>
                    </td>
                    <td>{o.riderName}</td>
                    <td>{o.restaurantName}</td>
                    <td>{shortDate(o.createdAt)}</td>
                    <td>{formatVnd(o.totalMinor)}</td>
                    <td>
                      <span className={`badge badge-${statusTone(o.status)}`}>
                        {foodStatusVi(o.status)}
                      </span>
                    </td>
                    <td>
                      <Link to="/food-orders" className="panel-link">
                        Xem
                      </Link>
                    </td>
                  </tr>
                ))}
                {data.recentOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty">
                      Chưa có đơn đồ ăn
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel">
          <div className="panel-head">
            <h2>Thống kê giao đồ ăn</h2>
          </div>
          <div className="stat-list">
            <div className="stat-row">
              <span>Quán ăn</span>
              <strong>{data.restaurantsCount}</strong>
            </div>
            <div className="stat-row">
              <span>Tài xế giao</span>
              <strong>{data.deliveryDrivers}</strong>
            </div>
            <div className="stat-row">
              <span>Chờ duyệt</span>
              <strong>{data.restaurantsPending}</strong>
            </div>
            <div className="stat-row">
              <span>Đơn đã giao</span>
              <strong>{data.foodOrdersAll}</strong>
            </div>
            <div className="stat-row">
              <span>Doanh thu đồ ăn</span>
              <strong>{formatVnd(data.foodRevenueMinor)}</strong>
            </div>
          </div>
          <div className="quick-links">
            <Link to="/restaurants" className="btn btn-ghost">
              Quán ăn
            </Link>
            <Link to="/food-orders" className="btn">
              Đơn hàng
            </Link>
          </div>
        </section>
      </div>

      <section className="panel">
        <div className="panel-head">
          <h2>Doanh thu theo loại tiền tệ</h2>
          <span className="range-pill">Thị trường hiện tại</span>
        </div>
        <div className="table-wrap" style={{ border: 'none' }}>
          <table className="data">
            <thead>
              <tr>
                <th>Loại tiền</th>
                <th>Doanh thu gộp</th>
                <th>Hoa hồng nền tảng</th>
                <th>Tổng giá trị</th>
              </tr>
            </thead>
            <tbody>
              {data.currencyRows.map((row) => (
                <tr key={row.currency}>
                  <td>
                    <strong>{row.currency === 'VND' ? 'Việt Nam Đồng (VND)' : row.currency}</strong>
                  </td>
                  <td>{formatVnd(row.grossMinor)}</td>
                  <td>{formatVnd(row.commissionMinor)}</td>
                  <td>{formatVnd(row.netMinor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
