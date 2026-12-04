import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  formatMoneyMinor,
  loadFinanceMarkets,
  loadFinanceReport,
  PERIOD_LABELS,
  type FinanceReportBundle,
  type ReportPeriod,
} from '../data/financeOpsApi';
import type { AdminMarketOption } from '../data/regionsApi';
import { downloadCsv } from '../lib/csv';
import './ops/ops-shared.css';

type ViewTab = 'summary' | 'annual';

export function FinanceReportsPage() {
  const [view, setView] = useState<ViewTab>('summary');
  const [period, setPeriod] = useState<ReportPeriod>('this_month');
  const [marketId, setMarketId] = useState('');
  const [convert, setConvert] = useState(false);
  const [markets, setMarkets] = useState<AdminMarketOption[]>([]);
  const [report, setReport] = useState<FinanceReportBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function apply(nextPeriod = period, nextMarket = marketId, nextConvert = convert) {
    setLoading(true);
    setError(null);
    try {
      const [m, r] = await Promise.all([
        loadFinanceMarkets(),
        loadFinanceReport(nextPeriod, nextMarket, nextConvert),
      ]);
      setMarkets(m);
      setReport(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được báo cáo tài chính');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void apply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function money(n: number): string {
    return formatMoneyMinor(n, 'VND');
  }

  function exportSection(filename: string, headers: string[], rows: string[][]) {
    downloadCsv(filename, headers, rows);
  }

  return (
    <div>
      <div className="ops-title-row">
        <div>
          <h1>Báo cáo tài chính</h1>
          <p className="ops-subtitle">
            Doanh thu, thanh toán, tiền mặt và số dư ví theo kỳ. Tiền giữ nguyên đơn vị tiền tệ gốc
            trừ khi bạn chuyển đổi.
          </p>
        </div>
        <div className="ops-actions">
          <Link to="/finance/wallet-ledger" className="btn btn-ghost">
            Sổ cái ví
          </Link>
        </div>
      </div>

      <div className="status-pills status-pills-underline">
        <button
          type="button"
          className={`status-pill${view === 'summary' ? ' active' : ''}`}
          onClick={() => setView('summary')}
        >
          Tổng quan
        </button>
        <button
          type="button"
          className={`status-pill${view === 'annual' ? ' active' : ''}`}
          onClick={() => setView('annual')}
        >
          Báo cáo năm
        </button>
      </div>

      <div className="filter-bar report-toolbar">
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          {(Object.keys(PERIOD_LABELS) as ReportPeriod[]).map((p) => (
            <option key={p} value={p}>
              {PERIOD_LABELS[p]}
            </option>
          ))}
        </select>
        <select
          value={marketId}
          onChange={(e) => setMarketId(e.target.value)}
          style={{ padding: '0.65rem 0.8rem', borderRadius: 10, border: '1px solid var(--admin-line)' }}
        >
          <option value="">Mọi thị trường</option>
          {markets.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <label className="check-inline">
          <input
            type="checkbox"
            checked={convert}
            onChange={(e) => setConvert(e.target.checked)}
          />
          <span>Quy đổi sang VND</span>
        </label>
        <button
          type="button"
          className="btn"
          onClick={() => void apply(period, marketId, convert)}
        >
          Áp dụng
        </button>
        {report ? <span className="report-range-badge">{report.periodLabel}</span> : null}
      </div>

      {loading ? <p className="muted">Đang tải báo cáo…</p> : null}
      {error ? <p className="error-text">{error}</p> : null}

      {view === 'annual' ? (
        <div className="empty-state-card">
          <h2>Báo cáo năm</h2>
          <p>
            Tổng hợp doanh thu theo tháng trong năm hiện tại sẽ hiển thị tại đây. Hiện dùng cùng bộ
            số liệu tổng quan theo kỳ đã chọn.
          </p>
        </div>
      ) : null}

      {report && view === 'summary' ? (
        <div className="report-grid">
          <ReportCard
            title="Doanh thu đặt xe"
            actions={
              <>
                <Link to="/rides" className="btn btn-ghost">
                  Mở danh sách chuyến
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    exportSection(
                      `doanh-thu-dat-xe.csv`,
                      ['Chỉ số', 'Giá trị'],
                      [
                        ['Số chuyến', String(report.ride.trips)],
                        ['Tổng cước gộp', String(report.ride.grossFaresMinor)],
                        ['Hoa hồng nền tảng', String(report.ride.platformCommissionMinor)],
                        ['Thu nhập tài xế', String(report.ride.driverEarningsMinor)],
                      ],
                    )
                  }
                >
                  Xuất CSV
                </button>
              </>
            }
          >
            <MetricRow label="Số chuyến" value={String(report.ride.trips)} />
            <MetricRow label="Tổng cước gộp" value={money(report.ride.grossFaresMinor)} />
            <MetricRow
              label="Hoa hồng nền tảng"
              value={money(report.ride.platformCommissionMinor)}
            />
            <MetricRow label="Thu nhập tài xế" value={money(report.ride.driverEarningsMinor)} />
          </ReportCard>

          <ReportCard
            title="Doanh thu đồ ăn"
            actions={
              <>
                <Link to="/food-orders" className="btn btn-ghost">
                  Mở đơn đồ ăn
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    exportSection(
                      `doanh-thu-do-an.csv`,
                      ['Chỉ số', 'Giá trị'],
                      [
                        ['Số đơn đã giao', String(report.food.ordersDelivered)],
                        ['Tiền món ăn', String(report.food.itemSubtotalMinor)],
                        ['Phí giao hàng', String(report.food.deliveryFeesMinor)],
                        ['Phí nền tảng', String(report.food.platformFeesMinor)],
                        ['Thuế', String(report.food.taxMinor)],
                        ['Tổng giá trị đơn', String(report.food.orderTotalsMinor)],
                      ],
                    )
                  }
                >
                  Xuất CSV
                </button>
              </>
            }
          >
            <MetricRow label="Số đơn đã giao" value={String(report.food.ordersDelivered)} />
            <MetricRow label="Tiền món ăn" value={money(report.food.itemSubtotalMinor)} />
            <MetricRow label="Phí giao hàng" value={money(report.food.deliveryFeesMinor)} />
            <MetricRow label="Phí nền tảng" value={money(report.food.platformFeesMinor)} />
            <MetricRow label="Thuế" value={money(report.food.taxMinor)} />
            <MetricRow label="Tổng giá trị đơn" value={money(report.food.orderTotalsMinor)} />
          </ReportCard>

          <ReportCard
            title="Quyết toán quán ăn"
            actions={
              <>
                <Link to="/finance/earnings?tab=restaurants" className="btn btn-ghost">
                  Mở thu nhập & chi trả
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    exportSection(
                      `quyet-toan-quan-an.csv`,
                      ['Chỉ số', 'Giá trị'],
                      [
                        ['Số đơn đã ghi nhận', String(report.restaurantSettlement.ordersCredited)],
                        ['Số quán ăn', String(report.restaurantSettlement.restaurantCount)],
                        [
                          'Tiền món đã ghi nhận',
                          String(report.restaurantSettlement.itemSubtotalCreditedMinor),
                        ],
                        [
                          'Hoa hồng giữ lại',
                          String(report.restaurantSettlement.commissionKeptMinor),
                        ],
                        [
                          'Số tiền nợ quán ăn',
                          String(report.restaurantSettlement.owedToRestaurantsMinor),
                        ],
                      ],
                    )
                  }
                >
                  Xuất CSV
                </button>
              </>
            }
          >
            <MetricRow
              label="Số đơn đã ghi nhận"
              value={String(report.restaurantSettlement.ordersCredited)}
            />
            <MetricRow
              label="Số quán ăn"
              value={String(report.restaurantSettlement.restaurantCount)}
            />
            <MetricRow
              label="Tiền món đã ghi nhận"
              value={money(report.restaurantSettlement.itemSubtotalCreditedMinor)}
            />
            <MetricRow
              label="Hoa hồng giữ lại"
              value={money(report.restaurantSettlement.commissionKeptMinor)}
            />
            <MetricRow
              label="Số tiền nợ quán ăn"
              value={money(report.restaurantSettlement.owedToRestaurantsMinor)}
            />
          </ReportCard>

          <ReportCard
            title="Thanh toán theo phương thức"
            actions={
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() =>
                  exportSection(
                    `thanh-toan-theo-phuong-thuc.csv`,
                    ['Phương thức', 'Số tiền', 'Số giao dịch'],
                    report.paymentsByMethod.map((p) => [
                      p.method,
                      String(p.amountMinor),
                      String(p.count),
                    ]),
                  )
                }
              >
                Xuất CSV
              </button>
            }
          >
            {report.paymentsByMethod.map((p) => (
              <MetricRow
                key={p.method}
                label={`${p.method} (${p.count} giao dịch)`}
                value={money(p.amountMinor)}
              />
            ))}
          </ReportCard>

          <ReportCard
            title="Tiền mặt tài xế"
            actions={
              <>
                <Link to="/rides" className="btn btn-ghost">
                  Mở chuyến tiền mặt
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    exportSection(
                      `tien-mat-tai-xe.csv`,
                      ['Chỉ số', 'Giá trị'],
                      [
                        ['Chuyến tiền mặt', String(report.driverCash.cashTrips)],
                        [
                          'Tiền mặt đã thu trên chuyến',
                          String(report.driverCash.cashCollectedOnTripsMinor),
                        ],
                        [
                          'Hoa hồng trừ từ ví tài xế',
                          String(report.driverCash.commissionFromWalletsMinor),
                        ],
                        [
                          'Đơn đồ ăn tiền mặt đã giao',
                          String(report.driverCash.cashFoodOrders),
                        ],
                        [
                          'Tiền mặt đã thu từ đơn đồ ăn',
                          String(report.driverCash.cashCollectedOnFoodMinor),
                        ],
                        [
                          'Tiền đối soát thu từ ví tài xế',
                          String(report.driverCash.remittanceFromWalletsMinor),
                        ],
                        [
                          'Tài xế có số dư âm hiện tại',
                          String(report.driverCash.driversBelowZero),
                        ],
                        [
                          'Tổng tài xế đang nợ hệ thống',
                          String(report.driverCash.owedByDriversMinor),
                        ],
                      ],
                    )
                  }
                >
                  Xuất CSV
                </button>
              </>
            }
          >
            <MetricRow label="Chuyến tiền mặt" value={String(report.driverCash.cashTrips)} />
            <MetricRow
              label="Tiền mặt đã thu trên chuyến"
              value={money(report.driverCash.cashCollectedOnTripsMinor)}
            />
            <MetricRow
              label="Hoa hồng trừ từ ví tài xế"
              value={money(report.driverCash.commissionFromWalletsMinor)}
            />
            <MetricRow
              label="Đơn đồ ăn tiền mặt đã giao"
              value={String(report.driverCash.cashFoodOrders)}
            />
            <MetricRow
              label="Tiền mặt đã thu từ đơn đồ ăn"
              value={money(report.driverCash.cashCollectedOnFoodMinor)}
            />
            <MetricRow
              label="Tiền đối soát thu từ ví tài xế"
              value={money(report.driverCash.remittanceFromWalletsMinor)}
            />
            <MetricRow
              label="Tài xế có số dư âm hiện tại"
              value={String(report.driverCash.driversBelowZero)}
            />
            <MetricRow
              label="Tổng tài xế đang nợ hệ thống"
              value={money(report.driverCash.owedByDriversMinor)}
            />
          </ReportCard>

          <ReportCard
            title="Công nợ ví"
            actions={
              <>
                <Link to="/finance/wallet-ledger" className="btn btn-ghost">
                  Mở sổ cái ví
                </Link>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() =>
                    exportSection(
                      `cong-no-vi.csv`,
                      ['Chỉ số', 'Giá trị'],
                      [
                        [
                          'Số dư đang giữ cho khách hàng',
                          String(report.walletLiability.heldForRidersMinor),
                        ],
                        [
                          'Khách hàng có số dư',
                          String(report.walletLiability.ridersWithBalance),
                        ],
                        [
                          'Số dư đang giữ cho tài xế',
                          String(report.walletLiability.heldForDriversMinor),
                        ],
                        [
                          'Tài xế có số dư',
                          String(report.walletLiability.driversWithBalance),
                        ],
                        ['Tổng tiền đang giữ', String(report.walletLiability.totalHeldMinor)],
                        [
                          'Tài xế đang nợ hệ thống',
                          String(report.walletLiability.owedByDriversMinor),
                        ],
                      ],
                    )
                  }
                >
                  Xuất CSV
                </button>
              </>
            }
          >
            <MetricRow
              label="Số dư đang giữ cho khách hàng"
              value={money(report.walletLiability.heldForRidersMinor)}
            />
            <MetricRow
              label="Khách hàng có số dư"
              value={String(report.walletLiability.ridersWithBalance)}
            />
            <MetricRow
              label="Số dư đang giữ cho tài xế"
              value={money(report.walletLiability.heldForDriversMinor)}
            />
            <MetricRow
              label="Tài xế có số dư"
              value={String(report.walletLiability.driversWithBalance)}
            />
            <MetricRow
              label="Tổng tiền đang giữ"
              value={money(report.walletLiability.totalHeldMinor)}
            />
            <MetricRow
              label="Tài xế đang nợ hệ thống"
              value={money(report.walletLiability.owedByDriversMinor)}
            />
          </ReportCard>
        </div>
      ) : null}
    </div>
  );
}

function ReportCard({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="report-card">
      <div className="report-card-head">
        <h2>{title}</h2>
        <div className="ops-actions">{actions}</div>
      </div>
      <div className="report-metrics">{children}</div>
    </section>
  );
}

function MetricRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="report-metric-row">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
