import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AUDIENCE_HINTS,
  AUDIENCE_LABELS,
  estimateRecipients,
  FREQUENCY_LABELS,
  fromDatetimeLocalValue,
  getCampaign,
  loadCampaignMarkets,
  MESSAGE_MAX,
  saveCampaign,
  toDatetimeLocalValue,
  WEEKDAY_LABELS,
  type CampaignAudience,
  type CampaignFrequency,
  type CampaignTiming,
  type WeekdayKey,
} from '../data/campaignsApi';
import type { AdminMarketOption } from '../data/regionsApi';
import './ops/ops-shared.css';

const WEEKDAY_ORDER: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export function CampaignFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [audience, setAudience] = useState<CampaignAudience>('all');
  const [marketId, setMarketId] = useState<string>('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [timing, setTiming] = useState<CampaignTiming>('schedule');
  const [frequency, setFrequency] = useState<CampaignFrequency>('once');
  const [sendAt, setSendAt] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    return toDatetimeLocalValue(d.toISOString());
  });
  const [customWeekdays, setCustomWeekdays] = useState<WeekdayKey[]>([]);
  const [customDates, setCustomDates] = useState<string[]>([]);
  const [datePick, setDatePick] = useState('');
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const m = await loadCampaignMarkets();
        if (!alive) return;
        setMarkets(m);
        if (isEdit && id) {
          const row = await getCampaign(id);
          if (!row) throw new Error('Không tìm thấy chiến dịch');
          setAudience(row.audience);
          setMarketId(row.marketId ?? '');
          setTitle(row.title);
          setMessage(row.message);
          setTiming(row.timing);
          setFrequency(row.frequency ?? 'once');
          if (row.sendAt) setSendAt(toDatetimeLocalValue(row.sendAt));
          setCustomWeekdays([...row.customWeekdays]);
          setCustomDates([...row.customDates]);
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

  const recipients = useMemo(
    () => estimateRecipients(audience, marketId || null),
    [audience, marketId],
  );
  const charsLeft = Math.max(0, MESSAGE_MAX - message.length);

  function toggleWeekday(day: WeekdayKey) {
    setCustomWeekdays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  function addCustomDate(value: string) {
    if (!value) return;
    setCustomDates((prev) => (prev.includes(value) ? prev : [...prev, value].sort()));
    setDatePick('');
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveCampaign(
        {
          title,
          message,
          audience,
          marketId: marketId || null,
          timing,
          frequency: timing === 'schedule' ? frequency : null,
          sendAt: timing === 'schedule' ? fromDatetimeLocalValue(sendAt) : null,
          customWeekdays: frequency === 'custom' ? customWeekdays : [],
          customDates: frequency === 'custom' ? customDates : [],
        },
        id,
      );
      window.alert(
        timing === 'now'
          ? 'Đã gửi chiến dịch thông báo thành công.'
          : 'Đã lên lịch chiến dịch thông báo thành công.',
      );
      navigate('/campaigns');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được chiến dịch');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/campaigns">Chiến dịch thông báo</Link> / {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa chiến dịch thông báo' : 'Thêm chiến dịch thông báo'}</h1>
      </div>

      <form className="form-card campaign-form" onSubmit={(e) => void onSubmit(e)}>
        <section className="settings-row" style={{ borderTop: 'none', paddingTop: 0 }}>
          <div className="settings-row-desc">
            <h3>Đối tượng nhận</h3>
            <p>
              Chỉ những người đang đăng nhập ứng dụng trên điện thoại và có bật quyền nhận thông báo
              mới nhận được thông báo đẩy.
            </p>
          </div>
          <div className="settings-row-ctrl">
            <div className="choice-cards">
              {(Object.keys(AUDIENCE_LABELS) as CampaignAudience[]).map((a) => (
                <label key={a} className={`choice-card${audience === a ? ' is-on' : ''}`}>
                  <input
                    type="radio"
                    name="audience"
                    checked={audience === a}
                    onChange={() => setAudience(a)}
                  />
                  <span>
                    <strong>{AUDIENCE_LABELS[a]}</strong>
                    <small>{AUDIENCE_HINTS[a]}</small>
                  </span>
                </label>
              ))}
            </div>
            <div className="field" style={{ marginTop: '0.85rem', maxWidth: 360 }}>
              <label htmlFor="camp-market">Thị trường</label>
              <select
                id="camp-market"
                value={marketId}
                onChange={(e) => setMarketId(e.target.value)}
              >
                <option value="">Mọi thị trường</option>
                {markets.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="field-help" style={{ marginTop: '0.55rem' }}>
              {recipients} người sẽ nhận thông báo này.
            </p>
          </div>
        </section>

        <section className="settings-row">
          <div className="settings-row-desc">
            <h3>Nội dung</h3>
            <p>
              Giữ tiêu đề ngắn gọn để tránh bị cắt chữ trên màn hình điện thoại. Nội dung sẽ gửi
              đúng như đã viết theo ngôn ngữ này tới mọi người nhận.
            </p>
          </div>
          <div className="settings-row-ctrl campaign-message-grid">
            <div>
              <div className="field">
                <label htmlFor="camp-title">Tiêu đề *</label>
                <input
                  id="camp-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="Ví dụ: Giảm 20% chuyến xe cuối tuần này"
                />
              </div>
              <div className="field" style={{ marginTop: '0.85rem' }}>
                <label htmlFor="camp-body">Nội dung</label>
                <textarea
                  id="camp-body"
                  rows={5}
                  value={message}
                  maxLength={MESSAGE_MAX}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Ví dụ: Nhập mã CUOITUAN20 khi thanh toán để nhận ưu đãi đến hết tối Chủ Nhật."
                />
                <p className="field-help">{charsLeft} ký tự còn lại</p>
              </div>
            </div>
            <aside className="push-preview" aria-label="Xem trước thông báo">
              <div className="push-preview-label">Xem trước</div>
              <div className="push-preview-card">
                <div className="push-preview-app">HỎA TIỄN</div>
                <div className="push-preview-title">{title.trim() || 'Tiêu đề'}</div>
                <div className="push-preview-body">
                  {message.trim() || 'Nội dung thông báo của bạn'}
                </div>
              </div>
            </aside>
          </div>
        </section>

        <section className="settings-row">
          <div className="settings-row-desc">
            <h3>Lịch trình</h3>
            <p>
              Chọn gửi ngay hoặc thiết lập lịch gửi theo tần suất mong muốn (múi giờ Việt Nam / hệ
              thống).
            </p>
          </div>
          <div className="settings-row-ctrl">
            <div className="choice-cards choice-cards-2">
              <label className={`choice-card${timing === 'now' ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="timing"
                  checked={timing === 'now'}
                  onChange={() => setTiming('now')}
                />
                <span>
                  <strong>Gửi ngay</strong>
                  <small>
                    Gửi đi trong khoảng 1–2 phút; tệp người nhận lớn có thể gửi rải rác trong vài
                    phút.
                  </small>
                </span>
              </label>
              <label className={`choice-card${timing === 'schedule' ? ' is-on' : ''}`}>
                <input
                  type="radio"
                  name="timing"
                  checked={timing === 'schedule'}
                  onChange={() => setTiming('schedule')}
                />
                <span>
                  <strong>Lịch trình</strong>
                  <small>Thiết lập thời gian và tần suất gửi định kỳ hoặc tùy chỉnh.</small>
                </span>
              </label>
            </div>

            {timing === 'schedule' ? (
              <div className="schedule-panel">
                <div className="field" style={{ maxWidth: 320 }}>
                  <label htmlFor="camp-send-at">Thời gian bắt đầu / Giờ gửi *</label>
                  <input
                    id="camp-send-at"
                    type="datetime-local"
                    value={sendAt}
                    onChange={(e) => setSendAt(e.target.value)}
                    required
                  />
                </div>

                <div className="field" style={{ marginTop: '0.85rem' }}>
                  <label>Tần suất lịch trình</label>
                  <div className="freq-cards">
                    {(Object.keys(FREQUENCY_LABELS) as CampaignFrequency[]).map((f) => (
                      <label key={f} className={`freq-card${frequency === f ? ' is-on' : ''}`}>
                        <input
                          type="radio"
                          name="frequency"
                          checked={frequency === f}
                          onChange={() => setFrequency(f)}
                        />
                        <span>{FREQUENCY_LABELS[f]}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {frequency === 'custom' ? (
                  <div className="custom-schedule">
                    <div className="field">
                      <label>Chọn thứ trong tuần</label>
                      <div className="weekday-chips">
                        {WEEKDAY_ORDER.map((d) => (
                          <button
                            key={d}
                            type="button"
                            className={`weekday-chip${customWeekdays.includes(d) ? ' is-on' : ''}`}
                            onClick={() => toggleWeekday(d)}
                          >
                            {WEEKDAY_LABELS[d]}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="field" style={{ marginTop: '0.85rem' }}>
                      <label htmlFor="camp-custom-date">Thêm ngày cụ thể trên lịch</label>
                      <div className="chip-field">
                        {customDates.map((d) => (
                          <span key={d} className="chip">
                            {d.split('-').reverse().join('/')}
                            <button
                              type="button"
                              aria-label={`Xóa ngày ${d}`}
                              onClick={() =>
                                setCustomDates((prev) => prev.filter((x) => x !== d))
                              }
                            >
                              ×
                            </button>
                          </span>
                        ))}
                        <input
                          id="camp-custom-date"
                          type="date"
                          value={datePick}
                          onChange={(e) => addCustomDate(e.target.value)}
                        />
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/campaigns')}>
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang xử lý…' : 'Gửi chiến dịch'}
          </button>
        </div>
      </form>
    </div>
  );
}
