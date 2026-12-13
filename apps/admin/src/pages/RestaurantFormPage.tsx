import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getSupabase, isSupabaseMockMode } from '@ridefood/supabase';
import {
  emptyHours,
  fileToDataUrl,
  getAdminRestaurant,
  REVIEW_STATUS_LABELS,
  saveRestaurant,
  WEEK_DAYS,
  type DayHours,
  type RestaurantReviewStatus,
} from '../data/foodOpsApi';
import {
  loadFoodCategories,
  loadFoodRegions,
  type AdminFoodCategory,
  type AdminFoodRegion,
} from '../data/foodCatalogApi';
import './ops/ops-shared.css';

export function RestaurantFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [regions, setRegions] = useState<AdminFoodRegion[]>([]);
  const [availableCategories, setAvailableCategories] = useState<AdminFoodCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [name, setName] = useState('');
  const [regionId, setRegionId] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [lat, setLat] = useState(10.7769);
  const [lng, setLng] = useState(106.7009);
  const [prepMinutes, setPrepMinutes] = useState(25);
  const [minOrder, setMinOrder] = useState(30_000);
  const [reviewStatus, setReviewStatus] = useState<RestaurantReviewStatus>('approved');
  const [isActive, setIsActive] = useState(true);
  const [categories, setCategories] = useState<string[]>([]);
  const [hours, setHours] = useState<DayHours[]>(emptyHours);
  const [applyAllDays, setApplyAllDays] = useState(false);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [logoName, setLogoName] = useState<string | null>(null);
  const [coverName, setCoverName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCategories = useCallback(async () => {
    try {
      const list = (await loadFoodCategories()).filter((c) => c.isActive);
      setAvailableCategories(list);
      return list;
    } catch {
      setAvailableCategories([]);
      return [] as AdminFoodCategory[];
    } finally {
      setCategoriesLoading(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [regs, cats] = await Promise.all([
          loadFoodRegions().then((list) => list.filter((r) => r.isActive)),
          refreshCategories(),
        ]);
        if (!alive) return;
        setRegions(regs);
        if (!isEdit && regs[0]) setRegionId(regs[0].id);
        if (isEdit && id) {
          const row = await getAdminRestaurant(id);
          if (!row) throw new Error('Không tìm thấy quán ăn');
          setName(row.name);
          setRegionId(row.regionId ?? regs[0]?.id ?? '');
          setDescription(row.description ?? '');
          setAddress(row.address);
          {
            const digits = row.phone.replace(/\D/g, '');
            const local =
              digits.startsWith('84') && digits.length >= 11
                ? `0${digits.slice(2, 11)}`
                : digits.startsWith('0')
                  ? digits.slice(0, 10)
                  : digits.length === 9
                    ? `0${digits}`
                    : digits.slice(0, 10);
            setPhone(local);
          }
          setEmail(row.email ?? '');
          setLat(row.lat);
          setLng(row.lng);
          setPrepMinutes(row.prepMinutes);
          setMinOrder(row.minOrderMinor);
          setReviewStatus(row.reviewStatus);
          setIsActive(row.isOpen);
          // Chuẩn hóa danh mục đã lưu (id, slug hoặc tên cũ) khớp với Danh mục món hiện tại
          const byId = new Set(cats.map((c) => c.id));
          const byNameOrSlug = new Map<string, string>();
          for (const c of cats) {
            byNameOrSlug.set(c.name.trim().toLowerCase(), c.id);
            byNameOrSlug.set(c.slug.trim().toLowerCase(), c.id);
          }
          const normalizedCats = Array.from(
            new Set(
              row.categories
                .map((raw) => {
                  if (byId.has(raw)) return raw;
                  return byNameOrSlug.get(raw.trim().toLowerCase()) ?? null;
                })
                .filter((v): v is string => Boolean(v)),
            ),
          );
          setCategories(normalizedCats);
          const loadedHours = row.hours.length ? row.hours : emptyHours();
          setHours(loadedHours);
          const first = loadedHours[0];
          const allSame =
            first !== undefined &&
            loadedHours.length === WEEK_DAYS.length &&
            Boolean(first.open || first.close) &&
            loadedHours.every(
              (h) => h.open === first.open && h.close === first.close,
            );
          setApplyAllDays(allSame);
          setLogoDataUrl(row.logoUrl);
          setCoverDataUrl(row.coverUrl);
          setLogoName(row.logoUrl ? 'Đã có logo' : null);
          setCoverName(row.coverUrl ? 'Đã có ảnh bìa' : null);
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
  }, [id, isEdit, refreshCategories]);

  // Cập nhật realtime khi Danh mục món thay đổi trên Supabase
  useEffect(() => {
    if (isSupabaseMockMode()) return;
    const sb = getSupabase();
    const channel = sb
      .channel(`admin-restaurant-form-categories-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_categories' },
        () => {
          void refreshCategories();
        },
      )
      .subscribe();
    return () => {
      void sb.removeChannel(channel);
    };
  }, [refreshCategories]);

  function toggleCategory(cat: string) {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  }

  function setHour(day: string, patch: Partial<DayHours>) {
    setHours((prev) => prev.map((h) => (h.day === day ? { ...h, ...patch } : h)));
  }

  function setAllHours(patch: Partial<Pick<DayHours, 'open' | 'close'>>) {
    setHours((prev) => {
      const base = WEEK_DAYS.map((day) => {
        const existing = prev.find((h) => h.day === day);
        return existing ? { ...existing, ...patch } : { day, open: '', close: '', ...patch };
      });
      return base;
    });
  }

  function toggleApplyAllDays(checked: boolean) {
    setApplyAllDays(checked);
    if (checked) {
      const seed =
        hours.find((h) => h.open || h.close) ??
        hours[0] ?? { day: WEEK_DAYS[0], open: '', close: '' };
      setAllHours({ open: seed.open, close: seed.close });
    }
  }

  async function onPick(file: File | null, kind: 'logo' | 'cover') {
    if (!file) return;
    setError(null);
    try {
      const data = await fileToDataUrl(file);
      if (kind === 'logo') {
        setLogoDataUrl(data);
        setLogoName(file.name);
      } else {
        setCoverDataUrl(data);
        setCoverName(file.name);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!isEdit) {
      if (!phone.trim() || phone.replace(/\D/g, '').length < 9) {
        setError('Vui lòng nhập số điện thoại hợp lệ (10 số) cho tài khoản quán.');
        return;
      }
      if (!password.trim() || password.trim().length < 6) {
        setError('Mật khẩu đăng nhập tối thiểu 6 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Mật khẩu xác nhận không khớp.');
        return;
      }
    }
    setSaving(true);
    try {
      await saveRestaurant(
        {
          name,
          regionId,
          description,
          address,
          phonePrefix: '',
          phone,
          email,
          lat,
          lng,
          prepMinutes,
          minOrderMinor: minOrder,
          reviewStatus,
          isActive,
          categories,
          hours,
          logoDataUrl,
          coverDataUrl,
          password: !isEdit ? password.trim() : undefined,
          confirmPassword: !isEdit ? confirmPassword.trim() : undefined,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật quán ăn thành công.' : 'Đã tạo quán ăn thành công.');
      navigate('/restaurants');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được quán ăn');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/restaurants">Quán ăn</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa quán ăn' : 'Thêm quán ăn'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 960 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin cơ bản</h2>
          <p className="hint">Tạo hồ sơ quán ăn / đối tác mới.</p>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1.2fr 1fr' }}>
            <div className="field">
              <label htmlFor="rst-name">Tên quán *</label>
              <input
                id="rst-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="rst-region">Khu vực giao đồ ăn</label>
              <select
                id="rst-region"
                value={regionId}
                onChange={(e) => setRegionId(e.target.value)}
                required
              >
                <option value="">
                  {regions.length ? 'Chọn khu vực' : 'Chưa có khu vực — thêm tại Đồ ăn → Khu vực giao'}
                </option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                    {r.marketName ? ` · ${r.marketName}` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="rst-desc">Mô tả</label>
            <textarea
              id="rst-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="rst-addr">Địa chỉ</label>
            <input
              id="rst-addr"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1.2fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="rst-phone">Số điện thoại</label>
              <input
                id="rst-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, '').slice(0, 10))}
                placeholder="0987123456"
                inputMode="tel"
                maxLength={10}
              />
              <p className="field-help">10 số Việt Nam, ví dụ 0987123456.</p>
            </div>
            <div className="field">
              <label htmlFor="rst-email">Email</label>
              <input
                id="rst-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          {!isEdit ? (
            <div
              className="form-grid-2"
              style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
            >
              <div className="field">
                <label htmlFor="rst-password">Mật khẩu đăng nhập *</label>
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  <input
                    id="rst-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                    autoComplete="new-password"
                    placeholder="Tối thiểu 6 ký tự"
                  />
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
                <p className="field-help">
                  Chủ quán dùng số điện thoại và mật khẩu này để đăng nhập Hỏa Tiễn Đối Tác.
                </p>
              </div>
              <div className="field">
                <label htmlFor="rst-password2">Xác nhận mật khẩu *</label>
                <input
                  id="rst-password2"
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Nhập lại mật khẩu"
                />
              </div>
            </div>
          ) : null}

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="rst-lat">Vĩ độ</label>
              <input
                id="rst-lat"
                type="number"
                step="0.0001"
                value={lat}
                onChange={(e) => setLat(Number(e.target.value) || 0)}
              />
              <p className="field-help">Tọa độ OpenStreetMap (không dùng Google Maps)</p>
            </div>
            <div className="field">
              <label htmlFor="rst-lng">Kinh độ</label>
              <input
                id="rst-lng"
                type="number"
                step="0.0001"
                value={lng}
                onChange={(e) => setLng(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="rst-prep">Thời gian chuẩn bị (phút)</label>
              <input
                id="rst-prep"
                type="number"
                min={0}
                value={prepMinutes}
                onChange={(e) => setPrepMinutes(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{
              gridTemplateColumns: '1fr 1fr auto',
              marginTop: '0.85rem',
              alignItems: 'end',
            }}
          >
            <div className="field">
              <label htmlFor="rst-min">Giá trị đơn tối thiểu</label>
              <input
                id="rst-min"
                type="number"
                min={0}
                step={1000}
                value={minOrder}
                onChange={(e) => setMinOrder(Number(e.target.value) || 0)}
              />
            </div>
            <div className="field">
              <label htmlFor="rst-review">Trạng thái duyệt</label>
              <select
                id="rst-review"
                value={reviewStatus}
                onChange={(e) =>
                  setReviewStatus(e.target.value as RestaurantReviewStatus)
                }
              >
                {(Object.keys(REVIEW_STATUS_LABELS) as RestaurantReviewStatus[]).map(
                  (s) => (
                    <option key={s} value={s}>
                      {REVIEW_STATUS_LABELS[s]}
                    </option>
                  ),
                )}
              </select>
            </div>
            <label className="check-inline" style={{ paddingBottom: '0.65rem' }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Đang hoạt động</span>
            </label>
          </div>
        </section>

        <section className="form-section">
          <h2>Danh mục món ăn</h2>
          <p className="hint">
            Chọn các danh mục ẩm thực / món ăn phù hợp với quán này (đồng bộ trực tiếp từ Danh mục món).
          </p>
          {categoriesLoading ? (
            <p className="muted">Đang tải danh mục món...</p>
          ) : availableCategories.length === 0 ? (
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.75rem 0',
              }}
            >
              <span className="muted">Chưa có danh mục món nào đang hoạt động.</span>
              <Link to="/categories/add" className="btn btn-sm">
                + Thêm danh mục
              </Link>
            </div>
          ) : (
            <div className="category-grid">
              {availableCategories.map((cat) => (
                <label key={cat.id} className="multi-select-item">
                  <input
                    type="checkbox"
                    checked={categories.includes(cat.id)}
                    onChange={() => toggleCategory(cat.id)}
                  />
                  {cat.imageDataUrl ? (
                    <img
                      src={cat.imageDataUrl}
                      alt=""
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 4,
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                  ) : null}
                  <span>{cat.name}</span>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="form-section">
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
              marginBottom: '0.35rem',
            }}
          >
            <h2 style={{ margin: 0 }}>Giờ mở cửa</h2>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                fontSize: '0.9rem',
                fontWeight: 600,
                color: '#0f172a',
                userSelect: 'none',
              }}
              title="Áp dụng cùng một khung giờ mở cửa cho tất cả các ngày trong tuần"
            >
              <input
                type="checkbox"
                checked={applyAllDays}
                onChange={(e) => toggleApplyAllDays(e.target.checked)}
                aria-label="Áp dụng tất cả các ngày"
                style={{ accentColor: '#1BA8B5', width: 16, height: 16 }}
              />
              <span>Áp dụng tất cả các ngày</span>
            </label>
          </div>
          <p className="hint">Để trống khung giờ đối với ngày nghỉ / đóng cửa.</p>
          <div className="hours-list">
            {applyAllDays ? (
              (() => {
                const allRow = hours[0] ?? { day: 'Tất cả', open: '', close: '' };
                return (
                  <div className="hours-row">
                    <span className="hours-day">Tất cả</span>
                    <input
                      type="time"
                      value={allRow.open}
                      onChange={(e) => setAllHours({ open: e.target.value })}
                      aria-label="Tất cả các ngày mở cửa"
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={allRow.close}
                      onChange={(e) => setAllHours({ close: e.target.value })}
                      aria-label="Tất cả các ngày đóng cửa"
                    />
                  </div>
                );
              })()
            ) : (
              WEEK_DAYS.map((day) => {
                const row = hours.find((h) => h.day === day) ?? { day, open: '', close: '' };
                return (
                  <div key={day} className="hours-row">
                    <span className="hours-day">{day}</span>
                    <input
                      type="time"
                      value={row.open}
                      onChange={(e) => setHour(day, { open: e.target.value })}
                      aria-label={`${day} mở cửa`}
                    />
                    <span>–</span>
                    <input
                      type="time"
                      value={row.close}
                      onChange={(e) => setHour(day, { close: e.target.value })}
                      aria-label={`${day} đóng cửa`}
                    />
                  </div>
                );
              })
            )}
          </div>
        </section>

        <section className="form-section">
          <h2>Hình ảnh</h2>
          <p className="hint">Tải lên ảnh logo và ảnh bìa cho quán ăn này.</p>
          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1.4fr' }}>
            <div className="field">
              <label>Logo</label>
              <div className={`upload-box${logoDataUrl ? ' has-img' : ''}`}>
                {logoDataUrl ? (
                  <img src={logoDataUrl} alt="Logo" />
                ) : (
                  <span className="muted">Chưa có logo</span>
                )}
              </div>
              <div className="file-field" style={{ marginTop: '0.55rem' }}>
                <label className="file-btn">
                  Chọn tệp
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void onPick(e.target.files?.[0] ?? null, 'logo')}
                  />
                </label>
                <span className="file-name">
                  {logoName ?? 'Chưa có tệp nào được chọn'}
                </span>
              </div>
            </div>
            <div className="field">
              <label>Ảnh bìa</label>
              <div className={`upload-box upload-box-wide${coverDataUrl ? ' has-img' : ''}`}>
                {coverDataUrl ? (
                  <img src={coverDataUrl} alt="Ảnh bìa" />
                ) : (
                  <span className="muted">Chưa có ảnh bìa</span>
                )}
              </div>
              <div className="file-field" style={{ marginTop: '0.55rem' }}>
                <label className="file-btn">
                  Chọn tệp
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => void onPick(e.target.files?.[0] ?? null, 'cover')}
                  />
                </label>
                <span className="file-name">
                  {coverName ?? 'Chưa có tệp nào được chọn'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/restaurants')}
          >
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu' : 'Tạo quán ăn'}
          </button>
        </div>
      </form>
    </div>
  );
}
