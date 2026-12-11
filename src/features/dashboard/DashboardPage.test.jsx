import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import DashboardPage from "./DashboardPage.jsx";
import { adminApi } from "../../services/api/adminApi.js";
import { reportRange } from "../../utils/reportRange.js";
import { formatMoney } from "../../utils/format.js";
import { downloadCsv } from "../../utils/csv.js";
import { downloadRevenueExcel } from "./revenueExcel.js";

vi.mock("../../services/api/adminApi.js", () => ({ adminApi: {
  dashboard: vi.fn(), listOrdersPage: vi.fn(), listOrders: vi.fn()
} }));
vi.mock("../../utils/csv.js", async (importOriginal) => ({
  ...await importOriginal(),
  downloadCsv: vi.fn()
}));

vi.mock("./revenueExcel.js", () => ({ downloadRevenueExcel: vi.fn() }));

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

  it("exports daily amounts and the summary for the loaded period, including zero days", async () => {
    const from = "2026-11-20";
    const to = "2026-11-21";
    let resolveReport;
    const pendingReport = new Promise((resolve) => { resolveReport = resolve; });
    adminApi.dashboard.mockResolvedValueOnce(report).mockReturnValueOnce(pendingReport);
    renderPage();
    await screen.findByText("Doanh thu thuần");

    fireEvent.change(screen.getByLabelText("Từ ngày"), { target: { value: from } });
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Áp dụng" }));
    const exportButton = screen.getByRole("button", { name: "Xuất báo cáo doanh thu (CSV)" });
    const excelButton = screen.getByRole("button", { name: "Xuất Excel (.xlsx)" });
    expect(exportButton.disabled).toBe(true);
    expect(excelButton.disabled).toBe(true);
    fireEvent.click(exportButton);
    fireEvent.click(excelButton);
    expect(downloadCsv).not.toHaveBeenCalled();
    expect(downloadRevenueExcel).not.toHaveBeenCalled();
    await waitFor(() => expect(adminApi.dashboard).toHaveBeenLastCalledWith({ from, to }));

    resolveReport({ ...report,
      summary: { ...summary, grossPaidTotal: 280000.5, paidTotal: 240000.5 },
      series: [
        { date: from, grossPaidTotal: 280000.5, refundedTotal: 40000, paidTotal: 240000.5 },
        { date: to, grossPaidTotal: 0, refundedTotal: 0, paidTotal: 0 }
      ]
    });
    await waitFor(() => expect(exportButton.disabled).toBe(false));
    fireEvent.change(screen.getByLabelText("Đến ngày"), { target: { value: "2026-11-30" } });
    fireEvent.click(exportButton);

    expect(downloadCsv).toHaveBeenCalledExactlyOnceWith(
      "bao-cao-doanh-thu_2026-11-20_2026-11-21.csv",
      [
        "Ngày thanh toán,Doanh thu trước hoàn tiền (VND),Tiền đã hoàn (VND),Doanh thu thuần (VND)",
        "2026-11-20,280000.5,40000,240000.5",
        "2026-11-21,0,0,0",
        "Tổng cộng,280000.5,40000,240000.5"
      ].join("\n")
    );
    downloadRevenueExcel.mockRejectedValueOnce(new Error("Download failed")).mockResolvedValueOnce(undefined);
    fireEvent.click(excelButton);
    expect((await screen.findByRole("alert")).textContent).toContain("Không thể xuất báo cáo Excel");
    fireEvent.click(excelButton);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(downloadRevenueExcel).toHaveBeenCalledTimes(2);
    expect(downloadRevenueExcel).toHaveBeenLastCalledWith(
      "bao-cao-doanh-thu_2026-11-20_2026-11-21.xlsx", expect.any(Array), [
        { date: from, grossPaidTotal: 280000.5, refundedTotal: 40000, paidTotal: 240000.5 },
        { date: to, grossPaidTotal: 0, refundedTotal: 0, paidTotal: 0 },
        { ...summary, date: "Tổng cộng", grossPaidTotal: 280000.5, paidTotal: 240000.5 }
      ]
    );
    expect(adminApi.dashboard).toHaveBeenCalledTimes(2);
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
