import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  getSubscriptionPlan,
  INTERVAL_LABELS,
  loadSubscriptionMarkets,
  saveSubscriptionPlan,
  type SubscriptionInterval,
} from '../data/subscriptionsApi';
import type { AdminMarketOption } from '../data/regionsApi';
import './ops/ops-shared.css';

export function SubscriptionFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [name, setName] = useState('');
  const [interval, setInterval] = useState<SubscriptionInterval>('monthly');
  const [priceMinor, setPriceMinor] = useState('99000');
  const [currencyCode, setCurrencyCode] = useState('VND');
  const [currencySymbol, setCurrencySymbol] = useState('₫');
  const [currencyDecimalPlaces, setCurrencyDecimalPlaces] = useState('0');
  const [rideDiscountPercent, setRideDiscountPercent] = useState('10');
  const [freeFoodDelivery, setFreeFoodDelivery] = useState(false);
  const [freeDeliveryMax, setFreeDeliveryMax] = useState('');
  const [marketIds, setMarketIds] = useState<string[]>([]);
  const [marketPick, setMarketPick] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const m = await loadSubscriptionMarkets();
        if (!alive) return;
        setMarkets(m);

        if (isEdit && id) {
          const row = await getSubscriptionPlan(id);
          if (!alive) return;
          if (!row) throw new Error('Không tìm thấy gói hội viên');
          setName(row.name);
          setInterval(row.interval);
          setPriceMinor(String(row.priceMinor));
          setCurrencyCode(row.currencyCode);
          setCurrencySymbol(row.currencySymbol);
          setCurrencyDecimalPlaces(String(row.currencyDecimalPlaces));
          setRideDiscountPercent(String(row.rideDiscountPercent));
          setFreeFoodDelivery(row.freeFoodDelivery);
          setFreeDeliveryMax(
            row.freeDeliveryMaxOrdersPerMonth == null
              ? ''
              : String(row.freeDeliveryMaxOrdersPerMonth),
          );
          setMarketIds([...row.marketIds]);
          setFeaturesText(row.features.join('\n'));
          setIsActive(row.isActive);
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

  function addMarket() {
    if (!marketPick || marketIds.includes(marketPick)) return;
    setMarketIds((prev) => [...prev, marketPick]);
    setMarketPick('');
  }

  function removeMarket(mid: string) {
    setMarketIds((prev) => prev.filter((x) => x !== mid));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const maxOrders =
        freeDeliveryMax.trim() === '' ? null : Number(freeDeliveryMax);
      await saveSubscriptionPlan(
        {
          name,
          interval,
          priceMinor: Number(priceMinor),
          currencyCode,
          currencySymbol,
          currencyDecimalPlaces: Number(currencyDecimalPlaces),
          rideDiscountPercent: Number(rideDiscountPercent),
          freeFoodDelivery,
          freeDeliveryMaxOrdersPerMonth: maxOrders,
          marketIds,
          features: featuresText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean),
          isActive,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật gói thành công.' : 'Đã tạo gói mới thành công.');
      navigate('/subscriptions');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được gói');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/subscriptions">Gói hội viên</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa gói hội viên' : 'Thêm gói hội viên'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin gói</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="sub-name">Tên gói *</label>
              <input
                id="sub-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="sub-interval">Chu kỳ *</label>
              <select
                id="sub-interval"
                value={interval}
                onChange={(e) => setInterval(e.target.value as SubscriptionInterval)}
              >
                {(Object.keys(INTERVAL_LABELS) as SubscriptionInterval[]).map((k) => (
                  <option key={k} value={k}>
                    {INTERVAL_LABELS[k]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="sub-price">Giá (đồng nhỏ nhất) *</label>
              <input
                id="sub-price"
                type="number"
                min={0}
                step={1000}
                value={priceMinor}
                onChange={(e) => setPriceMinor(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="sub-discount">Giảm cước xe (%)</label>
              <input
                id="sub-discount"
                type="number"
                min={0}
                max={100}
                step={0.01}
                value={rideDiscountPercent}
                onChange={(e) => setRideDiscountPercent(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sub-ccy">Mã tiền tệ</label>
              <input
                id="sub-ccy"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                maxLength={3}
              />
            </div>
            <div className="field">
              <label htmlFor="sub-sym">Ký hiệu tiền tệ</label>
              <input
                id="sub-sym"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sub-dec">Số chữ số thập phân</label>
              <input
                id="sub-dec"
                type="number"
                min={0}
                max={4}
                value={currencyDecimalPlaces}
                onChange={(e) => setCurrencyDecimalPlaces(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="sub-active">Trạng thái</label>
              <select
                id="sub-active"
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
          <h2>Ưu đãi giao đồ ăn</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="sub-free-food">Miễn phí giao đồ ăn</label>
              <select
                id="sub-free-food"
                value={freeFoodDelivery ? '1' : '0'}
                onChange={(e) => setFreeFoodDelivery(e.target.value === '1')}
              >
                <option value="0">Không</option>
                <option value="1">Có</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="sub-free-max">Số đơn miễn phí / tháng</label>
              <input
                id="sub-free-max"
                type="number"
                min={0}
                value={freeDeliveryMax}
                onChange={(e) => setFreeDeliveryMax(e.target.value)}
                placeholder="Để trống nếu không giới hạn"
                disabled={!freeFoodDelivery}
              />
            </div>
          </div>
        </section>

        <section className="form-section">
          <h2>Thị trường áp dụng</h2>
          <p className="muted" style={{ marginTop: 0 }}>
            Để trống = không gắn thị trường cụ thể (mảng rỗng trên DB).
          </p>
          <div className="form-grid-2" style={{ alignItems: 'end' }}>
            <div className="field">
              <label htmlFor="sub-market-pick">Thêm thị trường</label>
              <select
                id="sub-market-pick"
                value={marketPick}
                onChange={(e) => setMarketPick(e.target.value)}
              >
                <option value="">Chọn thị trường</option>
                {markets
                  .filter((m) => !marketIds.includes(m.id))
                  .map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
              </select>
            </div>
            <div className="field">
              <button type="button" className="btn btn-ghost" onClick={addMarket}>
                Thêm
              </button>
            </div>
          </div>
          {marketIds.length ? (
            <ul style={{ margin: '0.5rem 0 0', paddingLeft: '1.2rem' }}>
              {marketIds.map((mid) => {
                const label =
                  markets.find((m) => m.id === mid)?.label.split(' · ')[0] ?? mid;
                return (
                  <li key={mid}>
                    {label}{' '}
                    <button
                      type="button"
                      className="btn btn-ghost"
                      style={{ padding: '0.1rem 0.4rem', fontSize: '0.8rem' }}
                      onClick={() => removeMarket(mid)}
                    >
                      Gỡ
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">Chưa chọn thị trường.</p>
          )}
        </section>

        <section className="form-section">
          <h2>Tính năng (mỗi dòng một mục)</h2>
          <div className="field">
            <label htmlFor="sub-features">Danh sách ưu đãi</label>
            <textarea
              id="sub-features"
              rows={4}
              value={featuresText}
              onChange={(e) => setFeaturesText(e.target.value)}
              placeholder={'Giảm 10% cước xe\nMiễn phí giao đồ ăn'}
            />
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <Link to="/subscriptions" className="btn btn-ghost">
            Hủy
          </Link>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Tạo gói'}
          </button>
        </div>
      </form>
    </div>
  );
}
