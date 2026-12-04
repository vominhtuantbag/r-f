import { useEffect, useState, type FormEvent } from 'react';
import {
  loadRealtimeSettings,
  saveRealtimeSettings,
  type RealtimeSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function RealtimeSettingsPage() {
  const [form, setForm] = useState<RealtimeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadRealtimeSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được thời gian thực');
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
      await saveRealtimeSettings(form);
      window.alert('Đã lưu cài đặt thời gian thực.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  const activeLabel =
    form.provider === 'firebase'
      ? 'Firebase (Cloud Firestore) đang truyền trạng thái chuyến trực tiếp.'
      : 'Pusher Channels đang truyền trạng thái chuyến trực tiếp.';

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>Thời gian thực</h2>
        <p>
          Cách trạng thái chuyến xe trực tiếp truyền đến ứng dụng khách hàng và tài xế: tìm xe, tài
          xế báo giá, vị trí tài xế và mọi thay đổi trạng thái.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Nhà cung cấp đang hoạt động</h3>
          <p>Chat chuyến vẫn dùng Firestore bất kể lựa chọn bên dưới.</p>
        </div>
        <div className="settings-row-ctrl">
          <span className="badge badge-success">● {activeLabel}</span>
          <div className="choice-cards choice-cards-2" style={{ marginTop: '0.85rem' }}>
            <label className={`choice-card${form.provider === 'firebase' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="rt"
                checked={form.provider === 'firebase'}
                onChange={() => setForm({ ...form, provider: 'firebase' })}
              />
              <span>
                <strong>Firebase (Cloud Firestore)</strong>
                <small>
                  Ứng dụng lắng nghe tài liệu Firestore bằng dự án Firebase và tài khoản dịch vụ
                  trong mục Tích hợp.
                </small>
              </span>
            </label>
            <label className={`choice-card${form.provider === 'pusher' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="rt"
                checked={form.provider === 'pusher'}
                onChange={() => setForm({ ...form, provider: 'pusher' })}
              />
              <span>
                <strong>Pusher Channels</strong>
                <small>Lưu bốn khóa Pusher bên dưới để dùng nhà cung cấp này.</small>
              </span>
            </label>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Khóa Pusher</h3>
          <p>
            Lấy từ{' '}
            <a href="https://dashboard.pusher.com/" target="_blank" rel="noreferrer">
              Bảng điều khiển Pusher ↗
            </a>
            .
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="p-app">ID ứng dụng (App ID)</label>
              <input
                id="p-app"
                value={form.pusherAppId}
                onChange={(e) => setForm({ ...form, pusherAppId: e.target.value })}
                disabled={form.provider !== 'pusher'}
              />
            </div>
            <div className="field">
              <label htmlFor="p-cluster">Cụm (Cluster)</label>
              <input
                id="p-cluster"
                value={form.pusherCluster}
                onChange={(e) => setForm({ ...form, pusherCluster: e.target.value })}
                disabled={form.provider !== 'pusher'}
              />
              <p className="field-help">Ví dụ: eu, ap1 hoặc mt1.</p>
            </div>
            <div className="field">
              <label htmlFor="p-key">Khóa (Key)</label>
              <input
                id="p-key"
                value={form.pusherKey}
                onChange={(e) => setForm({ ...form, pusherKey: e.target.value })}
                disabled={form.provider !== 'pusher'}
              />
              <p className="field-help">Công khai; ứng dụng kết nối bằng khóa này.</p>
            </div>
            <div className="field">
              <label htmlFor="p-secret">Bí mật (Secret)</label>
              <input
                id="p-secret"
                type="password"
                value={form.pusherSecret}
                onChange={(e) => setForm({ ...form, pusherSecret: e.target.value })}
                disabled={form.provider !== 'pusher'}
                placeholder="Dán secret"
              />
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
