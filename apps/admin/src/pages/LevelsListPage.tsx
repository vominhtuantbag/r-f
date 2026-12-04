import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  deleteLevel,
  formatXpVi,
  getLevelResetConfig,
  levelShortCode,
  loadLevels,
  saveLevelResetConfig,
  type AdminLevel,
  type LevelResetConfig,
} from '../data/levelsApi';
import { downloadCsv } from '../lib/csv';
import {
  buildResetPreview,
  computeMonthlyResetLevel,
  defaultLevelTitle,
  LEVEL_RESET_CRON,
  nextResetAt,
} from '../lib/levelReset';
import './ops/ops-shared.css';

type SortKey = 'level' | 'xp' | null;

export function LevelsListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminLevel[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('level');
  const [sortAsc, setSortAsc] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [resetCfg, setResetCfg] = useState<LevelResetConfig | null>(null);
  const [resetDraft, setResetDraft] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [savingReset, setSavingReset] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resetMsg, setResetMsg] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [levels, cfg] = await Promise.all([loadLevels(), getLevelResetConfig()]);
      setRows(levels);
      setResetCfg(cfg);
      setResetDraft(cfg.enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách cấp bậc');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((l) => {
      if (!needle) return true;
      return `${l.name} ${l.description} ${l.levelNumber}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'level') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.levelNumber - b.levelNumber : b.levelNumber - a.levelNumber,
      );
    } else if (sortKey === 'xp') {
      list = [...list].sort((a, b) =>
        sortAsc ? a.xpRequired - b.xpRequired : b.xpRequired - a.xpRequired,
      );
    }
    return list;
  }, [rows, q, sortKey, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  const preview = useMemo(() => buildResetPreview(), []);
  const nextAt = nextResetAt();

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  }

  function exportCsv() {
    downloadCsv(
      `cap-bac-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Cấp số', 'Tên cấp bậc', 'Mô tả', 'Điểm XP cần đạt', 'Giảm hoa hồng %'],
      filtered.map((l) => [
        String(l.levelNumber),
        l.name,
        l.description,
        String(l.xpRequired),
        String(l.benefits.commissionDiscountPercent),
      ]),
    );
  }

  async function saveReset() {
    setSavingReset(true);
    setResetMsg(null);
    try {
      const cfg = await saveLevelResetConfig(resetDraft);
      setResetCfg(cfg);
      setResetMsg(
        cfg.enabled
          ? 'Đã lưu: cơ chế reset hàng tháng đang kích hoạt.'
          : 'Đã lưu: cấp bậc được giữ nguyên mãi mãi (không reset).',
      );
    } catch (e) {
      setResetMsg(e instanceof Error ? e.message : 'Không lưu được cấu hình reset');
    } finally {
      setSavingReset(false);
    }
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Cấp bậc <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/levels/add" className="btn">
            + Thêm cấp bậc
          </Link>
        </div>
      </div>

      <section className="reset-card">
        <div className="reset-card-head">
          <div>
            <h2>Cơ chế reset cấp bậc hàng tháng</h2>
            <p className="hint" style={{ marginBottom: 0 }}>
              Khi bật: tự chạy lúc <strong>00:00 ngày 01 hàng tháng</strong> (cron{' '}
              <code>{LEVEL_RESET_CRON}</code>), hạ <strong>3 bậc lớn</strong> (15 cấp phụ), sàn tối
              thiểu <strong>Bronze I (Cấp 1)</strong>. Khi tắt: giữ nguyên cấp bậc mãi mãi.
            </p>
          </div>
          <span
            className={`badge badge-${resetDraft ? 'success' : 'muted'}`}
            style={{ flexShrink: 0 }}
          >
            {resetDraft ? 'Đang kích hoạt' : 'Đang tắt — Giữ nguyên cấp bậc mãi mãi'}
          </span>
        </div>

        <div className="reset-controls">
          <label className="toggle-switch">
            <input
              type="checkbox"
              checked={resetDraft}
              onChange={(e) => setResetDraft(e.target.checked)}
            />
            <span className="toggle-track" aria-hidden="true" />
            <span className="toggle-label">
              {resetDraft ? 'Bật / Kích hoạt' : 'Tắt / Không kích hoạt'}
            </span>
          </label>
          <div className="ops-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowPreview((v) => !v)}
            >
              {showPreview ? 'Ẩn xem trước' : 'Xem trước quy đổi'}
            </button>
            <button
              type="button"
              className="btn"
              disabled={savingReset || resetCfg?.enabled === resetDraft}
              onClick={() => void saveReset()}
            >
              {savingReset ? 'Đang lưu…' : 'Lưu cấu hình'}
            </button>
          </div>
        </div>

        {resetDraft ? (
          <p className="field-help" style={{ marginTop: '0.65rem' }}>
            Lần reset kế tiếp (theo lịch):{' '}
            {nextAt.toLocaleString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            })}
            . Ví dụ: Diamond I → Silver I; Platinum V → Bronze V; Gold / Silver / Bronze → Bronze I.
          </p>
        ) : null}

        {resetMsg ? <p className="quote-box">{resetMsg}</p> : null}

        {showPreview ? (
          <div className="table-wrap" style={{ marginTop: '0.85rem' }}>
            <table className="data">
              <thead>
                <tr>
                  <th>Cấp hiện tại</th>
                  <th>Sau reset (−3 bậc lớn)</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.fromLevel}>
                    <td>
                      Cấp {row.fromLevel} · {row.fromTitle}
                    </td>
                    <td>
                      Cấp {row.toLevel} · {row.toTitle}
                      {resetDraft ? null : (
                        <span className="muted"> (chỉ áp dụng khi đang kích hoạt)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="field-help">
              Công thức: max(1, cấp_hiện_tại − 15). Ví dụ cấp 21 →{' '}
              {computeMonthlyResetLevel(21)}; cấp 11 → {computeMonthlyResetLevel(11)}.
            </p>
          </div>
        ) : null}
      </section>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo tên cấp bậc"
        />
      </div>

      {loading ? <p className="muted">Đang tải danh sách cấp bậc…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('level')}>
                  Cấp số{sortKey === 'level' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Tên cấp bậc</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('xp')}>
                  Điểm XP cần đạt{sortKey === 'xp' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((l) => (
              <tr key={l.id}>
                <td>{l.levelNumber}</td>
                <td>
                  <div className="level-name-cell">
                    <span className="level-code">{levelShortCode(l.levelNumber)}</span>
                    <div>
                      <strong>{l.name}</strong>
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        {l.description || defaultLevelTitle(l.levelNumber)}
                      </div>
                    </div>
                  </div>
                </td>
                <td>{formatXpVi(l.xpRequired)}</td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === l.id}
                    onOpenChange={(open) => setMenuId(open ? l.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        navigate(`/levels/edit/${l.id}`);
                      }}
                    >
                      Chỉnh sửa cấp bậc
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="is-danger"
                      onClick={() => {
                        setMenuId(null);
                        if (!window.confirm(`Xóa cấp bậc «${l.name}»?`)) return;
                        void deleteLevel(l.id).then(refresh);
                      }}
                    >
                      Xóa
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty">
                  Không có cấp bậc phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} cấp bậc
        </div>
        <label>
          Số dòng:{' '}
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            <option value={10}>10</option>
            <option value={25}>25</option>
            <option value={50}>50</option>
          </select>
        </label>
      </div>
    </div>
  );
}
