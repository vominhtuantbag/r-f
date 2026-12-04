import { useEffect, useState, type FormEvent } from 'react';
import {
  loadRidesSettings,
  saveRidesSettings,
  type RidesSettings,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function RidesSettingsPage() {
  const [form, setForm] = useState<RidesSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadRidesSettings();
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
      await saveRidesSettings(form);
      window.alert('Đã lưu cài đặt đặt xe.');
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
        <h2>Đặt xe</h2>
        <p>Cách tính giá cước, tìm tài xế và kiểm tra an toàn chuyến đi.</p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Chế độ định giá</h3>
          <p>
            Giá cố định: tài xế nhận chuyến đầu tiên với giá ước tính. Báo giá: tài xế gửi đề nghị
            và khách chọn một mức.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="choice-cards choice-cards-2">
            <label className={`choice-card${form.pricingMode === 'fixed' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="pricing"
                checked={form.pricingMode === 'fixed'}
                onChange={() => setForm({ ...form, pricingMode: 'fixed' })}
              />
              <span>
                <strong>Giá cố định</strong>
                <small>Giá trước từ biểu phí loại xe và hệ số đột biến.</small>
              </span>
            </label>
            <label className={`choice-card${form.pricingMode === 'bidding' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="pricing"
                checked={form.pricingMode === 'bidding'}
                onChange={() => setForm({ ...form, pricingMode: 'bidding' })}
              />
              <span>
                <strong>Tài xế báo giá / Đấu giá</strong>
                <small>Tài xế gửi giá trong hạn mức; khách chấp nhận một đề nghị.</small>
              </span>
            </label>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tìm tài xế</h3>
          <p>
            Phạm vi và thời gian tìm tài xế ở chế độ giá cố định. Bán kính tăng mỗi phút đến khi hết
            hạn.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <div className="field">
              <label htmlFor="ride-time">Giới hạn thời gian tìm (phút) *</label>
              <input
                id="ride-time"
                type="number"
                min={1}
                value={form.searchTimeMinutes}
                onChange={(e) =>
                  setForm({ ...form, searchTimeMinutes: Number(e.target.value) || 1 })
                }
                required
              />
            </div>
            <div className="field">
              <label htmlFor="ride-radius">Bán kính khởi đầu (km) *</label>
              <input
                id="ride-radius"
                type="number"
                min={0.1}
                step={0.1}
                value={form.startRadiusKm}
                onChange={(e) =>
                  setForm({ ...form, startRadiusKm: Number(e.target.value) || 0.1 })
                }
                required
              />
            </div>
            <div className="field">
              <label htmlFor="ride-inc">Mức tăng bán kính mỗi phút (km) *</label>
              <input
                id="ride-inc"
                type="number"
                min={0}
                step={0.1}
                value={form.radiusIncreaseKm}
                onChange={(e) =>
                  setForm({ ...form, radiusIncreaseKm: Number(e.target.value) || 0 })
                }
                required
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Mã bắt đầu chuyến</h3>
          <p>
            Mã 4 số hiện cho khách khi tài xế đến điểm đón. Tài xế phải nhập mã để bắt đầu chuyến,
            tránh đón nhầm khách.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Yêu cầu mã 4 số trước khi bắt đầu chuyến đi</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.requireStartCode}
                onChange={(e) => setForm({ ...form, requireStartCode: e.target.checked })}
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
