import { useEffect, useState, type FormEvent } from 'react';
import {
  loadSmsSettings,
  saveSmsSettings,
  SMS_PROVIDER_LABELS,
  type SmsProvider,
  type SmsSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function SmsSettingsPage() {
  const [form, setForm] = useState<SmsSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadSmsSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được SMS');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveSmsSettings(form);
      window.alert(
        `Đã lưu & chuyển sang ${SMS_PROVIDER_LABELS[form.phoneLoginProvider]}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>SMS</h2>
        <p>
          Tin nhắn SMS cho cập nhật bưu kiện, liên kết thanh toán điều phối, cảnh báo SOS và các
          thông báo qua kênh SMS.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Đăng nhập bằng số điện thoại</h3>
          <p>Nhà cung cấp gửi và xác minh mã OTP khi người dùng đăng nhập.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="choice-cards">
            {(
              [
                {
                  id: 'firebase' as const,
                  title: 'Firebase Phone Auth',
                  desc: 'Gói miễn phí, toàn cầu, cần thiết lập Firebase trong mỗi ứng dụng. Google gửi SMS; máy chủ này chỉ kiểm tra mã.',
                },
                {
                  id: 'twilio' as const,
                  title: 'Twilio',
                  desc: 'Lưu thông tin xác thực Twilio bên dưới trước.',
                },
                {
                  id: 'twofactor' as const,
                  title: '2Factor.in',
                  desc: 'Lưu khóa API 2Factor.in bên dưới trước.',
                },
              ] as const
            ).map((p) => (
              <label
                key={p.id}
                className={`choice-card${form.phoneLoginProvider === p.id ? ' is-on' : ''}`}
              >
                <input
                  type="radio"
                  name="sms-provider"
                  checked={form.phoneLoginProvider === p.id}
                  onChange={() => setForm({ ...form, phoneLoginProvider: p.id })}
                />
                <span>
                  <strong>{p.title}</strong>
                  <small>{p.desc}</small>
                </span>
              </label>
            ))}
          </div>
          <p className="field-help" style={{ marginTop: '0.85rem' }}>
            Nhà cung cấp đang hoạt động:{' '}
            <span className="badge badge-success">
              {SMS_PROVIDER_LABELS[form.phoneLoginProvider]} đang gửi SMS ngay bây giờ
            </span>
          </p>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Twilio</h3>
          <p>
            Lấy thông tin từ{' '}
            <a href="https://console.twilio.com/" target="_blank" rel="noreferrer">
              Bảng điều khiển Twilio ↗
            </a>
            .
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="tw-sid">Account SID</label>
              <input
                id="tw-sid"
                value={form.twilioAccountSid}
                onChange={(e) => setForm({ ...form, twilioAccountSid: e.target.value })}
                placeholder="AC…"
              />
            </div>
            <div className="field">
              <label htmlFor="tw-token">Auth token</label>
              <input
                id="tw-token"
                type="password"
                value={form.twilioAuthToken}
                onChange={(e) => setForm({ ...form, twilioAuthToken: e.target.value })}
                placeholder="Dán mã xác thực (auth token)"
              />
            </div>
            <div className="field">
              <label htmlFor="tw-from">Số gửi đi</label>
              <input
                id="tw-from"
                value={form.twilioFrom}
                onChange={(e) => setForm({ ...form, twilioFrom: e.target.value })}
                placeholder="09…"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>2Factor.in</h3>
          <p>
            Lấy khóa từ{' '}
            <a href="https://2factor.in/" target="_blank" rel="noreferrer">
              Bảng điều khiển 2Factor ↗
            </a>
            .
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="tf-key">Khóa API</label>
              <input
                id="tf-key"
                type="password"
                value={form.twoFactorApiKey}
                onChange={(e) => setForm({ ...form, twoFactorApiKey: e.target.value })}
                placeholder="Dán khóa API"
              />
            </div>
            <div className="field">
              <label htmlFor="tf-sender">ID người gửi (Sender ID)</label>
              <input
                id="tf-sender"
                value={form.twoFactorSenderId}
                onChange={(e) => setForm({ ...form, twoFactorSenderId: e.target.value })}
                maxLength={6}
              />
              <p className="field-help">Tiêu đề 6 ký tự đã được phê duyệt.</p>
            </div>
            <div className="field">
              <label htmlFor="tf-tpl">Tên mẫu</label>
              <input
                id="tf-tpl"
                value={form.twoFactorTemplate}
                onChange={(e) => setForm({ ...form, twoFactorTemplate: e.target.value })}
              />
              <p className="field-help">Để trống nếu tài khoản có mẫu mở được phê duyệt.</p>
            </div>
            <div className="field">
              <label htmlFor="tf-otp">Tên mẫu OTP</label>
              <input
                id="tf-otp"
                value={form.twoFactorOtpTemplate}
                onChange={(e) => setForm({ ...form, twoFactorOtpTemplate: e.target.value })}
              />
              <p className="field-help">Chỉ dành cho đăng nhập bằng điện thoại.</p>
            </div>
          </div>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      <div className="form-footer">
        <button type="submit" className="btn" disabled={saving}>
          {saving
            ? 'Đang lưu…'
            : `Lưu & chuyển sang ${SMS_PROVIDER_LABELS[form.phoneLoginProvider as SmsProvider]}`}
        </button>
      </div>
    </form>
  );
}
