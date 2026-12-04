import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteHourlySlot,
  formatDaysOfWeek,
  loadHourlySlotMarkets,
  loadHourlySlots,
  setHourlySlotActive,
  type AdminHourlySlot,
} from '../data/hourlySlotsApi';
import type { AdminMarketOption } from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import { formatVnd } from '../lib/format';
import './ops/ops-shared.css';

type Tab = 'all' | 'active';

export function TimeSlotsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminHourlySlot[]>([]);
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
      const [r, m] = await Promise.all([loadHourlySlots(), loadHourlySlotMarkets()]);
      setRows(r);
      setMarkets(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được khung giờ');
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
      return `${r.name} ${r.marketName} ${r.startTime} ${r.endTime}`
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
      `chuyen-theo-gio-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Khung giờ', 'Thời gian', 'Ngày', 'Thị trường', 'Giá cơ sở', 'Sức chứa', 'Trạng thái'],
      filtered.map((r) => [
        r.name,
        `${r.startTime}–${r.endTime}`,
        formatDaysOfWeek(r.daysOfWeek),
        r.marketName,
        String(r.baseFareMinor),
        r.capacity == null ? '' : String(r.capacity),
        r.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Chuyến theo giờ <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/time-slots/add" className="btn">
            + Thêm khung giờ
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
          placeholder="Tìm theo tên khung giờ hoặc thị trường"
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

      {loading ? <p className="muted">Đang tải khung giờ…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Khung giờ</th>
              <th>Thời gian</th>
              <th>Ngày trong tuần</th>
              <th>Thị trường</th>
              <th>Giá cơ sở</th>
              <th>Sức chứa</th>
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
                <td>
                  {r.startTime}
                  <span className="muted"> – </span>
                  {r.endTime}
                </td>
                <td>{formatDaysOfWeek(r.daysOfWeek)}</td>
                <td>{r.marketName}</td>
                <td>{formatVnd(r.baseFareMinor)}</td>
                <td>{r.capacity == null ? '—' : r.capacity}</td>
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
                        navigate(`/time-slots/edit/${r.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        void setHourlySlotActive(r.id, !r.isActive).then(refresh);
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
                        if (!window.confirm(`Xóa khung giờ «${r.name}»?`)) return;
                        void deleteHourlySlot(r.id).then(refresh);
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
                <td colSpan={8} className="empty">
                  Không có khung giờ phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} khung giờ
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
