import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteSubscriptionPlan,
  formatPlanPrice,
  INTERVAL_LABELS,
  loadSubscriptionPlans,
  setSubscriptionPlanActive,
  type AdminSubscriptionPlan,
} from '../data/subscriptionsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';

export function SubscriptionsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminSubscriptionPlan[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadSubscriptionPlans());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được gói hội viên');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((p) => {
      if (tab === 'active' && !p.isActive) return false;
      if (!needle) return true;
      return `${p.name} ${p.features.join(' ')} ${p.marketLabels.join(' ')}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, tab, q]);

  const activeCount = rows.filter((p) => p.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `goi-hoi-vien-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Tên gói',
        'Chu kỳ',
        'Giá',
        'Giảm cước %',
        'Miễn phí giao',
        'Thị trường',
        'Trạng thái',
      ],
      filtered.map((p) => [
        p.name,
        INTERVAL_LABELS[p.interval],
        formatPlanPrice(p),
        String(p.rideDiscountPercent),
        p.freeFoodDelivery ? 'Có' : 'Không',
        p.marketLabels.join('; ') || 'Mọi thị trường',
        p.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Gói hội viên <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/subscriptions/add" className="btn">
            + Thêm gói
          </Link>
        </div>
      </div>

      <div className="status-pills">
        <button
          type="button"
          className={`status-pill${tab === 'all' ? ' active' : ''}`}
          onClick={() => {
            setTab('all');
            setPage(1);
          }}
        >
          Tất cả <span className="n">{rows.length}</span>
        </button>
        <button
          type="button"
          className={`status-pill${tab === 'active' ? ' active' : ''}`}
          onClick={() => {
            setTab('active');
            setPage(1);
          }}
        >
          Đang hoạt động <span className="n">{activeCount}</span>
        </button>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo tên gói, ưu đãi hoặc thị trường"
        />
      </div>

      {loading ? <p className="muted">Đang tải gói hội viên…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Gói hội viên</th>
              <th>Chu kỳ</th>
              <th>Giá</th>
              <th>Ưu đãi</th>
              <th>Thị trường</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((p) => (
              <tr key={p.id}>
                <td>
                  <strong>{p.name}</strong>
                  {p.features[0] ? (
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {p.features[0]}
                      {p.features.length > 1 ? ` (+${p.features.length - 1})` : ''}
                    </div>
                  ) : null}
                </td>
                <td>{INTERVAL_LABELS[p.interval]}</td>
                <td>{formatPlanPrice(p)}</td>
                <td>
                  Giảm {p.rideDiscountPercent}% cước
                  {p.freeFoodDelivery
                    ? ` · Miễn phí giao${
                        p.freeDeliveryMaxOrdersPerMonth != null
                          ? ` (${p.freeDeliveryMaxOrdersPerMonth}/tháng)`
                          : ''
                      }`
                    : ''}
                </td>
                <td>
                  {p.marketLabels.length
                    ? p.marketLabels.join(', ')
                    : 'Mọi thị trường'}
                </td>
                <td>
                  <span className={`badge badge-${p.isActive ? 'success' : 'muted'}`}>
                    {p.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === p.id}
                    onOpenChange={(open) => setMenuId(open ? p.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/subscriptions/edit/${p.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setSubscriptionPlanActive(p.id, !p.isActive).then(refresh);
                      }}
                    >
                      {p.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa gói «${p.name}»?`)) return;
                        void deleteSubscriptionPlan(p.id).then(refresh);
                      }}
                    >
                      Xóa
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có gói phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} gói
        </div>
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
      </div>
    </div>
  );
}
