import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteVehicleRequirement,
  loadVehicleRequirements,
  REQUIREMENT_TYPE_LABELS,
  setVehicleRequirementActive,
  type AdminVehicleRequirement,
  type RequirementDataType,
} from '../data/vehicleRequirementsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';
type SortKey = 'name' | 'dataType' | null;

export function VehicleRequirementsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminVehicleRequirement[]>([]);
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
      setRows(await loadVehicleRequirements());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách yêu cầu');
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
      if (!needle) return true;
      const typeLabel = REQUIREMENT_TYPE_LABELS[r.dataType];
      return `${r.name} ${typeLabel}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'name') {
      list = [...list].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    } else if (sortKey === 'dataType') {
      list = [...list].sort((a, b) => {
        const cmp = REQUIREMENT_TYPE_LABELS[a.dataType].localeCompare(
          REQUIREMENT_TYPE_LABELS[b.dataType],
          'vi',
        );
        return sortAsc ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, tab, q, sortKey, sortAsc]);

  const activeCount = rows.filter((r) => r.isActive).length;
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

  function typeLabel(t: RequirementDataType): string {
    return REQUIREMENT_TYPE_LABELS[t];
  }

  function exportCsv() {
    downloadCsv(
      `danh-sach-yeu-cau-xe-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Yêu cầu', 'Loại dữ liệu', 'Trạng thái'],
      filtered.map((r) => [
        r.name,
        typeLabel(r.dataType),
        r.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Danh sách yêu cầu <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/vehicle-requirements/add" className="btn">
            + Thêm yêu cầu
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
          placeholder="Tìm theo yêu cầu"
        />
      </div>

      {loading ? <p className="muted">Đang tải danh sách yêu cầu…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('name')}>
                  Yêu cầu{sortKey === 'name' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('dataType')}>
                  Loại dữ liệu{sortKey === 'dataType' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.name}</strong>
                </td>
                <td>{typeLabel(r.dataType)}</td>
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
                        navigate(`/vehicle-requirements/edit/${r.id}`);
                      }}
                    >
                      Chỉnh sửa yêu cầu
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setVehicleRequirementActive(r.id, !r.isActive)
                          .then(refresh)
                          .catch((e) =>
                            window.alert(
                              e instanceof Error ? e.message : 'Không cập nhật được trạng thái',
                            ),
                          );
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
                        if (!window.confirm(`Xóa yêu cầu «${r.name}»?`)) return;
                        void deleteVehicleRequirement(r.id)
                          .then(refresh)
                          .catch((e) =>
                            window.alert(e instanceof Error ? e.message : 'Không xóa được yêu cầu'),
                          );
                      }}
                    >
                      Xóa yêu cầu
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty">
                  Không có yêu cầu phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} yêu cầu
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
