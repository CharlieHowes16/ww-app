import { describe, expect, it } from "vitest";
import { buildPayload, budgetForSales, isNonStockExpense, isStartupCost, type TabGrid } from "@/lib/books";
import { formatGbp } from "@/lib/format";
import { allTimeNetProfit, estimatedProfitAfterExpenses, periodSnapshot } from "@/lib/performance";
import { priceAction } from "@/lib/price-drop";

const TODAY = "2026-11-30";

function grid(headers: string[], rows: unknown[][]): TabGrid {
  return {
    values: [headers, ...rows],
    display: [headers.map(String), ...rows.map((row) => row.map((cell) => (cell == null ? "" : String(cell))))],
  };
}

describe("weekly budget from all-time sales", () => {
  it("uses base + 50 for every 5 all-time sales, not this week's sales", () => {
    expect(budgetForSales(5, 250, 50, 5).budget).toBe(300);
    expect(budgetForSales(9, 250, 50, 5).budget).toBe(300);
    expect(budgetForSales(10, 250, 50, 5).budget).toBe(350);

    const oldSales = Array.from({ length: 6 }, (_, index) => ["2026-10-01", `Old ${index}`, "Vinted", 40, 20, "", "", String(index + 1)]);
    const books = buildPayload(
      {
        "Item Profits": grid(
          ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "PROFIT", "ROI", "SKU"],
          [...oldSales, ["2026-11-30", "This week", "Vinted", 50, 20, "", "", "9"]],
        ),
        Purchases: grid(
          ["DATE", "PRODUCT", "TOTAL COST", "SKU"],
          [["2026-11-30", "This week", 30, "9"]],
        ),
      },
      { today: TODAY, budgetBase: 250, budgetBonus: 50, budgetEvery: 5 },
    );

    expect(books.thisWeek.sales).toBe(1);
    expect(books.totals.salesCount).toBe(7);
    expect(books.thisWeek.tierSales).toBe(7);
    expect(books.thisWeek.budget).toBe(300);
    expect(budgetForSales(books.thisWeek.sales, 250, 50, 5).budget).toBe(250);
    expect(books.weeks.every((week) => week.budget === budgetForSales(week.tierSales, 250, 50, 5).budget)).toBe(true);
  });
});

describe("estimated profit", () => {
  it("subtracts sold-pair cost and non-stock expenses, and leaves unsold stock out", () => {
    expect(isNonStockExpense({ category: "Postage", expense: "Mailers" })).toBe(true);
    expect(isNonStockExpense({ category: "Other", expense: "Shoe cleaner and shoe tree" })).toBe(true);
    expect(isNonStockExpense({ category: "Stock", expense: "Nike P-6000" })).toBe(false);
    expect(isNonStockExpense({ category: "", expense: "" })).toBe(false);

    const books = buildPayload(
      {
        "Item Profits": grid(
          ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "SKU"],
          [
            ["2026-11-30", "Sold pair", "Vinted", 100, 40, "1"],
            ["2026-10-01", "Older sale", "Vinted", 80, 30, "2"],
          ],
        ),
        Expenses: grid(
          ["DATE", "EXPENSE", "CATEGORY", "COST"],
          [
            ["2026-11-30", "Mailers", "Postage", 12],
            ["2026-10-02", "Vinted monitor", "Subscriptions/apps", 18],
            ["2026-11-30", "Nike P-6000", "Stock", 80],
          ],
        ),
        "Inventory Tracker": grid(
          ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
          [
            ["1", "Sold pair", "2026-11-01", 40, "Sold"],
            ["3", "Still here", "2026-11-30", 25, "Available"],
            ["4", "Incoming", "2026-11-30", 15, "Pending"],
          ],
        ),
        Purchases: grid(
          ["DATE", "PRODUCT", "TOTAL COST", "SKU"],
          [
            ["2026-11-30", "Still here", 25, "3"],
            ["2026-11-30", "Incoming", 15, "4"],
          ],
        ),
      },
      { today: TODAY },
    );

    const all = periodSnapshot(books, "all");
    expect(all.revenue).toBe(180);
    expect(all.cost).toBe(70);
    expect(all.nonStockExpenses).toBe(30);
    expect(all.tradingProfit).toBe(estimatedProfitAfterExpenses(180, 70, 30));
    expect(all.tradingProfit).toBe(80);
    expect(all.tiedUp).toBe(40);

    const week = periodSnapshot(books, "week");
    expect(week.revenue).toBe(100);
    expect(week.cost).toBe(40);
    expect(week.nonStockExpenses).toBe(12);
    expect(week.tradingProfit).toBe(48);
    expect(week.tiedUp).toBe(40);
    expect(week.startupExcluded).toBe(0);
    expect(all.startupExcluded).toBe(0);
  });

  it("leaves the startup cost out of estimated profit and still deducts every other expense", () => {
    expect(isStartupCost({ expense: "Startup cost", category: "Other" })).toBe(true);
    expect(isStartupCost({ expense: "startup costs", category: "Other" })).toBe(true);
    expect(isStartupCost({ expense: "Laptop", category: "Startup" })).toBe(true);
    expect(isStartupCost({ expense: "Laptop", category: "Start-up costs" })).toBe(true);
    expect(isStartupCost({ expense: "Shoe cleaner and shoe tree", category: "Other" })).toBe(false);
    expect(isStartupCost({ expense: "Vinted monitor", category: "Subscriptions/apps" })).toBe(false);
    expect(isStartupCost({ expense: "Nike P-6000", category: "Stock" })).toBe(false);

    const books = buildPayload(
      {
        "Item Profits": grid(
          ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "SKU"],
          [
            ["2026-11-30", "Sold pair", "Vinted", 100, 40, "1"],
            ["2026-10-01", "Older sale", "Vinted", 80, 30, "2"],
          ],
        ),
        Expenses: grid(
          ["DATE", "EXPENSE", "CATEGORY", "COST"],
          [
            ["2026-11-30", "Mailers", "Postage", 12],
            ["2026-10-02", "Vinted monitor", "Subscriptions/apps", 18],
            ["2026-09-01", "Startup cost", "Other", 350],
            ["2026-11-30", "Domain", "Startup", 20],
            ["2026-11-30", "Nike P-6000", "Stock", 80],
          ],
        ),
        "Inventory Tracker": grid(
          ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
          [
            ["1", "Sold pair", "2026-11-01", 40, "Sold"],
            ["3", "Still here", "2026-11-30", 25, "Available"],
          ],
        ),
        Purchases: grid(
          ["DATE", "PRODUCT", "TOTAL COST", "SKU"],
          [["2026-11-30", "Still here", 25, "3"]],
        ),
      },
      { today: TODAY },
    );

    expect(books.totals.expenses).toBe(480);
    expect(books.totals.nonStockExpenses).toBe(400);

    const all = periodSnapshot(books, "all");
    expect(all.startupExcluded).toBe(370);
    expect(all.nonStockExpenses).toBe(30);
    expect(all.tradingProfit).toBe(80);

    const week = periodSnapshot(books, "week");
    expect(week.startupExcluded).toBe(20);
    expect(week.nonStockExpenses).toBe(12);
    expect(week.tradingProfit).toBe(48);

    const net = allTimeNetProfit(books);
    expect(net.expenses).toBe(400);
    expect(net.profit).toBe(180 - 70 - 400);
    expect(net.profit).toBe(-290);
    expect(net.tiedUp).toBe(25);
    expect(formatGbp(net.profit)).toBe("-£290.00");
    expect(formatGbp(-161.4)).toBe("-£161.40");
    expect(formatGbp(-161.4).startsWith("£")).toBe(false);
    expect(formatGbp(40)).toBe("£40.00");
  });
});

describe("price drops", () => {
  it("flags the ladder and the 30-day reset, and ignores pending pairs", () => {
    expect(priceAction({ statusClass: "listed", daysListed: 2, listedPrice: 40, cost: 20 }).stage).toBe("none");
    expect(priceAction({ statusClass: "listed", daysListed: 3, listedPrice: 40, cost: 20 })).toMatchObject({
      stage: "drop",
      percentOff: 5,
      suggestedPrice: 38,
    });
    expect(priceAction({ statusClass: "listed", daysListed: 7, listedPrice: 55, cost: 20 })).toMatchObject({
      stage: "drop",
      percentOff: 10,
      suggestedPrice: 50,
    });
    expect(priceAction({ statusClass: "listed", daysListed: 14, listedPrice: 60, cost: 20 })).toMatchObject({
      stage: "drop",
      percentOff: 20,
      suggestedPrice: 48,
    });
    const dead = priceAction({ statusClass: "listed", daysListed: 30, listedPrice: 60, cost: 26 });
    expect(dead.stage).toBe("dead");
    expect(dead.suggestedPrice).toBe(31);
    expect(dead.label).toMatch(/relist with a new lead photo/);
    expect(dead.label).toMatch(/£31/);
    expect(priceAction({ statusClass: "pending", daysListed: 40, listedPrice: 60, cost: 26 }).stage).toBe("none");
    expect(priceAction({ statusClass: "notListed", daysListed: null, listedPrice: null, cost: 20 }).stage).toBe("none");
  });
});
