import { describe, expect, it } from "vitest";
import {
  BUY_PRESETS,
  DEFAULT_FEES,
  allInFromListed,
  buyAction,
  buyerProtection,
  evaluateBuy,
  listedPriceGuide,
  maxListedPrice,
  parseFeeInput,
  parseFeePercent,
  presetMatches,
  presetSoldAverage,
  verdictFor,
  type FeeSettings,
} from "@/lib/buy-check";
import { moneyRound } from "@/lib/format";

const FEES: FeeSettings = DEFAULT_FEES;

function hits(sell: number, listed: number, target: number, fees: FeeSettings): boolean {
  const result = evaluateBuy({ mode: "listed", amount: listed, sell, fees });
  return result != null && result.roi + 1e-9 >= target;
}

describe("buy check verdicts", () => {
  it("keeps the conservative model prices", () => {
    expect(BUY_PRESETS.map((preset) => [preset.label, preset.sell])).toEqual([
      ["Nike P-6000", 48],
      ["NB 530", 28],
      ["Nike Shox TL", 50],
      ["Handball Spezial", 36],
    ]);
    expect(FEES).toEqual({ rate: 0.05, fixed: 0.7, shipping: 2.99 });
  });

  it("bands ROI at 90, 80, 70, and 60", () => {
    expect(verdictFor(0.9)).toBe("instant");
    expect(verdictFor(1.4)).toBe("instant");
    expect(verdictFor(0.899)).toBe("target");
    expect(verdictFor(0.8)).toBe("target");
    expect(verdictFor(0.799)).toBe("offer");
    expect(verdictFor(0.7)).toBe("offer");
    expect(verdictFor(0.699)).toBe("borderline");
    expect(verdictFor(0.6)).toBe("borderline");
    expect(verdictFor(0.599)).toBe("walk");
    expect(verdictFor(-0.2)).toBe("walk");
  });

  it("uses money-rounded profit so the displayed bands stay honest", () => {
    const at = (sell: number, allIn: number) => evaluateBuy({ mode: "allin", amount: allIn, sell, fees: FEES });
    expect(at(95, 50)?.verdict).toBe("instant");
    expect(at(94.99, 50)?.verdict).toBe("target");
    expect(at(90, 50)?.verdict).toBe("target");
    expect(at(89.99, 50)?.verdict).toBe("offer");
    expect(at(85, 50)?.verdict).toBe("offer");
    expect(at(84.99, 50)?.verdict).toBe("borderline");
    expect(at(80, 50)?.verdict).toBe("borderline");
    expect(at(79.99, 50)?.verdict).toBe("walk");
    expect(at(40, 50)?.profit).toBe(-10);
    expect(at(40, 50)?.verdict).toBe("walk");
  });
});

describe("vinted fees and max listed price", () => {
  it("adds 5% + £0.70 protection and £2.99 postage", () => {
    expect(buyerProtection(20, FEES)).toBe(1.7);
    expect(buyerProtection(19.99, FEES)).toBe(1.7);
    expect(allInFromListed(20, FEES)).toBe(24.69);
    const deal = evaluateBuy({ mode: "listed", amount: 20, sell: 48, fees: FEES });
    expect(deal).toMatchObject({ allIn: 24.69, fee: 1.7, shipping: 2.99, profit: 23.31, verdict: "instant" });
    expect(deal && buyAction(deal)).toBe("Great buy — £23.31 profit");
  });

  it("does not add fees again when the typed amount is already all-in", () => {
    const listed = evaluateBuy({ mode: "listed", amount: 20, sell: 48, fees: FEES });
    const allIn = evaluateBuy({ mode: "allin", amount: listed!.allIn, sell: 48, fees: { rate: 0.2, fixed: 5, shipping: 9 } });
    expect(allIn).toMatchObject({ allIn: 24.69, fee: 0, shipping: 0, profit: 23.31, verdict: "instant" });
  });

  it("locks the £48 sell cheat strip to prices that still clear", () => {
    expect(listedPriceGuide(48, FEES)).toEqual({ instant: 20.54, target: 21.88, hard: 25.06 });
    expect(hits(48, 25.06, 0.6, FEES)).toBe(true);
    expect(hits(48, 25.07, 0.6, FEES)).toBe(false);
    expect(hits(48, 21.88, 0.8, FEES)).toBe(true);
    expect(hits(48, 21.89, 0.8, FEES)).toBe(false);
    expect(hits(48, 20.54, 0.9, FEES)).toBe(true);
    expect(hits(48, 20.55, 0.9, FEES)).toBe(false);
  });

  it("floors every target so one penny more misses it", () => {
    const sells = [28, 36, 48, 50, 47.5, 63];
    const targets = [0.9, 0.8, 0.6];
    const feeSets: FeeSettings[] = [
      FEES,
      { rate: 0.05, fixed: 0.7, shipping: 0 },
      { rate: 0.05, fixed: 0.7, shipping: 1.99 },
      { rate: 0.05, fixed: 0.7, shipping: 4.5 },
      { rate: 0, fixed: 0, shipping: 0 },
      { rate: 0.08, fixed: 0.5, shipping: 3.29 },
    ];
    for (const sell of sells) {
      for (const target of targets) {
        for (const fees of feeSets) {
          const listed = maxListedPrice(sell, target, fees);
          if (listed == null) {
            expect(hits(sell, 0.01, target, fees)).toBe(false);
            continue;
          }
          expect(hits(sell, listed, target, fees)).toBe(true);
          expect(hits(sell, moneyRound(listed + 0.01), target, fees)).toBe(false);
        }
      }
    }
  });

  it("drops postage out of the max price when shipping is free", () => {
    const paid = maxListedPrice(48, 0.8, FEES);
    const free = maxListedPrice(48, 0.8, { ...FEES, shipping: 0 });
    expect(paid).not.toBeNull();
    expect(free).not.toBeNull();
    expect(free!).toBeGreaterThan(paid!);
  });

  it("with no fees, 80% on a £48 sell is £26.66", () => {
    expect(maxListedPrice(48, 0.8, { rate: 0, fixed: 0, shipping: 0 })).toBe(26.66);
  });

  it("returns no listed price when fees swallow the sell", () => {
    expect(maxListedPrice(2, 0.8, FEES)).toBeNull();
    expect(maxListedPrice(0, 0.8, FEES)).toBeNull();
    expect(evaluateBuy({ mode: "listed", amount: 0, sell: 48, fees: FEES })).toBeNull();
    expect(evaluateBuy({ mode: "listed", amount: 20, sell: 0, fees: FEES })).toBeNull();
    expect(evaluateBuy({ mode: "listed", amount: Number.NaN, sell: 48, fees: FEES })).toBeNull();
  });
});

describe("buy check action line", () => {
  it("tells him the offer when the deal is under 80%", () => {
    const offer = evaluateBuy({ mode: "listed", amount: 23, sell: 48, fees: FEES });
    expect(offer?.verdict).toBe("offer");
    expect(offer && buyAction(offer)).toBe("Offer £21.88 to hit 80% ROI");

    const borderline = evaluateBuy({ mode: "listed", amount: 24, sell: 48, fees: FEES });
    expect(borderline?.verdict).toBe("borderline");
    expect(borderline && buyAction(borderline)).toBe("Offer £21.88 to hit 80% ROI");
  });

  it("names the 60% and 80% ceilings on a walk-away", () => {
    const walk = evaluateBuy({ mode: "listed", amount: 30, sell: 48, fees: FEES });
    expect(walk?.verdict).toBe("walk");
    expect(walk && buyAction(walk)).toBe("Walk away — £25.06 hits 60%, £21.88 hits 80%");
  });

  it("says when fees make 60% impossible", () => {
    const walk = evaluateBuy({ mode: "allin", amount: 4, sell: 5, fees: FEES });
    expect(walk?.verdict).toBe("walk");
    expect(walk?.maxListed).toEqual({ instant: null, target: null, hard: null });
    expect(walk && buyAction(walk)).toBe("Walk away — fees are too high to reach 60% ROI.");
  });

  it("keeps a great-buy line at 80% and above", () => {
    const target = evaluateBuy({ mode: "listed", amount: 21, sell: 48, fees: FEES });
    expect(target?.verdict).toBe("target");
    expect(target && buyAction(target)).toBe(`Great buy — £${target!.profit.toFixed(2)} profit`);
  });
});

describe("sold comps for presets", () => {
  const sales = [
    { item: "Nike P-6000 - White - UK 8", revenue: 50 },
    { item: "Nike P6000 Black", revenue: 46 },
    { item: "New Balance 530 - Grey", revenue: 30 },
    { item: "NB 530", revenue: 26 },
    { item: "nb530", revenue: 28 },
    { item: "Nike Shox TL - Black", revenue: 55 },
    { item: "adidas Handball Spezial", revenue: 40 },
    { item: "Nike Air Force 1", revenue: 40 },
    { item: "530", revenue: 99 },
    { item: "New Balance 550", revenue: 70 },
    { item: "Nike P-6000 - Green", revenue: null },
    { item: "Nike Shox R4", revenue: 0 },
  ];

  it("matches the four models and ignores thin or unrelated names", () => {
    expect(presetMatches("p6000", "Nike P-6000")).toBe(true);
    expect(presetMatches("p6000", "P 6000")).toBe(true);
    expect(presetMatches("nb530", "New Balance 530")).toBe(true);
    expect(presetMatches("nb530", "NB 530")).toBe(true);
    expect(presetMatches("nb530", "nb530")).toBe(true);
    expect(presetMatches("nb530", "530")).toBe(false);
    expect(presetMatches("nb530", "New Balance 550")).toBe(false);
    expect(presetMatches("shox", "Nike Shox TL")).toBe(true);
    expect(presetMatches("spezial", "Handball Spezial")).toBe(true);
    expect(presetMatches("spezial", "Specialized")).toBe(false);
    expect(presetMatches("custom", "Nike P-6000")).toBe(false);
    expect(presetSoldAverage(sales, "p6000")).toEqual({ average: 48, count: 2 });
    expect(presetSoldAverage(sales, "nb530")).toEqual({ average: 28, count: 3 });
    expect(presetSoldAverage(sales, "shox")).toEqual({ average: 55, count: 1 });
    expect(presetSoldAverage(sales, "spezial")).toEqual({ average: 40, count: 1 });
    expect(presetSoldAverage([], "p6000")).toBeNull();
    expect(presetSoldAverage([{ item: "Nike P-6000", revenue: null }], "p6000")).toBeNull();
    expect(presetSoldAverage(sales, "custom")).toBeNull();
  });
});

describe("fee field parsing", () => {
  it("treats an empty fee as zero and rejects junk", () => {
    expect(parseFeeInput("")).toBe(0);
    expect(parseFeeInput("0")).toBe(0);
    expect(parseFeeInput("£2.99")).toBe(2.99);
    expect(parseFeeInput("2.999")).toBeNull();
    expect(parseFeeInput("abc")).toBeNull();
    expect(parseFeePercent("")).toBe(0);
    expect(parseFeePercent("5")).toBe(0.05);
    expect(parseFeePercent("5%")).toBe(0.05);
    expect(parseFeePercent("5.5")).toBe(0.055);
    expect(parseFeePercent("80")).toBeNull();
  });
});
