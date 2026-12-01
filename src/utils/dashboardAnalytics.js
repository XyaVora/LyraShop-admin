export function percentageChange(current, previous) {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous === 0) {
    return null;
  }
  return (current - previous) / Math.abs(previous);
}

export function chartPoints(series, width = 480, height = 160) {
  const max = Math.max(...series.map((item) => item.revenue), 1);
  return series.map((item, index) => ({
    ...item,
    x: series.length === 1 ? 0 : (index / (series.length - 1)) * width,
    y: height - (item.revenue / max) * height
  }));
}
