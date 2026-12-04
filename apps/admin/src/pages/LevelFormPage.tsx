import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fileToDataUrl,
  getLevel,
  saveLevel,
  type LevelBenefits,
} from '../data/levelsApi';
import './ops/ops-shared.css';

const emptyBenefits = (): LevelBenefits => ({
  commissionDiscountPercent: 0,
  priorityRequests: false,
  premiumSupport: false,
  featuredStatus: false,
});

export function LevelFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [levelNumber, setLevelNumber] = useState(1);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [xpRequired, setXpRequired] = useState(0);
  const [iconDataUrl, setIconDataUrl] = useState<string | null>(null);
  const [benefits, setBenefits] = useState<LevelBenefits>(emptyBenefits);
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
        const row = await getLevel(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy cấp bậc');
        setLevelNumber(row.levelNumber);
        setName(row.name);
        setDescription(row.description);
        setXpRequired(row.xpRequired);
        setIconDataUrl(row.iconDataUrl);
        setBenefits({ ...row.benefits });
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

  async function onPickIcon(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      setIconDataUrl(await fileToDataUrl(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveLevel(
        {
          levelNumber,
          name,
          description,
          xpRequired,
          iconDataUrl,
          benefits,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật cấp bậc thành công.' : 'Đã tạo cấp bậc mới thành công.');
      navigate('/levels');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được cấp bậc');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/levels">Cấp bậc</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa cấp bậc' : 'Thêm cấp bậc'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 820 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin cấp bậc</h2>
          <p className="hint">Tạo định nghĩa cấp bậc mới cho lộ trình thăng hạng của tài xế.</p>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
            <div className="field">
              <label htmlFor="lvl-num">Cấp số *</label>
              <input
                id="lvl-num"
                type="number"
                min={1}
                value={levelNumber}
                onChange={(e) => setLevelNumber(Number(e.target.value) || 1)}
                required
                placeholder="Ví dụ: 1"
              />
              <p className="field-help">Phải là duy nhất</p>
            </div>
            <div className="field">
              <label htmlFor="lvl-name">Tên cấp bậc *</label>
              <input
                id="lvl-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Bronze I"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label>Biểu tượng cấp bậc</label>
            <div className="photo-row">
              {iconDataUrl ? (
                <img src={iconDataUrl} alt="" className="photo-av" />
              ) : (
                <span className="photo-av photo-av-fallback">
                  {String(levelNumber).padStart(2, '0')}
                </span>
              )}
              <div className="photo-actions">
                <label className="file-btn">
                  Chọn ảnh
                  <input
                    type="file"
                    accept="image/*,.svg"
                    hidden
                    onChange={(e) => void onPickIcon(e.target.files?.[0] ?? null)}
                  />
                </label>
                {iconDataUrl ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setIconDataUrl(null)}
                  >
                    Xóa ảnh
                  </button>
                ) : null}
              </div>
            </div>
            <p className="field-help">Khuyến nghị: 128×128px trở lên, định dạng PNG/JPG/SVG</p>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="lvl-xp">Điểm XP yêu cầu *</label>
            <input
              id="lvl-xp"
              type="number"
              min={0}
              value={xpRequired}
              onChange={(e) => setXpRequired(Number(e.target.value) || 0)}
              required
            />
            <p className="field-help">Số điểm XP tối thiểu để đạt cấp bậc này</p>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="lvl-desc">Mô tả</label>
            <textarea
              id="lvl-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả chi tiết về cấp bậc này"
            />
          </div>
        </section>

        <section className="form-section">
          <h2>Quyền lợi</h2>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="field">
              <label htmlFor="lvl-disc">Giảm chiết khấu hoa hồng (%)</label>
              <input
                id="lvl-disc"
                type="number"
                min={0}
                max={100}
                value={benefits.commissionDiscountPercent}
                onChange={(e) =>
                  setBenefits((b) => ({
                    ...b,
                    commissionDiscountPercent: Number(e.target.value) || 0,
                  }))
                }
              />
              <p className="field-help">Phần trăm giảm trừ chiết khấu hoa hồng (0–100)</p>
            </div>
            <label className="benefit-check">
              <input
                type="checkbox"
                checked={benefits.priorityRequests}
                onChange={(e) =>
                  setBenefits((b) => ({ ...b, priorityRequests: e.target.checked }))
                }
              />
              <span>
                <strong>Ưu tiên nhận chuyến</strong>
                <small>Được ưu tiên phân bổ yêu cầu chuyến xe</small>
              </span>
            </label>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <label className="benefit-check">
              <input
                type="checkbox"
                checked={benefits.premiumSupport}
                onChange={(e) =>
                  setBenefits((b) => ({ ...b, premiumSupport: e.target.checked }))
                }
              />
              <span>
                <strong>Hỗ trợ cao cấp</strong>
                <small>Được kết nối kênh chăm sóc khách hàng ưu tiên</small>
              </span>
            </label>
            <label className="benefit-check">
              <input
                type="checkbox"
                checked={benefits.featuredStatus}
                onChange={(e) =>
                  setBenefits((b) => ({ ...b, featuredStatus: e.target.checked }))
                }
              />
              <span>
                <strong>Hiển thị nổi bật</strong>
                <small>Hiển thị huy hiệu nổi bật trong danh sách</small>
              </span>
            </label>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/levels')}>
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
