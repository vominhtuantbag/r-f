import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteRole,
  loadRoles,
  loadTeamMembers,
  permissionLabel,
  type TeamMember,
  type TeamRole,
} from '../data/teamApi';
import './ops/ops-shared.css';

export function RolesListPage() {
  const navigate = useNavigate();
  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [r, m] = await Promise.all([loadRoles(), loadTeamMembers()]);
      setRoles(r);
      setMembers(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được vai trò');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const m of members) {
      map.set(m.roleId, (map.get(m.roleId) ?? 0) + 1);
    }
    return map;
  }, [members]);

  return (
    <div>
      <div className="ops-title-row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1>
            Vai trò <span className="count-badge">{roles.length}</span>
          </h1>
          <p className="ops-subtitle">
            Quy định những gì từng thành viên đội ngũ có thể xem và thay đổi. Chủ sở hữu có toàn
            quyền.
          </p>
        </div>
        <div className="ops-actions">
          <Link to="/team" className="btn btn-ghost">
            Đội ngũ nhân sự
          </Link>
          <button type="button" className="btn" onClick={() => navigate('/team/roles/add')}>
            + Thêm vai trò
          </button>
        </div>
      </div>

      {loading ? <p className="muted">Đang tải vai trò…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Vai trò</th>
              <th>Quyền hạn</th>
              <th>Số nhân sự</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="team-role-name">
                    <strong>{r.name}</strong>
                    {r.isSystem ? <span className="system-pill">Hệ thống</span> : null}
                  </div>
                  <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                    {r.description}
                  </div>
                </td>
                <td>
                  {r.isEverything ? (
                    <span className="perm-chip">Toàn bộ quyền</span>
                  ) : (
                    <div className="perm-chip-list">
                      {r.permissionIds.slice(0, 12).map((pid) => (
                        <span key={pid} className="perm-chip">
                          {permissionLabel(pid)}
                        </span>
                      ))}
                      {r.permissionIds.length > 12 ? (
                        <span className="perm-chip muted-chip">
                          +{r.permissionIds.length - 12} quyền khác
                        </span>
                      ) : null}
                    </div>
                  )}
                </td>
                <td>{counts.get(r.id) ?? 0}</td>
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
                        navigate(`/team/roles/${r.id}/edit`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                    {!r.isSystem && !r.isEverything ? (
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setMenuId(null);
                          if (!window.confirm(`Xóa vai trò «${r.name}»?`)) return;
                          void deleteRole(r.id)
                            .then(refresh)
                            .catch((err) =>
                              window.alert(
                                err instanceof Error ? err.message : 'Không xóa được vai trò',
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
            ))}
            {!loading && roles.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty">
                  Chưa có vai trò nào
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
