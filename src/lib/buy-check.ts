import { formatGbp, moneyRound } from "./format";

/**
 * Pre-buy check for a Vinted listing.
 * ROI is profit divided by all-in cost, the same ratio the books use.
 * In listed-price mode, all-in is the item price plus Vinted UK buyer
 * protection (5% + £0.70, rounded to the penny) and postage.
 * In all-in mode the typed total is the cost, and fees are not added again.
 * Max listed prices are the highest penny that still clears the target
 * after that penny rounding.
 */

export const VINTED_BUYER_FEE_RATE = 0.05;
export const VINTED_BUYER_FEE_FIXED = 0.7;
export const VINTED_DEFAULT_SHIPPING = 2.99;

export const ROI_INSTANT = 0.9;
export const ROI_TARGET = 0.8;
export const ROI_OFFER = 0.7;
export const ROI_FLOOR = 0.6;

export type FeeSettings = {
  /** Buyer protection as a ratio. 0.05 means 5%. */
  rate: number;
  /** Fixed buyer protection in pounds. */
  fixed: number;
  /** Postage in pounds. */
  shipping: number;
};

export const DEFAULT_FEES: FeeSettings = {
  rate: VINTED_BUYER_FEE_RATE,
  fixed: VINTED_BUYER_FEE_FIXED,
  shipping: VINTED_DEFAULT_SHIPPING,
};

export const BUY_PRESETS = [
  { id: "p6000", label: "Nike P-6000", sell: 48 },
  { id: "nb530", label: "NB 530", sell: 28 },
  { id: "shox", label: "Nike Shox TL", sell: 50 },
  { id: "spezial", label: "Handball Spezial", sell: 36 },
] as const;

export type PresetId = (typeof BUY_PRESETS)[number]["id"];

export type BuyVerdict = "instant" | "target" | "offer" | "borderline" | "walk";

export const VERDICT_META: Record<BuyVerdict, { label: string }> = {
  instant: { label: "Instant Buy" },
  target: { label: "Target 80%+" },
  offer: { label: "Send Offer" },
  borderline: { label: "Borderline" },
  walk: { label: "Walk Away" },
};

export type PriceGuide = {
  instant: number | null;
  target: number | null;
  hard: number | null;
};

export type BuyCheck = {
  allIn: number;
  fee: number;
  shipping: number;
  profit: number;
  roi: number;
  verdict: BuyVerdict;
  offerListed: number | null;
  maxListed: PriceGuide;
};

export type SoldComp = {
  item: string;
  revenue: number | null;
};

function cleanMoney(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  return value;
}

export function cleanFees(fees: FeeSettings): FeeSettings {
  return {
    rate: cleanMoney(fees.rate),
    fixed: cleanMoney(fees.fixed),
    shipping: cleanMoney(fees.shipping),
  };
}

/** Buyer protection rounded to the penny, the way the checkout shows it. */
export function buyerProtection(listed: number, fees: FeeSettings): number {
  const clean = cleanFees(fees);
  if (!Number.isFinite(listed) || listed <= 0) return 0;
  return moneyRound(listed * clean.rate + clean.fixed);
}

export function allInFromListed(listed: number, fees: FeeSettings): number {
  const clean = cleanFees(fees);
  if (!Number.isFinite(listed) || listed <= 0) return 0;
  return moneyRound(listed + buyerProtection(listed, clean) + clean.shipping);
}

export function verdictFor(roi: number): BuyVerdict {
  if (roi >= ROI_INSTANT) return "instant";
  if (roi >= ROI_TARGET) return "target";
  if (roi >= ROI_OFFER) return "offer";
  if (roi >= ROI_FLOOR) return "borderline";
  return "walk";
}

function moneyFloor(value: number): number {
  return Math.floor(value * 100 + 1e-6) / 100;
}

function clearsTarget(sell: number, listed: number, target: number, fees: FeeSettings): boolean {
  const allIn = allInFromListed(listed, fees);
  if (!(allIn > 0)) return false;
  const profit = moneyRound(sell - allIn);
  return profit / allIn + 1e-9 >= target;
}

/** Highest listed item price that still clears `roiTarget` after fees. */
export function maxListedPrice(sell: number, roiTarget: number, fees: FeeSettings): number | null {
  if (!Number.isFinite(sell) || sell <= 0 || !Number.isFinite(roiTarget) || roiTarget < 0) return null;
  const clean = cleanFees(fees);
  const cap = sell / (1 + roiTarget);
  const raw = (cap - clean.fixed - clean.shipping) / (1 + clean.rate);
  if (!Number.isFinite(raw) || raw <= 0) return null;

  let listed = moneyFloor(raw);
  if (!(listed > 0)) return null;

  if (clearsTarget(sell, listed, roiTarget, clean)) {
    for (let step = 0; step < 8; step += 1) {
      const next = moneyRound(listed + 0.01);
      if (!clearsTarget(sell, next, roiTarget, clean)) break;
      listed = next;
    }
    return listed;
  }

  for (let step = 0; step < 8; step += 1) {
    listed = moneyRound(listed - 0.01);
    if (!(listed > 0)) return null;
    if (clearsTarget(sell, listed, roiTarget, clean)) return listed;
  }
  return null;
}

export function listedPriceGuide(sell: number, fees: FeeSettings): PriceGuide {
  return {
    instant: maxListedPrice(sell, ROI_INSTANT, fees),
    target: maxListedPrice(sell, ROI_TARGET, fees),
    hard: maxListedPrice(sell, ROI_FLOOR, fees),
  };
}

export function evaluateBuy(input: {
  mode: "listed" | "allin";
  amount: number;
  sell: number;
  fees: FeeSettings;
}): BuyCheck | null {
  if (!Number.isFinite(input.amount) || input.amount <= 0 || !Number.isFinite(input.sell) || input.sell <= 0) return null;
  const fees = cleanFees(input.fees);
  const listedMode = input.mode === "listed";
  const fee = listedMode ? buyerProtection(input.amount, fees) : 0;
  const shipping = listedMode ? fees.shipping : 0;
  const allIn = listedMode ? allInFromListed(input.amount, fees) : moneyRound(input.amount);
  if (!(allIn > 0)) return null;
  const profit = moneyRound(input.sell - allIn);
  const roi = profit / allIn;
  const maxListed = listedPriceGuide(input.sell, fees);
  return {
    allIn,
    fee,
    shipping,
    profit,
    roi,
    verdict: verdictFor(roi),
    offerListed: maxListed.target,
    maxListed,
  };
}

export function buyAction(result: Pick<BuyCheck, "verdict" | "profit" | "offerListed" | "maxListed">): string {
  if (result.verdict === "instant" || result.verdict === "target") {
    return `Great buy — ${formatGbp(result.profit)} profit`;
  }
  if (result.verdict === "offer" || result.verdict === "borderline") {
    if (result.offerListed == null) return "Fees are too high to reach 80% ROI.";
    return `Offer ${formatGbp(result.offerListed)} to hit 80% ROI`;
  }
  const hard = result.maxListed.hard;
  const target = result.maxListed.target;
  if (hard == null && target == null) return "Walk away — fees are too high to reach 60% ROI.";
  const parts = [
    hard != null ? `${formatGbp(hard)} hits 60%` : null,
    target != null ? `${formatGbp(target)} hits 80%` : null,
  ].filter((part): part is string => Boolean(part));
  return `Walk away — ${parts.join(", ")}`;
}

function normaliseItem(item: string): string {
  return ` ${item.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ").trim()} `;
}

export function presetMatches(presetId: string, item: string): boolean {
  const name = normaliseItem(item);
  switch (presetId) {
    case "p6000":
      return name.includes(" p 6000 ") || name.includes(" p6000 ");
    case "nb530":
      return (name.includes(" new balance ") || name.includes(" nb ") || name.includes(" nb530 ")) && (name.includes(" 530 ") || name.includes(" nb530 "));
    case "shox":
      return name.includes(" shox ");
    case "spezial":
      return name.includes(" spezial ");
    default:
      return false;
  }
}

export function presetSoldAverage(sales: SoldComp[], presetId: string): { average: number; count: number } | null {
  let total = 0;
  let count = 0;
  for (const sale of sales) {
    if (sale.revenue == null || !Number.isFinite(sale.revenue) || sale.revenue <= 0) continue;
    if (!presetMatches(presetId, sale.item)) continue;
    total += sale.revenue;
    count += 1;
  }
  if (!count) return null;
  return { average: moneyRound(total / count), count };
}

/** Empty counts as zero. Anything else that is not a pound amount is null. */
export function parseFeeInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  const s = trimmed.replace(/[£,\s]/g, "");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

/** "5" means 5%. Empty counts as 0%. Above 50% is rejected as a typo. */
export function parseFeePercent(raw: string): number | null {
  const trimmed = raw.replace(/%/g, "").trim();
  if (!trimmed) return 0;
  if (!/^\d+(\.\d{0,2})?$/.test(trimmed)) return null;
  const n = Number(trimmed);
  if (!Number.isFinite(n) || n < 0 || n > 50) return null;
  return n / 100;
}
