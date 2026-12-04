import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteFoodRegion,
  loadFoodMarkets,
  loadFoodRegions,
  setFoodRegionActive,
  type AdminFoodRegion,
} from '../data/foodCatalogApi';
import type { AdminMarketOption } from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'name' | 'restaurants' | null;

export function FoodRegionsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminFoodRegion[]>([]);
  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [marketId, setMarketId] = useState('');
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
      const [r, m] = await Promise.all([loadFoodRegions(), loadFoodMarkets()]);
      setRows(r);
      setMarkets(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được khu vực giao đồ ăn');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (tab === 'active' && !r.isActive) return false;
      if (marketId && r.marketId !== marketId) return false;
      if (!needle) return true;
      return `${r.name} ${r.caption} ${r.timezone} ${r.currencyCode} ${r.marketName}`
        .toLowerCase()
        .includes(needle);
    });
    if (sortKey === 'name') {
      list = [...list].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    } else if (sortKey === 'restaurants') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.restaurantCount - b.restaurantCount : b.restaurantCount - a.restaurantCount,
      );
    }
    return list;
  }, [rows, tab, q, marketId, sortKey, sortAsc]);

  const activeCount = rows.filter((r) => r.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'name');
    }
  }

  function exportCsv() {
    downloadCsv(
      `khu-vuc-giao-do-an-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Khu vực', 'Mô tả', 'Thị trường', 'Số quán ăn', 'Đơn vị', 'Múi giờ', 'Trạng thái'],
      filtered.map((r) => [
        r.name,
        r.caption,
        r.marketName,
        String(r.restaurantCount),
        r.distanceUnit,
        r.timezone,
        r.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Khu vực giao đồ ăn <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/food-regions/add" className="btn">
            + Thêm khu vực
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
          placeholder="Tìm theo khu vực, múi giờ hoặc tiền tệ"
        />
        <select
          value={marketId}
          onChange={(e) => {
            setMarketId(e.target.value);
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="">Tất cả thị trường</option>
          {markets.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải khu vực giao đồ ăn…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('name')}>
                  Khu vực{sortKey === 'name' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Thị trường</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('restaurants')}>
                  Số quán ăn{sortKey === 'restaurants' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Đơn vị khoảng cách</th>
              <th>Múi giờ</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {r.caption || '—'}
                  </div>
                </td>
                <td>{r.marketName}</td>
                <td>{r.restaurantCount || '—'}</td>
                <td>{r.distanceUnit}</td>
                <td>{r.timezone}</td>
                <td>
                  <span className={`badge badge-${r.isActive ? 'success' : 'muted'}`}>
                    {r.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === r.id}
                    onOpenChange={(open) => setMenuId(open ? r.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/food-regions/edit/${r.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setFoodRegionActive(r.id, !r.isActive).then(refresh);
                      }}
                    >
                      {r.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa khu vực «${r.name}»?`)) return;
                        void deleteFoodRegion(r.id).then(refresh);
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
                  Không có khu vực phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} khu vực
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
