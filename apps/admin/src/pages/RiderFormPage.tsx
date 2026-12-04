import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fileToDataUrl,
  fullNameOf,
  getAdminRider,
  saveRider,
  type RiderGender,
} from '../data/ridersApi';
import { nationalPhoneDigits } from '../data/driversApi';
import './ops/ops-shared.css';

export function RiderFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<RiderGender>('male');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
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
        const row = await getAdminRider(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy khách hàng');
        setFullName(fullNameOf(row));
        setEmail(row.email ?? '');
        setGender(row.gender);
        setAvatarDataUrl(row.avatarUrl);
        setPhone(nationalPhoneDigits(row.phone));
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

  async function onPickPhoto(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      setAvatarDataUrl(await fileToDataUrl(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!phone.trim()) {
      setError('Vui lòng nhập số điện thoại — dùng để đăng nhập app Rider.');
      return;
    }
    if (!isEdit) {
      if (!password || password.length < 6) {
        setError('Vui lòng nhập mật khẩu đăng nhập (tối thiểu 6 ký tự).');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }
    setSaving(true);
    try {
      await saveRider(
        {
          fullName,
          phone,
          phonePrefix: '',
          email,
          gender,
          countryCode: 'VN',
          avatarDataUrl,
          password: password.trim() || undefined,
          confirmPassword: confirmPassword.trim() || undefined,
        },
        id,
      );
      window.alert(
        isEdit
          ? 'Đã cập nhật khách hàng thành công.'
          : 'Đã tạo khách hàng. Tài khoản có thể đăng nhập ngay trên app Rider bằng SĐT + mật khẩu.',
      );
      navigate('/riders');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được khách hàng');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  const initials = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || '?';

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/riders">Khách hàng</Link> /{' '}
        {isEdit ? 'Chi tiết' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chi tiết khách hàng' : 'Thêm khách hàng'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 760 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin cá nhân</h2>
          <p className="hint">
            Sử dụng địa chỉ thường trú hoặc thông tin liên hệ chính xác để nhận thông báo.
          </p>

          <div className="field">
            <label htmlFor="rider-name">Họ và tên *</label>
            <input
              id="rider-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label>Ảnh đại diện</label>
            <div className="photo-row">
              {avatarDataUrl ? (
                <img src={avatarDataUrl} alt="" className="photo-av" />
              ) : (
                <span className="photo-av photo-av-fallback">{initials}</span>
              )}
              <div className="photo-actions">
                <label className="file-btn">
                  Đổi ảnh
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void onPickPhoto(e.target.files?.[0] ?? null)}
                  />
                </label>
                {avatarDataUrl ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setAvatarDataUrl(null)}
                  >
                    Xóa ảnh
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="rider-phone">Số điện thoại *</label>
              <input
                id="rider-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                placeholder="0987123456"
                inputMode="tel"
                required
                minLength={10}
                maxLength={10}
              />
              <p className="field-help">
                10 số Việt Nam (ví dụ 0987123456) — dùng để đăng nhập app Rider.
              </p>
            </div>
            <div className="field">
              <label htmlFor="rider-email">Địa chỉ email</label>
              <input
                id="rider-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@email.com"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem', maxWidth: 280 }}>
            <label htmlFor="rider-gender">Giới tính</label>
            <select
              id="rider-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as RiderGender)}
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </select>
            <p className="field-help">Chỉ lưu trên Admin (profiles không có cột giới tính).</p>
          </div>
        </section>

        {!isEdit ? (
          <section className="form-section">
            <h2>Mật khẩu đăng nhập *</h2>
            <p className="hint">
              Khách hàng dùng số điện thoại và mật khẩu này để đăng nhập apps/rider.
            </p>
            <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
              <div className="field">
                <label htmlFor="rider-password">Mật khẩu *</label>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <input
                    id="rider-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>
              <div className="field">
                <label htmlFor="rider-password2">Xác nhận mật khẩu *</label>
                <input
                  id="rider-password2"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
            </div>
          </section>
        ) : null}

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/riders')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </div>
  );
}
