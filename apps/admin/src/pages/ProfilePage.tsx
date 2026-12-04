import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  disableTwoFactor,
  enableTwoFactor,
  loadAdminProfile,
  requestAccountDeletion,
  revokeSession,
  updatePassword,
  updateProfileInfo,
  type AdminProfile,
} from '../data/profileApi';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

export function ProfilePage() {
  const [profile, setProfile] = useState<AdminProfile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingInfo, setSavingInfo] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [infoError, setInfoError] = useState<string | null>(null);
  const [passError, setPassError] = useState<string | null>(null);
  const [twoFaOpen, setTwoFaOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const data = await loadAdminProfile();
      setProfile(data);
      setName(data.name);
      setEmail(data.email);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được hồ sơ');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function onSaveInfo(e: FormEvent) {
    e.preventDefault();
    setInfoError(null);
    setSavingInfo(true);
    try {
      await updateProfileInfo({ name, email });
      window.alert('Đã cập nhật thông tin hồ sơ.');
      await refresh();
    } catch (err) {
      setInfoError(err instanceof Error ? err.message : 'Không lưu được thông tin');
    } finally {
      setSavingInfo(false);
    }
  }

  async function onSavePassword(e: FormEvent) {
    e.preventDefault();
    setPassError(null);
    setSavingPass(true);
    try {
      await updatePassword({ currentPassword, newPassword, confirmPassword });
      window.alert('Đã đổi mật khẩu.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setPassError(err instanceof Error ? err.message : 'Không đổi được mật khẩu');
    } finally {
      setSavingPass(false);
    }
  }

  async function onDeleteAccount() {
    const ok = window.confirm(
      'Bạn chắc chắn muốn xóa tài khoản? Hành động này không thể hoàn tác.',
    );
    if (!ok) return;
    const confirmText = window.prompt('Nhập XÓA để xác nhận xóa tài khoản');
    if (confirmText !== 'XÓA') {
      window.alert('Đã hủy xóa tài khoản.');
      return;
    }
    try {
      await requestAccountDeletion();
      window.alert('Đã gửi yêu cầu xóa tài khoản. Đội ngũ hệ thống sẽ xử lý.');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không gửi được yêu cầu xóa');
    }
  }

  if (loading) return <p className="muted">Đang tải hồ sơ…</p>;
  if (!profile) return <p className="error-text">{error ?? 'Không có dữ liệu hồ sơ'}</p>;

  return (
    <div className="profile-page">
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / Hồ sơ của tôi
      </p>
      <div className="ops-title-row">
        <h1>Hồ sơ của tôi</h1>
      </div>

      {error ? <p className="error-text">{error}</p> : null}

      <form className="profile-card" onSubmit={(e) => void onSaveInfo(e)}>
        <div className="profile-card-head">
          <div>
            <h2>Thông tin hồ sơ</h2>
            <p>Cập nhật thông tin tài khoản và địa chỉ email của bạn.</p>
          </div>
        </div>
        <div className="form-grid-2">
          <div className="field">
            <label htmlFor="pf-name">Họ và tên *</label>
            <input
              id="pf-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="pf-email">Email *</label>
            <input
              id="pf-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
        </div>
        {infoError ? <p className="error-text">{infoError}</p> : null}
        <div className="form-footer">
          <button type="submit" className="btn" disabled={savingInfo}>
            {savingInfo ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>

      <form className="profile-card" onSubmit={(e) => void onSavePassword(e)}>
        <div className="profile-card-head">
          <div>
            <h2>Đổi mật khẩu</h2>
            <p>Đảm bảo tài khoản của bạn sử dụng mật khẩu dài, ngẫu nhiên để giữ an toàn.</p>
          </div>
        </div>
        <div className="field">
          <label htmlFor="pf-cur">Mật khẩu hiện tại</label>
          <input
            id="pf-cur"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            autoComplete="current-password"
          />
        </div>
        <div className="form-grid-2" style={{ marginTop: '0.75rem' }}>
          <div className="field">
            <label htmlFor="pf-new">Mật khẩu mới</label>
            <input
              id="pf-new"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
            />
          </div>
          <div className="field">
            <label htmlFor="pf-confirm">Xác nhận mật khẩu mới</label>
            <input
              id="pf-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>
        </div>
        {passError ? <p className="error-text">{passError}</p> : null}
        <div className="form-footer">
          <button type="submit" className="btn" disabled={savingPass}>
            {savingPass ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>

      <section className="profile-card">
        <div className="profile-card-head">
          <div>
            <h2>Xác thực hai yếu tố</h2>
            <p>
              Yêu cầu mã từ ứng dụng xác thực trên điện thoại sau khi nhập mật khẩu, vì chỉ mật khẩu
              thôi là chưa đủ để đăng nhập.
            </p>
          </div>
        </div>
        <div className="profile-2fa-row">
          {profile.twoFactorEnabled ? (
            <span className="badge badge-success">Đã bật</span>
          ) : (
            <>
              <span className="badge badge-warn">Tắt</span>
              <span className="muted">Bất kỳ ai có mật khẩu của bạn đều có thể đăng nhập.</span>
            </>
          )}
        </div>
        <div className="form-footer" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn" onClick={() => setTwoFaOpen(true)}>
            {profile.twoFactorEnabled
              ? 'Quản lý xác thực hai yếu tố'
              : 'Thiết lập xác thực hai yếu tố'}
          </button>
        </div>
      </section>

      <section className="profile-card">
        <div className="profile-card-head">
          <div>
            <h2>Các phiên đang đăng nhập</h2>
            <p>
              Các trình duyệt đã đăng nhập vào tài khoản của bạn. Hãy đăng xuất các phiên bạn không
              nhận ra, sau đó đổi mật khẩu.
            </p>
          </div>
        </div>
        <ul className="profile-session-list">
          {profile.sessions.map((s) => (
            <li key={s.id}>
              <div className="profile-session-icon" aria-hidden>
                ⌨
              </div>
              <div className="profile-session-body">
                <strong>{s.deviceLabel}</strong>
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {s.ipMasked}
                  {s.isCurrent ? (
                    <span className="current-browser-pill">Trình duyệt hiện tại</span>
                  ) : null}
                </div>
              </div>
              {!s.isCurrent ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    void revokeSession(s.id)
                      .then(refresh)
                      .catch((err) =>
                        window.alert(err instanceof Error ? err.message : 'Không đăng xuất được'),
                      )
                  }
                >
                  Đăng xuất
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="profile-card">
        <div className="profile-card-head">
          <div>
            <h2>Lịch sử đăng nhập gần đây</h2>
          </div>
        </div>
        <ul className="profile-signin-list">
          {profile.recentSignIns.map((s) => (
            <li key={s.id}>
              <div className="profile-session-icon" aria-hidden>
                ✓
              </div>
              <div className="profile-session-body">
                <strong>Đã đăng nhập</strong>
                <div className="muted" style={{ fontSize: '0.82rem' }}>
                  {s.deviceLabel} · {s.ipMasked}
                </div>
              </div>
              <span className="muted" style={{ fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                {formatRelativeVi(s.at)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="profile-card profile-card-danger">
        <div className="profile-card-head">
          <div>
            <h2 className="danger-title">Xóa tài khoản</h2>
            <p>
              Khi tài khoản bị xóa, toàn bộ tài nguyên và dữ liệu liên quan sẽ bị xóa vĩnh viễn.
              Trước khi xóa tài khoản, vui lòng tải xuống mọi dữ liệu hoặc thông tin bạn muốn lưu
              giữ.
            </p>
          </div>
        </div>
        <div className="form-footer" style={{ justifyContent: 'flex-start' }}>
          <button type="button" className="btn btn-danger-outline" onClick={() => void onDeleteAccount()}>
            Xóa tài khoản
          </button>
        </div>
      </section>

      {twoFaOpen ? (
        <div className="modal-backdrop" onClick={() => setTwoFaOpen(false)}>
          <div className="modal support-modal" onClick={(e) => e.stopPropagation()}>
            <div className="support-modal-head">
              <h3>Xác thực hai yếu tố</h3>
              <button type="button" className="btn btn-ghost" onClick={() => setTwoFaOpen(false)}>
                ×
              </button>
            </div>
            <p className="muted" style={{ marginTop: 0 }}>
              {profile.twoFactorEnabled
                ? 'Xác thực hai yếu tố đang bật. Bạn có thể tắt nếu cần (không khuyến nghị).'
                : 'Quét mã QR bằng ứng dụng xác thực (Google Authenticator, Authy…). Trong chế độ demo, nhấn bật để mô phỏng thiết lập.'}
            </p>
            {!profile.twoFactorEnabled ? (
              <div className="profile-2fa-demo-box" aria-hidden>
                HT-DEMO-2FA
              </div>
            ) : null}
            <div className="form-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setTwoFaOpen(false)}>
                Đóng
              </button>
              {profile.twoFactorEnabled ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    void disableTwoFactor().then(() => {
                      window.alert('Đã tắt xác thực hai yếu tố.');
                      setTwoFaOpen(false);
                      void refresh();
                    })
                  }
                >
                  Tắt 2FA
                </button>
              ) : (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    void enableTwoFactor().then(() => {
                      window.alert('Đã bật xác thực hai yếu tố.');
                      setTwoFaOpen(false);
                      void refresh();
                    })
                  }
                >
                  Bật xác thực hai yếu tố
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
