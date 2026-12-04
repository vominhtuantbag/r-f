import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getRole,
  PERMISSION_GROUPS,
  PERMISSIONS,
  saveRole,
} from '../data/teamApi';
import './ops/ops-shared.css';

export function RoleFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [permissionIds, setPermissionIds] = useState<string[]>([]);
  const [isEverything, setIsEverything] = useState(false);
  const [isSystem, setIsSystem] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit || !id) {
      setLoading(false);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const row = await getRole(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy vai trò');
        setName(row.name);
        setDescription(row.description);
        setPermissionIds([...row.permissionIds]);
        setIsEverything(row.isEverything);
        setIsSystem(row.isSystem);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được biểu mẫu');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, isEdit]);

  const grouped = useMemo(() => {
    return PERMISSION_GROUPS.map((g) => ({
      ...g,
      items: PERMISSIONS.filter((p) => p.group === g.id),
    }));
  }, []);

  function toggle(pid: string) {
    if (isEverything) return;
    setPermissionIds((prev) =>
      prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid],
    );
  }

  function toggleGroup(groupId: string, checked: boolean) {
    if (isEverything) return;
    const ids = PERMISSIONS.filter((p) => p.group === groupId).map((p) => p.id);
    setPermissionIds((prev) => {
      if (checked) return [...new Set([...prev, ...ids])];
      return prev.filter((x) => !ids.includes(x));
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveRole(
        {
          name,
          description,
          // Chỉ giữ id thuộc catalog — tránh quyền lạ / trùng làm “hở” module khác
          permissionIds: isEverything
            ? []
            : [...new Set(permissionIds.filter((pid) => PERMISSIONS.some((p) => p.id === pid)))],
        },
        id,
      );
      window.alert(isEdit ? 'Đã lưu thay đổi vai trò.' : 'Đã tạo vai trò.');
      navigate('/team/roles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được vai trò');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/team/roles">Vai trò</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa vai trò' : 'Thêm vai trò'}</h1>
      </div>

      <form className="form-card role-form-card" onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="role-name">Tên vai trò *</label>
              <input
                id="role-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                disabled={isSystem}
              />
            </div>
            <div className="field">
              <label htmlFor="role-desc">Mô tả</label>
              <input
                id="role-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Quyền hạn</h2>
          <p className="hint">
            Tích chọn các quyền mà vai trò này được phép thực hiện. Quyền &quot;Quản lý&quot; tự
            động bao gồm quyền &quot;Xem&quot;.
          </p>

          {isEverything ? (
            <p className="field-help" style={{ marginTop: '0.75rem' }}>
              Vai trò Chủ sở hữu có <strong>toàn bộ quyền</strong>. Không thể thu hẹp quyền hạn của
              vai trò hệ thống này.
            </p>
          ) : null}

          <div className="perm-groups-grid">
            {grouped.map((g) => {
              const selected = g.items.filter((i) => permissionIds.includes(i.id)).length;
              const allOn = selected === g.items.length && g.items.length > 0;
              return (
                <div key={g.id} className="perm-group-card">
                  <div className="perm-group-head">
                    <label className="check-inline">
                      <input
                        type="checkbox"
                        checked={isEverything || allOn}
                        disabled={isEverything}
                        onChange={(e) => toggleGroup(g.id, e.target.checked)}
                      />
                      <strong>{g.title}</strong>
                    </label>
                    <span className="muted" style={{ fontSize: '0.75rem' }}>
                      {isEverything ? g.items.length : selected}/{g.items.length}
                    </span>
                  </div>
                  <ul className="perm-check-list">
                    {g.items.map((p) => (
                      <li key={p.id}>
                        <label className="check-inline">
                          <input
                            type="checkbox"
                            checked={isEverything || permissionIds.includes(p.id)}
                            disabled={isEverything}
                            onChange={() => toggle(p.id)}
                          />
                          <span>{p.label}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/team/roles')}
          >
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Lưu vai trò'}
          </button>
        </div>
      </form>
    </div>
  );
}
