import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { usePermissions } from '../auth/PermissionsContext';
import { DRIVER_CREATE_DENIED_VI } from '../auth/permissions';
import {
  fileToDataUrl,
  fullNameOf,
  getAdminDriver,
  nationalPhoneDigits,
  requiredDocsForRegion,
  saveDriver,
  type DriverGender,
} from '../data/driversApi';
import { loadMarketOptions, type AdminMarketOption } from '../data/marketsRepo';
import { loadRegions, type AdminRegion } from '../data/regionsApi';
import './ops/ops-shared.css';

export function DriverFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const { canManageDrivers, ready } = usePermissions();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [regions, setRegions] = useState<AdminRegion[]>([]);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [gender, setGender] = useState<DriverGender>('male');
  const [avatarDataUrl, setAvatarDataUrl] = useState<string | null>(null);
  const [marketId, setMarketId] = useState('');
  const [regionId, setRegionId] = useState('');
  const [requiredDocs, setRequiredDocs] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const regionsInMarket = useMemo(
    () => regions.filter((r) => r.isActive && r.marketId === marketId),
    [regions, marketId],
  );

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [mkts, regs] = await Promise.all([loadMarketOptions(), loadRegions()]);
        if (!alive) return;
        setMarkets(mkts);
        setRegions(regs);
        if (isEdit && id) {
          const row = await getAdminDriver(id);
          if (!row) throw new Error('Không tìm thấy tài xế');
          setFullName(fullNameOf(row));
          setEmail(row.email ?? '');
          setGender(row.gender);
          setAvatarDataUrl(row.avatarUrl);
          const resolvedMarket =
            row.marketId ||
            regs.find((r) => r.id === row.regionId)?.marketId ||
            '';
          setMarketId(resolvedMarket);
          setRegionId(row.regionId ?? '');
          setNote(row.note);
          setPhone(nationalPhoneDigits(row.phone));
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

  useEffect(() => {
    // When market changes, clear region if it no longer belongs to that market
    if (!regionId) return;
    const ok = regions.some((r) => r.id === regionId && r.marketId === marketId);
    if (!ok) setRegionId('');
  }, [marketId, regionId, regions]);

  useEffect(() => {
    let alive = true;
    void requiredDocsForRegion(regionId || null).then((docs) => {
      if (alive) setRequiredDocs(docs);
    });
    return () => {
      alive = false;
    };
  }, [regionId]);

  async function onPickPhoto(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      setAvatarDataUrl(await fileToDataUrl(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  if (ready && !canManageDrivers) {
    return <Navigate to="/drivers" replace />;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!canManageDrivers) {
      setError(DRIVER_CREATE_DENIED_VI);
      return;
    }
    if (!marketId) {
      setError('Vui lòng chọn thị trường trước.');
      return;
    }
    if (!regionId) {
      setError('Vui lòng chọn vùng hoạt động thuộc thị trường đã chọn.');
      return;
    }
    if (!phone.trim()) {
      setError('Vui lòng nhập số điện thoại — dùng để đăng nhập app Driver.');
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
    } else if (password.trim()) {
      if (password.trim().length < 6) {
        setError('Mật khẩu mới tối thiểu 6 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }
    setSaving(true);
    try {
      await saveDriver(
        {
          fullName,
          phone,
          phonePrefix: '',
          email,
          gender,
          countryCode: 'VN',
          avatarDataUrl,
          marketId,
          regionId,
          note,
          password: password.trim() || undefined,
          confirmPassword: confirmPassword.trim() || undefined,
        },
        id,
      );
      window.alert(
        isEdit
          ? password.trim()
            ? 'Đã cập nhật tài xế và mật khẩu đăng nhập.'
            : 'Đã cập nhật tài xế thành công.'
          : 'Đã tạo tài xế. Có thể đăng nhập app/web Driver bằng SĐT + mật khẩu vừa đặt.',
      );
      navigate('/drivers');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được tài xế');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('') || '?';

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/drivers">Tài xế</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa tài xế' : 'Thêm tài xế'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 820 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin cá nhân</h2>
          <p className="hint">
            Sử dụng địa chỉ thường trú hoặc thông tin liên hệ chính xác để nhận thông báo.
          </p>

          <div className="field">
            <label htmlFor="drv-name">Họ và tên *</label>
            <input
              id="drv-name"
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
              <label htmlFor="drv-phone">Số điện thoại *</label>
              <input
                id="drv-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                placeholder="0987123456"
                inputMode="tel"
                required
                minLength={10}
                maxLength={10}
              />
              <p className="field-help">10 số Việt Nam (ví dụ 0987123456) — dùng để đăng nhập app Driver.</p>
            </div>
            <div className="field">
              <label htmlFor="drv-email">Địa chỉ email</label>
              <input
                id="drv-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ten@email.com"
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="drv-password">
                {isEdit ? 'Mật khẩu đăng nhập mới' : 'Mật khẩu đăng nhập *'}
              </label>
              <div style={{ display: 'flex', gap: '0.4rem' }}>
                <input
                  id="drv-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isEdit ? 'Để trống nếu giữ mật khẩu cũ' : 'Tối thiểu 6 ký tự'
                  }
                  autoComplete="new-password"
                  required={!isEdit}
                  minLength={isEdit ? undefined : 6}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                >
                  {showPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
              {isEdit ? (
                <p className="field-help">Chỉ điền khi muốn đổi mật khẩu đăng nhập app Driver.</p>
              ) : null}
            </div>
            <div className="field">
              <label htmlFor="drv-password2">
                {isEdit ? 'Xác nhận mật khẩu mới' : 'Xác nhận mật khẩu *'}
              </label>
              <input
                id="drv-password2"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={isEdit ? 'Nhập lại nếu đổi mật khẩu' : 'Nhập lại mật khẩu'}
                autoComplete="new-password"
                required={!isEdit || Boolean(password.trim())}
                minLength={isEdit && !password.trim() ? undefined : 6}
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem', maxWidth: 280 }}>
            <label htmlFor="drv-gender">Giới tính</label>
            <select
              id="drv-gender"
              value={gender}
              onChange={(e) => setGender(e.target.value as DriverGender)}
            >
              <option value="male">Nam</option>
              <option value="female">Nữ</option>
              <option value="other">Khác</option>
            </select>
          </div>
        </section>

        <section className="form-section">
          <h2>Khu vực hoạt động</h2>
          <p className="hint">
            Chọn thị trường (tỉnh/thành), rồi chọn vùng hoạt động (xã/phường hoặc khu vực con). Tài
            xế chỉ nhận thông báo đẩy và đơn trong vùng đã gán — tránh giành đơn với khu vực khác.
          </p>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="field">
              <label htmlFor="drv-market">Thị trường *</label>
              <select
                id="drv-market"
                value={marketId}
                onChange={(e) => {
                  setMarketId(e.target.value);
                  setRegionId('');
                }}
                required
              >
                <option value="">— Chọn thị trường —</option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="field-help">Bước 1: chọn tỉnh/thành (thị trường).</p>
            </div>
            <div className="field">
              <label htmlFor="drv-region">Vùng hoạt động *</label>
              <select
                id="drv-region"
                value={regionId}
                onChange={(e) => setRegionId(e.target.value)}
                required
                disabled={!marketId}
              >
                <option value="">
                  {marketId ? '— Chọn vùng hoạt động —' : '— Chọn thị trường trước —'}
                </option>
                {regionsInMarket.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <p className="field-help">
                {marketId && regionsInMarket.length === 0
                  ? 'Thị trường này chưa có vùng. Tạo vùng tại mục Vùng hoạt động.'
                  : 'Bước 2: chọn xã/phường hoặc khu vực con trong thị trường.'}
              </p>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label>Giấy tờ bắt buộc theo vùng</label>
              <div className="docs-panel">
                <p className="field-help" style={{ marginTop: 0 }}>
                  Dựa theo vùng hoạt động đã chọn — quản lý tại{' '}
                  <Link to="/documents">trang Hồ sơ giấy tờ</Link>.
                </p>
                {requiredDocs.length === 0 ? (
                  <p className="muted" style={{ margin: 0, fontSize: '0.86rem' }}>
                    Chọn đủ thị trường và vùng hoạt động để xem danh sách giấy tờ bắt buộc.
                  </p>
                ) : (
                  <ul className="docs-list">
                    {requiredDocs.map((doc) => (
                      <li key={doc}>{doc}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="drv-note">Ghi chú (không bắt buộc)</label>
            <textarea
              id="drv-note"
              rows={3}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ghi chú nội bộ về tài xế này…"
            />
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/drivers')}>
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
