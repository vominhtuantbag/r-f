import { useEffect, useState, type FormEvent } from 'react';
import {
  loadLocalisationSettings,
  saveLocalisationSettings,
  TIMEZONE_OPTIONS,
  type LanguageRow,
  type LocalisationSettings,
  type TextDirection,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function LocalisationSettingsPage() {
  const [form, setForm] = useState<LocalisationSettings | null>(null);
  const [code, setCode] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nativeName, setNativeName] = useState('');
  const [direction, setDirection] = useState<TextDirection>('ltr');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadLocalisationSettings();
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

  async function persist(next: LocalisationSettings, msg = 'Đã lưu cài đặt ngôn ngữ & địa phương.') {
    setSaving(true);
    setError(null);
    try {
      await saveLocalisationSettings(next);
      setForm(next);
      window.alert(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  function statusLabel(s: LanguageRow['status']): string {
    if (s === 'default') return 'Mặc định';
    if (s === 'active') return 'Đang bật';
    return 'Tắt';
  }

  function updateLang(id: string, patch: Partial<LanguageRow>) {
    if (!form) return;
    setForm({
      ...form,
      languages: form.languages.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    });
  }

  function addLanguage(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    const c = code.trim().toLowerCase();
    if (!c || !nameEn.trim() || !nativeName.trim()) {
      window.alert('Vui lòng điền đủ mã ngôn ngữ, tên tiếng Anh và tên bản địa.');
      return;
    }
    if (form.languages.some((l) => l.code === c)) {
      window.alert('Mã ngôn ngữ đã tồn tại.');
      return;
    }
    const row: LanguageRow = {
      id: c,
      code: c,
      nameEn: nameEn.trim(),
      nativeName: nativeName.trim(),
      direction,
      websitePct: 0,
      status: 'active',
    };
    void persist(
      { ...form, languages: [...form.languages, row] },
      'Đã thêm ngôn ngữ. Bạn có thể dịch website từ liên kết Dịch.',
    );
    setCode('');
    setNameEn('');
    setNativeName('');
    setDirection('ltr');
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  return (
    <div className="settings-main">
      <header className="settings-block-head">
        <h2>Ngôn ngữ & Địa phương</h2>
        <p>Múi giờ và các ngôn ngữ mà website cùng ứng dụng hỗ trợ.</p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Múi giờ</h3>
          <p>
            Đồng hồ quản trị ảnh hưởng tới báo cáo, giờ cao điểm và mốc thời gian trên nhật ký.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field">
            <label htmlFor="tz">Múi giờ</label>
            <select
              id="tz"
              value={form.timeZone}
              onChange={(e) => setForm({ ...form, timeZone: e.target.value })}
            >
              {TIMEZONE_OPTIONS.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
          </div>
          <label className="toggle-row" style={{ marginTop: '1rem' }}>
            <span>Cho phép khách hàng và tài xế tự chọn ngôn ngữ trên ứng dụng</span>
            <label className="toggle-switch">
              <input
                type="checkbox"
                checked={form.allowAppLanguageChoice}
                onChange={(e) => setForm({ ...form, allowAppLanguageChoice: e.target.checked })}
              />
              <span className="toggle-track" />
            </label>
          </label>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Ngôn ngữ</h3>
          <p>Quản lý ngôn ngữ mặc định và các bản dịch website / ứng dụng.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Ngôn ngữ</th>
                  <th>Hướng chữ</th>
                  <th>Website đã dịch</th>
                  <th>Trạng thái</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {form.languages.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <strong>{l.nativeName}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {l.nameEn} · {l.code}
                      </div>
                    </td>
                    <td>{l.direction === 'rtl' ? 'Phải sang trái' : 'Trái sang phải'}</td>
                    <td>
                      <div className="lang-progress">
                        <div className="lang-progress-bar" style={{ width: `${l.websitePct}%` }} />
                      </div>
                      <span className="muted" style={{ fontSize: '0.75rem' }}>
                        {l.websitePct}%
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge badge-${
                          l.status === 'off' ? 'muted' : l.status === 'default' ? 'success' : 'info'
                        }`}
                      >
                        {statusLabel(l.status)}
                      </span>
                    </td>
                    <td>
                      <div className="lang-actions">
                        <button type="button" className="link-btn" onClick={() => window.alert('Mở trình dịch (demo).')}>
                          Dịch
                        </button>
                        {l.status !== 'default' ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() =>
                              updateLang(l.id, {
                                status: l.status === 'off' ? 'active' : 'off',
                              })
                            }
                          >
                            {l.status === 'off' ? 'Bật' : 'Tắt'}
                          </button>
                        ) : null}
                        {l.status !== 'default' ? (
                          <button
                            type="button"
                            className="link-btn"
                            onClick={() => {
                              setForm({
                                ...form,
                                languages: form.languages.map((x) => ({
                                  ...x,
                                  status:
                                    x.id === l.id
                                      ? 'default'
                                      : x.status === 'default'
                                        ? 'active'
                                        : x.status,
                                })),
                              });
                            }}
                          >
                            Đặt mặc định
                          </button>
                        ) : null}
                        {l.status !== 'default' ? (
                          <button
                            type="button"
                            className="link-btn is-danger-link"
                            onClick={() => {
                              if (!window.confirm(`Xóa ngôn ngữ «${l.nativeName}»?`)) return;
                              setForm({
                                ...form,
                                languages: form.languages.filter((x) => x.id !== l.id),
                              });
                            }}
                          >
                            Xóa
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Thêm ngôn ngữ</h3>
          <p>
            Thêm bất kỳ ngôn ngữ nào, rồi dịch website từ liên kết Dịch. Ngôn ngữ sẽ ở trạng thái
            đang bật ngay khi thêm.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <form className="add-lang-grid" onSubmit={addLanguage}>
            <div className="field">
              <label htmlFor="lang-code">Mã ngôn ngữ</label>
              <input id="lang-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="vd: it" />
            </div>
            <div className="field">
              <label htmlFor="lang-en">Tên tiếng Anh</label>
              <input id="lang-en" value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder="Italian" />
            </div>
            <div className="field">
              <label htmlFor="lang-native">Tên bản địa</label>
              <input
                id="lang-native"
                value={nativeName}
                onChange={(e) => setNativeName(e.target.value)}
                placeholder="Italiano"
              />
            </div>
            <div className="field">
              <label htmlFor="lang-dir">Hướng chữ</label>
              <select
                id="lang-dir"
                value={direction}
                onChange={(e) => setDirection(e.target.value as TextDirection)}
              >
                <option value="ltr">Trái sang phải</option>
                <option value="rtl">Phải sang trái</option>
              </select>
            </div>
            <button type="submit" className="btn btn-ghost">
              Thêm ngôn ngữ
            </button>
          </form>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      <div className="form-footer">
        <button type="button" className="btn" disabled={saving} onClick={() => void persist(form)}>
          {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
        </button>
      </div>
    </div>
  );
}
