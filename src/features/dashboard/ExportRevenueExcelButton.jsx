import { useState } from "react";
import { downloadRevenueExcel } from "./revenueExcel.js";

export default function ExportRevenueExcelButton({ filename, columns, rows }) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function exportExcel() {
    setLoading(true);
    setFailed(false);
    try {
      await downloadRevenueExcel(filename, columns, rows);
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return <>
    <button type="button" className="btn btn-outline-secondary btn-sm"
      disabled={loading || rows.length === 0} aria-busy={loading} onClick={exportExcel}
      aria-describedby={failed ? "revenue-excel-export-error" : undefined}>
      {loading ? "Đang xuất Excel..." : "Xuất Excel (.xlsx)"}
    </button>
    {failed && <span id="revenue-excel-export-error" className="small text-danger" role="alert">
      Không thể xuất báo cáo Excel. Vui lòng thử lại.
    </span>}
  </>;
}
