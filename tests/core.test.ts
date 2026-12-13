import { describe, expect, it } from "vitest";
import { AT_HOME_FILTERS, atHomeFacts, buildPayload, budgetForSales, classifyStatus, daysInHandLabel, daysSinceReceived, isActionableAttention, resolveDaysListed, STOCK_FILTERS, unlistedHoldingLabel } from "@/lib/books";
import { addIsoDays, formatBudgetReset, londonToday, monthWindow, serialToIso, weekStartMonday } from "@/lib/dates";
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
  listingIssues,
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
  it("opens the budget week on Monday and closes it on Sunday, UK time", () => {
    expect(weekStartMonday("2026-12-07")).toBe("2026-12-07");
    expect(weekStartMonday("2026-12-13")).toBe("2026-12-07");
    expect(weekStartMonday("2026-12-14")).toBe("2026-12-14");
    expect(weekStartMonday("2026-11-30")).toBe("2026-11-30");
    expect(weekStartMonday("2026-11-29")).toBe("2026-11-23");
    expect(weekStartMonday("2027-01-03")).toBe("2026-12-28");
    expect(formatBudgetReset("2026-12-13")).toBe("Resets Monday 14 Dec 2026, 00:00 UK time");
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
    expect(classifyStatus("Awaiting dispatch")).toBe("sold");
    expect(classifyStatus("Dispatched")).toBe("sold");
    expect(classifyStatus("Dropped off")).toBe("sold");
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
    expect(books.rule.week).toBe("Monday 00:00 to Sunday 23:59 UK time");
    expect(books.thisWeek.start).toBe("2026-11-30");
    expect(books.thisWeek.end).toBe("2026-12-06");
    expect(books.thisWeek.sales).toBe(1);
    expect(books.thisWeek.spend).toBe(113);
    expect(books.thisWeek.tierSales).toBe(books.totals.salesCount);
    expect(books.thisWeek.budget).toBe(budgetForSales(books.thisWeek.tierSales, 250, 50, 5).budget);
    expect(books.thisWeek.budget).toBe(350);
    expect(books.thisWeek.left).toBe(237);
    expect(books.thisWeek.toward).toBe(books.thisWeek.tierSales % 5);
    expect(books.thisWeek.daysLeft).toBe(7);
    expect(books.weeks.every((week) => new Date(`${week.start}T00:00:00Z`).getUTCDay() === 1)).toBe(true);
    expect(books.weeks.every((week) => new Date(`${week.end}T00:00:00Z`).getUTCDay() === 0)).toBe(true);
    expect(books.totals.estimatedProfit).toBe(448);
    expect(books.totals.estimatedCount).toBe(14);
    expect(books.totals.unsoldCount).toBe(15);

    const marrow = books.pairs.find((pair) => pair.sku === "1019");
    expect(marrow?.estimatedSale).toBe(58);
    expect(marrow?.estimatedProfit).toBe(39);
    expect(marrow?.estimatedRoi).toBeCloseTo(39 / 19, 5);
    expect(books.priorityToList[0]?.sku).toBe("1019");

    const quay = books.pairs.find((pair) => pair.sku === "1017");
    expect(quay?.daysListed).toBe(41);
    expect(quay?.needsAttention).toBe(true);
    expect(books.slowMovers[0]?.sku).toBe("1017");

    const bonusWeek = books.weeks.find((week) => week.start === "2026-11-23");
    expect(bonusWeek?.end).toBe("2026-11-29");
    expect(bonusWeek?.sales).toBe(1);
    expect(bonusWeek?.tierSales).toBe(10);
    expect(bonusWeek?.budget).toBe(350);
    expect(budgetForSales(bonusWeek?.sales || 0, 250, 50, 5).budget).toBe(250);
    expect(bonusWeek?.left).toBe(moneyRound((bonusWeek?.budget || 0) - (bonusWeek?.spend || 0)));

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
    expect(ready?.purchaseDate).toBe("2026-11-15");
    expect(ready?.receivedDate).toBe("2026-11-19");
    expect(ready?.daysUnlisted).toBe(11);
    expect(ready?.needsAttention).toBe(true);
    expect(ready?.attentionReason).toBe("Unlisted for 11 days");
    const shoot = books.pairs.find((pair) => pair.sku === "1022");
    expect(shoot?.receivedDate).toBe("");
    expect(shoot?.daysUnlisted).toBeNull();
    expect(shoot?.needsAttention).toBe(false);
    expect(unlistedHoldingLabel(shoot!.statusClass, shoot!.daysUnlisted)).toBe("Ready to shoot");
    expect(ready?.atHomeGroup).toBe("photos");
    expect(ready?.daysInHand).toBe(11);
    expect(ready?.atHomeAlertLabel).toBe("Over 2 days — needs photos");
    expect(shoot?.atHome).toBe(true);
    expect(shoot?.atHomeAlert).toBe("");
    expect(shoot?.daysInHand).toBeNull();
    const shipNow = books.pairs.find((pair) => pair.sku === "1027");
    expect(shipNow?.atHomeGroup).toBe("ship");
    expect(shipNow?.saleDate).toBe("2026-11-28");
    expect(shipNow?.daysSinceSale).toBe(2);
    expect(shipNow?.atHomeAlertLabel).toBe("Sold > 24h — ship now");
    expect(books.pairs.find((pair) => pair.sku === "1001")?.atHome).toBe(false);
    expect(books.pairs.find((pair) => pair.sku === "1024")?.atHome).toBe(false);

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
    expect(bySku["2004"]?.needsAttention).toBe(false);
    expect(bySku["2004"]?.receivedDate).toBe("");
    expect(bySku["2004"]?.daysUnlisted).toBeNull();
    expect(bySku["2004"]?.attentionReason).not.toMatch(/Unlisted/);
    expect(unlistedHoldingLabel("notListed", bySku["2004"]?.daysUnlisted ?? null)).toBe("Ready to shoot");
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

  it("counts unlisted age from delivery and keeps pending pairs out of attention", () => {
    expect(daysSinceReceived("2026-11-20", TODAY)).toBe(10);
    expect(daysSinceReceived("2026-11-29", TODAY)).toBe(1);
    expect(daysSinceReceived("", TODAY)).toBeNull();
    expect(daysSinceReceived("2026-12-01", TODAY)).toBeNull();
    expect(unlistedHoldingLabel("notListed", null)).toBe("Ready to shoot");
    expect(unlistedHoldingLabel("notListed", 1)).toBe("Unlisted for 1 day");
    expect(unlistedHoldingLabel("notListed", 10)).toBe("Unlisted for 10 days");
    expect(unlistedHoldingLabel("pending", 10)).toBe("");

    const books = buildPayload(
      {
        "Inventory Tracker": {
          values: [
            ["SKU", "ITEM", "PURCHASE DATE", "DELIVERY DATE", "COST", "STATUS"],
            ["5001", "Late Court - UK 8", "2026-10-01", "2026-11-20", 30, "Not Listed"],
            ["5002", "Fresh Court - UK 7", "2026-10-20", "2026-11-28", 22, "Not Listed"],
            ["5003", "No Date Court - UK 9", "2026-10-01", "", 18, "Not Listed"],
            ["5004", "Bare Court - UK 6", "2026-10-01", "", 16, "Not Listed"],
            ["5005", "Van Court - UK 8", "2026-10-01", "2026-10-05", 24, "Pending"],
            ["5006", "Sheet Court - UK 8", "2026-10-01", "", 21, "Not Listed"],
          ],
          display: [
            ["SKU", "ITEM", "PURCHASE DATE", "DELIVERY DATE", "COST", "STATUS"],
            ["5001", "Late Court - UK 8", "01/10/2026", "20/11/2026", "£30.00", "Not Listed"],
            ["5002", "Fresh Court - UK 7", "20/10/2026", "28/11/2026", "£22.00", "Not Listed"],
            ["5003", "No Date Court - UK 9", "01/10/2026", "", "£18.00", "Not Listed"],
            ["5004", "Bare Court - UK 6", "01/10/2026", "", "£16.00", "Not Listed"],
            ["5005", "Van Court - UK 8", "01/10/2026", "05/10/2026", "£24.00", "Pending"],
            ["5006", "Sheet Court - UK 8", "01/10/2026", "", "£21.00", "Not Listed"],
          ],
        },
        Purchases: {
          values: [
            ["DATE", "PRODUCT", "TOTAL COST", "REVENUE EST (TOTAL)", "DELIVERY DATE", "SKU"],
            ["2026-10-01", "Late Court", 30, 70, "", "5001"],
            ["2026-10-20", "Fresh Court", 22, 50, "", "5002"],
            ["2026-10-01", "No Date Court", 18, "", "", "5003"],
            ["2026-10-01", "Bare Court", 16, 40, "", "5004"],
            ["2026-10-01", "Van Court", 24, 60, "", "5005"],
            ["2026-10-01", "Sheet Court", 21, 48, "2026-11-16", "5006"],
          ],
          display: [
            ["DATE", "PRODUCT", "TOTAL COST", "REVENUE EST (TOTAL)", "DELIVERY DATE", "SKU"],
            ["2026-10-01", "Late Court", "£30.00", "£70.00", "", "5001"],
            ["2026-10-20", "Fresh Court", "£22.00", "£50.00", "", "5002"],
            ["2026-10-01", "No Date Court", "£18.00", "", "", "5003"],
            ["2026-10-01", "Bare Court", "£16.00", "£40.00", "", "5004"],
            ["2026-10-01", "Van Court", "£24.00", "£60.00", "", "5005"],
            ["2026-10-01", "Sheet Court", "£21.00", "£48.00", "16/11/2026", "5006"],
          ],
        },
      },
      { today: TODAY },
    );
    const bySku = Object.fromEntries(books.pairs.map((pair) => [pair.sku, pair]));
    expect(bySku["5001"]?.purchaseDate).toBe("2026-10-01");
    expect(bySku["5001"]?.receivedDate).toBe("2026-11-20");
    expect(bySku["5001"]?.daysUnlisted).toBe(10);
    expect(bySku["5001"]?.attentionReason).toBe("Unlisted for 10 days");
    expect(bySku["5001"]?.needsAttention).toBe(true);
    expect(daysSinceReceived("2026-10-01", TODAY)).not.toBe(bySku["5001"]?.daysUnlisted);

    expect(bySku["5002"]?.receivedDate).toBe("2026-11-28");
    expect(bySku["5002"]?.daysUnlisted).toBe(2);
    expect(bySku["5002"]?.needsAttention).toBe(false);
    expect(unlistedHoldingLabel(bySku["5002"]!.statusClass, bySku["5002"]!.daysUnlisted)).toBe("Unlisted for 2 days");

    expect(bySku["5003"]?.receivedDate).toBe("");
    expect(bySku["5003"]?.daysUnlisted).toBeNull();
    expect(bySku["5003"]?.attentionReason).toBe("No sale estimate");
    expect(bySku["5003"]?.attentionReason).not.toMatch(/Unlisted/);
    expect(unlistedHoldingLabel(bySku["5003"]!.statusClass, bySku["5003"]!.daysUnlisted)).toBe("Ready to shoot");

    expect(bySku["5004"]?.needsAttention).toBe(false);
    expect(bySku["5004"]?.attentionReason).toBe("");
    expect(unlistedHoldingLabel("notListed", null)).toBe("Ready to shoot");

    expect(bySku["5005"]?.statusClass).toBe("pending");
    expect(bySku["5005"]?.needsAttention).toBe(false);
    expect(bySku["5005"]?.daysUnlisted).toBeNull();
    expect(books.pairs.filter(isActionableAttention).some((pair) => pair.statusClass === "pending")).toBe(false);

    expect(bySku["5006"]?.receivedDate).toBe("2026-11-16");
    expect(bySku["5006"]?.daysUnlisted).toBe(14);
    expect(bySku["5006"]?.attentionReason).toBe("Unlisted for 14 days");
  });

  it("keeps a Sunday-evening purchase in the week that ends that Sunday, and rolls the budget over at Monday 00:00 London", () => {
    const purchases = {
      Purchases: {
        values: [
          ["DATE", "PRODUCT", "TOTAL COST", "SKU"],
          ["2026-12-12", "Sat Court", 10, "1"],
          ["2026-12-13", "Sun Court", 40, "2"],
          ["2026-12-14", "Mon Court", 15, "3"],
        ],
        display: [
          ["DATE", "PRODUCT", "TOTAL COST", "SKU"],
          ["12/12/2026", "Sat Court", "£10.00", "1"],
          ["13/12/2026", "Sun Court", "£40.00", "2"],
          ["14/12/2026", "Mon Court", "£15.00", "3"],
        ],
      },
    };

    const sundayEvening = new Date("2026-12-13T23:59:00+00:00");
    const mondayMidnight = new Date("2026-12-14T00:00:00+00:00");
    expect(londonToday(sundayEvening)).toBe("2026-12-13");
    expect(londonToday(mondayMidnight)).toBe("2026-12-14");

    const closing = buildPayload(purchases, { today: londonToday(sundayEvening), budgetBase: 250, budgetBonus: 50, budgetEvery: 5 });
    expect(closing.thisWeek.start).toBe("2026-12-07");
    expect(closing.thisWeek.end).toBe("2026-12-13");
    expect(closing.thisWeek.spend).toBe(50);
    expect(closing.thisWeek.purchases).toBe(2);
    expect(closing.thisWeek.daysLeft).toBe(1);
    expect(closing.thisWeek.budget).toBe(250);
    expect(formatBudgetReset(closing.thisWeek.end)).toBe("Resets Monday 14 Dec 2026, 00:00 UK time");
    expect(closing.weeks.some((week) => week.start === "2026-12-13")).toBe(false);

    const opened = buildPayload(purchases, { today: londonToday(mondayMidnight), budgetBase: 250, budgetBonus: 50, budgetEvery: 5 });
    expect(opened.thisWeek.start).toBe("2026-12-14");
    expect(opened.thisWeek.end).toBe("2026-12-20");
    expect(opened.thisWeek.spend).toBe(15);
    expect(opened.thisWeek.purchases).toBe(1);
    expect(opened.thisWeek.daysLeft).toBe(7);
    const closed = opened.weeks.find((week) => week.start === "2026-12-07");
    expect(closed?.end).toBe("2026-12-13");
    expect(closed?.spend).toBe(50);

    const sundayEveningBst = new Date("2026-06-14T22:59:00.000Z");
    const mondayMidnightBst = new Date("2026-06-15T00:00:00+01:00");
    expect(londonToday(sundayEveningBst)).toBe("2026-06-14");
    expect(londonToday(mondayMidnightBst)).toBe("2026-06-15");
    expect(weekStartMonday(londonToday(sundayEveningBst))).toBe("2026-06-08");
    expect(weekStartMonday(londonToday(mondayMidnightBst))).toBe("2026-06-15");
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
    expect(week.points).toHaveLength(7);
    expect(week.points.map((point) => point.label)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
    expect(week.points[0]?.key).toBe("2026-11-30");
    expect(week.points[6]?.key).toBe("2026-12-06");
    expect(week.caption).toBe("30 Nov\u20136 Dec");
    expect(week.title).toBe("This week");
    const weekSales = books.sales.filter((sale) => sale.date >= "2026-11-30" && sale.date <= "2026-12-06");
    expect(week.sales).toBe(weekSales.length);
    expect(week.revenue).toBe(weekSales.reduce((sum, sale) => sum + (sale.revenue || 0), 0));
    expect(week.cost).toBe(weekSales.reduce((sum, sale) => sum + (sale.cost || 0), 0));
    expect(moneyRound(week.revenue - week.cost)).toBe(week.profit);
    expect(month.caption).toBe("November 2026");
    expect(month.title).toBe("This month");
    expect(month.points.map((point) => point.label)).toEqual(["1 Nov", "2\u20138 Nov", "9\u201315 Nov", "16\u201322 Nov", "23\u201329 Nov", "30 Nov"]);
    const november = books.sales.filter((sale) => sale.date >= "2026-11-01" && sale.date <= "2026-11-30");
    expect(month.sales).toBe(november.length);
    expect(month.revenue).toBe(november.reduce((sum, sale) => sum + (sale.revenue || 0), 0));
    expect(month.points.reduce((sum, point) => sum + point.revenue, 0)).toBe(month.revenue);
    expect(moneyRound(month.revenue - month.cost)).toBe(month.profit);
    expect(all.revenue).toBe(books.totals.revenue);
    expect(all.cost).toBe(books.totals.costOfGoods);
    expect(all.profit).toBe(books.totals.grossProfit);
    expect(moneyRound(all.revenue - all.cost)).toBe(all.profit);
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

  it("lets a photo set go through without every angle or authenticity shot", () => {
    const ready = listingIssues({
      hasPair: true,
      title: "Northline Court",
      price: 58,
      size: "UK 8",
      gender: "Men's",
      condition: "Good",
      platformCount: 1,
      photoCount: 1,
    });
    expect(ready).toEqual([]);
    expect(missingAuthenticity([])).toEqual(["Outsole", "Insole", "Size label"]);
    const checked = validateSubmission(
      {
        title: "Northline Court",
        price: "58",
        size: "UK 8",
        gender: "Men's",
        condition: "Good",
        category: "Trainers",
        platforms: ["vinted"],
        photoCount: 1,
        sku: "1001",
      },
      { sizes: ["UK 8"] },
    );
    expect("value" in checked).toBe(true);
    expect(
      listingIssues({
        hasPair: true,
        title: "Northline Court",
        price: 58,
        size: "UK 8",
        gender: "Men's",
        condition: "Good",
        platformCount: 1,
        photoCount: 0,
      }),
    ).toEqual(["Add at least one photo."]);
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

describe("at home inventory", () => {
  function sheet(headers: string[], rows: unknown[][]) {
    return {
      values: [headers, ...rows],
      display: [headers, ...rows.map((row) => row.map((cell) => (cell == null ? "" : String(cell))))],
    };
  }

  it("filters the house list and flags photos after 2 days and dispatch after 24 hours", () => {
    const headers = ["SKU", "ITEM", "PURCHASE DATE", "DELIVERY DATE", "SALE DATE", "DISPATCH DATE", "COST", "STATUS"];
    const books = buildPayload(
      {
        "Inventory Tracker": sheet(headers, [
          ["6001", "Late Court - UK 8", "2026-09-01", "2026-11-27", "", "", 30, "Not Listed"],
          ["6002", "Edge Court - UK 7", "2026-09-01", "2026-11-28", "", "", 22, "Not Listed"],
          ["6003", "Fresh Court - UK 9", "2026-09-01", "2026-11-30", "", "", 18, "Not Listed"],
          ["6004", "Undated Court - UK 6", "2026-09-01", "", "", "", 16, "Not Listed"],
          ["6005", "Live Court - UK 8", "2026-10-01", "2026-11-20", "", "", 25, "Available"],
          ["6006", "Shelf Court - UK 5", "2026-10-01", "", "", "", 21, "In stock"],
          ["6007", "Yesterday Court - UK 8", "2026-10-01", "2026-11-10", "2026-11-29", "", 28, "Sold"],
          ["6008", "Today Court - UK 9", "2026-10-01", "2026-11-20", "2026-11-30", "", 24, "Sold"],
          ["6009", "Sent Court - UK 8", "2026-10-01", "2026-11-01", "2026-11-20", "2026-11-21", 26, "Sold"],
          ["6010", "Van Court - UK 7", "2026-09-01", "", "", "", 19, "Pending"],
          ["6011", "Transit Court - UK 8", "2026-09-01", "", "", "", 17, "In Transit"],
          ["6012", "Hold Court - UK 6", "2026-09-01", "2026-11-01", "", "", 15, "Awaiting dispatch"],
          ["6013", "Gone Court - UK 8", "2026-09-01", "2026-11-01", "2026-11-12", "", 20, "Dispatched"],
          ["6014", "Drop Court - UK 9", "2026-09-01", "2026-11-01", "2026-11-18", "2026-11-18", 23, "Dropped off"],
          ["6015", "Cancel Court - UK 4", "2026-09-01", "2026-11-01", "", "", 12, "Cancelled"],
        ]),
      },
      { today: TODAY },
    );
    const bySku = Object.fromEntries(books.pairs.map((pair) => [pair.sku, pair]));

    expect(bySku["6001"]?.daysInHand).toBe(3);
    expect(bySku["6001"]?.daysInHand).not.toBe(daysSinceReceived("2026-09-01", TODAY));
    expect(bySku["6001"]?.atHomeGroup).toBe("photos");
    expect(bySku["6001"]?.atHomeAlert).toBe("photos");
    expect(bySku["6001"]?.atHomeAlertLabel).toBe("Over 2 days — needs photos");

    expect(bySku["6002"]?.daysInHand).toBe(2);
    expect(bySku["6002"]?.atHome).toBe(true);
    expect(bySku["6002"]?.atHomeAlert).toBe("");
    expect(bySku["6003"]?.daysInHand).toBe(0);
    expect(bySku["6003"]?.atHomeAlert).toBe("");
    expect(daysInHandLabel(0)).toBe("Arrived today");

    expect(bySku["6004"]?.purchaseDate).toBe("2026-09-01");
    expect(bySku["6004"]?.daysInHand).toBeNull();
    expect(bySku["6004"]?.atHomeAlert).toBe("");
    expect(daysInHandLabel(bySku["6004"]?.daysInHand ?? null)).toBe("Delivery not recorded");
    expect(unlistedHoldingLabel("notListed", bySku["6004"]?.daysUnlisted ?? null)).toBe("Ready to shoot");

    expect(bySku["6005"]?.atHomeGroup).toBe("live");
    expect(bySku["6005"]?.atHomeAlert).toBe("");
    expect(bySku["6006"]?.atHomeGroup).toBe("live");

    expect(bySku["6007"]?.daysSinceSale).toBe(1);
    expect(bySku["6007"]?.atHomeGroup).toBe("ship");
    expect(bySku["6007"]?.atHomeAlert).toBe("ship");
    expect(bySku["6007"]?.atHomeAlertLabel).toBe("Sold > 24h — ship now");
    expect(bySku["6008"]?.daysSinceSale).toBe(0);
    expect(bySku["6008"]?.atHomeGroup).toBe("ship");
    expect(bySku["6008"]?.atHomeAlert).toBe("");

    expect(bySku["6009"]?.atHome).toBe(false);
    expect(bySku["6010"]?.atHome).toBe(false);
    expect(bySku["6011"]?.statusClass).toBe("pending");
    expect(bySku["6011"]?.atHome).toBe(false);
    expect(bySku["6012"]?.statusClass).toBe("sold");
    expect(bySku["6012"]?.atHomeGroup).toBe("ship");
    expect(bySku["6012"]?.daysSinceSale).toBeNull();
    expect(bySku["6012"]?.atHomeAlert).toBe("");
    expect(bySku["6013"]?.atHome).toBe(false);
    expect(bySku["6014"]?.atHome).toBe(false);
    expect(bySku["6015"]?.atHome).toBe(false);

    const homeIds = books.atHome.map((pair) => pair.sku);
    expect(homeIds).toEqual(expect.arrayContaining(["6001", "6002", "6003", "6004", "6005", "6006", "6007", "6008", "6012"]));
    expect(homeIds).not.toEqual(expect.arrayContaining(["6009", "6010", "6011", "6013", "6014", "6015"]));
    expect(books.pairs.filter(isActionableAttention).some((pair) => pair.statusClass === "pending")).toBe(false);

    const photos = AT_HOME_FILTERS.find((item) => item.id === "photos");
    const live = AT_HOME_FILTERS.find((item) => item.id === "live");
    const ship = AT_HOME_FILTERS.find((item) => item.id === "ship");
    expect(books.atHome.filter((pair) => photos?.match(pair)).map((pair) => pair.sku).sort()).toEqual(["6001", "6002", "6003", "6004"]);
    expect(books.atHome.filter((pair) => live?.match(pair)).map((pair) => pair.sku).sort()).toEqual(["6005", "6006"]);
    expect(books.atHome.filter((pair) => ship?.match(pair)).map((pair) => pair.sku).sort()).toEqual(["6007", "6008", "6012"]);

    const plainSold = buildPayload(
      {
        "Inventory Tracker": sheet(
          ["SKU", "ITEM", "PURCHASE DATE", "SALE DATE", "COST", "STATUS"],
          [
            ["6101", "Old Court - UK 8", "2026-09-01", "2026-10-01", 20, "Sold"],
            ["6102", "Here Court - UK 7", "2026-09-01", "", 18, "Not Listed"],
          ],
        ),
      },
      { today: TODAY },
    );
    expect(plainSold.pairs.find((pair) => pair.sku === "6101")?.atHome).toBe(false);
    expect(plainSold.pairs.find((pair) => pair.sku === "6102")?.atHomeGroup).toBe("photos");
    expect(atHomeFacts(
      { status: "Sold", statusClass: "sold", receivedDate: "2026-11-01", saleDate: "2026-11-29", dispatchDate: "", dispatchTracked: false },
      TODAY,
    ).atHome).toBe(false);
    expect(atHomeFacts(
      { status: "Sold", statusClass: "sold", receivedDate: "2026-11-01", saleDate: "2026-11-29", dispatchDate: "", dispatchTracked: true },
      TODAY,
    )).toMatchObject({ atHome: true, atHomeGroup: "ship", atHomeAlert: "ship" });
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
    expect(future.thisWeek.sales).toBe(1);
    expect(future.pairs.every((pair) => !pair.saleDate || pair.saleDate <= "2026-11-26")).toBe(true);
    expect(addIsoDays("2026-11-26", 6)).toBe("2026-12-02");
    expect(demoTabs("2026-11-30")["Inventory Tracker"]?.display.length).toBeGreaterThan(10);
  });
});
