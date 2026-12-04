import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  AUDIENCE_LABELS,
  deleteCampaign,
  formatScheduleSummary,
  loadCampaigns,
  parseDateEnd,
  parseDateStart,
  setCampaignStatus,
  STATUS_LABELS,
  type AdminCampaign,
  type CampaignAudience,
  type CampaignStatus,
} from '../data/campaignsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Tab = 'all' | CampaignStatus;
type AudienceFilter = '__any__' | CampaignAudience;

export function CampaignsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminCampaign[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [audience, setAudience] = useState<AudienceFilter>('__any__');
  const [sentFrom, setSentFrom] = useState('');
  const [sentTo, setSentTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadCampaigns());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được chiến dịch thông báo');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromTs = parseDateStart(sentFrom);
    const toTs = parseDateEnd(sentTo);
    return rows.filter((c) => {
      if (tab !== 'all' && c.status !== tab) return false;
      if (audience !== '__any__' && c.audience !== audience) return false;
      const when = c.sendAt ? new Date(c.sendAt).getTime() : new Date(c.createdAt).getTime();
      if (fromTs != null && when < fromTs) return false;
      if (toTs != null && when > toTs) return false;
      if (!needle) return true;
      return `${c.title} ${c.message}`.toLowerCase().includes(needle);
    });
  }, [rows, tab, q, audience, sentFrom, sentTo]);

  const counts = {
    sent: rows.filter((c) => c.status === 'sent').length,
    scheduled: rows.filter((c) => c.status === 'scheduled').length,
    draft: rows.filter((c) => c.status === 'draft').length,
  };
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `chien-dich-thong-bao-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Tiêu đề', 'Nội dung', 'Đối tượng', 'Thị trường', 'Lịch trình', 'Trạng thái', 'Thời gian'],
      filtered.map((c) => [
        c.title,
        c.message,
        AUDIENCE_LABELS[c.audience],
        c.marketLabel,
        formatScheduleSummary(c),
        STATUS_LABELS[c.status],
        c.sendAt ?? c.createdAt,
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Chiến dịch thông báo <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Gửi một thông báo đẩy đến khách hàng, tài xế hoặc đối tác quán ăn — gửi ngay hoặc theo
            lịch đặt trước.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/campaigns/add" className="btn">
            + Thêm chiến dịch
          </Link>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        {(
          [
            { id: 'all' as const, label: 'Tất cả', count: rows.length },
            { id: 'sent' as const, label: 'Đã gửi', count: counts.sent },
            { id: 'scheduled' as const, label: 'Đã lên lịch', count: counts.scheduled },
            { id: 'draft' as const, label: 'Bản nháp', count: counts.draft },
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
          placeholder="Tìm theo tiêu đề hoặc nội dung"
        />
        <select
          value={audience}
          onChange={(e) => {
            setAudience(e.target.value as AudienceFilter);
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="__any__">Tất cả đối tượng</option>
          <option value="all">Tất cả (mọi app)</option>
          <option value="riders">Khách hàng</option>
          <option value="drivers">Tài xế</option>
          <option value="restaurants">Đối tác quán ăn</option>
        </select>
        <div className="date-range">
          <span className="date-range-label">Ngày gửi</span>
          <input
            type="date"
            value={sentFrom}
            onChange={(e) => {
              setSentFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Từ ngày"
          />
          <span className="date-range-sep">–</span>
          <input
            type="date"
            value={sentTo}
            onChange={(e) => {
              setSentTo(e.target.value);
              setPage(1);
            }}
            aria-label="Đến ngày"
          />
        </div>
      </div>

      {loading ? <p className="muted">Đang tải chiến dịch thông báo…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {!loading && rows.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon" aria-hidden>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M3 11v2a1 1 0 0 0 1 1h1l2 5h2l-1-5h3l7 3V5l-7 3H4a1 1 0 0 0-1 1z" />
              <path d="M15 9.5a3.5 3.5 0 0 1 0 5" />
              <path d="M17.5 7.5a6 6 0 0 1 0 9" />
            </svg>
          </div>
          <h2>Chưa có chiến dịch nào</h2>
          <p>
            Thông báo chương trình ưu đãi, khu vực mới hoặc cập nhật ứng dụng qua thông báo đẩy đến
            những người dùng đủ điều kiện.
          </p>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Tiêu đề & nội dung</th>
                  <th>Đối tượng</th>
                  <th>Thị trường</th>
                  <th>Lịch trình</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th className="col-actions" aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.title}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {c.message || '—'}
                      </div>
                    </td>
                    <td>{AUDIENCE_LABELS[c.audience]}</td>
                    <td>{c.marketLabel}</td>
                    <td>{formatScheduleSummary(c)}</td>
                    <td>
                      <span
                        className={`badge badge-${
                          c.status === 'sent'
                            ? 'success'
                            : c.status === 'scheduled'
                              ? 'warn'
                              : 'muted'
                        }`}
                      >
                        {STATUS_LABELS[c.status]}
                      </span>
                    </td>
                    <td>{formatRelativeVi(c.sendAt ?? c.createdAt)}</td>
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
                            navigate(`/campaigns/edit/${c.id}`);
                          }}
                        >
                          Chỉnh sửa
                        </button>
                        {c.status !== 'sent' ? (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenuId(null);
                              void setCampaignStatus(c.id, 'sent').then(refresh);
                            }}
                          >
                            Đánh dấu đã gửi
                          </button>
                        ) : null}
                        <button
                          type="button"
                          role="menuitem"
                          className="is-danger"
                          onClick={() => {
                            setMenuId(null);
                            if (!window.confirm(`Xóa chiến dịch «${c.title}»?`)) return;
                            void deleteCampaign(c.id).then(refresh);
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
                    <td colSpan={7} className="empty">
                      Không có chiến dịch phù hợp bộ lọc
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <div>
              Hiển thị {filtered.length === 0 ? 0 : start + 1}–
              {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} chiến
              dịch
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
