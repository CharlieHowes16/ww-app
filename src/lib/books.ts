import { addIsoDays, asIso, daysBetween, formatUk, inSpan, inclusiveDays, monthWindow, weekStartMonday } from "./dates";
import {
  asNumber,
  asRatio,
  averageField,
  averageRatio,
  formatGbpSheet,
  formatPctSheet,
  moneyRound,
  ratioRound,
  sumField,
} from "./format";
import { priceAction, type PriceAction } from "./price-drop";
import { parseSize } from "./upload";

export const BOOK_TAB_NAMES = [
  "Cashflow",
  "KPI Dash",
  "Item Profits",
  "Inventory Tracker",
  "Spending",
  "Product Performance",
  "Purchases",
  "Expenses",
] as const;

export const BUDGET_DEFAULTS = { base: 250, bonus: 50, every: 5 };

export type TabGrid = {
  values: unknown[][];
  display: string[][];
};

export type Tabs = Partial<Record<(typeof BOOK_TAB_NAMES)[number], TabGrid>>;

export type StatusClass = "listed" | "notListed" | "pending" | "sold" | "onHand" | "other";

export type AtHomeGroup = "photos" | "live" | "ship";

export type AtHomeAlert = "" | "photos" | "ship";

export type Pair = {
  rowNumber: number;
  sku: string;
  item: string;
  size: string;
  gender: string;
  status: string;
  statusClass: StatusClass;
  platform: string;
  purchaseDate: string;
  /** Date the pair was delivered and in hand. Empty when the sheet has no received date. */
  receivedDate: string;
  /** Days since receivedDate. Null when that date is missing, so purchase date is never used as a stand-in. */
  daysUnlisted: number | null;
  /** Days since delivery or collection. Null when that date is missing. */
  daysInHand: number | null;
  daysSinceSale: number | null;
  dispatchDate: string;
  atHome: boolean;
  atHomeGroup: AtHomeGroup | null;
  atHomeAlert: AtHomeAlert;
  atHomeAlertLabel: string;
  listingDate: string;
  saleDate: string;
  cost: number | null;
  listedPrice: number | null;
  daysListed: number | null;
  estimatedSale: number | null;
  estimatedProfit: number | null;
  estimatedRoi: number | null;
  needsAttention: boolean;
  attentionReason: string;
  /** Price drop or 30-day dead stock. Empty stage for pending, sold, and fresh listings. */
  priceDrop: PriceAction;
  grade: string;
  seller: string;
  boughtOn: string;
  invoice: string;
  notes: string;
  actualRevenue: number | null;
  actualProfit: number | null;
  actualRoi: number | null;
  actualPlatform: string;
};

export type Sale = {
  rowNumber: number;
  date: string;
  item: string;
  platform: string;
  revenue: number | null;
  cost: number | null;
  profit: number | null;
  roi: number | null;
  sku: string;
  size: string;
};

export type Purchase = {
  rowNumber: number;
  date: string;
  type: string;
  product: string;
  size: string;
  gender: string;
  totalCost: number | null;
  revenueEst: number | null;
  profitEst: number | null;
  roiEst: number | null;
  grade: string;
  seller: string;
  boughtOn: string;
  invoice: string;
  sku: string;
  notes: string;
};

export type Expense = {
  rowNumber: number;
  date: string;
  expense: string;
  category: string;
  cost: number | null;
  paymentMethod: string;
  notes: string;
};

export type WeekPoint = {
  start: string;
  end: string;
  revenue: number;
  cost: number;
  profit: number;
  sales: number;
  spend: number;
  purchases: number;
  expenses: number;
  budget: number;
  bonus: number;
  base: number;
  /** All-time sales counted toward this week's budget. Not the sales made in the week. */
  tierSales: number;
  left: number;
  sheetGoal: number | null;
  sheetLeft: number | null;
};

export type MonthPoint = {
  start: string;
  end: string;
  revenue: number;
  cost: number;
  profit: number;
  sales: number;
  spend: number;
  purchases: number;
  expenses: number;
  netCashflow: number;
};

export type SheetView = {
  name: string;
  headers: string[];
  rows: string[][];
  total: number;
  truncated: boolean;
  missing: boolean;
};

export type BudgetBreakdown = {
  sales: number;
  base: number;
  bonusEach: number;
  every: number;
  sets: number;
  bonus: number;
  budget: number;
  toward: number;
  untilNext: number;
};

export type BooksPayload = {
  today: string;
  warnings: string[];
  rule: { base: number; bonus: number; every: number; week: string; month: string };
  totals: {
    revenue: number;
    costOfGoods: number;
    grossProfit: number;
    grossMargin: number | null;
    roi: number | null;
    netProfit: number;
    salesCount: number;
    avgSell: number | null;
    spend: number;
    purchaseCount: number;
    avgBuy: number | null;
    expenses: number;
    /** Expenses tab rows that are not shoe purchases. Spending goals are not included. */
    nonStockExpenses: number;
    onHandCount: number;
    listedCount: number;
    notListedCount: number;
    pendingCount: number;
    soldCount: number;
    onHandCost: number;
    listedCost: number;
    listedValue: number;
    notListedCost: number;
    pendingCost: number;
    stockCost: number;
    avgDaysListed: number | null;
    /** Average days from listing to sale, on pairs that have sold. */
    avgDaysToSell: number | null;
    estimatedProfit: number;
    estimatedRoi: number | null;
    estimatedCount: number;
    unsoldCount: number;
  };
  thisWeek: BudgetBreakdown & {
    start: string;
    end: string;
    sales: number;
    spend: number;
    purchases: number;
    revenue: number;
    profit: number;
    expenses: number;
    left: number;
    sheetGoal: number | null;
    sheetLeft: number | null;
    daysLeft: number;
    tierSales: number;
  };
  thisMonth: MonthPoint;
  weeks: WeekPoint[];
  months: MonthPoint[];
  pairs: Pair[];
  sales: Sale[];
  purchases: Purchase[];
  expenses: Expense[];
  priorityToList: Pair[];
  slowMovers: Pair[];
  atHome: Pair[];
  latestSales: Sale[];
  sheets: SheetView[];
};

type FieldType = "text" | "date" | "money" | "number" | "ratio";
type Field = { key: string; aliases: string[]; type: FieldType };
type Spec = {
  id: string;
  label: string;
  need: string[];
  also?: string[];
  fields: Field[];
  keep: (rec: Record<string, unknown>) => boolean;
};

const RECEIVED_DATE_ALIASES = [
  "RECEIVED DATE",
  "DATE RECEIVED",
  "DELIVERY DATE",
  "DELIVERED DATE",
  "DATE DELIVERED",
  "IN HAND DATE",
  "DATE IN HAND",
  "ARRIVAL DATE",
  "RECEIVED ON",
  "DELIVERED ON",
  "COLLECTED DATE",
  "DATE COLLECTED",
  "COLLECTED ON",
  "RECEIVED",
  "DELIVERED",
  "COLLECTED",
];

const DISPATCH_DATE_ALIASES = [
  "DISPATCH DATE",
  "DATE DISPATCHED",
  "DISPATCHED DATE",
  "DISPATCHED ON",
  "SHIPPED DATE",
  "DATE SHIPPED",
  "SHIPPED ON",
  "DROPPED OFF DATE",
  "DATE DROPPED OFF",
  "DROP OFF DATE",
  "DROPPED OFF",
  "DISPATCHED",
  "SHIPPED",
];

const INVENTORY_SPEC: Spec = {
  id: "inventory",
  label: "Inventory Tracker",
  need: ["sku"],
  also: ["item", "status"],
  fields: [
    { key: "sku", aliases: ["SKU"], type: "text" },
    { key: "item", aliases: ["ITEM", "Item"], type: "text" },
    { key: "purchaseDate", aliases: ["PURCHASE DATE"], type: "date" },
    { key: "receivedDate", aliases: RECEIVED_DATE_ALIASES, type: "date" },
    { key: "listingDate", aliases: ["LISTING DATE"], type: "date" },
    { key: "saleDate", aliases: ["SALE DATE"], type: "date" },
    { key: "dispatchDate", aliases: DISPATCH_DATE_ALIASES, type: "date" },
    { key: "cost", aliases: ["COST"], type: "money" },
    { key: "daysListed", aliases: ["DAYS LISTED"], type: "number" },
    { key: "listedPrice", aliases: ["LISTED PRICE"], type: "money" },
    { key: "status", aliases: ["STATUS", "Status"], type: "text" },
    { key: "platform", aliases: ["PLATFORM"], type: "text" },
    { key: "notes", aliases: ["NOTES", "NOTE"], type: "text" },
  ],
  keep: (rec) => Boolean(rec.sku || rec.item),
};

const SALES_SPEC: Spec = {
  id: "sales",
  label: "Item Profits",
  need: [],
  also: ["date", "item", "sku"],
  fields: [
    { key: "date", aliases: ["DATE"], type: "date" },
    { key: "item", aliases: ["ITEM SOLD", "ITEM"], type: "text" },
    { key: "platform", aliases: ["PLATFORM"], type: "text" },
    { key: "revenue", aliases: ["REVENUE"], type: "money" },
    { key: "cost", aliases: ["COST PRICE", "COST"], type: "money" },
    { key: "profit", aliases: ["PROFIT"], type: "money" },
    { key: "roi", aliases: ["ROI"], type: "ratio" },
    { key: "sku", aliases: ["SKU"], type: "text" },
  ],
  keep: (rec) => Boolean(rec.date || rec.item || rec.sku),
};

const PURCHASE_SPEC: Spec = {
  id: "purchases",
  label: "Purchases",
  need: [],
  also: ["date", "product", "sku"],
  fields: [
    { key: "date", aliases: ["DATE"], type: "date" },
    { key: "receivedDate", aliases: RECEIVED_DATE_ALIASES, type: "date" },
    { key: "type", aliases: ["TYPE"], type: "text" },
    { key: "product", aliases: ["PRODUCT"], type: "text" },
    { key: "size", aliases: ["SIZE"], type: "text" },
    { key: "gender", aliases: ["GENDER"], type: "text" },
    { key: "totalCost", aliases: ["TOTAL COST", "COST"], type: "money" },
    { key: "revenueEst", aliases: ["REVENUE EST (TOTAL)", "REVENUE EST"], type: "money" },
    { key: "profitEst", aliases: ["PROFIT EST"], type: "money" },
    { key: "roiEst", aliases: ["ROI EST"], type: "ratio" },
    { key: "grade", aliases: ["GRADE"], type: "text" },
    { key: "seller", aliases: ["SELLER"], type: "text" },
    { key: "boughtOn", aliases: ["BOUGHT ON"], type: "text" },
    { key: "invoice", aliases: ["INVOICE"], type: "text" },
    { key: "sku", aliases: ["SKU"], type: "text" },
    { key: "notes", aliases: ["NOTES", "NOTE"], type: "text" },
  ],
  keep: (rec) => Boolean(rec.date || rec.product || rec.sku),
};

const EXPENSE_SPEC: Spec = {
  id: "expenses",
  label: "Expenses",
  need: [],
  also: ["date", "expense"],
  fields: [
    { key: "date", aliases: ["DATE"], type: "date" },
    { key: "expense", aliases: ["EXPENSE"], type: "text" },
    { key: "category", aliases: ["CATEGORY"], type: "text" },
    { key: "cost", aliases: ["COST"], type: "money" },
    { key: "paymentMethod", aliases: ["PAYMENT METHOD"], type: "text" },
    { key: "notes", aliases: ["NOTES"], type: "text" },
  ],
  keep: (rec) => Boolean(rec.date || rec.expense || rec.cost != null),
};

const SPENDING_SPEC: Spec = {
  id: "spending",
  label: "Spending",
  need: ["weekStart"],
  fields: [
    { key: "weekStart", aliases: ["WEEK START"], type: "date" },
    { key: "goal", aliases: ["SPEND GOAL"], type: "money" },
  ],
  keep: (rec) => Boolean(rec.weekStart),
};

function normHeader(value: unknown): string {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .trim()
    .toLowerCase();
}

function normalizeStatus(status: string): string {
  return status
    .replace(/\u00a0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ");
}

/** Awaiting drop-off to a buyer, as opposed to an inbound parcel. */
export function dispatchKind(status: string): "" | "awaiting" | "done" {
  const s = normalizeStatus(status);
  if (!s) return "";
  const awaiting =
    s.includes("awaiting dispatch") ||
    s.includes("to dispatch") ||
    s.includes("not dispatched") ||
    s.includes("awaiting postage") ||
    s.includes("needs postage") ||
    s.includes("needs posting") ||
    s.includes("to ship") ||
    s.includes("needs shipping") ||
    s.includes("ship now") ||
    s.includes("awaiting drop") ||
    s.includes("to drop");
  if (awaiting) return "awaiting";
  if (
    s.includes("dispatched") ||
    s.includes("dispatch") ||
    s.includes("shipped") ||
    s.includes("dropped off") ||
    s.includes("drop off")
  ) {
    return "done";
  }
  return "";
}

export function classifyStatus(status: string): StatusClass {
  const s = normalizeStatus(status);
  if (!s) return "pending";
  if (s.includes("cancel") || s.includes("refund")) return "other";
  if (dispatchKind(s) || s.includes("sold")) return "sold";
  if (
    s.includes("pending") ||
    s.includes("in transit") ||
    s.includes("awaiting delivery") ||
    s.includes("awaiting collection")
  ) {
    return "pending";
  }
  if (
    s.includes("not listed") ||
    s.includes("unlisted") ||
    s.includes("unlist") ||
    s.includes("to list")
  ) {
    return "notListed";
  }
  if (s.includes("available") || s.includes("listed") || s.includes("posted")) return "listed";
  if (s.includes("in stock")) return "onHand";
  return "pending";
}

export function isActionableAttention(pair: { needsAttention?: boolean; statusClass: StatusClass }): boolean {
  return Boolean(pair.needsAttention) && pair.statusClass !== "pending" && pair.statusClass !== "sold" && pair.statusClass !== "other";
}

export const STOCK_FILTERS: {
  id: string;
  label: string;
  match: (pair: { statusClass: StatusClass; needsAttention?: boolean }) => boolean;
}[] = [
  { id: "all", label: "All", match: () => true },
  {
    id: "onhand",
    label: "On hand",
    match: (pair) => pair.statusClass === "listed" || pair.statusClass === "notListed" || pair.statusClass === "onHand",
  },
  { id: "listed", label: "Listed", match: (pair) => pair.statusClass === "listed" },
  { id: "not", label: "Not listed", match: (pair) => pair.statusClass === "notListed" },
  { id: "attention", label: "Attention", match: (pair) => isActionableAttention(pair) },
  { id: "pending", label: "Pending", match: (pair) => pair.statusClass === "pending" },
  { id: "sold", label: "Sold", match: (pair) => pair.statusClass === "sold" },
];

const STOCK_EXPENSE_CATEGORY =
  /^(stock|inventory|shoes|trainers|sneakers|pairs|purchases|purchase|cost of goods|cogs)$/i;

/**
 * Expenses-tab rows that are not shoe purchases.
 * Packaging, labels, fees, supplies, cleaning products, subscriptions, and other costs count.
 * A category named Stock (or Purchases, Inventory, …) does not, so unsold pairs are not deducted twice.
 * The Spending tab is a weekly stock-budget goal, not an expense, and is never passed here.
 */
export function isNonStockExpense(row: { category?: string | null; expense?: string | null }): boolean {
  const category = String(row.category || "").trim();
  const name = String(row.expense || "").trim();
  if (!category && !name) return false;
  return !STOCK_EXPENSE_CATEGORY.test(category);
}

const STARTUP_DESCRIPTION = /^start[\s-]?ups?\s+costs?$/i;
const STARTUP_CATEGORY = /^start[\s-]?ups?\b/i;

/**
 * One-off setup on the Expenses tab. Description "Startup cost", or a category such as Startup.
 * Estimated profit leaves these out. Every other non-stock expense is still deducted.
 */
export function isStartupCost(row: { category?: string | null; expense?: string | null }): boolean {
  const category = String(row.category || "").trim();
  const name = String(row.expense || "").trim();
  return STARTUP_DESCRIPTION.test(name) || STARTUP_CATEGORY.test(category);
}

/**
 * Weekly purchase budget.
 * Pass all-time cumulative sales, not the sales made inside one week:
 * base + bonus * floor(allTimeSales / every). With the defaults that is £250,
 * £300 from 5 sales, and £350 from 10.
 */
export function budgetForSales(salesCount: number, base: number, bonus: number, every: number): BudgetBreakdown {
  const sales = Math.max(0, Math.floor(Number(salesCount) || 0));
  const step = every > 0 ? every : 5;
  const sets = Math.floor(sales / step);
  const toward = sales % step;
  const extra = sets * bonus;
  return {
    sales,
    base,
    bonusEach: bonus,
    every: step,
    sets,
    bonus: moneyRound(extra),
    budget: moneyRound(base + extra),
    toward,
    untilNext: toward === 0 ? step : step - toward,
  };
}

function castField(type: FieldType, value: unknown, display: string): unknown {
  if (type === "text") {
    const shown = display.trim();
    if (shown) return shown;
    return value == null ? "" : String(value).trim();
  }
  if (type === "date") return asIso(value) || asIso(display);
  if (type === "ratio") return asRatio(value, display);
  return asNumber(value, display);
}

function findHeader(display: string[][], spec: Spec) {
  const limit = Math.min(display.length, 15);
  let best: { rowIndex: number; columns: Record<string, number>; hits: number } | null = null;
  for (let r = 0; r < limit; r += 1) {
    const row = display[r] || [];
    const columns: Record<string, number> = {};
    let hits = 0;
    for (const field of spec.fields) {
      let idx = -1;
      for (const alias of field.aliases) {
        const wanted = normHeader(alias);
        idx = row.findIndex((cell) => normHeader(cell) === wanted);
        if (idx !== -1) break;
      }
      if (idx !== -1) {
        columns[field.key] = idx;
        hits += 1;
      }
    }
    const needOk = spec.need.every((key) => columns[key] != null);
    const also = spec.also || [];
    const alsoOk = !also.length || also.some((key) => columns[key] != null);
    if (needOk && alsoOk && (!best || hits > best.hits)) {
      best = { rowIndex: r, columns, hits };
    }
  }
  return best;
}

function readRecords(tab: TabGrid | undefined, spec: Spec): { records: Record<string, unknown>[]; error?: string; missing?: boolean; fieldsFound: string[] } {
  if (!tab || !tab.display?.length) return { records: [], missing: !tab, fieldsFound: [] };
  const found = findHeader(tab.display, spec);
  if (!found) return { records: [], error: `Could not find the header row on ${spec.label}.`, fieldsFound: [] };
  const records: Record<string, unknown>[] = [];
  for (let r = found.rowIndex + 1; r < tab.display.length; r += 1) {
    const rec: Record<string, unknown> = { rowNumber: r + 1 };
    for (const field of spec.fields) {
      const idx = found.columns[field.key];
      if (idx == null) {
        rec[field.key] = field.type === "text" || field.type === "date" ? "" : null;
        continue;
      }
      const value = tab.values[r] ? tab.values[r][idx] : "";
      const shown = tab.display[r] ? tab.display[r][idx] : "";
      rec[field.key] = castField(field.type, value, shown || "");
    }
    if (!spec.keep(rec)) continue;
    records.push(rec);
    if (records.length >= 2000) break;
  }
  return { records, fieldsFound: Object.keys(found.columns) };
}

/** Days in hand since delivery. Missing or future dates do not fall back to the purchase date. */
export function daysSinceReceived(receivedOn: string, today: string): number | null {
  if (!receivedOn || !today || receivedOn > today) return null;
  return Math.max(0, daysBetween(receivedOn, today));
}

/** Neutral copy when a Not Listed pair has no received date, otherwise the exact in-hand age. */
export function unlistedHoldingLabel(statusClass: StatusClass, daysUnlisted: number | null): string {
  if (statusClass !== "notListed") return "";
  if (daysUnlisted == null) return "Ready to shoot";
  return `Unlisted for ${daysUnlisted} ${daysUnlisted === 1 ? "day" : "days"}`;
}

/** Photo SLA is strictly over 2 days (48 hours) in hand. */
export const PHOTO_OVERDUE_AFTER_DAYS = 2;
/** A sold pair still at home is past 24 hours once the sale date is no longer today. */
export const DISPATCH_OVERDUE_AFTER_DAYS = 1;
export const PHOTO_OVERDUE_LABEL = "Over 2 days — needs photos";
export const DISPATCH_OVERDUE_LABEL = "Sold > 24h — ship now";

export function daysInHandLabel(days: number | null): string {
  if (days == null) return "Delivery not recorded";
  if (days === 0) return "Arrived today";
  if (days === 1) return "1 day in hand";
  return `${days} days in hand`;
}

export type AtHomeInput = {
  status: string;
  statusClass: StatusClass;
  receivedDate: string;
  saleDate: string;
  dispatchDate: string;
  /** True when the inventory sheet has a dispatch, shipped, or dropped-off column. */
  dispatchTracked: boolean;
};

export type AtHomeFacts = {
  atHome: boolean;
  atHomeGroup: AtHomeGroup | null;
  daysInHand: number | null;
  daysSinceSale: number | null;
  atHomeAlert: AtHomeAlert;
  atHomeAlertLabel: string;
};

/**
 * Pairs physically in the house: not listed, live, or sold and not yet dispatched.
 * Pending inbound buys and completed (dispatched) sales stay out.
 * Age uses the received date only. A missing date does not fall back to purchase date,
 * and it does not trip the 48-hour photo alert.
 */
export function atHomeFacts(pair: AtHomeInput, today: string): AtHomeFacts {
  const daysInHand = daysSinceReceived(pair.receivedDate, today);
  const daysSinceSale = daysSinceReceived(pair.saleDate, today);
  const kind = dispatchKind(pair.status);
  const shipped = kind === "done" || (pair.statusClass === "sold" && Boolean(pair.dispatchDate));
  const awaitingDispatch =
    !shipped &&
    (kind === "awaiting" || (pair.statusClass === "sold" && pair.dispatchTracked && !pair.dispatchDate));
  let atHomeGroup: AtHomeGroup | null = null;
  if (pair.statusClass !== "pending" && pair.statusClass !== "other") {
    if (awaitingDispatch) atHomeGroup = "ship";
    else if (pair.statusClass === "notListed") atHomeGroup = "photos";
    else if (pair.statusClass === "listed" || pair.statusClass === "onHand") atHomeGroup = "live";
  }
  let atHomeAlert: AtHomeAlert = "";
  let atHomeAlertLabel = "";
  if (atHomeGroup === "photos" && daysInHand != null && daysInHand > PHOTO_OVERDUE_AFTER_DAYS) {
    atHomeAlert = "photos";
    atHomeAlertLabel = PHOTO_OVERDUE_LABEL;
  }
  if (atHomeGroup === "ship" && daysSinceSale != null && daysSinceSale >= DISPATCH_OVERDUE_AFTER_DAYS) {
    atHomeAlert = "ship";
    atHomeAlertLabel = DISPATCH_OVERDUE_LABEL;
  }
  return {
    atHome: atHomeGroup != null,
    atHomeGroup,
    daysInHand,
    daysSinceSale,
    atHomeAlert,
    atHomeAlertLabel,
  };
}

export const AT_HOME_FILTERS: {
  id: string;
  label: string;
  match: (pair: { atHomeGroup: AtHomeGroup | null }) => boolean;
}[] = [
  { id: "all", label: "All at home", match: (pair) => pair.atHomeGroup != null },
  { id: "photos", label: "Needs photos", match: (pair) => pair.atHomeGroup === "photos" },
  { id: "live", label: "Live at home", match: (pair) => pair.atHomeGroup === "live" },
  { id: "ship", label: "Sold — ship now", match: (pair) => pair.atHomeGroup === "ship" },
];

export function resolveDaysListed(
  listedOn: string,
  soldOn: string,
  sheetDays: number | null,
  today: string,
): number | null {
  if (typeof sheetDays === "number" && Number.isFinite(sheetDays)) return Math.max(0, Math.round(sheetDays));
  if (!listedOn) return null;
  const end = soldOn || today;
  if (!end || end < listedOn) return null;
  return Math.max(0, daysBetween(listedOn, end));
}

function attentionFor(
  pair: Pick<Pair, "statusClass" | "daysListed" | "daysUnlisted" | "estimatedSale" | "cost" | "priceDrop">,
) {
  if (pair.statusClass === "sold" || pair.statusClass === "pending" || pair.statusClass === "other") {
    return { needsAttention: false, attentionReason: "" };
  }
  if (pair.priceDrop.stage === "dead" || pair.priceDrop.stage === "drop") {
    return { needsAttention: true, attentionReason: pair.priceDrop.label };
  }
  if (pair.statusClass === "notListed" && pair.daysUnlisted != null && pair.daysUnlisted >= 7) {
    return { needsAttention: true, attentionReason: unlistedHoldingLabel(pair.statusClass, pair.daysUnlisted) };
  }
  if (pair.estimatedSale == null && pair.cost != null) {
    return { needsAttention: true, attentionReason: "No sale estimate" };
  }
  return { needsAttention: false, attentionReason: "" };
}

function presentSheet(name: string, display: string[][] | undefined): SheetView {
  const rows = (display || [])
    .map((row) =>
      (row || []).map((cell) => {
        const text = String(cell ?? "").trim();
        return text.length > 300 ? `${text.slice(0, 297)}...` : text;
      }),
    )
    .filter((row) => row.some((cell) => cell !== ""));
  if (!rows.length) return { name, headers: [], rows: [], total: 0, truncated: false, missing: false };
  let lastCol = 0;
  for (const row of rows) {
    for (let i = row.length - 1; i >= 0; i -= 1) {
      if (row[i] !== "") {
        if (i + 1 > lastCol) lastCol = i + 1;
        break;
      }
    }
  }
  const trimmed = rows.map((row) => Array.from({ length: lastCol }, (_, i) => row[i] || ""));
  let body = trimmed.slice(1);
  const truncated = body.length > 160;
  if (truncated) body = body.slice(0, 160);
  return { name, headers: trimmed[0], rows: body, total: trimmed.length - 1, truncated, missing: false };
}

function enumerateWeeks(firstIso: string, lastIso: string): string[] {
  const weeks: string[] = [];
  let cursor = weekStartMonday(firstIso);
  const last = weekStartMonday(lastIso);
  let guard = 0;
  while (cursor <= last && guard < 120) {
    weeks.push(cursor);
    cursor = addIsoDays(cursor, 7);
    guard += 1;
  }
  return weeks.length > 80 ? weeks.slice(-80) : weeks;
}

function enumerateMonths(firstIso: string, lastIso: string) {
  const months: { start: string; end: string }[] = [];
  let cursor = monthWindow(firstIso).start;
  const last = monthWindow(lastIso).start;
  let guard = 0;
  while (cursor <= last && guard < 36) {
    const window = monthWindow(cursor);
    months.push(window);
    cursor = addIsoDays(window.end, 1);
    guard += 1;
  }
  return months;
}

function goalFor(goals: { weekStart: string; goal: number | null }[], start: string): number | null {
  const hit = goals.find((goal) => goal.weekStart === start && goal.goal != null);
  return hit ? hit.goal : null;
}

export function buildPayload(
  tabs: Tabs,
  options: { today?: string; budgetBase?: number; budgetBonus?: number; budgetEvery?: number } = {},
): BooksPayload {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(options.today || "") ? options.today! : "1970-01-01";
  let base = options.budgetBase != null ? Number(options.budgetBase) : BUDGET_DEFAULTS.base;
  let bonus = options.budgetBonus != null ? Number(options.budgetBonus) : BUDGET_DEFAULTS.bonus;
  let every = options.budgetEvery != null ? Number(options.budgetEvery) : BUDGET_DEFAULTS.every;
  if (!Number.isFinite(base) || base < 0) base = BUDGET_DEFAULTS.base;
  if (!Number.isFinite(bonus) || bonus < 0) bonus = BUDGET_DEFAULTS.bonus;
  if (!Number.isFinite(every) || every < 1) every = BUDGET_DEFAULTS.every;

  const warnings: string[] = [];
  const inventoryRead = readRecords(tabs["Inventory Tracker"], INVENTORY_SPEC);
  const salesRead = readRecords(tabs["Item Profits"], SALES_SPEC);
  const purchaseRead = readRecords(tabs.Purchases, PURCHASE_SPEC);
  const expenseRead = readRecords(tabs.Expenses, EXPENSE_SPEC);
  const spendingRead = readRecords(tabs.Spending, SPENDING_SPEC);

  for (const [read, name] of [
    [inventoryRead, "Inventory Tracker"],
    [salesRead, "Item Profits"],
    [purchaseRead, "Purchases"],
    [expenseRead, "Expenses"],
    [spendingRead, "Spending"],
  ] as const) {
    if (!tabs[name]) warnings.push(`Missing tab: ${name}`);
    else if (read.error) warnings.push(read.error);
  }
  for (const name of ["Cashflow", "KPI Dash", "Product Performance"] as const) {
    if (!tabs[name]) warnings.push(`Missing tab: ${name}`);
  }

  const sales: Sale[] = (salesRead.records || []).map((rec) => {
    const revenue = rec.revenue as number | null;
    const cost = rec.cost as number | null;
    let profit = rec.profit as number | null;
    let roi = rec.roi as number | null;
    if (profit == null && revenue != null && cost != null) profit = moneyRound(revenue - cost);
    if (roi == null && profit != null && cost) roi = profit / cost;
    const item = String(rec.item || "");
    return {
      rowNumber: Number(rec.rowNumber),
      date: String(rec.date || ""),
      item,
      platform: String(rec.platform || ""),
      revenue,
      cost,
      profit,
      roi,
      sku: String(rec.sku || ""),
      size: parseSize(item),
    };
  });

  const purchases: Purchase[] = (purchaseRead.records || []).map((rec) => {
    const totalCost = rec.totalCost as number | null;
    const revenueEst = rec.revenueEst as number | null;
    let profitEst = rec.profitEst as number | null;
    let roiEst = rec.roiEst as number | null;
    if (profitEst == null && revenueEst != null && totalCost != null) profitEst = moneyRound(revenueEst - totalCost);
    if (roiEst == null && profitEst != null && totalCost) roiEst = profitEst / totalCost;
    const sizeRaw = String(rec.size || "");
    return {
      rowNumber: Number(rec.rowNumber),
      date: String(rec.date || ""),
      type: String(rec.type || ""),
      product: String(rec.product || ""),
      size: parseSize(sizeRaw) || sizeRaw,
      gender: String(rec.gender || ""),
      totalCost,
      revenueEst,
      profitEst,
      roiEst,
      grade: String(rec.grade || ""),
      seller: String(rec.seller || ""),
      boughtOn: String(rec.boughtOn || ""),
      invoice: String(rec.invoice || ""),
      sku: String(rec.sku || ""),
      notes: String(rec.notes || ""),
    };
  });

  const expenses: Expense[] = (expenseRead.records || []).map((rec) => ({
    rowNumber: Number(rec.rowNumber),
    date: String(rec.date || ""),
    expense: String(rec.expense || ""),
    category: String(rec.category || ""),
    cost: rec.cost as number | null,
    paymentMethod: String(rec.paymentMethod || ""),
    notes: String(rec.notes || ""),
  }));

  const goals = (spendingRead.records || []).map((rec) => ({
    weekStart: String(rec.weekStart || ""),
    goal: rec.goal as number | null,
  }));

  const purchaseBySku = new Map<string, Purchase>();
  const receivedBySku = new Map<string, string>();
  for (const rec of purchaseRead.records || []) {
    const sku = String(rec.sku || "");
    const received = String(rec.receivedDate || "");
    if (sku && received && !receivedBySku.has(sku)) receivedBySku.set(sku, received);
  }
  for (const purchase of purchases) {
    if (purchase.sku && !purchaseBySku.has(purchase.sku)) purchaseBySku.set(purchase.sku, purchase);
  }
  const saleBySku = new Map<string, Sale>();
  for (const sale of sales) {
    if (sale.sku) saleBySku.set(sale.sku, sale);
  }

  const dispatchTracked = inventoryRead.fieldsFound.includes("dispatchDate");
  const pairs: Pair[] = (inventoryRead.records || []).map((rec) => {
    const item = String(rec.item || "");
    const status = String(rec.status || "");
    const statusClass = classifyStatus(status);
    const sku = String(rec.sku || "");
    const purchase = purchaseBySku.get(sku);
    const sale = saleBySku.get(sku);
    const cost = (rec.cost as number | null) ?? purchase?.totalCost ?? null;
    const listedPrice = rec.listedPrice as number | null;
    let estimatedSale = purchase?.revenueEst ?? null;
    if (estimatedSale == null && statusClass === "listed" && listedPrice != null) estimatedSale = listedPrice;
    const estimatedProfit =
      estimatedSale != null && cost != null ? moneyRound(estimatedSale - cost) : purchase?.profitEst ?? null;
    const estimatedRoi =
      estimatedProfit != null && cost ? estimatedProfit / cost : purchase?.roiEst ?? null;
    const listingDate = String(rec.listingDate || "");
    const saleDate = String(rec.saleDate || "");
    const purchaseDate = String(rec.purchaseDate || purchase?.date || "");
    const receivedDate = String(rec.receivedDate || "") || receivedBySku.get(sku) || "";
    const dispatchDate = String(rec.dispatchDate || "");
    const daysListed = resolveDaysListed(listingDate, saleDate, rec.daysListed as number | null, today);
    const daysUnlisted = statusClass === "notListed" ? daysSinceReceived(receivedDate, today) : null;
    const house = atHomeFacts(
      {
        status,
        statusClass,
        receivedDate,
        saleDate,
        dispatchDate,
        dispatchTracked,
      },
      today,
    );
    const drop = priceAction({ statusClass, daysListed, listedPrice, cost });
    const attention = attentionFor({
      statusClass,
      daysListed,
      daysUnlisted,
      estimatedSale,
      cost,
      priceDrop: drop,
    });
    return {
      rowNumber: Number(rec.rowNumber),
      sku,
      item,
      size: purchase?.size || parseSize(item),
      gender: purchase?.gender || "",
      status: status || (statusClass === "other" ? "" : status),
      statusClass,
      platform: String(rec.platform || ""),
      purchaseDate,
      receivedDate,
      daysUnlisted,
      daysInHand: house.daysInHand,
      daysSinceSale: house.daysSinceSale,
      dispatchDate,
      atHome: house.atHome,
      atHomeGroup: house.atHomeGroup,
      atHomeAlert: house.atHomeAlert,
      atHomeAlertLabel: house.atHomeAlertLabel,
      listingDate,
      saleDate,
      cost,
      listedPrice,
      daysListed,
      estimatedSale,
      estimatedProfit,
      estimatedRoi,
      needsAttention: attention.needsAttention,
      attentionReason: attention.attentionReason,
      priceDrop: drop,
      grade: purchase?.grade || "",
      seller: purchase?.seller || "",
      boughtOn: purchase?.boughtOn || "",
      invoice: purchase?.invoice || "",
      notes: String(rec.notes || purchase?.notes || ""),
      actualRevenue: sale?.revenue ?? null,
      actualProfit: sale?.profit ?? null,
      actualRoi: sale?.roi ?? null,
      actualPlatform: sale?.platform || "",
    };
  });

  const listed = pairs.filter((row) => row.statusClass === "listed");
  const notListed = pairs.filter((row) => row.statusClass === "notListed");
  const pending = pairs.filter((row) => row.statusClass === "pending");
  const onHand = pairs.filter((row) => row.statusClass === "listed" || row.statusClass === "notListed" || row.statusClass === "onHand");
  const unsold = [...onHand, ...pending];
  const soldRows = pairs.filter((row) => row.statusClass === "sold");
  const unsoldWithEstimate = unsold.filter((row) => row.estimatedProfit != null && row.estimatedRoi != null);

  const revenue = sumField(sales, "revenue");
  const costOfGoods = sumField(sales, "cost");
  const grossProfit = moneyRound(revenue - costOfGoods);
  const expenseTotal = sumField(expenses, "cost");
  const spend = sumField(purchases, "totalCost");

  const dates: string[] = [];
  for (const row of sales) if (row.date) dates.push(row.date);
  for (const row of purchases) if (row.date) dates.push(row.date);
  for (const row of expenses) if (row.date) dates.push(row.date);
  const firstDate = dates.length ? [...dates].sort()[0] : today;

  const nonStockExpenses = expenses.filter((row) => isNonStockExpense(row));

  /** All-time sales up to the end of a week. Undated sales count only in the week that contains today. */
  const tierSalesAsOf = (end: string): number => {
    let count = 0;
    for (const row of sales) {
      if (!row.date) {
        if (end >= today) count += 1;
      } else if (row.date <= end) count += 1;
    }
    return count;
  };

  const weekSlice = (start: string): WeekPoint => {
    const end = addIsoDays(start, 6);
    const weekSales = sales.filter((row) => inSpan(row.date, start, end));
    const weekBuys = purchases.filter((row) => inSpan(row.date, start, end));
    const weekCosts = expenses.filter((row) => inSpan(row.date, start, end) && isNonStockExpense(row));
    const weekRevenue = sumField(weekSales, "revenue");
    const weekCost = sumField(weekSales, "cost");
    const weekProfit = moneyRound(weekRevenue - weekCost);
    const weekSpend = sumField(weekBuys, "totalCost");
    const weekExpenses = sumField(weekCosts, "cost");
    const tierSales = tierSalesAsOf(end);
    const budget = budgetForSales(tierSales, base, bonus, every);
    const sheetGoal = goalFor(goals, start);
    return {
      start,
      end,
      revenue: weekRevenue,
      cost: weekCost,
      profit: weekProfit,
      sales: weekSales.length,
      spend: weekSpend,
      purchases: weekBuys.length,
      expenses: weekExpenses,
      budget: budget.budget,
      bonus: budget.bonus,
      base: budget.base,
      tierSales,
      left: moneyRound(budget.budget - weekSpend),
      sheetGoal,
      sheetLeft: sheetGoal == null ? null : moneyRound(sheetGoal - weekSpend),
    };
  };

  const weeks = enumerateWeeks(firstDate, today).map(weekSlice);
  const currentStart = weekStartMonday(today);
  let current = weeks.find((week) => week.start === currentStart);
  if (!current) {
    current = weekSlice(currentStart);
    weeks.push(current);
  }
  const currentBudget = budgetForSales(current.tierSales, base, bonus, every);

  const months = enumerateMonths(firstDate, today).map((window) => {
    const monthSales = sales.filter((row) => inSpan(row.date, window.start, window.end));
    const monthBuys = purchases.filter((row) => inSpan(row.date, window.start, window.end));
    const monthCosts = expenses.filter((row) => inSpan(row.date, window.start, window.end) && isNonStockExpense(row));
    const monthRevenue = sumField(monthSales, "revenue");
    const monthCost = sumField(monthSales, "cost");
    const monthProfit = moneyRound(monthRevenue - monthCost);
    const monthSpend = sumField(monthBuys, "totalCost");
    const monthExpenses = sumField(monthCosts, "cost");
    return {
      start: window.start,
      end: window.end,
      revenue: monthRevenue,
      cost: monthCost,
      profit: monthProfit,
      sales: monthSales.length,
      spend: monthSpend,
      purchases: monthBuys.length,
      expenses: monthExpenses,
      netCashflow: moneyRound(monthRevenue - monthSpend - monthExpenses),
    };
  });
  const thisMonthWindow = monthWindow(today);
  const monthHit = months.find((month) => month.start === thisMonthWindow.start);

  const sheets = BOOK_TAB_NAMES.map((name) => {
    if (!tabs[name]) return { name, headers: [], rows: [], total: 0, truncated: false, missing: true };
    return presentSheet(name, tabs[name]?.display);
  });

  const atHome = pairs
    .filter((row) => row.atHome)
    .sort((a, b) => {
      const alert = Number(Boolean(b.atHomeAlert)) - Number(Boolean(a.atHomeAlert));
      const group = (a.atHomeGroup === "photos" ? 0 : a.atHomeGroup === "live" ? 1 : 2) - (b.atHomeGroup === "photos" ? 0 : b.atHomeGroup === "live" ? 1 : 2);
      return alert || group || (b.daysInHand ?? -1) - (a.daysInHand ?? -1) || a.sku.localeCompare(b.sku);
    });
  const priorityToList = [...notListed]
    .sort((a, b) => (b.estimatedRoi ?? -Infinity) - (a.estimatedRoi ?? -Infinity))
    .slice(0, 5);
  const slowMovers = [...listed]
    .filter((row) => row.daysListed != null)
    .sort((a, b) => (b.daysListed || 0) - (a.daysListed || 0))
    .slice(0, 5);
  const latestSales = [...sales].sort((a, b) => b.date.localeCompare(a.date) || b.sku.localeCompare(a.sku)).slice(0, 5);

  return {
    today,
    warnings: warnings.filter((item, index, list) => item && list.indexOf(item) === index),
    rule: { base, bonus, every, week: "Monday 00:00 to Sunday 23:59 UK time", month: "12th to the 11th" },
    totals: {
      revenue,
      costOfGoods,
      grossProfit,
      grossMargin: ratioRound(revenue ? grossProfit / revenue : null),
      roi: ratioRound(costOfGoods ? grossProfit / costOfGoods : null),
      netProfit: moneyRound(grossProfit - expenseTotal),
      salesCount: sales.length,
      avgSell: averageField(sales, "revenue"),
      spend,
      purchaseCount: purchases.length,
      avgBuy: averageField(purchases, "totalCost"),
      expenses: expenseTotal,
      nonStockExpenses: sumField(nonStockExpenses, "cost"),
      onHandCount: onHand.length,
      listedCount: listed.length,
      notListedCount: notListed.length,
      pendingCount: pending.length,
      soldCount: soldRows.length,
      onHandCost: sumField(onHand, "cost"),
      listedCost: sumField(listed, "cost"),
      listedValue: sumField(listed, "listedPrice"),
      notListedCost: sumField(notListed, "cost"),
      pendingCost: sumField(pending, "cost"),
      stockCost: moneyRound(sumField(onHand, "cost") + sumField(pending, "cost")),
      avgDaysListed: averageField(listed, "daysListed"),
      avgDaysToSell: averageField(soldRows, "daysListed"),
      estimatedProfit: sumField(unsoldWithEstimate, "estimatedProfit"),
      estimatedRoi: ratioRound(averageRatio(unsoldWithEstimate, "estimatedRoi")),
      estimatedCount: unsoldWithEstimate.length,
      unsoldCount: unsold.length,
    },
    thisWeek: {
      start: current.start,
      end: current.end,
      sales: current.sales,
      spend: current.spend,
      purchases: current.purchases,
      revenue: current.revenue,
      profit: current.profit,
      expenses: current.expenses,
      budget: currentBudget.budget,
      bonus: currentBudget.bonus,
      base: currentBudget.base,
      sets: currentBudget.sets,
      toward: currentBudget.toward,
      untilNext: currentBudget.untilNext,
      every: currentBudget.every,
      bonusEach: currentBudget.bonusEach,
      left: moneyRound(currentBudget.budget - current.spend),
      sheetGoal: current.sheetGoal,
      sheetLeft: current.sheetLeft,
      daysLeft: inclusiveDays(today, current.end),
      tierSales: current.tierSales,
    },
    thisMonth: monthHit || {
      start: thisMonthWindow.start,
      end: thisMonthWindow.end,
      revenue: 0,
      cost: 0,
      profit: 0,
      sales: 0,
      spend: 0,
      purchases: 0,
      expenses: 0,
      netCashflow: 0,
    },
    weeks,
    months,
    pairs,
    sales,
    purchases,
    expenses,
    priorityToList,
    slowMovers,
    atHome,
    latestSales,
    sheets,
  };
}

function sheetFrom(name: string, headers: string[], rows: string[][]): SheetView {
  return { name, headers, rows, total: rows.length, truncated: false, missing: false };
}

function modelName(item: string): string {
  return item.split(" - ")[0] || "Unknown";
}

export function illustrateSheets(payload: BooksPayload): SheetView[] {
  const weeks = payload.weeks || [];
  const months = payload.months || [];
  const inventory = payload.pairs || [];
  const sales = payload.sales || [];
  const purchases = payload.purchases || [];
  const totals = payload.totals;

  const cashRows = months.map((month) => {
    const outlay = moneyRound((month.spend || 0) + (month.expenses || 0));
    return [
      formatUk(month.start),
      formatUk(month.end),
      formatGbpSheet(month.revenue),
      formatGbpSheet(month.cost),
      formatGbpSheet(month.profit),
      formatPctSheet(month.cost ? month.profit / month.cost : null),
      formatGbpSheet(month.spend),
      formatGbpSheet(month.expenses),
      formatGbpSheet(outlay),
      formatGbpSheet(month.netCashflow),
      String(month.sales || 0),
      String(month.purchases || 0),
    ];
  });

  const kpiRows = weeks.map((week) => {
    const listedCount = inventory.filter((row) => inSpan(row.listingDate, week.start, week.end)).length;
    return [
      formatUk(week.start),
      formatGbpSheet(week.revenue),
      String(week.sales),
      formatGbpSheet(week.sales ? week.revenue / week.sales : null),
      formatGbpSheet(week.spend),
      String(week.purchases),
      formatGbpSheet(week.purchases ? week.spend / week.purchases : null),
      formatGbpSheet(week.profit),
      formatGbpSheet(moneyRound(week.profit - week.expenses)),
      formatPctSheet(week.cost ? week.profit / week.cost : null),
      formatPctSheet(listedCount ? week.sales / listedCount : null),
    ];
  });

  const spendRows = weeks.map((week) => {
    const buys = purchases.filter((row) => inSpan(row.date, week.start, week.end));
    const est = sumField(buys, "revenueEst");
    const roi = week.spend ? (est - week.spend) / week.spend : null;
    return [
      formatUk(week.start),
      formatUk(week.end),
      week.sheetGoal == null ? "" : formatGbpSheet(week.sheetGoal),
      formatGbpSheet(week.spend),
      formatGbpSheet(est),
      String(week.purchases),
      formatPctSheet(roi),
      week.sheetLeft == null ? "" : formatGbpSheet(week.sheetLeft),
    ];
  });

  type Bucket = {
    model: string;
    brand: string;
    bought: number;
    listed: number;
    sold: number;
    costSum: number;
    costN: number;
    saleSum: number;
    saleN: number;
    profitSum: number;
    profitN: number;
    daysSum: number;
    daysN: number;
  };
  const models = new Map<string, Bucket>();
  const bucket = (name: string) => {
    let item = models.get(name);
    if (!item) {
      item = {
        model: name,
        brand: name.split(" ")[0] || "",
        bought: 0,
        listed: 0,
        sold: 0,
        costSum: 0,
        costN: 0,
        saleSum: 0,
        saleN: 0,
        profitSum: 0,
        profitN: 0,
        daysSum: 0,
        daysN: 0,
      };
      models.set(name, item);
    }
    return item;
  };
  for (const row of inventory) {
    const item = bucket(modelName(row.item));
    item.bought += 1;
    if (row.listingDate) item.listed += 1;
    if (row.statusClass === "sold") item.sold += 1;
    if (row.cost != null) {
      item.costSum += row.cost;
      item.costN += 1;
    }
    if (row.statusClass === "sold" && row.daysListed != null) {
      item.daysSum += row.daysListed;
      item.daysN += 1;
    }
  }
  for (const row of sales) {
    const item = bucket(modelName(row.item));
    if (row.revenue != null) {
      item.saleSum += row.revenue;
      item.saleN += 1;
    }
    if (row.profit != null) {
      item.profitSum += row.profit;
      item.profitN += 1;
    }
  }
  const productRows = [...models.values()]
    .filter((item) => item.bought || item.sold)
    .sort((a, b) => b.sold - a.sold || b.bought - a.bought)
    .map((item) => [
      item.model,
      item.brand,
      String(item.bought),
      String(item.listed),
      String(item.sold),
      formatPctSheet(item.listed ? item.sold / item.listed : null),
      formatGbpSheet(item.costN ? item.costSum / item.costN : null),
      formatGbpSheet(item.saleN ? item.saleSum / item.saleN : null),
      formatGbpSheet(item.profitN ? item.profitSum / item.profitN : null),
      item.daysN ? String(moneyRound(item.daysSum / item.daysN)) : "",
    ]);

  const allTime = [
    ["TOTAL REVENUE", formatGbpSheet(totals.revenue)],
    ["COST OF PRODUCTS SOLD", formatGbpSheet(totals.costOfGoods)],
    ["GROSS PROFIT", formatGbpSheet(totals.grossProfit)],
    ["GROSS ROI", formatPctSheet(totals.roi)],
    ["ITEMS SOLD", String(totals.salesCount)],
    ["AVG SALE PRICE", formatGbpSheet(totals.avgSell)],
    ["STOCK SPEND", formatGbpSheet(totals.spend)],
    ["EXPENSES", formatGbpSheet(totals.expenses)],
    ["NET PROFIT", formatGbpSheet(totals.netProfit)],
    ["ESTIMATED PROFIT (UNSOLD)", formatGbpSheet(totals.estimatedProfit)],
    ["ESTIMATED ROI (UNSOLD)", formatPctSheet(totals.estimatedRoi)],
    ["ACTIVE STOCK", String(totals.listedCount)],
    ["NOT LISTED", String(totals.notListedCount)],
    ["PENDING", String(totals.pendingCount)],
    ["STOCK COST", formatGbpSheet(totals.stockCost)],
  ];

  return [
    sheetFrom(
      "Cashflow",
      ["MONTH START (12th)", "MONTH END (11th)", "REVENUE", "COST OF PRODUCTS SOLD", "GROSS PROFIT", "ROI", "STOCK PURCHASES", "EXPENSES", "TOTAL EXPENDITURE", "NET CASHFLOW", "ITEMS SOLD", "ITEMS PURCHASED"],
      cashRows,
    ),
    sheetFrom(
      "KPI Dash",
      ["WEEK START", "REVENUE", "ITEMS SOLD", "ASP", "SPENDING", "ITEMS PURCHASED", "ACPI", "GROSS PROF", "NET PROF", "ROI % (GROSS)", "STR", "", "ALL-TIME KPIs", ""],
      kpiRows.map((row, index) => row.concat(["", allTime[index]?.[0] || "", allTime[index]?.[1] || ""])),
    ),
    sheetFrom(
      "Spending",
      ["WEEK START", "WEEK END", "SPEND GOAL", "ACT SPEND", "EST REV", "TOTAL ITEMS", "EST ROI", "LEFT VS GOAL"],
      spendRows,
    ),
    sheetFrom(
      "Product Performance",
      ["MODEL", "BRAND", "PAIRS BOUGHT", "PAIRS LISTED", "PAIRS SOLD", "STR", "AVG COP", "AVG SALE", "PROFIT / PAIR", "AVG DAYS"],
      productRows,
    ),
  ];
}

export function applyIllustratedSheets(payload: BooksPayload): BooksPayload {
  const illustrated = illustrateSheets(payload);
  const byName = new Map(payload.sheets.map((sheet) => [sheet.name, sheet]));
  for (const sheet of illustrated) byName.set(sheet.name, sheet);
  payload.sheets = BOOK_TAB_NAMES.map(
    (name) => byName.get(name) || { name, headers: [], rows: [], total: 0, truncated: false, missing: true },
  );
  return payload;
}
