import { budgetForSales, BUDGET_DEFAULTS } from './budget';
import {
  addIsoDays,
  computeDaysListed,
  enumerateMonths,
  enumerateWeeks,
  inSpan,
  inclusiveDays,
  monthWindow,
  weekStartThursday,
} from './dates';
import { formatGbp, formatPct, formatUkDate, moneyRound, ratioRound } from './format';
import { estimatedFromPrices } from './pricing';
import { presentSheet, readRecords, sheetFrom, type SheetTab, type TableSpec } from './parse-sheet';
import { parseSize } from './upload-plan';
import type {
  BooksPayload,
  ExpenseRow,
  InventoryRow,
  MonthRow,
  PurchaseRow,
  SaleRow,
  SheetView,
  WeekRow,
} from './types';

export const BOOK_TAB_NAMES = [
  'Cashflow',
  'KPI Dash',
  'Item Profits',
  'Inventory Tracker',
  'Spending',
  'Product Performance',
  'Purchases',
  'Expenses',
] as const;

const INVENTORY_SPEC: TableSpec = {
  id: 'inventory',
  label: 'Inventory Tracker',
  need: ['sku'],
  also: ['item', 'status'],
  fields: [
    { key: 'sku', aliases: ['SKU'], type: 'text' },
    { key: 'item', aliases: ['ITEM', 'Item'], type: 'text' },
    { key: 'purchaseDate', aliases: ['PURCHASE DATE'], type: 'date' },
    { key: 'listingDate', aliases: ['LISTING DATE'], type: 'date' },
    { key: 'saleDate', aliases: ['SALE DATE'], type: 'date' },
    { key: 'cost', aliases: ['COST'], type: 'money' },
    { key: 'daysListed', aliases: ['DAYS LISTED'], type: 'number' },
    { key: 'listedPrice', aliases: ['LISTED PRICE'], type: 'money' },
    { key: 'status', aliases: ['STATUS', 'Status'], type: 'text' },
    { key: 'platform', aliases: ['PLATFORM'], type: 'text' },
    { key: 'notToRelist', aliases: ['NOT TO RELIST', 'DO NOT RELIST', 'NO RELIST'], type: 'text' },
  ],
  keep: (rec) => Boolean(rec.sku || rec.item),
};

const SALES_SPEC: TableSpec = {
  id: 'sales',
  label: 'Item Profits',
  need: [],
  also: ['date', 'item', 'sku'],
  fields: [
    { key: 'date', aliases: ['DATE'], type: 'date' },
    { key: 'item', aliases: ['ITEM SOLD', 'ITEM'], type: 'text' },
    { key: 'platform', aliases: ['PLATFORM'], type: 'text' },
    { key: 'revenue', aliases: ['REVENUE'], type: 'money' },
    { key: 'cost', aliases: ['COST PRICE', 'COST'], type: 'money' },
    { key: 'profit', aliases: ['PROFIT'], type: 'money' },
    { key: 'roi', aliases: ['ROI'], type: 'ratio' },
    { key: 'sku', aliases: ['SKU'], type: 'text' },
  ],
  keep: (rec) => Boolean(rec.date || rec.item || rec.sku),
};

const PURCHASE_SPEC: TableSpec = {
  id: 'purchases',
  label: 'Purchases',
  need: [],
  also: ['date', 'product', 'sku'],
  fields: [
    { key: 'date', aliases: ['DATE'], type: 'date' },
    { key: 'type', aliases: ['TYPE'], type: 'text' },
    { key: 'product', aliases: ['PRODUCT'], type: 'text' },
    { key: 'size', aliases: ['SIZE'], type: 'text' },
    { key: 'gender', aliases: ['GENDER'], type: 'text' },
    { key: 'totalCost', aliases: ['TOTAL COST', 'COST'], type: 'money' },
    { key: 'revenueEst', aliases: ['REVENUE EST (TOTAL)', 'REVENUE EST'], type: 'money' },
    { key: 'profitEst', aliases: ['PROFIT EST'], type: 'money' },
    { key: 'roiEst', aliases: ['ROI EST'], type: 'ratio' },
    { key: 'grade', aliases: ['GRADE'], type: 'text' },
    { key: 'seller', aliases: ['SELLER'], type: 'text' },
    { key: 'boughtOn', aliases: ['BOUGHT ON'], type: 'text' },
    { key: 'invoice', aliases: ['INVOICE'], type: 'text' },
    { key: 'sku', aliases: ['SKU'], type: 'text' },
  ],
  keep: (rec) => Boolean(rec.date || rec.product || rec.sku),
};

const EXPENSE_SPEC: TableSpec = {
  id: 'expenses',
  label: 'Expenses',
  need: [],
  also: ['date', 'expense'],
  fields: [
    { key: 'date', aliases: ['DATE'], type: 'date' },
    { key: 'expense', aliases: ['EXPENSE'], type: 'text' },
    { key: 'category', aliases: ['CATEGORY'], type: 'text' },
    { key: 'cost', aliases: ['COST'], type: 'money' },
    { key: 'paymentMethod', aliases: ['PAYMENT METHOD'], type: 'text' },
    { key: 'notes', aliases: ['NOTES'], type: 'text' },
  ],
  keep: (rec) => Boolean(rec.date || rec.expense || rec.cost != null),
};

const SPENDING_SPEC: TableSpec = {
  id: 'spending',
  label: 'Spending',
  need: ['weekStart'],
  also: [],
  fields: [
    { key: 'weekStart', aliases: ['WEEK START'], type: 'date' },
    { key: 'goal', aliases: ['SPEND GOAL'], type: 'money' },
  ],
  keep: (rec) => Boolean(rec.weekStart),
};

export function classifyStatus(status: string): InventoryRow['statusClass'] {
  const s = String(status || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!s) return 'other';
  if (s.includes('sold')) return 'sold';
  if (s.includes('not listed') || s.includes('unlisted') || s.includes('unlist') || s.includes('to list')) return 'notListed';
  if (s.includes('available') || s.includes('listed') || s.includes('posted')) return 'listed';
  if (s.includes('in stock')) return 'onHand';
  return 'other';
}

export function flaggedNotToRelist(status: string, flag: unknown): boolean {
  const blob = `${status || ''} ${flag || ''}`;
  if (/not\s*to\s*re-?list|do\s*not\s*re-?list|no\s*re-?list|skip\s*re-?list/i.test(blob)) return true;
  const text = String(flag ?? '').trim().toLowerCase();
  return text === 'yes' || text === 'y' || text === 'true' || text === '1' || text === 'x';
}

function text(value: string | number | null | undefined): string {
  return value == null ? '' : String(value);
}

function num(value: string | number | null | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function sumField<T>(rows: T[], key: keyof T): number {
  let total = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) total += value;
  }
  return moneyRound(total);
}

function averageField<T>(rows: T[], key: keyof T): number | null {
  let total = 0;
  let count = 0;
  for (const row of rows) {
    const value = row[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value;
      count += 1;
    }
  }
  if (!count) return null;
  return moneyRound(total / count);
}

function averageRatio(rows: InventoryRow[], key: 'estimatedRoi'): number | null {
  const values = rows.map((row) => row[key]).filter((value): value is number => value != null && Number.isFinite(value));
  if (!values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function isAvailableStatus(status: string): boolean {
  const s = String(status || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!s) return true;
  if (s.includes('not listed') || s.includes('unlisted') || s.includes('unlist') || s.includes('to list') || s.includes('in stock')) return true;
  if (s.includes('sold') || s.includes('listed') || s.includes('posted')) return false;
  return true;
}

function toSales(records: ReturnType<typeof readRecords>['records']): SaleRow[] {
  return records.map((rec) => {
    const revenue = num(rec.revenue);
    const cost = num(rec.cost);
    let profit = num(rec.profit);
    let roi = num(rec.roi);
    if (profit == null && revenue != null && cost != null) profit = moneyRound(revenue - cost);
    if (roi == null && profit != null && cost) roi = profit / cost;
    const item = text(rec.item);
    return {
      rowNumber: rec.rowNumber,
      date: text(rec.date),
      item,
      platform: text(rec.platform),
      revenue,
      cost,
      profit,
      roi,
      sku: text(rec.sku),
      size: parseSize(item),
    };
  });
}

function toPurchases(records: ReturnType<typeof readRecords>['records']): PurchaseRow[] {
  return records.map((rec) => {
    const totalCost = num(rec.totalCost);
    const revenueEst = num(rec.revenueEst);
    let profitEst = num(rec.profitEst);
    let roiEst = num(rec.roiEst);
    if (profitEst == null && revenueEst != null && totalCost != null) profitEst = moneyRound(revenueEst - totalCost);
    if (roiEst == null && profitEst != null && totalCost) roiEst = profitEst / totalCost;
    const sizeRaw = text(rec.size);
    return {
      rowNumber: rec.rowNumber,
      date: text(rec.date),
      type: text(rec.type),
      product: text(rec.product),
      size: parseSize(sizeRaw) || sizeRaw,
      gender: text(rec.gender),
      totalCost,
      revenueEst,
      profitEst,
      roiEst,
      grade: text(rec.grade),
      seller: text(rec.seller),
      boughtOn: text(rec.boughtOn),
      invoice: text(rec.invoice),
      sku: text(rec.sku),
    };
  });
}

function toExpenses(records: ReturnType<typeof readRecords>['records']): ExpenseRow[] {
  return records.map((rec) => ({
    rowNumber: rec.rowNumber,
    date: text(rec.date),
    expense: text(rec.expense),
    category: text(rec.category),
    cost: num(rec.cost),
    paymentMethod: text(rec.paymentMethod),
    notes: text(rec.notes),
  }));
}

function toInventory(records: ReturnType<typeof readRecords>['records'], today: string, purchases: PurchaseRow[]): InventoryRow[] {
  const bySku = new Map<string, PurchaseRow>();
  for (const purchase of purchases) {
    const key = purchase.sku.trim().toLowerCase();
    if (key && !bySku.has(key)) bySku.set(key, purchase);
  }
  return records.map((rec) => {
    const item = text(rec.item);
    const status = text(rec.status);
    const listingDate = text(rec.listingDate);
    const saleDate = text(rec.saleDate);
    const sheetDays = num(rec.daysListed);
    const computed = computeDaysListed(listingDate, saleDate, today);
    const purchase = bySku.get(text(rec.sku).trim().toLowerCase());
    const inventoryCost = num(rec.cost);
    const purchaseCost = purchase?.totalCost ?? null;
    const cost = inventoryCost ?? purchaseCost;
    const estimateCost = purchaseCost ?? inventoryCost;
    let estimatedSale: number | null = null;
    let estimateSource: InventoryRow['estimateSource'] = null;
    if (purchase?.revenueEst != null && purchase.revenueEst > 0) {
      estimatedSale = purchase.revenueEst;
      estimateSource = 'purchase';
    } else if (num(rec.listedPrice) != null && (num(rec.listedPrice) as number) > 0) {
      estimatedSale = num(rec.listedPrice);
      estimateSource = 'listed';
    }
    const estimate = estimatedFromPrices(estimateCost, estimatedSale);
    return {
      rowNumber: rec.rowNumber,
      sku: text(rec.sku),
      item,
      purchaseDate: text(rec.purchaseDate),
      listingDate,
      saleDate,
      cost,
      daysListed: computed ?? sheetDays,
      listedPrice: num(rec.listedPrice),
      status,
      platform: text(rec.platform),
      statusClass: classifyStatus(status),
      notToRelist: flaggedNotToRelist(status, rec.notToRelist),
      size: parseSize(item) || purchase?.size || '',
      gender: purchase?.gender || '',
      estimatedSale,
      estimatedProfit: estimate.profit,
      estimatedRoi: estimate.roi,
      estimateSource,
    };
  });
}

function goalFor(goals: { weekStart: string; goal: number | null }[], start: string): number | null {
  const hit = goals.find((goal) => goal.weekStart === start && goal.goal != null);
  return hit ? hit.goal : null;
}

function weekSlice(
  sales: SaleRow[],
  purchases: PurchaseRow[],
  expenses: ExpenseRow[],
  start: string,
  end: string,
  base: number,
  bonus: number,
  every: number,
  goals: { weekStart: string; goal: number | null }[]
): WeekRow {
  const weekSales = sales.filter((row) => inSpan(row.date, start, end));
  const weekBuys = purchases.filter((row) => inSpan(row.date, start, end));
  const weekCosts = expenses.filter((row) => inSpan(row.date, start, end));
  const revenue = sumField(weekSales, 'revenue');
  const cost = sumField(weekSales, 'cost');
  const spend = sumField(weekBuys, 'totalCost');
  const expenseTotal = sumField(weekCosts, 'cost');
  const budget = budgetForSales(weekSales.length, base, bonus, every);
  const sheetGoal = goalFor(goals, start);
  return {
    start,
    end,
    revenue,
    cost,
    profit: moneyRound(revenue - cost),
    sales: weekSales.length,
    spend,
    purchases: weekBuys.length,
    expenses: expenseTotal,
    budget: budget.budget,
    bonus: budget.bonus,
    base: budget.base,
    left: moneyRound(budget.budget - spend),
    sheetGoal,
    sheetLeft: sheetGoal == null ? null : moneyRound(sheetGoal - spend),
  };
}

export function buildPayload(
  tabs: Record<string, SheetTab | undefined>,
  options: { today: string; budgetBase?: number; budgetBonus?: number; budgetEvery?: number }
): BooksPayload {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(options.today) ? options.today : '1970-01-01';
  let base = options.budgetBase != null ? Number(options.budgetBase) : BUDGET_DEFAULTS.base;
  let bonus = options.budgetBonus != null ? Number(options.budgetBonus) : BUDGET_DEFAULTS.bonus;
  let every = options.budgetEvery != null ? Number(options.budgetEvery) : BUDGET_DEFAULTS.every;
  if (!Number.isFinite(base) || base < 0) base = BUDGET_DEFAULTS.base;
  if (!Number.isFinite(bonus) || bonus < 0) bonus = BUDGET_DEFAULTS.bonus;
  if (!Number.isFinite(every) || every < 1) every = BUDGET_DEFAULTS.every;

  const warnings: string[] = [];
  const salesTab = tabs['Item Profits'] || tabs['Sales'];
  const inventoryRead = readRecords(tabs['Inventory Tracker'], INVENTORY_SPEC);
  const salesRead = readRecords(salesTab, SALES_SPEC);
  const purchaseRead = readRecords(tabs.Purchases, PURCHASE_SPEC);
  const expenseRead = readRecords(tabs.Expenses, EXPENSE_SPEC);
  const spendingRead = readRecords(tabs.Spending, SPENDING_SPEC);

  const checked: Array<[typeof inventoryRead, string, SheetTab | undefined]> = [
    [inventoryRead, 'Inventory Tracker', tabs['Inventory Tracker']],
    [salesRead, 'Item Profits', salesTab],
    [purchaseRead, 'Purchases', tabs.Purchases],
    [expenseRead, 'Expenses', tabs.Expenses],
    [spendingRead, 'Spending', tabs.Spending],
  ];
  for (const [read, name, tab] of checked) {
    if (!tab) warnings.push(`Missing tab: ${name}`);
    else if (read.error) warnings.push(read.error);
  }
  for (const name of ['Cashflow', 'KPI Dash', 'Product Performance']) {
    if (!tabs[name]) warnings.push(`Missing tab: ${name}`);
  }

  const purchases = toPurchases(purchaseRead.records);
  const sales = toSales(salesRead.records);
  const expenses = toExpenses(expenseRead.records);
  const inventory = toInventory(inventoryRead.records, today, purchases);
  const goals = spendingRead.records.map((rec) => ({ weekStart: text(rec.weekStart), goal: num(rec.goal) }));

  const listed = inventory.filter((row) => row.statusClass === 'listed');
  const notListed = inventory.filter((row) => row.statusClass === 'notListed');
  const onHand = inventory.filter((row) => row.statusClass === 'listed' || row.statusClass === 'notListed' || row.statusClass === 'onHand');
  const soldRows = inventory.filter((row) => row.statusClass === 'sold');
  const unsoldWithEstimate = onHand.filter((row) => row.estimatedProfit != null && row.estimatedRoi != null);
  const relistable = unsoldWithEstimate.filter((row) => !row.notToRelist);

  const revenue = sumField(sales, 'revenue');
  const costOfGoods = sumField(sales, 'cost');
  const grossProfit = moneyRound(revenue - costOfGoods);
  const expenseTotal = sumField(expenses, 'cost');

  const dates: string[] = [];
  for (const row of sales) if (row.date) dates.push(row.date);
  for (const row of purchases) if (row.date) dates.push(row.date);
  for (const row of expenses) if (row.date) dates.push(row.date);
  const firstDate = dates.length ? dates.slice().sort()[0] : today;
  const weeks = enumerateWeeks(firstDate, today).map((start) =>
    weekSlice(sales, purchases, expenses, start, addIsoDays(start, 6), base, bonus, every, goals)
  );
  const currentStart = weekStartThursday(today);
  let current = weeks.find((week) => week.start === currentStart);
  if (!current) {
    current = weekSlice(sales, purchases, expenses, currentStart, addIsoDays(currentStart, 6), base, bonus, every, goals);
    weeks.push(current);
  }
  const currentBudget = budgetForSales(current.sales, base, bonus, every);

  const months: MonthRow[] = enumerateMonths(firstDate, today).map((window) => {
    const monthSales = sales.filter((row) => inSpan(row.date, window.start, window.end));
    const monthBuys = purchases.filter((row) => inSpan(row.date, window.start, window.end));
    const monthCosts = expenses.filter((row) => inSpan(row.date, window.start, window.end));
    const monthRevenue = sumField(monthSales, 'revenue');
    const monthCost = sumField(monthSales, 'cost');
    const monthProfit = moneyRound(monthRevenue - monthCost);
    const monthSpend = sumField(monthBuys, 'totalCost');
    const monthExpenses = sumField(monthCosts, 'cost');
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

  const names = [...new Set([...Object.keys(tabs), ...BOOK_TAB_NAMES])];
  const sheets: SheetView[] = names.map((name) => {
    if (!tabs[name]) return { name, headers: [], rows: [], total: 0, truncated: false, missing: true };
    return presentSheet(name, tabs[name]?.display);
  });

  const topMap = new Map<string, { item: string; profit: number; revenue: number; count: number }>();
  for (const sale of sales) {
    const key = sale.item || sale.sku || 'Item';
    const row = topMap.get(key) || { item: key, profit: 0, revenue: 0, count: 0 };
    row.profit += sale.profit || 0;
    row.revenue += sale.revenue || 0;
    row.count += 1;
    topMap.set(key, row);
  }
  const topItems = [...topMap.values()]
    .map((row) => ({ ...row, profit: moneyRound(row.profit), revenue: moneyRound(row.revenue) }))
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 5);

  return {
    ok: true,
    demo: false,
    today,
    updatedLondon: '',
    sheetUrl: '',
    warnings: warnings.filter((item, index) => item && warnings.indexOf(item) === index),
    rule: { base, bonus, every, week: 'Thursday to Wednesday', month: '12th to the 11th' },
    totals: {
      revenue,
      costOfGoods,
      grossProfit,
      grossMargin: ratioRound(revenue ? grossProfit / revenue : null),
      roi: ratioRound(costOfGoods ? grossProfit / costOfGoods : null),
      netProfit: moneyRound(grossProfit - expenseTotal),
      salesCount: sales.length,
      avgSell: averageField(sales, 'revenue'),
      spend: sumField(purchases, 'totalCost'),
      purchaseCount: purchases.length,
      avgBuy: averageField(purchases, 'totalCost'),
      expenses: expenseTotal,
      onHandCount: onHand.length,
      listedCount: listed.length,
      notListedCount: notListed.length,
      soldCount: soldRows.length,
      otherCount: inventory.filter((row) => row.statusClass === 'other').length,
      onHandCost: sumField(onHand, 'cost'),
      listedCost: sumField(listed, 'cost'),
      listedValue: sumField(listed, 'listedPrice'),
      notListedCost: sumField(notListed, 'cost'),
      avgDaysListed: averageField(listed, 'daysListed'),
      estimatedProfitUnsold: sumField(unsoldWithEstimate, 'estimatedProfit'),
      estimatedProfitRelistable: sumField(relistable, 'estimatedProfit'),
      averageEstimatedRoi: ratioRound(averageRatio(unsoldWithEstimate, 'estimatedRoi')),
      averageEstimatedRoiRelistable: ratioRound(averageRatio(relistable, 'estimatedRoi')),
      unsoldWithEstimate: unsoldWithEstimate.length,
      unsoldMissingEstimate: onHand.length - unsoldWithEstimate.length,
      notToRelistCount: onHand.filter((row) => row.notToRelist).length,
    },
    thisWeek: {
      ...current,
      sets: currentBudget.sets,
      toward: currentBudget.toward,
      untilNext: currentBudget.untilNext,
      every: currentBudget.every,
      bonusEach: currentBudget.bonusEach,
      daysLeft: inclusiveDays(today, current.end),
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
    inventory,
    sales,
    purchases,
    expenses,
    topItems,
    sheets,
  };
}

function modelName(item: string): string {
  return String(item || '').split(' - ')[0] || 'Unknown';
}

/** Fills the formula-driven tabs for demo mode so Books matches the same numbers as Home. Live sheets are left as Google calculated them. */
export function illustrateFormulaSheets(payload: BooksPayload): BooksPayload {
  const weeks = payload.weeks;
  const months = payload.months;
  const inventory = payload.inventory;
  const sales = payload.sales;
  const purchases = payload.purchases;

  const cashRows = months.map((month) => {
    const outlay = moneyRound((month.spend || 0) + (month.expenses || 0));
    return [
      formatUkDate(month.start),
      formatUkDate(month.end),
      formatGbp(month.revenue),
      formatGbp(month.cost),
      formatGbp(month.profit),
      formatPct(month.cost ? month.profit / month.cost : null, 0),
      formatGbp(month.spend),
      formatGbp(month.expenses),
      formatGbp(outlay),
      formatGbp(month.netCashflow),
      String(month.sales || 0),
      String(month.purchases || 0),
    ];
  });

  const kpiRows = weeks.map((week) => {
    const listed = inventory.filter((row) => inSpan(row.listingDate, week.start, week.end)).length;
    return [
      formatUkDate(week.start),
      formatGbp(week.revenue),
      String(week.sales),
      formatGbp(week.sales ? week.revenue / week.sales : null),
      formatGbp(week.spend),
      String(week.purchases),
      formatGbp(week.purchases ? week.spend / week.purchases : null),
      formatGbp(week.profit),
      formatGbp(moneyRound(week.profit - week.expenses)),
      formatPct(week.cost ? week.profit / week.cost : null, 0),
      formatPct(listed ? week.sales / listed : null, 0),
    ];
  });

  const spendRows = weeks.map((week) => {
    const buys = purchases.filter((row) => inSpan(row.date, week.start, week.end));
    const est = sumField(buys, 'revenueEst');
    const roi = week.spend ? (est - week.spend) / week.spend : null;
    return [
      formatUkDate(week.start),
      formatUkDate(week.end),
      week.sheetGoal == null ? '' : formatGbp(week.sheetGoal),
      formatGbp(week.spend),
      formatGbp(est),
      String(week.purchases),
      formatPct(roi, 0),
      week.sheetLeft == null ? '' : formatGbp(week.sheetLeft),
    ];
  });

  const models = new Map<string, {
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
  }>();
  const bucket = (name: string) => {
    let item = models.get(name);
    if (!item) {
      item = {
        model: name,
        brand: name.split(' ')[0] || '',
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
    if (row.statusClass === 'sold') item.sold += 1;
    if (row.cost != null) {
      item.costSum += row.cost;
      item.costN += 1;
    }
    if (row.statusClass === 'sold' && row.daysListed != null) {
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
      formatPct(item.listed ? item.sold / item.listed : null, 0),
      formatGbp(item.costN ? item.costSum / item.costN : null),
      formatGbp(item.saleN ? item.saleSum / item.saleN : null),
      formatGbp(item.profitN ? item.profitSum / item.profitN : null),
      item.daysN ? String(moneyRound(item.daysSum / item.daysN)) : '',
    ]);

  const inventoryRows = inventory.map((row) => [
    row.sku,
    row.item,
    formatUkDate(row.purchaseDate),
    formatUkDate(row.listingDate),
    formatUkDate(row.saleDate),
    formatGbp(row.cost),
    row.daysListed == null ? '' : String(row.daysListed),
    formatGbp(row.listedPrice),
    row.status,
    row.platform,
    row.notToRelist ? 'Yes' : '',
  ]);
  const purchaseRows = purchases.map((row) => [
    formatUkDate(row.date),
    row.type,
    row.product,
    row.size,
    row.gender,
    formatGbp(row.totalCost),
    formatGbp(row.revenueEst),
    formatGbp(row.profitEst),
    formatPct(row.roiEst),
    row.grade,
    row.seller,
    row.boughtOn,
    row.invoice,
    row.sku,
  ]);
  const saleRows = sales.map((row) => [
    formatUkDate(row.date),
    row.item,
    row.platform,
    formatGbp(row.revenue),
    formatGbp(row.cost),
    formatGbp(row.profit),
    formatPct(row.roi),
    row.sku,
  ]);
  const expenseRows = payload.expenses.map((row) => [
    formatUkDate(row.date),
    row.expense,
    row.category,
    formatGbp(row.cost),
    row.paymentMethod,
    row.notes,
  ]);
  const illustrated = [
    sheetFrom('Cashflow', ['MONTH START (12th)', 'MONTH END (11th)', 'REVENUE', 'COST OF PRODUCTS SOLD', 'GROSS PROFIT', 'ROI', 'STOCK PURCHASES', 'EXPENSES', 'TOTAL EXPENDITURE', 'NET CASHFLOW', 'ITEMS SOLD', 'ITEMS PURCHASED'], cashRows),
    sheetFrom('KPI Dash', ['WEEK START', 'REVENUE', 'ITEMS SOLD', 'ASP', 'SPENDING', 'ITEMS PURCHASED', 'ACPI', 'GROSS PROF', 'NET PROF', 'ROI % (GROSS)', 'STR'], kpiRows),
    sheetFrom('Item Profits', ['DATE', 'ITEM SOLD', 'PLATFORM', 'REVENUE', 'COST PRICE', 'PROFIT', 'ROI', 'SKU'], saleRows),
    sheetFrom('Inventory Tracker', ['SKU', 'ITEM', 'PURCHASE DATE', 'LISTING DATE', 'SALE DATE', 'COST', 'DAYS LISTED', 'LISTED PRICE', 'STATUS', 'PLATFORM', 'NOT TO RELIST'], inventoryRows),
    sheetFrom('Spending', ['WEEK START', 'WEEK END', 'SPEND GOAL', 'ACT SPEND', 'EST REV', 'TOTAL ITEMS', 'EST ROI', 'LEFT VS GOAL'], spendRows),
    sheetFrom('Product Performance', ['MODEL', 'BRAND', 'PAIRS BOUGHT', 'PAIRS LISTED', 'PAIRS SOLD', 'STR', 'AVG COP', 'AVG SALE', 'PROFIT / PAIR', 'AVG DAYS'], productRows),
    sheetFrom('Purchases', ['DATE', 'TYPE', 'PRODUCT', 'SIZE', 'GENDER', 'TOTAL COST', 'REVENUE EST (TOTAL)', 'PROFIT EST', 'ROI EST', 'GRADE', 'SELLER', 'BOUGHT ON', 'INVOICE', 'SKU'], purchaseRows),
    sheetFrom('Expenses', ['DATE', 'EXPENSE', 'CATEGORY', 'COST', 'PAYMENT METHOD', 'NOTES'], expenseRows),
  ];
  const byName = new Map(payload.sheets.map((sheet) => [sheet.name, sheet]));
  for (const sheet of illustrated) byName.set(sheet.name, sheet);
  payload.sheets = BOOK_TAB_NAMES.map((name) => byName.get(name) || { name, headers: [], rows: [], total: 0, truncated: false, missing: true });
  return payload;
}
