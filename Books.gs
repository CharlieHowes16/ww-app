/**
 * Read-only figures for Wearwhile.
 * No Google services. Apps Script and the tests both load this file.
 * The spreadsheet is never written. Another bot owns WW Bookkeeping.
 *
 * Week: Thursday to Wednesday.
 * Month: the 12th through the 11th, matching the Cashflow tab.
 * Stock budget: £250 a week, plus £50 for every 5 sales in that same week.
 */

var BOOK_TAB_NAMES = [
  'Cashflow',
  'KPI Dash',
  'Item Profits',
  'Inventory Tracker',
  'Spending',
  'Product Performance',
  'Purchases',
  'Expenses'
];

var BUDGET_DEFAULTS = { base: 250, bonus: 50, every: 5 };

var INVENTORY_SPEC = {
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
    { key: 'platform', aliases: ['PLATFORM'], type: 'text' }
  ],
  keep: function (rec) { return !!(rec.sku || rec.item); }
};

var SALES_SPEC = {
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
    { key: 'sku', aliases: ['SKU'], type: 'text' }
  ],
  keep: function (rec) { return !!(rec.date || rec.item || rec.sku); }
};

var PURCHASE_SPEC = {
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
    { key: 'sku', aliases: ['SKU'], type: 'text' }
  ],
  keep: function (rec) { return !!(rec.date || rec.product || rec.sku); }
};

var EXPENSE_SPEC = {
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
    { key: 'notes', aliases: ['NOTES'], type: 'text' }
  ],
  keep: function (rec) { return !!(rec.date || rec.expense || rec.cost != null); }
};

var SPENDING_SPEC = {
  id: 'spending',
  label: 'Spending',
  need: ['weekStart'],
  fields: [
    { key: 'weekStart', aliases: ['WEEK START'], type: 'date' },
    { key: 'goal', aliases: ['SPEND GOAL'], type: 'money' }
  ],
  keep: function (rec) { return !!rec.weekStart; }
};

function pad2(n) {
  n = String(n);
  return n.length < 2 ? '0' + n : n;
}

function moneyRound(n) {
  return Math.round(n * 100) / 100;
}

function ratioRound(n) {
  if (n == null || !isFinite(n)) return null;
  return Math.round(n * 10000) / 10000;
}

function addIsoDays(iso, days) {
  var p = String(iso || '').split('-');
  var dt = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

function weekStartThursday(iso) {
  var p = String(iso || '').split('-');
  var dt = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  var delta = (dt.getUTCDay() - 4 + 7) % 7;
  return addIsoDays(iso, -delta);
}

function monthWindow(iso) {
  var p = String(iso || '').split('-').map(Number);
  var year = p[0];
  var month = p[1];
  var day = p[2];
  if (day < 12) {
    month -= 1;
    if (month < 1) {
      month = 12;
      year -= 1;
    }
  }
  var start = year + '-' + pad2(month) + '-12';
  var nextMonth = month + 1;
  var nextYear = year;
  if (nextMonth > 12) {
    nextMonth = 1;
    nextYear += 1;
  }
  return { start: start, end: addIsoDays(nextYear + '-' + pad2(nextMonth) + '-12', -1) };
}

function inclusiveDays(start, end) {
  if (!start || !end || start > end) return 0;
  var n = 0;
  var cursor = start;
  while (cursor <= end && n < 400) {
    n += 1;
    cursor = addIsoDays(cursor, 1);
  }
  return n;
}

function normHeader(value) {
  return String(value || '').replace(/\u00a0/g, ' ').trim().toLowerCase();
}

function asIso(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    return value.getFullYear() + '-' + pad2(value.getMonth() + 1) + '-' + pad2(value.getDate());
  }
  var s = String(value == null ? '' : value).trim();
  var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[1] + '-' + iso[2] + '-' + iso[3];
  var uk = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (uk) return uk[3] + '-' + pad2(uk[2]) + '-' + pad2(uk[1]);
  return '';
}

function asNumber(value, display) {
  if (typeof value === 'number' && isFinite(value)) return value;
  var source = display == null || display === '' ? value : display;
  var s = String(source == null ? '' : source).replace(/\u00a0/g, ' ').trim();
  if (!s || s === '—' || s === '-' || s.toLowerCase() === 'n/a') return null;
  var negative = /^\(.*\)$/.test(s) || s.charAt(0) === '-' || s.charAt(0) === '−';
  s = s.replace(/[£$,%\s]/g, '').replace(/[()−]/g, '');
  if (!s || s === '-') return null;
  var n = Number(s);
  if (!isFinite(n)) return null;
  return negative ? -Math.abs(n) : n;
}

function asRatio(value, display) {
  if (typeof value === 'number' && isFinite(value)) return value;
  var s = String(display == null ? '' : display).trim();
  if (!s) return null;
  if (/%$/.test(s)) {
    var pct = asNumber(s.replace('%', ''), s.replace('%', ''));
    return pct == null ? null : pct / 100;
  }
  return asNumber(value, display);
}

function castField(type, value, display) {
  if (type === 'text') return String(display == null ? '' : display).trim();
  if (type === 'date') return asIso(value) || asIso(display);
  if (type === 'ratio') return asRatio(value, display);
  return asNumber(value, display);
}

function bookParseSize(value) {
  var raw = String(value || '').replace(/\u00a0/g, ' ');
  var num = '';
  var re = /uk\s*(\d{1,2}(?:\.\d+)?)(?!\d)/gi;
  var match;
  while ((match = re.exec(raw))) num = match[1];
  if (!num && /^\d{1,2}(?:\.\d+)?$/.test(raw.trim())) num = raw.trim();
  if (!num) return '';
  var n = Number(num);
  if (!isFinite(n) || n < 1 || n > 20) return '';
  var rounded = Math.round(n * 10) / 10;
  return 'UK ' + String(rounded);
}

function classifyStatus(status) {
  var s = String(status || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!s) return 'other';
  if (s.indexOf('sold') !== -1) return 'sold';
  if (
    s.indexOf('not listed') !== -1 ||
    s.indexOf('unlisted') !== -1 ||
    s.indexOf('unlist') !== -1 ||
    s.indexOf('to list') !== -1
  ) return 'notListed';
  if (s.indexOf('available') !== -1 || s.indexOf('listed') !== -1 || s.indexOf('posted') !== -1) return 'listed';
  if (s.indexOf('in stock') !== -1) return 'onHand';
  return 'other';
}

function findHeader(display, spec) {
  var rows = display || [];
  var limit = Math.min(rows.length, 15);
  var best = null;
  for (var r = 0; r < limit; r++) {
    var row = rows[r] || [];
    var columns = {};
    var hits = 0;
    (spec.fields || []).forEach(function (field) {
      var idx = -1;
      var aliases = field.aliases || [];
      for (var a = 0; a < aliases.length && idx === -1; a++) {
        var alias = normHeader(aliases[a]);
        for (var c = 0; c < row.length; c++) {
          if (normHeader(row[c]) === alias) {
            idx = c;
            break;
          }
        }
      }
      if (idx !== -1) {
        columns[field.key] = idx;
        hits += 1;
      }
    });
    var need = spec.need || [];
    var needOk = true;
    for (var n = 0; n < need.length; n++) {
      if (columns[need[n]] == null) needOk = false;
    }
    var also = spec.also || [];
    var alsoOk = !also.length;
    for (var k = 0; k < also.length; k++) {
      if (columns[also[k]] != null) alsoOk = true;
    }
    if (needOk && alsoOk && (!best || hits > best.hits)) {
      best = { rowIndex: r, columns: columns, hits: hits };
    }
  }
  return best;
}

function finishRecord(id, rec) {
  if (id === 'inventory') {
    rec.size = bookParseSize(rec.item);
    rec.statusClass = classifyStatus(rec.status);
    rec.colour = '';
  }
  if (id === 'sales') {
    if (rec.profit == null && rec.revenue != null && rec.cost != null) rec.profit = moneyRound(rec.revenue - rec.cost);
    if (rec.roi == null && rec.profit != null && rec.cost) rec.roi = rec.profit / rec.cost;
    rec.size = bookParseSize(rec.item);
  }
  if (id === 'purchases') {
    if (rec.profitEst == null && rec.revenueEst != null && rec.totalCost != null) {
      rec.profitEst = moneyRound(rec.revenueEst - rec.totalCost);
    }
    if (rec.roiEst == null && rec.profitEst != null && rec.totalCost) rec.roiEst = rec.profitEst / rec.totalCost;
    rec.size = bookParseSize(rec.size) || rec.size || '';
  }
  return rec;
}

function readRecords(tab, spec) {
  if (!tab || !tab.display || !tab.display.length) return { records: [], missing: !tab };
  var found = findHeader(tab.display, spec);
  if (!found) return { records: [], error: 'Could not find the header row on ' + spec.label + '.' };
  var records = [];
  var values = tab.values || [];
  var display = tab.display;
  for (var r = found.rowIndex + 1; r < display.length; r++) {
    var rec = { rowNumber: r + 1 };
    (spec.fields || []).forEach(function (field) {
      var idx = found.columns[field.key];
      if (idx == null) {
        rec[field.key] = field.type === 'text' || field.type === 'date' ? '' : null;
        return;
      }
      var value = values[r] ? values[r][idx] : '';
      var shown = display[r] ? display[r][idx] : '';
      rec[field.key] = castField(field.type, value, shown);
    });
    if (spec.keep && !spec.keep(rec)) continue;
    records.push(finishRecord(spec.id, rec));
    if (records.length >= 2000) break;
  }
  return { records: records };
}

function sumField(rows, key) {
  var total = 0;
  (rows || []).forEach(function (row) {
    if (typeof row[key] === 'number' && isFinite(row[key])) total += row[key];
  });
  return moneyRound(total);
}

function averageField(rows, key) {
  var total = 0;
  var count = 0;
  (rows || []).forEach(function (row) {
    if (typeof row[key] === 'number' && isFinite(row[key])) {
      total += row[key];
      count += 1;
    }
  });
  if (!count) return null;
  return moneyRound(total / count);
}

function countWhere(rows, fn) {
  var n = 0;
  (rows || []).forEach(function (row) { if (fn(row)) n += 1; });
  return n;
}

function inSpan(date, start, end) {
  return !!(date && start && end && date >= start && date <= end);
}

function budgetForSales(salesCount, base, bonus, every) {
  var sales = Math.max(0, Math.floor(Number(salesCount) || 0));
  var step = every > 0 ? every : 5;
  var sets = Math.floor(sales / step);
  var toward = sales % step;
  var extra = sets * bonus;
  return {
    sales: sales,
    base: base,
    bonusEach: bonus,
    every: step,
    sets: sets,
    bonus: moneyRound(extra),
    budget: moneyRound(base + extra),
    toward: toward,
    untilNext: toward === 0 ? step : step - toward
  };
}

function presentSheet(name, display) {
  var rows = (display || []).map(function (row) {
    return (row || []).map(function (cell) {
      var text = String(cell == null ? '' : cell).trim();
      if (text.length > 300) text = text.slice(0, 297) + '...';
      return text;
    });
  }).filter(function (row) {
    return row.some(function (cell) { return cell !== ''; });
  });
  if (!rows.length) return { name: name, headers: [], rows: [], total: 0, truncated: false, missing: false };
  var lastCol = 0;
  rows.forEach(function (row) {
    for (var i = row.length - 1; i >= 0; i--) {
      if (row[i] !== '') {
        if (i + 1 > lastCol) lastCol = i + 1;
        break;
      }
    }
  });
  var trimmed = rows.map(function (row) {
    var out = [];
    for (var i = 0; i < lastCol; i++) out.push(row[i] || '');
    return out;
  });
  var body = trimmed.slice(1);
  var truncated = body.length > 160;
  if (truncated) body = body.slice(0, 160);
  return {
    name: name,
    headers: trimmed[0],
    rows: body,
    total: trimmed.length - 1,
    truncated: truncated,
    missing: false
  };
}

function enumerateWeeks(firstIso, lastIso) {
  var weeks = [];
  var cursor = weekStartThursday(firstIso);
  var last = weekStartThursday(lastIso);
  var guard = 0;
  while (cursor <= last && guard < 120) {
    weeks.push(cursor);
    cursor = addIsoDays(cursor, 7);
    guard += 1;
  }
  if (weeks.length > 80) weeks = weeks.slice(-80);
  return weeks;
}

function enumerateMonths(firstIso, lastIso) {
  var months = [];
  var cursor = monthWindow(firstIso).start;
  var last = monthWindow(lastIso).start;
  var guard = 0;
  while (cursor <= last && guard < 36) {
    var window = monthWindow(cursor);
    months.push(window);
    cursor = addIsoDays(window.end, 1);
    guard += 1;
  }
  return months;
}

function goalFor(goals, start) {
  for (var i = 0; i < goals.length; i++) {
    if (goals[i].weekStart === start && goals[i].goal != null) return goals[i].goal;
  }
  return null;
}

function weekSlice(sales, purchases, expenses, start, end, base, bonus, every, goals) {
  var weekSales = (sales || []).filter(function (row) { return inSpan(row.date, start, end); });
  var weekBuys = (purchases || []).filter(function (row) { return inSpan(row.date, start, end); });
  var weekCosts = (expenses || []).filter(function (row) { return inSpan(row.date, start, end); });
  var revenue = sumField(weekSales, 'revenue');
  var cost = sumField(weekSales, 'cost');
  var profit = moneyRound(revenue - cost);
  var spend = sumField(weekBuys, 'totalCost');
  var expenseTotal = sumField(weekCosts, 'cost');
  var budget = budgetForSales(weekSales.length, base, bonus, every);
  var sheetGoal = goalFor(goals, start);
  return {
    start: start,
    end: end,
    revenue: revenue,
    cost: cost,
    profit: profit,
    sales: weekSales.length,
    spend: spend,
    purchases: weekBuys.length,
    expenses: expenseTotal,
    budget: budget.budget,
    bonus: budget.bonus,
    base: budget.base,
    left: moneyRound(budget.budget - spend),
    sheetGoal: sheetGoal,
    sheetLeft: sheetGoal == null ? null : moneyRound(sheetGoal - spend)
  };
}

function topItems(sales) {
  var map = {};
  (sales || []).forEach(function (sale) {
    var key = sale.item || sale.sku || 'Item';
    if (!map[key]) map[key] = { item: key, profit: 0, revenue: 0, count: 0 };
    map[key].profit += sale.profit || 0;
    map[key].revenue += sale.revenue || 0;
    map[key].count += 1;
  });
  return Object.keys(map).map(function (key) {
    var row = map[key];
    row.profit = moneyRound(row.profit);
    row.revenue = moneyRound(row.revenue);
    return row;
  }).sort(function (a, b) { return b.profit - a.profit; }).slice(0, 5);
}

function buildPayload(tabs, options) {
  tabs = tabs || {};
  options = options || {};
  var today = /^\d{4}-\d{2}-\d{2}$/.test(options.today || '') ? options.today : '1970-01-01';
  var base = options.budgetBase != null ? Number(options.budgetBase) : BUDGET_DEFAULTS.base;
  var bonus = options.budgetBonus != null ? Number(options.budgetBonus) : BUDGET_DEFAULTS.bonus;
  var every = options.budgetEvery != null ? Number(options.budgetEvery) : BUDGET_DEFAULTS.every;
  if (!isFinite(base) || base < 0) base = BUDGET_DEFAULTS.base;
  if (!isFinite(bonus) || bonus < 0) bonus = BUDGET_DEFAULTS.bonus;
  if (!isFinite(every) || every < 1) every = BUDGET_DEFAULTS.every;

  var warnings = [];
  var inventoryRead = readRecords(tabs['Inventory Tracker'], INVENTORY_SPEC);
  var salesRead = readRecords(tabs['Item Profits'], SALES_SPEC);
  var purchaseRead = readRecords(tabs.Purchases, PURCHASE_SPEC);
  var expenseRead = readRecords(tabs.Expenses, EXPENSE_SPEC);
  var spendingRead = readRecords(tabs.Spending, SPENDING_SPEC);
  [
    [inventoryRead, 'Inventory Tracker'],
    [salesRead, 'Item Profits'],
    [purchaseRead, 'Purchases'],
    [expenseRead, 'Expenses'],
    [spendingRead, 'Spending']
  ].forEach(function (pair) {
    if (!tabs[pair[1]]) warnings.push('Missing tab: ' + pair[1]);
    else if (pair[0].error) warnings.push(pair[0].error);
  });
  ['Cashflow', 'KPI Dash', 'Product Performance'].forEach(function (name) {
    if (!tabs[name]) warnings.push('Missing tab: ' + name);
  });

  var inventory = inventoryRead.records || [];
  var sales = salesRead.records || [];
  var purchases = purchaseRead.records || [];
  var expenses = expenseRead.records || [];
  var goals = spendingRead.records || [];

  var listed = inventory.filter(function (row) { return row.statusClass === 'listed'; });
  var notListed = inventory.filter(function (row) { return row.statusClass === 'notListed'; });
  var onHand = inventory.filter(function (row) {
    return row.statusClass === 'listed' || row.statusClass === 'notListed' || row.statusClass === 'onHand';
  });
  var soldRows = inventory.filter(function (row) { return row.statusClass === 'sold'; });

  var revenue = sumField(sales, 'revenue');
  var costOfGoods = sumField(sales, 'cost');
  var grossProfit = moneyRound(revenue - costOfGoods);
  var expenseTotal = sumField(expenses, 'cost');
  var spend = sumField(purchases, 'totalCost');

  var dates = [];
  sales.forEach(function (row) { if (row.date) dates.push(row.date); });
  purchases.forEach(function (row) { if (row.date) dates.push(row.date); });
  expenses.forEach(function (row) { if (row.date) dates.push(row.date); });
  var firstDate = dates.length ? dates.slice().sort()[0] : today;
  var weeks = enumerateWeeks(firstDate, today).map(function (start) {
    return weekSlice(sales, purchases, expenses, start, addIsoDays(start, 6), base, bonus, every, goals);
  });
  var currentStart = weekStartThursday(today);
  var current = null;
  weeks.forEach(function (week) { if (week.start === currentStart) current = week; });
  if (!current) {
    current = weekSlice(sales, purchases, expenses, currentStart, addIsoDays(currentStart, 6), base, bonus, every, goals);
    weeks.push(current);
  }
  var currentBudget = budgetForSales(current.sales, base, bonus, every);

  var months = enumerateMonths(firstDate, today).map(function (window) {
    var monthSales = sales.filter(function (row) { return inSpan(row.date, window.start, window.end); });
    var monthBuys = purchases.filter(function (row) { return inSpan(row.date, window.start, window.end); });
    var monthCosts = expenses.filter(function (row) { return inSpan(row.date, window.start, window.end); });
    var monthRevenue = sumField(monthSales, 'revenue');
    var monthCost = sumField(monthSales, 'cost');
    var monthProfit = moneyRound(monthRevenue - monthCost);
    var monthSpend = sumField(monthBuys, 'totalCost');
    var monthExpenses = sumField(monthCosts, 'cost');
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
      netCashflow: moneyRound(monthRevenue - monthSpend - monthExpenses)
    };
  });
  var thisMonth = monthWindow(today);
  var monthHit = null;
  months.forEach(function (month) {
    if (month.start === thisMonth.start) monthHit = month;
  });

  var sheets = BOOK_TAB_NAMES.map(function (name) {
    if (!tabs[name]) return { name: name, headers: [], rows: [], total: 0, truncated: false, missing: true };
    return presentSheet(name, tabs[name].display);
  });

  return {
    today: today,
    warnings: warnings.filter(function (item, index, list) { return item && list.indexOf(item) === index; }),
    rule: {
      base: base,
      bonus: bonus,
      every: every,
      week: 'Thursday to Wednesday',
      month: '12th to the 11th'
    },
    totals: {
      revenue: revenue,
      costOfGoods: costOfGoods,
      grossProfit: grossProfit,
      grossMargin: ratioRound(revenue ? grossProfit / revenue : null),
      roi: ratioRound(costOfGoods ? grossProfit / costOfGoods : null),
      netProfit: moneyRound(grossProfit - expenseTotal),
      salesCount: sales.length,
      avgSell: averageField(sales, 'revenue'),
      spend: spend,
      purchaseCount: purchases.length,
      avgBuy: averageField(purchases, 'totalCost'),
      expenses: expenseTotal,
      onHandCount: onHand.length,
      listedCount: listed.length,
      notListedCount: notListed.length,
      soldCount: soldRows.length,
      otherCount: countWhere(inventory, function (row) { return row.statusClass === 'other'; }),
      onHandCost: sumField(onHand, 'cost'),
      listedCost: sumField(listed, 'cost'),
      listedValue: sumField(listed, 'listedPrice'),
      notListedCost: sumField(notListed, 'cost'),
      avgDaysListed: averageField(listed, 'daysListed')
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
      sheetLeft: current.sheetGoal == null ? null : moneyRound(current.sheetGoal - current.spend),
      daysLeft: inclusiveDays(today, current.end)
    },
    thisMonth: monthHit || {
      start: thisMonth.start,
      end: thisMonth.end,
      revenue: 0,
      cost: 0,
      profit: 0,
      sales: 0,
      spend: 0,
      purchases: 0,
      expenses: 0,
      netCashflow: 0
    },
    weeks: weeks,
    months: months,
    inventory: inventory,
    sales: sales,
    purchases: purchases,
    expenses: expenses,
    topItems: topItems(sales),
    sheets: sheets
  };
}

function formatGbp(n) {
  if (n == null || !isFinite(Number(n))) return '';
  var value = Number(n);
  var sign = value < 0 ? '-' : '';
  return sign + '£' + Math.abs(value).toFixed(2);
}

function formatPct(ratio) {
  if (ratio == null || !isFinite(Number(ratio))) return '';
  return Math.round(Number(ratio) * 100) + '%';
}

function formatUk(iso) {
  if (!iso) return '';
  var p = iso.split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
}

function sheetFrom(name, headers, rows) {
  return { name: name, headers: headers, rows: rows, total: rows.length, truncated: false, missing: false };
}

function modelName(item) {
  var parts = String(item || '').split(' - ');
  return parts[0] || 'Unknown';
}

function illustrateSheets(payload) {
  payload = payload || {};
  var weeks = payload.weeks || [];
  var months = payload.months || [];
  var inventory = payload.inventory || [];
  var sales = payload.sales || [];
  var purchases = payload.purchases || [];
  var totals = payload.totals || {};

  var cashRows = months.map(function (month) {
    var outlay = moneyRound((month.spend || 0) + (month.expenses || 0));
    return [
      formatUk(month.start), formatUk(month.end), formatGbp(month.revenue), formatGbp(month.cost),
      formatGbp(month.profit), formatPct(month.cost ? month.profit / month.cost : null),
      formatGbp(month.spend), formatGbp(month.expenses), formatGbp(outlay), formatGbp(month.netCashflow),
      String(month.sales || 0), String(month.purchases || 0)
    ];
  });

  var kpiRows = weeks.map(function (week) {
    var listed = countWhere(inventory, function (row) {
      return inSpan(row.listingDate, week.start, week.end);
    });
    return [
      formatUk(week.start), formatGbp(week.revenue), String(week.sales),
      formatGbp(week.sales ? week.revenue / week.sales : null),
      formatGbp(week.spend), String(week.purchases),
      formatGbp(week.purchases ? week.spend / week.purchases : null),
      formatGbp(week.profit), formatGbp(moneyRound(week.profit - week.expenses)),
      formatPct(week.cost ? week.profit / week.cost : null),
      formatPct(listed ? week.sales / listed : null)
    ];
  });
  var allTime = [
    ['TOTAL REVENUE', formatGbp(totals.revenue)],
    ['COST OF PRODUCTS SOLD', formatGbp(totals.costOfGoods)],
    ['GROSS PROFIT', formatGbp(totals.grossProfit)],
    ['GROSS ROI', formatPct(totals.roi)],
    ['ITEMS SOLD', totals.salesCount != null ? String(totals.salesCount) : ''],
    ['AVG SALE PRICE', formatGbp(totals.avgSell)],
    ['STOCK SPEND', formatGbp(totals.spend)],
    ['EXPENSES', formatGbp(totals.expenses)],
    ['NET PROFIT', formatGbp(totals.netProfit)],
    ['ACTIVE STOCK', totals.listedCount != null ? String(totals.listedCount) : ''],
    ['INVENTORY COST (LISTED)', formatGbp(totals.listedCost)],
    ['NOT LISTED', totals.notListedCount != null ? String(totals.notListedCount) : '']
  ];
  kpiRows = kpiRows.map(function (row, index) {
    var side = allTime[index] || ['', ''];
    return row.concat(['', side[0], side[1]]);
  });

  var spendRows = weeks.map(function (week) {
    var buys = purchases.filter(function (row) { return inSpan(row.date, week.start, week.end); });
    var est = sumField(buys, 'revenueEst');
    var roi = week.spend ? (est - week.spend) / week.spend : null;
    return [
      formatUk(week.start), formatUk(week.end),
      week.sheetGoal == null ? '' : formatGbp(week.sheetGoal),
      formatGbp(week.spend), formatGbp(est), String(week.purchases),
      formatPct(roi), week.sheetLeft == null ? '' : formatGbp(week.sheetLeft)
    ];
  });

  var models = {};
  function bucket(name) {
    if (!models[name]) {
      models[name] = {
        model: name,
        brand: String(name).split(' ')[0] || '',
        bought: 0, listed: 0, sold: 0,
        costSum: 0, costN: 0, saleSum: 0, saleN: 0, profitSum: 0, profitN: 0, daysSum: 0, daysN: 0
      };
    }
    return models[name];
  }
  inventory.forEach(function (row) {
    var item = bucket(modelName(row.item));
    item.bought += 1;
    if (row.listingDate) item.listed += 1;
    if (row.statusClass === 'sold') item.sold += 1;
    if (row.cost != null) { item.costSum += row.cost; item.costN += 1; }
    if (row.statusClass === 'sold' && row.daysListed != null) { item.daysSum += row.daysListed; item.daysN += 1; }
  });
  sales.forEach(function (row) {
    var item = bucket(modelName(row.item));
    if (row.revenue != null) { item.saleSum += row.revenue; item.saleN += 1; }
    if (row.profit != null) { item.profitSum += row.profit; item.profitN += 1; }
  });
  var productRows = Object.keys(models).map(function (key) { return models[key]; })
    .filter(function (item) { return item.bought || item.sold; })
    .sort(function (a, b) { return b.sold - a.sold || b.bought - a.bought; })
    .map(function (item) {
      return [
        item.model, item.brand, String(item.bought), String(item.listed), String(item.sold),
        formatPct(item.listed ? item.sold / item.listed : null),
        formatGbp(item.costN ? item.costSum / item.costN : null),
        formatGbp(item.saleN ? item.saleSum / item.saleN : null),
        formatGbp(item.profitN ? item.profitSum / item.profitN : null),
        item.daysN ? String(moneyRound(item.daysSum / item.daysN)) : ''
      ];
    });

  return [
    sheetFrom('Cashflow', ['MONTH START (12th)', 'MONTH END (11th)', 'REVENUE', 'COST OF PRODUCTS SOLD', 'GROSS PROFIT', 'ROI', 'STOCK PURCHASES', 'EXPENSES', 'TOTAL EXPENDITURE', 'NET CASHFLOW', 'ITEMS SOLD', 'ITEMS PURCHASED'], cashRows),
    sheetFrom('KPI Dash', ['WEEK START', 'REVENUE', 'ITEMS SOLD', 'ASP', 'SPENDING', 'ITEMS PURCHASED', 'ACPI', 'GROSS PROF', 'NET PROF', 'ROI % (GROSS)', 'STR', '', 'ALL-TIME KPIs', ''], kpiRows),
    sheetFrom('Spending', ['WEEK START', 'WEEK END', 'SPEND GOAL', 'ACT SPEND', 'EST REV', 'TOTAL ITEMS', 'EST ROI', 'LEFT VS GOAL'], spendRows),
    sheetFrom('Product Performance', ['MODEL', 'BRAND', 'PAIRS BOUGHT', 'PAIRS LISTED', 'PAIRS SOLD', 'STR', 'AVG COP', 'AVG SALE', 'PROFIT / PAIR', 'AVG DAYS'], productRows)
  ];
}

function applyIllustratedSheets(payload) {
  var illustrated = illustrateSheets(payload);
  var byName = {};
  (payload.sheets || []).forEach(function (sheet) { byName[sheet.name] = sheet; });
  illustrated.forEach(function (sheet) { byName[sheet.name] = sheet; });
  payload.sheets = BOOK_TAB_NAMES.map(function (name) {
    return byName[name] || { name: name, headers: [], rows: [], total: 0, truncated: false, missing: true };
  });
  return payload;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    BOOK_TAB_NAMES: BOOK_TAB_NAMES,
    BUDGET_DEFAULTS: BUDGET_DEFAULTS,
    addIsoDays: addIsoDays,
    weekStartThursday: weekStartThursday,
    monthWindow: monthWindow,
    classifyStatus: classifyStatus,
    budgetForSales: budgetForSales,
    buildPayload: buildPayload,
    illustrateSheets: illustrateSheets,
    applyIllustratedSheets: applyIllustratedSheets,
    presentSheet: presentSheet
  };
}
