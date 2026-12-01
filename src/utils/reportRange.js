export function vietnamDate(now = new Date()) {
  const values = Object.fromEntries(new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(now).map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}
export function reportRange(days = 30, now = new Date()) {
  const to = vietnamDate(now);
  const date = new Date(`${to}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() - days + 1);
  return { from: date.toISOString().slice(0, 10), to };
}
export function rangeError({ from, to }) {
  const valid = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || "")
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
  if (!valid(from) || !valid(to) || from < "1970-01-01" || to > "9999-12-30") return "Vui lòng chọn ngày bắt đầu và ngày kết thúc hợp lệ.";
  const days = (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
  if (days < 1 || days > 366) return "Khoảng báo cáo phải từ 1 đến 366 ngày, ngày kết thúc không trước ngày bắt đầu.";
  return "";
}
