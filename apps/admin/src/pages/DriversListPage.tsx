import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePermissions } from '../auth/PermissionsContext';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  approveDriver,
  deleteDriver,
  DOC_STATUS_LABELS,
  fullNameOf,
  loadAdminDrivers,
  maskPhone,
  setDriverActive,
  type AdminDriver,
  type DocStatus,
} from '../data/driversApi';
import { loadRegions, type AdminRegion } from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Tab = 'all' | 'awaiting' | 'no_docs' | 'active' | 'banned';
type SortKey = 'rides' | 'rating' | 'joined' | null;

function docBadgeClass(status: DocStatus): string {
  if (status === 'awaiting_review') return 'badge badge-warn';
  if (status === 'not_submitted') return 'badge badge-muted';
  return 'doc-plain';
}

export function DriversListPage() {
  const navigate = useNavigate();
  const { canManageDrivers } = usePermissions();
  const [rows, setRows] = useState<AdminDriver[]>([]);
  const [regions, setRegions] = useState<AdminRegion[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filterRegion, setFilterRegion] = useState('');
  const [filterDoc, setFilterDoc] = useState<DocStatus | ''>('');
  const [filterLevel, setFilterLevel] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('joined');
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [detail, setDetail] = useState<AdminDriver | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [d, r] = await Promise.all([loadAdminDrivers(), loadRegions()]);
      setRows(d);
      setRegions(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách tài xế');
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
      awaiting: rows.filter((d) => d.docStatus === 'awaiting_review').length,
      no_docs: rows.filter((d) => d.docStatus === 'not_submitted').length,
      active: rows.filter((d) => d.isActive).length,
      banned: rows.filter((d) => !d.isActive).length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((d) => {
      if (tab === 'awaiting' && d.docStatus !== 'awaiting_review') return false;
      if (tab === 'no_docs' && d.docStatus !== 'not_submitted') return false;
      if (tab === 'active' && !d.isActive) return false;
      if (tab === 'banned' && d.isActive) return false;
      if (filterRegion && d.regionId !== filterRegion) return false;
      if (filterDoc && d.docStatus !== filterDoc) return false;
      if (filterLevel && String(d.level ?? '') !== filterLevel) return false;
      if (!needle) return true;
      const name = fullNameOf(d).toLowerCase();
      return (
        name.includes(needle) ||
        (d.email ?? '').toLowerCase().includes(needle) ||
        d.phone.toLowerCase().includes(needle)
      );
    });
    if (sortKey === 'rides') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.completedTrips - b.completedTrips : b.completedTrips - a.completedTrips,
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
  }, [rows, tab, q, filterRegion, filterDoc, filterLevel, sortKey, sortAsc]);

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
      `danh-sach-tai-xe-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Họ và tên',
        'Số điện thoại',
        'Email',
        'Vùng hoạt động',
        'Hồ sơ giấy tờ',
        'Số chuyến',
        'Đánh giá',
        'Trạng thái',
        'Tham gia',
        'Hạng',
      ],
      filtered.map((d) => [
        fullNameOf(d),
        d.phone,
        d.email ?? '',
        d.regionName ?? '',
        DOC_STATUS_LABELS[d.docStatus],
        String(d.completedTrips),
        d.ratingAvg ? d.ratingAvg.toFixed(1) : '',
        d.isActive ? 'Đang hoạt động' : 'Bị khóa',
        formatRelativeVi(d.createdAt),
        d.level != null ? String(d.level) : '',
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

  const tabs: { id: Tab; label: string; count: number }[] = [
    { id: 'all', label: 'Tất cả', count: counts.all },
    { id: 'awaiting', label: 'Chờ duyệt hồ sơ', count: counts.awaiting },
    { id: 'no_docs', label: 'Chưa nộp hồ sơ', count: counts.no_docs },
    { id: 'active', label: 'Đang hoạt động', count: counts.active },
    { id: 'banned', label: 'Bị khóa', count: counts.banned },
  ];

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Tài xế <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          {canManageDrivers ? (
            <Link to="/drivers/add" className="btn">
              + Thêm tài xế
            </Link>
          ) : null}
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
          <label>
            Trạng thái hồ sơ{' '}
            <select
              value={filterDoc}
              onChange={(e) => {
                setFilterDoc(e.target.value as DocStatus | '');
                setPage(1);
              }}
            >
              <option value="">Tất cả</option>
              <option value="verified">Đã duyệt</option>
              <option value="awaiting_review">Chờ duyệt</option>
              <option value="not_submitted">Chưa nộp</option>
            </select>
          </label>
          <label>
            Hạng tài xế{' '}
            <select
              value={filterLevel}
              onChange={(e) => {
                setFilterLevel(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả hạng</option>
              <option value="2">Hạng 2</option>
              <option value="3">Hạng 3</option>
            </select>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải danh sách tài xế…</p> : null}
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
              <th>Tài xế</th>
              <th>Vùng hoạt động</th>
              <th>Hồ sơ giấy tờ</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('rides')}>
                  Số chuyến{sortKey === 'rides' ? (sortAsc ? ' ↑' : ' ↓') : ''}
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
            {pageRows.map((d) => {
              const name = fullNameOf(d);
              return (
                <tr key={d.id}>
                  <td className="col-check">
                    <input
                      type="checkbox"
                      checked={selected.has(d.id)}
                      onChange={() =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (next.has(d.id)) next.delete(d.id);
                          else next.add(d.id);
                          return next;
                        })
                      }
                      aria-label={`Chọn ${name}`}
                    />
                  </td>
                  <td>
                    <div className="driver-cell">
                      <strong>{name}</strong>
                      {d.level != null ? (
                        <span className="level-badge">Hạng {d.level}</span>
                      ) : null}
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {maskPhone(d.phone)}
                      </div>
                    </div>
                  </td>
                  <td>{d.regionName ?? '—'}</td>
                  <td>
                    {d.docStatus === 'verified' ? (
                      <span className="doc-plain">{DOC_STATUS_LABELS[d.docStatus]}</span>
                    ) : (
                      <span className={docBadgeClass(d.docStatus)}>
                        {DOC_STATUS_LABELS[d.docStatus]}
                      </span>
                    )}
                  </td>
                  <td>{d.completedTrips}</td>
                  <td>{d.ratingAvg > 0 ? d.ratingAvg.toFixed(1) : '—'}</td>
                  <td>
                    <span className={`badge badge-${d.isActive ? 'success' : 'danger'}`}>
                      {d.isActive ? 'Đang hoạt động' : 'Bị khóa'}
                    </span>
                  </td>
                  <td>{formatRelativeVi(d.createdAt)}</td>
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
                          setDetail(d);
                        }}
                      >
                        Xem chi tiết
                      </button>
                      {canManageDrivers ? (
                        <>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              navigate(`/drivers/edit/${d.id}`);
                            }}
                          >
                            Chỉnh sửa
                          </button>
                          {d.docStatus !== 'verified' ? (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuId(null);
                                if (
                                  !window.confirm(
                                    `Duyệt tài xế «${name}»? Hồ sơ giấy tờ sẽ chuyển sang Đã duyệt.`,
                                  )
                                ) {
                                  return;
                                }
                                void (async () => {
                                  try {
                                    await approveDriver(d.id);
                                    try {
                                      await refresh();
                                    } catch {
                                      setRows((prev) =>
                                        prev.map((row) =>
                                          row.id === d.id
                                            ? {
                                                ...row,
                                                docStatus: 'verified',
                                                verificationStatus: 'approved',
                                                isActive: true,
                                              }
                                            : row,
                                        ),
                                      );
                                    }
                                    window.alert(`Đã duyệt «${name}». Giấy tờ: Đã duyệt.`);
                                  } catch (e) {
                                    window.alert(
                                      e instanceof Error
                                        ? e.message
                                        : 'Không duyệt được tài xế',
                                    );
                                  }
                                })();
                              }}
                            >
                              Duyệt
                            </button>
                          ) : null}
                          <button
                            type="button"
                            role="menuitem"
                            className="is-danger"
                            onClick={() => {
                              setMenuId(null);
                              const next = !d.isActive;
                              const msg = next
                                ? `Mở khóa tài khoản «${name}»?`
                                : `Khóa tài khoản «${name}»?`;
                              if (!window.confirm(msg)) return;
                              void (async () => {
                                try {
                                  await setDriverActive(d.id, next);
                                  await refresh();
                                } catch (e) {
                                  window.alert(
                                    e instanceof Error
                                      ? e.message
                                      : 'Không cập nhật được trạng thái tài xế.',
                                  );
                                }
                              })();
                            }}
                          >
                            {d.isActive ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            className="is-danger"
                            onClick={() => {
                              setMenuId(null);
                              if (
                                !window.confirm(
                                  `Xóa tài xế «${name}»? Thao tác không hoàn tác.`,
                                )
                              ) {
                                return;
                              }
                              void (async () => {
                                try {
                                  await deleteDriver(d.id);
                                  await refresh();
                                } catch (e) {
                                  window.alert(
                                    e instanceof Error ? e.message : 'Không xóa được tài xế.',
                                  );
                                }
                              })();
                            }}
                          >
                            Xóa
                          </button>
                        </>
                      ) : null}
                    </RowActionMenu>
                  </td>
                </tr>
              );
            })}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="empty">
                  Không có tài xế phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} tài xế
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

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <aside
            className="drawer-panel"
            role="dialog"
            aria-label="Chi tiết tài xế"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>{fullNameOf(detail)}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <dl className="drawer-dl">
              <div>
                <dt>Số điện thoại</dt>
                <dd>{detail.phone || '—'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{detail.email || '—'}</dd>
              </div>
              <div>
                <dt>Vùng hoạt động</dt>
                <dd>{detail.regionName || '—'}</dd>
              </div>
              <div>
                <dt>Hồ sơ giấy tờ</dt>
                <dd>{DOC_STATUS_LABELS[detail.docStatus]}</dd>
              </div>
              <div>
                <dt>Số chuyến</dt>
                <dd>{detail.completedTrips}</dd>
              </div>
              <div>
                <dt>Đánh giá</dt>
                <dd>{detail.ratingAvg > 0 ? detail.ratingAvg.toFixed(1) : '—'}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{detail.isActive ? 'Đang hoạt động' : 'Bị khóa'}</dd>
              </div>
              <div>
                <dt>Tham gia</dt>
                <dd>{formatRelativeVi(detail.createdAt)}</dd>
              </div>
              {detail.note ? (
                <div>
                  <dt>Ghi chú</dt>
                  <dd>{detail.note}</dd>
                </div>
              ) : null}
            </dl>
            {canManageDrivers ? (
              <div className="form-footer" style={{ borderTop: 'none', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn"
                  onClick={() => {
                    setDetail(null);
                    navigate(`/drivers/edit/${detail.id}`);
                  }}
                >
                  Chỉnh sửa
                </button>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
