import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ADMIN_THEME_SWATCHES,
  loadBrandSettings,
  readImageAsDataUrl,
  saveBrandSettings,
  type BrandSettings,
} from '../../data/settingsApi';
import '../ops/ops-shared.css';

export function BrandSettingsPage() {
  const [form, setForm] = useState<BrandSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadBrandSettings();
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

  function patch(partial: Partial<BrandSettings>) {
    setForm((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  async function onPick(
    e: ChangeEvent<HTMLInputElement>,
    key: 'logoDataUrl' | 'faviconDataUrl',
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      patch({ [key]: await readImageAsDataUrl(file) });
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không tải được tệp');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveBrandSettings(form);
      window.alert('Đã lưu cài đặt thương hiệu.');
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
        <h2>Thương hiệu & Trang</h2>
        <p>
          Tên thương hiệu, logo và màu sắc sử dụng xuyên suốt trang quản trị, website và ứng dụng.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Nhận diện</h3>
          <p>Hiển thị trên trang quản trị, website, email và ứng dụng.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="field">
            <label htmlFor="brand-name">Tên thương hiệu *</label>
            <input
              id="brand-name"
              value={form.brandName}
              onChange={(e) => patch({ brandName: e.target.value })}
              required
            />
          </div>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="brand-color">Màu chủ đạo</label>
            <div className="color-input-row">
              <input
                id="brand-color"
                value={form.primaryColor}
                onChange={(e) => patch({ primaryColor: e.target.value })}
              />
              <input
                type="color"
                value={/^#[0-9a-fA-F]{6}$/.test(form.primaryColor) ? form.primaryColor : '#1b4d3e'}
                onChange={(e) => patch({ primaryColor: e.target.value })}
                aria-label="Chọn màu chủ đạo"
              />
            </div>
            <p className="field-help">Dùng cho website công khai và ứng dụng di động.</p>
          </div>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <span className="field-label-text">Logo</span>
            <div className="website-image-row">
              {form.logoDataUrl ? (
                <img src={form.logoDataUrl} alt="" className="website-image-thumb" />
              ) : (
                <div className="website-image-placeholder" aria-hidden />
              )}
              <div>
                <label className="btn btn-sm">
                  Chọn tệp
                  <input
                    type="file"
                    accept="image/png,image/svg+xml,image/webp"
                    hidden
                    onChange={(e) => void onPick(e, 'logoDataUrl')}
                  />
                </label>
                <p className="field-help">
                  PNG hoặc SVG nền trong suốt, tối thiểu 200px chiều ngang. Tối đa 2MB.
                </p>
              </div>
            </div>
          </div>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <span className="field-label-text">Favicon</span>
            <div className="website-image-row">
              {form.faviconDataUrl ? (
                <img src={form.faviconDataUrl} alt="" className="website-image-thumb" />
              ) : (
                <div className="website-image-placeholder" aria-hidden />
              )}
              <div>
                <label className="btn btn-sm">
                  Chọn tệp
                  <input
                    type="file"
                    accept="image/png,image/x-icon,image/svg+xml,.ico"
                    hidden
                    onChange={(e) => void onPick(e, 'faviconDataUrl')}
                  />
                </label>
                <p className="field-help">
                  PNG, ICO hoặc SVG vuông. Từ 64px trở lên. Tab trình duyệt cho quản trị và website.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Thông tin liên hệ</h3>
          <p>Hiển thị ở chân trang website, trang liên hệ và màn hình trợ giúp trên ứng dụng.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="brand-phone">Số điện thoại hỗ trợ</label>
              <input
                id="brand-phone"
                value={form.supportPhone}
                onChange={(e) => patch({ supportPhone: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="brand-email">Email hỗ trợ</label>
              <input
                id="brand-email"
                type="email"
                value={form.supportEmail}
                onChange={(e) => patch({ supportEmail: e.target.value })}
              />
            </div>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Giao diện trang quản trị</h3>
          <p>Màu nhấn chỉ áp dụng cho bảng quản trị này.</p>
        </div>
        <div className="settings-row-ctrl">
          <div className="theme-swatches" role="radiogroup" aria-label="Màu giao diện quản trị">
            {ADMIN_THEME_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                className={`theme-swatch${form.adminTheme === c ? ' is-on' : ''}`}
                style={{ background: c }}
                aria-label={c}
                onClick={() => patch({ adminTheme: c })}
              >
                {form.adminTheme === c ? '✓' : ''}
              </button>
            ))}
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
