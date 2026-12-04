import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import {
  loadPromos,
  loadVehicleFares,
  setPromoActive,
  updateVehicleFares,
  type AdminPromoRow,
  type AdminVehicleFareRow,
} from '../data/adminApi';
import { formatVnd, shortDate } from '../lib/format';

type Tab = 'promos' | 'fares';

export function PromosPage() {
  const { pathname } = useLocation();
  const [tab, setTab] = useState<Tab>(pathname.includes('vehicles') ? 'fares' : 'promos');
  const [promos, setPromos] = useState<AdminPromoRow[]>([]);
  const [fares, setFares] = useState<AdminVehicleFareRow[]>([]);
  const [editing, setEditing] = useState<AdminVehicleFareRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [p, v] = await Promise.all([loadPromos(), loadVehicleFares()]);
      setPromos(p);
      setFares(v);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được cấu hình');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setTab(pathname.includes('vehicles') ? 'fares' : 'promos');
  }, [pathname]);

  useEffect(() => {
    void refresh();
  }, []);

  async function togglePromo(p: AdminPromoRow) {
    try {
      await setPromoActive(p.id, !p.isActive);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Cập nhật mã thất bại');
    }
  }

  async function onSaveFare(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      await updateVehicleFares(editing.id, {
        baseFareMinor: editing.baseFareMinor,
        perKmMinor: editing.perKmMinor,
        perMinuteMinor: editing.perMinuteMinor,
        minFareMinor: editing.minFareMinor,
      });
      setEditing(null);
      await refresh();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Lưu giá cước thất bại');
    }
  }

  function discountLabel(p: AdminPromoRow): string {
    if (p.discountType === 'percentage') return `${p.discountValue}%`;
    return formatVnd(p.discountValue);
  }

  return (
    <div>
      <div className="tabs">
        <button
          type="button"
          className={tab === 'promos' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('promos')}
        >
          Mã giảm giá
        </button>
        <button
          type="button"
          className={tab === 'fares' ? 'tab tab-active' : 'tab'}
          onClick={() => setTab('fares')}
        >
          Giá cước theo loại xe
        </button>
      </div>

      {loading ? <p className="muted">Đang tải…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {tab === 'promos' ? (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Mức giảm</th>
                <th>Áp dụng</th>
                <th>Lượt dùng</th>
                <th>Hiệu lực</th>
                <th>Trạng thái</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {promos.map((p) => (
                <tr key={p.id}>
                  <td>
                    <strong>{p.code}</strong>
                  </td>
                  <td>{discountLabel(p)}</td>
                  <td>{p.appliesTo}</td>
                  <td>
                    {p.usedCount}
                    {p.maxTotalUses != null ? ` / ${p.maxTotalUses}` : ''}
                  </td>
                  <td>
                    {shortDate(p.startsAt)} → {shortDate(p.expiresAt)}
                  </td>
                  <td>
                    <span className={`badge badge-${p.isActive ? 'success' : 'muted'}`}>
                      {p.isActive ? 'Bật' : 'Tắt'}
                    </span>
                  </td>
                  <td>
                    <button type="button" className="btn btn-ghost" onClick={() => void togglePromo(p)}>
                      {p.isActive ? 'Tắt' : 'Bật'}
                    </button>
                  </td>
                </tr>
              ))}
              {!loading && promos.length === 0 ? (
                <tr>
                  <td colSpan={7} className="empty">
                    Chưa có mã khuyến mãi
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Loại xe</th>
                <th>Mở cửa</th>
                <th>/km</th>
                <th>/phút</th>
                <th>Tối thiểu</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {fares.map((v) => (
                <tr key={v.id}>
                  <td>
                    <strong>{v.name}</strong>
                    <div className="muted" style={{ fontSize: '0.75rem' }}>
                      {v.slug}
                    </div>
                  </td>
                  <td>{formatVnd(v.baseFareMinor)}</td>
                  <td>{formatVnd(v.perKmMinor)}</td>
                  <td>{formatVnd(v.perMinuteMinor)}</td>
                  <td>{formatVnd(v.minFareMinor)}</td>
                  <td>
                    <button type="button" className="btn" onClick={() => setEditing({ ...v })}>
                      Sửa
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing ? (
        <div className="modal-backdrop" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Sửa giá — {editing.name}</h3>
            <form className="auth-form" onSubmit={(e) => void onSaveFare(e)}>
              {(
                [
                  ['baseFareMinor', 'Giá mở cửa (đ)'],
                  ['perKmMinor', 'Theo km (đ)'],
                  ['perMinuteMinor', 'Theo phút (đ)'],
                  ['minFareMinor', 'Tối thiểu (đ)'],
                ] as const
              ).map(([key, label]) => (
                <div className="field" key={key}>
                  <label htmlFor={key}>{label}</label>
                  <input
                    id={key}
                    type="number"
                    min={0}
                    step={1000}
                    value={editing[key]}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        [key]: Number(e.target.value || 0),
                      })
                    }
                  />
                </div>
              ))}
              <div className="modal-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                  Hủy
                </button>
                <button type="submit" className="btn">
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
