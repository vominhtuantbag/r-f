import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RowActionMenu } from '../components/RowActionMenu';
import {
  APPLIES_TO_LABELS,
  deletePromo,
  formatDiscount,
  formatEndDate,
  loadPromoMarkets,
  loadPromosAdmin,
  promoStatus,
  promoStatusLabel,
  setPromoActiveAdmin,
  type AdminPromo,
  type PromoServiceFilter,
} from '../data/promosApi';
import type { AdminMarketOption } from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type Tab = 'all' | 'live';
type SortKey = 'code' | 'ends' | 'used' | null;

export function PromosListPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<AdminPromo[]>([]);
  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [tab, setTab] = useState<Tab>('all');
  const [q, setQ] = useState('');
  const [service, setService] = useState<PromoServiceFilter>('all');
  const [marketId, setMarketId] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [sortKey, setSortKey] = useState<SortKey>(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const [p, m] = await Promise.all([loadPromosAdmin(), loadPromoMarkets()]);
      setRows(p);
      setMarkets(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được mã khuyến mãi');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = rows.filter((p) => {
      const status = promoStatus(p);
      if (tab === 'live' && status !== 'live') return false;
      if (service !== 'all' && p.appliesTo !== service) return false;
      if (marketId) {
        if (p.marketId == null) {
          /* mọi thị trường — hiện với mọi bộ lọc thị trường */
        } else if (p.marketId !== marketId) return false;
      }
      if (!needle) return true;
      return `${p.code} ${p.description}`.toLowerCase().includes(needle);
    });
    if (sortKey === 'code') {
      list = [...list].sort((a, b) => {
        const cmp = a.code.localeCompare(b.code, 'vi');
        return sortAsc ? cmp : -cmp;
      });
    } else if (sortKey === 'ends') {
      list = [...list].sort((a, b) => {
        const diff = new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime();
        return sortAsc ? diff : -diff;
      });
    } else if (sortKey === 'used') {
      list = [...list].sort((a, b) => (sortAsc ? a.usedCount - b.usedCount : b.usedCount - a.usedCount));
    }
    return list;
  }, [rows, tab, q, service, marketId, sortKey, sortAsc]);

  const liveCount = rows.filter((p) => promoStatus(p) === 'live').length;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const start = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);

  function toggleSort(key: Exclude<SortKey, null>) {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(key === 'code');
    }
  }

  function exportCsv() {
    downloadCsv(
      `ma-khuyen-mai-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Mã khuyến mãi',
        'Mô tả',
        'Mức giảm',
        'Áp dụng cho',
        'Thị trường',
        'Ngày kết thúc',
        'Đã dùng',
        'Trạng thái',
      ],
      filtered.map((p) => [
        p.code,
        p.description,
        formatDiscount(p),
        APPLIES_TO_LABELS[p.appliesTo],
        p.marketLabel,
        formatEndDate(p.expiresAt),
        String(p.usedCount),
        promoStatusLabel(promoStatus(p)),
      ]),
    );
  }

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      window.alert(`Đã sao chép mã «${code}» vào bộ nhớ tạm.`);
    } catch {
      window.prompt('Sao chép mã khuyến mãi:', code);
    }
  }

  return (
    <div>
      <div className="ops-title-row">
        <h1>
          Mã khuyến mãi <span className="count-badge">{rows.length}</span>
        </h1>
        <div className="ops-actions">
          <button type="button" className="btn btn-ghost" onClick={exportCsv}>
            Xuất CSV
          </button>
          <Link to="/promos/add" className="btn">
            + Thêm khuyến mãi
          </Link>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        <button
          type="button"
          className={`status-pill${tab === 'all' ? ' active' : ''}`}
          onClick={() => {
            setTab('all');
            setPage(1);
          }}
        >
          Tất cả <span className="n">{rows.length}</span>
        </button>
        <button
          type="button"
          className={`status-pill${tab === 'live' ? ' active' : ''}`}
          onClick={() => {
            setTab('live');
            setPage(1);
          }}
        >
          Đang chạy <span className="n">{liveCount}</span>
        </button>
      </div>

      <div className="filter-bar">
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(1);
          }}
          placeholder="Tìm theo mã hoặc mô tả"
        />
        <select
          value={service}
          onChange={(e) => {
            setService(e.target.value as PromoServiceFilter);
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="all">Mọi dịch vụ</option>
          <option value="rides">Đặt xe & giao hàng</option>
          <option value="food">Giao đồ ăn</option>
        </select>
        <select
          value={marketId}
          onChange={(e) => {
            setMarketId(e.target.value);
            setPage(1);
          }}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="">Mọi thị trường</option>
          {markets.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? <p className="muted">Đang tải mã khuyến mãi…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('code')}>
                  Mã khuyến mãi{sortKey === 'code' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Mức giảm</th>
              <th>Áp dụng cho</th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('ends')}>
                  Ngày kết thúc{sortKey === 'ends' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>
                <button type="button" className="th-sort" onClick={() => toggleSort('used')}>
                  Đã dùng{sortKey === 'used' ? (sortAsc ? ' ↑' : ' ↓') : ''}
                </button>
              </th>
              <th>Trạng thái</th>
              <th className="col-actions" aria-label="Thao tác" />
            </tr>
          </thead>
          <tbody>
            {pageRows.map((p) => {
              const status = promoStatus(p);
              return (
                <tr key={p.id}>
                  <td>
                    <strong style={{ letterSpacing: '0.02em' }}>{p.code}</strong>
                    <div className="muted" style={{ fontSize: '0.78rem' }}>
                      {p.description || '—'}
                    </div>
                  </td>
                  <td>{formatDiscount(p)}</td>
                  <td>{APPLIES_TO_LABELS[p.appliesTo]}</td>
                  <td>{formatEndDate(p.expiresAt)}</td>
                  <td>{p.usedCount}</td>
                  <td>
                    <span
                      className={`badge badge-${
                        status === 'live' ? 'success' : status === 'expired' ? 'danger' : 'muted'
                      }`}
                    >
                      {promoStatusLabel(status)}
                    </span>
                  </td>
                  <td className="col-actions">
                    <RowActionMenu
                      open={menuId === p.id}
                      onOpenChange={(open) => setMenuId(open ? p.id : null)}
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          navigate(`/promos/edit/${p.id}`);
                        }}
                      >
                        Chỉnh sửa
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          void setPromoActiveAdmin(p.id, !p.isActive).then(refresh);
                        }}
                      >
                        {p.isActive ? 'Tạm dừng' : 'Bật chạy'}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuId(null);
                          void copyCode(p.code);
                        }}
                      >
                        Sao chép mã
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        onClick={() => {
                          setMenuId(null);
                          if (!window.confirm(`Xóa mã khuyến mãi «${p.code}»?`)) return;
                          void deletePromo(p.id).then(refresh);
                        }}
                      >
                        Xóa
                      </button>
                    </RowActionMenu>
                  </td>
                </tr>
              );
            })}
            {!loading && pageRows.length === 0 ? (
              <tr>
                <td colSpan={7} className="empty">
                  Không có mã khuyến mãi phù hợp
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <div>
          Hiển thị {filtered.length === 0 ? 0 : start + 1}–
          {Math.min(start + pageSize, filtered.length)} trong tổng số {filtered.length} mã khuyến
          mãi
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
