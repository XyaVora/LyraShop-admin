import { downloadBlob } from "../../utils/downloadBlob.js";

const headerStyle = { fontWeight: "bold", backgroundColor: "#EFE8DE", height: 21 };
const totalStyle = { fontWeight: "bold", backgroundColor: "#F8F3EB" };
const moneyFormat = "#,##0.00";

function revenueCell(value, columnIndex, isTotal) {
  const style = isTotal ? totalStyle : {};
  if (columnIndex === 0) {
    return isTotal
      ? { value, ...style }
      : { value: new Date(`${value}T00:00:00Z`), type: Date, format: "dd/mm/yyyy" };
  }
  if (value == null || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) throw new Error("Invalid revenue amount");
  return { value: amount, type: Number, format: moneyFormat, ...style };
}

export async function downloadRevenueExcel(filename, columns, rows) {
  const { default: writeExcelFile } = await import("write-excel-file/universal");
  const header = columns.map(({ header }) => ({ value: header, ...headerStyle }));
  const body = rows.map((row, rowIndex) => columns.map((column, columnIndex) => (
    revenueCell(column.value(row), columnIndex, rowIndex === rows.length - 1)
  )));
  const blob = await writeExcelFile([header, ...body], {
    sheet: "Doanh thu",
    stickyRowsCount: 1,
    columns: [{ width: 20 }, { width: 39 }, { width: 24 }, { width: 30 }]
  }, { fontFamily: "Calibri", fontSize: 10 }).toBlob();
  downloadBlob(filename, blob);
}
