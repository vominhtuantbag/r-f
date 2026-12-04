import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  formatMoneyMinor,
  loadDriverWithdrawals,
  loadRestaurantWithdrawals,
  parseDateEnd,
  parseDateStart,
  PAYOUT_METHOD_LABELS,
  reviewWithdrawal,
  WITHDRAWAL_STATUS_LABELS,
  type PayoutMethod,
  type WithdrawalRequest,
  type WithdrawalStatus,
} from '../data/financeOpsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Kind = 'driver' | 'restaurant';
type Tab = 'all' | WithdrawalStatus;
type SortKey = 'amount' | 'requested' | null;

interface Props {
  kind: Kind;
}

export function WithdrawalsListPage({ kind }: Props) {
  const navigate = useNavigate();
  const [rows, setRows] = useState<WithdrawalRequest[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [method, setMethod] = useState<PayoutMethod | 'any'>('any');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('requested');
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [review, setReview] = useState<WithdrawalRequest | null>(null);
  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('manual');
  const [payoutRef, setPayoutRef] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const title = kind === 'driver' ? 'Tài xế rút tiền' : 'Quán rút tiền';
  const searchPh =
    kind === 'driver'
      ? 'Tìm mã yêu cầu # hoặc tài xế'
      : 'Tìm mã yêu cầu # hoặc quán ăn';
  const partyCol = kind === 'driver' ? 'Tài xế' : 'Quán ăn';

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(
        kind === 'driver' ? await loadDriverWithdrawals() : await loadRestaurantWithdrawals(),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được yêu cầu rút tiền');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, [kind]);

  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((r) => r.status === 'pending').length,
      paid: rows.filter((r) => r.status === 'paid').length,
      rejected: rows.filter((r) => r.status === 'rejected').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromTs = parseDateStart(from);
    const toTs = parseDateEnd(to);
    let list = rows.filter((r) => {
      if (tab !== 'all' && r.status !== tab) return false;
      if (method !== 'any' && r.payoutMethod !== method) return false;
      const ts = new Date(r.requestedAt).getTime();
      if (fromTs != null && ts < fromTs) return false;
      if (toTs != null && ts > toTs) return false;
      if (!needle) return true;
      return `${r.requestNo} ${r.partyName} ${r.partyPhone ?? ''}`
        .toLowerCase()
        .includes(needle.replace(/^#/, ''));
    });
    if (sortKey === 'amount') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.amountMinor - b.amountMinor : b.amountMinor - a.amountMinor,
      );
    } else if (sortKey === 'requested') {
      list = [...list].sort((a, b) => {
        const diff =
          new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
        return sortAsc ? diff : -diff;
      });
    }
    return list;
  }, [rows, tab, q, method, from, to, sortKey, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  }

  function exportCsv() {
    downloadCsv(
      `${kind === 'driver' ? 'tai-xe' : 'quan'}-rut-tien-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã yêu cầu',
        partyCol,
        'Số điện thoại',
        'Số tiền',
        'Hình thức chi trả',
        'Trạng thái',
        'Thời gian yêu cầu',
      ],
      filtered.map((r) => [
        `#${r.requestNo}`,
        r.partyName,
        r.partyPhone ?? '',
        String(r.amountMinor),
        r.payoutMethod ? PAYOUT_METHOD_LABELS[r.payoutMethod] : '',
        WITHDRAWAL_STATUS_LABELS[r.status],
        r.requestedAt,
      ]),
    );
  }

  function openReview(row: WithdrawalRequest) {
    setReview(row);
    setPayoutMethod(row.payoutMethod || 'manual');
    setPayoutRef(row.payoutRef ?? '');
    setRejectReason(row.rejectReason ?? '');
    setMenuId(null);
  }

  async function onApprove(e: FormEvent) {
    e.preventDefault();
    if (!review) return;
    setSaving(true);
    setError(null);
    try {
      await reviewWithdrawal(kind, review.id, 'paid', {
        payoutMethod,
        payoutRef,
      });
      window.alert('Đã duyệt và ghi nhận chi trả thành công.');
      setReview(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không duyệt được yêu cầu');
    } finally {
      setSaving(false);
    }
  }

  async function onReject() {
    if (!review) return;
    setSaving(true);
    setError(null);
    try {
      await reviewWithdrawal(kind, review.id, 'rejected', { rejectReason });
      window.alert('Đã từ chối yêu cầu rút tiền.');
      setReview(null);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không từ chối được yêu cầu');
    } finally {
      setSaving(false);
    }
  }

  function statusBadge(status: WithdrawalStatus): string {
    if (status === 'pending') return 'badge badge-warn';
    if (status === 'paid') return 'badge badge-success';
    return 'badge badge-danger';
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          {title} <span className="count-badge">{rows.length}</span>
        </h1>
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
            { id: 'pending' as const, label: 'Chờ duyệt', count: counts.pending },
            { id: 'paid' as const, label: 'Đã chi', count: counts.paid },
            { id: 'rejected' as const, label: 'Từ chối', count: counts.rejected },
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

      <div className="filter-bar filter-bar-dates">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={searchPh}
        />
        <select
          value={method}
          onChange={(e) => {
            setMethod(e.target.value as PayoutMethod | 'any');
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="any">Mọi hình thức chi trả</option>
          <option value="bank">Chuyển khoản ngân hàng</option>
          <option value="manual">Thủ công</option>
          <option value="wallet">Ví nội bộ</option>
          <option value="">Chưa chọn</option>
        </select>
        <div className="date-range">
          <span className="date-range-label">Ngày yêu cầu</span>
          <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="Từ ngày" />
          <span className="date-range-sep">–</span>
          <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Đến ngày" />
        </div>
      </div>

      {loading ? <p className="muted">Đang tải yêu cầu rút tiền…</p> : null}
      {error && !review ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Yêu cầu</th>
              <th>{partyCol}</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('amount')}>
                  Số tiền{sortKey === 'amount' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Hình thức chi trả</th>
              <th>Trạng thái</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('requested')}>
                  Thời gian yêu cầu{sortKey === 'requested' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>#{r.requestNo}</strong>
                </td>
                <td>
                  <strong>{r.partyName}</strong>
                  {r.partyPhone ? (
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {r.partyPhone}
                    </div>
                  ) : null}
                </td>
                <td>{formatMoneyMinor(r.amountMinor, r.currencyCode)}</td>
                <td>
                  {r.payoutMethod ? PAYOUT_METHOD_LABELS[r.payoutMethod] : '—'}
                </td>
                <td>
                  <span className={statusBadge(r.status)}>
                    {WITHDRAWAL_STATUS_LABELS[r.status]}
                  </span>
                </td>
                <td>{formatRelativeVi(r.requestedAt)}</td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === r.id}
                    onOpenChange={(open) => setMenuId(open ? r.id : null)}
                  >
                    <button type="button" role="menuitem" onClick={() => openReview(r)}>
                      Duyệt / Xử lý yêu cầu
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(
                          kind === 'driver'
                            ? `/drivers/edit/${r.partyId}`
                            : `/restaurants/edit/${r.partyId}`,
                        );
                      }}
                    >
                      {kind === 'driver' ? 'Xem hồ sơ tài xế' : 'Xem hồ sơ quán ăn'}
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có yêu cầu rút tiền phù hợp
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

      {review ? (
        <div className="drawer-backdrop" onClick={() => setReview(null)} role="presentation">
          <div
            className="drawer-panel"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="drawer-head">
              <h2>Xử lý yêu cầu #{review.requestNo}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setReview(null)}>
                Đóng
              </button>
            </div>
            <dl className="drawer-dl">
              <div>
                <dt>{partyCol}</dt>
                <dd>{review.partyName}</dd>
              </div>
              <div>
                <dt>Số tiền</dt>
                <dd>{formatMoneyMinor(review.amountMinor, review.currencyCode)}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{WITHDRAWAL_STATUS_LABELS[review.status]}</dd>
              </div>
            </dl>

            {review.status === 'pending' ? (
              <form onSubmit={(e) => void onApprove(e)} style={{ marginTop: '1rem' }}>
                <div className="field">
                  <label htmlFor="wd-method">Hình thức chi trả</label>
                  <select
                    id="wd-method"
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                  >
                    <option value="manual">Thủ công</option>
                    <option value="bank">Chuyển khoản ngân hàng</option>
                    <option value="wallet">Ví nội bộ</option>
                  </select>
                </div>
                <div className="field" style={{ marginTop: '0.75rem' }}>
                  <label htmlFor="wd-ref">Mã tham chiếu chi trả</label>
                  <input
                    id="wd-ref"
                    value={payoutRef}
                    onChange={(e) => setPayoutRef(e.target.value)}
                    placeholder="Ví dụ: PAY-2026-001"
                  />
                </div>
                <div className="field" style={{ marginTop: '0.75rem' }}>
                  <label htmlFor="wd-reject">Lý do từ chối (nếu từ chối)</label>
                  <textarea
                    id="wd-reject"
                    rows={3}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Nhập lý do nếu từ chối yêu cầu"
                  />
                </div>
                {error ? <p className="error-text">{error}</p> : null}
                <div className="form-footer" style={{ marginTop: '1rem' }}>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={saving}
                    onClick={() => void onReject()}
                  >
                    Từ chối
                  </button>
                  <button type="submit" className="btn" disabled={saving}>
                    {saving ? 'Đang xử lý…' : 'Duyệt & chi trả'}
                  </button>
                </div>
              </form>
            ) : (
              <p className="muted" style={{ marginTop: '1rem' }}>
                Yêu cầu này đã được xử lý
                {review.payoutRef ? ` · Mã tham chiếu: ${review.payoutRef}` : ''}
                {review.rejectReason ? ` · Lý do: ${review.rejectReason}` : ''}.
              </p>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function DriverWithdrawalsPage() {
  return <WithdrawalsListPage kind="driver" />;
}

export function RestaurantWithdrawalsPage() {
  return <WithdrawalsListPage kind="restaurant" />;
}
