import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetForSales } from '../src/lib/budget';
import { buildPayload, classifyStatus } from '../src/lib/books';
import { computeDaysListed, monthWindow, weekStartThursday } from '../src/lib/dates';
import { buildDemoPayload } from '../src/lib/demo';
import { parseNotes } from '../src/lib/notes-model';
import { depopPriceFromVinted, outcomeForSale, saleForRoi } from '../src/lib/pricing';
import { sortStock } from '../src/lib/stock-view';
import {
  assertSafeDestination,
  buildDetails,
  buildFolderName,
  expectedPhotoNames,
  formatDetailsText,
  formatPriceForFolder,
  photoFileName,
  planDestinations,
  uniqueName,
  validateSubmission,
} from '../src/lib/upload-plan';

const sizes = ['UK 8'];
const uploadConfig = { sizes, maxPhotos: 20 };

test('Thursday week and 12th month boundaries', () => {
  assert.equal(weekStartThursday('2026-11-30'), '2026-11-26');
  assert.equal(weekStartThursday('2026-11-26'), '2026-11-26');
  assert.equal(weekStartThursday('2026-12-02'), '2026-11-26');
  assert.equal(weekStartThursday('2026-12-03'), '2026-12-03');
  assert.deepEqual(monthWindow('2026-11-30'), { start: '2026-11-12', end: '2026-12-11' });
  assert.deepEqual(monthWindow('2026-11-11'), { start: '2026-10-12', end: '2026-11-11' });
  assert.deepEqual(monthWindow('2026-01-05'), { start: '2025-12-12', end: '2026-01-11' });
});

test('budget is £250 plus £50 for every 5 sales', () => {
  assert.equal(budgetForSales(0, 250, 50, 5).budget, 250);
  assert.equal(budgetForSales(4, 250, 50, 5).budget, 250);
  assert.equal(budgetForSales(5, 250, 50, 5).budget, 300);
  assert.equal(budgetForSales(9, 250, 50, 5).budget, 300);
  assert.equal(budgetForSales(10, 250, 50, 5).budget, 350);
  assert.equal(budgetForSales(2, 250, 50, 5).toward, 2);
  assert.equal(budgetForSales(2, 250, 50, 5).untilNext, 3);
});

test('days listed follows the inventory formula', () => {
  assert.equal(computeDaysListed('', '', '2026-11-30'), null);
  assert.equal(computeDaysListed('2026-11-26', '', '2026-11-30'), 4);
  assert.equal(computeDaysListed('2026-11-12', '2026-11-27', '2026-11-30'), 15);
  assert.equal(computeDaysListed('2026-11-26', 'N/A', '2026-11-30'), 4);
});

test('status words match the inventory tracker', () => {
  assert.equal(classifyStatus('Available'), 'listed');
  assert.equal(classifyStatus('Not Listed'), 'notListed');
  assert.equal(classifyStatus('Sold'), 'sold');
});

test('Depop price is 10% under Vinted, rounded to the nearest pound', () => {
  assert.equal(depopPriceFromVinted(50), 45);
  assert.equal(depopPriceFromVinted(40), 36);
  assert.equal(depopPriceFromVinted(55), 50);
  assert.equal(depopPriceFromVinted(33), 30);
  assert.equal(depopPriceFromVinted(1), 1);
  assert.equal(formatPriceForFolder(depopPriceFromVinted(50)), '45');
  assert.equal(formatPriceForFolder('45.50'), '45.50');
});

test('buy calculator targets 80% and 100% ROI', () => {
  assert.equal(saleForRoi(40, 0.8), 72);
  assert.equal(saleForRoi(40, 1), 80);
  const custom = outcomeForSale(40, 90);
  assert.equal(custom?.profit, 50);
  assert.equal(custom?.roi, 1.25);
});

test('folder names, photo order, and Posted refusal', () => {
  assert.equal(
    buildFolderName({ sku: '1001', title: 'Northline Court White', price: '58', condition: 'Good' }),
    '1001-Northline Court White-58-Good'
  );
  assert.equal(photoFileName(1), '01.jpg');
  assert.deepEqual(expectedPhotoNames(2), ['01.jpg', '02.jpg']);
  assert.equal(uniqueName(['Pair'], 'Pair'), 'Pair (2)');
  const plans = planDestinations(['Vinted', 'Depop'], { ebayDepop: 'shared-id', vinted: 'vinted-id' });
  assert.equal(plans[0].label, 'eBay & Depop');
  assert.equal(plans[0].priceKind, 'depop');
  assert.equal(plans[0].folderId, 'shared-id');
  assert.equal(plans[1].label, 'Vinted');
  assert.equal(plans[1].priceKind, 'vinted');
  assert.equal(assertSafeDestination('folder', 'Posted', ['folder']), 'Refusing to put anything in the Posted folder.');
  assert.equal(assertSafeDestination('other', 'To post', ['folder']), 'That folder is not an upload destination.');
  assert.equal(assertSafeDestination('folder', 'To post', ['folder']), '');
});

test('upload details keep gender last and record both prices', () => {
  const checked = validateSubmission({
    title: 'Northline Court',
    vintedPrice: '50',
    size: 'UK 8',
    gender: "Men's",
    condition: 'Good',
    category: 'Trainers',
    platforms: ['Vinted', 'Depop'],
    photoCount: 3,
    rowNumber: 2,
    sku: '1001',
    authenticity: ['outsole', 'insole', 'size'],
  }, uploadConfig);
  assert.ok(!('error' in checked));
  if ('error' in checked) return;
  assert.equal(checked.value.depopPriceGbp, 45);
  assert.deepEqual(checked.value.platforms, ['Depop', 'Vinted']);
  const details = buildDetails({
    ...checked.value,
    priceGbp: checked.value.vintedPriceGbp,
    price: checked.value.vintedPriceLabel,
    sku: '1001',
    photoFiles: ['01.jpg'],
  });
  const text = formatDetailsText(details);
  assert.ok(text.trimEnd().endsWith("Gender: Men's"));
  assert.match(text, /Vinted price: £50/);
  assert.match(text, /Depop price: £45/);
  const missing = validateSubmission({ ...checked.value, authenticity: ['outsole'], vintedPrice: '50', photoCount: 1, rowNumber: 2 }, uploadConfig);
  assert.ok('error' in missing);
});

test('demo books: budget, estimates, ROI, and days listed', () => {
  const payload = buildDemoPayload('2026-11-30');
  assert.deepEqual(payload.warnings, []);
  assert.equal(payload.thisWeek.start, '2026-11-26');
  assert.equal(payload.thisWeek.end, '2026-12-02');
  assert.equal(payload.thisWeek.sales, 2);
  assert.equal(payload.thisWeek.spend, 65);
  assert.equal(payload.thisWeek.budget, 250);
  assert.equal(payload.thisWeek.left, 185);
  assert.equal(payload.thisWeek.daysLeft, 3);
  assert.equal(payload.thisWeek.sheetGoal, 250);
  const bonus = payload.weeks.find((week) => week.start === '2026-11-19');
  assert.equal(bonus?.sales, 5);
  assert.equal(bonus?.spend, 90);
  assert.equal(bonus?.budget, 300);
  assert.equal(bonus?.left, 210);
  assert.equal(payload.totals.revenue, 308);
  assert.equal(payload.totals.costOfGoods, 150);
  assert.equal(payload.totals.grossProfit, 158);
  assert.equal(payload.totals.expenses, 56);
  assert.equal(payload.totals.netProfit, 102);
  assert.equal(payload.totals.salesCount, 7);
  assert.equal(payload.totals.spend, 235);
  assert.equal(payload.totals.purchaseCount, 7);
  assert.equal(payload.totals.avgBuy, 33.57);
  assert.equal(payload.totals.avgSell, 44);
  assert.equal(payload.totals.onHandCount, 5);
  assert.equal(payload.totals.listedCount, 3);
  assert.equal(payload.totals.notListedCount, 2);
  assert.equal(payload.totals.soldCount, 2);
  assert.equal(payload.totals.onHandCost, 185);
  assert.equal(payload.totals.estimatedProfitUnsold, 90);
  assert.equal(payload.totals.estimatedProfitRelistable, 80);
  assert.equal(payload.totals.averageEstimatedRoi, 0.8444);
  assert.equal(payload.totals.averageEstimatedRoiRelistable, 1.1667);
  assert.equal(payload.totals.unsoldMissingEstimate, 2);
  assert.equal(payload.totals.notToRelistCount, 1);
  assert.equal(payload.totals.avgDaysListed, 7);
  assert.equal(payload.thisMonth.netCashflow, 37);

  const northline = payload.inventory.find((row) => row.sku === '1001');
  const ridge = payload.inventory.find((row) => row.sku === '1003');
  const moss = payload.inventory.find((row) => row.sku === '1004');
  assert.equal(northline?.daysListed, 4);
  assert.equal(northline?.estimatedSale, 80);
  assert.equal(northline?.estimatedProfit, 40);
  assert.equal(northline?.estimatedRoi, 1);
  assert.equal(northline?.gender, "Men's");
  assert.equal(ridge?.daysListed, 10);
  assert.equal(moss?.notToRelist, true);
  assert.equal(moss?.estimatedProfit, 10);

  const byRoi = sortStock(payload.inventory.filter((row) => row.statusClass !== 'sold'), 'roi').map((row) => row.sku);
  assert.deepEqual(byRoi.slice(0, 3), ['1003', '1001', '1004']);
  const byDays = sortStock(payload.inventory.filter((row) => row.statusClass === 'listed'), 'days').map((row) => row.sku);
  assert.deepEqual(byDays, ['1003', '1004', '1001']);
  const inventorySheet = payload.sheets.find((sheet) => sheet.name === 'Inventory Tracker');
  const purchaseSheet = payload.sheets.find((sheet) => sheet.name === 'Purchases');
  const northRow = inventorySheet?.rows.find((row) => row[0] === '1001');
  const northBuy = purchaseSheet?.rows.find((row) => row[13] === '1001');
  assert.equal(northRow?.[6], '4');
  assert.equal(northBuy?.[7], '£40.00');
  assert.equal(northBuy?.[8], '100%');
});

test('a text SKU is not turned into a number', () => {
  const payload = buildPayload({
    'Inventory Tracker': {
      values: [['SKU', 'ITEM', 'STATUS', 'COST', 'LISTING DATE'], ['0104', 'Sample Court - UK 9', 'Available', 20, '2026-11-28']],
      display: [['SKU', 'ITEM', 'STATUS', 'COST', 'LISTING DATE'], ['0104', 'Sample Court - UK 9', 'Available', '£20.00', '28/11/2026']],
    },
    Purchases: {
      values: [['DATE', 'PRODUCT', 'TOTAL COST', 'REVENUE EST (TOTAL)', 'SKU'], ['2026-11-28', 'Sample Court', 20, 50, '0104']],
      display: [['DATE', 'PRODUCT', 'TOTAL COST', 'REVENUE EST (TOTAL)', 'SKU'], ['2026-11-28', 'Sample Court', '£20.00', '£50.00', '0104']],
    },
  }, { today: '2026-11-30' });
  assert.equal(payload.inventory[0].sku, '0104');
  assert.equal(payload.inventory[0].estimatedProfit, 30);
  assert.equal(payload.inventory[0].estimatedRoi, 1.5);
  assert.equal(payload.inventory[0].daysListed, 2);
});

test('notes headers round-trip and a foreign tab is refused', () => {
  const parsed = parseNotes([
    ['ID', 'CREATED', 'UPDATED', 'CATEGORY', 'TEXT', 'DONE'],
    ['a', '2026-11-28T10:00:00', '2026-11-28T10:00:00', 'Sourcing', 'Check drops', 'FALSE'],
    ['b', '2026-11-29T10:00:00', '2026-11-29T10:00:00', 'General', 'Done item', 'TRUE'],
  ]);
  assert.ok(!('error' in parsed));
  if ('error' in parsed) return;
  assert.equal(parsed.notes[0].id, 'b');
  assert.equal(parsed.notes[1].done, false);
  assert.equal(parsed.notes[0].done, true);
  const bad = parseNotes([['Hello', 'World'], ['not', 'notes']]);
  assert.ok('error' in bad);
});
