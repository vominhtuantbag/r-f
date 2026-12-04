import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteTeamMember,
  loadRoles,
  loadTeamMembers,
  shortInitials,
  type TeamMember,
  type TeamRole,
} from '../data/teamApi';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type StatusTab = 'all' | 'active';

export function TeamListPage() {
  const navigate = useNavigate();
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [tab, setTab] = useState<StatusTab>('all');
  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [m, r] = await Promise.all([loadTeamMembers(), loadRoles()]);
      setMembers(m);
      setRoles(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được đội ngũ');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const roleMap = useMemo(() => {
    const m = new Map<string, TeamRole>();
    for (const r of roles) m.set(r.id, r);
    return m;
  }, [roles]);

  const activeCount = members.filter((m) => m.isActive).length;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = members.filter((m) => {
      if (tab === 'active' && !m.isActive) return false;
      if (roleFilter !== 'all' && m.roleId !== roleFilter) return false;
      if (!needle) return true;
      return (
        m.name.toLowerCase().includes(needle) || m.email.toLowerCase().includes(needle)
      );
    });
    list = [...list].sort((a, b) => {
      const at = a.lastSignedInAt ? new Date(a.lastSignedInAt).getTime() : 0;
      const bt = b.lastSignedInAt ? new Date(b.lastSignedInAt).getTime() : 0;
      return sortAsc ? at - bt : bt - at;
    });
    return list;
  }, [members, tab, q, roleFilter, sortAsc]);

  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Đội ngũ nhân sự <span className="count-badge">{members.length}</span>
          </h1>
        </div>
        <div className="ops-actions">
          <Link to="/team/roles" className="btn btn-ghost">
            Vai trò
          </Link>
          <button type="button" className="btn" onClick={() => navigate('/team/add')}>
            + Thêm nhân sự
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
          Tất cả <span className="n">{members.length}</span>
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
        <select
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Lọc theo vai trò"
        >
          <option value="all">Mọi vai trò</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải đội ngũ…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Nhân sự</th>
              <th>Vai trò</th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => setSortAsc((v) => !v)}
                >
                  Đăng nhập gần nhất{sortAsc ? ' ↑' : ' ↓'}
                </button>
              </th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((m) => {
              const role = roleMap.get(m.roleId);
              return (
                <tr key={m.id}>
                  <td>
                    <div className="team-member-cell">
                      <span className="team-avatar" aria-hidden>
                        {shortInitials(m.name)}
                      </span>
                      <div>
                        <div className="team-member-name">
                          <strong>{m.name}</strong>
                          {m.isCurrentUser ? <span className="you-pill">Bạn</span> : null}
                        </div>
                        <div className="muted" style={{ fontSize: '0.82rem' }}>
                          {m.email}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-muted">{role?.name ?? '—'}</span>
                  </td>
                  <td>
                    {m.lastSignedInAt ? formatRelativeVi(m.lastSignedInAt) : 'Chưa đăng nhập'}
                  </td>
                  <td>
                    <span className={`badge badge-${m.isActive ? 'success' : 'muted'}`}>
                      {m.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                    </span>
                  </td>
                  <td className="col-actions">
                    <RowActionMenu
                      open={menuId === m.id}
                      onOpenChange={(open) => setMenuId(open ? m.id : null)}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          navigate(`/team/edit/${m.id}`);
                        }}
                      >
                        Chỉnh sửa
                      </button>
                      {!m.isCurrentUser && !role?.isEverything ? (
                        <button
                          type="button"
                          role="menuitem"
                          className="is-danger"
                          onClick={() => {
                            setMenuId(null);
                            if (!window.confirm(`Xóa nhân sự «${m.name}»?`)) return;
                            void deleteTeamMember(m.id)
                              .then(refresh)
                              .catch((err) =>
                                window.alert(
                                  err instanceof Error ? err.message : 'Không xóa được',
                                ),
                              );
                          }}
                        >
                          Xóa
                        </button>
                      ) : null}
                    </RowActionMenu>
                  </td>
                </tr>
              );
            })}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={5} className="empty">
                  Không có nhân sự phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} nhân sự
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
