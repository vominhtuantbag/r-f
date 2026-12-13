import { useEffect, useMemo, useState } from 'react';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  MEMBERSHIP_STATUS_LABEL,
  MEMBERSHIP_TIER_LABEL,
  approveMembershipRequest,
  loadPartnerMemberships,
  rejectMembershipRequest,
  updatePartnerMembership,
  type MembershipStatus,
  type MembershipTier,
  type PartnerMembershipRow,
} from '../data/partnerMembershipApi';
import './ops/ops-shared.css';

type Tab = 'all' | 'pending' | 'active' | 'expired';

function formatDateVi(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN');
}

function formatVnd(n: number): string {
  return `${Math.round(n).toLocaleString('vi-VN')}đ`;
}

function statusTone(status: MembershipStatus): string {
  switch (status) {
    case 'active':
      return 'success';
    case 'pending_approval':
      return 'warn';
    case 'expired':
      return 'muted';
    case 'rejected':
      return 'danger';
    default:
      return 'muted';
  }
}

export function PartnerMembershipsPage() {
  const [rows, setRows] = useState<PartnerMembershipRow[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<PartnerMembershipRow | null>(null);
  const [editTier, setEditTier] = useState<MembershipTier>('co_ban');
  const [editStatus, setEditStatus] = useState<MembershipStatus>('active');
  const [editRegistered, setEditRegistered] = useState('');
  const [editExpires, setEditExpires] = useState('');
  const [editReissue, setEditReissue] = useState(false);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadPartnerMemberships());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách gói');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`admin-membership-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'partner_membership_requests' },
        () => void refresh(),
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, []);

  const counts = useMemo(
    () => ({
      all: rows.length,
      pending: rows.filter((r) => r.status === 'pending_approval').length,
      active: rows.filter((r) => r.status === 'active').length,
      expired: rows.filter((r) => r.status === 'expired').length,
    }),
    [rows],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (tab === 'pending' && r.status !== 'pending_approval') return false;
      if (tab === 'active' && r.status !== 'active') return false;
      if (tab === 'expired' && r.status !== 'expired') return false;
      if (!needle) return true;
      return `${r.restaurantName} ${r.ownerName} ${r.ownerPhone ?? ''} ${r.ownerEmail ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
  }, [q, rows, tab]);

  const openEdit = (row: PartnerMembershipRow) => {
    setEditRow(row);
    setEditTier(row.tier === 'mac_dinh' ? 'co_ban' : row.tier);
    setEditStatus(row.status === 'pending_approval' ? 'active' : row.status);
    setEditRegistered(
      row.registeredAt ? row.registeredAt.slice(0, 10) : new Date().toISOString().slice(0, 10),
    );
    setEditExpires(
      row.expiresAt
        ? row.expiresAt.slice(0, 10)
        : new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
    );
    setEditReissue(false);
    setMenuId(null);
  };

  const onApprove = async (row: PartnerMembershipRow) => {
    if (!row.pendingRequestId) {
      window.alert('Không có yêu cầu chờ duyệt cho quán này.');
      return;
    }
    setMenuId(null);
    const voucher =
      row.pendingPriceMinor ??
      (row.tier === 'cao_cap' ? 150000 : row.tier === 'tieu_chuan' ? 100000 : 50000);
    if (
      !window.confirm(
        `Duyệt ${MEMBERSHIP_TIER_LABEL[row.tier]} cho «${row.restaurantName}» trong 30 ngày và cấp voucher ${formatVnd(voucher)}?`,
      )
    ) {
      return;
    }
    try {
      await approveMembershipRequest(row.pendingRequestId, 30);
      await refresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Duyệt thất bại');
    }
  };

  const onReject = async (row: PartnerMembershipRow) => {
    if (!row.pendingRequestId) return;
    setMenuId(null);
    if (!window.confirm(`Từ chối yêu cầu của «${row.restaurantName}»?`)) return;
    try {
      await rejectMembershipRequest(row.pendingRequestId);
      await refresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Từ chối thất bại');
    }
  };

  const onSaveEdit = async () => {
    if (!editRow || saving) return;
    setSaving(true);
    try {
      if (editRow.pendingRequestId && editStatus === 'active') {
        await approveMembershipRequest(editRow.pendingRequestId, 30);
        await updatePartnerMembership({
          restaurantId: editRow.restaurantId,
          tier: editTier,
          status: 'active',
          registeredAt: editRegistered ? new Date(editRegistered).toISOString() : null,
          expiresAt: editExpires ? new Date(editExpires).toISOString() : null,
          reissueVoucher: editReissue,
        });
      } else {
        await updatePartnerMembership({
          restaurantId: editRow.restaurantId,
          tier: editTier,
          status: editStatus,
          registeredAt: editRegistered ? new Date(editRegistered).toISOString() : null,
          expiresAt: editExpires ? new Date(editExpires).toISOString() : null,
          reissueVoucher: editReissue,
        });
      }
      setEditRow(null);
      await refresh();
    } catch (e) {
      window.alert(e instanceof Error ? e.message : 'Lưu thất bại');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Gói hội viên đối tác <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
            Làm mới
          </button>
        </div>
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        Đăng ký từ Partner → Chờ duyệt → Duyệt để mở Nhận đơn, voucher và thứ hạng Gợi ý (1 /
        2 / 3).
      </p>

      <div className="status-pills status-pills-underline">
        {(
          [
            ['all', 'Danh sách gói', counts.all],
            ['pending', 'Chờ duyệt', counts.pending],
            ['active', 'Đang hoạt động', counts.active],
            ['expired', 'Hết hạn', counts.expired],
          ] as const
        ).map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            className={`status-pill${tab === id ? ' active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label} <span className="n">{count}</span>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <input
          placeholder="Tìm quán / đối tác / SĐT…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Quán / Đối tác</th>
              <th>Gói hội viên</th>
              <th>Ngày đăng ký</th>
              <th>Ngày hết hạn</th>
              <th>Trạng thái</th>
              <th>Liên hệ</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.restaurantId}>
                <td>
                  <strong>{r.restaurantName}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {r.ownerName}
                  </div>
                </td>
                <td>{MEMBERSHIP_TIER_LABEL[r.tier]}</td>
                <td>
                  {formatDateVi(r.pendingCreatedAt ?? r.registeredAt)}
                  {r.pendingPriceMinor != null ? (
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {formatVnd(r.pendingPriceMinor)}/tháng
                    </div>
                  ) : null}
                </td>
                <td>{formatDateVi(r.expiresAt)}</td>
                <td>
                  <span className={`badge badge-${statusTone(r.status)}`}>
                    {MEMBERSHIP_STATUS_LABEL[r.status]}
                  </span>
                </td>
                <td>
                  <div>{r.ownerPhone ?? '—'}</div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {r.ownerEmail ?? ''}
                  </div>
                </td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === r.restaurantId}
                    onOpenChange={(open) => setMenuId(open ? r.restaurantId : null)}
                  >
                    <button type="button" role="menuitem" onClick={() => openEdit(r)}>
                      Chỉnh sửa
                    </button>
                    {r.pendingRequestId ? (
                      <>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void onApprove(r)}
                        >
                          Duyệt
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void onReject(r)}
                        >
                          Từ chối
                        </button>
                      </>
                    ) : null}
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="muted">
                  Không có bản ghi phù hợp.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {editRow ? (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15,23,42,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 80,
            padding: 16,
          }}
          role="presentation"
          onClick={() => setEditRow(null)}
        >
          <div
            role="dialog"
            aria-labelledby="membership-edit-title"
            style={{
              width: '100%',
              maxWidth: 440,
              background: '#fff',
              borderRadius: 14,
              padding: 20,
              border: '1px solid #e2e8f0',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="membership-edit-title" style={{ marginTop: 0, fontSize: '1.15rem' }}>
              Chỉnh sửa gói — {editRow.restaurantName}
            </h2>
            <label style={{ display: 'block', marginBottom: 12, fontWeight: 600 }}>
              Gói hội viên
              <select
                value={editTier}
                onChange={(e) => setEditTier(e.target.value as MembershipTier)}
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 8 }}
              >
                <option value="mac_dinh">Mặc định</option>
                <option value="co_ban">Gói Cơ bản (50.000đ)</option>
                <option value="tieu_chuan">Gói Tiêu chuẩn (100.000đ)</option>
                <option value="cao_cap">Gói Cao cấp (150.000đ)</option>
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 12, fontWeight: 600 }}>
              Trạng thái
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as MembershipStatus)}
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 8 }}
              >
                <option value="mac_dinh">Mặc định</option>
                <option value="pending_approval">Chờ duyệt</option>
                <option value="active">Đang hoạt động</option>
                <option value="expired">Hết hạn</option>
                <option value="rejected">Đã từ chối</option>
              </select>
            </label>
            <label style={{ display: 'block', marginBottom: 12, fontWeight: 600 }}>
              Ngày đăng ký
              <input
                type="date"
                value={editRegistered}
                onChange={(e) => setEditRegistered(e.target.value)}
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 8 }}
              />
            </label>
            <label style={{ display: 'block', marginBottom: 12, fontWeight: 600 }}>
              Ngày hết hạn
              <input
                type="date"
                value={editExpires}
                onChange={(e) => setEditExpires(e.target.value)}
                style={{ display: 'block', width: '100%', marginTop: 6, padding: 8 }}
              />
            </label>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 16 }}>
              <input
                type="checkbox"
                checked={editReissue}
                onChange={(e) => setEditReissue(e.target.checked)}
              />
              Cấp lại voucher gói (50k / 100k / 150k)
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setEditRow(null)}>
                Hủy
              </button>
              <button
                type="button"
                className="btn"
                disabled={saving}
                onClick={() => void onSaveEdit()}
              >
                {saving ? 'Đang lưu…' : 'Lưu'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
