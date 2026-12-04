import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  deleteRegion,
  loadMarkets,
  loadRegions,
  setRegionActive,
  type AdminMarketOption,
  type AdminRegion,
} from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';

export function RegionsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminRegion[]>([]);
  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [marketId, setMarketId] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [r, m] = await Promise.all([loadRegions(), loadMarkets()]);
      setRows(r);
      setMarkets(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách vùng');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === 'active' && !r.isActive) return false;
      if (marketId && r.marketId !== marketId) return false;
      if (!needle) return true;
      return `${r.name} ${r.timezone} ${r.currencyCode} ${r.marketName}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, tab, q, marketId]);

  const activeCount = rows.filter((r) => r.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `danh-sach-vung-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Vùng', 'Thị trường', 'Tiền tệ', 'Đơn vị', 'Múi giờ', 'Trạng thái', 'Thuế %'],
      filtered.map((r) => [
        r.name,
        r.marketName,
        `${r.currencyCode} ${r.currencySymbol}`,
        r.distanceUnit,
        r.timezone,
        r.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
        String(r.taxPercent),
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Danh sách vùng <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/regions/add" className="btn">
            + Thêm vùng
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
          placeholder="Tìm theo tên vùng, múi giờ hoặc tiền tệ"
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
              {m.label || 'Việt Nam'}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải vùng…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Vùng hoạt động</th>
              <th>Thị trường</th>
              <th>Tiền tệ</th>
              <th>Đơn vị khoảng cách</th>
              <th>Múi giờ</th>
              <th>Trạng thái</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    Việt Nam
                  </div>
                </td>
                <td>{r.marketName}</td>
                <td>
                  {r.currencyCode} {r.currencySymbol}
                </td>
                <td>{r.distanceUnit}</td>
                <td>{r.timezone}</td>
                <td>
                  <span className={`badge badge-${r.isActive ? 'success' : 'muted'}`}>
                    {r.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td>
                  <div className="row-menu">
                    <button
                      type="button"
                      className="row-menu-btn"
                      aria-label="Thao tác"
                      onClick={() => setMenuId((id) => (id === r.id ? null : r.id))}
                    >
                      ⋮
                    </button>
                    {menuId === r.id ? (
                      <div className="row-menu-pop">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            navigate(`/regions/edit/${r.id}`);
                          }}
                        >
                          Chỉnh sửa vùng
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            void setRegionActive(r.id, !r.isActive).then(refresh);
                          }}
                        >
                          {r.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            if (!window.confirm(`Xóa vùng «${r.name}»?`)) return;
                            void deleteRegion(r.id).then(refresh);
                          }}
                        >
                          Xóa vùng
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có vùng phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} vùng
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
