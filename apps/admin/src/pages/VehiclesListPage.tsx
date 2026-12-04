import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  deleteVehicleType,
  loadVehicleTypes,
  setVehicleActive,
  type AdminVehicleType,
} from '../data/vehiclesApi';
import { downloadCsv } from '../lib/csv';
import { formatVnd } from '../lib/format';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'capacity' | 'baseFareMinor' | null;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function commissionLabel(v: AdminVehicleType): string {
  if (v.commissionType === 'percent') return `${v.commissionValue}%`;
  return formatVnd(v.commissionValue);
}

export function VehiclesListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminVehicleType[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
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
      setRows(await loadVehicleTypes());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách xe');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((v) => {
      if (tab === 'active' && !v.isActive) return false;
      if (!needle) return true;
      return v.name.toLowerCase().includes(needle);
    });
    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av = a[sortKey];
        const bv = b[sortKey];
        return sortAsc ? av - bv : bv - av;
      });
    }
    return list;
  }, [rows, tab, q, sortKey, sortAsc]);

  const activeCount = rows.filter((v) => v.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  function exportCsv() {
    downloadCsv(
      `danh-sach-xe-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Loại phương tiện', 'Số chỗ', 'Giá mở cửa', 'Hoa hồng', 'Trạng thái'],
      filtered.map((v) => [
        v.name,
        String(v.capacity),
        formatVnd(v.baseFareMinor),
        commissionLabel(v),
        v.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Danh sách xe <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/vehicles/add" className="btn">
            + Thêm xe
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
          placeholder="Tìm theo loại phương tiện"
        />
      </div>

      {loading ? <p className="muted">Đang tải danh sách xe…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Loại phương tiện</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('capacity')}>
                  Số chỗ{sortKey === 'capacity' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => toggleSort('baseFareMinor')}
                >
                  Giá mở cửa{sortKey === 'baseFareMinor' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Hoa hồng</th>
              <th>Trạng thái</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((v) => (
              <tr key={v.id}>
                <td>
                  <div className="veh-cell">
                    {v.imageDataUrl ? (
                      <img src={v.imageDataUrl} alt="" className="veh-av" />
                    ) : (
                      <span className="veh-av veh-av-fallback">{initials(v.name)}</span>
                    )}
                    <strong>{v.name}</strong>
                  </div>
                </td>
                <td>{v.capacity}</td>
                <td>{formatVnd(v.baseFareMinor)}</td>
                <td>{commissionLabel(v)}</td>
                <td>
                  <span className={`badge badge-${v.isActive ? 'success' : 'muted'}`}>
                    {v.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td>
                  <div className="row-menu">
                    <button
                      type="button"
                      className="row-menu-btn"
                      aria-label="Thao tác"
                      onClick={() => setMenuId((cur) => (cur === v.id ? null : v.id))}
                    >
                      ⋮
                    </button>
                    {menuId === v.id ? (
                      <div className="row-menu-pop">
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            navigate(`/vehicles/edit/${v.id}`);
                          }}
                        >
                          Chỉnh sửa loại xe
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            void setVehicleActive(v.id, !v.isActive).then(refresh);
                          }}
                        >
                          {v.isActive ? 'Tạm ngưng' : 'Bật hoạt động'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            if (!window.confirm(`Xóa loại xe «${v.name}»?`)) return;
                            void (async () => {
                              try {
                                await deleteVehicleType(v.id);
                                await refresh();
                              } catch (e) {
                                window.alert(
                                  e instanceof Error ? e.message : 'Không xóa được loại xe',
                                );
                              }
                            })();
                          }}
                        >
                          Xóa
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">
                  Chưa có loại xe. Bấm «+ Thêm xe» để tạo mới.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} loại xe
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
