import { moneyRound } from "./format";

/** Sale price that hits a target ROI. 0.8 means 80% on top of cost. */
export function targetSalePrice(cost: number, roiRatio: number): number | null {
  if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(roiRatio)) return null;
  return moneyRound(cost * (1 + roiRatio));
}

export function outcome(
  cost: number,
  sale: number,
): { profit: number; roi: number } | null {
  if (!Number.isFinite(cost) || cost <= 0 || !Number.isFinite(sale)) return null;
  const profit = moneyRound(sale - cost);
  return { profit, roi: profit / cost };
}

/**
 * Depop listing price: 10% below the Vinted price, rounded to the nearest pound.
 * 40.5 rounds to 41 (half away from zero, same as Math.round).
 */
export function depopFromVinted(vinted: number): number | null {
  if (!Number.isFinite(vinted) || vinted <= 0) return null;
  const rounded = Math.round(vinted * 0.9);
  if (rounded <= 0) return null;
  return rounded;
}

export type RoiBucket = {
  label: string;
  count: number;
};

const BUCKETS: { label: string; min: number; max: number }[] = [
  { label: "Under 40%", min: -Infinity, max: 0.4 },
  { label: "40–60%", min: 0.4, max: 0.6 },
  { label: "60–80%", min: 0.6, max: 0.8 },
  { label: "80–100%", min: 0.8, max: 1 },
  { label: "100–150%", min: 1, max: 1.5 },
  { label: "150%+", min: 1.5, max: Infinity },
];

export function roiBuckets(ratios: Array<number | null | undefined>): RoiBucket[] {
  const counts = BUCKETS.map((bucket) => ({ label: bucket.label, count: 0 }));
  for (const ratio of ratios) {
    if (ratio == null || !Number.isFinite(ratio)) continue;
    const index = BUCKETS.findIndex((bucket, i) => {
      const last = i === BUCKETS.length - 1;
      return ratio >= bucket.min && (last ? ratio >= bucket.min : ratio < bucket.max);
    });
    if (index >= 0) counts[index].count += 1;
  }
  return counts;
}
