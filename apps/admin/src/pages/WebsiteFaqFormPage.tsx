import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getFaq, saveFaq } from '../data/websiteApi';
import './ops/ops-shared.css';

export function WebsiteFaqFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEdit || !id) {
      setLoading(false);
      return;
    }
    let alive = true;
    void (async () => {
      try {
        const row = await getFaq(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy FAQ');
        setQuestion(row.question);
        setAnswer(row.answer);
        setSortOrder(row.sortOrder);
        setIsActive(row.isActive);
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

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await saveFaq({ question, answer, sortOrder, isActive }, id);
      window.alert(isEdit ? 'Đã cập nhật FAQ.' : 'Đã thêm FAQ.');
      navigate('/website?tab=faqs');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được FAQ');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/website?tab=faqs">FAQs</Link> / {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa FAQ' : 'Thêm FAQ'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>FAQ</h2>
          <p className="hint">
            Câu hỏi và câu trả lời này sẽ hiển thị trên màn hình FAQ của ứng dụng di động và website.
          </p>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="faq-q">Câu hỏi *</label>
            <input
              id="faq-q"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
              placeholder="Ví dụ: Làm sao để hủy chuyến xe hoặc đơn đồ ăn?"
            />
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="faq-a">Câu trả lời *</label>
            <textarea
              id="faq-a"
              rows={6}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              required
            />
          </div>

          <div
            className="form-grid-2"
            style={{
              gridTemplateColumns: '160px 1fr',
              marginTop: '0.85rem',
              alignItems: 'end',
            }}
          >
            <div className="field">
              <label htmlFor="faq-sort">Thứ tự hiển thị</label>
              <input
                id="faq-sort"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              />
            </div>
            <label className="check-inline" style={{ paddingBottom: '0.35rem' }}>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Đang hoạt động</span>
            </label>
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/website?tab=faqs')}
          >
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
