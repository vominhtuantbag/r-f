import { useEffect, useState, type FormEvent } from 'react';
import {
  loadPaymentsSettings,
  savePaymentsSettings,
  type PaymentsSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function PaymentsSettingsPage() {
  const [form, setForm] = useState<PaymentsSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadPaymentsSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được thanh toán');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function toggleGateway(id: string, enabled: boolean) {
    if (!form) return;
    setForm({
      ...form,
      gateways: form.gateways.map((g) => (g.id === id ? { ...g, enabled } : g)),
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await savePaymentsSettings(form);
      window.alert('Đã lưu cài đặt thanh toán.');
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
        <h2>Thanh toán</h2>
        <p>
          Cách khách hàng thanh toán và cách ví hoạt động. Tiền mặt luôn khả dụng; hãy bật các cổng
          thanh toán bạn đã có tài khoản.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Cổng thanh toán</h3>
          <p>
            Mỗi cổng có trang cấu hình khóa thử nghiệm / thật và webhook. Chỉ bật được khi đã điền
            đủ thông tin cho chế độ đang chọn.
          </p>
        </div>
        <div className="settings-row-ctrl gateway-grid">
          {form.gateways.map((g) => (
            <div key={g.id} className="gateway-card">
              <div className="gateway-card-head">
                <strong>{g.name}</strong>
                <span className={`badge badge-${g.enabled ? 'success' : 'muted'}`}>
                  {g.enabled ? 'Đang bật' : 'Đang tắt'}
                </span>
              </div>
              <p className="muted" style={{ fontSize: '0.82rem', margin: '0.35rem 0 0.55rem' }}>
                {g.description}
              </p>
              <div className="gateway-badges">
                <span className="badge badge-muted">Chế độ thử nghiệm</span>
                {!g.hasCredentials ? (
                  <span className="badge badge-danger">Thiếu thông tin cấu hình</span>
                ) : null}
              </div>
              <label className="toggle-row" style={{ marginTop: '0.75rem' }}>
                <span style={{ fontSize: '0.84rem' }}>Bật cổng này</span>
                <span className="toggle-switch">
                  <input
                    type="checkbox"
                    checked={g.enabled}
                    disabled={!g.hasCredentials && !g.enabled}
                    onChange={(e) => {
                      if (e.target.checked && !g.hasCredentials) {
                        window.alert('Vui lòng cấu hình khóa trước khi bật cổng này.');
                        return;
                      }
                      toggleGateway(g.id, e.target.checked);
                    }}
                  />
                  <span className="toggle-track" />
                </span>
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Hạn mức ví</h3>
          <p>
            Nạp ví trong ứng dụng cho khách hàng, và mức âm tối đa số dư tài xế trước khi phải tất
            toán.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr 1fr' }}>
            <div className="field">
              <label htmlFor="min-top">Nạp tối thiểu *</label>
              <input
                id="min-top"
                type="number"
                min={0}
                value={form.minTopUp}
                onChange={(e) => setForm({ ...form, minTopUp: Number(e.target.value) || 0 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="max-top">Nạp tối đa *</label>
              <input
                id="max-top"
                type="number"
                min={0}
                value={form.maxTopUp}
                onChange={(e) => setForm({ ...form, maxTopUp: Number(e.target.value) || 0 })}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="min-drv">Số dư tài xế tối thiểu *</label>
              <input
                id="min-drv"
                type="number"
                value={form.minDriverBalance}
                onChange={(e) =>
                  setForm({ ...form, minDriverBalance: Number(e.target.value) || 0 })
                }
                required
              />
              <p className="field-help">Cho phép âm để chuyến tiền mặt tạo nợ tạm.</p>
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
