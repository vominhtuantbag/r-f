import { useEffect, useState, type FormEvent } from 'react';
import {
  loadSecuritySettings,
  saveSecuritySettings,
  type SecuritySettings,
  type TwoFactorPolicy,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function SecuritySettingsPage() {
  const [form, setForm] = useState<SecuritySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadSecuritySettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được bảo mật');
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
      await saveSecuritySettings(form);
      window.alert('Đã lưu cài đặt bảo mật.');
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
        <h2>Bảo mật</h2>
        <p>
          Cách quản trị viên đăng nhập vào bảng quản trị: xác thực hai yếu tố, số lần đăng nhập sai
          và thời hạn phiên đăng nhập. Chỉ Chủ sở hữu mới có thể thay đổi các mục này.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Xác thực hai yếu tố</h3>
          <p>
            Quản trị viên nhập mã từ ứng dụng xác thực sau mật khẩu. Mỗi người tự thiết lập trong Hồ
            sơ của tôi; nếu bắt buộc mà chưa bật sẽ bị chuyển tới đó trước khi làm việc khác. Hiện
            chưa có quản trị viên nào đang bật.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="choice-cards">
            {(
              [
                {
                  id: 'optional' as TwoFactorPolicy,
                  title: 'Tùy chọn',
                  desc: 'Mỗi quản trị viên tự quyết định trong hồ sơ của mình.',
                },
                {
                  id: 'owners' as TwoFactorPolicy,
                  title: 'Bắt buộc với Chủ sở hữu',
                  desc: 'Chủ sở hữu chưa thiết lập sẽ được yêu cầu ở lần truy cập trang tiếp theo.',
                },
                {
                  id: 'everyone' as TwoFactorPolicy,
                  title: 'Bắt buộc với mọi người',
                  desc: 'Mọi quản trị viên, bất kể vai trò.',
                },
              ] as const
            ).map((o) => (
              <label
                key={o.id}
                className={`choice-card${form.twoFactorPolicy === o.id ? ' is-on' : ''}`}
              >
                <input
                  type="radio"
                  name="2fa"
                  checked={form.twoFactorPolicy === o.id}
                  onChange={() => setForm({ ...form, twoFactorPolicy: o.id })}
                />
                <span>
                  <strong>{o.title}</strong>
                  <small>{o.desc}</small>
                </span>
              </label>
            ))}
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Đăng nhập thất bại</h3>
          <p>
            Sau số lần sai mật khẩu hoặc mã cho một email từ một địa chỉ, đăng nhập sẽ bị khóa với
            cặp email + địa chỉ đó. Quản trị viên khác và địa chỉ khác không bị ảnh hưởng.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="lock-att">Số lần sai trước khi khóa *</label>
              <input
                id="lock-att"
                type="number"
                min={3}
                max={20}
                value={form.lockoutAttempts}
                onChange={(e) =>
                  setForm({ ...form, lockoutAttempts: Number(e.target.value) || 3 })
                }
                required
              />
              <p className="field-help">Từ 3 đến 20.</p>
            </div>
            <div className="field">
              <label htmlFor="lock-min">Thời gian khóa (phút) *</label>
              <input
                id="lock-min"
                type="number"
                min={1}
                max={1440}
                value={form.lockoutMinutes}
                onChange={(e) =>
                  setForm({ ...form, lockoutMinutes: Number(e.target.value) || 1 })
                }
                required
              />
              <p className="field-help">Tối đa 1440 (một ngày).</p>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Phiên đăng nhập</h3>
          <p>
            Để trống nếu không giới hạn. Khi có bất kỳ giới hạn nào, tùy chọn «Ghi nhớ đăng nhập»
            sẽ ẩn trên trang đăng nhập.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="idle">Tự đăng xuất khi không hoạt động (phút)</label>
              <input
                id="idle"
                type="number"
                min={5}
                max={120}
                placeholder="Không giới hạn"
                value={form.inactivityMinutes ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    inactivityMinutes:
                      e.target.value === '' ? null : Number(e.target.value) || null,
                  })
                }
              />
              <p className="field-help">
                Từ 5 đến 120. Không giới hạn thì máy chủ vẫn đăng xuất sau 120 phút không hoạt động.
              </p>
            </div>
            <div className="field">
              <label htmlFor="max-sess">Thời lượng phiên tối đa (giờ)</label>
              <input
                id="max-sess"
                type="number"
                min={1}
                max={720}
                placeholder="Không giới hạn"
                value={form.maxSessionHours ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    maxSessionHours:
                      e.target.value === '' ? null : Number(e.target.value) || null,
                  })
                }
              />
              <p className="field-help">
                Phải đăng nhập lại sau khoảng này, kể cả khi vẫn đang hoạt động. Tối đa 720 (30
                ngày).
              </p>
            </div>
          </div>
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
