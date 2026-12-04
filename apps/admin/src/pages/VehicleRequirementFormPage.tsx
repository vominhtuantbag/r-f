import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getVehicleRequirement,
  saveVehicleRequirement,
  type RequirementDataType,
} from '../data/vehicleRequirementsApi';
import './ops/ops-shared.css';

export function VehicleRequirementFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [dataType, setDataType] = useState<RequirementDataType>('text');
  const [isActive, setIsActive] = useState(true);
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
        const row = await getVehicleRequirement(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy yêu cầu');
        setName(row.name);
        setDataType(row.dataType);
        setIsActive(row.isActive);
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveVehicleRequirement({ name, dataType, isActive }, id);
      window.alert(
        isEdit ? 'Đã cập nhật yêu cầu thành công.' : 'Đã tạo yêu cầu mới thành công.',
      );
      navigate('/vehicle-requirements');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được yêu cầu');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/vehicle-requirements">Yêu cầu phương tiện</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa yêu cầu' : 'Thêm yêu cầu'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 920 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Yêu cầu phương tiện</h2>
          <div className="form-grid-2" style={{ gridTemplateColumns: '1.2fr 1fr 1fr' }}>
            <div className="field">
              <label htmlFor="req-name">Tên yêu cầu *</label>
              <input
                id="req-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Hãng xe, Biển số xe"
              />
            </div>
            <div className="field">
              <label htmlFor="req-type">Loại dữ liệu</label>
              <select
                id="req-type"
                value={dataType}
                onChange={(e) => setDataType(e.target.value as RequirementDataType)}
              >
                <option value="text">Văn bản</option>
                <option value="file">Tệp đính kèm</option>
                <option value="number">Số</option>
                <option value="date">Ngày tháng</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="req-status">Trạng thái</label>
              <select
                id="req-status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/vehicle-requirements')}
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
