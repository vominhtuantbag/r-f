import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  COMMISSION_TYPE_LABELS,
  emptyDistanceBand,
  fileToDataUrl,
  getDeliveryType,
  loadFoodRegions,
  saveDeliveryType,
  type AdminFoodRegion,
  type CommissionType,
  type DistanceBand,
} from '../data/foodCatalogApi';
import './ops/ops-shared.css';

export function FoodDeliveryFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [regions, setRegions] = useState<AdminFoodRegion[]>([]);
  const [name, setName] = useState('');
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [taxPercent, setTaxPercent] = useState(8);
  const [platformFee, setPlatformFee] = useState(5000);
  const [minOrder, setMinOrder] = useState(30000);
  const [minOrderFee, setMinOrderFee] = useState(10000);
  const [commissionType, setCommissionType] = useState<CommissionType>('percent');
  const [commissionValue, setCommissionValue] = useState(15);
  const [isActive, setIsActive] = useState(true);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [bands, setBands] = useState<DistanceBand[]>([emptyDistanceBand()]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const regs = await loadFoodRegions();
        if (!alive) return;
        setRegions(regs);
        if (isEdit && id) {
          const row = await getDeliveryType(id);
          if (!row) throw new Error('Không tìm thấy loại hình giao đồ ăn');
          setName(row.name);
          setRegionIds([...row.regionIds]);
          setTaxPercent(row.taxPercent);
          setPlatformFee(row.platformFeeMinor);
          setMinOrder(row.minOrderMinor);
          setMinOrderFee(row.minOrderFeeMinor);
          setCommissionType(row.commissionType);
          setCommissionValue(row.commissionValue);
          setIsActive(row.isActive);
          setImageDataUrl(row.imageDataUrl);
          setBands(row.bands.map((b) => ({ ...b })));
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

  function updateBand(bid: string, patch: Partial<DistanceBand>) {
    setBands((prev) => prev.map((b) => (b.id === bid ? { ...b, ...patch } : b)));
  }

  function removeBand(bid: string) {
    setBands((prev) => (prev.length <= 1 ? prev : prev.filter((b) => b.id !== bid)));
  }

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
      await saveDeliveryType(
        {
          name,
          regionIds,
          taxPercent,
          platformFeeMinor: platformFee,
          minOrderMinor: minOrder,
          minOrderFeeMinor: minOrderFee,
          commissionType,
          commissionValue,
          isActive,
          imageDataUrl,
          bands: bands.map((b) => ({
            fromKm: b.fromKm,
            toKm: b.toKm,
            priceMinor: b.priceMinor,
          })),
        },
        id,
      );
      window.alert(
        isEdit
          ? 'Đã cập nhật hệ thống giao đồ ăn thành công.'
          : 'Đã tạo hệ thống giao đồ ăn mới thành công.',
      );
      navigate('/food-delivery');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được hệ thống giao đồ ăn');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/food-delivery">Hệ thống giao đồ ăn</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa hệ thống giao đồ ăn' : 'Thêm hệ thống giao đồ ăn'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 980 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin dịch vụ</h2>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1.2fr 0.7fr' }}>
            <div className="field">
              <label htmlFor="dt-name">Tên dịch vụ *</label>
              <input
                id="dt-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Giao nhanh tiêu chuẩn"
              />
            </div>
            <div className="field">
              <label>Khu vực áp dụng *</label>
              <div className="multi-select" role="group" aria-label="Chọn khu vực">
                {regions.length === 0 ? (
                  <p className="field-help" style={{ margin: 0 }}>
                    Chưa có khu vực. Hãy tạo khu vực giao đồ ăn trước.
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
              <p className="field-help">Chọn khu vực</p>
            </div>
            <div className="field">
              <label htmlFor="dt-tax">Thuế (%) *</label>
              <input
                id="dt-tax"
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={taxPercent}
                onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
                required
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="dt-platform">Phí nền tảng *</label>
              <input
                id="dt-platform"
                type="number"
                min={0}
                step={500}
                value={platformFee}
                onChange={(e) => setPlatformFee(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="dt-min">Giá trị đơn tối thiểu *</label>
              <input
                id="dt-min"
                type="number"
                min={0}
                step={1000}
                value={minOrder}
                onChange={(e) => setMinOrder(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="dt-min-fee">Phí đơn tối thiểu *</label>
              <input
                id="dt-min-fee"
                type="number"
                min={0}
                step={500}
                value={minOrderFee}
                onChange={(e) => setMinOrderFee(Number(e.target.value) || 0)}
                required
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="dt-comm-type">Loại hoa hồng</label>
              <select
                id="dt-comm-type"
                value={commissionType}
                onChange={(e) => setCommissionType(e.target.value as CommissionType)}
              >
                {(Object.keys(COMMISSION_TYPE_LABELS) as CommissionType[]).map((t) => (
                  <option key={t} value={t}>
                    {COMMISSION_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="dt-comm">Hoa hồng hệ thống *</label>
              <input
                id="dt-comm"
                type="number"
                min={0}
                step={commissionType === 'percent' ? 0.1 : 500}
                value={commissionValue}
                onChange={(e) => setCommissionValue(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="dt-status">Trạng thái</label>
              <select
                id="dt-status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label>Hình ảnh *</label>
            <div className="file-field">
              <label className="file-btn" style={{ background: '#0f172a', color: '#fff', borderColor: '#0f172a' }}>
                Chọn tệp
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  hidden
                  onChange={(e) => void onPickImage(e.target.files?.[0] ?? null)}
                />
              </label>
              <span className="file-name">{fileName ?? (imageDataUrl ? 'Đã chọn ảnh' : 'Chưa có tệp nào được chọn')}</span>
            </div>
            {imageDataUrl ? (
              <img src={imageDataUrl} alt="" className="veh-preview" />
            ) : null}
          </div>
        </section>

        <section className="form-section">
          <div className="req-head">
            <h2>Khung giá theo khoảng cách (KM)</h2>
            <button
              type="button"
              className="btn"
              onClick={() => setBands((prev) => [...prev, emptyDistanceBand()])}
            >
              + Thêm khung giá
            </button>
          </div>

          <div className="band-list">
            {bands.map((b) => (
              <div key={b.id} className="band-row">
                <div className="field">
                  <label>Từ (KM) *</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={b.fromKm}
                    onChange={(e) => updateBand(b.id, { fromKm: Number(e.target.value) || 0 })}
                    required
                  />
                </div>
                <div className="field">
                  <label>Đến (KM) *</label>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={b.toKm}
                    onChange={(e) => updateBand(b.id, { toKm: Number(e.target.value) || 0 })}
                    required
                  />
                </div>
                <div className="field">
                  <label>Giá cước *</label>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={b.priceMinor}
                    onChange={(e) =>
                      updateBand(b.id, { priceMinor: Number(e.target.value) || 0 })
                    }
                    required
                  />
                </div>
                <button
                  type="button"
                  className="btn band-remove"
                  onClick={() => removeBand(b.id)}
                  disabled={bands.length <= 1}
                >
                  Xóa
                </button>
              </div>
            ))}
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/food-delivery')}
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
