import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  CMS_PAGE_TYPE_LABELS,
  deleteFaq,
  loadCmsPages,
  loadFaqs,
  loadLandingContent,
  readImageAsDataUrl,
  saveLandingContent,
  toggleFaqActive,
  type CmsPage,
  type LandingContent,
  type LandingFeature,
  type WebsiteFaq,
} from '../data/websiteApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type Mode = 'landing' | 'pages' | 'faqs';

export function WebsitePage() {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const mode: Mode =
    tabParam === 'pages' ? 'pages' : tabParam === 'faqs' ? 'faqs' : 'landing';

  function setMode(next: Mode) {
    const n = new URLSearchParams(params);
    if (next === 'landing') n.delete('tab');
    else n.set('tab', next);
    setParams(n, { replace: true });
  }

  return (
    <div>
      <div className="status-pills status-pills-underline" style={{ marginBottom: '1rem' }}>
        <button
          type="button"
          className={`status-pill${mode === 'landing' ? ' active' : ''}`}
          onClick={() => setMode('landing')}
        >
          Landing
        </button>
        <button
          type="button"
          className={`status-pill${mode === 'pages' ? ' active' : ''}`}
          onClick={() => setMode('pages')}
        >
          Trang
        </button>
        <button
          type="button"
          className={`status-pill${mode === 'faqs' ? ' active' : ''}`}
          onClick={() => setMode('faqs')}
        >
          FAQs
        </button>
      </div>
      {mode === 'landing' ? <LandingPanel /> : null}
      {mode === 'pages' ? <PagesPanel /> : null}
      {mode === 'faqs' ? <FaqsPanel /> : null}
    </div>
  );
}

/* ═══════════════ Landing ═══════════════ */

const LANDING_SECTIONS = [
  { id: 'banner', label: 'Banner' },
  { id: 'dich-vu', label: 'Dịch vụ' },
  { id: 'tinh-nang', label: 'Tính năng' },
  { id: 'doi-tac', label: 'Đối tác' },
  { id: 'thong-ke', label: 'Thống kê' },
  { id: 'chan-trang', label: 'Chân trang' },
] as const;

function LandingPanel() {
  const [content, setContent] = useState<LandingContent | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadLandingContent();
        if (alive) setContent(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được trang Landing');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  function patch(partial: Partial<LandingContent>) {
    setContent((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  function patchFeature(id: string, partial: Partial<LandingFeature>) {
    setContent((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        features: prev.features.map((f) => (f.id === id ? { ...f, ...partial } : f)),
      };
    });
  }

  async function onPickImage(
    e: ChangeEvent<HTMLInputElement>,
    apply: (url: string) => void,
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      apply(await readImageAsDataUrl(file));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Không tải được ảnh');
    }
  }

  async function onSave() {
    if (!content) return;
    setSaving(true);
    setError(null);
    try {
      await saveLandingContent(content);
      window.alert('Đã lưu trang Landing.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không lưu được trang Landing');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải trang Landing…</p>;
  if (!content) return <p className="error-text">{error ?? 'Không có dữ liệu'}</p>;

  return (
    <div className="website-landing-layout">
      <div className="website-landing-main">
        <div className="ops-title-row" style={{ alignItems: 'flex-start' }}>
          <div>
            <p className="ops-crumb" style={{ marginBottom: '0.25rem' }}>
              <Link to="/">Bảng điều khiển</Link> / Trang giới thiệu
            </p>
            <h1>Trang Landing (Giới thiệu)</h1>
            <p className="ops-subtitle">
              Quản lý toàn bộ nội dung, hình ảnh, điểm nổi bật và chân trang hiển thị trên trang chủ
              giới thiệu Hỏa Tiễn.
            </p>
          </div>
        </div>

        {error ? <p className="error-text">{error}</p> : null}

        <section id="banner" className="form-card website-section-card">
          <h2>Banner</h2>
          <p className="hint">Khối hero đầu trang — tiêu đề, phụ đề và hình nền.</p>
          <div className="field">
            <label htmlFor="lp-banner-title">Tiêu đề chính</label>
            <input
              id="lp-banner-title"
              value={content.bannerTitle}
              onChange={(e) => patch({ bannerTitle: e.target.value })}
            />
          </div>
          <div className="field" style={{ marginTop: '0.75rem' }}>
            <label htmlFor="lp-banner-sub">Phụ đề</label>
            <textarea
              id="lp-banner-sub"
              rows={3}
              value={content.bannerSubtitle}
              onChange={(e) => patch({ bannerSubtitle: e.target.value })}
            />
          </div>
          <ImageField
            label="Hình nền"
            help="Hỗ trợ JPG, PNG. Tối đa 2MB. Kích thước đề xuất: 1200×600px."
            preview={content.bannerImageDataUrl}
            onPick={(e) => void onPickImage(e, (url) => patch({ bannerImageDataUrl: url }))}
            onClear={() => patch({ bannerImageDataUrl: null })}
          />
        </section>

        <section id="dich-vu" className="form-card website-section-card">
          <h2>Giới thiệu dịch vụ</h2>
          <p className="hint">Hai dịch vụ chính: đặt xe và giao đồ ăn.</p>
          <div className="form-grid-2" style={{ gap: '1.25rem' }}>
            <div>
              <h3 className="website-subhead">Đặt xe</h3>
              <div className="field">
                <label htmlFor="lp-ride-title">Tiêu đề</label>
                <input
                  id="lp-ride-title"
                  value={content.rideTitle}
                  onChange={(e) => patch({ rideTitle: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginTop: '0.65rem' }}>
                <label htmlFor="lp-ride-desc">Mô tả</label>
                <textarea
                  id="lp-ride-desc"
                  rows={3}
                  value={content.rideDescription}
                  onChange={(e) => patch({ rideDescription: e.target.value })}
                />
              </div>
              <ImageField
                label="Hình ảnh / biểu tượng"
                help="Hỗ trợ JPG, PNG. Tối đa 2MB."
                preview={content.rideImageDataUrl}
                onPick={(e) => void onPickImage(e, (url) => patch({ rideImageDataUrl: url }))}
                onClear={() => patch({ rideImageDataUrl: null })}
              />
            </div>
            <div>
              <h3 className="website-subhead">Giao đồ ăn</h3>
              <div className="field">
                <label htmlFor="lp-food-title">Tiêu đề</label>
                <input
                  id="lp-food-title"
                  value={content.foodTitle}
                  onChange={(e) => patch({ foodTitle: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginTop: '0.65rem' }}>
                <label htmlFor="lp-food-desc">Mô tả</label>
                <textarea
                  id="lp-food-desc"
                  rows={3}
                  value={content.foodDescription}
                  onChange={(e) => patch({ foodDescription: e.target.value })}
                />
              </div>
              <ImageField
                label="Hình ảnh / biểu tượng"
                help="Hỗ trợ JPG, PNG. Tối đa 2MB."
                preview={content.foodImageDataUrl}
                onPick={(e) => void onPickImage(e, (url) => patch({ foodImageDataUrl: url }))}
                onClear={() => patch({ foodImageDataUrl: null })}
              />
            </div>
          </div>
        </section>

        <section id="tinh-nang" className="form-card website-section-card">
          <h2>Tính năng nổi bật</h2>
          <p className="hint">Các lợi ích hiển thị kèm ảnh minh họa.</p>
          {content.features.map((f, i) => (
            <div key={f.id} className="website-feature-block">
              <h3 className="website-subhead">Tính năng {i + 1}</h3>
              <div className="field">
                <label htmlFor={`lp-ft-${f.id}`}>Tiêu đề tính năng</label>
                <input
                  id={`lp-ft-${f.id}`}
                  value={f.title}
                  onChange={(e) => patchFeature(f.id, { title: e.target.value })}
                />
              </div>
              <div className="field" style={{ marginTop: '0.65rem' }}>
                <label htmlFor={`lp-fd-${f.id}`}>Mô tả</label>
                <textarea
                  id={`lp-fd-${f.id}`}
                  rows={2}
                  value={f.description}
                  onChange={(e) => patchFeature(f.id, { description: e.target.value })}
                />
              </div>
              <ImageField
                label="Hình ảnh minh họa"
                help="Hỗ trợ JPG, PNG. Tối đa 2MB."
                preview={f.imageDataUrl}
                onPick={(e) =>
                  void onPickImage(e, (url) => patchFeature(f.id, { imageDataUrl: url }))
                }
                onClear={() => patchFeature(f.id, { imageDataUrl: null })}
              />
            </div>
          ))}
        </section>

        <section id="doi-tac" className="form-card website-section-card">
          <h2>Đối tác & mạng xã hội</h2>
          <p className="hint">Liên kết mạng xã hội hiển thị trên trang chủ.</p>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="lp-fb">Liên kết Facebook</label>
              <input
                id="lp-fb"
                value={content.socialFacebook}
                onChange={(e) => patch({ socialFacebook: e.target.value })}
                placeholder="https://facebook.com/..."
              />
            </div>
            <div className="field">
              <label htmlFor="lp-zalo">Liên kết Zalo</label>
              <input
                id="lp-zalo"
                value={content.socialZalo}
                onChange={(e) => patch({ socialZalo: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="lp-yt">Liên kết YouTube</label>
              <input
                id="lp-yt"
                value={content.socialYoutube}
                onChange={(e) => patch({ socialYoutube: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section id="thong-ke" className="form-card website-section-card">
          <h2>Thống kê & cam kết</h2>
          <p className="hint">Các số liệu nổi bật trên trang Landing.</p>
          <div className="form-grid-2">
            <div className="field">
              <label htmlFor="lp-stat-trips">Số chuyến xe</label>
              <input
                id="lp-stat-trips"
                value={content.statTrips}
                onChange={(e) => patch({ statTrips: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="lp-stat-happy">Khách hàng hài lòng</label>
              <input
                id="lp-stat-happy"
                value={content.statHappyCustomers}
                onChange={(e) => patch({ statHappyCustomers: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="lp-stat-partners">Đối tác / quán</label>
              <input
                id="lp-stat-partners"
                value={content.statPartners}
                onChange={(e) => patch({ statPartners: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="lp-stat-mins">Thời gian giao trung bình (phút)</label>
              <input
                id="lp-stat-mins"
                value={content.statAvgMinutes}
                onChange={(e) => patch({ statAvgMinutes: e.target.value })}
              />
            </div>
          </div>
        </section>

        <section id="chan-trang" className="form-card website-section-card">
          <h2>Câu hỏi thường gặp & chân trang</h2>
          <p className="hint">Khối teaser FAQ và thông tin chân trang.</p>
          <div className="field">
            <label htmlFor="lp-faq-title">Tiêu đề khối FAQ</label>
            <input
              id="lp-faq-title"
              value={content.faqTeaserTitle}
              onChange={(e) => patch({ faqTeaserTitle: e.target.value })}
            />
          </div>
          <div className="field" style={{ marginTop: '0.65rem' }}>
            <label htmlFor="lp-faq-body">Mô tả khối FAQ</label>
            <textarea
              id="lp-faq-body"
              rows={2}
              value={content.faqTeaserBody}
              onChange={(e) => patch({ faqTeaserBody: e.target.value })}
            />
          </div>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="lp-footer-about">Giới thiệu ngắn chân trang</label>
            <textarea
              id="lp-footer-about"
              rows={2}
              value={content.footerAbout}
              onChange={(e) => patch({ footerAbout: e.target.value })}
            />
          </div>
          <div className="field" style={{ marginTop: '0.65rem' }}>
            <label htmlFor="lp-footer-copy">Dòng bản quyền</label>
            <input
              id="lp-footer-copy"
              value={content.footerCopyright}
              onChange={(e) => patch({ footerCopyright: e.target.value })}
            />
          </div>
        </section>
      </div>

      <aside className="website-toc-card">
        <h3>Mục nội dung</h3>
        <nav className="website-toc-nav">
          {LANDING_SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`}>
              {s.label}
            </a>
          ))}
        </nav>
        <button type="button" className="btn" style={{ width: '100%' }} disabled={saving} onClick={() => void onSave()}>
          {saving ? 'Đang lưu…' : 'Lưu trang Landing'}
        </button>
      </aside>
    </div>
  );
}

function ImageField({
  label,
  help,
  preview,
  onPick,
  onClear,
}: {
  label: string;
  help: string;
  preview: string | null;
  onPick: (e: ChangeEvent<HTMLInputElement>) => void;
  onClear: () => void;
}) {
  return (
    <div className="field" style={{ marginTop: '0.75rem' }}>
      <span className="field-label-text">{label}</span>
      <div className="website-image-row">
        {preview ? (
          <img src={preview} alt="" className="website-image-thumb" />
        ) : (
          <div className="website-image-placeholder" aria-hidden />
        )}
        <div>
          <label className="btn btn-sm">
            Chọn tệp
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onPick} />
          </label>
          {preview ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClear}>
              Xóa ảnh
            </button>
          ) : null}
          <p className="field-help">{help}</p>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════ Pages ═══════════════ */

function PagesPanel() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<CmsPage[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortAsc, setSortAsc] = useState(true);
  const [sortKey, setSortKey] = useState<'title' | 'updated'>('title');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadCmsPages();
        if (alive) setRows(data);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được danh sách trang');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((r) => {
      if (!needle) return true;
      return (
        r.title.toLowerCase().includes(needle) ||
        CMS_PAGE_TYPE_LABELS[r.type].toLowerCase().includes(needle)
      );
    });
    list = [...list].sort((a, b) => {
      if (sortKey === 'updated') {
        const d = new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
        return sortAsc ? d : -d;
      }
      const d = a.title.localeCompare(b.title, 'vi');
      return sortAsc ? d : -d;
    });
    return list;
  }, [rows, q, sortKey, sortAsc]);

  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Danh sách trang <span className="count-badge">{rows.length}</span>
          </h1>
        </div>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo tiêu đề trang"
        />
      </div>

      {loading ? <p className="muted">Đang tải trang…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'title') setSortAsc((v) => !v);
                    else {
                      setSortKey('title');
                      setSortAsc(true);
                    }
                  }}
                >
                  Trang{sortKey === 'title' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Loại trang</th>
              <th>
                <button
                  type="button"
                  className="th-sort"
                  onClick={() => {
                    if (sortKey === 'updated') setSortAsc((v) => !v);
                    else {
                      setSortKey('updated');
                      setSortAsc(false);
                    }
                  }}
                >
                  Cập nhật lần cuối{sortKey === 'updated' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td>
                  <strong>{r.title}</strong>
                </td>
                <td>{CMS_PAGE_TYPE_LABELS[r.type]}</td>
                <td>{formatRelativeVi(r.updatedAt)}</td>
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
                        navigate(`/website/pages/edit/${r.id}`);
                      }}
                    >
                      Chỉnh sửa
                    </button>
                  </RowActionMenu>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty">
                  Không có trang phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} trang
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

/* ═══════════════ FAQs ═══════════════ */

function FaqsPanel() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<WebsiteFaq[]>([]);
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadFaqs());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được FAQ');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (r) =>
        r.question.toLowerCase().includes(needle) || r.answer.toLowerCase().includes(needle),
    );
  }, [rows, q]);

  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `faqs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Câu hỏi', 'Câu trả lời', 'Thứ tự', 'Trạng thái', 'Cập nhật'],
      filtered.map((r) => [
        r.question,
        r.answer,
        String(r.sortOrder),
        r.isActive ? 'Đang hoạt động' : 'Tạm ngưng',
        r.updatedAt,
      ]),
    );
  }

  const showEmpty = !loading && rows.length === 0;

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            Câu hỏi thường gặp (FAQs) <span className="count-badge">{rows.length}</span>
          </h1>
        </div>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <button type="button" className="btn" onClick={() => navigate('/website/faqs/add')}>
            + Thêm FAQ
          </button>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        <button type="button" className="status-pill active">
          Tất cả <span className="n">{rows.length}</span>
        </button>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo câu hỏi hoặc câu trả lời"
        />
      </div>

      {loading ? <p className="muted">Đang tải FAQ…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {showEmpty ? (
        <div className="empty-state-card">
          <div className="empty-state-icon" aria-hidden>
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <h2>Chưa có câu hỏi thường gặp nào</h2>
          <p>Các câu hỏi và câu trả lời hiển thị tại mục FAQ trên website và ứng dụng.</p>
          <button
            type="button"
            className="btn"
            style={{ marginTop: '0.85rem' }}
            onClick={() => navigate('/website/faqs/add')}
          >
            Thêm FAQ
          </button>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Câu hỏi & câu trả lời</th>
                  <th>Thứ tự</th>
                  <th>Trạng thái</th>
                  <th className="col-actions" aria-label="Thao tác" />
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.question}</strong>
                      <div className="muted" style={{ fontSize: '0.82rem', marginTop: 2 }}>
                        {r.answer.slice(0, 120)}
                        {r.answer.length > 120 ? '…' : ''}
                      </div>
                    </td>
                    <td>{r.sortOrder}</td>
                    <td>
                      <span className={`badge badge-${r.isActive ? 'success' : 'muted'}`}>
                        {r.isActive ? 'Đang hoạt động' : 'Tạm ngưng'}
                      </span>
                    </td>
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
                            navigate(`/website/faqs/edit/${r.id}`);
                          }}
                        >
                          Chỉnh sửa
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            void toggleFaqActive(r.id).then(refresh);
                          }}
                        >
                          {r.isActive ? 'Tạm ngưng' : 'Kích hoạt'}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="is-danger"
                          onClick={() => {
                            setMenuId(null);
                            if (!window.confirm(`Xóa FAQ «${r.question}»?`)) return;
                            void deleteFaq(r.id).then(refresh);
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
                      Không có FAQ phù hợp
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          <div className="pager">
            <div>
              Hiển thị {filtered.length === 0 ? 0 : start + 1}–
              {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} FAQ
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
        </>
      )}
    </div>
  );
}
