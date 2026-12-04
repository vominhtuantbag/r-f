import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteRider,
  fullNameOf,
  loadAdminRiders,
  maskEmail,
  maskPhone,
  riderInitials,
  setRiderActive,
  type AdminRider,
} from '../data/ridersApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'rides' | 'joined' | null;

export function RidersListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminRider[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'locked'>('all');
  const [minRides, setMinRides] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>(null);
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadAdminRiders());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách khách hàng');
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
      if (filterStatus === 'active' && !r.isActive) return false;
      if (filterStatus === 'locked' && r.isActive) return false;
      if (r.completedTrips < minRides) return false;
      if (!needle) return true;
      const name = fullNameOf(r).toLowerCase();
      return (
        name.includes(needle) ||
        (r.email ?? '').toLowerCase().includes(needle) ||
        r.phone.toLowerCase().includes(needle)
      );
    });
    if (sortKey === 'rides') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.completedTrips - b.completedTrips : b.completedTrips - a.completedTrips,
      );
    } else if (sortKey === 'joined') {
      list = [...list].sort((a, b) => {
        const av = new Date(a.createdAt).getTime();
        const bv = new Date(b.createdAt).getTime();
        return sortAsc ? av - bv : bv - av;
      });
    }
    return list;
  }, [rows, tab, q, filterStatus, minRides, sortKey, sortAsc]);

  const activeCount = rows.filter((r) => r.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  const allPageSelected =
    pageRows.length > 0 && pageRows.every((r) => selected.has(r.id));

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'joined' ? false : true);
    }
  }

  function toggleSelectAllPage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allPageSelected) pageRows.forEach((r) => next.delete(r.id));
      else pageRows.forEach((r) => next.add(r.id));
      return next;
    });
  }

  function exportCsv() {
    downloadCsv(
      `danh-sach-khach-hang-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Họ và tên', 'Email', 'Số điện thoại', 'Số chuyến', 'Trạng thái', 'Tham gia'],
      filtered.map((r) => [
        fullNameOf(r),
        r.email ?? '',
        r.phone,
        String(r.completedTrips),
        r.isActive ? 'Đang hoạt động' : 'Tạm khóa',
        formatRelativeVi(r.createdAt),
      ]),
    );
  }

  function pageNumbers(): (number | '…')[] {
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

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Khách hàng <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/riders/add" className="btn">
            + Thêm khách hàng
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
          placeholder="Tìm theo tên, email hoặc số điện thoại"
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
            Trạng thái tài khoản{' '}
            <select
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value as typeof filterStatus);
                setPage(1);
              }}
            >
              <option value="all">Tất cả</option>
              <option value="active">Đang hoạt động</option>
              <option value="locked">Tạm khóa</option>
            </select>
          </label>
          <label>
            Số chuyến tối thiểu{' '}
            <input
              type="number"
              min={0}
              value={minRides}
              onChange={(e) => {
                setMinRides(Number(e.target.value) || 0);
                setPage(1);
              }}
              style={{ width: 80 }}
            />
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải danh sách khách hàng…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th className="col-check">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={toggleSelectAllPage}
                  aria-label="Chọn tất cả trên trang"
                />
              </th>
              <th>Khách hàng</th>
              <th>Số điện thoại</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('rides')}>
                  Số chuyến{sortKey === 'rides' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Trạng thái</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('joined')}>
                  Tham gia{sortKey === 'joined' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => {
              const name = fullNameOf(r);
              return (
                <tr key={r.id}>
                  <td className="col-check">
                    <input
                      type="checkbox"
                      checked={selected.has(r.id)}
                      onChange={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(r.id)) next.delete(r.id);
                          else next.add(r.id);
                          return next;
                        })
                      }
                      aria-label={`Chọn ${name}`}
                    />
                  </td>
                  <td>
                    <div className="rider-cell">
                      {r.avatarUrl ? (
                        <img src={r.avatarUrl} alt="" className="rider-av" />
                      ) : (
                        <span className="rider-av rider-av-fallback">{riderInitials(r)}</span>
                      )}
                      <div>
                        <strong>{name}</strong>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {maskEmail(r.email)}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>{maskPhone(r.phone)}</td>
                  <td>{r.completedTrips}</td>
                  <td>
                    <span className={`badge badge-${r.isActive ? 'success' : 'muted'}`}>
                      {r.isActive ? 'Đang hoạt động' : 'Tạm khóa'}
                    </span>
                  </td>
                  <td>{formatRelativeVi(r.createdAt)}</td>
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
                          navigate(`/riders/edit/${r.id}`);
                        }}
                      >
                        Xem chi tiết khách hàng
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          void setRiderActive(r.id, !r.isActive).then(refresh);
                        }}
                      >
                        {r.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setMenuId(null);
                          if (!window.confirm(`Xóa khách hàng «${name}»?`)) return;
                          void deleteRider(r.id).then(refresh);
                        }}
                      >
                        Xóa khách hàng
                      </button>
                    </RowActionMenu>
                  </td>
                </tr>
              );
            })}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có khách hàng phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} khách hàng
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
            {pageNumbers().map((n, i) =>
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
    </div>
  );
}
