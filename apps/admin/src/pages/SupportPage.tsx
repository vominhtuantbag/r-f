import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  CANNED_BODY_MAX,
  deleteCannedReply,
  deleteSupportAgent,
  formatRefundLimit,
  getTicket,
  loadCannedReplies,
  loadResponseTargets,
  loadSupportAgents,
  loadTickets,
  resolveTicket,
  saveCannedReply,
  saveResponseTargets,
  shortInitials,
  subscribeSupportInbox,
  ticketTopicLabel,
  TICKET_STATUS_LABELS,
  AGENT_ROLE_LABELS,
  type CannedReply,
  type SupportAgent,
  type SupportTicket,
  type TicketStatus,
} from '../data/supportApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Mode = 'tickets' | 'replies' | 'agents';
type TicketTab = 'all' | TicketStatus;

export function SupportPage() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const mode: Mode =
    tabParam === 'replies' ? 'replies' : tabParam === 'agents' ? 'agents' : 'tickets';

  function setMode(next: Mode) {
    const n = new URLSearchParams(params);
    if (next === 'tickets') n.delete('tab');
    else n.set('tab', next);
    setParams(n, { replace: true });
  }

  return (
    <div>
      <div className="status-pills status-pills-underline" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className={`status-pill${mode === 'tickets' ? ' active' : ''}`}
          onClick={() => setMode('tickets')}
        >
          Ticket
        </button>
        <button
          type="button"
          className={`status-pill${mode === 'replies' ? ' active' : ''}`}
          onClick={() => setMode('replies')}
        >
          Câu trả lời mẫu
        </button>
        <button
          type="button"
          className={`status-pill${mode === 'agents' ? ' active' : ''}`}
          onClick={() => setMode('agents')}
        >
          Nhân viên hỗ trợ
        </button>
      </div>
      {mode === 'tickets' ? <TicketsPanel /> : null}
      {mode === 'replies' ? <RepliesPanel /> : null}
      {mode === 'agents' ? <AgentsPanel /> : null}
    </div>
  );
}

/* ═══════════════ Tickets ═══════════════ */

function TicketsPanel() {
  const [rows, setRows] = useState<SupportTicket[]>([]);
  const [tab, setTab] = useState<TicketTab>('all');
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<'activity' | 'opened' | null>('activity');
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [detail, setDetail] = useState<SupportTicket | null>(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [firstReply, setFirstReply] = useState(15);
  const [resolveHours, setResolveHours] = useState(24);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadTickets());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ticket');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    return subscribeSupportInbox(() => {
      void refresh();
    });
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      waiting_us: rows.filter((r) => r.status === 'waiting_us').length,
      in_progress: rows.filter((r) => r.status === 'in_progress').length,
      escalated: rows.filter((r) => r.status === 'escalated').length,
      resolved: rows.filter((r) => r.status === 'resolved').length,
      waiting_rider: rows.filter((r) => r.status === 'waiting_rider').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (tab !== 'all' && r.status !== tab) return false;
      if (overdueOnly && !r.overdueFirstReply) return false;
      if (!needle) return true;
      return `${r.code} ${r.subject} ${r.riderName} ${ticketTopicLabel(r)}`
        .toLowerCase()
        .includes(needle);
    });
    if (sortKey === 'activity') {
      list = [...list].sort((a, b) => {
        const d =
          new Date(a.lastActivityAt).getTime() - new Date(b.lastActivityAt).getTime();
        return sortAsc ? d : -d;
      });
    } else if (sortKey === 'opened') {
      list = [...list].sort((a, b) => {
        const d = new Date(a.openedAt).getTime() - new Date(b.openedAt).getTime();
        return sortAsc ? d : -d;
      });
    }
    return list;
  }, [rows, tab, q, overdueOnly, sortKey, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `ticket-ho-tro-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã ticket',
        'Chủ đề',
        'Khách hàng',
        'Trạng thái',
        'Nhân viên',
        'Hoạt động gần nhất',
        'Thời điểm mở',
      ],
      filtered.map((r) => [
        r.code,
        ticketTopicLabel(r),
        r.riderName,
        TICKET_STATUS_LABELS[r.status],
        r.agentName ?? '',
        r.lastActivityAt,
        r.openedAt,
      ]),
    );
  }

  async function openTargets() {
    const t = await loadResponseTargets();
    setFirstReply(t.firstReplyMinutes);
    setResolveHours(t.resolveHours);
    setTargetsOpen(true);
  }

  async function saveTargets(e: FormEvent) {
    e.preventDefault();
    try {
      await saveResponseTargets({
        firstReplyMinutes: firstReply,
        resolveHours,
      });
      window.alert('Đã lưu mục tiêu phản hồi.');
      setTargetsOpen(false);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không lưu được');
    }
  }

  function statusBadge(status: TicketStatus): string {
    if (status === 'resolved') return 'badge badge-success';
    if (status === 'escalated' || status === 'new') return 'badge badge-warn';
    if (status === 'assigned' || status === 'in_progress') return 'badge badge-info';
    return 'badge badge-warn';
  }

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Yêu cầu hỗ trợ (Ticket) <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Mọi ticket khách hàng mở trên ứng dụng. Nhân viên phản hồi chat trực tiếp từ bàn hỗ trợ;
            các ticket chuyển cấp là phần bạn cần xử lý.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void openTargets()}>
            Mục tiêu phản hồi
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        {(
          [
            { id: 'all' as const, label: 'Tất cả', count: counts.all },
            { id: 'waiting_us' as const, label: 'Chờ ta phản hồi', count: counts.waiting_us },
            { id: 'in_progress' as const, label: 'Đang xử lý', count: counts.in_progress },
            { id: 'escalated' as const, label: 'Chuyển cấp', count: counts.escalated },
            { id: 'resolved' as const, label: 'Đã giải quyết', count: counts.resolved },
            {
              id: 'waiting_rider' as const,
              label: 'Chờ khách phản hồi',
              count: counts.waiting_rider,
            },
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
          placeholder="Tìm mã ticket, chủ đề hoặc khách hàng"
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
        <div className="filter-bar">
          <label className="check-inline">
            <input
              type="checkbox"
              checked={overdueOnly}
              onChange={(e) => {
                setOverdueOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>Chỉ hiện quá hạn phản hồi đầu</span>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải ticket…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Mã ticket</th>
              <th>Khách hàng</th>
              <th>Trạng thái</th>
              <th>Nhân viên phụ trách</th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'activity') setSortAsc((v) => !v);
                    else {
                      setSortKey('activity');
                      setSortAsc(false);
                    }
                  }}
                >
                  Hoạt động gần nhất{sortKey === 'activity' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'opened') setSortAsc((v) => !v);
                    else {
                      setSortKey('opened');
                      setSortAsc(false);
                    }
                  }}
                >
                  Thời điểm mở{sortKey === 'opened' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id} className={r.overdueFirstReply ? 'row-overdue' : undefined}>
                <td>
                  <strong>{r.code}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {ticketTopicLabel(r)}
                  </div>
                </td>
                <td>
                  {r.riderName}
                  {r.riderPhone ? (
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {r.riderPhone}
                    </div>
                  ) : null}
                </td>
                <td>
                  <span className={statusBadge(r.status)}>{TICKET_STATUS_LABELS[r.status]}</span>
                  {r.overdueFirstReply ? (
                    <div>
                      <span className="sla-badge">Quá hạn phản hồi đầu</span>
                    </div>
                  ) : null}
                </td>
                <td>{r.agentName ?? '—'}</td>
                <td>{formatRelativeVi(r.lastActivityAt)}</td>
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
                        void getTicket(r.id).then((t) => setDetail(t));
                      }}
                    >
                      Mở ticket
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có ticket phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} ticket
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

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="drawer-head">
              <h2>{detail.code}</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <p className="muted">{ticketTopicLabel(detail)} · {detail.subject}</p>
            <dl className="drawer-dl">
              <div>
                <dt>Khách hàng</dt>
                <dd>
                  {detail.riderName}
                  {detail.riderPhone ? ` · ${detail.riderPhone}` : ''}
                </dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{TICKET_STATUS_LABELS[detail.status]}</dd>
              </div>
              <div>
                <dt>Nhân viên</dt>
                <dd>{detail.agentName ?? '—'}</dd>
              </div>
            </dl>
            <div className="ticket-thread">
              {detail.messages.map((m) => (
                <div
                  key={m.id}
                  className={`ticket-bubble${m.from === 'agent' ? ' is-agent' : ''}`}
                >
                  <div className="ticket-bubble-meta">
                    {m.from === 'agent' ? 'Nhân viên' : 'Khách hàng'} ·{' '}
                    {formatRelativeVi(m.at)}
                  </div>
                  <div>{m.body}</div>
                </div>
              ))}
            </div>
            {detail.status !== 'resolved' ? (
              <div className="form-footer">
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    void resolveTicket(detail.id).then(() => {
                      window.alert('Đã đánh dấu ticket là đã giải quyết.');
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

      {targetsOpen ? (
        <div className="drawer-backdrop" onClick={() => setTargetsOpen(false)} role="presentation">
          <div className="drawer-panel" onClick={(e) => e.stopPropagation()} role="dialog">
            <div className="drawer-head">
              <h2>Mục tiêu phản hồi</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setTargetsOpen(false)}>
                Đóng
              </button>
            </div>
            <form onSubmit={(e) => void saveTargets(e)}>
              <div className="field">
                <label htmlFor="sla-first">Phản hồi đầu (phút) *</label>
                <input
                  id="sla-first"
                  type="number"
                  min={1}
                  value={firstReply}
                  onChange={(e) => setFirstReply(Number(e.target.value) || 1)}
                  required
                />
              </div>
              <div className="field" style={{ marginTop: '0.75rem' }}>
                <label htmlFor="sla-resolve">Giải quyết (giờ) *</label>
                <input
                  id="sla-resolve"
                  type="number"
                  min={1}
                  value={resolveHours}
                  onChange={(e) => setResolveHours(Number(e.target.value) || 1)}
                  required
                />
              </div>
              <div className="form-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setTargetsOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn">
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ═══════════════ Canned replies ═══════════════ */

function RepliesPanel() {
  const [rows, setRows] = useState<CannedReply[]>([]);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [showInBox, setShowInBox] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      setRows(await loadCannedReplies());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function openAdd() {
    setEditId(null);
    setTitle('');
    setBody('');
    setShowInBox(true);
    setError(null);
    setOpen(true);
  }

  function openEdit(row: CannedReply) {
    setEditId(row.id);
    setTitle(row.title);
    setBody(row.body);
    setShowInBox(row.showInReplyBox);
    setError(null);
    setMenuId(null);
    setOpen(true);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveCannedReply({ title, body, showInReplyBox: showInBox }, editId);
      window.alert(editId ? 'Đã cập nhật câu trả lời mẫu.' : 'Đã thêm câu trả lời mẫu.');
      setOpen(false);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Câu trả lời mẫu <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="ops-subtitle">
            Các câu trả lời lưu sẵn để nhân viên và quản trị viên chèn nhanh vào phản hồi ticket rồi
            chỉnh sửa trước khi gửi. Biến {'{name}'} sẽ thay bằng tên khách hàng và {'{ticket}'} là
            mã ticket.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn" onClick={openAdd}>
            + Thêm câu trả lời mẫu
          </button>
        </div>
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}

      {!loading && rows.length === 0 ? (
        <div className="empty-state-card">
          <div className="empty-state-icon" aria-hidden>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              <path d="M8 10h8M8 14h5" />
            </svg>
          </div>
          <h2>Chưa có câu trả lời mẫu nào</h2>
          <p>
            Thêm các câu trả lời đội ngũ thường dùng nhất, ví dụ quy trình hoàn tiền hoặc cách báo
            mất đồ.
          </p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Tiêu đề</th>
                <th>Nội dung</th>
                <th>Hiển thị trong ô trả lời</th>
                <th className="col-actions" aria-label="Thao tác" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <strong>{r.title}</strong>
                  </td>
                  <td>
                    <span className="muted" style={{ fontSize: '0.86rem' }}>
                      {r.body.slice(0, 120)}
                      {r.body.length > 120 ? '…' : ''}
                    </span>
                  </td>
                  <td>{r.showInReplyBox ? 'Có' : 'Không'}</td>
                  <td className="col-actions">
                    <RowActionMenu
                      open={menuId === r.id}
                      onOpenChange={(o) => setMenuId(o ? r.id : null)}
                    >
                      <button type="button" role="menuitem" onClick={() => openEdit(r)}>
                        Chỉnh sửa
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setMenuId(null);
                          if (!window.confirm(`Xóa «${r.title}»?`)) return;
                          void deleteCannedReply(r.id).then(refresh);
                        }}
                      >
                        Xóa
                      </button>
                    </RowActionMenu>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {open ? (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal support-modal" onClick={(e) => e.stopPropagation()}>
            <div className="support-modal-head">
              <div className="support-modal-icon" aria-hidden>
                ✎
              </div>
              <h3>{editId ? 'Chỉnh sửa câu trả lời mẫu' : 'Thêm câu trả lời mẫu'}</h3>
              <button type="button" className="modal-close" onClick={() => setOpen(false)}>
                ×
              </button>
            </div>
            <form onSubmit={(e) => void onSubmit(e)}>
              <div className="field">
                <label htmlFor="cr-title">Tiêu đề *</label>
                <input
                  id="cr-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Ví dụ: Đang tiến hành hoàn tiền"
                />
              </div>
              <div className="field" style={{ marginTop: '0.85rem' }}>
                <label htmlFor="cr-body">Nội dung trả lời</label>
                <textarea
                  id="cr-body"
                  rows={6}
                  value={body}
                  maxLength={CANNED_BODY_MAX}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Ví dụ: Xin chào {name}, cảm ơn bạn đã liên hệ với Hỏa Tiễn..."
                />
                <p className="field-help" style={{ textAlign: 'right' }}>
                  {body.length.toLocaleString('vi-VN')}/
                  {CANNED_BODY_MAX.toLocaleString('vi-VN')} ký tự
                </p>
              </div>
              <label className="check-inline" style={{ marginTop: '0.5rem' }}>
                <input
                  type="checkbox"
                  checked={showInBox}
                  onChange={(e) => setShowInBox(e.target.checked)}
                />
                <span>Hiển thị trong ô trả lời</span>
              </label>
              {error ? <p className="error-text">{error}</p> : null}
              <div className="form-footer">
                <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
                  Hủy
                </button>
                <button type="submit" className="btn" disabled={saving}>
                  {saving ? 'Đang lưu…' : editId ? 'Lưu' : 'Thêm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ═══════════════ Agents ═══════════════ */

function AgentsPanel() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<SupportAgent[]>([]);
  const [tab, setTab] = useState<'all' | 'active'>('all');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    setLoading(true);
    try {
      setRows(await loadSupportAgents());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((a) => {
      if (tab === 'active' && !a.isActive) return false;
      if (!needle) return true;
      return `${a.name} ${a.email}`.toLowerCase().includes(needle);
    });
  }, [rows, tab, q]);

  const activeCount = rows.filter((a) => a.isActive).length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `nhan-vien-ho-tro-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Họ tên', 'Email', 'Vai trò', 'Hạn mức hoàn tiền', 'Trạng thái'],
      filtered.map((a) => [
        a.name,
        a.email,
        AGENT_ROLE_LABELS[a.role],
        formatRefundLimit(a),
        a.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
      ]),
    );
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Nhân viên hỗ trợ <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/support/agents/add" className="btn">
            + Thêm nhân viên hỗ trợ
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
          placeholder="Tìm theo tên hoặc email"
        />
      </div>

      {loading ? <p className="muted">Đang tải nhân viên hỗ trợ…</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th>Vai trò</th>
              <th>Hạn mức hoàn tiền</th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((a) => (
              <tr key={a.id}>
                <td>
                  <div className="rider-cell">
                    <span className="rider-av rider-av-fallback">{shortInitials(a.name)}</span>
                    <div>
                      <strong>{a.name}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {a.email}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{AGENT_ROLE_LABELS[a.role]}</td>
                <td>{formatRefundLimit(a)}</td>
                <td>
                  <span className={`badge badge-${a.isActive ? 'success' : 'muted'}`}>
                    {a.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                  </span>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === a.id}
                    onOpenChange={(o) => setMenuId(o ? a.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/support/agents/edit/${a.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa nhân viên «${a.name}»?`)) return;
                        void deleteSupportAgent(a.id).then(refresh);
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
                  Không có nhân viên hỗ trợ phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} nhân viên
          hỗ trợ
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
