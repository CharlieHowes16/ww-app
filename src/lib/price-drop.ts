import { formatGbp, moneyRound } from "./format";

/** Listed this many days: relist with a new lead photo, or price at cost + £5. */
export const DEAD_STOCK_DAYS = 30;

/**
 * Cumulative drops off the original listed price.
 * Day 3: −5%. Day 7: another −5% (10% off). Day 14: another −10% (20% off).
 */
export const PRICE_DROPS = [
  { fromDay: 3, percentOff: 5 },
  { fromDay: 7, percentOff: 10 },
  { fromDay: 14, percentOff: 20 },
] as const;

export type PriceStage = "none" | "drop" | "dead";

export type PriceAction = {
  stage: PriceStage;
  fromDay: number;
  percentOff: number;
  suggestedPrice: number | null;
  label: string;
};

const NONE: PriceAction = { stage: "none", fromDay: 0, percentOff: 0, suggestedPrice: null, label: "" };

function nearestPound(value: number): number {
  const rounded = Math.round(value);
  return rounded < 1 ? 1 : rounded;
}

/** Price-drop and dead-stock flags for a live pair. Pending and unsold-unlisted pairs are left alone. */
export function priceAction(input: {
  statusClass: string;
  daysListed: number | null;
  listedPrice: number | null;
  cost: number | null;
}): PriceAction {
  if (input.statusClass !== "listed" && input.statusClass !== "onHand") return NONE;
  const days = input.daysListed;
  if (days == null || days < PRICE_DROPS[0].fromDay) return NONE;

  if (days >= DEAD_STOCK_DAYS) {
    const reset = input.cost != null && Number.isFinite(input.cost) ? moneyRound(input.cost + 5) : null;
    const orPrice = reset == null ? "" : `, or ${formatGbp(reset, false)} (cost + £5)`;
    return {
      stage: "dead",
      fromDay: DEAD_STOCK_DAYS,
      percentOff: 0,
      suggestedPrice: reset,
      label: `Listed ${days} days — relist with a new lead photo${orPrice}`,
    };
  }

  let step: (typeof PRICE_DROPS)[number] = PRICE_DROPS[0];
  for (const item of PRICE_DROPS) {
    if (days >= item.fromDay) step = item;
  }
  const suggested =
    input.listedPrice != null && input.listedPrice > 0
      ? nearestPound(input.listedPrice * (1 - step.percentOff / 100))
      : null;
  const to = suggested == null ? "" : ` to ${formatGbp(suggested, false)}`;
  return {
    stage: "drop",
    fromDay: step.fromDay,
    percentOff: step.percentOff,
    suggestedPrice: suggested,
    label: `Listed ${days} days — drop ${step.percentOff}%${to}`,
  };
}
