import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteDocumentType,
  expiryLabel,
  loadDocumentTypes,
  requiredInLabel,
  setDocumentTypeActive,
  type AdminDocumentType,
  type DocumentAudience,
} from '../data/documentsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'name' | null;

export function DocumentsListPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const audience: DocumentAudience =
    params.get('loai') === 'restaurant' ? 'restaurant' : 'driver';

  const [rows, setRows] = useState<AdminDocumentType[]>([]);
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
      setRows(await loadDocumentTypes(audience));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách giấy tờ');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let alive = true;
    setPage(1);
    setLoading(true);
    setError(null);
    void loadDocumentTypes(audience)
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((e) => {
        if (alive)
          setError(e instanceof Error ? e.message : 'Không tải được danh sách giấy tờ');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [audience]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((d) => {
      if (tab === 'active' && !d.isActive) return false;
      if (!needle) return true;
      return `${d.name} ${d.description}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'name') {
      list = [...list].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, tab, q, sortKey, sortAsc]);

  const activeCount = rows.filter((d) => d.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  const heading =
    audience === 'driver' ? 'Hồ sơ giấy tờ tài xế' : 'Hồ sơ giấy tờ quán ăn';
  const switchLabel = audience === 'driver' ? 'Giấy tờ quán ăn' : 'Giấy tờ tài xế';

  function setAudience(next: DocumentAudience) {
    const p = new URLSearchParams(params);
    if (next === 'restaurant') p.set('loai', 'restaurant');
    else p.delete('loai');
    setParams(p, { replace: true });
  }

  function exportCsv() {
    downloadCsv(
      `giay-to-${audience}-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tên giấy tờ', 'Mô tả', 'Áp dụng tại vùng', 'Ngày hết hạn', 'Trạng thái', 'Đối tượng'],
      filtered.map((d) => [
        d.name,
        d.description,
        requiredInLabel(d),
        expiryLabel(d),
        d.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
        audience === 'driver' ? 'Tài xế' : 'Quán ăn / Đối tác',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          {heading} <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setAudience(audience === 'driver' ? 'restaurant' : 'driver')}
          >
            {switchLabel}
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link
            to={`/documents/add${audience === 'restaurant' ? '?loai=restaurant' : ''}`}
            className="btn"
          >
            + Thêm giấy tờ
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
          placeholder="Tìm theo tên giấy tờ"
        />
      </div>

      {loading ? <p className="muted">Đang tải danh sách giấy tờ…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'name') setSortAsc((v) => !v);
                    else {
                      setSortKey('name');
                      setSortAsc(true);
                    }
                  }}
                >
                  Tên giấy tờ{sortKey === 'name' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Áp dụng tại vùng</th>
              <th>Ngày hết hạn</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((d) => (
              <tr key={d.id}>
                <td>
                  <strong>{d.name}</strong>
                  {d.description ? (
                    <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                      {d.description}
                    </div>
                  ) : null}
                </td>
                <td>{requiredInLabel(d)}</td>
                <td>{expiryLabel(d)}</td>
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
                        navigate(`/documents/edit/${d.id}`);
                      }}
                    >
                      Chỉnh sửa loại giấy tờ
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setDocumentTypeActive(d.id, !d.isActive)
                          .then(refresh)
                          .catch((e) =>
                            window.alert(
                              e instanceof Error ? e.message : 'Không cập nhật được trạng thái',
                            ),
                          );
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
                        if (!window.confirm(`Xóa loại giấy tờ «${d.name}»?`)) return;
                        void deleteDocumentType(d.id)
                          .then(refresh)
                          .catch((e) =>
                            window.alert(e instanceof Error ? e.message : 'Không xóa được giấy tờ'),
                          );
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
                  Không có giấy tờ phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} giấy tờ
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
