import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import { setMerchantFlags } from '../data/adminApi';
import {
  deleteRestaurant,
  loadAdminRestaurants,
  maskEmail,
  restaurantInitials,
  type AdminRestaurant,
} from '../data/foodOpsApi';
import { loadFoodRegions, type AdminFoodRegion } from '../data/foodCatalogApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Tab = 'all' | 'awaiting' | 'approved';
type SortKey = 'orders' | 'rating' | 'joined' | null;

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

function statusBadge(r: AdminRestaurant): { label: string; tone: string } {
  if (!r.isOpen && r.reviewStatus === 'approved') {
    return { label: 'Tạm ngưng', tone: 'muted' };
  }
  if (r.reviewStatus === 'awaiting') return { label: 'Chờ duyệt', tone: 'warn' };
  if (r.reviewStatus === 'rejected') return { label: 'Từ chối', tone: 'danger' };
  return { label: 'Đã duyệt', tone: 'success' };
}

export function RestaurantsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminRestaurant[]>([]);
  const [regions, setRegions] = useState<AdminFoodRegion[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterRegion, setFilterRegion] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('joined');
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [r, regionsList] = await Promise.all([
        loadAdminRestaurants(),
        loadFoodRegions(),
      ]);
      setRows(r);
      setRegions(regionsList);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách quán');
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
      awaiting: rows.filter((r) => r.reviewStatus === 'awaiting').length,
      approved: rows.filter((r) => r.reviewStatus === 'approved').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (tab === 'awaiting' && r.reviewStatus !== 'awaiting') return false;
      if (tab === 'approved' && r.reviewStatus !== 'approved') return false;
      if (filterRegion) {
        const matchId = r.regionId === filterRegion;
        const matchName = r.regionName === regions.find((x) => x.id === filterRegion)?.name;
        if (!matchId && !matchName) return false;
      }
      if (!needle) return true;
      return `${r.name} ${r.ownerName} ${r.email ?? ''} ${r.phone} ${r.ownerEmail ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
    if (sortKey === 'orders') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.orderCount - b.orderCount : b.orderCount - a.orderCount,
      );
    } else if (sortKey === 'rating') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.ratingAvg - b.ratingAvg : b.ratingAvg - a.ratingAvg,
      );
    } else if (sortKey === 'joined') {
      list = [...list].sort((a, b) => {
        const av = new Date(a.createdAt).getTime();
        const bv = new Date(b.createdAt).getTime();
        return sortAsc ? av - bv : bv - av;
      });
    }
    return list;
  }, [rows, tab, q, filterRegion, regions, sortKey, sortAsc]);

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
      setSortAsc(false);
    }
  }

  function exportCsv() {
    downloadCsv(
      `quan-an-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Quán ăn', 'Địa chỉ', 'Chủ quán', 'Email', 'Vùng', 'Số đơn', 'Đánh giá', 'Trạng thái', 'Tham gia'],
      filtered.map((r) => [
        r.name,
        r.address,
        r.ownerName,
        r.ownerEmail ?? '',
        r.regionName ?? '',
        String(r.orderCount),
        r.ratingAvg ? r.ratingAvg.toFixed(1) : '',
        statusBadge(r).label,
        formatRelativeVi(r.createdAt),
      ]),
    );
  }

  async function approve(r: AdminRestaurant) {
    await setMerchantFlags(r.id, { isApproved: true, isOpen: true });
    await refresh();
  }

  async function pause(r: AdminRestaurant) {
    await setMerchantFlags(r.id, { isOpen: !r.isOpen });
    await refresh();
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Quán ăn / Đối tác <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/restaurants/add" className="btn">
            + Thêm quán ăn
          </Link>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        {(
          [
            { id: 'all' as const, label: 'Tất cả', count: counts.all },
            { id: 'awaiting' as const, label: 'Chờ duyệt', count: counts.awaiting },
            { id: 'approved' as const, label: 'Đã duyệt', count: counts.approved },
          ] as const
        ).map((t) => (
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
          placeholder="Tìm theo tên quán, chủ quán, email hoặc số điện thoại"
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
            Vùng hoạt động{' '}
            <select
              value={filterRegion}
              onChange={(e) => {
                setFilterRegion(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả vùng</option>
              {regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải danh sách quán…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th className="col-check">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={() =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (allPageSelected) pageRows.forEach((r) => next.delete(r.id));
                      else pageRows.forEach((r) => next.add(r.id));
                      return next;
                    })
                  }
                  aria-label="Chọn tất cả trên trang"
                />
              </th>
              <th>Quán ăn</th>
              <th>Chủ quán</th>
              <th>Vùng hoạt động</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('orders')}>
                  Số đơn{sortKey === 'orders' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('rating')}>
                  Đánh giá{sortKey === 'rating' ? (sortAsc ? ' ↑' : ' ↓') : ''}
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
              const st = statusBadge(r);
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
                      aria-label={`Chọn ${r.name}`}
                    />
                  </td>
                  <td>
                    <div className="rider-cell">
                      {r.logoUrl ? (
                        <img src={r.logoUrl} alt="" className="rider-av" />
                      ) : (
                        <span className="rider-av rider-av-fallback">
                          {restaurantInitials(r.name)}
                        </span>
                      )}
                      <div>
                        <strong>{r.name}</strong>
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {r.address || '—'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <strong>{r.ownerName}</strong>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {maskEmail(r.ownerEmail)}
                    </div>
                  </td>
                  <td>{r.regionName ?? '—'}</td>
                  <td>{r.orderCount}</td>
                  <td>
                    {r.ratingAvg > 0
                      ? `${r.ratingAvg.toFixed(1)} · ${r.ratingCount} đánh giá`
                      : '—'}
                  </td>
                  <td>
                    <span className={`badge badge-${st.tone}`}>{st.label}</span>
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
                          navigate(`/restaurants/edit/${r.id}`);
                        }}
                      >
                        Xem chi tiết / Chỉnh sửa
                      </button>
                      {r.reviewStatus !== 'approved' ? (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            void approve(r);
                          }}
                        >
                          Duyệt quán
                        </button>
                      ) : null}
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          void pause(r);
                        }}
                      >
                        {r.isOpen ? 'Tạm ngưng' : 'Mở lại quán'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setMenuId(null);
                          if (!window.confirm(`Xóa quán «${r.name}»?`)) return;
                          void deleteRestaurant(r.id).then(refresh);
                        }}
                      >
                        Xóa
                      </button>
                    </RowActionMenu>
                  </td>
                </tr>
              );
            })}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty">
                  Không có quán ăn phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} quán ăn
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
    </div>
  );
}
