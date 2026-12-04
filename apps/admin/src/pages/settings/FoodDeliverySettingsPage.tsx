import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  loadFoodDeliverySettings,
  saveFoodDeliverySettings,
  type FoodDeliverySettings,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function FoodDeliverySettingsPage() {
  const [form, setForm] = useState<FoodDeliverySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadFoodDeliverySettings();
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

  function patch(partial: Partial<FoodDeliverySettings>) {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveFoodDeliverySettings(form);
      window.alert('Đã lưu cài đặt giao đồ ăn.');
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
        <h2>Giao đồ ăn</h2>
        <p>
          Cấu hình vận hành giao đồ ăn toàn hệ thống. Loại hình giao và phí theo vùng vẫn quản lý tại{' '}
          <Link to="/food-delivery">Hệ thống giao đồ ăn</Link>.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Điều phối</h3>
          <p>Cách gán tài xế và giới hạn thời gian quán chuẩn bị món.</p>
        </div>
        <div className="settings-row-ctrl module-toggle-grid">
          <label className="module-toggle-card">
            <div>
              <strong>Tự gán tài xế</strong>
              <small>Hệ thống đề xuất tài xế gần quán khi đơn sẵn sàng giao.</small>
            </div>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.autoAssignDriver}
                onChange={(e) => patch({ autoAssignDriver: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <label className="module-toggle-card">
            <div>
              <strong>Cho phép đặt trước</strong>
              <small>Khách có thể chọn giờ nhận món trong tương lai.</small>
            </div>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.allowScheduledOrders}
                onChange={(e) => patch({ allowScheduledOrders: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span>Thời gian chuẩn bị tối đa (phút)</span>
            <input
              type="number"
              min={5}
              max={180}
              value={form.maxPrepMinutes}
              onChange={(e) => patch({ maxPrepMinutes: Number(e.target.value) || 0 })}
            />
          </label>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Phí giao mặc định</h3>
          <p>Mức phí nền khi loại hình giao chưa ghi đè; miễn phí khi đơn đủ ngưỡng.</p>
        </div>
        <div className="settings-row-ctrl" style={{ display: 'grid', gap: '0.75rem' }}>
          <label className="field" style={{ margin: 0 }}>
            <span>Phí giao mặc định (đ)</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={form.defaultDeliveryFeeMinor}
              onChange={(e) => patch({ defaultDeliveryFeeMinor: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="field" style={{ margin: 0 }}>
            <span>Miễn phí giao từ đơn (đ)</span>
            <input
              type="number"
              min={0}
              step={1000}
              value={form.freeDeliveryMinOrderMinor}
              onChange={(e) => patch({ freeDeliveryMinOrderMinor: Number(e.target.value) || 0 })}
            />
          </label>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Xác nhận nhận hàng</h3>
          <p>Yêu cầu tài xế chụp ảnh khi lấy món tại quán.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="module-toggle-card">
            <div>
              <strong>Bắt buộc ảnh lấy hàng</strong>
              <small>Tài xế phải gửi ảnh trước khi bắt đầu giao.</small>
            </div>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.requirePickupPhoto}
                onChange={(e) => patch({ requirePickupPhoto: e.target.checked })}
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
