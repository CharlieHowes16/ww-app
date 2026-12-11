import { isNonStockExpense, isStartupCost, type BooksPayload, type Expense, type Pair, type Sale, type WeekPoint } from "./books";
import { addIsoDays, formatDay, inSpan, weekStartSunday } from "./dates";
import { moneyRound, ratioRound, sumField } from "./format";

export type PeriodId = "week" | "month" | "all";

export type TrendPoint = {
  key: string;
  label: string;
  revenue: number;
  profit: number;
  sales: number;
};

export type PeriodSnapshot = {
  id: PeriodId;
  title: string;
  caption: string;
  revenue: number;
  /** Cost of the pairs that sold in the period. Profit is revenue minus this, before expenses. */
  cost: number;
  profit: number;
  net: number;
  expenses: number;
  margin: number | null;
  roi: number | null;
  sales: number;
  deltaRevenue: number | null;
  deltaProfit: number | null;
  compareLabel: string;
  points: TrendPoint[];
  /** Sales that count in the headline but have no date, so they cannot sit on the chart. */
  undated: number;
  /**
   * Revenue, minus the purchase cost of pairs that sold, minus non-stock expenses.
   * Money still sitting in unsold shoes is not deducted. The startup cost is not deducted.
   */
  tradingProfit: number;
  /** Non-stock expenses deducted from tradingProfit. The startup cost is not included. */
  nonStockExpenses: number;
  /** Startup-cost rows left out of tradingProfit for this period. Zero when the sheet has none in range. */
  startupExcluded: number;
  /** Cost of unsold pairs excluded from tradingProfit. All-time is every unsold pair; a week or month is pairs bought in that period. */
  tiedUp: number;
};

/** True profit after operating expenses. Unsold-stock spend is not an argument. */
export function estimatedProfitAfterExpenses(revenue: number, soldCost: number, nonStockExpenses: number): number {
  return moneyRound(revenue - soldCost - nonStockExpenses);
}

/**
 * All-time profit from pairs that sold, after every non-stock expense.
 * Startup, subscriptions, postage, and supplies are included. A Stock-category
 * row is left out so a shoe purchase is not deducted twice. Unsold pairs are not deducted.
 */
export function allTimeNetProfit(books: BooksPayload): { profit: number; expenses: number; tiedUp: number } {
  const expenses = sumField(
    books.expenses.filter((row) => isNonStockExpense(row)),
    "cost",
  );
  return {
    profit: estimatedProfitAfterExpenses(books.totals.revenue, books.totals.costOfGoods, expenses),
    expenses,
    tiedUp: tiedUpCost(books.pairs),
  };
}

function operatingExpenses(rows: Expense[], start?: string, end?: string): { deducted: number; startupExcluded: number } {
  const matched = rows.filter((row) => {
    if (!isNonStockExpense(row)) return false;
    if (!start || !end) return true;
    return Boolean(row.date) && inSpan(row.date, start, end);
  });
  const startup = matched.filter((row) => isStartupCost(row));
  const running = matched.filter((row) => !isStartupCost(row));
  return {
    deducted: sumField(running, "cost"),
    startupExcluded: sumField(startup, "cost"),
  };
}

function tiedUpCost(pairs: Pair[], start?: string, end?: string): number {
  const matched = pairs.filter((pair) => {
    if (pair.statusClass === "sold" || pair.statusClass === "other") return false;
    if (!start || !end) return true;
    return Boolean(pair.purchaseDate) && inSpan(pair.purchaseDate, start, end);
  });
  return sumField(matched, "cost");
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function metrics(sales: Sale[], expenses: number) {
  const revenue = sumField(sales, "revenue");
  const cost = sumField(sales, "cost");
  const profit = moneyRound(revenue - cost);
  return {
    revenue,
    cost,
    profit,
    net: moneyRound(profit - expenses),
    expenses,
    sales: sales.length,
    margin: ratioRound(revenue ? profit / revenue : null),
    roi: ratioRound(cost ? profit / cost : null),
  };
}

function bucket(sales: Sale[], key: string, label: string): TrendPoint {
  const revenue = sumField(sales, "revenue");
  const cost = sumField(sales, "cost");
  return {
    key,
    label,
    revenue,
    profit: moneyRound(revenue - cost),
    sales: sales.length,
  };
}

function saleDayPoints(sales: Sale[]): TrendPoint[] {
  const byDay = new Map<string, Sale[]>();
  for (const sale of sales) {
    if (!sale.date) continue;
    const list = byDay.get(sale.date) || [];
    list.push(sale);
    byDay.set(sale.date, list);
  }
  return [...byDay.keys()].sort().map((day) => bucket(byDay.get(day) || [], day, formatDay(day)));
}

function weekPoint(week: WeekPoint): TrendPoint {
  return {
    key: week.start,
    label: formatDay(week.start),
    revenue: week.revenue,
    profit: week.profit,
    sales: week.sales,
  };
}

/** Weeks from the first sale through the latest, keeping quiet weeks when the span stays short. */
function allTimePoints(weeks: WeekPoint[]): TrendPoint[] {
  const active = weeks.filter((week) => week.sales > 0 || week.revenue !== 0 || week.profit !== 0);
  if (!active.length) return [];
  const first = active[0]?.start || "";
  const last = active[active.length - 1]?.start || first;
  const span = weeks.filter((week) => week.start >= first && week.start <= last).map(weekPoint);
  if (span.length <= 10) return span;
  if (active.length <= 14) return active.map(weekPoint);
  const tail = span.length > 24 ? span.slice(-24) : span;
  return tail;
}

function monthPoints(sales: Sale[], start: string, end: string): TrendPoint[] {
  const dated = sales.filter((sale) => sale.date);
  const days = saleDayPoints(dated);
  if (days.length <= 8) return days;
  const points: TrendPoint[] = [];
  let cursor = weekStartSunday(start);
  let guard = 0;
  while (cursor <= end && guard < 8) {
    const weekEnd = addIsoDays(cursor, 6);
    const from = cursor < start ? start : cursor;
    const to = weekEnd > end ? end : weekEnd;
    const rows = dated.filter((sale) => inSpan(sale.date, from, to));
    points.push(bucket(rows, from, formatDay(from)));
    cursor = addIsoDays(cursor, 7);
    guard += 1;
  }
  return points;
}

export function periodSnapshot(books: BooksPayload, id: PeriodId): PeriodSnapshot {
  if (id === "week") {
    const start = books.thisWeek.start;
    const end = books.thisWeek.end;
    const current = books.sales.filter((sale) => inSpan(sale.date, start, end));
    const previous = books.sales.filter((sale) => inSpan(sale.date, addIsoDays(start, -7), addIsoDays(end, -7)));
    const currentMetrics = metrics(current, books.thisWeek.expenses);
    const previousMetrics = metrics(previous, 0);
    const operating = operatingExpenses(books.expenses, start, end);
    const points = WEEKDAYS.map((label, index) => {
      const day = addIsoDays(start, index);
      return bucket(
        current.filter((sale) => sale.date === day),
        day,
        label,
      );
    });
    return {
      id,
      title: "This week",
      caption: `${formatDay(start)} – ${formatDay(end)}`,
      ...currentMetrics,
      deltaRevenue: moneyRound(currentMetrics.revenue - previousMetrics.revenue),
      deltaProfit: moneyRound(currentMetrics.profit - previousMetrics.profit),
      compareLabel: "vs last week",
      points,
      undated: current.filter((sale) => !sale.date).length,
      nonStockExpenses: operating.deducted,
      startupExcluded: operating.startupExcluded,
      tiedUp: tiedUpCost(books.pairs, start, end),
      tradingProfit: estimatedProfitAfterExpenses(currentMetrics.revenue, currentMetrics.cost, operating.deducted),
    };
  }

  if (id === "month") {
    const start = books.thisMonth.start;
    const end = books.thisMonth.end;
    const current = books.sales.filter((sale) => inSpan(sale.date, start, end));
    const index = books.months.findIndex((month) => month.start === start);
    const prev = index > 0 ? books.months[index - 1] : null;
    const currentMetrics = metrics(current, books.thisMonth.expenses);
    const operating = operatingExpenses(books.expenses, start, end);
    return {
      id,
      title: "This month",
      caption: `${formatDay(start)} – ${formatDay(end)}`,
      ...currentMetrics,
      deltaRevenue: prev ? moneyRound(currentMetrics.revenue - prev.revenue) : null,
      deltaProfit: prev ? moneyRound(currentMetrics.profit - prev.profit) : null,
      compareLabel: "vs last month",
      points: monthPoints(current, start, end),
      undated: current.filter((sale) => !sale.date).length,
      nonStockExpenses: operating.deducted,
      startupExcluded: operating.startupExcluded,
      tiedUp: tiedUpCost(books.pairs, start, end),
      tradingProfit: estimatedProfitAfterExpenses(currentMetrics.revenue, currentMetrics.cost, operating.deducted),
    };
  }

  const first = books.sales.map((sale) => sale.date).filter(Boolean).sort()[0];
  const headline = metrics(books.sales, books.totals.expenses);
  const operating = operatingExpenses(books.expenses);
  return {
    id,
    title: "All time",
    caption: first ? `Since ${formatDay(first)}` : "No dated sales yet",
    revenue: books.totals.revenue,
    cost: books.totals.costOfGoods,
    profit: books.totals.grossProfit,
    net: books.totals.netProfit,
    expenses: books.totals.expenses,
    margin: books.totals.grossMargin,
    roi: books.totals.roi,
    sales: books.totals.salesCount,
    deltaRevenue: null,
    deltaProfit: null,
    compareLabel: "",
    points: books.totals.salesCount <= 8 ? saleDayPoints(books.sales) : allTimePoints(books.weeks),
    undated: books.sales.filter((sale) => !sale.date).length && headline.sales ? books.sales.filter((sale) => !sale.date).length : 0,
    nonStockExpenses: operating.deducted,
    startupExcluded: operating.startupExcluded,
    tiedUp: tiedUpCost(books.pairs),
    tradingProfit: estimatedProfitAfterExpenses(books.totals.revenue, books.totals.costOfGoods, operating.deducted),
  };
}
