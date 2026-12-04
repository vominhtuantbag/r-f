import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  fileToDataUrl,
  getVehicleType,
  saveVehicleType,
  type CommissionType,
} from '../data/vehiclesApi';
import './ops/ops-shared.css';

const IMAGE_MAX = 2 * 1024 * 1024;
const MAP_ICON_MAX = 512 * 1024;

export function VehicleFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState(4);
  const [baseFare, setBaseFare] = useState(0);
  const [perKm, setPerKm] = useState(0);
  const [extraStop, setExtraStop] = useState(0);
  const [waitingPerMin, setWaitingPerMin] = useState(0);
  const [waitingStart, setWaitingStart] = useState(3);
  const [commissionType, setCommissionType] = useState<CommissionType>('percent');
  const [commissionValue, setCommissionValue] = useState(20);
  const [isActive, setIsActive] = useState(true);
  const [description, setDescription] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [imageName, setImageName] = useState<string | null>(null);
  const [mapIconDataUrl, setMapIconDataUrl] = useState<string | null>(null);
  const [mapIconName, setMapIconName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        if (isEdit && id) {
          const v = await getVehicleType(id);
          if (!v) throw new Error('Không tìm thấy loại xe');
          if (!alive) return;
          setName(v.name);
          setCapacity(v.capacity);
          setBaseFare(v.baseFareMinor);
          setPerKm(v.perKmMinor);
          setExtraStop(v.extraStopFeeMinor);
          setWaitingPerMin(v.perMinuteMinor);
          setWaitingStart(v.waitingStartMinutes);
          setCommissionType(v.commissionType);
          setCommissionValue(v.commissionValue);
          setIsActive(v.isActive);
          setDescription(v.description);
          setImageDataUrl(v.imageDataUrl);
          setImageName(v.imageDataUrl ? 'Đã có hình ảnh' : null);
          setMapIconDataUrl(v.mapIconDataUrl);
          setMapIconName(v.mapIconDataUrl ? 'Đã có biểu tượng' : null);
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

  async function onPickImage(file: File | null, kind: 'image' | 'map') {
    if (!file) return;
    setError(null);
    try {
      const max = kind === 'map' ? MAP_ICON_MAX : IMAGE_MAX;
      if (kind === 'map' && !/image\/(png|webp)/i.test(file.type)) {
        throw new Error('Biểu tượng bản đồ chỉ chấp nhận PNG hoặc WebP.');
      }
      const dataUrl = await fileToDataUrl(file, max);
      if (kind === 'image') {
        setImageDataUrl(dataUrl);
        setImageName(file.name);
      } else {
        setMapIconDataUrl(dataUrl);
        setMapIconName(file.name);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được tệp');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveVehicleType(
        {
          name,
          capacity,
          baseFareMinor: baseFare,
          perKmMinor: perKm,
          perMinuteMinor: waitingPerMin,
          waitingStartMinutes: waitingStart,
          extraStopFeeMinor: extraStop,
          commissionType,
          commissionValue,
          isActive,
          description,
          imageDataUrl,
          mapIconDataUrl,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật loại xe thành công.' : 'Đã tạo loại xe mới thành công.');
      navigate('/vehicles');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được loại xe');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/vehicles">Phương tiện</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa xe' : 'Thêm xe'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 1100 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin phương tiện</h2>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1.4fr 0.8fr' }}>
            <div className="field">
              <label htmlFor="veh-name">Tên loại xe *</label>
              <input
                id="veh-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="veh-cap">Số chỗ ngồi *</label>
              <input
                id="veh-cap"
                type="number"
                min={1}
                max={20}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value) || 1)}
                required
              />
              <p className="field-help">
                Số hành khách tối đa cho loại xe này (ví dụ: 1 cho xe máy, 4 cho ô tô).
              </p>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="veh-base">Giá mở cửa *</label>
              <input
                id="veh-base"
                type="number"
                min={0}
                step={1000}
                value={baseFare}
                onChange={(e) => setBaseFare(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="veh-perkm">Giá mỗi km *</label>
              <input
                id="veh-perkm"
                type="number"
                min={0}
                step={500}
                value={perKm}
                onChange={(e) => setPerKm(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="veh-stop">Phụ phí mỗi điểm dừng</label>
              <input
                id="veh-stop"
                type="number"
                min={0}
                step={1000}
                value={extraStop}
                onChange={(e) => setExtraStop(Number(e.target.value) || 0)}
              />
              <p className="field-help">
                Tính cho mỗi điểm dừng trung gian (tối đa 3 điểm dừng mỗi chuyến).
              </p>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="veh-wait">Phí chờ (mỗi phút) *</label>
              <input
                id="veh-wait"
                type="number"
                min={0}
                step={100}
                value={waitingPerMin}
                onChange={(e) => setWaitingPerMin(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="veh-wait-start">Bắt đầu tính phí chờ (phút) *</label>
              <input
                id="veh-wait-start"
                type="number"
                min={0}
                value={waitingStart}
                onChange={(e) => setWaitingStart(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="veh-comm-type">Loại hoa hồng</label>
              <select
                id="veh-comm-type"
                value={commissionType}
                onChange={(e) => setCommissionType(e.target.value as CommissionType)}
              >
                <option value="fixed">Cố định</option>
                <option value="percent">Phần trăm (%)</option>
              </select>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="veh-comm">Hoa hồng hệ thống *</label>
              <input
                id="veh-comm"
                type="number"
                min={0}
                step={commissionType === 'percent' ? 1 : 1000}
                value={commissionValue}
                onChange={(e) => setCommissionValue(Number(e.target.value) || 0)}
                required
              />
              <p className="field-help">
                {commissionType === 'percent'
                  ? 'Nhập phần trăm hoa hồng (ví dụ: 10 hoặc 20).'
                  : 'Nhập số tiền cố định theo đơn vị tiền tệ thị trường (đ).'}
              </p>
            </div>
            <div className="field">
              <label htmlFor="veh-status">Trạng thái</label>
              <select
                id="veh-status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="veh-desc">Mô tả</label>
            <textarea
              id="veh-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Hiển thị trên ứng dụng khách hàng khi bấm vào biểu tượng thông tin."
            />
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label>Hình ảnh phương tiện</label>
              <div className="file-field">
                <label className="file-btn">
                  Chọn tệp
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void onPickImage(e.target.files?.[0] ?? null, 'image')}
                  />
                </label>
                <span className="file-name">
                  {imageName ?? 'Chưa có tệp nào được chọn'}
                </span>
              </div>
              {imageDataUrl ? (
                <img src={imageDataUrl} alt="Xem trước phương tiện" className="veh-preview" />
              ) : null}
            </div>
            <div className="field">
              <label>Biểu tượng trên bản đồ trực tiếp (không bắt buộc)</label>
              <p className="field-help" style={{ marginBottom: '0.5rem' }}>
                Hình ảnh nhìn từ trên xuống của phương tiện này, hiển thị thay cho chấm tròn của
                tài xế trên bản đồ trực tiếp. Ảnh PNG hoặc WebP nền trong suốt dạng vuông, khoảng
                128 × 128 px, tối đa 512 KB.
              </p>
              <div className="map-icon-row">
                <div className="map-icon-preview">
                  {mapIconDataUrl ? <img src={mapIconDataUrl} alt="" /> : <span className="map-icon-ph" />}
                </div>
                <div className="file-field">
                  <label className="file-btn">
                    Chọn tệp
                    <input
                      type="file"
                      accept="image/png,image/webp"
                      hidden
                      onChange={(e) => void onPickImage(e.target.files?.[0] ?? null, 'map')}
                    />
                  </label>
                  <span className="file-name">
                    {mapIconName ?? 'Chưa có tệp nào được chọn'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/vehicles')}>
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
