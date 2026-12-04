import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteDeliveryType,
  deliveryBaseFare,
  formatCommission,
  loadDeliveryTypes,
  loadFoodRegions,
  setDeliveryTypeActive,
  shortInitials,
  type AdminDeliveryType,
  type AdminFoodRegion,
} from '../data/foodCatalogApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'base' | null;

function formatMoney(n: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(n)} đ`;
}

export function FoodDeliveryListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminDeliveryType[]>([]);
  const [regions, setRegions] = useState<AdminFoodRegion[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [regionId, setRegionId] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [d, r] = await Promise.all([loadDeliveryTypes(), loadFoodRegions()]);
      setRows(d);
      setRegions(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được hệ thống giao đồ ăn');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((d) => {
      if (tab === 'active' && !d.isActive) return false;
      if (regionId && !d.regionIds.includes(regionId)) return false;
      if (!needle) return true;
      return `${d.name} ${d.regionNames.join(' ')}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'base') {
      list = [...list].sort((a, b) => {
        const diff = deliveryBaseFare(a) - deliveryBaseFare(b);
        return sortAsc ? diff : -diff;
      });
    }
    return list;
  }, [rows, tab, q, regionId, sortKey, sortAsc]);

  const activeCount = rows.filter((d) => d.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `he-thong-giao-do-an-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Loại hình', 'Khu vực áp dụng', 'Phí cơ bản', 'Hoa hồng', 'Trạng thái'],
      filtered.map((d) => [
        d.name,
        d.regionNames.join(', '),
        String(deliveryBaseFare(d)),
        formatCommission(d),
        d.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Hệ thống giao đồ ăn <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/food-delivery/add" className="btn">
            + Thêm hệ thống
          </Link>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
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
          placeholder="Tìm theo loại hình giao đồ ăn"
        />
        <select
          value={regionId}
          onChange={(e) => {
            setRegionId(e.target.value);
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="">Tất cả khu vực</option>
          {regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải hệ thống giao đồ ăn…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Loại hình giao đồ ăn</th>
              <th>Khu vực áp dụng</th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'base') setSortAsc((v) => !v);
                    else {
                      setSortKey('base');
                      setSortAsc(true);
                    }
                  }}
                >
                  Phí cơ bản{sortKey === 'base' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Hoa hồng</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((d) => (
              <tr key={d.id}>
                <td>
                  <div className="rider-cell">
                    {d.imageDataUrl ? (
                      <img src={d.imageDataUrl} alt="" className="rider-av" />
                    ) : (
                      <span className="rider-av rider-av-fallback">{shortInitials(d.name)}</span>
                    )}
                    <strong>{d.name}</strong>
                  </div>
                </td>
                <td>{d.regionNames.join(', ') || '—'}</td>
                <td>{formatMoney(deliveryBaseFare(d))}</td>
                <td>{formatCommission(d)}</td>
                <td>
                  <span className={`badge badge-${d.isActive ? 'success' : 'muted'}`}>
                    {d.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === d.id}
                    onOpenChange={(open) => setMenuId(open ? d.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/food-delivery/edit/${d.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setDeliveryTypeActive(d.id, !d.isActive).then(refresh);
                      }}
                    >
                      {d.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa loại hình «${d.name}»?`)) return;
                        void deleteDeliveryType(d.id).then(refresh);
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
                <td colSpan={6} className="empty">
                  Không có loại hình phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} loại hình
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
