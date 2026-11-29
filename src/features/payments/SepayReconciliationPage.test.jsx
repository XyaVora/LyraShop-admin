import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import SepayReconciliationPage from "./SepayReconciliationPage.jsx";
import { adminApi } from "../../services/api/adminApi.js";

vi.mock("../../services/api/adminApi.js", () => ({ adminApi: {
  listSepayReconciliation: vi.fn(), listSepayResolutions: vi.fn(), resolveSepay: vi.fn(), getOrder: vi.fn()
} }));
const id = "9223372036854775806";
const orderId = "11111111-1111-1111-1111-111111111111";
const row = { source: "WEBHOOK", transactionId: id, orderId, amount: 130000,
  reason: "AMOUNT_MISMATCH", accountNumber: "1017588888", receivedAt: "2026-11-29T01:00:00Z" };
const noteLabel = /Lý do xử lý/;

afterEach(() => { cleanup(); vi.resetAllMocks(); });
function renderPage(rows = [row]) {
  adminApi.listSepayReconciliation.mockResolvedValue(rows);
  adminApi.listSepayResolutions.mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><SepayReconciliationPage /></MemoryRouter></QueryClientProvider>);
}
async function openForm(rows) {
  renderPage(rows);
  fireEvent.click(await screen.findByRole("button", { name: `Xử lý giao dịch ${id}` }));
}

describe("SePay reconciliation", () => {
  it("retains all digits of a large webhook ID and requires a note", async () => {
    await openForm();
    expect(screen.getAllByText(id).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    expect(await screen.findByText("Vui lòng nhập lý do xử lý.")).toBeTruthy();
    expect(adminApi.resolveSepay).not.toHaveBeenCalled();
  });

  it("requires a bank reference for an external refund", async () => {
    await openForm();
    fireEvent.change(screen.getByLabelText("Kết quả xử lý"), { target: { value: "REFUND_RECORDED" } });
    fireEvent.change(screen.getByLabelText(noteLabel), { target: { value: "Đã hoàn tiền" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    expect(await screen.findByText("Vui lòng nhập mã giao dịch hoàn tiền từ ngân hàng.")).toBeTruthy();
    expect(adminApi.resolveSepay).not.toHaveBeenCalled();
  });

  it("saves only after confirmation and retains the exact transaction identifier", async () => {
    adminApi.resolveSepay.mockResolvedValue({ action: "DISMISS" });
    await openForm();
    fireEvent.change(screen.getByLabelText(noteLabel), { target: { value: "Đã đối chiếu, giao dịch trùng" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    expect(adminApi.resolveSepay).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lưu" }));
    await waitFor(() => expect(adminApi.resolveSepay).toHaveBeenCalledWith("WEBHOOK", id,
      expect.objectContaining({ action: "DISMISS", note: "Đã đối chiếu, giao dịch trùng" })));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("blocks payment confirmation when the amount does not match the order", async () => {
    adminApi.getOrder.mockResolvedValue({ id: orderId, paymentMethod: "SEPAY", status: "PENDING",
      paymentStatus: "UNPAID", totalAmount: 140000, sepay: { accountNumber: "1017588888" } });
    await openForm();
    fireEvent.change(screen.getByLabelText("Kết quả xử lý"), { target: { value: "CONFIRM_PAYMENT" } });
    fireEvent.change(screen.getByLabelText(noteLabel), { target: { value: "Đã kiểm tra" } });
    await screen.findByText("Số tiền phải nhận:", { exact: false });
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    expect(await screen.findByText("Số tiền hoặc tài khoản nhận không khớp với đơn hàng.")).toBeTruthy();
    expect(adminApi.resolveSepay).not.toHaveBeenCalled();
  });

  it("can match an unknown code to a verified unpaid SePay order", async () => {
    adminApi.getOrder.mockResolvedValue({ id: orderId, paymentMethod: "SEPAY", status: "PENDING",
      paymentStatus: "UNPAID", totalAmount: 130000, sepay: { accountNumber: "1017588888" } });
    adminApi.resolveSepay.mockResolvedValue({ action: "CONFIRM_PAYMENT", orderId });
    await openForm([{ ...row, orderId: null, reason: "UNKNOWN_CODE" }]);
    fireEvent.change(screen.getByLabelText("Kết quả xử lý"), { target: { value: "CONFIRM_PAYMENT" } });
    fireEvent.change(screen.getByLabelText("Mã đơn hàng đầy đủ"), { target: { value: orderId } });
    fireEvent.change(screen.getByLabelText(noteLabel), { target: { value: "Đúng khách hàng và tiền vào" } });
    await screen.findByText("Số tiền phải nhận:", { exact: false });
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lưu" }));
    await waitFor(() => expect(adminApi.resolveSepay).toHaveBeenCalledWith("WEBHOOK", id,
      expect.objectContaining({ action: "CONFIRM_PAYMENT", orderId })));
  });

  it("shows immutable resolution history", async () => {
    renderPage();
    adminApi.listSepayResolutions.mockResolvedValue([{ source: "API", transactionId: "api-1",
      action: "REFUND_RECORDED", orderId, note: "Đã hoàn theo yêu cầu", reference: "BANK-REF-001",
      resolvedBy: "admin-1", resolvedAt: "2026-11-29T02:00:00Z" }]);
    fireEvent.click(screen.getByRole("button", { name: "Đã xử lý" }));
    expect(await screen.findByText("Đã hoàn theo yêu cầu")).toBeTruthy();
    expect(screen.getByText("Mã ngân hàng: BANK-REF-001")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Xử lý giao dịch/ })).toBeNull();
  });

  it("preserves form input and explains a concurrent conflict", async () => {
    adminApi.resolveSepay.mockRejectedValue({ response: { status: 409 } });
    await openForm();
    fireEvent.change(screen.getByLabelText(noteLabel), { target: { value: "Đã kiểm tra" } });
    fireEvent.click(screen.getByRole("button", { name: "Lưu kết quả" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận lưu" }));
    expect(await screen.findByText(/Giao dịch hoặc đơn hàng đã thay đổi/)).toBeTruthy();
    expect(screen.getByLabelText(noteLabel).value).toBe("Đã kiểm tra");
  });
});
