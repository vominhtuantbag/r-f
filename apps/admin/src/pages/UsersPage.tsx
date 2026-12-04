import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  loadDrivers,
  loadRiders,
  setDriverVerification,
  setUserActive,
  type AdminDriverRow,
  type AdminUserRow,
} from '../data/adminApi';
import { shortDate } from '../lib/format';

type Tab = 'drivers' | 'riders';

export function UsersPage() {
  const { pathname } = useLocation();
  const [tab, setTab] = useState<Tab>(pathname.includes('riders') ? 'riders' : 'drivers');
  const [drivers, setDrivers] = useState<AdminDriverRow[]>([]);
  const [riders, setRiders] = useState<AdminUserRow[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [d, r] = await Promise.all([loadDrivers(), loadRiders()]);
      setDrivers(d);
      setRiders(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được người dùng');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setTab(pathname.includes('riders') ? 'riders' : 'drivers');
  }, [pathname]);

  useEffect(() => {
    void refresh();
  }, []);

  const filteredDrivers = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return drivers;
    return drivers.filter((d) =>
      `${d.firstName} ${d.lastName} ${d.phone} ${d.email ?? ''}`.toLowerCase().includes(needle),
    );
  }, [drivers, q]);

  const filteredRiders = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return riders;
    return riders.filter((u) =>
      `${u.firstName} ${u.lastName} ${u.phone} ${u.email ?? ''}`.toLowerCase().includes(needle),
    );
  }, [riders, q]);

  async function toggleActive(userId: string, next: boolean) {
    try {
      await setUserActive(userId, next);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Cập nhật thất bại');
    }
  }

  async function verifyDriver(
    driverId: string,
    status: AdminDriverRow['verificationStatus'],
  ) {
    try {
      await setDriverVerification(driverId, status);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Duyệt tài xế thất bại');
    }
  }

  return (
    <div>
      <div className="tabs">
        <button
          type="button"
          className={tab === 'drivers' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('drivers')}
        >
          Tài xế
        </button>
        <button
          type="button"
          className={tab === 'riders' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('riders')}
        >
          Khách hàng
        </button>
      </div>

      <div className="toolbar">
        <input
          placeholder="Tìm theo tên / SĐT"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          style={{
            minWidth: 220,
            padding: '0.65rem 0.8rem',
            borderRadius: 10,
            border: '1px solid var(--admin-line)',
          }}
        />
        <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
          Làm mới
        </button>
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {tab === 'drivers' ? (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Tài xế</th>
                <th>SĐT</th>
                <th>Xe</th>
                <th>Online</th>
                <th>Chuyến HT</th>
                <th>Xác minh</th>
                <th>Tài khoản</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredDrivers.map((d) => (
                <tr key={d.id}>
                  <td>
                    <strong>
                      {d.lastName} {d.firstName}
                    </strong>
                    <div className="muted" style={{ fontSize: '0.75rem' }}>
                      ★ {d.ratingAvg.toFixed(1)}
                    </div>
                  </td>
                  <td>{d.phone}</td>
                  <td>{d.vehicleLabel}</td>
                  <td>
                    <span className={`badge badge-${d.isOnline ? 'success' : 'muted'}`}>
                      {d.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </td>
                  <td>{d.completedTrips}</td>
                  <td>
                    <span
                      className={`badge badge-${
                        d.verificationStatus === 'approved'
                          ? 'success'
                          : d.verificationStatus === 'rejected'
                            ? 'danger'
                            : 'warn'
                      }`}
                    >
                      {d.verificationStatus === 'approved'
                        ? 'Đã duyệt'
                        : d.verificationStatus === 'rejected'
                          ? 'Từ chối'
                          : 'Chờ duyệt'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-${d.isActive ? 'success' : 'danger'}`}>
                      {d.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => void verifyDriver(d.id, 'approved')}
                    >
                      Duyệt
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger"
                      onClick={() => void verifyDriver(d.id, 'rejected')}
                    >
                      Khóa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Khách hàng</th>
                <th>SĐT</th>
                <th>Email</th>
                <th>Chuyến</th>
                <th>Đơn ăn</th>
                <th>Tạo lúc</th>
                <th>Tài khoản</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filteredRiders.map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>
                      {u.lastName} {u.firstName}
                    </strong>
                  </td>
                  <td>{u.phone}</td>
                  <td>{u.email ?? '—'}</td>
                  <td>{u.completedTrips}</td>
                  <td>{u.orderCount}</td>
                  <td>{shortDate(u.createdAt)}</td>
                  <td>
                    <span className={`badge badge-${u.isActive ? 'success' : 'danger'}`}>
                      {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className={u.isActive ? 'btn btn-danger' : 'btn'}
                      onClick={() => void toggleActive(u.id, !u.isActive)}
                    >
                      {u.isActive ? 'Khóa' : 'Mở khóa'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
