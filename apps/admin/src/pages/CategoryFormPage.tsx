import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fileToDataUrl,
  getFoodCategory,
  saveFoodCategory,
  slugifyVi,
} from '../data/foodCatalogApi';
import './ops/ops-shared.css';

export function CategoryFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit || !id) {
      setLoading(false);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const row = await getFoodCategory(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy danh mục');
        setName(row.name);
        setDescription(row.description);
        setIsActive(row.isActive);
        setImageDataUrl(row.imageDataUrl);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được biểu mẫu');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, isEdit]);

  async function onPickImage(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      setImageDataUrl(await fileToDataUrl(file));
      setFileName(file.name);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveFoodCategory({ name, description, isActive, imageDataUrl }, id);
      window.alert(isEdit ? 'Đã cập nhật danh mục thành công.' : 'Đã tạo danh mục mới thành công.');
      navigate('/categories');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được danh mục');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  const previewSlug = slugifyVi(name) || '—';

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/categories">Danh mục món</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa danh mục' : 'Thêm danh mục'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 760 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin danh mục</h2>
          <p className="hint">Tạo danh mục món ăn mới cho các quán ăn / đối tác.</p>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1.4fr auto', alignItems: 'end' }}
          >
            <div className="field">
              <label htmlFor="cat-name">Tên danh mục *</label>
              <input
                id="cat-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Món Việt, Cà phê & Trà"
              />
              <p className="field-help">
                Đường dẫn tĩnh: <code>{previewSlug}</code>
              </p>
            </div>
            <label className="check-inline" style={{ marginBottom: '0.35rem' }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Đang hoạt động</span>
            </label>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="cat-desc">Mô tả</label>
            <textarea
              id="cat-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ngắn về danh mục món ăn này"
            />
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label>Hình ảnh danh mục</label>
            <div className="photo-row">
              {imageDataUrl ? (
                <img src={imageDataUrl} alt="" className="photo-av" />
              ) : (
                <span className="photo-av photo-av-fallback">
                  {(name || '??').slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="photo-actions">
                <label className="file-btn">
                  Chọn ảnh
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    hidden
                    onChange={(e) => void onPickImage(e.target.files?.[0] ?? null)}
                  />
                </label>
                {imageDataUrl ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setImageDataUrl(null);
                      setFileName(null);
                    }}
                  >
                    Xóa ảnh
                  </button>
                ) : (
                  <span className="file-name">{fileName ?? 'Chưa có tệp nào được chọn'}</span>
                )}
              </div>
            </div>
            <p className="field-help">Khuyến nghị: 400×400px trở lên, định dạng PNG/JPG/WEBP</p>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/categories')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </div>
  );
}
