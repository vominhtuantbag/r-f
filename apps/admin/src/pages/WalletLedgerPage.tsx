import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  computeLedgerTotals,
  formatMoneyMinor,
  formatSignedMoney,
  LEDGER_STATUS_LABELS,
  loadWalletLedger,
  OWNER_ROLE_LABELS,
  parseDateEnd,
  parseDateStart,
  type LedgerStatus,
  type WalletLedgerEntry,
} from '../data/financeOpsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type SortKey = 'amount' | 'date' | null;

export function WalletLedgerPage() {
  const [rows, setRows] = useState<WalletLedgerEntry[]>([]);
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [roleFilter, setRoleFilter] = useState<'all' | 'rider' | 'driver'>('all');
  const [dirFilter, setDirFilter] = useState<'all' | 'credit' | 'debit'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | LedgerStatus>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadWalletLedger());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được sổ cái ví');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const totals = useMemo(() => computeLedgerTotals(rows), [rows]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromTs = parseDateStart(from);
    const toTs = parseDateEnd(to);
    let list = rows.filter((r) => {
      if (roleFilter !== 'all' && r.ownerRole !== roleFilter) return false;
      if (dirFilter !== 'all' && r.direction !== dirFilter) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      const ts = new Date(r.createdAt).getTime();
      if (fromTs != null && ts < fromTs) return false;
      if (toTs != null && ts > toTs) return false;
      if (!needle) return true;
      return `${r.ownerName} ${r.ownerPhone ?? ''} ${r.description} ${r.reference}`
        .toLowerCase()
        .includes(needle);
    });
    if (sortKey === 'amount') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.amountMinor - b.amountMinor : b.amountMinor - a.amountMinor,
      );
    } else if (sortKey === 'date') {
      list = [...list].sort((a, b) => {
        const diff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        return sortAsc ? diff : -diff;
      });
    }
    return list;
  }, [rows, q, roleFilter, dirFilter, statusFilter, from, to, sortKey, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'amount');
    }
  }

  function exportCsv() {
    downloadCsv(
      `so-cai-vi-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Chủ ví',
        'Vai trò',
        'Số điện thoại',
        'Nội dung',
        'Tham chiếu',
        'Số tiền',
        'Tiền tệ',
        'Trạng thái',
        'Thời gian',
      ],
      filtered.map((r) => [
        r.ownerName,
        OWNER_ROLE_LABELS[r.ownerRole],
        r.ownerPhone ?? '',
        r.description,
        r.reference,
        String(r.amountMinor),
        r.currencyCode,
        LEDGER_STATUS_LABELS[r.status],
        r.createdAt,
      ]),
    );
  }

  const creditCards = Object.entries(totals.creditsByCurrency);
  const debitCards = Object.entries(totals.debitsByCurrency);

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Sổ cái ví <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Mọi biến động ví của khách hàng và tài xế: ghi có (cộng vào ví) và ghi nợ (trừ khỏi ví).
            Mỗi số tiền hiển thị theo đơn vị tiền tệ của ví đó.
          </p>
        </div>
        <div className="ops-actions">
          <Link to="/finance/reports" className="btn btn-ghost">
            Báo cáo tài chính
          </Link>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="earn-kpi-row">
        {creditCards.map(([code, amount]) => (
          <div key={`c-${code}`} className="earn-kpi">
            <div className="earn-kpi-label">Tổng ghi có · {code}</div>
            <div className="earn-kpi-value amount-credit">
              {formatMoneyMinor(amount, code)}
            </div>
          </div>
        ))}
        {debitCards.map(([code, amount]) => (
          <div key={`d-${code}`} className="earn-kpi">
            <div className="earn-kpi-label">Tổng ghi nợ · {code}</div>
            <div className="earn-kpi-value amount-debit">
              {formatMoneyMinor(amount, code)}
            </div>
          </div>
        ))}
        {creditCards.length === 0 && debitCards.length === 0 ? (
          <div className="earn-kpi">
            <div className="earn-kpi-label">Tổng hợp</div>
            <div className="earn-kpi-value">—</div>
          </div>
        ) : null}
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm tên, số điện thoại, ghi chú hoặc mã chuyến/đơn #"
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
          <select
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value as typeof roleFilter);
              setPage(1);
            }}
            style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
          >
            <option value="all">Mọi vai trò</option>
            <option value="rider">Khách hàng</option>
            <option value="driver">Tài xế</option>
          </select>
          <select
            value={dirFilter}
            onChange={(e) => {
              setDirFilter(e.target.value as typeof dirFilter);
              setPage(1);
            }}
            style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
          >
            <option value="all">Ghi có & ghi nợ</option>
            <option value="credit">Chỉ ghi có</option>
            <option value="debit">Chỉ ghi nợ</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(1);
            }}
            style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
          >
            <option value="all">Mọi trạng thái</option>
            <option value="completed">Hoàn tất</option>
            <option value="processing">Đang xử lý</option>
            <option value="failed">Thất bại</option>
          </select>
          <div className="date-range">
            <span className="date-range-label">Thời gian</span>
            <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Từ ngày" />
            <span className="date-range-sep">–</span>
            <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Đến ngày" />
          </div>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải sổ cái ví…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Chủ ví</th>
              <th>Nội dung giao dịch</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('amount')}>
                  Số tiền{sortKey === 'amount' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Trạng thái</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('date')}>
                  Thời gian{sortKey === 'date' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.ownerName}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {OWNER_ROLE_LABELS[r.ownerRole]}
                    {r.ownerPhone ? ` · ${r.ownerPhone}` : ''}
                  </div>
                </td>
                <td>
                  <strong>{r.description}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {r.reference}
                  </div>
                </td>
                <td>
                  <strong
                    className={r.direction === 'credit' ? 'amount-credit' : 'amount-debit'}
                  >
                    {formatSignedMoney(
                      r.direction === 'credit'
                        ? Math.abs(r.amountMinor)
                        : -Math.abs(r.amountMinor),
                      r.currencyCode,
                    )}
                  </strong>
                </td>
                <td>
                  <span
                    className={`badge badge-${
                      r.status === 'completed'
                        ? 'success'
                        : r.status === 'processing'
                          ? 'warn'
                          : 'danger'
                    }`}
                  >
                    {LEDGER_STATUS_LABELS[r.status]}
                  </span>
                </td>
                <td>{formatRelativeVi(r.createdAt)}</td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty">
                  Không có giao dịch phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} giao dịch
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
