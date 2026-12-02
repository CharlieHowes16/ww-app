import { describe, expect, it } from "vitest";
import { buildPayload, budgetForSales, classifyStatus, isActionableAttention, resolveDaysListed, STOCK_FILTERS } from "@/lib/books";
import { addIsoDays, monthWindow, serialToIso, weekStartThursday } from "@/lib/dates";
import { demoBooks, demoTabs } from "@/lib/demo";
import { periodSnapshot } from "@/lib/performance";
import { friendlyGoogleError } from "@/lib/errors";
import { asNumber, moneyRound } from "@/lib/format";
import { noteToRow, parseNotes, sortNotes, type Note } from "@/lib/notes";
import { depopFromVinted, outcome, roiBuckets, targetSalePrice } from "@/lib/pricing";
import {
  assertSafeDestination,
  authenticityTrailing,
  buildDetails,
  buildFolderName,
  expectedPhotoNames,
  formatDetailsText,
  formatPriceForFolder,
  isAvailableForUpload,
  isPostedName,
  missingAuthenticity,
  missingPhotoNames,
  moveAuthenticityToEnd,
  photoFileName,
  planDestinations,
  uniqueName,
  validateSubmission,
} from "@/lib/upload";

const TODAY = "2026-11-30";

describe("budget weeks and months", () => {
  it("starts the week on Thursday and the month on the 12th", () => {
    expect(weekStartThursday("2026-11-30")).toBe("2026-11-26");
    expect(weekStartThursday("2026-11-26")).toBe("2026-11-26");
    expect(weekStartThursday("2026-12-02")).toBe("2026-11-26");
    expect(weekStartThursday("2026-12-03")).toBe("2026-12-03");
    expect(weekStartThursday("2027-01-01")).toBe("2026-12-31");
    expect(monthWindow("2026-11-30")).toEqual({ start: "2026-11-12", end: "2026-12-11" });
    expect(monthWindow("2026-11-11")).toEqual({ start: "2026-10-12", end: "2026-11-11" });
    expect(monthWindow("2026-01-05")).toEqual({ start: "2025-12-12", end: "2026-01-11" });
  });

  it("reads Google Sheets serial dates from the 1899-12-30 epoch", () => {
    expect(serialToIso(46352)).toBe("2026-11-26");
    expect(serialToIso(46356)).toBe("2026-11-30");
  });

  it("adds £50 for every 5 sales on top of the £250 base", () => {
    expect(budgetForSales(0, 250, 50, 5).budget).toBe(250);
    expect(budgetForSales(4, 250, 50, 5).budget).toBe(250);
    expect(budgetForSales(4, 250, 50, 5).toward).toBe(4);
    expect(budgetForSales(4, 250, 50, 5).untilNext).toBe(1);
    expect(budgetForSales(5, 250, 50, 5)).toMatchObject({ budget: 300, bonus: 50, sets: 1, toward: 0, untilNext: 5 });
    expect(budgetForSales(9, 250, 50, 5).budget).toBe(300);
    expect(budgetForSales(10, 250, 50, 5).budget).toBe(350);
    expect(budgetForSales(-3, 250, 50, 5).budget).toBe(250);
    expect(budgetForSales(Number.NaN, 250, 50, 5).sales).toBe(0);
  });
});

describe("estimated profit, ROI, and days listed", () => {
  it("classifies the inventory words", () => {
    expect(classifyStatus("Available")).toBe("listed");
    expect(classifyStatus("Not Listed")).toBe("notListed");
    expect(classifyStatus("Sold")).toBe("sold");
    expect(classifyStatus("in stock")).toBe("onHand");
    expect(classifyStatus("Pending")).toBe("pending");
    expect(classifyStatus(" pending ")).toBe("pending");
    expect(classifyStatus("PENDING")).toBe("pending");
    expect(classifyStatus("In Transit")).toBe("pending");
    expect(classifyStatus("in-transit")).toBe("pending");
    expect(classifyStatus("Awaiting Delivery")).toBe("pending");
    expect(classifyStatus("awaiting_delivery")).toBe("pending");
    expect(classifyStatus("Awaiting Collection")).toBe("pending");
    expect(classifyStatus("")).toBe("pending");
    expect(classifyStatus("Other")).toBe("pending");
    expect(classifyStatus("Reserved")).toBe("pending");
    expect(classifyStatus("Cancelled")).toBe("other");
    expect(classifyStatus("canceled")).toBe("other");
    expect(classifyStatus("Refunded")).toBe("other");
  });

  it("counts an unrecognised status in the pending bucket", () => {
    const books = buildPayload(
      {
        "Inventory Tracker": {
          values: [
            ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
            ["3001", "Other Court - UK 8", "2026-10-01", 20, "Other"],
            ["3002", "Ready Court - UK 8", "2026-10-01", 18, "Not Listed"],
          ],
          display: [
            ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
            ["3001", "Other Court - UK 8", "2026-10-01", "£20.00", "Other"],
            ["3002", "Ready Court - UK 8", "2026-10-01", "£18.00", "Not Listed"],
          ],
        },
      },
      { today: TODAY },
    );
    const other = books.pairs.find((pair) => pair.sku === "3001");
    expect(other?.statusClass).toBe("pending");
    expect(other?.needsAttention).toBe(false);
    expect(books.totals.pendingCount).toBe(1);
    expect(books.totals.pendingCost).toBe(20);
    expect(books.totals.notListedCount).toBe(1);
    expect(books.priorityToList.map((pair) => pair.sku)).toEqual(["3002"]);
    expect(STOCK_FILTERS.find((item) => item.id === "pending")?.match(other!)).toBe(true);
    expect(STOCK_FILTERS.find((item) => item.id === "onhand")?.match(other!)).toBe(false);
  });

  it("counts days from the listing date to the sale, or to today", () => {
    expect(resolveDaysListed("2026-11-01", "2026-11-10", null, TODAY)).toBe(9);
    expect(resolveDaysListed("2026-11-20", "", null, TODAY)).toBe(10);
    expect(resolveDaysListed("", "", 6.4, TODAY)).toBe(6);
    expect(resolveDaysListed("", "", null, TODAY)).toBeNull();
  });

  it("joins purchase estimates onto unsold pairs", () => {
    const books = demoBooks(TODAY);
    expect(books.warnings).toEqual([]);
    expect(books.thisWeek.start).toBe("2026-11-26");
    expect(books.thisWeek.end).toBe("2026-12-02");
    expect(books.thisWeek.sales).toBe(2);
    expect(books.thisWeek.spend).toBe(155);
    expect(books.thisWeek.budget).toBe(250);
    expect(books.thisWeek.left).toBe(95);
    expect(books.thisWeek.toward).toBe(2);
    expect(books.thisWeek.daysLeft).toBe(3);
    expect(books.totals.estimatedProfit).toBe(448);
    expect(books.totals.estimatedCount).toBe(14);
    expect(books.totals.unsoldCount).toBe(15);

    const marrow = books.pairs.find((pair) => pair.sku === "1019");
    expect(marrow?.estimatedSale).toBe(58);
    expect(marrow?.estimatedProfit).toBe(39);
    expect(marrow?.estimatedRoi).toBeCloseTo(39 / 19, 5);
    expect(books.priorityToList[0]?.sku).toBe("1019");

    const quay = books.pairs.find((pair) => pair.sku === "1017");
    expect(quay?.daysListed).toBe(44);
    expect(quay?.needsAttention).toBe(true);
    expect(books.slowMovers[0]?.sku).toBe("1017");

    const bonusWeek = books.weeks.find((week) => week.sales === 5);
    expect(bonusWeek?.budget).toBe(300);
    expect(bonusWeek?.left).toBe(moneyRound(300 - (bonusWeek?.spend || 0)));

    const kept = buildPayload(
      {
        "Inventory Tracker": {
          values: [["SKU", "ITEM", "STATUS", "COST"], [104, "Sample Court - UK 9", "Available", 20]],
          display: [["SKU", "ITEM", "STATUS", "COST"], ["0104", "Sample Court - UK 9", "Available", "£20.00"]],
        },
      },
      { today: TODAY },
    );
    expect(kept.pairs[0]?.sku).toBe("0104");
    expect(kept.pairs[0]?.statusClass).toBe("listed");
    expect(asNumber("(£12.50)")).toBe(-12.5);
  });

  it("keeps pending pairs in stock cost and out of ready-to-list", () => {
    const books = demoBooks(TODAY);
    const pending = books.pairs.filter((pair) => pair.statusClass === "pending");
    expect(pending.map((pair) => pair.sku).sort()).toEqual(["1024", "1025", "1026"]);
    expect(pending.every((pair) => pair.needsAttention === false)).toBe(true);
    expect(books.totals.pendingCount).toBe(3);
    expect(books.totals.notListedCount).toBe(6);
    expect(books.totals.onHandCount).toBe(12);
    expect(books.totals.pendingCost).toBe(67);
    expect(books.totals.stockCost).toBe(books.totals.onHandCost + books.totals.pendingCost);
    expect(books.priorityToList.some((pair) => pair.statusClass === "pending")).toBe(false);
    expect(books.priorityToList.every((pair) => pair.statusClass === "notListed")).toBe(true);
    expect(books.slowMovers.every((pair) => pair.statusClass === "listed")).toBe(true);

    const fog = books.pairs.find((pair) => pair.sku === "1024");
    expect(fog?.statusClass).toBe("pending");
    expect(fog?.estimatedProfit).toBe(65);
    const waiting = books.pairs.find((pair) => pair.sku === "1026");
    expect(waiting?.status).toBe("Awaiting Delivery");
    expect(waiting?.statusClass).toBe("pending");
    expect(waiting?.daysListed).toBe(21);
    expect(waiting?.needsAttention).toBe(false);
    expect(waiting?.estimatedSale).toBeNull();
    const ready = books.pairs.find((pair) => pair.sku === "1018");
    expect(ready?.statusClass).toBe("notListed");
    expect(ready?.needsAttention).toBe(true);

    const pendingFilter = STOCK_FILTERS.find((item) => item.id === "pending");
    const onHandFilter = STOCK_FILTERS.find((item) => item.id === "onhand");
    const notListedFilter = STOCK_FILTERS.find((item) => item.id === "not");
    expect(books.pairs.filter((pair) => pendingFilter?.match(pair))).toHaveLength(3);
    expect(books.pairs.filter((pair) => onHandFilter?.match(pair) && pair.statusClass === "pending")).toHaveLength(0);
    expect(books.pairs.filter((pair) => notListedFilter?.match(pair))).toHaveLength(6);

    const tracked = buildPayload(
      {
        "Inventory Tracker": {
          values: [
            ["SKU", "ITEM", "PURCHASE DATE", "LISTING DATE", "DAYS LISTED", "COST", "STATUS"],
            ["2001", "Transit Court - UK 8", "2026-11-01", "", 21, 30, "Pending"],
            ["2002", "Van Court - UK 7", "2026-11-01", "", "", 18, "In Transit"],
            ["2003", "Hold Court - UK 6", "2026-11-01", "", "", 22, "Awaiting Delivery"],
            ["2004", "Ready Court - UK 9", "2026-11-01", "", "", 20, "Not Listed"],
            ["2005", "Live Court - UK 8", "2026-10-01", "2026-10-01", "", 25, "Available"],
          ],
          display: [
            ["SKU", "ITEM", "PURCHASE DATE", "LISTING DATE", "DAYS LISTED", "COST", "STATUS"],
            ["2001", "Transit Court - UK 8", "2026-11-01", "", "21", "£30.00", "Pending"],
            ["2002", "Van Court - UK 7", "2026-11-01", "", "", "£18.00", "In Transit"],
            ["2003", "Hold Court - UK 6", "2026-11-01", "", "", "£22.00", "Awaiting Delivery"],
            ["2004", "Ready Court - UK 9", "2026-11-01", "", "", "£20.00", "Not Listed"],
            ["2005", "Live Court - UK 8", "2026-10-01", "2026-10-01", "", "£25.00", "Available"],
          ],
        },
        Purchases: {
          values: [
            ["DATE", "PRODUCT", "TOTAL COST", "REVENUE EST (TOTAL)", "SKU"],
            ["2026-11-01", "Transit Court", 30, 70, "2001"],
            ["2026-11-01", "Van Court", 18, "", "2002"],
            ["2026-11-01", "Hold Court", 22, 50, "2003"],
            ["2026-11-01", "Ready Court", 20, 48, "2004"],
            ["2026-10-01", "Live Court", 25, 55, "2005"],
          ],
          display: [
            ["DATE", "PRODUCT", "TOTAL COST", "REVENUE EST (TOTAL)", "SKU"],
            ["2026-11-01", "Transit Court", "£30.00", "£70.00", "2001"],
            ["2026-11-01", "Van Court", "£18.00", "", "2002"],
            ["2026-11-01", "Hold Court", "£22.00", "£50.00", "2003"],
            ["2026-11-01", "Ready Court", "£20.00", "£48.00", "2004"],
            ["2026-10-01", "Live Court", "£25.00", "£55.00", "2005"],
          ],
        },
      },
      { today: TODAY },
    );
    const bySku = Object.fromEntries(tracked.pairs.map((pair) => [pair.sku, pair]));
    expect(bySku["2001"]?.statusClass).toBe("pending");
    expect(bySku["2001"]?.needsAttention).toBe(false);
    expect(bySku["2001"]?.estimatedProfit).toBe(40);
    expect(bySku["2002"]?.statusClass).toBe("pending");
    expect(bySku["2002"]?.needsAttention).toBe(false);
    expect(bySku["2002"]?.estimatedSale).toBeNull();
    expect(bySku["2003"]?.statusClass).toBe("pending");
    expect(bySku["2004"]?.needsAttention).toBe(true);
    expect(bySku["2004"]?.attentionReason).toMatch(/Unlisted/);
    expect(bySku["2005"]?.needsAttention).toBe(true);
    expect(bySku["2005"]?.attentionReason).toMatch(/Listed/);
    expect(tracked.priorityToList.map((pair) => pair.sku)).toEqual(["2004"]);
    expect(tracked.slowMovers.map((pair) => pair.sku)).toEqual(["2005"]);
    expect(tracked.totals.pendingCount).toBe(3);
    expect(tracked.totals.notListedCount).toBe(1);
    expect(tracked.totals.onHandCount).toBe(2);
    expect(tracked.totals.pendingCost).toBe(70);
    expect(tracked.totals.onHandCost).toBe(45);
    expect(tracked.totals.stockCost).toBe(115);
    expect(tracked.totals.estimatedProfit).toBe(126);
    expect(tracked.totals.estimatedCount).toBe(4);
    expect(tracked.totals.unsoldCount).toBe(5);
  });

  it("puts the buy calculator and Depop rounding on whole pounds", () => {
    expect(targetSalePrice(25, 0.8)).toBe(45);
    expect(targetSalePrice(25, 1)).toBe(50);
    expect(outcome(25, 60)).toEqual({ profit: 35, roi: 1.4 });
    expect(targetSalePrice(0, 0.8)).toBeNull();
    expect(depopFromVinted(45)).toBe(41);
    expect(depopFromVinted(50)).toBe(45);
    expect(depopFromVinted(44)).toBe(40);
    expect(depopFromVinted(15)).toBe(14);
    expect(depopFromVinted(1)).toBe(1);
    expect(depopFromVinted(0)).toBeNull();
    expect(depopFromVinted(-10)).toBeNull();
    const buckets = roiBuckets([0.2, 0.4, 0.8, 1, 1.5, null]);
    expect(buckets.map((bucket) => bucket.count)).toEqual([1, 1, 0, 1, 1, 1]);
  });
});

describe("photo folders", () => {
  it("keeps the sku-title-price-condition folder name and refuses Posted", () => {
    expect(
      buildFolderName({ sku: "1001", title: "Northline Court White", price: "58", condition: "Good" }),
    ).toBe("1001-Northline Court White-58-Good");
    expect(formatPriceForFolder("45.00")).toBe("45");
    expect(formatPriceForFolder("45.50")).toBe("45.50");
    expect(buildFolderName({ sku: "1001", title: "A/B: C", price: 40, condition: "Good" })).toBe(
      "1001-A B C-40-Good",
    );
    expect(isPostedName("Posted")).toBe(true);
    expect(isPostedName("Posted (2)")).toBe(true);
    expect(assertSafeDestination("folder", "Posted", ["folder"])).toMatch(/Posted/);
    expect(assertSafeDestination("elsewhere", "To post", ["folder"])).toMatch(/not an upload/);
    expect(assertSafeDestination("folder", "To post", ["folder"])).toBe("");
    expect(photoFileName(1)).toBe("01.jpg");
    expect(expectedPhotoNames(2)).toEqual(["01.jpg", "02.jpg"]);
    expect(missingPhotoNames(["01.jpg"], ["01.jpg", "02.jpg"])).toEqual(["02.jpg"]);
    expect(uniqueName(["Pair"], "Pair")).toBe("Pair (2)");
    const plans = planDestinations(["Vinted", "ebay"], { ebayDepop: "ebay-id", vinted: "vinted-id" });
    expect(plans[0]).toMatchObject({ label: "eBay", folderId: "ebay-id" });
    expect(plans[1]).toMatchObject({ label: "Vinted", folderId: "vinted-id" });
    expect(isAvailableForUpload("Sold")).toBe(false);
    expect(isAvailableForUpload("Not Listed")).toBe(true);
    expect(isAvailableForUpload("Available")).toBe(true);
    expect(isAvailableForUpload("Pending")).toBe(false);
    expect(isAvailableForUpload("In Transit")).toBe(false);
    expect(isAvailableForUpload("Awaiting Delivery")).toBe(false);
    expect(isAvailableForUpload("Awaiting Collection")).toBe(false);
    expect(isAvailableForUpload("Other")).toBe(false);
    expect(isAvailableForUpload("Reserved")).toBe(false);
    expect(isAvailableForUpload("in stock")).toBe(true);
    expect(isAvailableForUpload("Cancelled")).toBe(false);
    expect(isAvailableForUpload("Refunded")).toBe(false);
  });

  it("switches revenue, profit, margin, and sales across week, month, and all time", () => {
    const books = demoBooks(TODAY);
    const week = periodSnapshot(books, "week");
    const month = periodSnapshot(books, "month");
    const all = periodSnapshot(books, "all");
    expect(week.sales).toBe(books.thisWeek.sales);
    expect(week.revenue).toBe(books.thisWeek.revenue);
    expect(week.profit).toBe(books.thisWeek.profit);
    expect(week.points).toHaveLength(7);
    expect(week.points.map((point) => point.label)).toEqual(["Thu", "Fri", "Sat", "Sun", "Mon", "Tue", "Wed"]);
    expect(month.revenue).toBe(books.thisMonth.revenue);
    expect(month.profit).toBe(books.thisMonth.profit);
    expect(month.sales).toBe(books.thisMonth.sales);
    expect(all.revenue).toBe(books.totals.revenue);
    expect(all.profit).toBe(books.totals.grossProfit);
    expect(all.sales).toBe(books.totals.salesCount);
    expect(all.roi).toBe(books.totals.roi);
    expect(all.margin).toBe(books.totals.grossMargin);
    expect(books.pairs.filter(isActionableAttention).every((pair) => pair.statusClass !== "pending")).toBe(true);
  });

  it("reads UK dates and pounds, and keeps cancelled rows out of pending and attention", () => {
    const books = buildPayload(
      {
        "Inventory Tracker": {
          values: [
            ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
            ["4001", "Cancel Court", "01/11/2026", "£20.00", "Cancelled"],
            ["4002", "Refund Court", "2026-11-02", 22, "Refunded"],
            ["4003", "Live Court", "", 18, "Not Listed"],
          ],
          display: [
            ["SKU", "ITEM", "PURCHASE DATE", "COST", "STATUS"],
            ["4001", "Cancel Court", "01/11/2026", "£20.00", "Cancelled"],
            ["4002", "Refund Court", "02/11/2026", "£22.00", "Refunded"],
            ["4003", "Live Court", "", "£18.00", "Not Listed"],
          ],
        },
        "Item Profits": {
          values: [
            ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "SKU"],
            ["", "Blank date", "Vinted", "£40.00", "£20.00", "9001"],
            ["15/11/2026", "Dated Court", "Depop", "£50.00", "£25.00", "9002"],
          ],
          display: [
            ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "SKU"],
            ["", "Blank date", "Vinted", "£40.00", "£20.00", "9001"],
            ["15/11/2026", "Dated Court", "Depop", "£50.00", "£25.00", "9002"],
          ],
        },
      },
      { today: TODAY },
    );
    expect(books.pairs.find((pair) => pair.sku === "4001")?.statusClass).toBe("other");
    expect(books.pairs.find((pair) => pair.sku === "4001")?.needsAttention).toBe(false);
    expect(books.pairs.find((pair) => pair.sku === "4001")?.purchaseDate).toBe("2026-11-01");
    expect(books.pairs.find((pair) => pair.sku === "4001")?.cost).toBe(20);
    expect(books.pairs.find((pair) => pair.sku === "4002")?.statusClass).toBe("other");
    expect(books.totals.pendingCount).toBe(0);
    expect(books.pairs.filter(isActionableAttention).some((pair) => pair.statusClass === "pending" || pair.statusClass === "other")).toBe(false);
    expect(books.sales.find((sale) => sale.sku === "9002")).toMatchObject({ date: "2026-11-15", revenue: 50, cost: 25 });
    expect(books.sales.find((sale) => sale.sku === "9001")).toMatchObject({ date: "", revenue: 40 });
    const all = periodSnapshot(books, "all");
    expect(all.revenue).toBe(90);
    expect(all.points.map((point) => point.key)).toEqual(["2026-11-15"]);
  });

  it("writes gender last and the Depop price just above it", () => {
    const checked = validateSubmission(
      {
        title: "Northline Court",
        price: "58",
        size: "UK 8",
        gender: "Men's",
        condition: "Good",
        category: "Trainers",
        platforms: ["vinted", "depop"],
        photoCount: 3,
        sku: "1001",
      },
      { sizes: ["UK 8"] },
    );
    expect("value" in checked).toBe(true);
    if (!("value" in checked)) return;
    expect(checked.value.platforms).toEqual(["Depop", "Vinted"]);
    const missing = validateSubmission({ title: "Northline", price: "58", size: "UK 8" });
    expect("error" in missing).toBe(true);
    const details = buildDetails({
      ...(checked.value as object),
      depopPriceGbp: 52,
      depopPrice: "52",
      gender: "Men's",
    });
    const text = formatDetailsText(details);
    const lines = text.trim().split("\n");
    expect(lines.at(-1)).toBe("Gender: Men's");
    expect(lines.at(-2)).toBe("Depop price: £52");
    expect(text).toContain("Price: £58");
  });

  it("keeps authenticity shots at the end in a fixed order", () => {
    const ordered = moveAuthenticityToEnd([
      { id: "a", role: "sizeLabel" as const },
      { id: "b", role: "" as const },
      { id: "c", role: "outsole" as const },
      { id: "d", role: "" as const },
      { id: "e", role: "insole" as const },
    ]);
    expect(ordered.map((photo) => photo.id)).toEqual(["b", "d", "c", "e", "a"]);
    expect(authenticityTrailing(ordered.map((photo) => photo.role))).toBe(true);
    expect(authenticityTrailing(["outsole", "", "insole"])).toBe(false);
    expect(missingAuthenticity(["outsole"])).toEqual(["Insole", "Size label"]);
  });
});

describe("notes and errors", () => {
  it("round-trips a Notes tab and sorts pinned work first", () => {
    const note: Note = {
      id: "n1",
      body: "Check the outsole",
      category: "Sourcing",
      pinned: true,
      done: false,
      createdAt: "2026-11-28T10:00:00.000Z",
      updatedAt: "2026-11-29T10:00:00.000Z",
    };
    const other: Note = { ...note, id: "n2", pinned: false, category: "General", body: "Later" };
    const display = [["ID", "CREATED AT", "UPDATED AT", "CATEGORY", "PINNED", "DONE", "BODY"], noteToRow(note), noteToRow(other)];
    const parsed = parseNotes(display);
    expect(parsed[0]?.category).toBe("Sourcing");
    expect(sortNotes(parsed).map((item) => item.id)).toEqual(["n1", "n2"]);
    expect(parseNotes([["ID", "BODY"], ["", ""]])).toEqual([]);
  });

  it("does not echo spreadsheet ids from Google errors", () => {
    const text = friendlyGoogleError(new Error("File 1AbCdEfGhIjKlMnOpQrStUvWxYz1234567890 not found"));
    expect(text).not.toMatch(/1AbC/);
    expect(text.toLowerCase()).toMatch(/could not find/);
  });

  it("builds a demo week that is never in the future", () => {
    const future = demoBooks("2026-11-26");
    expect(future.thisWeek.sales).toBe(2);
    expect(future.pairs.every((pair) => !pair.saleDate || pair.saleDate <= "2026-11-26")).toBe(true);
    expect(addIsoDays("2026-11-26", 6)).toBe("2026-12-02");
    expect(demoTabs("2026-11-30")["Inventory Tracker"]?.display.length).toBeGreaterThan(10);
  });
});
