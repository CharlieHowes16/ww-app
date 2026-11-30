import { moneyRound } from './format';

/**
 * Depop price is 10% below the Vinted price, rounded to the nearest pound.
 * £1 is the floor so a tiny Vinted price cannot become £0.
 */
export function depopPriceFromVinted(vinted: number): number {
  if (!Number.isFinite(vinted) || vinted <= 0) {
    throw new Error('Enter a Vinted price in pounds.');
  }
  return Math.max(1, Math.round(vinted * 0.9));
}

/** 80% ROI means profit is 80% of the buy price, so the sale price is 1.8× the buy. */
export function saleForRoi(buy: number, roi: number): number | null {
  if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(roi)) return null;
  return moneyRound(buy * (1 + roi));
}

export function outcomeForSale(buy: number, sell: number): { profit: number; roi: number } | null {
  if (!Number.isFinite(buy) || buy <= 0 || !Number.isFinite(sell) || sell < 0) return null;
  const profit = moneyRound(sell - buy);
  return { profit, roi: profit / buy };
}

export function parsePounds(raw: string): number | null {
  const text = String(raw || '').replace(/[£,\s]/g, '');
  if (!text || !/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const n = Number(text);
  if (!Number.isFinite(n) || n <= 0 || n > 100000) return null;
  return n;
}

export function estimatedFromPrices(cost: number | null, sale: number | null): {
  profit: number | null;
  roi: number | null;
} {
  if (sale == null || sale <= 0 || cost == null) return { profit: null, roi: null };
  const profit = moneyRound(sale - cost);
  return { profit, roi: cost > 0 ? profit / cost : null };
}
