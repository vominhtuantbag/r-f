import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { PromoAppliesTo, PromoDiscountType } from '@ridefood/types';
import {
  APPLIES_TO_LABELS,
  DISCOUNT_TYPE_LABELS,
  EVERY_MARKET_OPTION,
  fromDatetimeLocalValue,
  getPromo,
  loadFoodRegionsForPromo,
  loadPromoMarkets,
  loadTaxiRegionsForPromo,
  savePromo,
  toDatetimeLocalValue,
} from '../data/promosApi';
import type { AdminFoodRegion } from '../data/foodCatalogApi';
import type { AdminMarketOption, AdminRegion } from '../data/regionsApi';
import './ops/ops-shared.css';

const EVERY = EVERY_MARKET_OPTION.id;

export function PromoFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [taxiRegions, setTaxiRegions] = useState<AdminRegion[]>([]);
  const [foodRegions, setFoodRegions] = useState<AdminFoodRegion[]>([]);

  const [code, setCode] = useState('');
  const [description, setDescription] = useState('');
  const [discountType, setDiscountType] = useState<PromoDiscountType>('percentage');
  const [marketKey, setMarketKey] = useState<string>(EVERY);
  const [discountValue, setDiscountValue] = useState(10);
  const [maxDiscount, setMaxDiscount] = useState<number | ''>('');
  const [minOrder, setMinOrder] = useState<number | ''>('');
  const [appliesTo, setAppliesTo] = useState<PromoAppliesTo>('both');
  const [startsAt, setStartsAt] = useState(() => toDatetimeLocalValue(new Date().toISOString()));
  const [expiresAt, setExpiresAt] = useState(() => {
    const d = new Date();
    d.setMonth(d.getMonth() + 1);
    return toDatetimeLocalValue(d.toISOString());
  });
  const [maxTotalUses, setMaxTotalUses] = useState(0);
  const [maxUsesPerUser, setMaxUsesPerUser] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [grantedOnly, setGrantedOnly] = useState(false);
  const [restrictRegions, setRestrictRegions] = useState(true);
  const [taxiRegionIds, setTaxiRegionIds] = useState<string[]>([]);
  const [foodRegionIds, setFoodRegionIds] = useState<string[]>([]);
  const [taxiPick, setTaxiPick] = useState('');
  const [foodPick, setFoodPick] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [m, taxi, food] = await Promise.all([
          loadPromoMarkets(),
          loadTaxiRegionsForPromo(),
          loadFoodRegionsForPromo(),
        ]);
        if (!alive) return;
        setMarkets(m);
        setTaxiRegions(taxi);
        setFoodRegions(food);
        if (isEdit && id) {
          const row = await getPromo(id);
          if (!row) throw new Error('Không tìm thấy mã khuyến mãi');
          setCode(row.code);
          setDescription(row.description);
          setDiscountType(row.discountType);
          setMarketKey(row.marketId ?? EVERY);
          setDiscountValue(row.discountValue);
          setMaxDiscount(row.maxDiscountMinor ?? '');
          setMinOrder(row.minOrderMinor ?? '');
          setAppliesTo(row.appliesTo);
          setStartsAt(toDatetimeLocalValue(row.startsAt));
          setExpiresAt(toDatetimeLocalValue(row.expiresAt));
          setMaxTotalUses(row.maxTotalUses ?? 0);
          setMaxUsesPerUser(row.maxUsesPerUser);
          setIsActive(row.isActive);
          setFirstOrderOnly(row.firstOrderOnly);
          setGrantedOnly(row.grantedOnly);
          setRestrictRegions(row.restrictRegions);
          setTaxiRegionIds([...row.taxiRegionIds]);
          setFoodRegionIds([...row.foodRegionIds]);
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

  useEffect(() => {
    if (discountType === 'fixed' && marketKey === EVERY) {
      if (markets[0]) setMarketKey(markets[0].id);
    }
  }, [discountType, marketKey, markets]);

  const taxiOptions = useMemo(
    () => taxiRegions.filter((r) => !taxiRegionIds.includes(r.id)),
    [taxiRegions, taxiRegionIds],
  );
  const foodOptions = useMemo(
    () => foodRegions.filter((r) => !foodRegionIds.includes(r.id)),
    [foodRegions, foodRegionIds],
  );

  function addTaxi(idToAdd: string) {
    if (!idToAdd) return;
    setTaxiRegionIds((prev) => (prev.includes(idToAdd) ? prev : [...prev, idToAdd]));
    setTaxiPick('');
  }

  function addFood(idToAdd: string) {
    if (!idToAdd) return;
    setFoodRegionIds((prev) => (prev.includes(idToAdd) ? prev : [...prev, idToAdd]));
    setFoodPick('');
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await savePromo(
        {
          code,
          description,
          discountType,
          discountValue,
          marketId: marketKey === EVERY ? null : marketKey,
          appliesTo,
          maxDiscountMinor: maxDiscount === '' ? null : Number(maxDiscount),
          minOrderMinor: minOrder === '' ? null : Number(minOrder),
          startsAt: fromDatetimeLocalValue(startsAt),
          expiresAt: fromDatetimeLocalValue(expiresAt),
          maxTotalUses: maxTotalUses <= 0 ? null : maxTotalUses,
          maxUsesPerUser,
          isActive,
          firstOrderOnly,
          grantedOnly,
          restrictRegions,
          taxiRegionIds: restrictRegions ? taxiRegionIds : [],
          foodRegionIds: restrictRegions ? foodRegionIds : [],
        },
        id,
      );
      window.alert(
        isEdit ? 'Đã cập nhật mã khuyến mãi thành công.' : 'Đã tạo mã khuyến mãi mới thành công.',
      );
      navigate('/promos');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được mã khuyến mãi');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/promos">Mã khuyến mãi</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa khuyến mãi' : 'Thêm khuyến mãi'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 980 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Chi tiết khuyến mãi</h2>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
            <div className="field">
              <label htmlFor="promo-code">Mã khuyến mãi *</label>
              <input
                id="promo-code"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                required
                placeholder="Ví dụ: WELCOME50"
              />
            </div>
            <div className="field">
              <label htmlFor="promo-desc">Mô tả</label>
              <input
                id="promo-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ví dụ: Giảm 50% cho chuyến xe đầu tiên"
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1.3fr 0.9fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="promo-dtype">Loại giảm giá</label>
              <select
                id="promo-dtype"
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as PromoDiscountType)}
              >
                {(Object.keys(DISCOUNT_TYPE_LABELS) as PromoDiscountType[]).map((t) => (
                  <option key={t} value={t}>
                    {DISCOUNT_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="promo-market">Thị trường</label>
              <select
                id="promo-market"
                value={marketKey}
                onChange={(e) => setMarketKey(e.target.value)}
              >
                <option value={EVERY} disabled={discountType === 'fixed'}>
                  {EVERY_MARKET_OPTION.label}
                  {discountType === 'fixed' ? ' — không dùng với số tiền cố định' : ''}
                </option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="promo-value">Giá trị giảm *</label>
              <input
                id="promo-value"
                type="number"
                min={1}
                max={discountType === 'percentage' ? 100 : undefined}
                step={discountType === 'percentage' ? 1 : 1000}
                value={discountValue}
                onChange={(e) => setDiscountValue(Number(e.target.value) || 0)}
                required
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1.2fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="promo-max">Giảm tối đa (không bắt buộc)</label>
              <input
                id="promo-max"
                type="number"
                min={0}
                step={1000}
                value={maxDiscount}
                onChange={(e) =>
                  setMaxDiscount(e.target.value === '' ? '' : Number(e.target.value) || 0)
                }
                placeholder="Ví dụ: 100000"
              />
            </div>
            <div className="field">
              <label htmlFor="promo-min">Giá trị đơn tối thiểu</label>
              <input
                id="promo-min"
                type="number"
                min={0}
                step={1000}
                value={minOrder}
                onChange={(e) =>
                  setMinOrder(e.target.value === '' ? '' : Number(e.target.value) || 0)
                }
                placeholder="Ví dụ: 30000"
              />
            </div>
            <div className="field">
              <label htmlFor="promo-applies">Áp dụng cho</label>
              <select
                id="promo-applies"
                value={appliesTo}
                onChange={(e) => setAppliesTo(e.target.value as PromoAppliesTo)}
              >
                {(Object.keys(APPLIES_TO_LABELS) as PromoAppliesTo[]).map((a) => (
                  <option key={a} value={a}>
                    {APPLIES_TO_LABELS[a]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="promo-start">Ngày bắt đầu *</label>
              <input
                id="promo-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="promo-end">Ngày kết thúc *</label>
              <input
                id="promo-end"
                type="datetime-local"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="promo-limit">Giới hạn tổng lượt dùng (0 = không giới hạn)</label>
              <input
                id="promo-limit"
                type="number"
                min={0}
                value={maxTotalUses}
                onChange={(e) => setMaxTotalUses(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="promo-per-user">Số lượt dùng mỗi khách *</label>
              <input
                id="promo-per-user"
                type="number"
                min={1}
                value={maxUsesPerUser}
                onChange={(e) => setMaxUsesPerUser(Number(e.target.value) || 1)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="promo-status">Trạng thái</label>
              <select
                id="promo-status"
                value={isActive ? 'live' : 'paused'}
                onChange={(e) => setIsActive(e.target.value === 'live')}
              >
                <option value="live">Đang chạy</option>
                <option value="paused">Tạm dừng</option>
              </select>
            </div>
          </div>

          <div className="promo-checks" style={{ marginTop: '1rem' }}>
            <label className="check-inline">
              <input
                type="checkbox"
                checked={firstOrderOnly}
                onChange={(e) => setFirstOrderOnly(e.target.checked)}
              />
              <span>Chỉ áp dụng cho đơn đầu tiên</span>
            </label>

            <label className="check-inline" style={{ alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={grantedOnly}
                onChange={(e) => setGrantedOnly(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                Chỉ dành cho khách hàng được tặng mã
                <span className="field-help" style={{ display: 'block', marginTop: 4 }}>
                  Mã tặng riêng: cấp trực tiếp từ trang khách hàng. Người khác không thể dùng và mã
                  sẽ hiển thị trong danh sách ưu đãi của khách trên ứng dụng.
                </span>
              </span>
            </label>

            <label className="check-inline" style={{ alignItems: 'flex-start' }}>
              <input
                type="checkbox"
                checked={restrictRegions}
                onChange={(e) => setRestrictRegions(e.target.checked)}
                style={{ marginTop: 3 }}
              />
              <span>
                Giới hạn theo vùng hoạt động đã chọn
                <span className="field-help" style={{ display: 'block', marginTop: 4 }}>
                  Chỉ người dùng thuộc các vùng đã chọn mới có thể sử dụng mã khuyến mãi này.
                </span>
              </span>
            </label>
          </div>

          {restrictRegions ? (
            <div
              className="form-grid-2"
              style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
            >
              <div className="field">
                <label>Vùng đặt xe</label>
                <div className="chip-field">
                  {taxiRegionIds.map((rid) => {
                    const name = taxiRegions.find((r) => r.id === rid)?.name ?? rid;
                    return (
                      <span key={rid} className="chip">
                        {name}
                        <button
                          type="button"
                          aria-label={`Xóa ${name}`}
                          onClick={() =>
                            setTaxiRegionIds((prev) => prev.filter((x) => x !== rid))
                          }
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                  <select
                    value={taxiPick}
                    onChange={(e) => addTaxi(e.target.value)}
                    aria-label="Thêm vùng đặt xe"
                  >
                    <option value="">+ Thêm vùng…</option>
                    {taxiOptions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>Khu vực giao đồ ăn</label>
                <div className="chip-field">
                  {foodRegionIds.map((rid) => {
                    const name = foodRegions.find((r) => r.id === rid)?.name ?? rid;
                    return (
                      <span key={rid} className="chip">
                        {name}
                        <button
                          type="button"
                          aria-label={`Xóa ${name}`}
                          onClick={() =>
                            setFoodRegionIds((prev) => prev.filter((x) => x !== rid))
                          }
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                  <select
                    value={foodPick}
                    onChange={(e) => addFood(e.target.value)}
                    aria-label="Thêm khu vực giao đồ ăn"
                  >
                    <option value="">+ Thêm khu vực…</option>
                    {foodOptions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : null}
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/promos')}>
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
