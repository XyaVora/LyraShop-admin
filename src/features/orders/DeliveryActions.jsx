import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { adminApi } from "../../services/api/adminApi.js";
import { useAuthStore } from "../../store/authStore.js";
import { useToastStore } from "../../store/toastStore.js";
import { formatDateTime } from "../../utils/format.js";
import ConfirmModal from "../../components/common/ConfirmModal.jsx";
import ErrorAlert from "../../components/common/ErrorAlert.jsx";

const ACTIONS = {
  SHIPPING: [{ key: "fail", label: "Báo giao thất bại" }],
  DELIVERY_FAILED: [{ key: "retry", label: "Giao lại" }, { key: "return-to-shop", label: "Bắt đầu hoàn về shop" }],
  RETURNING_TO_SHOP: [{ key: "receive-return", label: "Xác nhận kho đã nhận hàng hoàn" }]
};

export default function DeliveryActions({ order, onUpdated }) {
  const role = useAuthStore((state) => state.role);
  const push = useToastStore((state) => state.push);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(null);
  const mutation = useMutation({
    mutationFn: ({ action, note }) => adminApi.deliveryAction(order.id, action, note),
    onSuccess: (updated) => {
      setPending(null); setReason(""); setError("");
      onUpdated(updated);
      push("Đã cập nhật xử lý giao hàng");
    },
    onError: () => setPending(null)
  });
  const choices = ACTIONS[order.status] || [];
  if (!choices.length && !order.deliveryFailureCount) return null;
  function choose(action) {
    if (!reason.trim()) { setError("Vui lòng nhập lý do hoặc ghi chú xác nhận."); return; }
    setError(""); mutation.reset();
    setPending({ action: action.key, note: reason.trim(), label: action.label });
  }
  return <section className="card card-body mb-3" aria-labelledby="delivery-title">
    <h2 id="delivery-title" className="h6">Xử lý giao hàng</h2>
    {order.deliveryFailureCount > 0 && <div className="small mb-2">
      <div>Giao thất bại {order.deliveryFailureCount} lần. Lần gần nhất: {order.deliveryFailureReason}</div>
      <div className="text-secondary">{formatDateTime(order.deliveryFailedAt)}</div>
    </div>}
    {order.returnToShopReason && <div className="small mb-2">Lý do hoàn về: {order.returnToShopReason}</div>}
    {order.status === "DELIVERY_FAILED" && <p className="small text-secondary">Hàng vẫn do đơn vị vận chuyển giữ. Chọn giao lại hoặc bắt đầu hoàn về shop; tồn kho chưa được hoàn.</p>}
    {order.status === "RETURNING_TO_SHOP" && <p className="small text-secondary">Chỉ xác nhận sau khi kho nhận và kiểm đếm đầy đủ hàng. Thao tác này sẽ hoàn tồn, lượt voucher và Xu đã dùng.</p>}
    {order.status === "RETURNED_TO_SHOP" && <div className="alert alert-info small mb-0">
      Kho đã nhận hàng hoàn lúc {formatDateTime(order.returnedToShopAt)}.
      {order.paymentStatus === "PAID" ? " Cần ghi nhận hoàn tiền qua biểu mẫu hoàn tiền của đơn sau khi đã chuyển thực tế."
        : order.paymentStatus === "REFUNDED" ? " Khoản hoàn tiền đã được ghi nhận." : " Đơn chưa thu tiền của khách."}
    </div>}
    {choices.length > 0 && ["ADMIN", "ORDER_MANAGER"].includes(role) && <>
      <label htmlFor="delivery-reason" className="form-label small">Lý do / ghi chú xử lý giao hàng</label>
      <textarea id="delivery-reason" className="form-control form-control-sm mb-2" maxLength={400} rows={2}
        value={reason} disabled={mutation.isPending} onChange={(e) => setReason(e.target.value)} />
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {mutation.isError && (mutation.error?.response?.status === 409
        ? <div className="alert alert-warning" role="alert">Trạng thái đơn đã thay đổi. Hãy tải lại đơn trước khi xử lý tiếp.</div>
        : <ErrorAlert error={mutation.error} />)}
      <div className="d-flex flex-wrap gap-2">{choices.map((action) => <button key={action.key} type="button"
        className="btn btn-outline-secondary btn-sm" disabled={mutation.isPending} onClick={() => choose(action)}>{action.label}</button>)}</div>
    </>}
    <ConfirmModal open={Boolean(pending)} title="Xác nhận xử lý giao hàng"
      message={pending ? `${pending.label} cho đơn #${order.id.slice(0, 8).toUpperCase()}? ${pending.action === "receive-return" ? "Chỉ tiếp tục khi kho đã nhận đủ hàng hoàn." : ""}` : ""}
      confirmLabel="Xác nhận cập nhật" onCancel={() => { if (!mutation.isPending) setPending(null); }}
      onConfirm={() => { if (pending && !mutation.isPending) mutation.mutate(pending); }} />
  </section>;
}
