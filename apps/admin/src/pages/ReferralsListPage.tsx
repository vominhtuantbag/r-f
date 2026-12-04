import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  formatRewardMoney,
  loadReferrals,
  loadReferralSettings,
  parseDateEnd,
  parseDateStart,
  REFERRAL_STATUS_LABELS,
  type AdminReferral,
  type ReferralRecordStatus,
  type ReferralSettings,
} from '../data/referralsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Tab = 'all' | ReferralRecordStatus;

export function ReferralsListPage() {
  const [rows, setRows] = useState<AdminReferral[]>([]);
  const [settings, setSettings] = useState<ReferralSettings | null>(null);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [joinedFrom, setJoinedFrom] = useState('');
  const [joinedTo, setJoinedTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [list, cfg] = await Promise.all([loadReferrals(), loadReferralSettings()]);
      setRows(list);
      setSettings(cfg);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách giới thiệu');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromTs = parseDateStart(joinedFrom);
    const toTs = parseDateEnd(joinedTo);
    return rows.filter((r) => {
      if (tab !== 'all' && r.status !== tab) return false;
      const joined = new Date(r.joinedAt).getTime();
      if (fromTs != null && joined < fromTs) return false;
      if (toTs != null && joined > toTs) return false;
      if (!needle) return true;
      return `${r.code} ${r.inviterName} ${r.inviteeName} ${r.inviterPhone ?? ''} ${r.inviteePhone ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [rows, tab, q, joinedFrom, joinedTo]);

  const rewardedCount = rows.filter((r) => r.status === 'rewarded').length;
  const pendingCount = rows.filter((r) => r.status === 'pending_first').length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `gioi-thieu-ban-be-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã giới thiệu',
        'Người giới thiệu',
        'Người được mời',
        'Thưởng ví',
        'Trạng thái',
        'Ngày tham gia',
        'Thị trường',
      ],
      filtered.map((r) => [
        r.code,
        r.inviterName,
        r.inviteeName,
        formatRewardMoney(r.rewardMinor, r.currencyCode),
        REFERRAL_STATUS_LABELS[r.status],
        r.joinedAt,
        r.marketName,
      ]),
    );
  }

  const enabled = settings?.enabled ?? false;

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Giới thiệu bạn bè <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            {enabled
              ? 'Chương trình giới thiệu đang hoạt động. Khách hàng mời bạn bè bằng mã cá nhân để nhận thưởng vào ví.'
              : 'Chương trình giới thiệu đang tắt. Bật chương trình và thiết lập mức thưởng tại Cài đặt → Giới thiệu bạn bè.'}
          </p>
        </div>
        <div className="ops-actions">
          <Link to="/settings/referrals" className="btn btn-ghost">
            Cài đặt giới thiệu
          </Link>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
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
          className={`status-pill${tab === 'rewarded' ? ' active' : ''}`}
          onClick={() => {
            setTab('rewarded');
            setPage(1);
          }}
        >
          Đã nhận thưởng <span className="n">{rewardedCount}</span>
        </button>
        <button
          type="button"
          className={`status-pill${tab === 'pending_first' ? ' active' : ''}`}
          onClick={() => {
            setTab('pending_first');
            setPage(1);
          }}
        >
          Chờ hoàn thành chuyến đầu <span className="n">{pendingCount}</span>
        </button>
      </div>

      <div className="filter-bar filter-bar-dates">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo mã giới thiệu hoặc khách hàng"
        />
        <div className="date-range">
          <span className="date-range-label">Ngày tham gia</span>
          <input
            type="date"
            value={joinedFrom}
            onChange={(e) => {
              setJoinedFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Từ ngày"
          />
          <span className="date-range-sep">–</span>
          <input
            type="date"
            value={joinedTo}
            onChange={(e) => {
              setJoinedTo(e.target.value);
              setPage(1);
            }}
            aria-label="Đến ngày"
          />
        </div>
      </div>

      {loading ? <p className="muted">Đang tải danh sách giới thiệu…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {!loading && rows.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon" aria-hidden>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <line x1="19" y1="8" x2="19" y2="14" />
              <line x1="22" y1="11" x2="16" y2="11" />
            </svg>
          </div>
          <h2>Chưa có lượt giới thiệu nào</h2>
          <p>
            Khách hàng có thể xem mã giới thiệu của mình tại mục Mời bạn bè trên ứng dụng.
          </p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Mã giới thiệu</th>
                  <th>Người giới thiệu</th>
                  <th>Người được mời</th>
                  <th>Thưởng ví</th>
                  <th>Trạng thái</th>
                  <th>Ngày tham gia</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.code}</strong>
                    </td>
                    <td>
                      {r.inviterName}
                      {r.inviterPhone ? (
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {r.inviterPhone}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      {r.inviteeName}
                      {r.inviteePhone ? (
                        <div className="muted" style={{ fontSize: '0.78rem' }}>
                          {r.inviteePhone}
                        </div>
                      ) : null}
                    </td>
                    <td>{formatRewardMoney(r.rewardMinor, r.currencyCode)}</td>
                    <td>
                      <span
                        className={`badge badge-${
                          r.status === 'rewarded'
                            ? 'success'
                            : r.status === 'pending_first'
                              ? 'warn'
                              : 'muted'
                        }`}
                      >
                        {REFERRAL_STATUS_LABELS[r.status]}
                      </span>
                    </td>
                    <td>{formatRelativeVi(r.joinedAt)}</td>
                  </tr>
                ))}
                {!loading && pageRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="empty">
                      Không có lượt giới thiệu phù hợp bộ lọc
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <div>
              Hiển thị {filtered.length === 0 ? 0 : start + 1}–
              {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} lượt
              giới thiệu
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
    </div>
  );
}
