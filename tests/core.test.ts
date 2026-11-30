import { describe, expect, it } from "vitest";
import { buildPayload, budgetForSales, classifyStatus, resolveDaysListed } from "@/lib/books";
import { addIsoDays, monthWindow, serialToIso, weekStartThursday } from "@/lib/dates";
import { demoBooks, demoTabs } from "@/lib/demo";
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
    expect(books.totals.estimatedProfit).toBe(352);
    expect(books.totals.estimatedCount).toBe(12);
    expect(books.totals.unsoldCount).toBe(12);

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
