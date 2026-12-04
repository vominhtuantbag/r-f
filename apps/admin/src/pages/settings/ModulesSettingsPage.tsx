import { useEffect, useState, type FormEvent } from 'react';
import {
  loadModulesSettings,
  saveModulesSettings,
  type ModulesSettings,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

const SERVICE_TOGGLES: Array<{
  key: keyof ModulesSettings;
  title: string;
  desc: string;
}> = [
  {
    key: 'rides',
    title: 'Đặt xe',
    desc: 'Chuyến xe theo yêu cầu từ ứng dụng khách hàng và điều phối qua điện thoại.',
  },
  {
    key: 'parcels',
    title: 'Giao hàng / Bưu kiện',
    desc: 'Đơn gửi bưu kiện kèm xác nhận giao hàng.',
  },
  {
    key: 'intercity',
    title: 'Liên tỉnh',
    desc: 'Chuyến liên tỉnh theo tuyến cố định và khung giờ.',
  },
  {
    key: 'food',
    title: 'Giao đồ ăn',
    desc: 'Đơn quán ăn do tài xế giao. Quán và đơn hiện có không bị ảnh hưởng khi tắt.',
  },
];

export function ModulesSettingsPage() {
  const [form, setForm] = useState<ModulesSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadModulesSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được cài đặt');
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
      await saveModulesSettings(form);
      window.alert('Đã lưu cài đặt mô-đun.');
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
        <h2>Mô-đun dịch vụ</h2>
        <p>
          Các dịch vụ khách hàng có thể đặt. Tắt một mô-đun chỉ chặn tạo đơn/chuyến mới; các chuyến
          và đơn đang chạy vẫn hoàn tất bình thường.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Dịch vụ</h3>
          <p>
            Mô-đun tắt sẽ biến mất khỏi màn hình chính ứng dụng khách, menu quản trị và các mục cài
            đặt liên quan.
          </p>
        </div>
        <div className="settings-row-ctrl module-toggle-grid">
          {SERVICE_TOGGLES.map((t) => (
            <label key={t.key} className="module-toggle-card">
              <div>
                <strong>{t.title}</strong>
                <small>{t.desc}</small>
              </div>
              <span className="toggle-switch">
                <input
                  type="checkbox"
                  checked={form[t.key]}
                  onChange={(e) => setForm({ ...form, [t.key]: e.target.checked })}
                />
                <span className="toggle-track" />
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Gói hội viên</h3>
          <p>Gói đăng ký khách hàng mua để nhận ưu đãi và miễn phí giao hàng.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="module-toggle-card">
            <div>
              <strong>Gói hội viên / Đăng ký</strong>
              <small>
                Hiển thị gói trong hồ sơ khách hàng. Khi tắt, không ai bắt đầu hội viên mới; gói đang
                có vẫn chạy đến hết hạn.
              </small>
            </div>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.subscriptions}
                onChange={(e) => setForm({ ...form, subscriptions: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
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
