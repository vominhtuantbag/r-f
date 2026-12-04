import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  loadReviews,
  setReviewHidden,
  type AdminReview,
  type ReviewKind,
} from '../data/reviewsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type SubFilter = 'all' | 'low' | 'comment';

const KIND_META: Record<
  ReviewKind,
  { title: string; searchPh: string; param: string }
> = {
  driver: {
    title: 'Đánh giá tài xế',
    searchPh: 'Tìm tài xế, khách hàng hoặc mã chuyến',
    param: 'taixe',
  },
  rider: {
    title: 'Đánh giá khách',
    searchPh: 'Tìm khách hàng, tài xế hoặc mã chuyến/đơn',
    param: 'khach',
  },
  restaurant: {
    title: 'Đánh giá quán / shop',
    searchPh: 'Tìm nội dung bình luận, quán/shop, khách hàng hoặc mã đơn',
    param: 'quan',
  },
};

function kindFromParam(v: string | null): ReviewKind {
  if (v === 'khach') return 'rider';
  if (v === 'quan') return 'restaurant';
  return 'driver';
}

function Stars({ value }: { value: number }) {
  return (
    <span className="stars" aria-label={`${value} sao`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={i < value ? 'star on' : 'star'}>
          ★
        </span>
      ))}
    </span>
  );
}

function parseDateInput(v: string): number | null {
  const m = v.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return Number.isNaN(d.getTime()) ? null : d.getTime();
}

function pageNumbers(pageCount: number, safePage: number): (number | '…')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, i) => i + 1);
  const set = new Set<number>([1, pageCount, safePage, safePage - 1, safePage + 1]);
  const sorted = [...set].filter((n) => n >= 1 && n <= pageCount).sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i]!;
    if (i > 0 && n - sorted[i - 1]! > 1) out.push('…');
    out.push(n);
  }
  return out;
}

export function ReviewsPage() {
  const [params, setParams] = useSearchParams();
  const kind = kindFromParam(params.get('loai'));

  const [rows, setRows] = useState<AdminReview[]>([]);
  const [sub, setSub] = useState<SubFilter>('all');
  const [q, setQ] = useState('');
  const [starFilter, setStarFilter] = useState(0);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [detail, setDetail] = useState<AdminReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadReviews(kind));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được danh sách đánh giá');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSub('all');
    setQ('');
    setStarFilter(0);
    setDateFrom('');
    setDateTo('');
    setPage(1);
    let alive = true;
    setLoading(true);
    setError(null);
    void loadReviews(kind)
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((e) => {
        if (alive)
          setError(e instanceof Error ? e.message : 'Không tải được danh sách đánh giá');
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [kind]);

  const lowCount = rows.filter((r) => r.stars <= 2).length;
  const commentCount = rows.filter((r) => Boolean(r.comment?.trim())).length;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const fromTs = parseDateInput(dateFrom);
    const toTs = parseDateInput(dateTo);
    let list = rows.filter((r) => {
      if (sub === 'low' && r.stars > 2) return false;
      if (sub === 'comment' && !r.comment?.trim()) return false;
      if (starFilter > 0 && r.stars !== starFilter) return false;
      const t = new Date(r.ratedAt).getTime();
      if (fromTs != null && t < fromTs) return false;
      if (toTs != null && t > toTs + 86400_000 - 1) return false;
      if (!needle) return true;
      return `${r.subjectName} ${r.fromName} ${r.refLabel} ${r.refCode} ${r.comment ?? ''}`
        .toLowerCase()
        .includes(needle);
    });
    list = [...list].sort((a, b) => {
      const av = new Date(a.ratedAt).getTime();
      const bv = new Date(b.ratedAt).getTime();
      return sortAsc ? av - bv : bv - av;
    });
    return list;
  }, [rows, sub, q, starFilter, dateFrom, dateTo, sortAsc]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  const meta = KIND_META[kind];

  function setKind(next: ReviewKind) {
    const p = new URLSearchParams(params);
    if (next === 'driver') p.delete('loai');
    else p.set('loai', KIND_META[next].param);
    setParams(p, { replace: true });
  }

  function exportCsv() {
    const headers =
      kind === 'driver'
        ? ['Tài xế', 'Số sao', 'Từ khách hàng', 'Chuyến xe', 'Thời gian đánh giá', 'Ẩn']
        : kind === 'rider'
          ? ['Khách hàng', 'Số sao', 'Từ tài xế', 'Chuyến hoặc đơn', 'Thời gian đánh giá', 'Ẩn']
          : ['Quán / shop', 'Số sao', 'Bình luận', 'Người đánh giá', 'Đơn hàng', 'Thời gian đánh giá', 'Ẩn'];
    downloadCsv(
      `danh-gia-${KIND_META[kind].param}-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      filtered.map((r) => {
        const base = [
          r.subjectName,
          String(r.stars),
          kind === 'restaurant' ? (r.comment ?? '') : r.fromName,
        ];
        if (kind === 'restaurant') {
          return [
            ...base,
            r.fromName,
            r.refLabel,
            formatRelativeVi(r.ratedAt),
            r.isHidden ? 'Có' : 'Không',
          ];
        }
        return [
          r.subjectName,
          String(r.stars),
          r.fromName,
          r.refLabel,
          formatRelativeVi(r.ratedAt),
          r.isHidden ? 'Có' : 'Không',
        ];
      }),
    );
  }

  return (
    <div>
      <div className="ops-title-row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1>
            {meta.title} <span className="count-badge">{rows.length}</span>
          </h1>
          <p className="policy-note">
            Ẩn đánh giá thiếu thiện chí hoặc bình luận mang tính xúc phạm. Đánh giá bị ẩn sẽ không
            tính vào điểm trung bình và không hiển thị trên ứng dụng của các bên liên quan; người đã
            gửi vẫn nhìn thấy đánh giá của mình.
          </p>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="mode-pills">
        {(Object.keys(KIND_META) as ReviewKind[]).map((k) => (
          <button
            key={k}
            type="button"
            className={`mode-pill${kind === k ? ' active' : ''}`}
            onClick={() => setKind(k)}
          >
            {KIND_META[k].title}
          </button>
        ))}
      </div>

      <div className="filter-bar reviews-filter-bar">
        <div className="status-pills" style={{ marginBottom: 0 }}>
          <button
            type="button"
            className={`status-pill${sub === 'all' ? ' active' : ''}`}
            onClick={() => {
              setSub('all');
              setPage(1);
            }}
          >
            Tất cả <span className="n">{rows.length}</span>
          </button>
          {kind === 'driver' ? (
            <button
              type="button"
              className={`status-pill${sub === 'low' ? ' active' : ''}`}
              onClick={() => {
                setSub('low');
                setPage(1);
              }}
            >
              1–2 sao <span className="n">{lowCount}</span>
            </button>
          ) : null}
          {kind === 'restaurant' ? (
            <button
              type="button"
              className={`status-pill${sub === 'comment' ? ' active' : ''}`}
              onClick={() => {
                setSub('comment');
                setPage(1);
              }}
            >
              Có bình luận <span className="n">{commentCount}</span>
            </button>
          ) : null}
        </div>

        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={meta.searchPh}
        />
        <select
          value={starFilter}
          onChange={(e) => {
            setStarFilter(Number(e.target.value));
            setPage(1);
          }}
          aria-label="Lọc theo số sao"
        >
          <option value={0}>Mọi mức sao</option>
          <option value={5}>5 sao</option>
          <option value={4}>4 sao</option>
          <option value={3}>3 sao</option>
          <option value={2}>2 sao</option>
          <option value={1}>1 sao</option>
        </select>
        <div className="date-range" title="Khoảng thời gian đánh giá">
          <span className="date-range-label">Đánh giá</span>
          <input
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            placeholder="dd/mm/yyyy"
            aria-label="Từ ngày"
          />
          <span>–</span>
          <input
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            placeholder="dd/mm/yyyy"
            aria-label="Đến ngày"
          />
        </div>
      </div>

      {loading ? <p className="muted">Đang tải đánh giá…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              {kind === 'driver' ? (
                <>
                  <th>Tài xế</th>
                  <th>Số sao</th>
                  <th>Từ khách hàng</th>
                  <th>Chuyến xe</th>
                </>
              ) : null}
              {kind === 'rider' ? (
                <>
                  <th>Khách hàng</th>
                  <th>Số sao</th>
                  <th>Từ tài xế</th>
                  <th>Chuyến hoặc đơn</th>
                </>
              ) : null}
              {kind === 'restaurant' ? (
                <>
                  <th>Quán / shop</th>
                  <th>Số sao</th>
                  <th>Bình luận & người đánh giá</th>
                  <th>Đơn hàng</th>
                </>
              ) : null}
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => setSortAsc((v) => !v)}
                >
                  Thời gian đánh giá{sortAsc ? ' ↑' : ' ↓'}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id} className={r.isHidden ? 'is-hidden-row' : undefined}>
                {kind === 'driver' ? (
                  <>
                    <td>
                      <strong>{r.subjectName}</strong>
                      {r.isHidden ? <span className="hidden-tag">Đã ẩn</span> : null}
                    </td>
                    <td>
                      <Stars value={r.stars} />
                    </td>
                    <td>{r.fromName}</td>
                    <td>{r.refLabel}</td>
                  </>
                ) : null}
                {kind === 'rider' ? (
                  <>
                    <td>
                      <div className="rider-cell">
                        <span className="rider-av rider-av-fallback">{r.subjectInitials}</span>
                        <div>
                          <strong>{r.subjectName}</strong>
                          {r.isHidden ? <span className="hidden-tag">Đã ẩn</span> : null}
                        </div>
                      </div>
                    </td>
                    <td>
                      <Stars value={r.stars} />
                    </td>
                    <td>{r.fromName}</td>
                    <td>{r.refLabel}</td>
                  </>
                ) : null}
                {kind === 'restaurant' ? (
                  <>
                    <td>
                      <div className="rider-cell">
                        <span className="rider-av rider-av-fallback">{r.subjectInitials}</span>
                        <div>
                          <strong>{r.subjectName}</strong>
                          {r.isHidden ? <span className="hidden-tag">Đã ẩn</span> : null}
                        </div>
                      </div>
                    </td>
                    <td>
                      <Stars value={r.stars} />
                    </td>
                    <td>
                      <div>
                        {r.comment?.trim() ? (
                          <strong style={{ fontWeight: 600 }}>{r.comment}</strong>
                        ) : (
                          <span className="muted">Không có bình luận</span>
                        )}
                        <div className="muted" style={{ fontSize: '0.78rem', marginTop: 2 }}>
                          {r.fromName}
                        </div>
                      </div>
                    </td>
                    <td>{r.refLabel}</td>
                  </>
                ) : null}
                <td>{formatRelativeVi(r.ratedAt)}</td>
                <td className="col-actions">
                  <RowActionMenu
                    open={menuId === r.id}
                    onOpenChange={(open) => setMenuId(open ? r.id : null)}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuId(null);
                        setDetail(r);
                      }}
                    >
                      Xem chi tiết
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={r.isHidden ? undefined : 'is-danger'}
                      onClick={() => {
                        setMenuId(null);
                        const next = !r.isHidden;
                        const msg = next
                          ? 'Ẩn đánh giá này khỏi điểm trung bình và ứng dụng?'
                          : 'Hiện lại đánh giá này?';
                        if (!window.confirm(msg)) return;
                        void setReviewHidden(r.id, next).then(refresh);
                      }}
                    >
                      {r.isHidden ? 'Hiện đánh giá' : 'Ẩn đánh giá'}
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">
                  Không có đánh giá phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} đánh giá
        </div>
        <div className="pager-right">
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
          <div className="pager-pages">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              aria-label="Trang trước"
            >
              ‹
            </button>
            {pageNumbers(pageCount, safePage).map((n, i) =>
              n === '…' ? (
                <span key={`e-${i}`} className="pager-ellipsis">
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  className={n === safePage ? 'active' : ''}
                  onClick={() => setPage(n)}
                >
                  {n}
                </button>
              ),
            )}
            <button
              type="button"
              disabled={safePage >= pageCount}
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              aria-label="Trang sau"
            >
              ›
            </button>
          </div>
        </div>
      </div>

      {detail ? (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <aside
            className="drawer-panel"
            role="dialog"
            aria-label="Chi tiết đánh giá"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="drawer-head">
              <h2>Chi tiết đánh giá</h2>
              <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
                Đóng
              </button>
            </div>
            <dl className="drawer-dl">
              <div>
                <dt>
                  {kind === 'driver'
                    ? 'Tài xế'
                    : kind === 'rider'
                      ? 'Khách hàng'
                      : 'Quán / shop'}
                </dt>
                <dd>{detail.subjectName}</dd>
              </div>
              <div>
                <dt>Số sao</dt>
                <dd>
                  <Stars value={detail.stars} />
                </dd>
              </div>
              <div>
                <dt>{kind === 'restaurant' ? 'Người đánh giá' : 'Người gửi'}</dt>
                <dd>{detail.fromName}</dd>
              </div>
              <div>
                <dt>Tham chiếu</dt>
                <dd>{detail.refLabel}</dd>
              </div>
              <div>
                <dt>Bình luận</dt>
                <dd>{detail.comment?.trim() || '—'}</dd>
              </div>
              <div>
                <dt>Thời gian</dt>
                <dd>{formatRelativeVi(detail.ratedAt)}</dd>
              </div>
              <div>
                <dt>Trạng thái</dt>
                <dd>{detail.isHidden ? 'Đã ẩn' : 'Đang hiển thị'}</dd>
              </div>
            </dl>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
