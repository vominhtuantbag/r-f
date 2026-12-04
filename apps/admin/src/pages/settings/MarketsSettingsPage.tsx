import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { RowActionMenu } from '../../components/RowActionMenu';
import {
  deleteMarket,
  loadMarkets,
  saveMarket,
  type MarketRow,
} from '../../data/settingsExtendedApi';
import '../ops/ops-shared.css';

const emptyForm = {
  name: '',
  currencyCode: 'VND',
  currencySymbol: 'đ',
  timeZone: 'Asia/Ho_Chi_Minh',
  taxPercent: 8,
  isDefault: false,
};

export function MarketsSettingsPage() {
  const [rows, setRows] = useState<MarketRow[]>([]);
  const [open, setOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [name, setName] = useState(emptyForm.name);
  const [currencyCode, setCurrencyCode] = useState(emptyForm.currencyCode);
  const [currencySymbol, setCurrencySymbol] = useState(emptyForm.currencySymbol);
  const [timeZone, setTimeZone] = useState(emptyForm.timeZone);
  const [taxPercent, setTaxPercent] = useState(emptyForm.taxPercent);
  const [isDefault, setIsDefault] = useState(emptyForm.isDefault);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      setRows(await loadMarkets());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được thị trường');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  function resetForm() {
    setName(emptyForm.name);
    setCurrencyCode(emptyForm.currencyCode);
    setCurrencySymbol(emptyForm.currencySymbol);
    setTimeZone(emptyForm.timeZone);
    setTaxPercent(emptyForm.taxPercent);
    setIsDefault(emptyForm.isDefault);
    setEditId(null);
  }

  function openCreate() {
    resetForm();
    setOpen(true);
  }

  function openEdit(m: MarketRow) {
    setEditId(m.id);
    setName(m.name);
    setCurrencyCode(m.currencyCode);
    setCurrencySymbol(m.currencySymbol);
    setTimeZone(m.timeZone);
    setTaxPercent(m.taxPercent);
    setIsDefault(m.isDefault);
    setMenuId(null);
    setOpen(true);
  }

  function closeModal() {
    setOpen(false);
    resetForm();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveMarket(
        {
          name,
          countryCode: 'VN',
          dialCode: '',
          currencyCode,
          currencySymbol,
          timeZone,
          taxPercent,
          isDefault,
        },
        editId ?? undefined,
      );
      window.alert(editId ? 'Đã cập nhật thị trường.' : 'Đã thêm thị trường.');
      closeModal();
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không lưu được thị trường');
    } finally {
      setSaving(false);
    }
  }

  async function onDelete(m: MarketRow) {
    setMenuId(null);
    if (!window.confirm(`Xóa thị trường «${m.name}»?`)) return;
    setError(null);
    try {
      await deleteMarket(m.id);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không xóa được thị trường');
    }
  }

  return (
    <div className="settings-main">
      <header className="settings-block-head">
        <h2>Thị trường</h2>
        <p>
          Thị trường là quốc gia hoặc khu vực vận hành. Mọi giá cước, đơn hàng, hoa hồng và chi trả
          bên trong đều dùng tiền tệ của thị trường đó.
        </p>
      </header>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Thị trường của bạn</h3>
          <p>
            Vùng đặt xe và khu vực giao đồ ăn thuộc một thị trường. Khách hàng / tài xế nhận thị
            trường gốc theo quốc gia đăng ký.
          </p>
        </div>
        <div className="settings-row-ctrl">
          <div className="ops-actions" style={{ marginBottom: '0.75rem' }}>
            <button type="button" className="btn" onClick={openCreate}>
              + Thêm thị trường
            </button>
          </div>
          {loading ? <p className="muted">Đang tải…</p> : null}
          {error ? <p className="error-text">{error}</p> : null}
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr>
                  <th>Thị trường</th>
                  <th>Tiền tệ</th>
                  <th>Múi giờ</th>
                  <th>Thuế</th>
                  <th>Vùng / khu vực</th>
                  <th>Cổng thanh toán</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.name}</strong>
                      {m.isDefault ? (
                        <span className="you-pill" style={{ marginLeft: 6 }}>
                          Mặc định
                        </span>
                      ) : null}
                      <div className="muted" style={{ fontSize: '0.78rem' }}>
                        Việt Nam
                      </div>
                    </td>
                    <td>
                      {m.currencyCode} {m.currencySymbol}
                    </td>
                    <td>{m.timeZone}</td>
                    <td>{m.taxPercent}%</td>
                    <td>
                      {m.rideRegions} đặt xe · {m.foodRegions} đồ ăn
                    </td>
                    <td>{m.gatewaysLabel}</td>
                    <td>
                      <RowActionMenu
                        open={menuId === m.id}
                        onOpenChange={(next) => setMenuId(next ? m.id : null)}
                      >
                        <button type="button" role="menuitem" onClick={() => openEdit(m)}>
                          Chỉnh sửa
                        </button>
                        <button type="button" role="menuitem" onClick={() => void onDelete(m)}>
                          Xóa
                        </button>
                      </RowActionMenu>
                    </td>
                  </tr>
                ))}
                {!loading && rows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty">
                      Chưa có thị trường
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="settings-row">
        <div className="settings-row-desc">
          <h3>Luồng vận hành dòng tiền</h3>
          <p>Các nguyên tắc cốt lõi khi vận hành nhiều thị trường.</p>
        </div>
        <div className="settings-row-ctrl">
          <ul className="money-flow-list">
            <li>
              <strong>Giá cước và đơn hàng:</strong> quyết toán theo tiền tệ của vùng.
            </li>
            <li>
              <strong>Ví:</strong> theo từng loại tiền; khách cần số dư đúng tiền tệ của chuyến / đơn.
            </li>
            <li>
              <strong>Hoa hồng và thuế:</strong> ghi nhận theo từng tiền tệ; bảng điều khiển tổng hợp
              theo tiền tệ báo cáo.
            </li>
            <li>
              <strong>Chi trả:</strong> yêu cầu / thanh toán theo tiền tệ gốc của ví.
            </li>
            <li>
              <strong>Cổng thanh toán:</strong> có thể giới hạn theo thị trường.
            </li>
          </ul>
          <p className="field-help">
            Thiết lập tiền tệ báo cáo, tỷ giá và chuyển đổi ví tại{' '}
            <Link to="/settings/currencies">Tiền tệ &amp; Tỷ giá</Link>.
          </p>
        </div>
      </section>

      {open ? (
        <div className="modal-backdrop" onClick={closeModal}>
          <div className="modal support-modal" onClick={(e) => e.stopPropagation()}>
            <div className="support-modal-head">
              <h3>{editId ? 'Chỉnh sửa thị trường' : 'Thêm thị trường'}</h3>
              <button type="button" className="btn btn-ghost" onClick={closeModal}>
                ×
              </button>
            </div>
            <form onSubmit={(e) => void onSubmit(e)}>
              <div className="form-grid-2">
                <div className="field">
                  <label htmlFor="m-name">Tên thị trường *</label>
                  <input id="m-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="field">
                  <label htmlFor="m-cur">Mã tiền tệ</label>
                  <input
                    id="m-cur"
                    value={currencyCode}
                    onChange={(e) => setCurrencyCode(e.target.value.toUpperCase())}
                  />
                </div>
                <div className="field">
                  <label htmlFor="m-sym">Ký hiệu</label>
                  <input
                    id="m-sym"
                    value={currencySymbol}
                    onChange={(e) => setCurrencySymbol(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="m-tz">Múi giờ</label>
                  <input id="m-tz" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="m-tax">Thuế (%)</label>
                  <input
                    id="m-tax"
                    type="number"
                    min={0}
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(Number(e.target.value) || 0)}
                  />
                </div>
              </div>
              <label className="check-inline" style={{ marginTop: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                />
                <span>Đặt làm thị trường mặc định</span>
              </label>
              <div className="form-footer">
                <button type="button" className="btn btn-ghost" onClick={closeModal}>
                  Hủy
                </button>
                <button type="submit" className="btn" disabled={saving}>
                  {saving ? 'Đang lưu…' : editId ? 'Lưu thay đổi' : 'Thêm thị trường'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
