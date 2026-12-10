import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import LoginPage from "./auth/LoginPage.jsx";
import ProductCreatePage from "./products/ProductCreatePage.jsx";
import { login } from "../services/api/authApi.js";
import { adminApi } from "../services/api/adminApi.js";
import { useAuthStore } from "../store/authStore.js";

vi.mock("../services/api/authApi.js", () => ({ login: vi.fn() }));
vi.mock("../services/api/adminApi.js", () => ({
  adminApi: { listCategories: vi.fn(), createProduct: vi.fn() }
}));

beforeEach(() => {
  useAuthStore.getState().clear();
  adminApi.listCategories.mockResolvedValue([{ id: 7, name: "Áo", active: true }]);
  adminApi.createProduct.mockResolvedValue({ id: "created-product" });
  login.mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  useAuthStore.getState().clear();
});

function renderForm(element, route) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={route} element={element} />
          <Route path="/products/created-product" element={<p>Created product destination</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("forms with upgraded Zod/resolver and router", () => {
  it("keeps Vietnamese login errors and submits corrected credentials", async () => {
    renderForm(<LoginPage />, "/login");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "invalid-email" } });
    fireEvent.submit(screen.getByRole("button", { name: "Đăng nhập", exact: true }).closest("form"));
    expect(await screen.findByText("Email không hợp lệ")).toBeTruthy();
    expect(await screen.findByText("Mật khẩu bắt buộc")).toBeTruthy();
    expect(login).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "admin@example.test" } });
    fireEvent.change(screen.getByLabelText("Mật khẩu"), { target: { value: "ValidPassword123!" } });
    fireEvent.submit(screen.getByRole("button", { name: "Đăng nhập", exact: true }).closest("form"));
    await waitFor(() => expect(login).toHaveBeenCalledWith({ email: "admin@example.test", password: "ValidPassword123!" }));
  });

  it("rejects negative prices/missing category, then coerces form numbers and navigates after save", async () => {
    renderForm(<ProductCreatePage />, "/products/new");
    await screen.findByRole("option", { name: "Áo", exact: true });
    fireEvent.change(screen.getByLabelText("Tên"), { target: { value: "  Áo kiểm thử  " } });
    fireEvent.change(screen.getByLabelText("Slug"), { target: { value: "ao-kiem-thu" } });
    fireEvent.change(screen.getByLabelText("Giá cơ bản"), { target: { value: "-1" } });
    const form = screen.getByRole("button", { name: "Lưu sản phẩm" }).closest("form");
    await act(async () => { fireEvent.submit(form); });
    expect(adminApi.createProduct).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Giá cơ bản"), { target: { value: "155000" } });
    await act(async () => { fireEvent.submit(form); });
    expect(adminApi.createProduct).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Danh mục"), { target: { value: "7" } });
    fireEvent.submit(form);
    await waitFor(() => expect(adminApi.createProduct).toHaveBeenCalledTimes(1));
    expect(adminApi.createProduct.mock.calls[0][0]).toEqual({
      name: "Áo kiểm thử", slug: "ao-kiem-thu", description: "", basePrice: 155000, categoryId: 7
    });
    expect(await screen.findByText("Created product destination")).toBeTruthy();
  });
});
