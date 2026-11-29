import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import DeliveryActions from "./DeliveryActions.jsx";
import { adminApi } from "../../services/api/adminApi.js";
import { useAuthStore } from "../../store/authStore.js";

vi.mock("../../services/api/adminApi.js", () => ({ adminApi: { deliveryAction: vi.fn() } }));
const id = "11111111-1111-1111-1111-111111111111";
const base = { id, deliveryFailureCount: 1, deliveryFailureReason: "Khách vắng nhà" };
beforeEach(() => useAuthStore.setState({ role: "ADMIN" }));
afterEach(() => { cleanup(); vi.resetAllMocks(); useAuthStore.setState({ role: null }); });
function renderAction(status, extra = {}) {
  const updated = vi.fn();
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><DeliveryActions order={{ ...base, status, ...extra }} onUpdated={updated} /></QueryClientProvider>);
  return updated;
}

describe("delivery exception controls", () => {
  it("requires a reason before reporting failure", () => {
    renderAction("SHIPPING");
    fireEvent.click(screen.getByRole("button", { name: "Báo giao thất bại" }));
    expect(screen.getByText("Vui lòng nhập lý do hoặc ghi chú xác nhận.")).toBeTruthy();
    expect(adminApi.deliveryAction).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Xác nhận kho đã nhận hàng hoàn" })).toBeNull();
  });

  it("allows retry only through an explicit confirmed action", async () => {
    adminApi.deliveryAction.mockResolvedValue({ ...base, status: "SHIPPING" });
    const updated = renderAction("DELIVERY_FAILED");
    fireEvent.change(screen.getByLabelText("Lý do / ghi chú xử lý giao hàng"), { target: { value: " Đã hẹn lại khách " } });
    fireEvent.click(screen.getByRole("button", { name: "Giao lại" }));
    expect(adminApi.deliveryAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận cập nhật" }));
    await waitFor(() => expect(adminApi.deliveryAction).toHaveBeenCalledWith(id, "retry", "Đã hẹn lại khách"));
    await waitFor(() => expect(updated).toHaveBeenCalledWith(expect.objectContaining({ status: "SHIPPING" })));
  });

  it("warehouse receipt requires confirmation and cannot be replaced by a retry", async () => {
    adminApi.deliveryAction.mockResolvedValue({ ...base, status: "RETURNED_TO_SHOP" });
    renderAction("RETURNING_TO_SHOP");
    expect(screen.queryByRole("button", { name: "Giao lại" })).toBeNull();
    fireEvent.change(screen.getByLabelText("Lý do / ghi chú xử lý giao hàng"), { target: { value: "Đã kiểm đếm đủ hàng" } });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận kho đã nhận hàng hoàn" }));
    expect(screen.getByRole("dialog").textContent).toContain("Chỉ tiếp tục khi kho đã nhận đủ hàng hoàn");
    expect(adminApi.deliveryAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận cập nhật" }));
    await waitFor(() => expect(adminApi.deliveryAction).toHaveBeenCalledWith(id, "receive-return", "Đã kiểm đếm đủ hàng"));
  });

  it("shows a separate refund obligation after a paid shipment comes back", () => {
    renderAction("RETURNED_TO_SHOP", { paymentStatus: "PAID", returnedToShopAt: "2026-11-29T00:00:00Z" });
    expect(screen.getByText(/Cần ghi nhận hoàn tiền/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Xác nhận kho đã nhận hàng hoàn" })).toBeNull();
  });

  it("does not give support accounts warehouse mutation controls", () => {
    useAuthStore.setState({ role: "SUPPORT" });
    renderAction("RETURNING_TO_SHOP");
    expect(screen.queryByRole("button", { name: "Xác nhận kho đã nhận hàng hoàn" })).toBeNull();
    expect(screen.getByText(/Khách vắng nhà/)).toBeTruthy();
  });

  it("keeps the note after a concurrent status conflict", async () => {
    adminApi.deliveryAction.mockRejectedValue({ response: { status: 409 } });
    renderAction("DELIVERY_FAILED");
    fireEvent.change(screen.getByLabelText("Lý do / ghi chú xử lý giao hàng"), { target: { value: "Khách đã hẹn lại" } });
    fireEvent.click(screen.getByRole("button", { name: "Giao lại" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận cập nhật" }));
    expect(await screen.findByText(/Trạng thái đơn đã thay đổi/)).toBeTruthy();
    expect(screen.getByLabelText("Lý do / ghi chú xử lý giao hàng").value).toBe("Khách đã hẹn lại");
  });
});
