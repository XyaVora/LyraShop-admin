import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import DashboardPage from "./DashboardPage.jsx";
import { adminApi } from "../../services/api/adminApi.js";
import { reportRange } from "../../utils/reportRange.js";
import { formatMoney } from "../../utils/format.js";

vi.mock("../../services/api/adminApi.js", () => ({ adminApi: {
  dashboard: vi.fn(), listOrdersPage: vi.fn(), listOrders: vi.fn()
} }));
const summary = { paidTotal: 240000, grossPaidTotal: 280000, refundedTotal: 40000,
  paidOrderCount: 2, averagePaidOrder: 120000, completionRate: 0.5, totalOrders: 4 };
const report = { summary, previous: { ...summary, paidTotal: 120000 },
  orders: { total: 4, delivered: 2, deliveryFailed: 1, returningToShop: 1 },
  bestSellers: [{ productId: "product-1", productName: "Áo Lyra", quantitySold: 1, revenue: 120000 }],
  series: [{ date: "2026-11-30", paidTotal: 240000 }] };

afterEach(() => { cleanup(); vi.resetAllMocks(); });
function renderPage(data = report) {
  adminApi.dashboard.mockResolvedValue(data);
  adminApi.listOrdersPage.mockResolvedValue({ content: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>);
}
const metric = (name) => screen.getByText(name).closest(".cozy-metric-card");

describe("dashboard reports", () => {
  it("uses server net totals and net sold quantities and fetches only three latest orders", async () => {
    renderPage();
    await screen.findByText("Doanh thu thuần");
    expect(adminApi.dashboard).toHaveBeenCalledWith(reportRange());
    expect(adminApi.listOrdersPage).toHaveBeenCalledWith({ page: 0, size: 3, sort: "createdAt", direction: "desc" });
    expect(adminApi.listOrders).not.toHaveBeenCalled();
    expect(metric("Doanh thu thuần").textContent).toContain(formatMoney(240000));
    expect(metric("Doanh thu thuần").textContent).toContain("+100%");
    expect(metric("Giá trị thuần / đơn").textContent).toContain(formatMoney(120000));
    expect(metric("Tỷ lệ giao thành công").textContent).toContain("50%");
    expect(screen.getByText(/Tổng tiền đơn đã thanh toán:/).textContent).toContain(formatMoney(280000));
    expect(screen.getByText(/Tổng tiền đơn đã thanh toán:/).textContent).toContain(formatMoney(40000));
    expect(screen.getByText(/Bán ròng 1/)).toBeTruthy();
    expect(screen.getByText("Đơn mới nhất · mọi thời điểm")).toBeTruthy();
    expect(screen.getByText(/^30[/-]11$/)).toBeTruthy();
    expect(screen.getByLabelText("Biểu đồ doanh thu theo ngày").innerHTML).not.toMatch(/NaN|Infinity/);
  });

  it("applies custom dates and quick ranges and blocks invalid input before calling the API", async () => {
    renderPage();
    await screen.findByText("Doanh thu thuần");
    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: "2026-11-20" } });
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-19" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    expect(screen.getByRole("alert").textContent).toContain("ngày kết thúc không trước ngày bắt đầu");
    expect(adminApi.dashboard).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-20" } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    await waitFor(() => expect(adminApi.dashboard).toHaveBeenCalledWith({ from: "2026-11-20", to: "2026-11-20" }));
    fireEvent.click(screen.getByRole("button", { name: "7 ngày" }));
    await waitFor(() => expect(adminApi.dashboard).toHaveBeenCalledWith(reportRange(7)));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps undefined averages and completion rates blank for periods with no orders", async () => {
    renderPage({ ...report, summary: { ...summary, paidTotal: 0, paidOrderCount: 0,
      averagePaidOrder: null, completionRate: null, totalOrders: 0 },
      orders: { total: 0 }, bestSellers: [], series: [] });
    await screen.findByText("Doanh thu thuần");
    for (const name of ["Giá trị thuần / đơn", "Tỷ lệ giao thành công"]) {
      expect(metric(name).querySelector(".cozy-metric-value").textContent).toBe("-");
      expect(metric(name).textContent).toContain("Chưa đủ dữ liệu so sánh");
    }
    expect(screen.getByText("Chưa có dữ liệu bán hàng.")).toBeTruthy();
    expect(screen.getByLabelText("Biểu đồ doanh thu theo ngày").innerHTML).not.toMatch(/NaN|Infinity/);
  });
});
