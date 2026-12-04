import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { RideStatus } from '@ridefood/types';
import { updateRideStatus } from '../data/adminApi';
import {
  countByFilter,
  filterOpsRides,
  loadOpsRides,
  type OpsRideRow,
  type RideFilterKey,
} from '../data/opsApi';
import { downloadCsv } from '../lib/csv';
import { formatVnd, paymentLabel } from '../lib/format';
import { maskPhone } from '../lib/geo';
import { formatRelativeVi } from '../lib/relativeTime';
import { rideStatusLabel, statusTone } from '../lib/status';
import './ops/ops-shared.css';

const PAGE_SIZES = [10, 25, 50] as const;

export function RidesPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [rows, setRows] = useState<OpsRideRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<RideFilterKey>('all');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [showFilters, setShowFilters] = useState(false);
  const [payment, setPayment] = useState('');
  const [service, setService] = useState('');
  const [sosOnly, setSosOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZES)[number]>(25);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [selected, setSelected] = useState<OpsRideRow | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      setRows(await loadOpsRides());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được chuyến xe');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [filter, q, payment, service, sosOnly, pageSize]);

  const counts = useMemo(() => countByFilter(rows), [rows]);
  const filtered = useMemo(
    () =>
      filterOpsRides(rows, filter, q, {
        payment: payment || undefined,
        service: service || undefined,
        sosOnly,
      }),
    [rows, filter, q, payment, service, sosOnly],
  );

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function exportCsv() {
    downloadCsv(
      `chuyen-xe-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã chuyến',
        'Khách hàng',
        'SĐT',
        'Tài xế',
        'Điểm đón',
        'Điểm đến',
        'Thanh toán',
        'Giá cước',
        'Trạng thái',
        'Đặt lúc',
        'SOS',
      ],
      filtered.map((r) => [
        r.code,
        r.riderName,
        r.riderPhone,
        r.driverName ?? '',
        r.pickup,
        r.dropoff,
        paymentLabel(r.paymentMethod),
        r.fareMinor > 0 ? String(r.fareMinor) : '',
        rideStatusLabel(r.status),
        r.createdAt,
        r.isSos ? 'Có' : '',
      ]),
    );
  }

  async function applyStatus(target: OpsRideRow, next: RideStatus) {
    const ok = window.confirm(
      next === 'cancelled'
        ? `Xác nhận hủy chuyến ${target.code}?`
        : `Cập nhật ${target.code} → ${rideStatusLabel(next)}?`,
    );
    if (!ok) return;
    setBusy(true);
    try {
      await updateRideStatus(target.id, next);
      setSelected(null);
      setMenuId(null);
      await refresh();
    } catch (e) {
      alert(e instanceof Error ? e.message : 'Cập nhật thất bại');
    } finally {
      setBusy(false);
    }
  }

  const pills: Array<{ key: RideFilterKey; label: string }> = [
    { key: 'all', label: 'Tất cả' },
    { key: 'scheduled', label: 'Đã đặt lịch' },
    { key: 'searching', label: 'Đang tìm tài xế' },
    { key: 'in_progress', label: 'Đang thực hiện' },
    { key: 'completed', label: 'Hoàn thành' },
    { key: 'cancelled', label: 'Đã hủy' },
    { key: 'sos', label: 'Khẩn cấp SOS' },
  ];

  const pageButtons = buildPageButtons(safePage, pageCount);

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Chuyến xe <span className="count-badge">{counts.all}</span>
        </h1>
        <div className="ops-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => window.alert('Nhật ký đặt xe sẽ mở lịch sử điều phối trong bản cập nhật tiếp theo.')}
          >
            Nhật ký đặt xe
          </button>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/dispatch" className="btn">
            + Điều phối chuyến
          </Link>
        </div>
      </div>

      <div className="status-pills">
        {pills.map((p) => (
          <button
            key={p.key}
            type="button"
            className={`status-pill${filter === p.key ? ' active' : ''}`}
            onClick={() => setFilter(p.key)}
          >
            {p.label}
            <span className="n">{counts[p.key]}</span>
          </button>
        ))}
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Tìm mã chuyến, khách hàng, tài xế hoặc địa chỉ"
        />
        <button type="button" className="btn btn-ghost" onClick={() => setShowFilters((v) => !v)}>
          Bộ lọc
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => void refresh()}>
          Làm mới
        </button>
      </div>

      {showFilters ? (
        <div className="advanced-filters">
          <div className="field">
            <label htmlFor="pay-f">Thanh toán</label>
            <select id="pay-f" value={payment} onChange={(e) => setPayment(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="cash">Tiền mặt</option>
              <option value="wallet">Chuyển khoản / Ví</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="svc-f">Loại dịch vụ</label>
            <select id="svc-f" value={service} onChange={(e) => setService(e.target.value)}>
              <option value="">Tất cả</option>
              <option value="Xe máy">Xe máy</option>
              <option value="Ô tô">Ô tô</option>
            </select>
          </div>
          <label className="field" style={{ alignSelf: 'end' }}>
            <span style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={sosOnly}
                onChange={(e) => setSosOnly(e.target.checked)}
              />
              Chỉ hiện SOS
            </span>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải chuyến xe…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Chuyến xe</th>
              <th>Khách hàng</th>
              <th>Tài xế</th>
              <th>Thanh toán</th>
              <th>Giá cước</th>
              <th>Trạng thái</th>
              <th>Đặt lúc</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((r) => (
              <tr key={r.id}>
                <td style={{ whiteSpace: 'normal', maxWidth: 260 }}>
                  <strong>#{r.code.replace(/^HT-|^RF-HCM-|^RF-/, '')}</strong>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {r.pickup}
                  </div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    → {r.dropoff}
                  </div>
                  {r.isSos ? <span className="sos-badge">SOS</span> : null}
                </td>
                <td>
                  <div>{r.riderName}</div>
                  <div className="muted" style={{ fontSize: '0.78rem' }}>
                    {maskPhone(r.riderPhone)}
                  </div>
                </td>
                <td>{r.driverName ?? '—'}</td>
                <td>{paymentLabel(r.paymentMethod)}</td>
                <td>{r.fareMinor > 0 ? formatVnd(r.fareMinor) : '—'}</td>
                <td>
                  <span className={`badge badge-${statusTone(r.status)}`}>
                    {rideStatusLabel(r.status)}
                  </span>
                </td>
                <td>{formatRelativeVi(r.createdAt)}</td>
                <td>
                  <div className="row-menu">
                    <button
                      type="button"
                      className="row-menu-btn"
                      aria-label="Thao tác"
                      onClick={() => setMenuId((id) => (id === r.id ? null : r.id))}
                    >
                      ⋮
                    </button>
                    {menuId === r.id ? (
                      <div className="row-menu-pop">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(r);
                            setMenuId(null);
                          }}
                        >
                          Xem chi tiết chuyến
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(r);
                            setMenuId(null);
                          }}
                        >
                          Đổi trạng thái
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            void applyStatus(r, 'cancelled');
                          }}
                        >
                          Hủy chuyến
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMenuId(null);
                            navigate('/live-map');
                          }}
                        >
                          Mở trên bản đồ
                        </button>
                      </div>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty">
                  Không có chuyến phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–{Math.min(start + pageSize, filtered.length)}{' '}
          trong tổng số {filtered.length} chuyến
        </div>
        <label>
          Số dòng:{' '}
          <select
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value) as (typeof PAGE_SIZES)[number])}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <div className="pager-pages">
          <button type="button" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)}>
            ‹
          </button>
              {pageButtons.map((p, idx) =>
            p === '…' ? (
              <span key={`gap-${idx}`} style={{ padding: '0.4rem' }}>
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                className={p === safePage ? 'active' : ''}
                onClick={() => setPage(p)}
              >
                {p}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={safePage >= pageCount}
            onClick={() => setPage(safePage + 1)}
          >
            ›
          </button>
        </div>
      </div>

      {selected ? (
        <div className="modal-backdrop" onClick={() => setSelected(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>Chi tiết #{selected.code}</h3>
            <p>
              <strong>Khách:</strong> {selected.riderName} · {maskPhone(selected.riderPhone)}
            </p>
            <p>
              <strong>Tài xế:</strong> {selected.driverName ?? 'Chưa gán'}
            </p>
            <p>
              <strong>Lộ trình:</strong> {selected.pickup} → {selected.dropoff}
            </p>
            <p>
              <strong>Giá cước:</strong>{' '}
              {selected.fareMinor > 0 ? formatVnd(selected.fareMinor) : '—'} ·{' '}
              {paymentLabel(selected.paymentMethod)}
            </p>
            <p>
              <strong>Trạng thái:</strong> {rideStatusLabel(selected.status)}
              {selected.isSos ? ' · SOS' : ''}
            </p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>
                Đóng
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || selected.status === 'completed'}
                onClick={() => void applyStatus(selected, 'completed')}
              >
                Đánh dấu hoàn thành
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy || selected.status === 'cancelled'}
                onClick={() => void applyStatus(selected, 'cancelled')}
              >
                Hủy chuyến
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function buildPageButtons(current: number, total: number): Array<number | '…'> {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const set = new Set<number>([1, 2, total - 1, total, current - 1, current, current + 1]);
  const sorted = [...set].filter((n) => n >= 1 && n <= total).sort((a, b) => a - b);
  const out: Array<number | '…'> = [];
  let prev = 0;
  for (const n of sorted) {
    if (prev && n - prev > 1) out.push('…');
    out.push(n);
    prev = n;
  }
  return out;
}
