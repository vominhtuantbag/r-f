import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getCmsPage, saveCmsPage } from '../data/websiteApi';
import './ops/ops-shared.css';

export function WebsitePageEditPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const editorRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [htmlMode, setHtmlMode] = useState(false);
  const [htmlSource, setHtmlSource] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    void (async () => {
      try {
        const row = await getCmsPage(id);
        if (!alive) return;
        if (!row) throw new Error('Không tìm thấy trang');
        setTitle(row.title);
        setHtmlSource(row.bodyHtml);
        if (editorRef.current) editorRef.current.innerHTML = row.bodyHtml;
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : 'Không tải được trang');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [id]);

  function runCmd(cmd: string, value?: string) {
    editorRef.current?.focus();
    document.execCommand(cmd, false, value);
  }

  function toggleHtmlMode() {
    if (htmlMode) {
      if (editorRef.current) editorRef.current.innerHTML = htmlSource;
      setHtmlMode(false);
    } else {
      setHtmlSource(editorRef.current?.innerHTML ?? htmlSource);
      setHtmlMode(true);
    }
  }

  function currentBody(): string {
    return htmlMode ? htmlSource : (editorRef.current?.innerHTML ?? htmlSource);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setSaving(true);
    setError(null);
    try {
      await saveCmsPage(id, { title, bodyHtml: currentBody() });
      window.alert('Đã cập nhật trang.');
      navigate('/website?tab=pages');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không cập nhật được trang');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="muted">Đang tải biểu mẫu…</p>;

  return (
    <div>
      <p className="ops-crumb">
        <Link to="/">Bảng điều khiển</Link> /{' '}
        <Link to="/website?tab=pages">Danh sách trang</Link> / Chỉnh sửa
      </p>
      <div className="ops-title-row">
        <h1>Chỉnh sửa trang</h1>
      </div>

      <form className="form-card" style={{ maxWidth: 920 }} onSubmit={(e) => void onSubmit(e)}>
        <section className="form-section">
          <h2>Thông tin trang</h2>
          <div className="field" style={{ marginTop: '0.85rem' }}>
            <label htmlFor="cms-title">Tiêu đề *</label>
            <input
              id="cms-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div className="field" style={{ marginTop: '1rem' }}>
            <span className="field-label-text">Nội dung</span>
            <div className="rte-toolbar" role="toolbar" aria-label="Định dạng văn bản">
              <button type="button" title="In đậm" onClick={() => runCmd('bold')}>
                <strong>B</strong>
              </button>
              <button type="button" title="In nghiêng" onClick={() => runCmd('italic')}>
                <em>I</em>
              </button>
              <button type="button" title="Gạch ngang" onClick={() => runCmd('strikeThrough')}>
                <s>S</s>
              </button>
              <button type="button" title="Xóa định dạng" onClick={() => runCmd('removeFormat')}>
                Tx
              </button>
              <span className="rte-sep" />
              <button type="button" title="Danh sách dấu đầu dòng" onClick={() => runCmd('insertUnorderedList')}>
                •••
              </button>
              <button type="button" title="Danh sách đánh số" onClick={() => runCmd('insertOrderedList')}>
                1.
              </button>
              <button type="button" title="Giảm thụt lề" onClick={() => runCmd('outdent')}>
                ⇤
              </button>
              <button type="button" title="Tăng thụt lề" onClick={() => runCmd('indent')}>
                ⇥
              </button>
              <button type="button" title="Trích dẫn" onClick={() => runCmd('formatBlock', 'blockquote')}>
                “”
              </button>
              <span className="rte-sep" />
              <label className="rte-select">
                <span className="sr-only">Kiểu</span>
                <select
                  aria-label="Kiểu"
                  defaultValue=""
                  onChange={(e) => {
                    const v = e.target.value;
                    e.target.value = '';
                    if (v) runCmd('formatBlock', v);
                  }}
                >
                  <option value="" disabled>
                    Kiểu
                  </option>
                  <option value="p">Đoạn văn</option>
                  <option value="h2">Tiêu đề 2</option>
                  <option value="h3">Tiêu đề 3</option>
                  <option value="pre">Mã</option>
                </select>
              </label>
              <label className="rte-select">
                <span className="sr-only">Định dạng</span>
                <select
                  aria-label="Định dạng"
                  defaultValue=""
                  onChange={(e) => {
                    const v = e.target.value;
                    e.target.value = '';
                    if (v === 'left') runCmd('justifyLeft');
                    if (v === 'center') runCmd('justifyCenter');
                    if (v === 'right') runCmd('justifyRight');
                  }}
                >
                  <option value="" disabled>
                    Định dạng
                  </option>
                  <option value="left">Căn trái</option>
                  <option value="center">Căn giữa</option>
                  <option value="right">Căn phải</option>
                </select>
              </label>
              <span className="rte-sep" />
              <button
                type="button"
                title="Chèn liên kết"
                onClick={() => {
                  const url = window.prompt('Nhập đường dẫn liên kết');
                  if (url) runCmd('createLink', url);
                }}
              >
                Liên kết
              </button>
              <button type="button" title="Gỡ liên kết" onClick={() => runCmd('unlink')}>
                Gỡ LK
              </button>
              <button
                type="button"
                title="Chèn hình ảnh"
                onClick={() => {
                  const url = window.prompt('Nhập đường dẫn ảnh');
                  if (url) runCmd('insertImage', url);
                }}
              >
                Ảnh
              </button>
              <button type="button" title="Đường kẻ ngang" onClick={() => runCmd('insertHorizontalRule')}>
                —
              </button>
              <button
                type="button"
                className={htmlMode ? 'is-on' : undefined}
                title="Mã HTML"
                onClick={toggleHtmlMode}
              >
                Mã HTML
              </button>
            </div>

            {htmlMode ? (
              <textarea
                className="rte-html-source"
                rows={16}
                value={htmlSource}
                onChange={(e) => setHtmlSource(e.target.value)}
                aria-label="Mã HTML nội dung"
              />
            ) : (
              <div
                ref={editorRef}
                className="rte-editor"
                contentEditable
                suppressContentEditableWarning
                role="textbox"
                aria-multiline
                aria-label="Nội dung trang"
                onInput={() => setHtmlSource(editorRef.current?.innerHTML ?? '')}
              />
            )}
          </div>
        </section>

        {error ? <p className="error-text">{error}</p> : null}

        <div className="form-footer">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/website?tab=pages')}
          >
            Hủy
          </button>
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Đang lưu…' : 'Cập nhật'}
          </button>
        </div>
      </form>
    </div>
  );
}
