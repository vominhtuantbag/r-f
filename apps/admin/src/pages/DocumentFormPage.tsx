import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  getDocumentType,
  saveDocumentType,
  type DocumentAudience,
} from '../data/documentsApi';
import { loadRegions, type AdminRegion } from '../data/regionsApi';
import './ops/ops-shared.css';

export function DocumentFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [regions, setRegions] = useState<AdminRegion[]>([]);
  const [audience, setAudience] = useState<DocumentAudience>(
    params.get('loai') === 'restaurant' ? 'restaurant' : 'driver',
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [requiresExpiry, setRequiresExpiry] = useState(false);
  const [requiredInAllRegions, setRequiredInAllRegions] = useState(true);
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const regs = await loadRegions();
        if (!alive) return;
        setRegions(regs.filter((r) => r.isActive));
        if (isEdit && id) {
          const row = await getDocumentType(id);
          if (!row) throw new Error('Không tìm thấy loại giấy tờ');
          setAudience(row.audience);
          setName(row.name);
          setDescription(row.description);
          setIsActive(row.isActive);
          setRequiresExpiry(row.requiresExpiry);
          setRequiredInAllRegions(row.requiredInAllRegions);
          setRegionIds(row.regionIds);
        }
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

  function toggleRegion(rid: string) {
    setRegionIds((prev) =>
      prev.includes(rid) ? prev.filter((x) => x !== rid) : [...prev, rid],
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveDocumentType(
        {
          audience,
          name,
          description,
          isActive,
          requiresExpiry,
          requiredInAllRegions,
          regionIds,
        },
        id,
      );
      window.alert(
        isEdit ? 'Đã cập nhật loại giấy tờ thành công.' : 'Đã tạo loại giấy tờ mới thành công.',
      );
      navigate(
        audience === 'restaurant' ? '/documents?loai=restaurant' : '/documents',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được loại giấy tờ');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/documents">Giấy tờ hồ sơ</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa giấy tờ' : 'Thêm giấy tờ'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 820 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Loại giấy tờ</h2>
          <p className="hint">
            Thiết lập loại giấy tờ bắt buộc phải tải lên và xét duyệt trước khi tài khoản được phép
            hoạt động.
          </p>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
            <div className="field">
              <label htmlFor="doc-audience">Đối tượng áp dụng</label>
              <select
                id="doc-audience"
                value={audience}
                onChange={(e) => setAudience(e.target.value as DocumentAudience)}
              >
                <option value="driver">Tài xế</option>
                <option value="restaurant">Quán ăn / Đối tác</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="doc-name">Tên giấy tờ *</label>
              <input
                id="doc-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Giấy phép lái xe, Giấy chứng nhận vệ sinh an toàn thực phẩm"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="doc-desc">Mô tả (hiển thị cho người tải lên)</label>
            <input
              id="doc-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hướng dẫn chi tiết giấy tờ cần tải lên và các thông tin bắt buộc phải rõ nét"
            />
          </div>

          <div
            className="form-grid-2"
            style={{
              gridTemplateColumns: '1fr 1.2fr',
              marginTop: '0.85rem',
              alignItems: 'end',
            }}
          >
            <div className="field">
              <label htmlFor="doc-status">Trạng thái</label>
              <select
                id="doc-status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
            <label className="check-inline">
              <input
                type="checkbox"
                checked={requiresExpiry}
                onChange={(e) => setRequiresExpiry(e.target.checked)}
              />
              <span>Yêu cầu nhập ngày hết hạn khi tải lên</span>
            </label>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label className="check-inline" style={{ marginBottom: '0.55rem' }}>
              <input
                type="checkbox"
                checked={requiredInAllRegions}
                onChange={(e) => setRequiredInAllRegions(e.target.checked)}
              />
              <span>Bắt buộc ở tất cả các vùng</span>
            </label>

            {!requiredInAllRegions ? (
              <div>
                <label>Chọn vùng hoạt động áp dụng</label>
                <div className="multi-select" role="group" aria-label="Chọn vùng hoạt động áp dụng">
                  {regions.length === 0 ? (
                    <p className="field-help" style={{ margin: 0 }}>
                      Chưa có vùng hoạt động. Hãy tạo vùng trước.
                    </p>
                  ) : (
                    regions.map((r) => (
                      <label key={r.id} className="multi-select-item">
                        <input
                          type="checkbox"
                          checked={regionIds.includes(r.id)}
                          onChange={() => toggleRegion(r.id)}
                        />
                        <span>{r.name}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() =>
              navigate(audience === 'restaurant' ? '/documents?loai=restaurant' : '/documents')
            }
          >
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
