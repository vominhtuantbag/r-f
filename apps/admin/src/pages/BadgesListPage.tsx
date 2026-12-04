import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  BADGE_TYPE_LABELS,
  deleteBadge,
  loadBadges,
  setBadgeActive,
  shortCode,
  type AdminBadge,
  type BadgeType,
} from '../data/badgesApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'name' | 'xp' | null;

function formatXp(n: number): string {
  return new Intl.NumberFormat('vi-VN').format(n);
}

export function BadgesListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminBadge[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [typeFilter, setTypeFilter] = useState<BadgeType | ''>('');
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
      setRows(await loadBadges());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách thành tích');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((b) => {
      if (tab === 'active' && !b.isActive) return false;
      if (typeFilter && b.type !== typeFilter) return false;
      if (!needle) return true;
      return `${b.name} ${b.key} ${b.description}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'name') {
      list = [...list].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    } else if (sortKey === 'xp') {
      list = [...list].sort((a, b) => (sortAsc ? a.xpReward - b.xpReward : b.xpReward - a.xpReward));
    }
    return list;
  }, [rows, tab, q, typeFilter, sortKey, sortAsc]);

  const activeCount = rows.filter((b) => b.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key !== 'xp');
    }
  }

  function exportCsv() {
    downloadCsv(
      `thanh-tich-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Mã', 'Tên thành tích', 'Mô tả', 'Loại', 'Điểm XP', 'Trạng thái', 'Thứ tự'],
      filtered.map((b) => [
        b.key,
        b.name,
        b.description,
        BADGE_TYPE_LABELS[b.type],
        String(b.xpReward),
        b.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
        String(b.sortOrder),
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Thành tích <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/badges/add" className="btn">
            + Thêm thành tích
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
          placeholder="Tìm theo tên hoặc mã thành tích"
        />
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as BadgeType | '');
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="">Tất cả loại</option>
          {(Object.keys(BADGE_TYPE_LABELS) as BadgeType[]).map((t) => (
            <option key={t} value={t}>
              {BADGE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải danh sách thành tích…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('name')}>
                  Thành tích{sortKey === 'name' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Loại</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('xp')}>
                  Điểm XP{sortKey === 'xp' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((b) => (
              <tr key={b.id}>
                <td>
                  <div className="rider-cell">
                    {b.iconDataUrl ? (
                      <img src={b.iconDataUrl} alt="" className="rider-av" />
                    ) : (
                      <span className="rider-av rider-av-fallback">{shortCode(b.key)}</span>
                    )}
                    <div>
                      <strong>{b.name}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {b.description || b.key}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{BADGE_TYPE_LABELS[b.type]}</td>
                <td>{formatXp(b.xpReward)}</td>
                <td>
                  <span className={`badge badge-${b.isActive ? 'success' : 'muted'}`}>
                    {b.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === b.id}
                    onOpenChange={(open) => setMenuId(open ? b.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/badges/edit/${b.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setBadgeActive(b.id, !b.isActive).then(refresh);
                      }}
                    >
                      {b.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa thành tích «${b.name}»?`)) return;
                        void deleteBadge(b.id).then(refresh);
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
                <td colSpan={5} className="empty">
                  Không có thành tích phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} thành tích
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
