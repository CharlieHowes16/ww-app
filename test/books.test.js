var assert = require('assert');
var books = require('../Books.gs');
var logic = require('../Logic.gs');
var sample = require('../ui/sample.js');

function test(name, fn) {
  try {
    fn();
    console.log('ok', name);
  } catch (err) {
    console.error('FAIL', name);
    throw err;
  }
}

test('Thursday week and 12th month boundaries', function () {
  assert.strictEqual(books.weekStartThursday('2026-11-30'), '2026-11-26');
  assert.strictEqual(books.weekStartThursday('2026-11-26'), '2026-11-26');
  assert.strictEqual(books.weekStartThursday('2026-12-02'), '2026-11-26');
  assert.strictEqual(books.weekStartThursday('2026-12-03'), '2026-12-03');
  assert.deepStrictEqual(books.monthWindow('2026-11-30'), { start: '2026-11-12', end: '2026-12-11' });
  assert.deepStrictEqual(books.monthWindow('2026-11-11'), { start: '2026-10-12', end: '2026-11-11' });
  assert.deepStrictEqual(books.monthWindow('2026-01-05'), { start: '2025-12-12', end: '2026-01-11' });
});

test('budget is 250 plus 50 for every 5 sales', function () {
  assert.strictEqual(books.budgetForSales(0, 250, 50, 5).budget, 250);
  assert.strictEqual(books.budgetForSales(4, 250, 50, 5).budget, 250);
  assert.strictEqual(books.budgetForSales(5, 250, 50, 5).budget, 300);
  assert.strictEqual(books.budgetForSales(9, 250, 50, 5).budget, 300);
  assert.strictEqual(books.budgetForSales(10, 250, 50, 5).budget, 350);
  assert.strictEqual(books.budgetForSales(2, 250, 50, 5).toward, 2);
});

test('status split matches the inventory words', function () {
  assert.strictEqual(books.classifyStatus('Available'), 'listed');
  assert.strictEqual(books.classifyStatus('Not Listed'), 'notListed');
  assert.strictEqual(books.classifyStatus('Sold'), 'sold');
});

test('sample books match the worked example', function () {
  var payload = books.buildPayload(sample.tabs, {
    today: sample.today, budgetBase: 250, budgetBonus: 50, budgetEvery: 5
  });
  assert.deepStrictEqual(payload.warnings, []);
  assert.strictEqual(payload.thisWeek.start, '2026-11-26');
  assert.strictEqual(payload.thisWeek.end, '2026-12-02');
  assert.strictEqual(payload.thisWeek.sales, 2);
  assert.strictEqual(payload.thisWeek.spend, 65);
  assert.strictEqual(payload.thisWeek.budget, 250);
  assert.strictEqual(payload.thisWeek.left, 185);
  assert.strictEqual(payload.thisWeek.sheetGoal, 250);
  assert.strictEqual(payload.thisWeek.daysLeft, 3);
  var bonusWeek = payload.weeks.filter(function (week) { return week.start === '2026-11-12'; })[0];
  assert.strictEqual(bonusWeek.sales, 5);
  assert.strictEqual(bonusWeek.spend, 97);
  assert.strictEqual(bonusWeek.budget, 300);
  assert.strictEqual(bonusWeek.left, 203);
  assert.strictEqual(bonusWeek.sheetGoal, 250);
  assert.strictEqual(payload.totals.salesCount, 10);
  assert.strictEqual(payload.totals.revenue, 597);
  assert.strictEqual(payload.totals.costOfGoods, 314);
  assert.strictEqual(payload.totals.grossProfit, 283);
  assert.strictEqual(payload.totals.expenses, 94);
  assert.strictEqual(payload.totals.netProfit, 189);
  assert.strictEqual(payload.totals.spend, 529);
  assert.strictEqual(payload.totals.purchaseCount, 18);
  assert.strictEqual(payload.totals.avgBuy, 29.39);
  assert.strictEqual(payload.totals.avgSell, 59.7);
  assert.strictEqual(payload.totals.onHandCount, 8);
  assert.strictEqual(payload.totals.listedCount, 4);
  assert.strictEqual(payload.totals.notListedCount, 4);
  assert.strictEqual(payload.totals.soldCount, 10);
  assert.strictEqual(payload.totals.onHandCost, 215);
  assert.strictEqual(payload.totals.listedCost, 128);
  assert.strictEqual(payload.totals.notListedCost, 87);
  assert.strictEqual(payload.totals.listedValue, 237);
  assert.strictEqual(payload.totals.avgDaysListed, 7.5);
  assert.strictEqual(payload.thisMonth.revenue, 417);
  assert.strictEqual(payload.thisMonth.spend, 320);
  assert.strictEqual(payload.thisMonth.expenses, 54);
  assert.strictEqual(payload.thisMonth.netCashflow, 43);
  var upload = logic.uploadRows(sample.tabs['Inventory Tracker'].display);
  assert.strictEqual(upload.items.length, 8);
  books.applyIllustratedSheets(payload);
  var spending = payload.sheets.filter(function (sheet) { return sheet.name === 'Spending'; })[0];
  var current = spending.rows.filter(function (row) { return row[0] === '26/11/2026'; })[0];
  assert.strictEqual(current[2], '£250.00');
  assert.strictEqual(current[3], '£65.00');
  var cash = payload.sheets.filter(function (sheet) { return sheet.name === 'Cashflow'; })[0];
  var november = cash.rows.filter(function (row) { return row[0] === '12/11/2026'; })[0];
  assert.strictEqual(november[2], '£417.00');
});

test('a SKU kept as text is not turned into a number', function () {
  var payload = books.buildPayload({
    'Inventory Tracker': {
      values: [['SKU', 'ITEM', 'STATUS', 'COST'], ['0104', 'Sample Court - UK 9', 'Available', 20]],
      display: [['SKU', 'ITEM', 'STATUS', 'COST'], ['0104', 'Sample Court - UK 9', 'Available', '£20.00']]
    }
  }, { today: '2026-11-30' });
  assert.strictEqual(payload.inventory[0].sku, '0104');
  assert.strictEqual(payload.inventory[0].statusClass, 'listed');
  assert.strictEqual(payload.totals.onHandCount, 1);
});
