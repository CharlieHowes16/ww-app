import { addIsoDays, weekStartMonday, weekStartSunday } from "./dates";
import { applyIllustratedSheets, buildPayload, type BooksPayload, type TabGrid, type Tabs } from "./books";
import { emptyNote, type Note } from "./notes";

type Status = "Sold" | "Available" | "Not Listed" | "Pending" | "In Transit" | "Awaiting Delivery";

type Seed = {
  sku: string;
  item: string;
  gender: "Men's" | "Women's";
  size: string;
  cost: number;
  status: Status;
  platform: string;
  bought: number;
  listed: number | null;
  sold: number | null;
  listPrice: number | null;
  sale: number | null;
  salePlatform: string;
  seller: string;
  channel: string;
  grade: string;
  sheetDays: number | null;
  delivered: number | null;
  dispatch: number | null;
};

/**
 * Fictional catalogue. Offsets are days from the Sunday on or before today, so the
 * sample dates stay put. The budget week itself runs Monday to Sunday.
 * None of these pairs, sellers, or amounts are from WW Bookkeeping.
 */
const SEEDS: Seed[] = [
  ["1001", "Northline Court - White - UK 8", "Men's", "UK 8", 32, "Sold", "Vinted", -44, -42, -40, 55, 58, "Vinted", "north.shop", "Vinted (sample)", "A"],
  ["1002", "Harbour Shift - Navy - UK 7", "Women's", "UK 7", 24, "Sold", "Depop", -40, -38, -30, 48, 50, "Depop", "harbour.room", "Depop (sample)", "A"],
  ["1003", "Fielding 90 - Grey - UK 9", "Men's", "UK 9", 40, "Sold", "eBay", -36, -33, -25, 75, 72, "eBay", "field.desk", "eBay (sample)", "B"],
  ["1004", "Cinder Low - Black - UK 6", "Women's", "UK 6", 18, "Sold", "Vinted", -30, -28, -18, 36, 39, "Vinted", "cinder.lane", "Vinted (sample)", "A"],
  ["1005", "Marrow Runner - Green - UK 10", "Men's", "UK 10", 45, "Sold", "Depop", -20, -18, -14, 80, 85, "Depop", "marrow.studio", "Depop (sample)", "A"],
  ["1006", "Oak Lane - Cream - UK 5", "Women's", "UK 5", 21, "Sold", "Vinted", -19, -17, -13, 42, 44, "Vinted", "oak.shelf", "Vinted (sample)", "B"],
  ["1007", "Pier 27 - Red - UK 8", "Men's", "UK 8", 28, "Sold", "Vinted", -18, -17, -12, 52, 55, "Vinted", "pier.market", "Vinted (sample)", "A"],
  ["1008", "Lumen Trail - Blue - UK 9", "Men's", "UK 9", 36, "Sold", "Depop", -16, -14, -12, 64, 66, "Depop", "lumen.yard", "Depop (sample)", "A"],
  ["1009", "Keel Studio - Sand - UK 8", "Men's", "UK 8", 25, "Sold", "Vinted", -15, -14, -11, 46, 48, "Vinted", "keel.studio", "Vinted (sample)", "A"],
  ["1010", "Lumen Trail - Grey - UK 10", "Men's", "UK 10", 41, "Sold", "Vinted", -10, -8, 0, 74, 76, "Vinted", "lumen.yard", "Vinted (sample)", "B"],
  ["1011", "Harbour Shift - Black - UK 9.5", "Men's", "UK 9.5", 29, "Sold", "Depop", -22, -20, 1, 54, 52, "Depop", "harbour.room", "Depop (sample)", "A"],
  ["1012", "Northline Court - Black - UK 7", "Women's", "UK 7", 30, "Available", "Vinted, Depop", -10, -8, null, 58, null, "", "north.shop", "Vinted (sample)", "A"],
  ["1013", "Harbour Shift - Stone - UK 8", "Men's", "UK 8", 27, "Available", "Vinted", -9, -7, null, 49, null, "", "harbour.room", "Depop (sample)", "B"],
  ["1014", "Fielding 90 - Navy - UK 6", "Women's", "UK 6", 38, "Available", "Depop", -7, -5, null, 70, null, "", "field.desk", "Depop (sample)", "A"],
  ["1015", "Pier 27 - Green - UK 7.5", "Women's", "UK 7.5", 33, "Available", "eBay, Vinted", -16, -12, null, 60, null, "", "pier.market", "eBay (sample)", "A"],
  ["1016", "Sable Court - Brown - UK 8", "Men's", "UK 8", 35, "Available", "Vinted", -32, -28, null, 54, null, "", "sable.room", "Vinted (sample)", "B"],
  ["1017", "Quay Low - White - UK 6", "Women's", "UK 6", 16, "Available", "Depop", -45, -40, null, 40, null, "", "quay.desk", "Depop (sample)", "A"],
  ["1018", "Cinder Low - White - UK 9", "Men's", "UK 9", 22, "Not Listed", "", -14, null, null, 52, null, "", "cinder.lane", "Vinted (sample)", "A"],
  ["1019", "Marrow Runner - Grey - UK 4", "Women's", "UK 4", 19, "Not Listed", "", 1, null, null, 58, null, "", "marrow.studio", "Vinted (sample)", "A"],
  ["1020", "Oak Lane - Black - UK 11", "Men's", "UK 11", 26, "Not Listed", "", 2, null, null, 44, null, "", "oak.shelf", "eBay (sample)", "B"],
  ["1021", "Northline Court - Green - UK 5", "Women's", "UK 5", 20, "Not Listed", "", 4, null, null, 49, null, "", "north.shop", "Depop (sample)", "A"],
  ["1022", "Alto Runner - Ink - UK 8", "Men's", "UK 8", 42, "Not Listed", "", 0, null, null, 95, null, "", "alto.studio", "Vinted (sample)", "A"],
  ["1023", "Keel 1 - Bone - UK 7", "Women's", "UK 7", 48, "Not Listed", "", 3, null, null, 79, null, "", "keel.studio", "Depop (sample)", "B"],
  ["1024", "Alto Runner - Fog - UK 6", "Men's", "UK 6", 15, "Pending", "", -1, null, null, 80, null, "", "alto.studio", "Vinted (sample)", "A"],
  ["1025", "Sable Court - Olive - UK 5", "Women's", "UK 5", 24, "In Transit", "", -3, null, null, 55, null, "", "sable.room", "Vinted (sample)", "B"],
  ["1026", "Pier 27 - Stone - UK 10", "Men's", "UK 10", 28, "Awaiting Delivery", "", -20, null, null, null, null, "", "pier.market", "Vinted (sample)", "A"],
  ["1027", "Keel Studio - Coal - UK 8", "Men's", "UK 8", 27, "Sold", "Vinted", -12, -8, -1, null, null, "", "keel.studio", "Vinted (sample)", "A"],
].map((row) => ({
  sku: row[0] as string,
  item: row[1] as string,
  gender: row[2] as Seed["gender"],
  size: row[3] as string,
  cost: row[4] as number,
  status: row[5] as Status,
  platform: row[6] as string,
  bought: row[7] as number,
  listed: row[8] as number | null,
  sold: row[9] as number | null,
  listPrice: row[10] as number | null,
  sale: row[11] as number | null,
  salePlatform: row[12] as string,
  seller: row[13] as string,
  channel: row[14] as string,
  grade: row[15] as string,
  sheetDays: row[0] === "1026" ? 21 : null,
  delivered: row[0] === "1018" ? -10 : row[0] === "1027" ? -8 : null,
  dispatch: row[5] === "Sold" && row[0] !== "1027" ? (row[9] as number | null) : null,
}));

const EXPENSES: [number, string, string, number, string, string][] = [
  [-45, "Storage boxes", "Other", 40, "Card", "One-off"],
  [-20, "Photo backdrop", "Other", 16, "Card", "One-off"],
  [-12, "Listing tool", "Subscriptions/apps", 18, "Card", "Sample monthly"],
  [-8, "Postage", "Postage", 12, "Card", ""],
  [-2, "Mailers", "Postage", 8, "Card", ""],
];

function clampDate(iso: string, today: string): string {
  return iso > today ? today : iso;
}

function grid(headers: string[], rows: unknown[][]): TabGrid {
  const display = [headers, ...rows.map((row) => row.map((cell) => (cell == null ? "" : String(cell))))];
  const values = [headers, ...rows];
  return { values, display };
}

export function demoTabs(today: string): Tabs {
  const week = weekStartSunday(today);
  const at = (offset: number | null, clamp = false): string => {
    if (offset == null) return "";
    const iso = addIsoDays(week, offset);
    return clamp ? clampDate(iso, today) : iso;
  };

  const inventory = grid(
    ["SKU", "ITEM", "PURCHASE DATE", "RECEIVED DATE", "LISTING DATE", "SALE DATE", "DISPATCH DATE", "COST", "DAYS LISTED", "LISTED PRICE", "STATUS", "PLATFORM"],
    SEEDS.map((pair) => [
      pair.sku,
      pair.item,
      at(pair.bought, true),
      at(pair.delivered, true),
      at(pair.listed, true),
      at(pair.sold, true),
      at(pair.dispatch, true),
      pair.cost,
      pair.sheetDays ?? "",
      pair.status === "Sold" || pair.status === "Available" ? pair.listPrice ?? "" : "",
      pair.status,
      pair.platform,
    ]),
  );

  const profits = grid(
    ["DATE", "ITEM SOLD", "PLATFORM", "REVENUE", "COST PRICE", "PROFIT", "ROI", "SKU"],
    SEEDS.filter((pair) => pair.sale != null).map((pair) => [
      at(pair.sold, true),
      pair.item,
      pair.salePlatform,
      pair.sale,
      pair.cost,
      "",
      "",
      pair.sku,
    ]),
  );

  const purchases = grid(
    ["DATE", "TYPE", "PRODUCT", "SIZE", "GENDER", "TOTAL COST", "REVENUE EST (TOTAL)", "PROFIT EST", "ROI EST", "GRADE", "SELLER", "BOUGHT ON", "INVOICE", "SKU"],
    SEEDS.map((pair) => [
      at(pair.bought, true),
      "Single",
      pair.item.replace(/ - UK .+$/, ""),
      pair.size,
      pair.gender,
      pair.cost,
      pair.listPrice ?? "",
      "",
      "",
      pair.grade,
      pair.seller,
      pair.channel,
      `https://example.com/order/${pair.sku}`,
      pair.sku,
    ]),
  );

  const expenses = grid(
    ["DATE", "EXPENSE", "CATEGORY", "COST", "PAYMENT METHOD", "NOTES"],
    EXPENSES.map((row) => [at(row[0], true), row[1], row[2], row[3], row[4], row[5]]),
  );

  const spendingRows: unknown[][] = [];
  const budgetWeek = weekStartMonday(today);
  for (let offset = -42; offset <= 0; offset += 7) {
    const start = addIsoDays(budgetWeek, offset);
    spendingRows.push([start, addIsoDays(start, 6), 250]);
  }
  const spending = grid(["WEEK START", "WEEK END", "SPEND GOAL"], spendingRows);

  const header = (name: string, headers: string[]): TabGrid => grid(headers, []);

  return {
    "Inventory Tracker": inventory,
    "Item Profits": profits,
    Purchases: purchases,
    Expenses: expenses,
    Spending: spending,
    Cashflow: header("Cashflow", ["MONTH START (12th)"]),
    "KPI Dash": header("KPI Dash", ["WEEK START"]),
    "Product Performance": header("Product Performance", ["MODEL"]),
  };
}

export function demoBooks(today: string): BooksPayload {
  return applyIllustratedSheets(
    buildPayload(demoTabs(today), {
      today,
      budgetBase: 250,
      budgetBonus: 50,
      budgetEvery: 5,
    }),
  );
}

export function demoNotes(today: string): Note[] {
  const week = weekStartSunday(today);
  return [
    emptyNote({
      id: "demo-pin",
      category: "App improvements",
      pinned: true,
      body: "When a pair has been listed for 14 days, surface it on Home before it goes quiet.",
      createdAt: `${addIsoDays(week, -6)}T09:00:00.000Z`,
      updatedAt: `${addIsoDays(today, 0)}T08:10:00.000Z`,
    }),
    emptyNote({
      id: "demo-source",
      category: "Sourcing",
      body: "Saturday outlet run. Stay inside the weekly budget and photograph the outsole before leaving the shop.",
      createdAt: `${addIsoDays(week, -2)}T18:30:00.000Z`,
      updatedAt: `${addIsoDays(week, -1)}T11:00:00.000Z`,
    }),
    emptyNote({
      id: "demo-ops",
      category: "Operations",
      done: true,
      body: "Renew the listing-tool subscription on the 12th. Price change is still to be confirmed.",
      createdAt: `${addIsoDays(week, -10)}T12:00:00.000Z`,
      updatedAt: `${addIsoDays(week, -3)}T16:20:00.000Z`,
    }),
    emptyNote({
      id: "demo-general",
      category: "General",
      body: "Depop stays 10% under the Vinted price, rounded to the nearest pound. eBay is paused.",
      createdAt: `${addIsoDays(week, -4)}T09:40:00.000Z`,
      updatedAt: `${addIsoDays(week, -4)}T09:40:00.000Z`,
    }),
  ];
}
