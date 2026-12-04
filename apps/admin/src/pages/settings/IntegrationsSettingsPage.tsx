import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { formatRelativeVi } from '../../lib/relativeTime';
import {
  aiModelLabel,
  aiModelsFor,
  loadIntegrationsSettings,
  saveIntegrationsSettings,
  testAiConnection,
  type IntegrationsSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function IntegrationsSettingsPage() {
  const [form, setForm] = useState<IntegrationsSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadIntegrationsSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được tích hợp');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function patch(partial: Partial<IntegrationsSettings>) {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  function onJsonPick(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    patch({ firebaseServiceAccountName: file.name });
  }

  async function onTest() {
    if (!form) return;
    setTesting(true);
    try {
      await testAiConnection({
        provider: form.aiProvider,
        model: form.aiModel,
        apiKey: form.aiApiKey,
      });
      patch({ aiConnected: true });
      window.alert('Đã kết nối trợ lý AI thành công.');
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không kiểm tra được kết nối');
    } finally {
      setTesting(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveIntegrationsSettings(form);
      window.alert('Đã lưu cài đặt tích hợp.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  const models = aiModelsFor(form.aiProvider);
  const googleConfigured = Boolean(form.googleServerKey.trim());

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>Tích hợp</h2>
        <p>
          Kết nối dịch vụ bản đồ, thông báo đẩy, trợ lý AI và tiện ích bên ngoài cho toàn bộ nền
          tảng.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Bản đồ &amp; Định vị</h3>
          <p>Nền bản đồ và định tuyến dùng trên trang quản trị cùng ứng dụng.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="choice-cards choice-cards-2">
            <label className={`choice-card${form.mapProvider === 'osm' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="map"
                checked={form.mapProvider === 'osm'}
                onChange={() => patch({ mapProvider: 'osm' })}
              />
              <span>
                <strong>OpenStreetMap</strong>
                <small>
                  Miễn phí / Mã nguồn mở — Dùng bản đồ nền OSM &amp; định tuyến OSRM/Nominatim, không
                  tốn phí API theo lượt.
                </small>
              </span>
            </label>
            <label className={`choice-card${form.mapProvider === 'google' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="map"
                checked={form.mapProvider === 'google'}
                onChange={() => patch({ mapProvider: 'google' })}
              />
              <span>
                <strong>Google Maps</strong>
                <small>Dùng Google Maps Platform cho địa chỉ, khoảng cách và bản đồ quản trị.</small>
              </span>
            </label>
          </div>
          {form.mapProvider === 'google' ? (
            <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
              <div className="field">
                <label htmlFor="g-server">Khóa máy chủ (Server key)</label>
                <input
                  id="g-server"
                  type="password"
                  value={form.googleServerKey}
                  onChange={(e) => patch({ googleServerKey: e.target.value })}
                />
              </div>
              <div className="field">
                <label htmlFor="g-browser">Khóa trình duyệt (không bắt buộc)</label>
                <input
                  id="g-browser"
                  type="password"
                  value={form.googleBrowserKey}
                  onChange={(e) => patch({ googleBrowserKey: e.target.value })}
                />
              </div>
              <div>
                <span className={`badge badge-${googleConfigured ? 'success' : 'muted'}`}>
                  {googleConfigured ? 'Đã cấu hình' : 'Chưa cấu hình'}
                </span>
              </div>
            </div>
          ) : (
            <p className="field-help" style={{ marginTop: '0.75rem' }}>
              OpenStreetMap đang là nhà cung cấp bản đồ hoạt động cho admin và ứng dụng.
            </p>
          )}
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Firebase</h3>
          <p>Thông báo đẩy tới khách hàng và tài xế, cùng phiên phiên bản ứng dụng.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field">
            <label htmlFor="fb-id">Mã dự án (Project ID) *</label>
            <input
              id="fb-id"
              value={form.firebaseProjectId}
              onChange={(e) => patch({ firebaseProjectId: e.target.value })}
              required
            />
          </div>
          <div className="field" style={{ marginTop: '0.75rem' }}>
            <span className="field-label-text">Khóa tài khoản dịch vụ (JSON)</span>
            <div className="website-image-row">
              <div>
                <label className="btn btn-sm">
                  Chọn tệp
                  <input type="file" accept="application/json,.json" hidden onChange={onJsonPick} />
                </label>
                <p className="file-name">
                  {form.firebaseServiceAccountName ?? 'Chưa có tệp nào được chọn'}
                </p>
              </div>
              <span className="badge badge-success">Đã kết nối</span>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Trợ lý AI</h3>
          <p>Nhà cung cấp mô hình, khóa API và các tính năng trợ lý trên bảng quản trị.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="choice-cards" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            {(
              [
                ['openai', 'OpenAI'],
                ['gemini', 'Gemini'],
                ['claude', 'Claude'],
              ] as const
            ).map(([id, label]) => (
              <label key={id} className={`choice-card${form.aiProvider === id ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="ai"
                  checked={form.aiProvider === id}
                  onChange={() => {
                    const nextModels = aiModelsFor(id);
                    patch({
                      aiProvider: id,
                      aiModel: nextModels[0]!,
                      aiConnected: false,
                    });
                  }}
                />
                <span>
                  <strong>{label}</strong>
                </span>
              </label>
            ))}
          </div>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="ai-model">Mô hình</label>
              <select
                id="ai-model"
                value={form.aiModel}
                onChange={(e) => patch({ aiModel: e.target.value })}
              >
                {models.map((m) => (
                  <option key={m} value={m}>
                    {aiModelLabel(m)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="ai-key">Khóa API (API key)</label>
              <input
                id="ai-key"
                type="password"
                value={form.aiApiKey}
                onChange={(e) => patch({ aiApiKey: e.target.value, aiConnected: false })}
                placeholder="Dán khóa API"
              />
            </div>
          </div>
          <div className="ops-actions" style={{ marginTop: '0.65rem' }}>
            <button type="button" className="btn btn-ghost" disabled={testing} onClick={() => void onTest()}>
              {testing ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
            </button>
            <span className={`badge badge-${form.aiConnected ? 'success' : 'muted'}`}>
              {form.aiConnected ? 'Đã kết nối' : 'Chưa kết nối'}
            </span>
          </div>

          <h4 className="settings-subhead" style={{ marginTop: '1.15rem' }}>
            Tính năng AI
          </h4>
          <div className="module-toggle-grid">
            {form.aiFeatures.map((f) => (
              <div key={f.id} className="module-toggle-card" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem' }}>
                  <div>
                    <strong>{f.title}</strong>
                    <small>{f.description}</small>
                  </div>
                  <span className="toggle-switch">
                    <input
                      type="checkbox"
                      checked={f.enabled}
                      onChange={(e) =>
                        patch({
                          aiFeatures: form.aiFeatures.map((x) =>
                            x.id === f.id ? { ...x, enabled: e.target.checked } : x,
                          ),
                        })
                      }
                    />
                    <span className="toggle-track" />
                  </span>
                </div>
                <div className="field" style={{ marginTop: '0.65rem', maxWidth: 280 }}>
                  <label>Mô hình</label>
                  <select
                    value={f.model}
                    disabled={!f.enabled}
                    onChange={(e) =>
                      patch({
                        aiFeatures: form.aiFeatures.map((x) =>
                          x.id === f.id ? { ...x, model: e.target.value } : x,
                        ),
                      })
                    }
                  >
                    <option value="">Giống cấu hình chung trên</option>
                    {models.map((m) => (
                      <option key={m} value={m}>
                        {aiModelLabel(m)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>

          <h4 className="settings-subhead" style={{ marginTop: '1.15rem' }}>
            Chi tiêu AI
          </h4>
          <div className="form-grid-2" style={{ alignItems: 'start' }}>
            <div className="field">
              <label htmlFor="ai-cap">Hạn mức hàng tháng (USD)</label>
              <input
                id="ai-cap"
                type="number"
                min={0}
                step={0.01}
                value={form.aiMonthlyCapUsd}
                onChange={(e) => patch({ aiMonthlyCapUsd: Number(e.target.value) || 0 })}
              />
            </div>
            <div className="spend-card">
              <div className="muted" style={{ fontSize: '0.78rem' }}>
                Đã chi tiêu trong tháng
              </div>
              <strong>USD {form.aiSpentUsd.toFixed(2)}</strong>
              <div className="muted" style={{ fontSize: '0.78rem' }}>
                {form.aiCalls} lần gọi API trợ lý AI
              </div>
            </div>
          </div>
          <div className="table-wrap" style={{ marginTop: '0.75rem' }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Tính năng</th>
                  <th>Mô hình</th>
                  <th>Kết quả</th>
                  <th>Token vào / ra</th>
                  <th>Chi phí</th>
                </tr>
              </thead>
              <tbody>
                {form.aiUsage.map((u) => (
                  <tr key={u.id}>
                    <td>{formatRelativeVi(u.at)}</td>
                    <td>{u.feature}</td>
                    <td>
                      <code>{u.model}</code>
                    </td>
                    <td>{u.result}</td>
                    <td>
                      {u.tokensIn} / {u.tokensOut}
                    </td>
                    <td>USD {u.costUsd.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tiện ích chat website</h3>
          <p>Hiển thị widget chat (Chatwoot) trên trang giới thiệu công khai.</p>
        </div>
        <div className="settings-row-ctrl">
          <label className="toggle-row">
            <span>Hiển thị tiện ích chat trên website</span>
            <span className="toggle-switch">
              <input
                type="checkbox"
                checked={form.chatEnabled}
                onChange={(e) => patch({ chatEnabled: e.target.checked })}
              />
              <span className="toggle-track" />
            </span>
          </label>
          <div className="form-grid-2" style={{ marginTop: '0.85rem' }}>
            <div className="field">
              <label htmlFor="cw-id">Mã Chatwoot</label>
              <input
                id="cw-id"
                value={form.chatwootId}
                onChange={(e) => patch({ chatwootId: e.target.value })}
                disabled={!form.chatEnabled}
              />
            </div>
            <div className="field">
              <label htmlFor="cw-key">Khóa kênh chat</label>
              <input
                id="cw-key"
                type="password"
                value={form.chatwootKey}
                onChange={(e) => patch({ chatwootKey: e.target.value })}
                disabled={!form.chatEnabled}
              />
            </div>
          </div>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      <div className="form-footer">
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
        </button>
      </div>
    </form>
  );
}
