import { useEffect, useMemo, useState } from 'react';
import type { FoodOrderStatus } from '@ridefood/types';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  foodOrderStatusVi,
  loadAdminFoodOrders,
  maskPhone,
  setFoodOrderStatus,
  type AdminFoodOrder,
} from '../data/foodOpsApi';
import { downloadCsv } from '../lib/csv';
import { formatVnd } from '../lib/format';
import { formatRelativeVi } from '../lib/relativeTime';
import { statusTone } from '../lib/status';
import './ops/ops-shared.css';

type Tab = 'all' | 'awaiting' | 'delivered' | 'cancelled';

function pageNumbers(pageCount: number, safePage: number): (number | '…')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const set = new Set<number>([1, pageCount, safePage, safePage - 1, safePage + 1]);
  const sorted = [...set].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i]!;
    if (i > 0 && n - sorted[i - 1]! > 1) out.push('…');
    out.push(n);
  }
  return out;
}

export function FoodOrdersPage() {
  const [rows, setRows] = useState<AdminFoodOrder[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [paidFilter, setPaidFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminFoodOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadAdminFoodOrders());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được đơn đồ ăn');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      awaiting: rows.filter((o) => o.status === 'pending' || o.status === 'accepted').length,
      delivered: rows.filter((o) => o.status === 'delivered').length,
      cancelled: rows.filter((o) => o.status === 'cancelled').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((o) => {
      if (tab === 'awaiting' && o.status !== 'pending' && o.status !== 'accepted') return false;
      if (tab === 'delivered' && o.status !== 'delivered') return false;
      if (tab === 'cancelled' && o.status !== 'cancelled') return false;
      if (paidFilter === 'paid' && !o.paid) return false;
      if (paidFilter === 'unpaid' && o.paid) return false;
      if (!needle) return true;
      return `${o.code} ${o.riderName} ${o.restaurantName}`.toLowerCase().includes(needle);
    });
    list = [...list].sort((a, b) => {
      const av = new Date(a.createdAt).getTime();
      const bv = new Date(b.createdAt).getTime();
      return sortAsc ? av - bv : bv - av;
    });
    return list;
  }, [rows, tab, q, paidFilter, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `don-do-an-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Mã đơn', 'Khách hàng', 'Quán ăn', 'Tài xế', 'Tổng tiền', 'Thanh toán', 'Trạng thái', 'Thời gian đặt'],
      filtered.map((o) => [
        o.code,
        o.riderName,
        o.restaurantName,
        o.driverName ?? '',
        formatVnd(o.totalMinor),
        o.paid ? 'Đã thanh toán' : 'Chưa thanh toán',
        foodOrderStatusVi(o.status),
        formatRelativeVi(o.createdAt),
      ]),
    );
  }

  async function updateStatus(o: AdminFoodOrder, status: FoodOrderStatus) {
    try {
      await setFoodOrderStatus(o.id, status);
      await refresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Cập nhật thất bại');
    }
  }

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'all', label: 'Tất cả', count: counts.all },
    { id: 'awaiting', label: 'Chờ quán xác nhận', count: counts.awaiting },
    { id: 'delivered', label: 'Đã giao', count: counts.delivered },
    { id: 'cancelled', label: 'Đã hủy', count: counts.cancelled },
  ];

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Đơn đồ ăn <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`status-pill${tab === t.id ? ' active' : ''}`}
            onClick={() => {
              setTab(t.id);
              setPage(1);
            }}
          >
            {t.label} <span className="n">{t.count}</span>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm mã đơn, khách hàng hoặc quán ăn"
        />
        <button
          type="button"
          className={`btn btn-ghost${showFilters ? ' is-on' : ''}`}
          onClick={() => setShowFilters((v) => !v)}
        >
          Bộ lọc
        </button>
      </div>

      {showFilters ? (
        <div className="advanced-filters">
          <label>
            Thanh toán{' '}
            <select
              value={paidFilter}
              onChange={(e) => {
                setPaidFilter(e.target.value as typeof paidFilter);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              <option value="paid">Đã thanh toán</option>
              <option value="unpaid">Chưa thanh toán</option>
            </select>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải đơn đồ ăn…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Đơn hàng</th>
              <th>Khách hàng</th>
              <th>Quán ăn</th>
              <th>Tài xế</th>
              <th>Tổng tiền</th>
              <th>Trạng thái</th>
              <th>
                <button type="button" className="th-sort" onClick={() => setSortAsc((v) => !v)}>
                  Thời gian đặt{sortAsc ? ' ↑' : ' ↓'}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((o) => (
              <tr key={o.id}>
                <td>
                  <strong>#{o.code.replace(/^#/, '')}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {o.itemCount} món
                  </div>
                </td>
                <td>
                  <strong>{o.riderName}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {maskPhone(o.riderPhone)}
                  </div>
                </td>
                <td>{o.restaurantName}</td>
                <td>{o.driverName ?? '—'}</td>
                <td>
                  <strong>{formatVnd(o.totalMinor)}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {o.paid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                  </div>
                </td>
                <td>
                  <span className={`badge badge-${statusTone(o.status)}`}>
                    {foodOrderStatusVi(o.status)}
                  </span>
                </td>
                <td>{formatRelativeVi(o.createdAt)}</td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === o.id}
                    onOpenChange={(open) => setMenuId(open ? o.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        setDetail(o);
                      }}
                    >
                      Xem chi tiết đơn
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void updateStatus(o, 'preparing');
                      }}
                    >
                      Cập nhật: Đang chuẩn bị
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void updateStatus(o, 'delivered');
                      }}
                    >
                      Cập nhật: Đã giao
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Hủy đơn #${o.code}?`)) return;
                        void updateStatus(o, 'cancelled');
                      }}
                    >
                      Hủy đơn
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty">
                  Không có đơn hàng phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} đơn hàng
        </div>
        <div className="pager-right">
          <label>
            Số dòng:{' '}
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
          <div className="pager-pages">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
            >
              ‹
            </button>
            {pageNumbers(pageCount, safePage).map((n, i) =>
              n === '…' ? (
                <span key={`e-${i}`} className="pager-ellipsis">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  className={n === safePage ? 'active' : ''}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ),
            )}
            <button
              type="button"
              disabled={safePage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              aria-label="Trang sau"
            >
              ›
            </button>
          </div>
        </div>
      </div>

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <aside
            className="drawer-panel"
            role="dialog"
            aria-label="Chi tiết đơn"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>Đơn #{detail.code.replace(/^#/, '')}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <dl className="drawer-dl">
              <div>
                <dt>Khách hàng</dt>
                <dd>{detail.riderName}</dd>
              </div>
              <div>
                <dt>Quán ăn</dt>
                <dd>{detail.restaurantName}</dd>
              </div>
              <div>
                <dt>Tài xế</dt>
                <dd>{detail.driverName ?? '—'}</dd>
              </div>
              <div>
                <dt>Món</dt>
                <dd>
                  {detail.itemCount} món · {detail.itemSummary}
                </dd>
              </div>
              <div>
                <dt>Tổng tiền</dt>
                <dd>
                  {formatVnd(detail.totalMinor)} ·{' '}
                  {detail.paid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                </dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{foodOrderStatusVi(detail.status)}</dd>
              </div>
              <div>
                <dt>Thời gian đặt</dt>
                <dd>{formatRelativeVi(detail.createdAt)}</dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
