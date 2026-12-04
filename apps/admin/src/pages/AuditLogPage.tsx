import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AUDIT_RECORD_TYPE_LABELS,
  loadAuditLog,
  type AuditEntry,
  type AuditRecordType,
} from '../data/auditApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

export function AuditLogPage() {
  const [rows, setRows] = useState<AuditEntry[]>([]);
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [adminFilter, setAdminFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState<AuditRecordType | 'all'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [recordFocus, setRecordFocus] = useState<string | null>(null);
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [detail, setDetail] = useState<AuditEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadAuditLog();
        if (alive) setRows(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được nhật ký');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const admins = useMemo(
    () => Array.from(new Set(rows.map((r) => r.adminName))).sort((a, b) => a.localeCompare(b, 'vi')),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (recordFocus && `${r.recordType}:${r.recordId}` !== recordFocus) return false;
      if (adminFilter !== 'all' && r.adminName !== adminFilter) return false;
      if (typeFilter !== 'all' && r.recordType !== typeFilter) return false;
      if (fromDate) {
        if (new Date(r.at).getTime() < new Date(fromDate).getTime()) return false;
      }
      if (toDate) {
        const to = new Date(toDate);
        to.setHours(23, 59, 59, 999);
        if (new Date(r.at).getTime() > to.getTime()) return false;
      }
      if (!needle) return true;
      const hay = [
        r.summary,
        r.eventKey,
        r.adminName,
        r.recordLabel,
        r.recordId,
        ...r.changes.map((c) => `${c.field} ${c.from} ${c.to}`),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(needle);
    });
    list = [...list].sort((a, b) => {
      const d = new Date(a.at).getTime() - new Date(b.at).getTime();
      return sortAsc ? d : -d;
    });
    return list;
  }, [rows, q, adminFilter, typeFilter, fromDate, toDate, recordFocus, sortAsc]);

  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `nhat-ky-kiem-toan-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Thời gian',
        'Quản trị viên',
        'Tóm tắt',
        'Mã sự kiện',
        'Bản ghi',
        'Chi tiết thay đổi',
      ],
      filtered.map((r) => [
        r.at,
        r.adminName,
        r.summary,
        r.eventKey,
        r.recordLabel,
        r.changes.map((c) => `${c.field}: ${c.from} → ${c.to}`).join(' | '),
      ]),
    );
  }

  function focusRecord(r: AuditEntry) {
    setRecordFocus(`${r.recordType}:${r.recordId}`);
    setPage(1);
  }

  function clearRecordFocus() {
    setRecordFocus(null);
  }

  return (
    <div>
      <div className="ops-title-row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1>
            Nhật ký kiểm toán <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Mọi thay đổi do quản trị viên thực hiện, sắp xếp mới nhất trước.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm tóm tắt thao tác, quản trị viên hoặc mã bản ghi #"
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
            <span className="date-range-label">Quản trị viên</span>
            <select
              value={adminFilter}
              onChange={(e) => {
                setAdminFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">Tất cả quản trị viên</option>
              {admins.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
          <label className="field" style={{ margin: 0, minWidth: 160 }}>
            <span className="date-range-label">Loại bản ghi</span>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as AuditRecordType | 'all');
                setPage(1);
              }}
            >
              <option value="all">Tất cả loại</option>
              {(Object.keys(AUDIT_RECORD_TYPE_LABELS) as AuditRecordType[]).map((t) => (
                <option key={t} value={t}>
                  {AUDIT_RECORD_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <div className="date-range">
            <span className="date-range-label">Khoảng thời gian</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(1);
              }}
              aria-label="Từ ngày"
            />
            <span className="date-range-sep">–</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              aria-label="Đến ngày"
            />
          </div>
        </div>
      ) : null}

      {recordFocus ? (
        <div className="audit-focus-bar">
          <span>
            Đang xem lịch sử bản ghi{' '}
            <strong>
              {rows.find((r) => `${r.recordType}:${r.recordId}` === recordFocus)?.recordLabel ??
                recordFocus}
            </strong>
          </span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearRecordFocus}>
            Xóa bộ lọc bản ghi
          </button>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải nhật ký…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => setSortAsc((v) => !v)}>
                  Thời gian{sortAsc ? ' ↑' : ' ↓'}
                </button>
              </th>
              <th>Quản trị viên</th>
              <th>Thao tác thực hiện</th>
              <th>Bản ghi</th>
              <th>Chi tiết</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>{formatRelativeVi(r.at)}</td>
                <td>{r.adminName}</td>
                <td>
                  <strong>{r.summary}</strong>
                  <div className="audit-event-key">{r.eventKey}</div>
                </td>
                <td>
                  {r.recordPath ? (
                    <Link to={r.recordPath} className="audit-record-link">
                      {r.recordLabel}
                    </Link>
                  ) : (
                    <strong>{r.recordLabel}</strong>
                  )}
                  <div>
                    <button
                      type="button"
                      className="link-btn"
                      onClick={() => focusRecord(r)}
                    >
                      Lịch sử của bản ghi này
                    </button>
                  </div>
                </td>
                <td>
                  <div className="audit-diff-preview">
                    {r.changes.slice(0, 2).map((c) => (
                      <div key={c.field}>
                        <span className="audit-diff-field">{c.field}</span>:{' '}
                        <span className="audit-diff-from">{c.from}</span>
                        {' → '}
                        <span className="audit-diff-to">{c.to}</span>
                      </div>
                    ))}
                    {r.changes.length > 2 ? (
                      <div className="muted">+{r.changes.length - 2} thay đổi khác</div>
                    ) : null}
                  </div>
                  <button type="button" className="link-btn" onClick={() => setDetail(r)}>
                    Xem chi tiết
                  </button>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty">
                  Không có bản ghi phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} bản ghi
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
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
          </select>
        </label>
      </div>

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="drawer-head">
              <h2>Chi tiết thao tác</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <dl className="drawer-dl">
              <div>
                <dt>Thời gian</dt>
                <dd>{formatRelativeVi(detail.at)}</dd>
              </div>
              <div>
                <dt>Quản trị viên</dt>
                <dd>{detail.adminName}</dd>
              </div>
              <div>
                <dt>Thao tác</dt>
                <dd>
                  {detail.summary}
                  <div className="audit-event-key">{detail.eventKey}</div>
                </dd>
              </div>
              <div>
                <dt>Bản ghi</dt>
                <dd>{detail.recordLabel}</dd>
              </div>
              <div>
                <dt>Yêu cầu</dt>
                <dd>
                  <code className="audit-request-meta">{detail.requestMeta}</code>
                </dd>
              </div>
            </dl>
            <h3 className="audit-diff-title">Thay đổi</h3>
            <ul className="audit-diff-list">
              {detail.changes.map((c) => (
                <li key={c.field}>
                  <strong>{c.field}</strong>
                  <div>
                    <span className="audit-diff-from">{c.from}</span>
                    {' → '}
                    <span className="audit-diff-to">{c.to}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  );
}
