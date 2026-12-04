import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  DAY_LABELS,
  getHourlySlot,
  loadHourlySlotMarkets,
  saveHourlySlot,
} from '../data/hourlySlotsApi';
import type { AdminMarketOption } from '../data/regionsApi';
import './ops/ops-shared.css';

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7];

export function TimeSlotFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [name, setName] = useState('');
  const [marketId, setMarketId] = useState('');
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('12:00');
  const [daysOfWeek, setDaysOfWeek] = useState<number[]>([1, 2, 3, 4, 5]);
  const [baseFare, setBaseFare] = useState('80000');
  const [capacity, setCapacity] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const m = await loadHourlySlotMarkets();
        if (!alive) return;
        setMarkets(m);
        if (!isEdit && m[0] && !marketId) setMarketId(m[0].id);

        if (isEdit && id) {
          const row = await getHourlySlot(id);
          if (!alive) return;
          if (!row) throw new Error('Không tìm thấy khung giờ');
          setName(row.name);
          setMarketId(row.marketId);
          setStartTime(row.startTime);
          setEndTime(row.endTime);
          setDaysOfWeek([...row.daysOfWeek]);
          setBaseFare(String(row.baseFareMinor));
          setCapacity(row.capacity == null ? '' : String(row.capacity));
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isEdit]);

  function toggleDay(day: number) {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const fare = Number(baseFare);
      const capRaw = capacity.trim();
      const cap = capRaw === '' ? null : Number(capRaw);
      await saveHourlySlot(
        {
          name,
          marketId,
          startTime,
          endTime,
          daysOfWeek,
          baseFareMinor: fare,
          capacity: cap,
          isActive,
        },
        id,
      );
      window.alert(isEdit ? 'Đã cập nhật khung giờ thành công.' : 'Đã tạo khung giờ mới thành công.');
      navigate('/time-slots');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được khung giờ');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/time-slots">Chuyến theo giờ</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa khung giờ' : 'Thêm khung giờ'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin khung giờ</h2>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="hs-name">Tên *</label>
              <input
                id="hs-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Ca sáng"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hs-market">Thị trường *</label>
              <select
                id="hs-market"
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
              <label htmlFor="hs-start">Giờ bắt đầu *</label>
              <input
                id="hs-start"
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hs-end">Giờ kết thúc *</label>
              <input
                id="hs-end"
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hs-fare">Giá cơ sở (đồng) *</label>
              <input
                id="hs-fare"
                type="number"
                min={0}
                step={1000}
                value={baseFare}
                onChange={(e) => setBaseFare(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="hs-capacity">Sức chứa (tuỳ chọn)</label>
              <input
                id="hs-capacity"
                type="number"
                min={0}
                step={1}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                placeholder="Để trống nếu không giới hạn"
              />
            </div>
            <div className="field">
              <label htmlFor="hs-active">Trạng thái</label>
              <select
                id="hs-active"
                value={isActive ? '1' : '0'}
                onChange={(e) => setIsActive(e.target.value === '1')}
              >
                <option value="1">Đang hoạt động</option>
                <option value="0">Tạm ngưng</option>
              </select>
            </div>
          </div>

          <div className="field" style={{ marginTop: '1rem' }}>
            <label>Ngày trong tuần *</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {ALL_DAYS.map((day) => {
                const on = daysOfWeek.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    className={`btn ${on ? '' : 'btn-ghost'}`}
                    onClick={() => toggleDay(day)}
                    aria-pressed={on}
                  >
                    {DAY_LABELS[day]}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <Link to="/time-slots" className="btn btn-ghost">
            Hủy
          </Link>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu thay đổi' : 'Tạo khung giờ'}
          </button>
        </div>
      </form>
    </div>
  );
}
