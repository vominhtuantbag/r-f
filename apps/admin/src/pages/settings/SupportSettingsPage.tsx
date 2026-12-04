import { useEffect, useState, type FormEvent } from 'react';
import {
  loadSupportSlaSettings,
  saveSupportSlaSettings,
  type SupportSlaSettings,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

export function SupportSettingsPage() {
  const [form, setForm] = useState<SupportSlaSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadSupportSlaSettings();
        if (alive) setForm(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được hỗ trợ');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setError(null);
    try {
      await saveSupportSlaSettings(form);
      window.alert('Đã lưu mục tiêu phản hồi hỗ trợ.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải…</p>;
  if (!form) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  return (
    <form className="settings-main" onSubmit={(e) => void onSubmit(e)}>
      <header className="settings-block-head">
        <h2>Hỗ trợ</h2>
        <p>
          Mục tiêu thời gian phản hồi và xử lý ticket hỗ trợ. Ticket quá hạn mục tiêu sẽ được đánh
          dấu Quá hạn trong hàng chờ và trên bảng điều khiển.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Mục tiêu phản hồi</h3>
          <p>
            Cả hai được tính từ lúc khách mở ticket. Khi ticket đang chờ khách phản hồi, thời gian
            đó không tính vào mục tiêu xử lý hoàn tất.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="sla-first">Phản hồi đầu tiên trong (phút) *</label>
              <input
                id="sla-first"
                type="number"
                min={1}
                value={form.firstReplyMinutes}
                onChange={(e) =>
                  setForm({ ...form, firstReplyMinutes: Number(e.target.value) || 1 })
                }
                required
              />
              <p className="field-help">Đến khi nhân viên hoặc quản trị viên trả lời chat lần đầu.</p>
            </div>
            <div className="field">
              <label htmlFor="sla-resolve">Xử lý hoàn tất trong (giờ) *</label>
              <input
                id="sla-resolve"
                type="number"
                min={1}
                value={form.resolveHours}
                onChange={(e) => setForm({ ...form, resolveHours: Number(e.target.value) || 1 })}
                required
              />
              <p className="field-help">
                Đến khi ticket được đánh dấu đã giải quyết, kể cả ticket chuyển cấp.
              </p>
            </div>
          </div>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      <div className="form-footer">
        <button type="submit" className="btn" disabled={saving}>
          {saving ? 'Đang lưu…' : 'Lưu cài đặt'}
        </button>
      </div>
    </form>
  );
}
