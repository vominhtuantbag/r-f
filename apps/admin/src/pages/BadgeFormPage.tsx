import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BADGE_TYPE_LABELS,
  CONDITION_FIELD_LABELS,
  CONDITION_OPERATOR_LABELS,
  emptyCondition,
  emptyRequirements,
  fileToDataUrl,
  getBadge,
  LOGIC_OPERATOR_LABELS,
  parseRequirementsJson,
  requirementsToJson,
  saveBadge,
  type BadgeCondition,
  type BadgeRequirements,
  type BadgeType,
  type ConditionField,
  type ConditionOperator,
  type LogicOperator,
} from '../data/badgesApi';
import './ops/ops-shared.css';

export function BadgeFormPage() {
  const { id } = useParams<{ id?: string }>();
  const isEdit = Boolean(id);
  const navigate = useNavigate();

  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<BadgeType>('milestone');
  const [xpReward, setXpReward] = useState(0);
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [iconDataUrl, setIconDataUrl] = useState<string | null>(null);
  const [requirements, setRequirements] = useState<BadgeRequirements>(emptyRequirements);
  const [jsonMode, setJsonMode] = useState(false);
  const [jsonText, setJsonText] = useState(requirementsToJson(emptyRequirements()));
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
        const row = await getBadge(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy thành tích');
        setKey(row.key);
        setName(row.name);
        setDescription(row.description);
        setType(row.type);
        setXpReward(row.xpReward);
        setSortOrder(row.sortOrder);
        setIsActive(row.isActive);
        setIconDataUrl(row.iconDataUrl);
        setRequirements(row.requirements);
        setJsonText(requirementsToJson(row.requirements));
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

  function updateCondition(cid: string, patch: Partial<BadgeCondition>) {
    setRequirements((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c) => (c.id === cid ? { ...c, ...patch } : c)),
    }));
  }

  function removeCondition(cid: string) {
    setRequirements((prev) => {
      const next = prev.conditions.filter((c) => c.id !== cid);
      return { ...prev, conditions: next.length ? next : [emptyCondition()] };
    });
  }

  function addCondition() {
    setRequirements((prev) => ({
      ...prev,
      conditions: [...prev.conditions, emptyCondition()],
    }));
  }

  function switchToJson() {
    setJsonText(requirementsToJson(requirements));
    setJsonMode(true);
    setError(null);
  }

  function switchToBuilder() {
    setError(null);
    try {
      const parsed = parseRequirementsJson(jsonText);
      setRequirements(parsed);
      setJsonMode(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không chuyển được sang bộ điều kiện');
    }
  }

  async function onPickIcon(file: File | null) {
    if (!file) return;
    setError(null);
    try {
      setIconDataUrl(await fileToDataUrl(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được ảnh');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      let req = requirements;
      if (jsonMode) {
        req = parseRequirementsJson(jsonText);
        setRequirements(req);
      }
      await saveBadge(
        {
          key,
          name,
          description,
          type,
          xpReward,
          sortOrder,
          isActive,
          iconDataUrl,
          requirements: req,
        },
        id,
      );
      window.alert(
        isEdit ? 'Đã cập nhật thành tích thành công.' : 'Đã tạo thành tích mới thành công.',
      );
      navigate('/badges');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thành tích');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> / <Link to="/badges">Thành tích</Link> /{' '}
        {isEdit ? 'Chỉnh sửa' : 'Thêm mới'}
      </p>
      <div className="ops-title-row">
        <h1>{isEdit ? 'Chỉnh sửa thành tích' : 'Thêm thành tích'}</h1>
      </div>

      <form
        className="form-card"
        style={{ maxWidth: 900 }}
        onSubmit={(e) => void onSubmit(e)}
      >
        <section className="form-section">
          <h2>Thông tin thành tích</h2>
          <p className="hint">Tạo định nghĩa thành tích mới để người dùng / tài xế đạt được.</p>

          <div className="form-grid-2" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <div className="field">
              <label htmlFor="badge-key">Mã thành tích *</label>
              <input
                id="badge-key"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                required
                placeholder="Ví dụ: chuyen_dau_tien"
              />
              <p className="field-help">Định danh duy nhất (chữ thường, dấu gạch dưới)</p>
            </div>
            <div className="field">
              <label htmlFor="badge-name">Tên thành tích *</label>
              <input
                id="badge-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="Ví dụ: Chuyến đi đầu tiên"
              />
            </div>
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="badge-desc">Mô tả</label>
            <textarea
              id="badge-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả ý nghĩa và cách đạt thành tích này"
            />
          </div>

          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label>Biểu tượng thành tích</label>
            <div className="photo-row">
              {iconDataUrl ? (
                <img src={iconDataUrl} alt="" className="photo-av" />
              ) : (
                <span className="photo-av photo-av-fallback">
                  {(key || '??').slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="photo-actions">
                <label className="file-btn">
                  Chọn ảnh
                  <input
                    type="file"
                    accept="image/*,.svg"
                    hidden
                    onChange={(e) => void onPickIcon(e.target.files?.[0] ?? null)}
                  />
                </label>
                {iconDataUrl ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setIconDataUrl(null)}
                  >
                    Xóa ảnh
                  </button>
                ) : null}
              </div>
            </div>
            <p className="field-help">Khuyến nghị: 128×128px trở lên, định dạng PNG/JPG/SVG</p>
          </div>

          <div
            className="form-grid-2"
            style={{ gridTemplateColumns: '1.2fr 1fr 1fr', marginTop: '0.85rem' }}
          >
            <div className="field">
              <label htmlFor="badge-type">Loại thành tích *</label>
              <select
                id="badge-type"
                value={type}
                onChange={(e) => setType(e.target.value as BadgeType)}
              >
                {(Object.keys(BADGE_TYPE_LABELS) as BadgeType[]).map((t) => (
                  <option key={t} value={t}>
                    {BADGE_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="badge-xp">Điểm XP thưởng *</label>
              <input
                id="badge-xp"
                type="number"
                min={0}
                value={xpReward}
                onChange={(e) => setXpReward(Number(e.target.value) || 0)}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="badge-sort">Thứ tự hiển thị</label>
              <input
                id="badge-sort"
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value) || 0)}
              />
            </div>
          </div>

          <label className="check-inline" style={{ marginTop: '0.85rem' }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            <span>Đang hoạt động</span>
          </label>
        </section>

        <section className="form-section">
          <div className="req-head">
            <h2>Điều kiện đạt thành tích</h2>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => (jsonMode ? switchToBuilder() : switchToJson())}
            >
              {jsonMode ? 'Dùng bộ điều kiện' : 'Dùng JSON thủ công'}
            </button>
          </div>

          {jsonMode ? (
            <div className="field">
              <label htmlFor="badge-json">JSON điều kiện</label>
              <textarea
                id="badge-json"
                className="json-editor"
                rows={12}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                spellCheck={false}
              />
              <p className="field-help">
                Định dạng: {'{ "logic": "and"|"or", "conditions": [{ "field", "operator", "value" }] }'}
              </p>
            </div>
          ) : (
            <>
              <div className="condition-box">
                {requirements.conditions.map((c) => (
                  <div key={c.id} className="condition-row">
                    <select
                      aria-label="Trường dữ liệu"
                      value={c.field}
                      onChange={(e) =>
                        updateCondition(c.id, {
                          field: e.target.value as ConditionField | '',
                        })
                      }
                    >
                      <option value="">Chọn trường</option>
                      {(Object.keys(CONDITION_FIELD_LABELS) as ConditionField[]).map((f) => (
                        <option key={f} value={f}>
                          {CONDITION_FIELD_LABELS[f]}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Toán tử"
                      value={c.operator}
                      onChange={(e) =>
                        updateCondition(c.id, {
                          operator: e.target.value as ConditionOperator,
                        })
                      }
                    >
                      {(Object.keys(CONDITION_OPERATOR_LABELS) as ConditionOperator[]).map(
                        (op) => (
                          <option key={op} value={op}>
                            {CONDITION_OPERATOR_LABELS[op]}
                          </option>
                        ),
                      )}
                    </select>
                    <input
                      value={c.value}
                      onChange={(e) => updateCondition(c.id, { value: e.target.value })}
                      placeholder="Nhập giá trị"
                      aria-label="Giá trị"
                    />
                    <button
                      type="button"
                      className="cond-remove"
                      aria-label="Xóa điều kiện"
                      onClick={() => removeCondition(c.id)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>

              <button type="button" className="btn btn-ghost" onClick={addCondition}>
                + Thêm điều kiện
              </button>

              <div className="field" style={{ marginTop: '0.85rem' }}>
                <label htmlFor="badge-logic">Toán tử logic (khi có nhiều điều kiện)</label>
                <select
                  id="badge-logic"
                  value={requirements.logic}
                  onChange={(e) =>
                    setRequirements((prev) => ({
                      ...prev,
                      logic: e.target.value as LogicOperator,
                    }))
                  }
                >
                  {(Object.keys(LOGIC_OPERATOR_LABELS) as LogicOperator[]).map((op) => (
                    <option key={op} value={op}>
                      {LOGIC_OPERATOR_LABELS[op]}
                    </option>
                  ))}
                </select>
              </div>
              <p className="field-help">Xác định các điều kiện cần đạt để nhận thành tích này</p>
            </>
          )}
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button type="button" className="btn btn-ghost" onClick={() => navigate('/badges')}>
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
