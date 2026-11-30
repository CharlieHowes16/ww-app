import { illustrateFormulaSheets, buildPayload } from './books';
import { addIsoDays, daysBetween, londonStamp } from './dates';
import { formatGbp } from './format';
import type { SheetTab } from './parse-sheet';
import type { BooksPayload } from './types';

const ANCHOR = '2026-11-30';

type Cell = { v: string | number | ''; d: string };

function text(value: string): Cell {
  return { v: value, d: value };
}

function money(value: number | null): Cell {
  if (value == null) return { v: '', d: '' };
  return { v: value, d: formatGbp(value) };
}

function grid(headers: string[], rows: Cell[][]): SheetTab {
  return {
    values: [headers, ...rows.map((row) => row.map((cell) => cell.v))],
    display: [headers, ...rows.map((row) => row.map((cell) => cell.d))],
  };
}

function headerOnly(headers: string[]): SheetTab {
  return { values: [headers], display: [headers] };
}

/** Fictional pairs only. Dates are anchored to 30 Nov 2026 and shifted onto the current week at read time. */
export function buildDemoTabs(today = ANCHOR): Record<string, SheetTab> {
  const inventory = grid(
    ['SKU', 'ITEM', 'PURCHASE DATE', 'LISTING DATE', 'SALE DATE', 'COST', 'DAYS LISTED', 'LISTED PRICE', 'STATUS', 'PLATFORM', 'NOT TO RELIST'],
    [
      ['1001', 'Northline Court - White - UK 8', '2026-11-22', '2026-11-26', '', 40, '', 80, 'Available', 'Vinted, Depop', ''].map((value, index) => cellForInventory(index, value)),
      ['1002', 'Harbour Shift - Navy - UK 7', '2026-11-27', '', '', 25, '', '', 'Not Listed', '', ''].map((value, index) => cellForInventory(index, value)),
      ['1003', 'Ridge Low - Grey - UK 9', '2026-11-18', '2026-11-20', '', 30, '', 70, 'Available', 'Vinted, Depop', ''].map((value, index) => cellForInventory(index, value)),
      ['1004', 'Moss Runner - Green - UK 6', '2026-11-21', '2026-11-23', '', 50, '', 60, 'Available', 'Vinted', 'Yes'].map((value, index) => cellForInventory(index, value)),
      ['1005', 'Cedar Trail - Black - UK 10', '2026-11-10', '2026-11-12', '2026-11-27', 20, '', 48, 'Sold', 'Vinted', ''].map((value, index) => cellForInventory(index, value)),
      ['1006', 'Paper Court - Cream - UK 8', '2026-11-28', '', '', 40, '', '', 'Not Listed', '', ''].map((value, index) => cellForInventory(index, value)),
      ['1007', 'Linen Low - Olive - UK 7', '2026-11-15', '2026-11-18', '2026-11-28', 30, '', 60, 'Sold', 'Vinted', ''].map((value, index) => cellForInventory(index, value)),
    ]
  );

  const purchase = (
    date: string, product: string, size: string, gender: string, cost: number, est: number | null, sku: string
  ): Cell[] => [
    text(date), text('Single'), text(product), text(size), text(gender), money(cost), money(est),
    text(''), text(''), text(''), text(''), text('Vinted'), text(''), text(sku),
  ];

  const purchases = grid(
    ['DATE', 'TYPE', 'PRODUCT', 'SIZE', 'GENDER', 'TOTAL COST', 'REVENUE EST (TOTAL)', 'PROFIT EST', 'ROI EST', 'GRADE', 'SELLER', 'BOUGHT ON', 'INVOICE', 'SKU'],
    [
      purchase('2026-11-22', 'Northline Court - White', 'UK 8', "Men's", 40, 80, '1001'),
      purchase('2026-11-27', 'Harbour Shift - Navy', 'UK 7', "Women's", 25, null, '1002'),
      purchase('2026-11-18', 'Ridge Low - Grey', 'UK 9', "Men's", 30, 70, '1003'),
      purchase('2026-11-21', 'Moss Runner - Green', 'UK 6', "Women's", 50, 60, '1004'),
      purchase('2026-11-10', 'Cedar Trail - Black', 'UK 10', "Men's", 20, 48, '1005'),
      purchase('2026-11-28', 'Paper Court - Cream', 'UK 8', "Men's", 40, null, '1006'),
      purchase('2026-11-15', 'Linen Low - Olive', 'UK 7', "Women's", 30, 60, '1007'),
    ]
  );

  const sale = (date: string, item: string, revenue: number, cost: number, sku: string): Cell[] => [
    text(date), text(item), text('Vinted'), money(revenue), money(cost), text(''), text(''), text(sku),
  ];
  const sales = grid(
    ['DATE', 'ITEM SOLD', 'PLATFORM', 'REVENUE', 'COST PRICE', 'PROFIT', 'ROI', 'SKU'],
    [
      sale('2026-11-27', 'Cedar Trail - Black - UK 10', 48, 20, '1005'),
      sale('2026-11-28', 'Linen Low - Olive - UK 7', 60, 30, '1007'),
      sale('2026-11-20', 'Amber Court - Sand - UK 8', 40, 20, '2001'),
      sale('2026-11-21', 'Amber Court - Stone - UK 9', 40, 20, '2002'),
      sale('2026-11-22', 'Ferry Low - Navy - UK 7', 40, 20, '2003'),
      sale('2026-11-23', 'Ferry Low - Grey - UK 8', 40, 20, '2004'),
      sale('2026-11-24', 'Quarry Run - Black - UK 10', 40, 20, '2005'),
    ]
  );

  const expenses = grid(
    ['DATE', 'EXPENSE', 'CATEGORY', 'COST', 'PAYMENT METHOD', 'NOTES'],
    [
      [text('2026-11-12'), text('Sample monitor'), text('Subscriptions/apps'), money(18), text('Card'), text('Demo')],
      [text('2026-11-18'), text('Sample cleaner'), text('Other'), money(28), text('Card'), text('Demo')],
      [text('2026-11-29'), text('Sample mailers'), text('Postage'), money(10), text('Card'), text('Demo')],
    ]
  );

  const spending = grid(
    ['WEEK START', 'WEEK END', 'SPEND GOAL', 'ACT SPEND', 'EST REV', 'TOTAL ITEMS', 'EST ROI', 'LEFT VS GOAL'],
    [
      [text('2026-11-12'), text('2026-11-18'), money(250), text(''), text(''), text(''), text(''), text('')],
      [text('2026-11-19'), text('2026-11-25'), money(250), text(''), text(''), text(''), text(''), text('')],
      [text('2026-11-26'), text('2026-12-02'), money(250), text(''), text(''), text(''), text(''), text('')],
    ]
  );

  const tabs: Record<string, SheetTab> = {
    'Inventory Tracker': inventory,
    Purchases: purchases,
    'Item Profits': sales,
    Expenses: expenses,
    Spending: spending,
    Cashflow: headerOnly(['MONTH START (12th)', 'MONTH END (11th)', 'REVENUE']),
    'KPI Dash': headerOnly(['WEEK START', 'REVENUE']),
    'Product Performance': headerOnly(['MODEL', 'BRAND']),
  };

  const delta = daysBetween(ANCHOR, today) ?? 0;
  if (!delta) return tabs;
  return Object.fromEntries(Object.entries(tabs).map(([name, sheet]) => [name, shiftTab(sheet, delta)]));
}

function cellForInventory(index: number, value: string | number): Cell {
  const moneyCols = new Set([5, 7]);
  if (value === '' || value == null) return { v: '', d: '' };
  if (moneyCols.has(index) && typeof value === 'number') return money(value);
  return text(String(value));
}

function shiftTab(sheet: SheetTab, days: number): SheetTab {
  const shift = (value: unknown) => {
    if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) {
      const iso = value.slice(0, 10);
      const rest = value.slice(10);
      return addIsoDays(iso, days) + rest;
    }
    return value;
  };
  return {
    values: sheet.values.map((row) => row.map((cell) => shift(cell) as string | number)),
    display: sheet.display.map((row) => row.map((cell) => String(shift(cell) ?? ''))),
  };
}

export function buildDemoPayload(today: string): BooksPayload {
  const payload = buildPayload(buildDemoTabs(today), {
    today,
    budgetBase: 250,
    budgetBonus: 50,
    budgetEvery: 5,
  });
  payload.demo = true;
  payload.updatedLondon = londonStamp();
  illustrateFormulaSheets(payload);
  return payload;
}
