export function moneyRound(n: number): number {
  return Math.round(n * 100) / 100;
}

export function ratioRound(n: number | null | undefined): number | null {
  if (n == null || !Number.isFinite(n)) return null;
  return Math.round(n * 10000) / 10000;
}

const gbp = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

export function formatGbp(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return gbp.format(Number(n));
}

export function formatGbpCompact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const value = Number(n);
  const abs = Math.abs(value);
  const body = abs.toFixed(2).replace(/\.00$/, '');
  return `${value < 0 ? '-' : ''}£${body}`;
}

/** ROI is profit ÷ cost, the same ratio WW Bookkeeping stores. 1 = 100%. */
export function formatPct(ratio: number | null | undefined, digits = 1): string {
  if (ratio == null || !Number.isFinite(Number(ratio))) return '—';
  const pct = Number(ratio) * 100;
  const factor = 10 ** digits;
  const rounded = Math.round(pct * factor) / factor;
  const text = Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(digits);
  return `${text}%`;
}

export function formatUkDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatUkShort(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || '';
  const [year, month, day] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, day)));
}

export function formatSignedGbp(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  const value = Number(n);
  const text = formatGbp(Math.abs(value));
  if (value > 0) return `+${text}`;
  if (value < 0) return `-${text}`;
  return text;
}
