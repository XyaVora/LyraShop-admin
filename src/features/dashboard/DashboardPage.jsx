import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { adminApi } from "../../services/api/adminApi.js";
import ErrorAlert from "../../components/common/ErrorAlert.jsx";
import ExportCsvButton from "../../components/common/ExportCsvButton.jsx";
import ExportRevenueExcelButton from "./ExportRevenueExcelButton.jsx";
import SkeletonBlock from "../../components/common/SkeletonBlock.jsx";
import StatusBadge from "../../components/common/StatusBadge.jsx";
import { openOrderCount, orderPipeline, formatPercent } from "../../utils/dashboard.js";
import { chartPoints, percentageChange } from "../../utils/dashboardAnalytics.js";
import { reportRange, rangeError } from "../../utils/reportRange.js";
import { formatDateTime, formatMoney } from "../../utils/format.js";
import { ORDER_STATUS_LABEL, orderStatusClass } from "../../utils/status.js";

const revenueColumns = [
  { header: "Ngày thanh toán", value: (row) => row.date },
  { header: "Doanh thu trước hoàn tiền (VND)", value: (row) => row.grossPaidTotal },
  { header: "Tiền đã hoàn (VND)", value: (row) => row.refundedTotal },
  { header: "Doanh thu thuần (VND)", value: (row) => row.paidTotal }
];

function trendMeta(change) {
  if (change == null) {
    return { Icon: Minus, label: "Chưa đủ dữ liệu so sánh", className: "is-neutral" };
  }
  const positive = change >= 0;
  return {
    Icon: positive ? TrendingUp : TrendingDown,
    label: `${positive ? "+" : ""}${formatPercent(change)} so với kỳ liền trước`,
    className: positive ? "is-positive" : "is-negative"
  };
}

function shortDate(date) {
  return new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" })
    .format(new Date(`${date}T12:00:00+07:00`));
}

function numberOrNaN(value) {
  return value == null ? Number.NaN : Number(value);
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const [range, setRange] = useState(() => reportRange());
  const [draft, setDraft] = useState(range);
  const [validation, setValidation] = useState("");
  const query = useQuery({ queryKey: ["admin", "dashboard", range.from, range.to], queryFn: () => adminApi.dashboard(range) });
  const ordersQuery = useQuery({ queryKey: ["admin", "orders", "latest"],
    queryFn: () => adminApi.listOrdersPage({ page: 0, size: 3, sort: "createdAt", direction: "desc" }) });
  const data = query.data;
  const summary = data?.summary;
  const revenueRows = query.isSuccess && summary && data.series?.length
    ? [...data.series, { ...summary, date: "Tổng cộng" }]
    : [];
  const revenueFilename = `bao-cao-doanh-thu_${range.from}_${range.to}`;
  const previous = data?.previous;
  const recentOrders = ordersQuery.data?.content || [];
  const pipeline = data ? orderPipeline(data.orders) : [];
  const maxSold = Math.max(...(data?.bestSellers || []).map((row) => row.quantitySold || 1), 1);
  const points = chartPoints((data?.series || []).map((row) => ({ date: row.date, revenue: Number(row.paidTotal) })));
  const linePath = points.map((point, index) => `${index ? "L" : "M"} ${45 + point.x} ${20 + point.y}`).join(" ");
  const areaPath = points.length > 1 ? `${linePath} L 525 180 L 45 180 Z` : "";
  const seriesMax = Math.max(...points.map((item) => item.revenue), 0);
  const dateTicks = [...new Set([0, 0.25, 0.5, 0.75, 1].map((fraction) => Math.round((points.length - 1) * fraction)))].filter((index) => points[index]);
  const today = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Ho_Chi_Minh"
  }).format(new Date());
  const cards = [
    { label: "Doanh thu thuần", value: formatMoney(summary?.paidTotal), change: percentageChange(numberOrNaN(summary?.paidTotal), numberOrNaN(previous?.paidTotal)) },
    { label: "Đơn đã thanh toán", value: Number(summary?.paidOrderCount || 0).toLocaleString("vi-VN"), change: percentageChange(numberOrNaN(summary?.paidOrderCount), numberOrNaN(previous?.paidOrderCount)) },
    { label: "Giá trị thuần / đơn", value: formatMoney(summary?.averagePaidOrder), change: percentageChange(numberOrNaN(summary?.averagePaidOrder), numberOrNaN(previous?.averagePaidOrder)) },
    { label: "Tỷ lệ giao thành công", value: formatPercent(numberOrNaN(summary?.completionRate)), change: percentageChange(numberOrNaN(summary?.completionRate), numberOrNaN(previous?.completionRate)) }
  ];

  return (
    <div>
      <div className="cozy-welcome-header">
        <h1 className="cozy-welcome-title">Tổng quan</h1>
        <p className="cozy-welcome-sub">Chào mừng trở lại, Quản trị viên • {today.charAt(0).toUpperCase() + today.slice(1)}</p>
      </div>
      <form className="card card-body mb-3" noValidate onSubmit={(event) => {
        event.preventDefault(); const error = rangeError(draft); setValidation(error); if (!error) setRange({ ...draft });
      }}>
        <div className="d-flex flex-wrap align-items-end gap-3">
          <div><label htmlFor="report-from" className="form-label small">Từ ngày</label><input id="report-from" className="form-control form-control-sm" type="date" min="1970-01-01" max="9999-12-30"
            value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} /></div>
          <div><label htmlFor="report-to" className="form-label small">Đến ngày</label><input id="report-to" className="form-control form-control-sm" type="date" min="1970-01-01" max="9999-12-30"
            value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} /></div>
          <button type="submit" className="btn btn-lyra btn-sm">Áp dụng</button>
          {[7,30,90].map((days) => <button key={days} type="button" className="btn btn-outline-secondary btn-sm" onClick={() => {
            const selected = reportRange(days); setDraft(selected); setRange(selected); setValidation("");
          }}>{days} ngày</button>)}
          <ExportCsvButton
            label="Xuất báo cáo doanh thu (CSV)"
            filename={`${revenueFilename}.csv`}
            columns={revenueColumns}
            rows={revenueRows}
          />
          <ExportRevenueExcelButton
            filename={`${revenueFilename}.xlsx`}
            columns={revenueColumns}
            rows={revenueRows}
          />
        </div>
        {validation && <div role="alert" className="text-danger small mt-2">{validation}</div>}
        <p className="small text-secondary mb-0 mt-2">Đang xem {range.from} đến {range.to} (giờ Việt Nam). Đơn theo ngày đặt; tiền và bán chạy theo ngày thanh toán. Hoàn tiền cập nhật lại kỳ thanh toán của đơn.</p>
      </form>
      {query.isError && <ErrorAlert error={query.error} />}
      {ordersQuery.isError && <ErrorAlert error={ordersQuery.error} />}

      {query.isLoading || ordersQuery.isLoading ? <SkeletonBlock rows={6} /> : data ? (
        <>
          <div className="cozy-stats-row">
            {cards.map((card) => {
              const trend = trendMeta(card.change);
              const TrendIcon = trend.Icon;
              return (
                <div className="cozy-metric-card" key={card.label}>
                  <div><div className="cozy-metric-label">{card.label}</div><div className="cozy-metric-value">{card.value}</div></div>
                  <div className={`cozy-metric-trend ${trend.className}`}><TrendIcon size={14} /><span>{trend.label}</span></div>
                </div>
              );
            })}
          </div>
          <p className="small text-secondary">Tổng tiền đơn đã thanh toán: {formatMoney(summary?.grossPaidTotal)} · Hoàn tiền đã ghi nhận: {formatMoney(summary?.refundedTotal)}.
            Doanh thu thuần gồm phí ship và gói quà; đơn đã hủy hoặc đã hoàn về shop được loại khỏi tiền báo cáo.</p>

          <div className="cozy-main-grid">
            <div className="cozy-card d-flex flex-column">
              <div className="d-flex justify-content-between align-items-start mb-3">
                <div><h2 className="cozy-section-title">Xu hướng doanh thu</h2><p className="admin-page-sub mb-0">Doanh thu thuần theo ngày thanh toán trong khoảng đã chọn.</p></div>
                <span className="cozy-chart-legend"><i /> Doanh thu</span>
              </div>
              <div className="cozy-chart-wrap">
                <svg viewBox="0 0 550 215" aria-label="Biểu đồ doanh thu theo ngày">
                  <defs><linearGradient id="lyraWarmGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--warm)" stopOpacity="0.42" /><stop offset="100%" stopColor="var(--warm)" stopOpacity="0" /></linearGradient></defs>
                  {[20, 100, 180].map((y) => <line key={y} x1="45" y1={y} x2="525" y2={y} className="cozy-chart-grid" />)}
                  <text x="39" y="24" className="cozy-chart-label" textAnchor="end">{formatMoney(seriesMax)}</text>
                  <text x="39" y="104" className="cozy-chart-label" textAnchor="end">{formatMoney(seriesMax / 2)}</text>
                  <text x="39" y="184" className="cozy-chart-label" textAnchor="end">0 ₫</text>
                  {areaPath && <path d={areaPath} fill="url(#lyraWarmGrad)" />}
                  {linePath && <path d={linePath} className="cozy-chart-line" />}
                  {points.length === 1 && <circle cx={45 + points[0].x} cy={20 + points[0].y} r="4" fill="var(--warm)" />}
                  {dateTicks.map((index) => <text key={index} x={45 + points[index].x} y="207" className="cozy-chart-label" textAnchor="middle">{shortDate(points[index].date)}</text>)}
                </svg>
              </div>
            </div>

            <div className="cozy-right-stack">
              <div className="cozy-card">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h3 className="cozy-section-title">Đơn mới nhất · mọi thời điểm</h3>
                  <button type="button" className="btn btn-link p-0 text-decoration-none d-flex align-items-center gap-1" onClick={() => navigate("/orders")}>Xem tất cả <ArrowRight size={13} /></button>
                </div>
                {recentOrders.length === 0 ? <p className="admin-page-sub mb-0">Chưa có đơn hàng.</p> : <div className="d-flex flex-column gap-2">{recentOrders.map((order) => (
                  <button key={order.id} type="button" className="cozy-list-button" onClick={() => navigate(`/orders/${order.id}`)}>
                    <span className="d-flex align-items-center gap-2"><StatusBadge className={orderStatusClass(order.status)} label={ORDER_STATUS_LABEL[order.status] || order.status} /><span className="text-start"><strong>#{order.id.slice(0, 8).toUpperCase()}</strong><small>{order.shippingPhone || "Khách mua hàng"}</small></span></span>
                    <span className="text-end"><strong>{formatMoney(order.totalAmount)}</strong><small>{formatDateTime(order.createdAt)}</small></span>
                  </button>
                ))}</div>}
              </div>

              <div className="cozy-card">
                <h3 className="cozy-section-title mb-3">Sản phẩm bán chạy</h3>
                <p className="small text-secondary">Số lượng bán ròng đã trừ hàng kho nhận lại. Tiền hàng sau giảm giá, Xu và hoàn tiền; không gồm phí ship/gói quà.</p>
                {(data.bestSellers || []).length === 0 ? <p className="admin-page-sub mb-0">Chưa có dữ liệu bán hàng.</p> : <div className="d-flex flex-column gap-3">{data.bestSellers.slice(0, 4).map((row) => (
                  <button key={row.productId} type="button" className="cozy-product-button" onClick={() => navigate(`/products/${row.productId}`)}>
                    <span className="d-flex justify-content-between gap-2"><strong>{row.productName} <small>• Bán ròng {row.quantitySold}</small></strong><span>{formatMoney(row.revenue)}</span></span>
                    <span className="cozy-progress-track"><span className="cozy-progress-fill" style={{ width: `${Math.round((row.quantitySold / maxSold) * 100)}%` }} /></span>
                  </button>
                ))}</div>}
              </div>
            </div>
          </div>

          <div className="cozy-card">
            <div className="d-flex justify-content-between align-items-center mb-3"><h2 className="cozy-section-title">Luồng trạng thái đơn hàng</h2><span className="admin-page-sub">Tổng {data.orders?.total ?? 0} đơn • {openOrderCount(data.orders)} đơn đang mở</span></div>
            <div className="row g-3">{pipeline.map((item) => <div className="col-md-6 col-xl-4" key={item.key}><div className="d-flex justify-content-between align-items-center mb-1"><StatusBadge className={orderStatusClass(item.key.replace(/([a-z])([A-Z])/g, "$1_$2").toUpperCase())} label={item.label} /><span className="small text-secondary">{item.count} đơn · {formatPercent(item.share)}</span></div><div className="cozy-progress-track"><div className="cozy-progress-fill" style={{ width: `${Math.round(item.share * 100)}%` }} /></div></div>)}</div>
          </div>
        </>
      ) : null}
    </div>
  );
}
