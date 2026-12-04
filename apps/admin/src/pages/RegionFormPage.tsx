import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BoundaryMapEditor,
  type PeerPolygon,
} from '../components/map/BoundaryMapEditor';
import {
  getRegion,
  loadMarkets,
  loadRegions,
  saveRegion,
  type AdminMarketOption,
  type DistanceUnit,
} from '../data/regionsApi';
import type { LatLng } from '../lib/geo';
import './ops/ops-shared.css';

export function RegionFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<DistanceUnit>('km');
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');
  const [isActive, setIsActive] = useState(true);
  const [tax, setTax] = useState(0);
  const [marketId, setMarketId] = useState('');
  const [polygon, setPolygon] = useState<LatLng[]>([]);
  const [allPeerRegions, setAllPeerRegions] = useState<
    Array<PeerPolygon & { marketId: string }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        // Load markets first so the select is never blocked by regions failures.
        const m = await loadMarkets();
        if (!alive) return;
        setMarkets(m);
        if (!isEdit && m[0] && !marketId) {
          setMarketId(m[0].id);
          setTimezone(m[0].timezone);
        }

        if (isEdit && id) {
          const region = await getRegion(id);
          if (!alive) return;
          if (!region) throw new Error('Không tìm thấy vùng');
          setName(region.name);
          setUnit(region.distanceUnit);
          setTimezone(region.timezone);
          setIsActive(region.isActive);
          setTax(region.taxPercent);
          setMarketId(region.marketId);
          setPolygon(region.polygon);
        }

        try {
          const allRegions = await loadRegions();
          if (!alive) return;
          setAllPeerRegions(
            allRegions
              .filter((r) => r.id !== id)
              .map((r) => ({
                id: r.id,
                name: r.name,
                points: r.polygon,
                marketId: r.marketId,
              })),
          );
        } catch (regionErr) {
          console.warn('[regions form]', regionErr);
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
    // marketId intentionally omitted — only seed default once on mount/edit
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  const peersForMarket = useMemo(
    () =>
      allPeerRegions
        .filter((r) => !marketId || r.marketId === marketId)
        .map(({ id: pid, name: n, points }) => ({ id: pid, name: n, points })),
    [allPeerRegions, marketId],
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveRegion(
        {
          name,
          marketId,
          distanceUnit: unit,
          timezone,
          isActive,
          taxPercent: tax,
          polygon,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật vùng thành công.' : 'Đã tạo vùng mới thành công.');
      navigate('/regions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được vùng');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/regions">Vùng hoạt động</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa vùng' : 'Thêm vùng'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 1100 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section" style={{ position: 'relative', zIndex: 2 }}>
          <h2>Chi tiết vùng</h2>
          <div className="form-grid-2" style={{ gridTemplateColumns: '1.2fr 0.8fr 1fr' }}>
            <div className="field">
              <label htmlFor="region-name">Tên vùng *</label>
              <input
                id="region-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="unit">Đơn vị khoảng cách</label>
              <select
                id="unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as DistanceUnit)}
              >
                <option value="km">KM</option>
                <option value="mi">M</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tz">Múi giờ</label>
              <select id="tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh</option>
                <option value="Asia/Bangkok">Asia/Bangkok</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
          </div>
          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 0.7fr 1.3fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="status">Trạng thái</label>
              <select
                id="status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="tax">Thuế (%)</label>
              <input
                id="tax"
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={tax}
                onChange={(e) => setTax(Number(e.target.value || 0))}
              />
            </div>
            <div className="field">
              <label htmlFor="market">Thị trường *</label>
              <select
                id="market"
                value={marketId || ''}
                onChange={(e) => {
                  const next = e.target.value;
                  setMarketId(next);
                  const m = markets.find((x) => x.id === next);
                  if (m) setTimezone(m.timezone);
                }}
                required
                disabled={markets.length === 0}
              >
                <option value="" disabled>
                  — Chọn thị trường —
                </option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              {markets.length === 0 ? (
                <p className="field-help" style={{ color: '#b91c1c' }}>
                  Chưa có thị trường để chọn. Vào{' '}
                  <Link to="/settings/markets">Cài đặt → Thị trường</Link> để thêm, rồi tải lại trang.
                </p>
              ) : (
                <p className="field-help">
                  Giá cước tại đây được tính theo đơn vị tiền tệ của thị trường.{' '}
                  <Link to="/settings/markets">Quản lý thị trường</Link>
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Ranh giới vùng trên bản đồ</h2>
          <BoundaryMapEditor
            title="Vẽ ranh giới vùng đặt xe"
            value={polygon}
            onChange={setPolygon}
            initiallyClosed={isEdit && polygon.length >= 3}
            peerPolygons={peersForMarket}
          />
          {polygon.length > 0 && polygon.length < 3 ? (
            <p className="field-help" style={{ color: '#b45309' }}>
              Cần ít nhất 3 điểm để tạo đa giác ranh giới hợp lệ.
            </p>
          ) : null}
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/regions')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu vùng'}
          </button>
        </div>
      </form>
    </div>
  );
}
