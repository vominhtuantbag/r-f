import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { FoodOrderStatus } from '@ridefood/types';
import {
  loadMerchants,
  loadOrders,
  setMerchantFlags,
  type AdminMerchantRow,
  type AdminOrderRow,
} from '../data/adminApi';
import { formatVnd, paymentLabel, shortDate } from '../lib/format';
import { orderStatusLabel, statusTone } from '../lib/status';

type Tab = 'orders' | 'merchants';

export function FoodPage() {
  const { pathname } = useLocation();
  const [tab, setTab] = useState<Tab>(
    pathname.includes('restaurants') ? 'merchants' : 'orders',
  );
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [merchants, setMerchants] = useState<AdminMerchantRow[]>([]);
  const [status, setStatus] = useState<'' | FoodOrderStatus>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AdminOrderRow | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [o, m] = await Promise.all([loadOrders(), loadMerchants()]);
      setOrders(o);
      setMerchants(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu đồ ăn');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setTab(pathname.includes('restaurants') ? 'merchants' : 'orders');
  }, [pathname]);

  useEffect(() => {
    void refresh();
  }, []);

  const filteredOrders = useMemo(
    () => (status ? orders.filter((o) => o.status === status) : orders),
    [orders, status],
  );

  async function toggleMerchant(
    m: AdminMerchantRow,
    patch: { isOpen?: boolean; isApproved?: boolean },
  ) {
    try {
      await setMerchantFlags(m.id, patch);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Cập nhật quán thất bại');
    }
  }

  return (
    <div>
      <div className="tabs">
        <button
          type="button"
          className={tab === 'orders' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('orders')}
        >
          Đơn hàng đồ ăn
        </button>
        <button
          type="button"
          className={tab === 'merchants' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('merchants')}
        >
          Đối tác quán ăn
        </button>
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {tab === 'orders' ? (
        <>
          <div className="toolbar">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as '' | FoodOrderStatus)}
              style={{
                padding: '0.65rem 0.8rem',
                borderRadius: 10,
                border: '1px solid var(--admin-line)',
              }}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="pending">Chờ quán</option>
              <option value="preparing">Đang chuẩn bị</option>
              <option value="ready">Sẵn sàng</option>
              <option value="picked_up">Đã lấy hàng</option>
              <option value="delivered">Đã giao</option>
              <option value="cancelled">Đã hủy</option>
            </select>
            <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
              Làm mới
            </button>
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Mã đơn</th>
                  <th>Khách</th>
                  <th>Quán</th>
                  <th>Món</th>
                  <th>Tổng</th>
                  <th>TT</th>
                  <th>Trạng thái</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <strong>{o.code}</strong>
                      <div className="muted" style={{ fontSize: '0.75rem' }}>
                        {shortDate(o.createdAt)}
                      </div>
                    </td>
                    <td>{o.riderName}</td>
                    <td>{o.restaurantName}</td>
                    <td style={{ whiteSpace: 'normal', maxWidth: 220 }}>
                      {o.itemSummary} ({o.itemCount})
                    </td>
                    <td>{formatVnd(o.totalMinor)}</td>
                    <td>{paymentLabel(o.paymentMethod)}</td>
                    <td>
                      <span className={`badge badge-${statusTone(o.status)}`}>
                        {orderStatusLabel(o.status)}
                      </span>
                    </td>
                    <td>
                      <button type="button" className="btn btn-ghost" onClick={() => setSelected(o)}>
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
                {!loading && filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="empty">
                      Không có đơn
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Quán</th>
                <th>Địa chỉ</th>
                <th>Đánh giá</th>
                <th>Số món</th>
                <th>Mở cửa</th>
                <th>Duyệt</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {merchants.map((m) => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name}</strong>
                  </td>
                  <td style={{ whiteSpace: 'normal', maxWidth: 260 }}>{m.address}</td>
                  <td>{m.ratingAvg.toFixed(1)}</td>
                  <td>{m.menuCount}</td>
                  <td>
                    <span className={`badge badge-${m.isOpen ? 'success' : 'muted'}`}>
                      {m.isOpen ? 'Đang mở' : 'Đóng cửa'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge badge-${m.isApproved ? 'success' : 'warn'}`}>
                      {m.isApproved ? 'Đã duyệt' : 'Chờ duyệt'}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => void toggleMerchant(m, { isOpen: !m.isOpen })}
                    >
                      {m.isOpen ? 'Đóng' : 'Mở'}
                    </button>
                    <button
                      type="button"
                      className="btn"
                      onClick={() =>
                        void toggleMerchant(m, {
                          isApproved: !m.isApproved,
                        })
                      }
                    >
                      {m.isApproved ? 'Tạm ngưng' : 'Duyệt'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {selected ? (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Đơn {selected.code}</h3>
            <p>
              <strong>Khách:</strong> {selected.riderName}
            </p>
            <p>
              <strong>Quán:</strong> {selected.restaurantName}
            </p>
            <p>
              <strong>Món:</strong> {selected.itemSummary}
            </p>
            <p>
              <strong>Tổng:</strong> {formatVnd(selected.totalMinor)}
            </p>
            <p>
              <strong>Trạng thái:</strong> {orderStatusLabel(selected.status)}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
