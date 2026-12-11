import { describe, expect, it } from "vitest";
import { formatGbp, formatPct } from "@/lib/format";
import { displayedMargin, isActualLoss, marginLabels, purchaseMargin, stockMarginLabels, type DisplayedMargin } from "@/lib/margin";

const estimate = {
  statusClass: "listed" as const,
  estimatedSale: 55,
  estimatedProfit: 23,
  estimatedRoi: 23 / 32,
  actualRevenue: 58,
  actualProfit: 26,
  actualRoi: 26 / 32,
};

const sold = {
  ...estimate,
  statusClass: "sold" as const,
};

const loss = {
  statusClass: "sold" as const,
  estimatedSale: 40,
  estimatedProfit: 10,
  estimatedRoi: 0.5,
  actualRevenue: 18,
  actualProfit: -12.5,
  actualRoi: -12.5 / 30,
};

const soldWithoutSale = {
  statusClass: "sold" as const,
  estimatedSale: 40,
  estimatedProfit: 10,
  estimatedRoi: 0.25,
  actualRevenue: null,
  actualProfit: null,
  actualRoi: null,
};

function showsEstimate(margin: DisplayedMargin): boolean {
  return /est/i.test(`${margin.saleTitle} ${margin.profitTitle} ${margin.roiTitle} ${margin.barTitle} ${margin.barSaleLabel}`);
}

describe("displayed margin", () => {
  it("keeps the estimate on pairs that have not sold", () => {
    for (const statusClass of ["listed", "notListed", "pending", "onHand", "other"] as const) {
      const margin = displayedMargin({ ...estimate, statusClass });
      expect(margin.kind).toBe("estimate");
      expect(margin.sale).toBe(55);
      expect(margin.profit).toBe(23);
      expect(margin.roi).toBeCloseTo(23 / 32);
      expect(margin.saleTitle).toBe("Estimated sale");
      expect(margin.profitTitle).toBe("Estimated profit");
      expect(margin.roiTitle).toBe("Estimated ROI");
      expect(margin.barTitle).toBe("Cost against estimated sale");
      expect(margin.barSaleLabel).toBe("Est. sale");
    }
  });

  it("shows only the actual sale, profit, and ROI once a pair has sold", () => {
    const margin = displayedMargin(sold);
    expect(margin.kind).toBe("actual");
    expect(margin.sale).toBe(58);
    expect(margin.profit).toBe(26);
    expect(margin.roi).toBeCloseTo(26 / 32);
    expect(showsEstimate(margin)).toBe(false);
    expect(margin.saleTitle).toBe("Sold price");
    expect(margin.profitTitle).toBe("Profit");
    expect(margin.roiTitle).toBe("ROI");
    expect(margin.barSaleLabel).toBe("Sold price");
  });

  it("does not fall back to the estimate when a sold pair has no sale row", () => {
    const margin = displayedMargin(soldWithoutSale);
    expect(margin.kind).toBe("actual");
    expect(margin.sale).toBeNull();
    expect(margin.profit).toBeNull();
    expect(margin.roi).toBeNull();
    expect(showsEstimate(margin)).toBe(false);
  });

  it("keeps a loss as a negative actual profit, formatted -£X.XX", () => {
    const margin = displayedMargin(loss);
    expect(margin.kind).toBe("actual");
    expect(margin.profit).toBe(-12.5);
    expect(formatGbp(margin.profit)).toBe("-£12.50");
    expect(formatPct(margin.roi)).toBe("-41.7%");
    expect(isActualLoss(margin)).toBe(true);
    expect(isActualLoss(displayedMargin(sold))).toBe(false);
    expect(isActualLoss(displayedMargin(estimate))).toBe(false);
    expect(showsEstimate(margin)).toBe(false);
  });
});

describe("purchase margin", () => {
  const purchase = { revenueEst: 55, profitEst: 23, roiEst: 0.7 };

  it("keeps the purchase estimate while the pair is unsold or unknown", () => {
    expect(purchaseMargin(purchase, estimate)).toMatchObject({ kind: "estimate", sale: 55, profit: 23, roi: 0.7 });
    expect(purchaseMargin(purchase, null)).toMatchObject({ kind: "estimate", sale: 55, profit: 23 });
    expect(purchaseMargin(purchase, undefined).profitTitle).toBe("Estimated profit");
  });

  it("replaces the estimate with the actual sale once that pair has sold", () => {
    const margin = purchaseMargin(purchase, sold);
    expect(margin.kind).toBe("actual");
    expect(margin.sale).toBe(58);
    expect(margin.profit).toBe(26);
    expect(showsEstimate(margin)).toBe(false);
  });

  it("does not revive the purchase estimate when the sold pair has no sale figures", () => {
    const margin = purchaseMargin({ revenueEst: 40, profitEst: 10, roiEst: 0.25 }, soldWithoutSale);
    expect(margin.kind).toBe("actual");
    expect(margin.sale).toBeNull();
    expect(margin.profit).toBeNull();
  });
});

describe("margin column labels", () => {
  it("keeps estimate headers on unsold stock filters", () => {
    for (const filter of ["onhand", "listed", "not", "attention", "pending"]) {
      expect(stockMarginLabels(filter, [{ statusClass: "sold" }, { statusClass: "listed" }])).toEqual({
        sale: "Est. sale",
        profit: "Est. profit",
        roi: "Est. ROI",
        markEstimates: false,
      });
    }
  });

  it("uses sold headers on the sold filter, even when the search is empty", () => {
    expect(stockMarginLabels("sold", [])).toEqual({
      sale: "Sold price",
      profit: "Profit",
      roi: "ROI",
      markEstimates: false,
    });
  });

  it("marks estimates only when a table mixes sold and unsold rows", () => {
    expect(marginLabels(true, true)).toEqual({
      sale: "Sale",
      profit: "Profit",
      roi: "ROI",
      markEstimates: true,
    });
    expect(stockMarginLabels("all", [{ statusClass: "sold" }, { statusClass: "listed" }]).markEstimates).toBe(true);
    expect(stockMarginLabels("all", [{ statusClass: "listed" }]).sale).toBe("Est. sale");
    expect(stockMarginLabels("all", [{ statusClass: "sold" }]).sale).toBe("Sold price");
    expect(marginLabels(false, true).sale).toBe("Est. sale");
    expect(marginLabels(true, false).sale).toBe("Sold price");
  });
});
