import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BoundaryMapEditor,
  type PeerPolygon,
} from '../components/map/BoundaryMapEditor';
import {
  getFoodRegion,
  loadFoodMarkets,
  loadFoodRegions,
  saveFoodRegion,
} from '../data/foodCatalogApi';
import type { AdminMarketOption, DistanceUnit } from '../data/regionsApi';
import type { LatLng } from '../lib/geo';
import './ops/ops-shared.css';

export function FoodRegionFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [name, setName] = useState('');
  const [caption, setCaption] = useState('');
  const [unit, setUnit] = useState<DistanceUnit>('km');
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');
  const [isActive, setIsActive] = useState(true);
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
        const [m, allRegions] = await Promise.all([loadFoodMarkets(), loadFoodRegions()]);
        if (!alive) return;
        setMarkets(m);
        if (!isEdit && m[0]) {
          setMarketId(m[0].id);
          setTimezone(m[0].timezone);
        }
        if (isEdit && id) {
          const region = await getFoodRegion(id);
          if (!region) throw new Error('Không tìm thấy khu vực');
          setName(region.name);
          setCaption(region.caption);
          setUnit(region.distanceUnit);
          setTimezone(region.timezone);
          setIsActive(region.isActive);
          setMarketId(region.marketId);
          setPolygon(region.polygon);
        }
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
      await saveFoodRegion(
        {
          name,
          caption,
          marketId,
          distanceUnit: unit,
          timezone,
          isActive,
          polygon,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật khu vực thành công.' : 'Đã tạo khu vực mới thành công.');
      navigate('/food-regions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được khu vực');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/food-regions">Khu vực giao đồ ăn</Link> / {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa khu vực' : 'Thêm khu vực'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 1100 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Chi tiết khu vực</h2>
          <div className="form-grid-2" style={{ gridTemplateColumns: '1.2fr 0.8fr 1fr' }}>
            <div className="field">
              <label htmlFor="fr-name">Tên khu vực *</label>
              <input
                id="fr-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Quận 1, Thủ Đức"
              />
            </div>
            <div className="field">
              <label htmlFor="fr-unit">Đơn vị khoảng cách</label>
              <select
                id="fr-unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as DistanceUnit)}
              >
                <option value="km">KM</option>
                <option value="mi">M</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="fr-tz">Múi giờ</label>
              <select id="fr-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                <option value="Asia/Ho_Chi_Minh">Asia/Ho_Chi_Minh</option>
                <option value="Asia/Bangkok">Asia/Bangkok</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1.4fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="fr-status">Trạng thái</label>
              <select
                id="fr-status"
                value={isActive ? 'active' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'active')}
              >
                <option value="active">Đang hoạt động</option>
                <option value="paused">Tạm ngưng</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="fr-market">Thị trường *</label>
              <select
                id="fr-market"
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
                    {m.label || `Việt Nam · ${m.currencyCode}`}
                  </option>
                ))}
              </select>
              <p className="field-help">
                Phí giao hàng tại khu vực này được tính theo đơn vị tiền tệ của thị trường.{' '}
                <Link to="/settings/markets">Quản lý thị trường</Link>
              </p>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="fr-caption">Mô tả ngắn</label>
            <input
              id="fr-caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ví dụ: Trung tâm TP.HCM"
            />
          </div>
        </section>

        <section className="form-section">
          <h2>Ranh giới khu vực trên bản đồ</h2>
          <BoundaryMapEditor
            title="Vẽ ranh giới vùng giao đồ ăn"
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
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/food-regions')}
          >
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Lưu khu vực'}
          </button>
        </div>
      </form>
    </div>
  );
}
