import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  formatMoneyMinor,
  loadDriverEarnings,
  loadEarningsKpis,
  loadRestaurantEarnings,
  shortInitials,
  type DriverEarningRow,
  type EarningsKpis,
  type EarningsMode,
  type RestaurantEarningRow,
} from '../data/earningsApi';
import { downloadCsv } from '../lib/csv';
import { formatRelativeVi } from '../lib/relativeTime';
import './ops/ops-shared.css';

type SortKey = 'balance' | 'net' | 'paid' | 'pending' | null;

export function EarningsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const mode: EarningsMode = params.get('tab') === 'restaurants' ? 'restaurants' : 'drivers';

  const [kpis, setKpis] = useState<EarningsKpis | null>(null);
  const [drivers, setDrivers] = useState<DriverEarningRow[]>([]);
  const [restaurants, setRestaurants] = useState<RestaurantEarningRow[]>([]);
  const [q, setQ] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>('balance');
  const [sortAsc, setSortAsc] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function setMode(next: EarningsMode) {
    const nextParams = new URLSearchParams(params);
    if (next === 'restaurants') nextParams.set('tab', 'restaurants');
    else nextParams.delete('tab');
    setParams(nextParams, { replace: true });
    setPage(1);
    setQ('');
    setMenuId(null);
  }

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [k, d, r] = await Promise.all([
        loadEarningsKpis(),
        loadDriverEarnings(),
        loadRestaurantEarnings(),
      ]);
      setKpis(k);
      setDrivers(d);
      setRestaurants(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được dữ liệu thu nhập');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const rows = mode === 'drivers' ? drivers : restaurants;
  const count = rows.length;

  const filteredDrivers = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = drivers.filter((r) => {
      if (currencyFilter && r.currencyCode !== currencyFilter) return false;
      if (pendingOnly && r.pendingMinor <= 0) return false;
      if (!needle) return true;
      return `${r.name} ${r.phone ?? ''} ${r.code}`.toLowerCase().includes(needle);
    });
    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av =
          sortKey === 'balance'
            ? a.balanceMinor
            : sortKey === 'paid'
              ? a.paidOutMinor
              : sortKey === 'pending'
                ? a.pendingMinor
                : a.netEarnedMinor;
        const bv =
          sortKey === 'balance'
            ? b.balanceMinor
            : sortKey === 'paid'
              ? b.paidOutMinor
              : sortKey === 'pending'
                ? b.pendingMinor
                : b.netEarnedMinor;
        return sortAsc ? av - bv : bv - av;
      });
    }
    return list;
  }, [drivers, q, currencyFilter, pendingOnly, sortKey, sortAsc]);

  const filteredRestaurants = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = restaurants.filter((r) => {
      if (currencyFilter && r.currencyCode !== currencyFilter) return false;
      if (pendingOnly && r.pendingMinor <= 0) return false;
      if (!needle) return true;
      return `${r.name} ${r.phone ?? ''} ${r.code}`.toLowerCase().includes(needle);
    });
    if (sortKey) {
      list = [...list].sort((a, b) => {
        const av =
          sortKey === 'balance'
            ? a.balanceMinor
            : sortKey === 'paid'
              ? a.paidOutMinor
              : sortKey === 'pending'
                ? a.pendingMinor
                : a.earnedMinor;
        const bv =
          sortKey === 'balance'
            ? b.balanceMinor
            : sortKey === 'paid'
              ? b.paidOutMinor
              : sortKey === 'pending'
                ? b.pendingMinor
                : b.earnedMinor;
        return sortAsc ? av - bv : bv - av;
      });
    }
    return list;
  }, [restaurants, q, currencyFilter, pendingOnly, sortKey, sortAsc]);

  const filtered = mode === 'drivers' ? filteredDrivers : filteredRestaurants;

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  }

  function exportCsv() {
    if (mode === 'drivers') {
      downloadCsv(
        `thu-nhap-tai-xe-${new Date().toISOString().slice(0, 10)}.csv`,
        [
          'Tài xế',
          'Mã',
          'Số điện thoại',
          'Tiền tệ',
          'Số dư',
          'Thu nhập ròng',
          'Đã chi trả',
          'Chờ duyệt',
          'Chi trả gần nhất',
          'Thông tin nhận tiền',
        ],
        filteredDrivers.map((r) => [
          r.name,
          r.code,
          r.phone ?? '',
          r.currencyCode,
          String(r.balanceMinor),
          String(r.netEarnedMinor),
          String(r.paidOutMinor),
          String(r.pendingMinor),
          r.lastPayoutAt ?? '',
          r.bankSummary ?? 'Chưa cập nhật ngân hàng',
        ]),
      );
      return;
    }
    downloadCsv(
      `thu-nhap-quan-an-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Quán ăn',
        'Mã',
        'Số điện thoại',
        'Tiền tệ',
        'Số dư',
        'Doanh thu tích lũy',
        'Đã chi trả',
        'Chờ duyệt',
        'Chi trả gần nhất',
        'Thông tin nhận tiền',
      ],
      filteredRestaurants.map((r) => [
        r.name,
        r.code,
        r.phone ?? '',
        r.currencyCode,
        String(r.balanceMinor),
        String(r.earnedMinor),
        String(r.paidOutMinor),
        String(r.pendingMinor),
        r.lastPayoutAt ?? '',
        r.bankSummary ?? 'Chưa có thông tin nhận tiền',
      ]),
    );
  }

  const currencies = useMemo(() => {
    const set = new Set(rows.map((r) => r.currencyCode));
    return [...set].sort();
  }, [rows]);

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>
            {mode === 'drivers' ? 'Thu nhập tài xế' : 'Thu nhập quán ăn'}{' '}
            <span className="count-badge">{count}</span>
          </h1>
          <p className="ops-subtitle">
            {mode === 'drivers'
              ? 'Số tiền mỗi tài xế có thể rút theo từng loại tiền tệ, ưu tiên số dư lớn nhất. Thu nhập ròng là tiền cước và tiền boa đã cộng vào ví sau khi trừ chiết khấu; tiền mặt thu trực tiếp không tính vào đây.'
              : 'Số tiền mỗi quán ăn có thể rút theo từng loại tiền tệ, ưu tiên số dư lớn nhất.'}
          </p>
        </div>
        <div className="ops-actions">
          <Link to="/payouts" className="btn btn-ghost">
            Lịch sử chi trả
          </Link>
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
        </div>
      </div>

      <div className="earn-kpi-row">
        <div className="earn-kpi">
          <div className="earn-kpi-label">Nợ tài xế</div>
          <div className="earn-kpi-value">
            {kpis ? formatMoneyMinor(kpis.owedToDriversMinor, kpis.currencyCode) : '—'}
          </div>
          <div className="earn-kpi-hint">Số dư ví dương</div>
        </div>
        <div className="earn-kpi">
          <div className="earn-kpi-label">Nợ quán ăn</div>
          <div className="earn-kpi-value">
            {kpis ? formatMoneyMinor(kpis.owedToRestaurantsMinor, kpis.currencyCode) : '—'}
          </div>
          <div className="earn-kpi-hint">Số dư khả dụng</div>
        </div>
        <div className="earn-kpi">
          <div className="earn-kpi-label">Yêu cầu rút tiền chờ duyệt</div>
          <div className="earn-kpi-value">
            {kpis ? formatMoneyMinor(kpis.pendingWithdrawalsMinor, kpis.currencyCode) : '—'}
          </div>
          <div className="earn-kpi-hint">Đã gửi yêu cầu, chưa phê duyệt</div>
        </div>
        <div className="earn-kpi">
          <div className="earn-kpi-label">Tài xế nợ hệ thống</div>
          <div className="earn-kpi-value">
            {kpis ? formatMoneyMinor(kpis.driversOwePlatformMinor, kpis.currencyCode) : '—'}
          </div>
          <div className="earn-kpi-hint">Hoa hồng chuyến tiền mặt, đối soát…</div>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        <button
          type="button"
          className={`status-pill${mode === 'drivers' ? ' active' : ''}`}
          onClick={() => setMode('drivers')}
        >
          Tài xế <span className="n">{drivers.length}</span>
        </button>
        <button
          type="button"
          className={`status-pill${mode === 'restaurants' ? ' active' : ''}`}
          onClick={() => setMode('restaurants')}
        >
          Quán ăn <span className="n">{restaurants.length}</span>
        </button>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder={
            mode === 'drivers'
              ? 'Tìm tên tài xế, số điện thoại hoặc mã #'
              : 'Tìm tên quán ăn, số điện thoại hoặc mã #'
          }
        />
        <button
          type="button"
          className={`btn btn-ghost${showFilters ? ' is-on' : ''}`}
          onClick={() => setShowFilters((v) => !v)}
        >
          Bộ lọc
        </button>
      </div>

      {showFilters ? (
        <div className="filter-bar" style={{ marginTop: '-0.35rem' }}>
          <select
            value={currencyFilter}
            onChange={(e) => {
              setCurrencyFilter(e.target.value);
              setPage(1);
            }}
            style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
          >
            <option value="">Mọi loại tiền tệ</option>
            {currencies.map((c) => (
              <option key={c} value={c}>
                Ví {c}
              </option>
            ))}
          </select>
          <label className="check-inline">
            <input
              type="checkbox"
              checked={pendingOnly}
              onChange={(e) => {
                setPendingOnly(e.target.checked);
                setPage(1);
              }}
            />
            <span>Chỉ hiện có yêu cầu chờ duyệt</span>
          </label>
        </div>
      ) : null}

      {loading ? <p className="muted">Đang tải thu nhập…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>{mode === 'drivers' ? 'Tài xế' : 'Quán ăn'}</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('balance')}>
                  Số dư{sortKey === 'balance' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('net')}>
                  {mode === 'drivers' ? 'Thu nhập ròng' : 'Doanh thu / đã tích lũy'}
                  {sortKey === 'net' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('paid')}>
                  Đã chi trả{sortKey === 'paid' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('pending')}>
                  Chờ duyệt{sortKey === 'pending' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Chi trả gần nhất</th>
              <th>Thông tin nhận tiền</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {mode === 'drivers'
              ? filteredDrivers.slice(start, start + pageSize).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="rider-cell">
                        <span className="rider-av rider-av-fallback">{shortInitials(r.name)}</span>
                        <div>
                          <strong>{r.name}</strong>
                          <div className="muted" style={{ fontSize: '0.78rem' }}>
                            Ví {r.currencyCode}
                            {r.code ? ` · ${r.code}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{formatMoneyMinor(r.balanceMinor, r.currencyCode)}</strong>
                    </td>
                    <td>{formatMoneyMinor(r.netEarnedMinor, r.currencyCode)}</td>
                    <td>{formatMoneyMinor(r.paidOutMinor, r.currencyCode)}</td>
                    <td>
                      {r.pendingMinor > 0
                        ? formatMoneyMinor(r.pendingMinor, r.currencyCode)
                        : '—'}
                    </td>
                    <td>{r.lastPayoutAt ? formatRelativeVi(r.lastPayoutAt) : '—'}</td>
                    <td>
                      {r.bankSummary ?? (
                        <span className="muted">Chưa cập nhật ngân hàng</span>
                      )}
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
                            navigate(`/drivers/edit/${r.driverId}`);
                          }}
                        >
                          Mở hồ sơ tài xế
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            navigate(
                              `/finance/driver-withdrawals?q=${encodeURIComponent(r.name)}`,
                            );
                          }}
                        >
                          Yêu cầu rút tiền
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            navigate(`/payouts?driver=${encodeURIComponent(r.driverId)}`);
                          }}
                        >
                          Lịch sử chi trả
                        </button>
                      </RowActionMenu>
                    </td>
                  </tr>
                ))
              : filteredRestaurants.slice(start, start + pageSize).map((r) => (
                  <tr key={r.id}>
                    <td>
                      <div className="rider-cell">
                        <span className="rider-av rider-av-fallback">{shortInitials(r.name)}</span>
                        <div>
                          <strong>{r.name}</strong>
                          <div className="muted" style={{ fontSize: '0.78rem' }}>
                            Ví {r.currencyCode}
                            {r.code ? ` · ${r.code}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <strong>{formatMoneyMinor(r.balanceMinor, r.currencyCode)}</strong>
                    </td>
                    <td>{formatMoneyMinor(r.earnedMinor, r.currencyCode)}</td>
                    <td>{formatMoneyMinor(r.paidOutMinor, r.currencyCode)}</td>
                    <td>
                      {r.pendingMinor > 0
                        ? formatMoneyMinor(r.pendingMinor, r.currencyCode)
                        : '—'}
                    </td>
                    <td>{r.lastPayoutAt ? formatRelativeVi(r.lastPayoutAt) : '—'}</td>
                    <td>
                      {r.bankSummary ?? (
                        <span className="muted">Chưa có thông tin nhận tiền</span>
                      )}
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
                            navigate(`/restaurants/edit/${r.restaurantId}`);
                          }}
                        >
                          Mở hồ sơ quán ăn
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            navigate(
                              `/finance/restaurant-withdrawals?q=${encodeURIComponent(r.name)}`,
                            );
                          }}
                        >
                          Yêu cầu rút tiền
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuId(null);
                            navigate(
                              `/payouts?restaurant=${encodeURIComponent(r.restaurantId)}`,
                            );
                          }}
                        >
                          Lịch sử chi trả
                        </button>
                      </RowActionMenu>
                    </td>
                  </tr>
                ))}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="empty">
                  Không có bản ghi thu nhập phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length}{' '}
          {mode === 'drivers' ? 'tài xế' : 'quán ăn'}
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
