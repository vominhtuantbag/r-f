import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AGENT_ROLE_LABELS,
  getSupportAgent,
  saveSupportAgent,
  type SupportAgentRole,
} from '../data/supportApi';
import './ops/ops-shared.css';

export function SupportAgentFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [maxRefund, setMaxRefund] = useState<number | ''>(100_000);
  const [role, setRole] = useState<SupportAgentRole>('support');
  const [isActive, setIsActive] = useState(true);
  const [canRefund, setCanRefund] = useState(true);
  const [note, setNote] = useState('');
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
        const row = await getSupportAgent(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy nhân viên hỗ trợ');
        setName(row.name);
        setEmail(row.email);
        setRole(row.role);
        setMaxRefund(row.maxRefundMinor ?? '');
        setIsActive(row.isActive);
        setCanRefund(row.canRefund);
        setNote(row.note);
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
      await saveSupportAgent(
        {
          name,
          email,
          password,
          role,
          maxRefundMinor: maxRefund === '' ? null : Number(maxRefund),
          canRefund,
          isActive,
          note,
        },
        id,
      );
      window.alert(
        isEdit ? 'Đã cập nhật nhân viên hỗ trợ.' : 'Đã tạo nhân viên hỗ trợ thành công.',
      );
      navigate('/support?tab=agents');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được nhân viên');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/support?tab=agents">Nhân viên hỗ trợ</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa nhân viên hỗ trợ' : 'Thêm nhân viên hỗ trợ'}</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 720 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="field">
              <label htmlFor="sa-name">Họ và tên *</label>
              <input
                id="sa-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="sa-email">Email *</label>
              <input
                id="sa-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="sa-pass">Mật khẩu {isEdit ? '' : '*'}</label>
              <input
                id="sa-pass"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required={!isEdit}
                placeholder={isEdit ? 'Để trống nếu không đổi' : ''}
              />
            </div>
            <div className="field">
              <label htmlFor="sa-refund">Hạn mức hoàn tiền tối đa</label>
              <input
                id="sa-refund"
                type="number"
                min={0}
                step={1000}
                value={maxRefund}
                onChange={(e) =>
                  setMaxRefund(e.target.value === '' ? '' : Number(e.target.value) || 0)
                }
                disabled={!canRefund}
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="sa-role">Vai trò</label>
            <select
              id="sa-role"
              value={role}
              onChange={(e) => setRole(e.target.value as SupportAgentRole)}
            >
              {(Object.keys(AGENT_ROLE_LABELS) as SupportAgentRole[]).map((r) => (
                <option key={r} value={r}>
                  {AGENT_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <p className="field-help">
              Điều phối viên và Quản trị viên có thể tạo đặt chuyến qua điện thoại từ cổng nhân
              viên.
            </p>
          </div>

          <div className="promo-checks" style={{ marginTop: '0.85rem' }}>
            <label className="check-inline">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span>Đang hoạt động</span>
            </label>
            <label className="check-inline">
              <input
                type="checkbox"
                checked={canRefund}
                onChange={(e) => setCanRefund(e.target.checked)}
              />
              <span>Được phép hoàn tiền</span>
            </label>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="sa-note">Ghi chú (không bắt buộc)</label>
            <textarea
              id="sa-note"
              rows={4}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/support?tab=agents')}
          >
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : isEdit ? 'Lưu' : 'Tạo nhân viên'}
          </button>
        </div>
      </form>
    </div>
  );
}
