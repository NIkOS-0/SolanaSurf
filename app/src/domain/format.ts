export const number = (v: number | null | undefined) =>
  v == null || !Number.isFinite(v)
    ? "N/A"
    : new Intl.NumberFormat("en", {
        maximumSignificantDigits: 6,
        notation: Math.abs(v) >= 10000 ? "compact" : "standard",
      }).format(v);
export const usd = (v: number | null | undefined) =>
  v == null ? "N/A" : `$${number(v)}`;
export const percent = (v: number | null | undefined) =>
  v == null ? "N/A" : `${(v * 100).toFixed(0)}%`;
export const date = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString() : "N/A";
export const stale = (v: string | null | undefined) =>
  !v || Date.now() - new Date(v).getTime() > 30 * 60 * 1000;
