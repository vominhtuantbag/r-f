import { useEffect, useMemo, useState } from 'react';
import {
  loadNotificationTemplates,
  NOTIF_CATEGORY_LABELS,
  saveNotificationTemplate,
  type NotifCategory,
  type NotifTemplate,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

const TABS = Object.keys(NOTIF_CATEGORY_LABELS) as NotifCategory[];

export function NotificationsSettingsPage() {
  const [rows, setRows] = useState<NotifTemplate[]>([]);
  const [tab, setTab] = useState<NotifCategory>('rides');
  const [drafts, setDrafts] = useState<Record<string, NotifTemplate>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadNotificationTemplates();
        if (!alive) return;
        setRows(data);
        const map: Record<string, NotifTemplate> = {};
        for (const r of data) map[r.id] = { ...r };
        setDrafts(map);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được thông báo');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const list = useMemo(
    () => rows.filter((r) => r.category === tab).map((r) => drafts[r.id] ?? r),
    [rows, tab, drafts],
  );

  function patchDraft(id: string, partial: Partial<NotifTemplate>) {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id]!, ...partial } }));
  }

  async function saveOne(id: string) {
    const row = drafts[id];
    if (!row) return;
    setSavingId(id);
    setError(null);
    try {
      await saveNotificationTemplate(row);
      setRows((prev) => prev.map((r) => (r.id === id ? { ...row } : r)));
      window.alert('Đã lưu mẫu thông báo.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được');
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="settings-main">
      <header className="settings-block-head">
        <h2>Cài đặt thông báo</h2>
        <p>
          Tùy chỉnh mẫu thông báo tự động gửi tới khách hàng, tài xế và quán ăn khi có sự kiện
          chuyến xe, đơn hàng, thanh toán hoặc hỗ trợ.
        </p>
      </header>

      <div className="status-pills status-pills-underline" style={{ marginBottom: '1rem' }}>
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            className={`status-pill${tab === t ? ' active' : ''}`}
            onClick={() => setTab(t)}
          >
            {NOTIF_CATEGORY_LABELS[t]}
          </button>
        ))}
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="notif-card-list">
        {list.map((r) => (
          <article key={r.id} className="notif-card">
            <div className="notif-card-head">
              <div>
                <code className="audit-event-key">{r.eventKey}</code>
                <h3>{r.eventLabel}</h3>
                <p className="muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                  Gửi tới: {r.audience}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                disabled={savingId === r.id}
                onClick={() => void saveOne(r.id)}
              >
                {savingId === r.id ? 'Đang lưu…' : 'Lưu'}
              </button>
            </div>
            <div className="field" style={{ marginTop: '0.75rem' }}>
              <label htmlFor={`t-${r.id}`}>Tiêu đề</label>
              <input
                id={`t-${r.id}`}
                value={r.title}
                onChange={(e) => patchDraft(r.id, { title: e.target.value })}
              />
            </div>
            <div className="field" style={{ marginTop: '0.65rem' }}>
              <label htmlFor={`b-${r.id}`}>Nội dung</label>
              <textarea
                id={`b-${r.id}`}
                rows={3}
                value={r.body}
                onChange={(e) => patchDraft(r.id, { body: e.target.value })}
              />
            </div>
            <button type="button" className="link-btn" style={{ marginTop: '0.5rem' }}>
              + Ngôn ngữ khác (0)
            </button>
          </article>
        ))}
        {!loading && list.length === 0 ? (
          <p className="muted">Chưa có mẫu thông báo trong nhóm này.</p>
        ) : null}
      </div>
    </div>
  );
}
