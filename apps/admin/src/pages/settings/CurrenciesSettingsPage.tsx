import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  loadCurrenciesSettings,
  saveCurrenciesSettings,
  type CurrenciesSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function CurrenciesSettingsPage() {
  const [form, setForm] = useState<CurrenciesSettings | null>(null);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadCurrenciesSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được tiền tệ');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!form) return [];
    const needle = q.trim().toLowerCase();
    if (!needle) return form.rates;
    return form.rates.filter(
      (r) =>
        r.code.toLowerCase().includes(needle) ||
        r.name.toLowerCase().includes(needle) ||
        r.symbol.toLowerCase().includes(needle),
    );
  }, [form, q]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveCurrenciesSettings(form);
      window.alert('Đã lưu tiền tệ & tỷ giá.');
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
        <h2>Tiền tệ &amp; Tỷ giá</h2>
        <p>Quản lý tiền tệ báo cáo, tỷ giá quy đổi và quy tắc chuyển đổi số dư ví.</p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tiền tệ báo cáo</h3>
          <p>Đơn vị dùng để tổng hợp doanh thu và báo cáo trên bảng điều khiển.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field" style={{ maxWidth: 240 }}>
            <label htmlFor="report-cur">Tiền tệ báo cáo</label>
            <select
              id="report-cur"
              value={form.reportingCurrency}
              onChange={(e) => setForm({ ...form, reportingCurrency: e.target.value })}
            >
              {form.rates.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Chuyển đổi ví</h3>
          <p>Cho phép quy đổi số dư giữa các loại tiền khi khách / tài xế chuyển thị trường.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Cho phép chuyển đổi số dư ví</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.allowWalletConversion}
                onChange={(e) => setForm({ ...form, allowWalletConversion: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="field" style={{ marginTop: '0.85rem', maxWidth: 240 }}>
            <label htmlFor="conv-fee">Phí chuyển đổi (%)</label>
            <input
              id="conv-fee"
              type="number"
              min={0}
              step={0.1}
              value={form.conversionFeePercent}
              disabled={!form.allowWalletConversion}
              onChange={(e) =>
                setForm({ ...form, conversionFeePercent: Number(e.target.value) || 0 })
              }
            />
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tỷ giá quy đổi</h3>
          <p>
            Tỷ giá quy về tiền tệ báo cáo ({form.reportingCurrency}). Ví dụ: 1 USD = bao nhiêu{' '}
            {form.reportingCurrency}.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="filter-bar">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Tìm mã hoặc tên tiền tệ"
            />
          </div>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tên</th>
                  <th>Ký hiệu</th>
                  <th>Tỷ giá → {form.reportingCurrency}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.code}>
                    <td>
                      <strong>{r.code}</strong>
                    </td>
                    <td>{r.name}</td>
                    <td>{r.symbol}</td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={r.rateToReport}
                        disabled={r.code === form.reportingCurrency}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            rates: form.rates.map((x) =>
                              x.code === r.code
                                ? { ...x, rateToReport: Number(e.target.value) || 0 }
                                : x,
                            ),
                          })
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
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
