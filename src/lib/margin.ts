import type { StatusClass } from "./books";

export type MarginKind = "actual" | "estimate";

/** Figures to show for one pair or purchase. Sold rows never carry an estimate. */
export type DisplayedMargin = {
  kind: MarginKind;
  sale: number | null;
  profit: number | null;
  roi: number | null;
  saleTitle: string;
  profitTitle: string;
  roiTitle: string;
  barTitle: string;
  barSaleLabel: string;
};

export type MarginLabels = {
  sale: string;
  profit: string;
  roi: string;
  /** Mixed tables drop "Est." from the header, so unsold cells keep a small est mark. */
  markEstimates: boolean;
};

type MarginSource = {
  statusClass: StatusClass;
  estimatedSale: number | null;
  estimatedProfit: number | null;
  estimatedRoi: number | null;
  actualRevenue: number | null;
  actualProfit: number | null;
  actualRoi: number | null;
};

type PurchaseEstimate = {
  revenueEst: number | null;
  profitEst: number | null;
  roiEst: number | null;
};

const ESTIMATE_LABELS: MarginLabels = {
  sale: "Est. sale",
  profit: "Est. profit",
  roi: "Est. ROI",
  markEstimates: false,
};

const ACTUAL_LABELS: MarginLabels = {
  sale: "Sold price",
  profit: "Profit",
  roi: "ROI",
  markEstimates: false,
};

const MIXED_LABELS: MarginLabels = {
  sale: "Sale",
  profit: "Profit",
  roi: "ROI",
  markEstimates: true,
};

const UNSOLD_STOCK_FILTERS = new Set(["onhand", "listed", "not", "attention", "pending"]);

export function displayedMargin(pair: MarginSource): DisplayedMargin {
  if (pair.statusClass === "sold") {
    return {
      kind: "actual",
      sale: pair.actualRevenue,
      profit: pair.actualProfit,
      roi: pair.actualRoi,
      saleTitle: "Sold price",
      profitTitle: "Profit",
      roiTitle: "ROI",
      barTitle: "Cost against sold price",
      barSaleLabel: "Sold price",
    };
  }
  return {
    kind: "estimate",
    sale: pair.estimatedSale,
    profit: pair.estimatedProfit,
    roi: pair.estimatedRoi,
    saleTitle: "Estimated sale",
    profitTitle: "Estimated profit",
    roiTitle: "Estimated ROI",
    barTitle: "Cost against estimated sale",
    barSaleLabel: "Est. sale",
  };
}

/** A purchase keeps its estimate until the pair has sold. A missing pair stays an estimate. */
export function purchaseMargin(purchase: PurchaseEstimate, pair: MarginSource | null | undefined): DisplayedMargin {
  if (pair?.statusClass === "sold") return displayedMargin(pair);
  return {
    kind: "estimate",
    sale: purchase.revenueEst,
    profit: purchase.profitEst,
    roi: purchase.roiEst,
    saleTitle: "Estimated sale",
    profitTitle: "Estimated profit",
    roiTitle: "Estimated ROI",
    barTitle: "Cost against estimated sale",
    barSaleLabel: "Est. sale",
  };
}

export function marginLabels(hasActual: boolean, hasEstimate: boolean): MarginLabels {
  if (hasActual && hasEstimate) return MIXED_LABELS;
  if (hasActual) return ACTUAL_LABELS;
  return ESTIMATE_LABELS;
}

/** Column titles for Stock. Unsold filters stay on the estimate headers. */
export function stockMarginLabels(filter: string, rows: { statusClass: StatusClass }[]): MarginLabels {
  if (filter === "sold") return ACTUAL_LABELS;
  if (UNSOLD_STOCK_FILTERS.has(filter)) return ESTIMATE_LABELS;
  const hasActual = rows.some((row) => row.statusClass === "sold");
  const hasEstimate = rows.some((row) => row.statusClass !== "sold");
  return marginLabels(hasActual, hasEstimate);
}

export function isActualLoss(margin: DisplayedMargin): boolean {
  return margin.kind === "actual" && margin.profit != null && margin.profit < 0;
}
