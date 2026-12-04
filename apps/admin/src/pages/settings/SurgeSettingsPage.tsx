import { useEffect, useState, type FormEvent } from 'react';
import {
  loadSurgeSettings,
  saveSurgeSettings,
  WEEKDAY_LABELS,
  type PeakWindow,
  type SurgeSettings,
  type SurgeThreshold,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function SurgeSettingsPage() {
  const [form, setForm] = useState<SurgeSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadSurgeSettings();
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

  function patch(partial: Partial<SurgeSettings>) {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  function addThreshold() {
    if (!form) return;
    const row: SurgeThreshold = {
      id: `th-${Date.now()}`,
      ratio: 0.5,
      multiplier: 1.5,
    };
    patch({ thresholds: [...form.thresholds, row] });
  }

  function updateThreshold(id: string, partial: Partial<SurgeThreshold>) {
    if (!form) return;
    patch({
      thresholds: form.thresholds.map((t) => (t.id === id ? { ...t, ...partial } : t)),
    });
  }

  function removeThreshold(id: string) {
    if (!form) return;
    patch({ thresholds: form.thresholds.filter((t) => t.id !== id) });
  }

  function addPeak() {
    if (!form) return;
    const row: PeakWindow = {
      id: `pk-${Date.now()}`,
      label: 'Giờ cao điểm mới',
      dayFrom: 1,
      dayTo: 5,
      timeFrom: '07:00',
      timeTo: '09:00',
      multiplier: 1.3,
    };
    patch({ peaks: [...form.peaks, row] });
  }

  function updatePeak(id: string, partial: Partial<PeakWindow>) {
    if (!form) return;
    patch({ peaks: form.peaks.map((p) => (p.id === id ? { ...p, ...partial } : p)) });
  }

  function removePeak(id: string) {
    if (!form) return;
    patch({ peaks: form.peaks.filter((p) => p.id !== id) });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveSurgeSettings(form);
      window.alert('Đã lưu cài đặt giá đột biến.');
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
        <h2>Giá đột biến</h2>
        <p>
          Tự động tăng giá khi nhu cầu vượt nguồn tài xế khả dụng và trong khung giờ cao điểm cố
          định. Khi nhiều quy tắc cùng áp dụng, hệ số cao nhất sẽ được chọn.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tăng giá theo nhu cầu</h3>
          <p>
            Nhân giá cước khi số yêu cầu chuyến nhiều hơn tài xế đang online trong khu vực. 1,0
            nghĩa là không đổi; 2,0 gấp đôi giá.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Bật tăng giá theo nhu cầu</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.demandEnabled}
                onChange={(e) => patch({ demandEnabled: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="form-grid-2" style={{ marginTop: '0.85rem', gridTemplateColumns: '1fr 1fr 1fr' }}>
            <div className="field">
              <label htmlFor="min-m">Hệ số tối thiểu *</label>
              <input
                id="min-m"
                type="number"
                min={1}
                step={0.1}
                value={form.minMultiplier}
                onChange={(e) => patch({ minMultiplier: Number(e.target.value) || 1 })}
                required
                disabled={!form.demandEnabled}
              />
            </div>
            <div className="field">
              <label htmlFor="max-m">Hệ số tối đa *</label>
              <input
                id="max-m"
                type="number"
                min={1}
                step={0.1}
                value={form.maxMultiplier}
                onChange={(e) => patch({ maxMultiplier: Number(e.target.value) || 1 })}
                required
                disabled={!form.demandEnabled}
              />
            </div>
            <div className="field">
              <label htmlFor="step-m">Bước cộng thêm bán kính tìm kiếm *</label>
              <input
                id="step-m"
                type="number"
                min={0}
                step={0.05}
                value={form.radiusStepExtra}
                onChange={(e) => patch({ radiusStepExtra: Number(e.target.value) || 0 })}
                required
                disabled={!form.demandEnabled}
              />
              <p className="field-help">Cộng thêm mỗi lần bán kính tìm tài xế tăng.</p>
            </div>
          </div>

          <div style={{ marginTop: '1rem' }}>
            <h4 className="settings-subhead">Ngưỡng nhu cầu</h4>
            <p className="field-help" style={{ marginBottom: '0.65rem' }}>
              Tỷ lệ tài xế/khách dưới mức này sẽ áp dụng hệ số. Ví dụ: tỷ lệ 0,5 → 1,5×.
            </p>
            {form.thresholds.map((t) => (
              <div key={t.id} className="surge-threshold-row">
                <div className="field">
                  <label>Tỷ lệ tài xế / khách</label>
                  <input
                    type="number"
                    min={0}
                    step={0.05}
                    value={t.ratio}
                    disabled={!form.demandEnabled}
                    onChange={(e) =>
                      updateThreshold(t.id, { ratio: Number(e.target.value) || 0 })
                    }
                  />
                </div>
                <div className="field">
                  <label>Hệ số</label>
                  <input
                    type="number"
                    min={1}
                    step={0.1}
                    value={t.multiplier}
                    disabled={!form.demandEnabled}
                    onChange={(e) =>
                      updateThreshold(t.id, { multiplier: Number(e.target.value) || 1 })
                    }
                  />
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm band-remove"
                  disabled={!form.demandEnabled}
                  onClick={() => removeThreshold(t.id)}
                >
                  Xóa
                </button>
              </div>
            ))}
            <button
              type="button"
              className="link-btn"
              disabled={!form.demandEnabled}
              onClick={addThreshold}
            >
              + Thêm ngưỡng
            </button>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Giờ cao điểm</h3>
          <p>
            Hệ số cố định cho khung giờ đông, ví dụ giờ đi làm trong tuần hoặc cuối tuần, theo múi
            giờ nền tảng.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Bật tính giá giờ cao điểm</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.peakEnabled}
                onChange={(e) => patch({ peakEnabled: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>

          {form.peaks.map((p) => (
            <div key={p.id} className="peak-window-card">
              <div className="field">
                <label>Nhãn</label>
                <input
                  value={p.label}
                  disabled={!form.peakEnabled}
                  onChange={(e) => updatePeak(p.id, { label: e.target.value })}
                />
              </div>
              <div className="form-grid-2">
                <div className="field">
                  <label>Từ ngày</label>
                  <select
                    value={p.dayFrom}
                    disabled={!form.peakEnabled}
                    onChange={(e) => updatePeak(p.id, { dayFrom: Number(e.target.value) })}
                  >
                    {WEEKDAY_LABELS.map((label, i) => (
                      <option key={label} value={i}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Đến ngày</label>
                  <select
                    value={p.dayTo}
                    disabled={!form.peakEnabled}
                    onChange={(e) => updatePeak(p.id, { dayTo: Number(e.target.value) })}
                  >
                    {WEEKDAY_LABELS.map((label, i) => (
                      <option key={label} value={i}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>Từ giờ</label>
                  <input
                    type="time"
                    value={p.timeFrom}
                    disabled={!form.peakEnabled}
                    onChange={(e) => updatePeak(p.id, { timeFrom: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Đến giờ</label>
                  <input
                    type="time"
                    value={p.timeTo}
                    disabled={!form.peakEnabled}
                    onChange={(e) => updatePeak(p.id, { timeTo: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label>Hệ số</label>
                  <input
                    type="number"
                    min={1}
                    step={0.1}
                    value={p.multiplier}
                    disabled={!form.peakEnabled}
                    onChange={(e) =>
                      updatePeak(p.id, { multiplier: Number(e.target.value) || 1 })
                    }
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm band-remove"
                disabled={!form.peakEnabled}
                onClick={() => removePeak(p.id)}
              >
                Xóa khung giờ
              </button>
            </div>
          ))}

          <button
            type="button"
            className="link-btn"
            style={{ marginTop: '0.65rem' }}
            disabled={!form.peakEnabled}
            onClick={addPeak}
          >
            + Thêm khung giờ cao điểm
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
