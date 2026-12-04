import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteFoodCategory,
  loadFoodCategories,
  setFoodCategoryActive,
  shortInitials,
  type AdminFoodCategory,
} from '../data/foodCatalogApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'name' | null;

export function CategoriesListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminFoodCategory[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadFoodCategories());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh mục món');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((c) => {
      if (tab === 'active' && !c.isActive) return false;
      if (!needle) return true;
      return `${c.name} ${c.slug} ${c.description}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'name') {
      list = [...list].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, tab, q, sortKey, sortAsc]);

  const activeCount = rows.filter((c) => c.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort() {
    if (sortKey === 'name') setSortAsc((v) => !v);
    else {
      setSortKey('name');
      setSortAsc(true);
    }
  }

  function exportCsv() {
    downloadCsv(
      `danh-muc-mon-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tên danh mục', 'Đường dẫn tĩnh', 'Mô tả', 'Trạng thái'],
      filtered.map((c) => [
        c.name,
        c.slug,
        c.description,
        c.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Danh mục món <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/categories/add" className="btn">
            + Thêm danh mục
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
          placeholder="Tìm theo tên danh mục"
        />
      </div>

      {loading ? <p className="muted">Đang tải danh mục món…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={toggleSort}>
                  Danh mục{sortKey === 'name' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Đường dẫn tĩnh (slug)</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((c) => (
              <tr key={c.id}>
                <td>
                  <div className="rider-cell">
                    {c.imageDataUrl ? (
                      <img src={c.imageDataUrl} alt="" className="rider-av" />
                    ) : (
                      <span className="rider-av rider-av-fallback">{shortInitials(c.name)}</span>
                    )}
                    <div>
                      <strong>{c.name}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {c.description || '—'}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  <code style={{ fontSize: '0.85rem' }}>{c.slug}</code>
                </td>
                <td>
                  <span className={`badge badge-${c.isActive ? 'success' : 'muted'}`}>
                    {c.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === c.id}
                    onOpenChange={(open) => setMenuId(open ? c.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/categories/edit/${c.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setFoodCategoryActive(c.id, !c.isActive).then(refresh);
                      }}
                    >
                      {c.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa danh mục «${c.name}»?`)) return;
                        void deleteFoodCategory(c.id).then(refresh);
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
                <td colSpan={4} className="empty">
                  Không có danh mục phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} danh mục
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
