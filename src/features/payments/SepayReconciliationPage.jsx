import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { adminApi } from "../../services/api/adminApi.js";
import ConfirmModal from "../../components/common/ConfirmModal.jsx";
import ErrorAlert from "../../components/common/ErrorAlert.jsx";
import PageHeader from "../../components/common/PageHeader.jsx";
import SkeletonBlock from "../../components/common/SkeletonBlock.jsx";
import DataTable from "../../components/tables/DataTable.jsx";
import { formatDateTime, formatMoney } from "../../utils/format.js";
import { useToastStore } from "../../store/toastStore.js";

const REASONS = {
  AMOUNT_MISMATCH: "Sai số tiền", ACCOUNT_MISMATCH: "Sai tài khoản nhận",
  UNKNOWN_CODE: "Không nhận diện được mã", ORDER_NOT_PAYABLE: "Đơn không còn chờ thanh toán",
  ORDER_EXPIRED: "Đã quá hạn thanh toán", NOT_INCOMING: "Giao dịch tiền ra",
  INVALID_TRANSACTION_TIME: "Thời gian giao dịch không hợp lệ", UNCLASSIFIED: "Cần kiểm tra"
};
const ACTIONS = {
  CONFIRM_PAYMENT: "Xác nhận thanh toán vào đơn",
  REFUND_RECORDED: "Ghi nhận đã hoàn tiền bên ngoài",
  DISMISS: "Đóng vụ việc sau kiểm tra"
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const rowKey = (row) => `${row.source}:${row.transactionId}`;
const orderLink = (row) => row.orderId
  ? <Link to={`/orders/${row.orderId}`}>#{row.orderId.slice(0, 8).toUpperCase()}</Link> : "Chưa xác định";

export default function SepayReconciliationPage() {
  const client = useQueryClient();
  const pushToast = useToastStore((state) => state.push);
  const [view, setView] = useState("open");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [action, setAction] = useState("DISMISS");
  const [orderId, setOrderId] = useState("");
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");
  const [validation, setValidation] = useState("");
  const [pending, setPending] = useState(null);
  const query = useQuery({
    queryKey: ["admin", "sepay", view],
    queryFn: view === "open" ? adminApi.listSepayReconciliation : adminApi.listSepayResolutions,
    refetchInterval: view === "open" ? 30000 : false
  });
  const targetId = selected?.orderId || orderId.trim();
  const orderQuery = useQuery({
    queryKey: ["admin", "sepay", "order", targetId],
    queryFn: () => adminApi.getOrder(targetId),
    enabled: Boolean(selected) && action === "CONFIRM_PAYMENT" && UUID.test(targetId),
    staleTime: 0
  });
  const mutation = useMutation({
    mutationFn: ({ row, body }) => adminApi.resolveSepay(row.source, row.transactionId, body),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ["admin"] });
      setPending(null);
      setSelected(null);
      pushToast("Đã lưu kết quả đối soát SePay");
    },
    onError: () => setPending(null)
  });

  function select(row) {
    mutation.reset();
    setSelected(row);
    setAction("DISMISS");
    setOrderId("");
    setNote("");
    setReference("");
    setValidation("");
  }

  function submit(event) {
    event.preventDefault();
    if (!note.trim()) { setValidation("Vui lòng nhập lý do xử lý."); return; }
    if (action === "REFUND_RECORDED" && !reference.trim()) {
      setValidation("Vui lòng nhập mã giao dịch hoàn tiền từ ngân hàng."); return;
    }
    if (action === "CONFIRM_PAYMENT") {
      if (!UUID.test(targetId)) { setValidation("Vui lòng nhập mã đơn hàng đầy đủ."); return; }
      if (["NOT_INCOMING", "INVALID_TRANSACTION_TIME"].includes(selected.reason)) {
        setValidation("Giao dịch này không thể dùng để xác nhận thanh toán."); return;
      }
      const order = orderQuery.data;
      if (orderQuery.isFetching || orderQuery.isError || !order) {
        setValidation("Vui lòng tải được thông tin đơn hàng để đối chiếu trước khi xác nhận."); return;
      }
      if (order.paymentMethod !== "SEPAY" || order.status !== "PENDING" || order.paymentStatus !== "UNPAID"
        || !order.sepay || (order.expiresAt && Date.parse(order.expiresAt) <= Date.now())) {
        setValidation("Đơn đã quá hạn hoặc không còn chờ thanh toán SePay."); return;
      }
      if (Number(order.totalAmount) !== Number(selected.amount)
        || order.sepay.accountNumber !== selected.accountNumber) {
        setValidation("Số tiền hoặc tài khoản nhận không khớp với đơn hàng."); return;
      }
    }
    setValidation("");
    setPending({ row: selected, body: {
      action, note: note.trim(), reference: reference.trim() || undefined,
      orderId: action === "CONFIRM_PAYMENT" ? targetId : undefined
    } });
  }

  const rows = (query.data || []).filter((row) => [row.transactionId, row.paymentCode, row.orderId,
    row.reference, row.note, REASONS[row.reason]].some((value) =>
    String(value || "").toLowerCase().includes(search.trim().toLowerCase())));
  const conflict = mutation.error?.response?.status === 409;
  return <div>
    <PageHeader title="Đối soát SePay" crumbs={[{ label: "Tổng quan", to: "/" }, { label: "Đối soát SePay" }]}
      description="Kiểm tra các giao dịch cần xử lý và lưu kết quả đối chiếu ngân hàng."
      actions={<button type="button" className="btn btn-outline-secondary btn-sm" disabled={query.isFetching}
        onClick={() => { query.refetch(); if (action === "CONFIRM_PAYMENT" && UUID.test(targetId)) orderQuery.refetch(); }}>Tải lại</button>} />
    <div className="d-flex flex-wrap gap-3 mb-3 align-items-center">
      <div className="btn-group" role="group" aria-label="Danh sách đối soát">
        {[["open", "Cần xử lý"], ["resolved", "Đã xử lý"]].map(([value, label]) =>
          <button key={value} type="button" className={`btn btn-sm ${view === value ? "btn-lyra" : "btn-outline-secondary"}`}
            aria-pressed={view === value} disabled={mutation.isPending} onClick={() => {
              setView(value); setSelected(null); setValidation(""); mutation.reset();
            }}>{label}</button>)}
      </div>
      <input className="form-control form-control-sm list-filter" aria-label="Tìm giao dịch"
        placeholder="Mã giao dịch, mã đơn hoặc ghi chú..." value={search} onChange={(e) => setSearch(e.target.value)} />
      <span className="text-secondary small">Hiển thị tối đa 200 giao dịch gần nhất</span>
    </div>
    {query.isError && <ErrorAlert error={query.error} />}
    {mutation.isError && (conflict
      ? <div className="alert alert-warning" role="alert">Giao dịch hoặc đơn hàng đã thay đổi. Hãy tải lại và kiểm tra trước khi xử lý tiếp.</div>
      : <ErrorAlert error={mutation.error} />)}
    {query.isLoading ? <SkeletonBlock rows={6} /> : !query.isError && <div className="card mb-3"><div className="card-body p-0">
      <DataTable rows={rows} rowKey={rowKey} emptyTitle={view === "open" ? "Không có giao dịch cần đối soát" : "Chưa có lịch sử xử lý"}
        columns={view === "open" ? [
          { key: "transactionId", header: "Giao dịch", render: (row) => <div><strong className="text-break">{row.transactionId}</strong><div className="text-secondary small">{row.source === "API" ? "Đồng bộ ngân hàng" : "Thông báo ngân hàng"}</div></div> },
          { key: "orderId", header: "Đơn hàng", render: orderLink },
          { key: "amount", header: "Số tiền", render: (row) => formatMoney(row.amount) },
          { key: "reason", header: "Cần kiểm tra", render: (row) => REASONS[row.reason] || "Cần kiểm tra" },
          { key: "receivedAt", header: "Ghi nhận lúc", render: (row) => formatDateTime(row.receivedAt) },
          { key: "actions", header: "", render: (row) => <button type="button" className="btn btn-lyra btn-sm"
            aria-label={`Xử lý giao dịch ${row.transactionId}`} disabled={mutation.isPending} onClick={() => select(row)}>Xử lý</button> }
        ] : [
          { key: "transactionId", header: "Giao dịch", render: (row) => <span className="text-break">{row.transactionId}</span> },
          { key: "action", header: "Kết quả", render: (row) => ACTIONS[row.action] || row.action },
          { key: "orderId", header: "Đơn hàng", render: orderLink },
          { key: "note", header: "Lý do", render: (row) => <div className="text-break">{row.note}{row.reference && <div className="small">Mã ngân hàng: {row.reference}</div>}</div> },
          { key: "resolvedBy", header: "Người xử lý", render: (row) => <span className="text-break">{row.resolvedBy}</span> },
          { key: "resolvedAt", header: "Xử lý lúc", render: (row) => formatDateTime(row.resolvedAt) }
        ]} />
    </div></div>}
    {selected && view === "open" && <section className="card card-body" aria-labelledby="resolution-title">
      <h2 id="resolution-title" className="h6">Xử lý giao dịch {selected.transactionId}</h2>
      <p className="small text-secondary">{formatMoney(selected.amount)} · Tài khoản nhận: {selected.accountNumber || "Chưa xác định"}
        {selected.paymentCode && <> · Nội dung: {selected.paymentCode}</>}</p>
      <form onSubmit={submit} noValidate>
        <fieldset disabled={mutation.isPending}>
          <div className="mb-3"><label className="form-label" htmlFor="resolution-action">Kết quả xử lý</label>
            <select id="resolution-action" className="form-select" value={action} onChange={(e) => { setAction(e.target.value); setValidation(""); }}>
              {Object.entries(ACTIONS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></div>
          {action === "CONFIRM_PAYMENT" && <>
            <div className="mb-3"><label className="form-label" htmlFor="resolution-order">Mã đơn hàng đầy đủ</label>
              <input id="resolution-order" className="form-control" value={targetId} readOnly={Boolean(selected.orderId)}
                onChange={(e) => setOrderId(e.target.value)} maxLength={36} /></div>
            {orderQuery.isFetching && <p role="status">Đang tải đơn để đối chiếu...</p>}
            {orderQuery.isError && <ErrorAlert error={orderQuery.error} />}
            {orderQuery.data && !orderQuery.isError && <div className="alert alert-info">
              <Link to={`/orders/${targetId}`}>Xem chi tiết đơn</Link> · Số tiền phải nhận: <strong>{formatMoney(orderQuery.data.totalAmount)}</strong>
              {orderQuery.data.sepay && <div>Tài khoản: {orderQuery.data.sepay.accountNumber}</div>}
              {orderQuery.data.expiresAt && <div>Hạn thanh toán: {formatDateTime(orderQuery.data.expiresAt)}</div>}
              <div>Đối chiếu tiền đã vào tài khoản, đúng số tiền và đúng khách hàng trước khi xác nhận.</div>
            </div>}
          </>}
          {action === "REFUND_RECORDED" && <div className="alert alert-warning">Chỉ ghi nhận khoản bạn đã hoàn qua ngân hàng. Thao tác này không chuyển tiền và không hoàn tiền của đơn đã thanh toán.</div>}
          <div className="mb-3"><label className="form-label" htmlFor="resolution-note">Lý do xử lý <span className="text-danger">*</span></label>
            <textarea id="resolution-note" className="form-control" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} required rows={3} /></div>
          <div className="mb-3"><label className="form-label" htmlFor="resolution-reference">Mã giao dịch ngân hàng{action === "REFUND_RECORDED" ? " *" : " (nếu có)"}</label>
            <input id="resolution-reference" className="form-control" value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} required={action === "REFUND_RECORDED"} /></div>
          {validation && <div className="alert alert-danger" role="alert">{validation}</div>}
          <div className="d-flex gap-2"><button type="submit" className="btn btn-lyra btn-sm">{mutation.isPending ? "Đang lưu..." : "Lưu kết quả"}</button>
            <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setSelected(null)}>Hủy</button></div>
        </fieldset>
      </form>
    </section>}
    <ConfirmModal open={Boolean(pending)} title="Xác nhận kết quả đối soát"
      message={pending ? `${ACTIONS[pending.body.action]} cho giao dịch ${pending.row.transactionId}? Kết quả đã lưu sẽ được giữ trong lịch sử.` : ""}
      confirmLabel="Xác nhận lưu" onCancel={() => { if (!mutation.isPending) setPending(null); }}
      onConfirm={() => { if (pending && !mutation.isPending) mutation.mutate(pending); }} />
  </div>;
}
