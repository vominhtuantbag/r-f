import { useEffect, useState, type FormEvent } from 'react';
import {
  loadParcelsSettings,
  PARCEL_PROOF_LABELS,
  saveParcelsSettings,
  type ParcelProofType,
  type ParcelsSettings,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function ParcelsSettingsPage() {
  const [form, setForm] = useState<ParcelsSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadParcelsSettings();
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

  function patch(partial: Partial<ParcelsSettings>) {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveParcelsSettings(form);
      window.alert('Đã lưu cài đặt giao hàng.');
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
        <h2>Giao hàng</h2>
        <p>Bảng giá, xác nhận giao hàng, thu hộ COD, bảo hiểm và giới hạn cho đơn giao bưu kiện.</p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Giá theo kích thước</h3>
          <p>Hệ số nhân trên cước theo khoảng cách theo từng kích thước bưu kiện.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {(
              [
                ['sizeDocument', 'Tài liệu *'],
                ['sizeSmall', 'Nhỏ *'],
                ['sizeMedium', 'Vừa *'],
                ['sizeLarge', 'Lớn *'],
                ['sizeXl', 'Rất lớn *'],
              ] as const
            ).map(([key, label]) => (
              <div className="field" key={key}>
                <label htmlFor={key}>{label}</label>
                <input
                  id={key}
                  type="number"
                  min={0}
                  step={0.05}
                  value={form[key]}
                  onChange={(e) => patch({ [key]: Number(e.target.value) || 0 })}
                  required
                />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Xác nhận giao hàng</h3>
          <p>Những gì tài xế giao hàng phải thu thập trước khi đánh dấu đã giao.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field">
            <label htmlFor="proof">Loại xác nhận mặc định</label>
            <select
              id="proof"
              value={form.defaultProof}
              onChange={(e) => patch({ defaultProof: e.target.value as ParcelProofType })}
            >
              {(Object.keys(PARCEL_PROOF_LABELS) as ParcelProofType[]).map((k) => (
                <option key={k} value={k}>
                  {PARCEL_PROOF_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
          <label className="toggle-row" style={{ marginTop: '0.85rem' }}>
            <span>Yêu cầu xác nhận trước khi đánh dấu đã giao</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.requireProof}
                onChange={(e) => patch({ requireProof: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <label className="toggle-row" style={{ marginTop: '0.65rem' }}>
            <span>Yêu cầu chụp ảnh bưu kiện khi lấy hàng</span>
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

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Thu hộ (COD)</h3>
          <p>Tài xế thu tiền hộ và chuyển cho người gửi.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Cho phép thu hộ COD</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.allowCod}
                onChange={(e) => patch({ allowCod: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="cod-fee">Phí dịch vụ (% số tiền) *</label>
              <input
                id="cod-fee"
                type="number"
                min={0}
                step={0.1}
                value={form.codFeePercent}
                onChange={(e) => patch({ codFeePercent: Number(e.target.value) || 0 })}
                required
                disabled={!form.allowCod}
              />
            </div>
            <div className="field">
              <label htmlFor="cod-max">Giá trị tối đa *</label>
              <input
                id="cod-max"
                type="number"
                min={0}
                step={1000}
                value={form.codMaxAmount}
                onChange={(e) => patch({ codMaxAmount: Number(e.target.value) || 0 })}
                required
                disabled={!form.allowCod}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Bảo hiểm</h3>
          <p>Gói bảo hiểm tùy chọn người gửi có thể thêm.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Cung cấp gói bảo hiểm</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.offerInsurance}
                onChange={(e) => patch({ offerInsurance: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="ins-fee">Phí bảo hiểm (% giá trị khai báo) *</label>
              <input
                id="ins-fee"
                type="number"
                min={0}
                step={0.1}
                value={form.insurancePremiumPercent}
                onChange={(e) => patch({ insurancePremiumPercent: Number(e.target.value) || 0 })}
                required
                disabled={!form.offerInsurance}
              />
            </div>
            <div className="field">
              <label htmlFor="ins-max">Giá trị khai báo tối đa *</label>
              <input
                id="ins-max"
                type="number"
                min={0}
                step={1000}
                value={form.insuranceMaxValue}
                onChange={(e) => patch({ insuranceMaxValue: Number(e.target.value) || 0 })}
                required
                disabled={!form.offerInsurance}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Giới hạn & xử lý</h3>
          <p>Khối lượng, điểm dừng và hàng hóa cấm gửi.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <div className="field">
              <label htmlFor="max-kg">Khối lượng tối đa (kg) *</label>
              <input
                id="max-kg"
                type="number"
                min={1}
                value={form.maxWeightKg}
                onChange={(e) => patch({ maxWeightKg: Number(e.target.value) || 1 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="attempts">Số lần giao trước khi hoàn hàng *</label>
              <input
                id="attempts"
                type="number"
                min={1}
                value={form.deliveryAttempts}
                onChange={(e) => patch({ deliveryAttempts: Number(e.target.value) || 1 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="return-fee">Phí hoàn hàng (% giá cước) *</label>
              <input
                id="return-fee"
                type="number"
                min={0}
                value={form.returnFeePercent}
                onChange={(e) => patch({ returnFeePercent: Number(e.target.value) || 0 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="wait">Thời gian chờ miễn phí (phút) *</label>
              <input
                id="wait"
                type="number"
                min={0}
                value={form.freeWaitingMinutes}
                onChange={(e) => patch({ freeWaitingMinutes: Number(e.target.value) || 0 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="drops">Số điểm dừng giao tối đa *</label>
              <input
                id="drops"
                type="number"
                min={1}
                value={form.maxDropoffs}
                onChange={(e) => patch({ maxDropoffs: Number(e.target.value) || 1 })}
                required
              />
            </div>
          </div>
          <label className="toggle-row" style={{ marginTop: '0.85rem' }}>
            <span>Cho phép nhiều điểm dừng</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.allowMultipleDropoffs}
                onChange={(e) => patch({ allowMultipleDropoffs: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="banned">Hàng hóa cấm gửi</label>
            <textarea
              id="banned"
              rows={4}
              value={form.prohibitedItems}
              onChange={(e) => patch({ prohibitedItems: e.target.value })}
            />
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
