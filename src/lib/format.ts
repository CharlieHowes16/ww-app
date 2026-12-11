export function moneyRound(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function ratioRound(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  return Math.round(n * 10000) / 10000;
}

export function asNumber(value: unknown, display?: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const source = display == null || display === "" ? value : display;
  let s = String(source ?? "")
    .replace(/\u00a0/g, " ")
    .trim();
  if (!s || s === "—" || s === "-" || s.toLowerCase() === "n/a") return null;
  const negative = /^\(.*\)$/.test(s) || s.startsWith("-") || s.startsWith("−");
  s = s.replace(/[£$,%\s]/g, "").replace(/[()−]/g, "");
  if (!s || s === "-") return null;
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -Math.abs(n) : n;
}

export function asRatio(value: unknown, display?: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  const shown = String(display ?? "").trim();
  if (shown.endsWith("%")) {
    const pct = asNumber(shown.slice(0, -1), shown.slice(0, -1));
    return pct == null ? null : pct / 100;
  }
  return asNumber(value, display);
}

const gbpFormat = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatGbp(n: number | null | undefined, digits = true): string {
  if (n == null || !Number.isFinite(Number(n))) return "—";
  const value = Number(n);
  const abs = digits
    ? gbpFormat.format(Math.abs(value))
    : new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }).format(Math.abs(value));
  return `${value < 0 ? "-" : ""}£${abs}`;
}

export function formatGbpSheet(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return "";
  const value = Number(n);
  const sign = value < 0 ? "-" : "";
  return `${sign}£${Math.abs(value).toFixed(2)}`;
}

/** ROI and other ratios. 0.8 → 80%, 1.245 → 124.5%. */
export function formatPct(ratio: number | null | undefined, withSign = false): string {
  if (ratio == null || !Number.isFinite(Number(ratio))) return "—";
  const value = Number(ratio) * 100;
  const rounded = Math.round(value * 10) / 10;
  const text = Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
  const sign = withSign && rounded > 0 ? "+" : "";
  return `${sign}${text}%`;
}

export function formatPctSheet(ratio: number | null | undefined): string {
  if (ratio == null || !Number.isFinite(Number(ratio))) return "";
  return `${Math.round(Number(ratio) * 100)}%`;
}

export function parseMoneyInput(raw: string): number | null {
  const s = raw.replace(/[£,\s]/g, "");
  if (!s || s === ".") return null;
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function sumField<T>(rows: T[], key: keyof T): number {
  let total = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) total += value;
  }
  return moneyRound(total);
}

export function averageField<T>(rows: T[], key: keyof T): number | null {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      total += value;
      count += 1;
    }
  }
  if (!count) return null;
  return moneyRound(total / count);
}

export function averageRatio<T>(rows: T[], key: keyof T): number | null {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value === "number" && Number.isFinite(value)) {
      total += value;
      count += 1;
    }
  }
  if (!count) return null;
  return total / count;
}
