import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getIntercityRoute,
  loadIntercityMarkets,
  saveIntercityRoute,
} from '../data/intercityApi';
import type { AdminMarketOption } from '../data/regionsApi';
import './ops/ops-shared.css';

function numOrEmpty(v: number | null | undefined): string {
  return v == null || Number.isNaN(v) ? '' : String(v);
}

export function IntercityRouteFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [name, setName] = useState('');
  const [marketId, setMarketId] = useState('');
  const [originLabel, setOriginLabel] = useState('');
  const [destinationLabel, setDestinationLabel] = useState('');
  const [originLat, setOriginLat] = useState('');
  const [originLng, setOriginLng] = useState('');
  const [destLat, setDestLat] = useState('');
  const [destLng, setDestLng] = useState('');
  const [baseFare, setBaseFare] = useState('150000');
  const [isActive, setIsActive] = useState(true);
  const [coordsMissing, setCoordsMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const m = await loadIntercityMarkets();
        if (!alive) return;
        setMarkets(m);
        if (!isEdit && m[0] && !marketId) setMarketId(m[0].id);

        if (isEdit && id) {
          const row = await getIntercityRoute(id);
          if (!alive) return;
          if (!row) throw new Error('Không tìm thấy tuyến liên tỉnh');
          setName(row.name);
          setMarketId(row.marketId);
          setOriginLabel(row.originLabel);
          setDestinationLabel(row.destinationLabel);
          setOriginLat(numOrEmpty(row.origin?.lat));
          setOriginLng(numOrEmpty(row.origin?.lng));
          setDestLat(numOrEmpty(row.destination?.lat));
          setDestLng(numOrEmpty(row.destination?.lng));
          setBaseFare(String(row.baseFareMinor));
          setIsActive(row.isActive);
          setCoordsMissing(!row.origin || !row.destination);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const oLat = Number(originLat);
      const oLng = Number(originLng);
      const dLat = Number(destLat);
      const dLng = Number(destLng);
      const fare = Number(baseFare);
      await saveIntercityRoute(
        {
          name,
          marketId,
          originLabel,
          destinationLabel,
          origin: { lat: oLat, lng: oLng },
          destination: { lat: dLat, lng: dLng },
          baseFareMinor: fare,
          isActive,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật tuyến thành công.' : 'Đã tạo tuyến mới thành công.');
      navigate('/city-routes');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được tuyến');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/city-routes">Chuyến liên tỉnh</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa tuyến liên tỉnh' : 'Thêm tuyến liên tỉnh'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin tuyến</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="icr-name">Tên tuyến *</label>
              <input
                id="icr-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: TP.HCM → Vũng Tàu"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-market">Thị trường *</label>
              <select
                id="icr-market"
                value={marketId}
                onChange={(e) => setMarketId(e.target.value)}
                required
              >
                <option value="">Chọn thị trường</option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="icr-origin-label">Điểm đi (nhãn) *</label>
              <input
                id="icr-origin-label"
                value={originLabel}
                onChange={(e) => setOriginLabel(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-dest-label">Điểm đến (nhãn) *</label>
              <input
                id="icr-dest-label"
                value={destinationLabel}
                onChange={(e) => setDestinationLabel(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-fare">Giá cơ sở (đồng) *</label>
              <input
                id="icr-fare"
                type="number"
                min={0}
                step={1000}
                value={baseFare}
                onChange={(e) => setBaseFare(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-active">Trạng thái</label>
              <select
                id="icr-active"
                value={isActive ? '1' : '0'}
                onChange={(e) => setIsActive(e.target.value === '1')}
              >
                <option value="1">Đang hoạt động</option>
                <option value="0">Tạm ngưng</option>
              </select>
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Tọa độ (WGS84)</h2>
          {coordsMissing ? (
            <p className="muted">
              Không đọc được tọa độ từ Supabase (cột geography). Vui lòng nhập lại vĩ độ / kinh độ.
            </p>
          ) : null}
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="icr-olat">Vĩ độ điểm đi *</label>
              <input
                id="icr-olat"
                type="number"
                step="any"
                value={originLat}
                onChange={(e) => setOriginLat(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-olng">Kinh độ điểm đi *</label>
              <input
                id="icr-olng"
                type="number"
                step="any"
                value={originLng}
                onChange={(e) => setOriginLng(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-dlat">Vĩ độ điểm đến *</label>
              <input
                id="icr-dlat"
                type="number"
                step="any"
                value={destLat}
                onChange={(e) => setDestLat(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="icr-dlng">Kinh độ điểm đến *</label>
              <input
                id="icr-dlng"
                type="number"
                step="any"
                value={destLng}
                onChange={(e) => setDestLng(e.target.value)}
                required
              />
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <Link to="/city-routes" className="btn btn-ghost">
            Hủy
          </Link>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Tạo tuyến'}
          </button>
        </div>
      </form>
    </div>
  );
}
