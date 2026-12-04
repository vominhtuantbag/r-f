import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { PaymentMethod } from '@ridefood/types';
import { SystemMap } from '../components/map/SystemMap';
import {
  resolveGooglePlacePoint,
  searchPlacesSystem,
} from '../data/mapSearch';
import {
  createDispatchRide,
  loadLiveDrivers,
  quoteFare,
  type FareQuote,
  type LiveDriver,
  type PlaceSuggestion,
} from '../data/opsApi';
import { loadIntegrationsSettings } from '../data/settingsExtendedApi';
import { getDeviceMapCenter, type LatLng } from '../lib/geo';
import { formatVnd } from '../lib/format';
import './ops/ops-shared.css';

export function DispatchPage() {
  const navigate = useNavigate();
  const placeHostRef = useRef<HTMLDivElement | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pickupQ, setPickupQ] = useState('');
  const [pickupDetail, setPickupDetail] = useState('');
  const [pickup, setPickup] = useState<PlaceSuggestion | null>(null);
  const [dropQ, setDropQ] = useState('');
  const [dropDetail, setDropDetail] = useState('');
  const [dropoff, setDropoff] = useState<PlaceSuggestion | null>(null);
  const [pickupSuggest, setPickupSuggest] = useState<PlaceSuggestion[]>([]);
  const [dropSuggest, setDropSuggest] = useState<PlaceSuggestion[]>([]);
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [when, setWhen] = useState<'now' | 'schedule'>('now');
  const [scheduleAt, setScheduleAt] = useState('');
  const [mode, setMode] = useState<'broadcast' | 'assign'>('broadcast');
  const [drivers, setDrivers] = useState<LiveDriver[]>([]);
  const [driversLoading, setDriversLoading] = useState(false);
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [quote, setQuote] = useState<FareQuote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opsCenter, setOpsCenter] = useState<LatLng>({ lat: 16.0471, lng: 108.2068 });

  const mapCenter: LatLng = pickup?.point ?? dropoff?.point ?? opsCenter;

  async function refreshDrivers(near: LatLng | null) {
    setDriversLoading(true);
    try {
      const rows = await loadLiveDrivers({ near, radiusMeters: 8_000 });
      // Keep offline drivers too — presence flag is often stale; still allow assign
      setDrivers(rows);
    } finally {
      setDriversLoading(false);
    }
  }

  useEffect(() => {
    void getDeviceMapCenter().then(({ point }) => setOpsCenter(point));
  }, []);

  useEffect(() => {
    void refreshDrivers(pickup?.point ?? null);
  }, [pickup?.point?.lat, pickup?.point?.lng]);

  useEffect(() => {
    if (pickup || pickupQ.trim().length < 2) {
      setPickupSuggest([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchPlacesSystem(pickupQ).then(setPickupSuggest);
    }, 280);
    return () => window.clearTimeout(t);
  }, [pickupQ, pickup]);

  useEffect(() => {
    if (dropoff || dropQ.trim().length < 2) {
      setDropSuggest([]);
      return;
    }
    const t = window.setTimeout(() => {
      void searchPlacesSystem(dropQ).then(setDropSuggest);
    }, 280);
    return () => window.clearTimeout(t);
  }, [dropQ, dropoff]);

  const markers = useMemo(() => {
    const list = [];
    if (pickup) {
      list.push({
        id: 'pickup',
        point: pickup.point,
        label: `Đón · ${pickup.title}`,
        tone: 'pickup' as const,
      });
    }
    if (dropoff) {
      list.push({
        id: 'dropoff',
        point: dropoff.point,
        label: `Đến · ${dropoff.title}`,
        tone: 'dropoff' as const,
      });
    }
    for (const d of drivers) {
      list.push({
        id: d.id,
        point: d.point,
        label: `${d.name} · ${d.status === 'free' ? 'Rảnh' : 'Đang có chuyến'}`,
        tone: d.status === 'busy' ? ('busy' as const) : ('free' as const),
        selected: assignedDriverId === d.id,
      });
    }
    return list;
  }, [pickup, dropoff, drivers, assignedDriverId]);

  async function pickPlace(
    suggestion: PlaceSuggestion,
    kind: 'pickup' | 'dropoff',
  ): Promise<void> {
    let next = suggestion;
    const needsResolve =
      Boolean(suggestion.placeId) &&
      (!Number.isFinite(suggestion.point.lat) ||
        !Number.isFinite(suggestion.point.lng) ||
        (suggestion.point.lat === 0 && suggestion.point.lng === 0));

    if (needsResolve && suggestion.placeId && placeHostRef.current) {
      const settings = await loadIntegrationsSettings();
      const key = settings.googleBrowserKey.trim();
      if (key) {
        const point = await resolveGooglePlacePoint(suggestion.placeId, key, placeHostRef.current);
        if (!point) {
          setError('Không lấy được tọa độ địa chỉ này. Thử chọn gợi ý khác.');
          return;
        }
        next = { ...suggestion, point, address: suggestion.address || suggestion.title };
      }
    }

    if (!Number.isFinite(next.point.lat) || !Number.isFinite(next.point.lng)) {
      setError('Địa chỉ thiếu tọa độ hợp lệ. Vui lòng chọn lại từ gợi ý bản đồ.');
      return;
    }

    setError(null);
    if (kind === 'pickup') {
      setPickup(next);
      setPickupQ(next.address || next.title);
      setPickupSuggest([]);
      setQuote(null);
    } else {
      setDropoff(next);
      setDropQ(next.address || next.title);
      setDropSuggest([]);
      setQuote(null);
    }
  }

  async function onQuote() {
    setError(null);
    if (!pickup || !dropoff) {
      setError('Vui lòng chọn điểm đón và điểm đến trước khi tính giá.');
      return;
    }
    setQuoting(true);
    try {
      setQuote(await quoteFare(pickup.point, dropoff.point));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tính được giá cước');
    } finally {
      setQuoting(false);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !phone.trim()) {
      setError('Vui lòng nhập họ tên và số điện thoại khách đặt.');
      return;
    }
    if (!pickup || !dropoff) {
      setError('Vui lòng chọn đủ địa chỉ đón và địa chỉ đến.');
      return;
    }
    if (mode === 'assign' && !assignedDriverId) {
      setError('Vui lòng chọn tài xế cụ thể hoặc đổi sang phát yêu cầu.');
      return;
    }
    if (when === 'schedule' && !scheduleAt) {
      setError('Vui lòng chọn thời gian đặt lịch.');
      return;
    }
    setSaving(true);
    try {
      let currentQuote = quote;
      if (!currentQuote) {
        currentQuote = await quoteFare(pickup.point, dropoff.point);
        setQuote(currentQuote);
      }
      const result = await createDispatchRide({
        bookerName: name.trim(),
        bookerPhone: phone.trim(),
        pickupAddress: pickup.address,
        pickupDetail: pickupDetail.trim() || undefined,
        pickupPoint: pickup.point,
        dropoffAddress: dropoff.address,
        dropoffDetail: dropDetail.trim() || undefined,
        dropoffPoint: dropoff.point,
        paymentMethod: payment,
        when,
        scheduledAt: when === 'schedule' ? new Date(scheduleAt).toISOString() : null,
        mode,
        assignedDriverId: mode === 'assign' ? assignedDriverId : null,
      });
      window.alert(
        `Đã tạo chuyến ${result.code}. Tài xế trên web/app Driver sẽ nhận thông báo đẩy ngay khi chuyến được phát.`,
      );
      navigate('/rides');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được chuyến');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div ref={placeHostRef} style={{ width: 0, height: 0, overflow: 'hidden' }} aria-hidden />
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/dispatch">Điều phối chuyến</Link> / Tạo
        chuyến
      </p>
      <div className="ops-title-row">
        <h1>Điều phối chuyến</h1>
      </div>

      <form className="form-card" onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Khách đặt</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="booker-name">Họ và tên *</label>
              <input
                id="booker-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="booker-phone">Số điện thoại *</label>
              <input
                id="booker-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                required
              />
              <p className="field-help">
                Nếu số điện thoại này đã từng đặt trước đó, hệ thống sẽ dùng lại tài khoản hiện có.
              </p>
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Hành trình</h2>
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="pickup">Địa chỉ đón *</label>
            <input
              id="pickup"
              value={pickupQ}
              onChange={(e) => {
                setPickupQ(e.target.value);
                setPickup(null);
              }}
              placeholder="Nhập địa chỉ thật (VD: 123 Nguyễn Huệ, Đà Nẵng)…"
              required={!pickup}
              autoComplete="off"
            />
            <p className="field-help">
              Gợi ý theo bản đồ hệ thống (Google Places hoặc OpenStreetMap), không dùng danh sách mẫu.
            </p>
            {!pickup && pickupSuggest.length > 0 ? (
              <div className="suggest-list">
                {pickupSuggest.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="suggest-item"
                    onClick={() => void pickPlace(p, 'pickup')}
                  >
                    <strong>{p.title}</strong>
                    <span>{p.address}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="pickup-detail">Chi tiết điểm đón (không bắt buộc)</label>
            <input
              id="pickup-detail"
              value={pickupDetail}
              onChange={(e) => setPickupDetail(e.target.value)}
              placeholder="Số nhà, tòa nhà, tầng, địa danh..."
            />
          </div>
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="dropoff">Địa chỉ đến *</label>
            <input
              id="dropoff"
              value={dropQ}
              onChange={(e) => {
                setDropQ(e.target.value);
                setDropoff(null);
              }}
              placeholder="Nhập địa chỉ thật (VD: Sân bay Nội Bài, Hà Nội)…"
              required={!dropoff}
              autoComplete="off"
            />
            <p className="field-help">
              Gợi ý theo bản đồ hệ thống (Google Places hoặc OpenStreetMap), không dùng danh sách mẫu.
            </p>
            {!dropoff && dropSuggest.length > 0 ? (
              <div className="suggest-list">
                {dropSuggest.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className="suggest-item"
                    onClick={() => void pickPlace(p, 'dropoff')}
                  >
                    <strong>{p.title}</strong>
                    <span>{p.address}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="drop-detail">Chi tiết điểm đến (không bắt buộc)</label>
            <input
              id="drop-detail"
              value={dropDetail}
              onChange={(e) => setDropDetail(e.target.value)}
              placeholder="Số nhà, tòa nhà, tầng, địa danh..."
            />
          </div>
          <div className="field" style={{ marginBottom: '0.75rem' }}>
            <label htmlFor="pay">Phương thức thanh toán *</label>
            <select
              id="pay"
              value={payment}
              onChange={(e) => setPayment(e.target.value as PaymentMethod)}
            >
              <option value="cash">Tiền mặt</option>
              <option value="wallet">Chuyển khoản / Ví</option>
            </select>
          </div>
          <div style={{ marginTop: '0.85rem' }}>
            <button type="button" className="btn btn-ghost" onClick={() => void onQuote()} disabled={quoting}>
              {quoting ? 'Đang tính…' : 'TÍNH GIÁ CƯỚC'}
            </button>
          </div>
          {quote ? (
            <div className="quote-box">
              {quote.vehicleName} · {(quote.distanceMeters / 1000).toFixed(1)} km · ~{quote.durationMinutes}{' '}
              phút · Ước tính {formatVnd(quote.fareMinor)}
            </div>
          ) : null}
        </section>

        <section className="form-section">
          <h2>Tài xế gần đây</h2>
          <p className="hint">
            Bản đồ theo Cài đặt → Tích hợp. Sau khi chọn điểm đón, bản đồ tự căn giữa quanh điểm đón
            và hiện tài xế trực tuyến đủ điều kiện trong bán kính ~8 km.
            {driversLoading ? ' Đang cập nhật…' : ` Đang hiện ${drivers.length} tài xế.`}
          </p>
          <SystemMap
            center={mapCenter}
            zoom={pickup ? 14 : 12}
            markers={markers}
            height={360}
            showLegend
            onMarkerClick={(id) => {
              if (drivers.some((d) => d.id === id)) {
                setMode('assign');
                setAssignedDriverId(id);
              }
            }}
          />
          <p className="hint" style={{ marginTop: '0.65rem' }}>
            {driversLoading
              ? 'Đang tải tài xế…'
              : `Có ${drivers.length} tài xế đủ điều kiện trên bản đồ. Bấm marker hoặc chọn «Chỉ định tài xế» bên dưới.`}
          </p>
        </section>

        <section className="form-section">
          <h2>Thời điểm đặt</h2>
          <div className="radio-stack">
            <label className={`radio-card${when === 'now' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="when"
                checked={when === 'now'}
                onChange={() => setWhen('now')}
              />
              <div>
                <strong>Ngay bây giờ</strong>
                <p>Điều phối chuyến ngay lập tức.</p>
              </div>
            </label>
            <label className={`radio-card${when === 'schedule' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="when"
                checked={when === 'schedule'}
                onChange={() => {
                  setWhen('schedule');
                  setMode('broadcast');
                  setAssignedDriverId('');
                }}
              />
              <div>
                <strong>Đặt lịch cho sau</strong>
                <p>
                  Chuyến được ghi nhận và tự động phát tới tài xế gần điểm đón khi sắp tới giờ.
                </p>
                {when === 'schedule' ? (
                  <input
                    type="datetime-local"
                    value={scheduleAt}
                    onChange={(e) => setScheduleAt(e.target.value)}
                    style={{ marginTop: '0.55rem' }}
                  />
                ) : null}
              </div>
            </label>
          </div>
        </section>

        <section className="form-section">
          <h2>Hình thức điều phối</h2>
          <div className="radio-stack">
            <label className={`radio-card${mode === 'broadcast' ? ' is-on' : ''}`}>
              <input
                type="radio"
                name="mode"
                checked={mode === 'broadcast'}
                onChange={() => setMode('broadcast')}
              />
              <div>
                <strong>Phát yêu cầu tới tài xế gần đây</strong>
                <p>
                  Gửi tới các tài xế quanh điểm đón; ai nhận trước sẽ được giao. Tài xế nhận thông báo
                  đẩy trên web/app Driver.
                </p>
              </div>
            </label>
            <div className={`radio-card${mode === 'assign' ? ' is-on' : ''}`}>
              <label className="radio-card-main">
                <input
                  type="radio"
                  name="mode"
                  checked={mode === 'assign'}
                  onChange={() => {
                    setMode('assign');
                    void refreshDrivers(pickup?.point ?? null);
                  }}
                  disabled={when === 'schedule'}
                />
                <div>
                  <strong>Chỉ định tài xế cụ thể</strong>
                  <p>
                    Tạo chuyến và gán trực tiếp cho tài xế bạn chọn. Chỉ áp dụng cho chuyến đặt ngay.
                  </p>
                </div>
              </label>
              {mode === 'assign' && when !== 'schedule' ? (
                <div
                  className="field"
                  style={{ marginTop: '0.75rem', marginLeft: '1.75rem' }}
                  onClick={(e) => e.stopPropagation()}
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <label htmlFor="assign-driver">Chọn tài xế cụ thể *</label>
                  <select
                    id="assign-driver"
                    value={assignedDriverId}
                    onChange={(e) => setAssignedDriverId(e.target.value)}
                    required={mode === 'assign'}
                  >
                    <option value="">— Chọn tài xế —</option>
                    {drivers.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} · {d.vehicleLabel} ·{' '}
                        {d.status === 'free'
                          ? 'Rảnh'
                          : d.status === 'busy'
                            ? 'Đang có chuyến'
                            : 'Ngoại tuyến'}
                      </option>
                    ))}
                  </select>
                  {drivers.length === 0 ? (
                    <p className="field-help">
                      Chưa có tài xế trong danh sách. Thêm/duyệt tài xế ở menu Tài xế, hoặc bật
                      online trên app Driver rồi bấm Làm mới.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/rides')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang tạo…' : 'Tạo chuyến'}
          </button>
        </div>
      </form>
    </div>
  );
}
