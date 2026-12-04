import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getTeamMember,
  loadRoles,
  mapTeamRoleToStaffRole,
  roleOptionLabel,
  saveTeamMember,
  type TeamRole,
} from '../data/teamApi';
import { useDataSource } from '../data/DataSourceContext';
import './ops/ops-shared.css';

export function TeamMemberFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { usesSupabase, backendLabel } = useDataSource();

  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const r = await loadRoles();
        if (!alive) return;
        setRoles(r);
        if (!isEdit) {
          setRoleId(r[0]?.id ?? '');
        } else if (id) {
          const row = await getTeamMember(id);
          if (!alive) return;
          if (!row) throw new Error('Không tìm thấy nhân sự');
          setName(row.name);
          setEmail(row.email);
          setRoleId(row.roleId);
          setIsActive(row.isActive);
        }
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const saved = await saveTeamMember(
        {
          name,
          email,
          password: password || undefined,
          confirmPassword: confirmPassword || undefined,
          roleId,
          isActive,
        },
        id,
      );
      const selected = roles.find((r) => r.id === roleId);
      const staffRole = selected ? mapTeamRoleToStaffRole(selected) : 'admin';
      if (usesSupabase && !isEdit) {
        window.alert(
          `Đã tạo nhân sự trên Supabase.\nEmail: ${saved.email}\nVai trò hệ thống: ${staffRole}\nCó thể đăng nhập Admin bằng email/mật khẩu vừa đặt (sau F5 danh sách vẫn còn).`,
        );
      } else {
        window.alert(isEdit ? 'Đã cập nhật nhân sự.' : 'Đã thêm nhân sự.');
      }
      navigate('/team');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được nhân sự');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/team">Đội ngũ nhân sự</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa nhân sự' : 'Thêm nhân sự'}</h1>
      </div>
      <p className="muted" style={{ marginTop: '-0.35rem', marginBottom: '1rem' }}>
        Nguồn dữ liệu: {backendLabel}
        {usesSupabase
          ? ' — tài khoản mới được tạo trên Supabase Auth + bảng profiles (F5 vẫn còn).'
          : ' — đang dùng bộ nhớ/local (mock).'}
      </p>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Tài khoản</h2>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="tm-name">Họ và tên *</label>
              <input
                id="tm-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="tm-email">Email *</label>
              <input
                id="tm-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="tm-pass">Mật khẩu {isEdit ? '' : '*'}</label>
              <input
                id="tm-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!isEdit}
                placeholder={isEdit ? 'Để trống nếu không đổi' : 'Tối thiểu 8 ký tự'}
                minLength={isEdit && !password ? undefined : 8}
              />
            </div>
            <div className="field">
              <label htmlFor="tm-pass2">Xác nhận mật khẩu {isEdit ? '' : '*'}</label>
              <input
                id="tm-pass2"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required={!isEdit || Boolean(password)}
              />
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Phân quyền truy cập</h2>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="tm-role">Vai trò</label>
            <select
              id="tm-role"
              value={roleId}
              onChange={(e) => setRoleId(e.target.value)}
              required
            >
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {roleOptionLabel(r)}
                </option>
              ))}
            </select>
            <p className="field-help">
              <Link to="/team/roles">Xem quyền hạn từng vai trò →</Link>
            </p>
          </div>
          <label className="check-inline" style={{ marginTop: '0.85rem' }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Tài khoản đang hoạt động</span>
          </label>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/team')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu' : 'Thêm nhân sự'}
          </button>
        </div>
      </form>
    </div>
  );
}
