import { useEffect, useState, type FormEvent } from 'react';
import {
  loadEmailSettings,
  saveEmailSettings,
  sendTestEmail,
  type EmailSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function EmailSettingsPage() {
  const [form, setForm] = useState<EmailSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadEmailSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được email');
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
      await saveEmailSettings(form);
      window.alert('Đã lưu cài đặt email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  async function onTest() {
    setTesting(true);
    try {
      if (form) await saveEmailSettings(form);
      await sendTestEmail();
      window.alert('Đã gửi email kiểm tra tới tài khoản quản trị (demo).');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không gửi được email kiểm tra');
    } finally {
      setTesting(false);
    }
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>Email</h2>
        <p>
          Email gửi đi cho đặt lại mật khẩu, thông báo biểu mẫu liên hệ và nhắc nhở gói hội viên.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Người gửi</h3>
          <p>Những gì người nhận thấy trong hộp thư đến.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="from-name">Tên người gửi *</label>
              <input
                id="from-name"
                value={form.fromName}
                onChange={(e) => setForm({ ...form, fromName: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="from-addr">Địa chỉ email gửi *</label>
              <input
                id="from-addr"
                type="email"
                value={form.fromAddress}
                onChange={(e) => setForm({ ...form, fromAddress: e.target.value })}
                required
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Phương thức gửi</h3>
          <p>
            Cách email rời máy chủ. SMTP hoạt động với hầu hết nhà cung cấp; các phương thức khác cần
            cấu hình riêng phía máy chủ.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field">
            <label htmlFor="mail-method">Phương thức</label>
            <select
              id="mail-method"
              value={form.method}
              onChange={(e) =>
                setForm({ ...form, method: e.target.value as EmailSettings['method'] })
              }
            >
              <option value="smtp">Máy chủ SMTP</option>
              <option value="mailgun">Mailgun</option>
              <option value="ses">Amazon SES</option>
            </select>
          </div>
          {form.method === 'smtp' ? (
            <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
              <div className="field">
                <label htmlFor="smtp-host">Máy chủ SMTP</label>
                <input
                  id="smtp-host"
                  value={form.smtpHost}
                  onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="smtp-port">Cổng</label>
                <input
                  id="smtp-port"
                  type="number"
                  value={form.smtpPort}
                  onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="field">
                <label htmlFor="smtp-enc">Mã hóa</label>
                <select
                  id="smtp-enc"
                  value={form.encryption}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      encryption: e.target.value as EmailSettings['encryption'],
                    })
                  }
                >
                  <option value="tls">TLS (cổng 587)</option>
                  <option value="ssl">SSL (cổng 465)</option>
                  <option value="none">Không mã hóa</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="smtp-user">Tên đăng nhập</label>
                <input
                  id="smtp-user"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="smtp-pass">Mật khẩu</label>
                <input
                  id="smtp-pass"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  autoComplete="new-password"
                />
              </div>
            </div>
          ) : (
            <p className="field-help" style={{ marginTop: '0.75rem' }}>
              Phương thức này cần cấu hình biến môi trường phía máy chủ.
            </p>
          )}
          <p className="field-help" style={{ marginTop: '0.65rem' }}>
            Thông tin được lưu vào trạng thái cấu hình hệ thống (mock / Supabase).
          </p>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Kiểm tra gửi email</h3>
          <p>Lưu trước, rồi gửi email kiểm tra để xác nhận thông tin đăng nhập hoạt động.</p>
        </div>
        <div className="settings-row-ctrl">
          <button type="button" className="btn btn-ghost" disabled={testing} onClick={() => void onTest()}>
            {testing ? 'Đang gửi…' : 'Gửi email kiểm tra tới tài khoản quản trị'}
          </button>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      <div className="form-footer">
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
        </button>
      </div>
    </form>
  );
}
