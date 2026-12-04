import { useEffect, useMemo, useState } from 'react';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  DISPUTE_SOURCE_LABELS,
  DISPUTE_STATUS_LABELS,
  disputeRefLabel,
  getDispute,
  loadDisputes,
  resolveDispute,
  setDisputeStatus,
  type Dispute,
  type DisputeSource,
  type DisputeStatus,
} from '../data/disputesApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type StatusTab = 'all' | DisputeStatus;

export function DisputesPage() {
  const [rows, setRows] = useState<Dispute[]>([]);
  const [tab, setTab] = useState<StatusTab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<DisputeSource | 'all'>('all');
  const [openedFrom, setOpenedFrom] = useState('');
  const [openedTo, setOpenedTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Dispute | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadDisputes());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được khiếu nại');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const counts = useMemo(() => {
    const base = { all: rows.length, open: 0, in_progress: 0, resolved: 0 };
    for (const r of rows) base[r.status] += 1;
    return base;
  }, [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab !== 'all' && r.status !== tab) return false;
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (openedFrom) {
        const from = new Date(openedFrom).getTime();
        if (new Date(r.openedAt).getTime() < from) return false;
      }
      if (openedTo) {
        const to = new Date(openedTo);
        to.setHours(23, 59, 59, 999);
        if (new Date(r.openedAt).getTime() > to.getTime()) return false;
      }
      if (!needle) return true;
      const hay = [
        r.code,
        r.refCode,
        r.riderName,
        r.counterpartName,
        disputeRefLabel(r),
        r.reason,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });
  }, [rows, tab, q, sourceFilter, openedFrom, openedTo]);

  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `khieu-nai-tranh-chap-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã khiếu nại',
        'Loại',
        'Chuyến / Đơn hàng',
        'Khách hàng',
        'Tài xế / Quán',
        'Trạng thái',
        'Thời điểm mở',
        'Lý do',
      ],
      filtered.map((r) => [
        r.code,
        DISPUTE_SOURCE_LABELS[r.source],
        disputeRefLabel(r),
        r.riderName,
        r.counterpartName,
        DISPUTE_STATUS_LABELS[r.status],
        r.openedAt,
        r.reason,
      ]),
    );
  }

  function statusBadge(status: DisputeStatus): string {
    if (status === 'resolved') return 'badge badge-success';
    if (status === 'in_progress') return 'badge badge-info';
    return 'badge badge-warn';
  }

  const showEmpty = !loading && rows.length === 0;

  return (
    <div>
      <div className="ops-title-row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1>
            Khiếu nại tranh chấp <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Khiếu nại liên quan đến chuyến xe và đơn đồ ăn, tiếp nhận từ ticket hỗ trợ hoặc do đội
            ngũ mở. Mở khiếu nại từ trang chuyến xe hoặc đơn hàng.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        {(
          [
            { id: 'all' as const, label: 'Tất cả', count: counts.all },
            { id: 'open' as const, label: 'Đang mở', count: counts.open },
            { id: 'in_progress' as const, label: 'Đang xử lý', count: counts.in_progress },
            { id: 'resolved' as const, label: 'Đã giải quyết', count: counts.resolved },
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
          placeholder="Tìm mã khiếu nại #, mã chuyến #, mã đơn #, khách hàng hoặc tài xế"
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
        <div className="filter-bar filter-bar-dates">
          <label className="field" style={{ margin: 0, minWidth: 160 }}>
            <span className="date-range-label">Loại tranh chấp</span>
            <select
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value as DisputeSource | 'all');
                setPage(1);
              }}
            >
              <option value="all">Tất cả loại</option>
              <option value="ride">{DISPUTE_SOURCE_LABELS.ride}</option>
              <option value="food">{DISPUTE_SOURCE_LABELS.food}</option>
              <option value="ticket">{DISPUTE_SOURCE_LABELS.ticket}</option>
            </select>
          </label>
          <div className="date-range">
            <span className="date-range-label">Ngày mở</span>
            <input
              type="date"
              value={openedFrom}
              onChange={(e) => {
                setOpenedFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Từ ngày"
            />
            <span className="date-range-sep">–</span>
            <input
              type="date"
              value={openedTo}
              onChange={(e) => {
                setOpenedTo(e.target.value);
                setPage(1);
              }}
              aria-label="Đến ngày"
            />
          </div>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải khiếu nại…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {showEmpty ? (
        <div className="empty-state-card">
          <div className="empty-state-icon" aria-hidden>
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M18 11V6a2 2 0 0 0-4 0v5" />
              <path d="M14 10V4a2 2 0 0 0-4 0v8" />
              <path d="M10 10.5V6a2 2 0 0 0-4 0v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-1.5-5.5-3.5L3 14a2 2 0 0 1 3-2.5l1.5 1.5" />
            </svg>
          </div>
          <h2>Chưa có khiếu nại tranh chấp nào</h2>
          <p>
            Các khiếu nại mở từ chuyến xe, đơn đồ ăn hoặc ticket hỗ trợ sẽ hiển thị tại đây.
          </p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Mã khiếu nại</th>
                  <th>Chuyến / Đơn hàng</th>
                  <th>Khách hàng</th>
                  <th>Tài xế / Quán</th>
                  <th>Trạng thái</th>
                  <th>Thời điểm mở</th>
                  <th className="col-actions" aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.code}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {DISPUTE_SOURCE_LABELS[r.source]}
                      </div>
                    </td>
                    <td>{disputeRefLabel(r)}</td>
                    <td>{r.riderName}</td>
                    <td>{r.counterpartName}</td>
                    <td>
                      <span className={statusBadge(r.status)}>
                        {DISPUTE_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td>{formatRelativeVi(r.openedAt)}</td>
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
                            void getDispute(r.id).then((d) => setDetail(d));
                          }}
                        >
                          Xem chi tiết
                        </button>
                        {r.status !== 'resolved' ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              void resolveDispute(r.id).then(() => {
                                window.alert('Đã đánh dấu khiếu nại là đã giải quyết.');
                                void refresh();
                              });
                            }}
                          >
                            Đánh dấu đã giải quyết
                          </button>
                        ) : null}
                      </RowActionMenu>
                    </td>
                  </tr>
                ))}
                {!loading && pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty">
                      Không có khiếu nại phù hợp
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <div>
              Hiển thị {filtered.length === 0 ? 0 : start + 1}–
              {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} khiếu
              nại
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
        </>
      )}

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="drawer-head">
              <h2>{detail.code}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <p className="muted">
              {disputeRefLabel(detail)} · {DISPUTE_SOURCE_LABELS[detail.source]}
            </p>
            <dl className="drawer-dl">
              <div>
                <dt>Khách hàng</dt>
                <dd>{detail.riderName}</dd>
              </div>
              <div>
                <dt>Tài xế / Quán</dt>
                <dd>{detail.counterpartName}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{DISPUTE_STATUS_LABELS[detail.status]}</dd>
              </div>
              <div>
                <dt>Thời điểm mở</dt>
                <dd>{formatRelativeVi(detail.openedAt)}</dd>
              </div>
              <div>
                <dt>Lý do</dt>
                <dd>{detail.reason}</dd>
              </div>
              {detail.note ? (
                <div>
                  <dt>Ghi chú</dt>
                  <dd>{detail.note}</dd>
                </div>
              ) : null}
            </dl>
            {detail.status !== 'resolved' ? (
              <div className="form-footer" style={{ gap: '0.5rem', flexWrap: 'wrap' }}>
                {detail.status === 'open' ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() =>
                      void setDisputeStatus(detail.id, 'in_progress').then(() => {
                        window.alert('Đã chuyển khiếu nại sang đang xử lý.');
                        setDetail(null);
                        void refresh();
                      })
                    }
                  >
                    Bắt đầu xử lý
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    void resolveDispute(detail.id).then(() => {
                      window.alert('Đã đánh dấu khiếu nại là đã giải quyết.');
                      setDetail(null);
                      void refresh();
                    })
                  }
                >
                  Đánh dấu đã giải quyết
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
