import type { InventoryRow, StatusClass } from './types';

export type StockFilter = 'all' | 'onHand' | 'listed' | 'notListed' | 'sold';
export type StockSort = 'roi' | 'profit' | 'days' | 'sku';

export const SLOW_LISTED_DAYS = 14;

export function isOnHand(status: StatusClass): boolean {
  return status === 'listed' || status === 'notListed' || status === 'onHand';
}

export function filterStock(rows: InventoryRow[], filter: StockFilter, query: string): InventoryRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filter === 'onHand' && !isOnHand(row.statusClass)) return false;
    if (filter === 'listed' && row.statusClass !== 'listed') return false;
    if (filter === 'notListed' && row.statusClass !== 'notListed') return false;
    if (filter === 'sold' && row.statusClass !== 'sold') return false;
    if (!q) return true;
    const hay = [row.sku, row.item, row.size, row.status, row.platform, row.gender].join(' ').toLowerCase();
    return hay.includes(q);
  });
}

function skuCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
}

export function sortStock(rows: InventoryRow[], sort: StockSort): InventoryRow[] {
  const copy = rows.slice();
  copy.sort((a, b) => {
    if (sort === 'sku') return skuCompare(a.sku, b.sku);
    const left = sort === 'roi' ? a.estimatedRoi : sort === 'profit' ? a.estimatedProfit : a.daysListed;
    const right = sort === 'roi' ? b.estimatedRoi : sort === 'profit' ? b.estimatedProfit : b.daysListed;
    const av = left == null || !Number.isFinite(left) ? null : left;
    const bv = right == null || !Number.isFinite(right) ? null : right;
    if (av == null && bv == null) return skuCompare(a.sku, b.sku);
    if (av == null) return 1;
    if (bv == null) return -1;
    if (bv !== av) return bv - av;
    return skuCompare(a.sku, b.sku);
  });
  return copy;
}

export function isSlowListed(row: InventoryRow): boolean {
  return row.statusClass === 'listed' && row.daysListed != null && row.daysListed >= SLOW_LISTED_DAYS;
}
