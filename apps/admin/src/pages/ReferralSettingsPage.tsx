import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  loadReferralSettings,
  saveReferralSettings,
  type MarketReward,
} from '../data/referralsApi';
import './ops/ops-shared.css';

export function ReferralSettingsPage() {
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState(false);
  const [daysToEnterCode, setDaysToEnterCode] = useState(30);
  const [rewards, setRewards] = useState<MarketReward[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const cfg = await loadReferralSettings();
        if (!alive) return;
        setEnabled(cfg.enabled);
        setDaysToEnterCode(cfg.daysToEnterCode);
        setRewards(cfg.rewards.map((r) => ({ ...r })));
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được cài đặt');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function updateReward(marketId: string, patch: Partial<MarketReward>) {
    setRewards((prev) => prev.map((r) => (r.marketId === marketId ? { ...r, ...patch } : r)));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveReferralSettings({ enabled, daysToEnterCode, rewards });
      window.alert('Đã lưu cài đặt giới thiệu.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được cài đặt');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải cài đặt…</p>;

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>Giới thiệu bạn bè</h2>
        <p>
          Khách hàng mời bạn bè bằng mã giới thiệu riêng. Khi khách hàng mới nhập mã và hoàn thành
          chuyến xe hoặc đơn đồ ăn đầu tiên, cả hai cùng nhận tiền thưởng vào ví.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Giới thiệu bạn bè</h3>
          <p>
            Khi tắt, màn hình Mời bạn bè trên ứng dụng khách hàng sẽ thông báo chương trình tạm
            ngưng và không thể nhập mã.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <label className="settings-check-card">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
            />
            <span>
              <strong>Bật chương trình giới thiệu</strong>
              <small>
                Những khách hàng đã liên kết mã giới thiệu trước đó vẫn sẽ nhận thưởng nếu bạn tắt
                chương trình sau này.
              </small>
            </span>
          </label>

          <div className="field" style={{ marginTop: '1rem' }}>
            <label htmlFor="ref-days">Số ngày được phép nhập mã sau khi đăng ký *</label>
            <input
              id="ref-days"
              type="number"
              min={1}
              value={daysToEnterCode}
              onChange={(e) => setDaysToEnterCode(Number(e.target.value) || 1)}
              required
            />
            <p className="field-help">
              Khách hàng mới chỉ có thể nhập mã giới thiệu của bạn bè trong số ngày này kể từ lúc
              đăng ký và trước khi hoàn thành chuyến xe hoặc đơn hàng đầu tiên.
            </p>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Tiền thưởng</h3>
          <p>
            Chi trả vào ví của cả hai theo thị trường và đơn vị tiền tệ của khách hàng mới. Để cả
            hai ở mức 0 nếu không áp dụng thưởng cho thị trường đó.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="reward-grid">
            {rewards.map((r) => (
              <div key={r.marketId} className="reward-market">
                <div className="field">
                  <label htmlFor={`inviter-${r.marketId}`}>Người giới thiệu · {r.marketName}</label>
                  <input
                    id={`inviter-${r.marketId}`}
                    type="number"
                    min={0}
                    step={1000}
                    value={r.inviterMinor}
                    onChange={(e) =>
                      updateReward(r.marketId, { inviterMinor: Number(e.target.value) || 0 })
                    }
                  />
                  <p className="field-help">{r.currencyCode}</p>
                </div>
                <div className="field">
                  <label htmlFor={`invitee-${r.marketId}`}>Khách hàng mới · {r.marketName}</label>
                  <input
                    id={`invitee-${r.marketId}`}
                    type="number"
                    min={0}
                    step={1000}
                    value={r.inviteeMinor}
                    onChange={(e) =>
                      updateReward(r.marketId, { inviteeMinor: Number(e.target.value) || 0 })
                    }
                  />
                  <p className="field-help">{r.currencyCode}</p>
                </div>
              </div>
            ))}
            {rewards.length === 0 ? (
              <p className="muted">Chưa có thị trường. Hãy cấu hình thị trường trước.</p>
            ) : null}
          </div>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}

      <div className="form-footer">
        <button type="button" className="btn btn-ghost" onClick={() => navigate('/referrals')}>
          Quay lại
        </button>
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
        </button>
      </div>
    </form>
  );
}
