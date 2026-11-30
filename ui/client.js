var VIEWS = ['home', 'stock', 'upload', 'sales', 'purchases', 'budget', 'expenses', 'books', 'more'];
var NAV = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'stock', label: 'Stock', icon: 'box' },
  { id: 'upload', label: 'Upload', icon: 'camera' },
  { id: 'sales', label: 'Sales', icon: 'tag' },
  { id: 'purchases', label: 'Purchases', icon: 'bag' },
  { id: 'budget', label: 'Budget', icon: 'wallet' },
  { id: 'expenses', label: 'Expenses', icon: 'card' },
  { id: 'books', label: 'Books', icon: 'grid' }
];
var TABS = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'stock', label: 'Stock', icon: 'box' },
  { id: 'upload', label: 'Upload', icon: 'camera' },
  { id: 'sales', label: 'Sales', icon: 'tag' },
  { id: 'more', label: 'More', icon: 'more' }
];
var MORE = [
  { id: 'purchases', label: 'Purchases', note: 'Pairs bought and what they cost', icon: 'bag' },
  { id: 'budget', label: 'Budget', note: 'This week’s allowance and what is left', icon: 'wallet' },
  { id: 'expenses', label: 'Expenses', note: 'Costs that are not stock', icon: 'card' },
  { id: 'books', label: 'Books', note: 'The spreadsheet, read-only', icon: 'grid' }
];
var TITLES = {
  home: 'Overview', stock: 'Stock', upload: 'Upload', sales: 'Sales',
  purchases: 'Purchases', budget: 'Budget', expenses: 'Expenses', books: 'Books', more: 'More'
};
var ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5"/><path d="M7 10.5V20h10V10.5"/>',
  box: '<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M3 8v8l9 4 9-4V8"/><path d="M12 12v8"/>',
  camera: '<path d="M4 8h3l1.5-2h7L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8L3 12z"/><circle cx="8" cy="8" r="1.2" fill="currentColor" stroke="none"/>',
  bag: '<path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><path d="M16 14.5h3"/>',
  card: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>',
  grid: '<rect x="4" y="4" width="6" height="6"/><rect x="14" y="4" width="6" height="6"/><rect x="4" y="14" width="6" height="6"/><rect x="14" y="14" width="6" height="6"/>',
  more: '<circle cx="6" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="18" cy="12" r="1.4" fill="currentColor" stroke="none"/>'
};
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
var WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

var state = {
  view: 'home',
  demo: false,
  loading: true,
  refreshing: false,
  error: '',
  books: null,
  config: null,
  items: [],
  selected: null,
  photos: [],
  photoSeq: 0,
  preparing: 0,
  busy: false,
  showAll: false,
  stockError: '',
  stockLoading: true,
  stockFilter: 'onhand',
  bookTab: 'Inventory Tracker',
  q: {}
};
var els = {};

function icon(name) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
}
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
function money(n) {
  if (n == null || n === '' || !isFinite(Number(n))) return '—';
  var v = Number(n);
  var abs = Math.abs(v).toFixed(2);
  var parts = abs.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (v < 0 ? '-£' : '£') + parts.join('.');
}
function pct(ratio) {
  if (ratio == null || !isFinite(Number(ratio))) return '—';
  return (Number(ratio) * 100).toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
}
function prettyDate(iso) {
  if (!iso) return '—';
  var p = String(iso).split('-');
  if (p.length < 3) return esc(iso);
  return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1] + ' ' + p[0];
}
function shortDate(iso) {
  var p = String(iso).split('-');
  return Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1];
}
function rangeLabel(start, end) {
  if (!start) return '';
  var a = start.split('-');
  var b = (end || start).split('-');
  var left = Number(a[2]) + ' ' + MONTHS[Number(a[1]) - 1];
  var right = Number(b[2]) + ' ' + MONTHS[Number(b[1]) - 1];
  if (a[0] === b[0]) return left + ' – ' + right + ' ' + b[0];
  return left + ' ' + a[0] + ' – ' + right + ' ' + b[0];
}
function weekdayName(iso) {
  var p = String(iso || '').split('-');
  var dt = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  return WEEKDAYS[dt.getUTCDay()] || '';
}
function pairs(n) { return n + (n === 1 ? ' pair' : ' pairs'); }
function isView(id) { return VIEWS.indexOf(id) !== -1; }
function isDemo() { return /(?:\?|&)demo=1(?:&|$)/.test(location.search); }
function safeUrl(url) {
  return typeof url === 'string' && /^https:\/\/[^\s<>"]+$/i.test(url) ? url : '';
}
function safeDriveUrl(url) {
  return typeof url === 'string' && /^https:\/\/drive\.google\.com\//.test(url) ? url : '';
}

function show(id) {
  if (!isView(id)) id = 'home';
  state.view = id;
  if (location.hash !== '#' + id) location.hash = id;
  paint();
  window.scrollTo(0, 0);
}

function paint() {
  renderChrome();
  var upload = document.getElementById('uploadMount');
  var content = document.getElementById('content');
  if (state.view === 'upload') {
    content.hidden = true;
    upload.hidden = false;
  } else {
    upload.hidden = true;
    content.hidden = false;
    content.innerHTML = renderView();
  }
}

function renderChrome() {
  document.getElementById('pageTitle').textContent = TITLES[state.view] || 'Wearwhile';
  document.getElementById('when').textContent = whenText();
  document.getElementById('samplePill').hidden = !state.demo;
  document.getElementById('demoNote').hidden = !state.demo;
  document.getElementById('sideNav').innerHTML = NAV.map(function (item) {
    var active = state.view === item.id;
    return '<button type="button" data-go="' + item.id + '"' + (active ? ' class="active" aria-current="page"' : '') + '>' + icon(item.icon) + esc(item.label) + '</button>';
  }).join('');
  document.getElementById('tabbar').innerHTML = TABS.map(function (item) {
    var active = item.id === 'more'
      ? ['purchases', 'budget', 'expenses', 'books', 'more'].indexOf(state.view) !== -1
      : state.view === item.id;
    return '<button type="button" data-go="' + item.id + '"' + (active ? ' class="active" aria-current="page"' : '') + '>' + icon(item.icon) + esc(item.label) + '</button>';
  }).join('');
  setReloadLabel();
}

function whenText() {
  if (state.loading) return 'Loading your books…';
  if (!state.books) return '';
  var updated = state.books.updatedLondon ? 'Updated ' + state.books.updatedLondon : '';
  var day = state.books.today ? weekdayName(state.books.today) + ' ' + prettyDate(state.books.today) : '';
  return [day, updated].filter(Boolean).join(' · ');
}
function setReloadLabel() {
  var button = document.getElementById('reload');
  button.textContent = state.refreshing ? 'Refreshing…' : 'Refresh';
  button.disabled = state.refreshing;
}

function renderView() {
  if (state.view === 'home') return renderHome();
  if (state.view === 'stock') return renderStock();
  if (state.view === 'sales') return renderSales();
  if (state.view === 'purchases') return renderPurchases();
  if (state.view === 'budget') return renderBudget();
  if (state.view === 'expenses') return renderExpenses();
  if (state.view === 'books') return renderBooks();
  if (state.view === 'more') return renderMore();
  return renderHome();
}
function notReady() {
  if (state.loading) return skeleton(4);
  if (state.error) return errorCard(state.error);
  return errorCard('The books have not loaded.');
}
function skeleton(n) {
  var html = '';
  for (var i = 0; i < n; i++) html += '<div class="skeleton"></div>';
  return html;
}
function errorCard(message) {
  return '<div class="error-card"><p>' + esc(message) + '</p><button type="button" class="btn" data-action="reload">Try again</button></div>';
}
function backLink() {
  return '<button type="button" class="back" data-go="more">More</button>';
}
function ruleSentence(rule) {
  rule = rule || { base: 250, bonus: 50, every: 5 };
  return money(rule.base) + ' a week, Thursday to Wednesday, plus ' + money(rule.bonus) + ' for every ' + rule.every + ' sales in that week.';
}

function renderHome() {
  if (!state.books) return notReady();
  var books = state.books;
  var totals = books.totals;
  var week = books.thisWeek;
  return [
    warningNote(),
    '<div class="split">',
      renderHero(week, books.rule),
      renderMonth(books.thisMonth),
    '</div>',
    '<section class="stats">',
      stat('Revenue', money(totals.revenue), totals.salesCount + ' sales'),
      stat('Gross profit', money(totals.grossProfit), pct(totals.grossMargin) + ' margin · ' + pct(totals.roi) + ' ROI'),
      stat('Net profit', money(totals.netProfit), 'After expenses'),
      stat('Average sell', money(totals.avgSell), 'Average buy ' + money(totals.avgBuy)),
      stat('On hand', String(totals.onHandCount), totals.listedCount + ' listed · ' + totals.notListedCount + ' not listed'),
      stat('Stock cost', money(totals.onHandCost), 'Listed at ' + money(totals.listedValue)),
      stat('Spend', money(totals.spend), totals.purchaseCount + ' purchases'),
      stat('Expenses', money(totals.expenses), 'All time'),
    '</section>',
    '<section class="panel"><h2>Revenue and profit</h2>',
      legend([['#1c2430', 'Revenue'], ['#0f766e', 'Gross profit']]),
      groupedBars(chartWeeks(), [
        { key: 'revenue', label: 'Revenue', color: '#1c2430' },
        { key: 'profit', label: 'Gross profit', color: '#0f766e' }
      ], 'Weekly revenue and gross profit'),
    '</section>',
    '<section class="panel"><h2>Spend and budget</h2>',
      legend([['#57534e', 'Spent'], ['#c4bdb4', 'Budget']]),
      groupedBars(chartWeeks(), [
        { key: 'spend', label: 'Spent', color: '#57534e' },
        { key: 'budget', label: 'Budget', color: '#c4bdb4' }
      ], 'Weekly spend and budget'),
    '</section>',
    '<div class="split">',
      '<section class="panel"><h2>Not listed</h2>', renderToList(), '</section>',
      '<section class="panel"><h2>Latest sales</h2>', renderLatestSales(), '</section>',
    '</div>',
    howCounted()
  ].join('');
}
function stat(label, value, sub) {
  return '<article class="stat"><p>' + esc(label) + '</p><strong>' + value + '</strong><span>' + esc(sub || '') + '</span></article>';
}
function legend(items) {
  return '<p class="legend">' + items.map(function (item) {
    return '<span><b style="background:' + item[0] + '"></b>' + esc(item[1]) + '</span>';
  }).join('') + '</p>';
}
function renderHero(week, rule) {
  var over = week.left < 0;
  var width = week.budget > 0 ? Math.max(0, Math.min(100, Math.round(week.spend / week.budget * 100))) : 0;
  var dots = '';
  for (var i = 0; i < week.every; i++) dots += '<i' + (i < week.toward ? ' class="on"' : '') + '></i>';
  var days = week.daysLeft + (week.daysLeft === 1 ? ' day left' : ' days left');
  return [
    '<section class="week-hero">',
      '<p class="kicker">This week · ' + esc(rangeLabel(week.start, week.end)) + '</p>',
      '<p class="hero-num">' + money(Math.abs(week.left)) + (over ? ' over' : ' left') + '</p>',
      '<p class="hero-sub">' + money(week.spend) + ' spent of ' + money(week.budget) + ' · ' + esc(days) + ' · ' + week.sales + ' sales</p>',
      '<div class="meter' + (over ? ' over' : '') + '" role="img" aria-label="' + width + ' percent of the budget spent"><span style="width:' + width + '%"></span></div>',
      '<div class="dots" aria-hidden="true">' + dots + '</div>',
      '<p class="rule">' + esc(bonusCopy(week)) + '</p>',
      '<p class="rule">' + esc(ruleSentence(rule)) + '</p>',
    '</section>'
  ].join('');
}
function bonusCopy(week) {
  var toward = week.toward + ' of ' + week.every + ' sales toward the next ' + money(week.bonusEach);
  if (week.sets > 0) return money(week.bonus) + ' added for ' + (week.sets * week.every) + ' sales. ' + toward + '.';
  return toward + '.';
}
function renderMonth(month) {
  return [
    '<section class="panel">',
      '<h2>This month</h2>',
      '<p class="kicker">' + esc(rangeLabel(month.start, month.end)) + ' · 12th to the 11th</p>',
      statLine('Revenue', money(month.revenue)),
      statLine('Stock spend', money(month.spend)),
      statLine('Expenses', money(month.expenses)),
      statLine('Cash left', money(month.netCashflow)),
      '<p class="note">Cash left is sales money in, minus stock bought and expenses. It is not the same as profit.</p>',
    '</section>'
  ].join('');
}
function statLine(label, value) {
  return '<div class="month-row"><span>' + esc(label) + '</span><strong>' + value + '</strong></div>';
}
function chartWeeks() {
  return (state.books.weeks || []).slice(-8).map(function (week) {
    return { label: shortDate(week.start), revenue: week.revenue, profit: week.profit, spend: week.spend, budget: week.budget };
  });
}
function groupedBars(rows, series, label) {
  if (!rows.length) return '<p class="empty">Nothing to chart yet.</p>';
  var width = Math.max(560, rows.length * 76);
  var height = 220;
  var padL = 44;
  var padR = 8;
  var padT = 12;
  var padB = 32;
  var max = 1;
  rows.forEach(function (row) {
    series.forEach(function (item) {
      var n = Number(row[item.key]) || 0;
      if (n > max) max = n;
    });
  });
  var innerW = width - padL - padR;
  var innerH = height - padT - padB;
  var groupW = innerW / rows.length;
  var barW = Math.min(14, (groupW - 18) / series.length);
  var parts = ['<div class="chart-scroll"><svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(label) + '">'];
  for (var g = 0; g <= 3; g++) {
    var y = padT + innerH - (innerH * g / 3);
    var val = max * g / 3;
    parts.push('<line class="grid" x1="' + padL + '" y1="' + y + '" x2="' + (width - padR) + '" y2="' + y + '"/>');
    parts.push('<text class="axis" x="' + (padL - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + esc(axisMoney(val)) + '</text>');
  }
  rows.forEach(function (row, i) {
    series.forEach(function (item, si) {
      var n = Math.max(0, Number(row[item.key]) || 0);
      var bh = innerH * (n / max);
      var x = padL + i * groupW + (groupW - series.length * barW - (series.length - 1) * 3) / 2 + si * (barW + 3);
      var y = padT + innerH - bh;
      parts.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(bh, 0).toFixed(1) + '" rx="3" fill="' + item.color + '"><title>' + esc(item.label + ' ' + money(row[item.key])) + '</title></rect>');
    });
    parts.push('<text class="axis" x="' + (padL + i * groupW + groupW / 2) + '" y="' + (height - 10) + '" text-anchor="middle">' + esc(row.label) + '</text>');
  });
  parts.push('</svg></div>');
  return parts.join('');
}
function axisMoney(n) {
  if (n >= 1000) return '£' + (n / 1000).toFixed(1) + 'k';
  return '£' + Math.round(n);
}
function renderToList() {
  var rows = (state.books.inventory || []).filter(function (row) { return row.statusClass === 'notListed'; }).slice(0, 4);
  if (!rows.length) return '<p class="empty">Everything on hand is listed.</p>';
  return rows.map(function (row) {
    return '<button type="button" class="pair" data-go="stock" data-filter="notListed"><span><strong>' + esc(row.sku || 'No SKU') + ' · ' + esc(row.item) + '</strong><span>' + esc(row.size || '') + ' · ' + money(row.cost) + '</span></span></button>';
  }).join('') + '<p class="note">' + state.books.totals.notListedCount + ' not listed. <button type="button" class="text-button" data-go="stock" data-filter="notListed">Show stock</button></p>';
}
function renderLatestSales() {
  var rows = (state.books.sales || []).slice().sort(byDateDesc).slice(0, 4);
  if (!rows.length) return '<p class="empty">No sales in the sheet yet.</p>';
  return rows.map(function (row) {
    var profit = row.profit == null ? '' : money(row.profit);
    return '<div class="month-row"><span><strong>' + esc(row.item || row.sku || 'Sale') + '</strong><span class="meta">' + esc(prettyDate(row.date)) + ' · ' + esc(row.platform || '') + '</span></span><strong class="' + ((row.profit || 0) < 0 ? 'down' : 'up') + '">' + profit + '</strong></div>';
  }).join('');
}
function warningNote() {
  var list = (state.books && state.books.warnings) || [];
  if (!list.length) return '';
  return '<p class="note">' + esc(list.join(' ')) + '</p>';
}
function howCounted() {
  return [
    '<details class="how panel"><summary>How this is counted</summary>',
    '<p>Revenue, cost, and profit come from Item Profits. Spend comes from Purchases. Expenses come from the Expenses tab. On hand is Available plus Not listed. Listed means the status Available.</p>',
    '<p>Gross profit is the sale price minus what that pair cost. Net profit is gross profit minus expenses. Stock you still hold is not treated as a loss.</p>',
    '<p>The week runs Thursday to Wednesday. The month runs from the 12th to the 11th, same as the Cashflow tab. ' + esc(ruleSentence(state.books.rule)) + ' The Spending tab’s own goal is shown as well when it is filled in.</p>',
    '</details>'
  ].join('');
}

function renderStock() {
  if (!state.books) return notReady();
  var counts = stockCounts();
  return [
    '<div class="chips">',
      stockChip('all', 'All', counts.all),
      stockChip('onhand', 'On hand', counts.onhand),
      stockChip('listed', 'Listed', counts.listed),
      stockChip('notListed', 'Not listed', counts.notListed),
      stockChip('sold', 'Sold', counts.sold),
    '</div>',
    searchBox('Search SKU, shoe, or platform'),
    '<p class="result-line" id="resultCount">' + esc(resultCountText()) + '</p>',
    '<div id="results">' + renderResults() + '</div>'
  ].join('');
}
function stockChip(id, label, count) {
  var on = state.stockFilter === id ? ' on' : '';
  return '<button type="button" class="chip-btn' + on + '" data-filter="' + id + '">' + esc(label) + ' ' + count + '</button>';
}
function stockCounts() {
  var rows = state.books.inventory || [];
  return {
    all: rows.length,
    onhand: rows.filter(isOnHand).length,
    listed: rows.filter(function (row) { return row.statusClass === 'listed'; }).length,
    notListed: rows.filter(function (row) { return row.statusClass === 'notListed'; }).length,
    sold: rows.filter(function (row) { return row.statusClass === 'sold'; }).length
  };
}
function isOnHand(row) {
  return row.statusClass === 'listed' || row.statusClass === 'notListed' || row.statusClass === 'onHand';
}
function filteredInventory() {
  var rows = (state.books.inventory || []).filter(function (row) {
    if (state.stockFilter === 'onhand') return isOnHand(row);
    if (state.stockFilter === 'listed') return row.statusClass === 'listed';
    if (state.stockFilter === 'notListed') return row.statusClass === 'notListed';
    if (state.stockFilter === 'sold') return row.statusClass === 'sold';
    return true;
  });
  return filterQuery(rows, ['sku', 'item', 'status', 'platform', 'size']);
}

function renderSales() {
  if (!state.books) return notReady();
  return searchBox('Search sales') + '<p class="result-line" id="resultCount">' + esc(resultCountText()) + '</p><div id="results">' + renderResults() + '</div>';
}
function renderPurchases() {
  if (!state.books) return notReady();
  return backLink() + searchBox('Search purchases') + '<p class="result-line" id="resultCount">' + esc(resultCountText()) + '</p><div id="results">' + renderResults() + '</div>';
}
function renderExpenses() {
  if (!state.books) return notReady();
  var rows = state.books.expenses || [];
  var cats = {};
  rows.forEach(function (row) {
    var key = row.category || 'Uncategorised';
    cats[key] = (cats[key] || 0) + (row.cost || 0);
  });
  var summary = Object.keys(cats).sort().map(function (key) {
    return statLine(key, money(cats[key]));
  }).join('');
  return backLink() + '<section class="panel" style="margin-top:0"><h2>By category</h2>' + (summary || '<p class="empty">No expenses yet.</p>') + statLine('Total', money(state.books.totals.expenses)) + '</section>' + searchBox('Search expenses') + '<div id="results">' + renderResults() + '</div>';
}
function renderBudget() {
  if (!state.books) return notReady();
  var books = state.books;
  var week = books.thisWeek;
  var rows = (books.weeks || []).slice().reverse();
  var body = rows.map(function (item) {
    return '<tr><td>' + esc(rangeLabel(item.start, item.end)) + '</td><td class="num">' + item.sales + '</td><td class="num">' + money(item.budget) + '</td><td class="num">' + money(item.spend) + '</td><td class="num ' + (item.left < 0 ? 'down' : '') + '">' + money(item.left) + '</td><td class="num">' + (item.sheetGoal == null ? '—' : money(item.sheetGoal)) + '</td></tr>';
  }).join('');
  var cards = rows.map(function (item) {
    return '<article class="card"><div class="card-top"><strong>' + esc(rangeLabel(item.start, item.end)) + '</strong><strong>' + money(item.left) + ' left</strong></div><p class="meta">' + item.sales + ' sales · budget ' + money(item.budget) + ' · spent ' + money(item.spend) + '</p><p class="meta">Goal in the books ' + (item.sheetGoal == null ? '—' : money(item.sheetGoal)) + '</p></article>';
  }).join('');
  var goalNote = week.sheetGoal == null ? '' : '<p class="note">The Spending tab has ' + money(week.sheetGoal) + ' as this week’s goal' + (Math.abs(week.sheetGoal - week.budget) > 0.009 ? ', before the sales bonus.' : '.') + '</p>';
  return [
    backLink(),
    renderHero(week, books.rule),
    goalNote,
    '<section class="panel"><h2>Recent weeks</h2>',
    '<div class="only-mobile">' + (cards || '<p class="empty">No weeks yet.</p>') + '</div>',
    '<div class="only-desktop table-wrap"><table><thead><tr><th>Week</th><th class="num">Sales</th><th class="num">Budget</th><th class="num">Spent</th><th class="num">Left</th><th class="num">Goal in the books</th></tr></thead><tbody>',
    body || '<tr><td colspan="6">No weeks yet.</td></tr>',
    '</tbody></table></div>',
    '<p class="note">Spent is the Purchases total for that Thursday-to-Wednesday week. Budget adds ' + money(books.rule.bonus) + ' for every ' + books.rule.every + ' sales in the same week. Goal in the books is the SPEND GOAL cell, when the sheet has one.</p>',
    '</section>'
  ].join('');
}
function renderBooks() {
  if (!state.books) return notReady();
  var sheets = state.books.sheets || [];
  var current = sheets.filter(function (sheet) { return sheet.name === state.bookTab; })[0] || sheets[0];
  if (current) state.bookTab = current.name;
  var chips = sheets.map(function (sheet) {
    var on = sheet.name === state.bookTab ? ' on' : '';
    return '<button type="button" class="chip-btn' + on + '" data-book="' + esc(sheet.name) + '">' + esc(sheet.name) + '</button>';
  }).join('');
  var link = sheetLink();
  return backLink() + '<p class="note">Read-only. The bookkeeping bot still owns this spreadsheet. Nothing here changes it.' + (link ? ' ' + link : '') + '</p><div class="chips">' + chips + '</div>' + searchBox('Search this tab') + '<p class="result-line" id="resultCount">' + esc(resultCountText()) + '</p><div id="results">' + renderResults() + '</div>';
}
function sheetLink() {
  var url = state.books && safeUrl(state.books.sheetUrl);
  if (!url || url.indexOf('https://docs.google.com/spreadsheets/') !== 0) return '';
  return '<a class="text-link" href="' + esc(url) + '" target="_blank" rel="noopener">Open the spreadsheet</a>';
}
function renderMore() {
  return '<div class="menu">' + MORE.map(function (item) {
    return '<button type="button" class="menu-item" data-go="' + item.id + '">' + icon(item.icon) + '<span><strong>' + esc(item.label) + '</strong><span>' + esc(item.note) + '</span></span></button>';
  }).join('') + '</div>';
}

function searchBox(placeholder) {
  return '<label class="search"><span class="sr">Search</span><input id="q" type="search" enterkeyhint="search" placeholder="' + esc(placeholder) + '" value="' + esc(state.q[state.view] || '') + '"></label>';
}
function query() { return String(state.q[state.view] || '').trim().toLowerCase(); }
function filterQuery(rows, keys) {
  var q = query();
  if (!q) return rows;
  return rows.filter(function (row) {
    return keys.map(function (key) { return row[key] || ''; }).join(' ').toLowerCase().indexOf(q) !== -1;
  });
}
function byDateDesc(a, b) {
  if (a.date === b.date) return (b.rowNumber || 0) - (a.rowNumber || 0);
  return a.date < b.date ? 1 : -1;
}
function resultCountText() {
  if (state.view === 'stock') return pairs(filteredInventory().length);
  if (state.view === 'sales') return filteredSales().length + ' sales';
  if (state.view === 'purchases') return filteredPurchases().length + ' purchases';
  if (state.view === 'books') {
    var shown = bookRows().rows.length;
    var total = bookRows().total;
    return shown + (shown === total ? '' : ' of ' + total) + ' rows';
  }
  return '';
}
function filteredSales() {
  return filterQuery((state.books.sales || []).slice().sort(byDateDesc), ['date', 'item', 'platform', 'sku']);
}
function filteredPurchases() {
  return filterQuery((state.books.purchases || []).slice().sort(byDateDesc), ['date', 'product', 'size', 'gender', 'seller', 'boughtOn', 'sku', 'grade']);
}
function bookRows() {
  var sheet = (state.books.sheets || []).filter(function (item) { return item.name === state.bookTab; })[0];
  if (!sheet || sheet.missing) return { headers: [], rows: [], total: 0, missing: true, truncated: false };
  var q = query();
  var rows = sheet.rows || [];
  if (q) rows = rows.filter(function (row) { return row.join(' ').toLowerCase().indexOf(q) !== -1; });
  return { headers: sheet.headers || [], rows: rows, total: (sheet.rows || []).length, missing: false, truncated: sheet.truncated };
}
function renderResults() {
  if (state.view === 'stock') return renderStockResults(filteredInventory());
  if (state.view === 'sales') return renderSaleResults(filteredSales());
  if (state.view === 'purchases') return renderPurchaseResults(filteredPurchases());
  if (state.view === 'expenses') return renderExpenseResults(filterQuery((state.books.expenses || []).slice().sort(byDateDesc), ['date', 'expense', 'category', 'notes', 'paymentMethod']));
  if (state.view === 'books') return renderBookTable(bookRows());
  return '';
}
function badge(status, statusClass) {
  var known = { listed: 1, notListed: 1, sold: 1, onHand: 1, other: 1 };
  var kind = known[statusClass] ? statusClass : 'other';
  return '<span class="badge badge-' + kind + '">' + esc(status || 'No status') + '</span>';
}
function renderStockResults(rows) {
  if (!rows.length) return '<p class="empty">Nothing in this filter.</p>';
  var shown = rows.slice(0, 300);
  var cards = shown.map(function (row) {
    var price = row.listedPrice != null ? ' · listed ' + money(row.listedPrice) : '';
    var days = row.statusClass === 'listed' && row.daysListed != null ? ' · ' + row.daysListed + ' days listed' : '';
    return '<article class="card"><div class="card-top"><span class="sku-code">' + esc(row.sku || 'No SKU') + '</span>' + badge(row.status, row.statusClass) + '</div><h3>' + esc(row.item || 'Untitled') + '</h3><p class="meta">' + esc(row.size || 'Size not in the name') + ' · cost ' + money(row.cost) + price + '</p><p class="meta">' + esc(row.platform || 'No platform') + ' · Bought ' + esc(prettyDate(row.purchaseDate)) + days + '</p></article>';
  }).join('');
  var head = '<tr><th>SKU</th><th>Item</th><th>Status</th><th class="num">Cost</th><th class="num">Listed</th><th>Platform</th><th>Bought</th><th>Listed on</th><th>Sold</th></tr>';
  var body = shown.map(function (row) {
    return '<tr><td>' + esc(row.sku) + '</td><td class="wrap">' + esc(row.item) + '</td><td>' + badge(row.status, row.statusClass) + '</td><td class="num">' + money(row.cost) + '</td><td class="num">' + money(row.listedPrice) + '</td><td>' + esc(row.platform) + '</td><td>' + esc(prettyDate(row.purchaseDate)) + '</td><td>' + esc(prettyDate(row.listingDate)) + '</td><td>' + esc(prettyDate(row.saleDate)) + '</td></tr>';
  }).join('');
  var more = rows.length > shown.length ? '<p class="note">Showing the first ' + shown.length + '. Search to narrow the list.</p>' : '';
  return '<div class="only-mobile">' + cards + '</div><div class="only-desktop table-wrap"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' + more;
}
function renderSaleResults(rows) {
  if (!rows.length) return '<p class="empty">No sales match.</p>';
  var cards = rows.slice(0, 300).map(function (row) {
    return '<article class="card"><div class="card-top"><span>' + esc(prettyDate(row.date)) + '</span>' + badge(row.platform || 'Sale', 'listed') + '</div><h3>' + esc(row.item || row.sku) + '</h3><p class="meta">' + esc(row.sku || '') + ' · ' + money(row.revenue) + ' sale · ' + money(row.cost) + ' cost</p><p class="meta ' + ((row.profit || 0) < 0 ? 'down' : 'up') + '">' + money(row.profit) + ' profit · ' + pct(row.roi) + ' ROI</p></article>';
  }).join('');
  var body = rows.slice(0, 300).map(function (row) {
    return '<tr><td>' + esc(prettyDate(row.date)) + '</td><td>' + esc(row.sku) + '</td><td class="wrap">' + esc(row.item) + '</td><td>' + esc(row.platform) + '</td><td class="num">' + money(row.revenue) + '</td><td class="num">' + money(row.cost) + '</td><td class="num">' + money(row.profit) + '</td><td class="num">' + pct(row.roi) + '</td></tr>';
  }).join('');
  return '<div class="only-mobile">' + cards + '</div><div class="only-desktop table-wrap"><table><thead><tr><th>Date</th><th>SKU</th><th>Item</th><th>Platform</th><th class="num">Revenue</th><th class="num">Cost</th><th class="num">Profit</th><th class="num">ROI</th></tr></thead><tbody>' + body + '</tbody></table></div>';
}
function renderPurchaseResults(rows) {
  if (!rows.length) return '<p class="empty">No purchases match.</p>';
  var cards = rows.slice(0, 300).map(function (row) {
    var link = safeUrl(row.invoice);
    var invoice = link ? '<a href="' + esc(link) + '" target="_blank" rel="noopener">Invoice</a>' : '';
    return '<article class="card"><div class="card-top"><span class="sku-code">' + esc(row.sku || '') + '</span><span>' + esc(prettyDate(row.date)) + '</span></div><h3>' + esc(row.product || 'Purchase') + '</h3><p class="meta">' + esc(row.size || '') + ' · ' + esc(row.gender || '') + ' · ' + money(row.totalCost) + '</p><p class="meta">' + esc(row.seller || '') + ' · ' + esc(row.boughtOn || '') + (invoice ? ' · ' + invoice : '') + '</p></article>';
  }).join('');
  var body = rows.slice(0, 300).map(function (row) {
    return '<tr><td>' + esc(prettyDate(row.date)) + '</td><td>' + esc(row.sku) + '</td><td class="wrap">' + esc(row.product) + '</td><td>' + esc(row.size) + '</td><td>' + esc(row.gender) + '</td><td class="num">' + money(row.totalCost) + '</td><td>' + esc(row.seller) + '</td><td>' + esc(row.boughtOn) + '</td></tr>';
  }).join('');
  return '<div class="only-mobile">' + cards + '</div><div class="only-desktop table-wrap"><table><thead><tr><th>Date</th><th>SKU</th><th>Product</th><th>Size</th><th>Gender</th><th class="num">Cost</th><th>Seller</th><th>Bought on</th></tr></thead><tbody>' + body + '</tbody></table></div>';
}
function renderExpenseResults(rows) {
  if (!rows.length) return '<p class="empty">No expenses match.</p>';
  return rows.map(function (row) {
    return '<article class="card"><div class="card-top"><strong>' + esc(row.expense || 'Expense') + '</strong><strong>' + money(row.cost) + '</strong></div><p class="meta">' + esc(prettyDate(row.date)) + ' · ' + esc(row.category || '') + ' · ' + esc(row.paymentMethod || '') + '</p><p class="meta">' + esc(row.notes || '') + '</p></article>';
  }).join('');
}
function renderBookTable(sheet) {
  if (sheet.missing) return '<p class="empty">This tab is not in the spreadsheet.</p>';
  if (!sheet.headers.length) return '<p class="empty">This tab is empty.</p>';
  if (!sheet.rows.length) return '<p class="empty">No rows match.</p>';
  var head = '<tr>' + sheet.headers.map(function (header, index) {
    return '<th class="' + (numHeader(header) ? 'num' : '') + '">' + esc(header || ('Column ' + (index + 1))) + '</th>';
  }).join('') + '</tr>';
  var body = sheet.rows.map(function (row) {
    return '<tr>' + sheet.headers.map(function (header, index) {
      var value = row[index] || '';
      var url = safeUrl(value);
      var shown = url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">Link</a>' : esc(value);
      var cls = numHeader(header) || looksLikeMoney(value) ? 'num' : '';
      return '<td class="' + cls + '">' + shown + '</td>';
    }).join('') + '</tr>';
  }).join('');
  var note = sheet.truncated ? '<p class="note">Long tabs are cut off at 160 rows here. The totals on Home still use the rows that were read.</p>' : '';
  return '<div class="table-wrap"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div>' + note;
}
function numHeader(header) {
  return /cost|price|revenue|profit|spend|roi|total|amount|goal|asp|acpi|items|pairs|days/i.test(header || '');
}
function looksLikeMoney(value) {
  return /^[-−]?£/.test(value || '') || /%$/.test(value || '');
}

function bindChrome() {
  document.getElementById('sideNav').addEventListener('click', function (event) {
    var button = event.target.closest('[data-go]');
    if (button) show(button.getAttribute('data-go'));
  });
  document.getElementById('tabbar').addEventListener('click', function (event) {
    var button = event.target.closest('[data-go]');
    if (button) show(button.getAttribute('data-go'));
  });
  document.getElementById('content').addEventListener('click', function (event) {
    var go = event.target.closest('[data-go]');
    if (go) {
      if (go.getAttribute('data-filter')) state.stockFilter = go.getAttribute('data-filter');
      if (go.getAttribute('data-book')) state.bookTab = go.getAttribute('data-book');
      show(go.getAttribute('data-go'));
      return;
    }
    var filter = event.target.closest('[data-filter]');
    if (filter) {
      state.stockFilter = filter.getAttribute('data-filter');
      paint();
      return;
    }
    var book = event.target.closest('[data-book]');
    if (book) {
      state.bookTab = book.getAttribute('data-book');
      state.q.books = '';
      paint();
      return;
    }
    if (event.target.closest('[data-action="reload"]')) reload();
  });
  document.getElementById('content').addEventListener('input', function (event) {
    if (event.target.id !== 'q') return;
    state.q[state.view] = event.target.value;
    var box = document.getElementById('results');
    if (box) box.innerHTML = renderResults();
    var count = document.getElementById('resultCount');
    if (count) count.textContent = resultCountText();
  });
  document.getElementById('reload').addEventListener('click', reload);
  window.addEventListener('hashchange', function () {
    var id = (location.hash || '#home').replace(/^#/, '');
    if (!isView(id)) id = 'home';
    if (id === state.view) return;
    state.view = id;
    paint();
    window.scrollTo(0, 0);
  });
}

function reload() {
  if (state.demo || state.refreshing) {
    if (state.demo) paint();
    return;
  }
  state.refreshing = true;
  setReloadLabel();
  Promise.allSettled([server('getBooks', true), server('getStock'), server('getRecent')]).then(applyLoad);
}

function boot() {
  bindChrome();
  bindUpload();
  var start = (location.hash || '').replace(/^#/, '');
  if (!isView(start)) {
    state.view = 'home';
    history.replaceState(null, '', location.pathname + location.search + '#home');
  } else state.view = start;
  if (isDemo()) bootDemo();
  else bootLive();
}
function bootDemo() {
  state.demo = true;
  state.loading = false;
  state.stockLoading = false;
  state.config = {
    categories: ['Trainers', 'Boots', 'Sandals', 'Slides', 'Other'],
    conditions: ['New with tags', 'New without tags', 'Very good', 'Good', 'Satisfactory'],
    genders: ["Men's", "Women's"],
    sizes: ukSizeOptions(3, 13),
    maxPhotos: 20
  };
  fillUploadSelects();
  state.books = buildPayload(WW_SAMPLE.tabs, {
    today: WW_SAMPLE.today, budgetBase: 250, budgetBonus: 50, budgetEvery: 5
  });
  state.books.updatedLondon = WW_SAMPLE.updatedLondon;
  applyIllustratedSheets(state.books);
  state.items = (uploadRows(WW_SAMPLE.tabs['Inventory Tracker'].display).items) || [];
  renderRecent(WW_SAMPLE.recent || []);
  renderMatches();
  paint();
}
function bootLive() {
  if (typeof google === 'undefined' || !google.script || !google.script.run) {
    state.loading = false;
    state.stockLoading = false;
    state.error = 'Open Wearwhile from the deployed web app link, while signed in to Google.';
    state.stockError = state.error;
    paint();
    renderMatches();
    return;
  }
  state.loading = true;
  paint();
  Promise.allSettled([server('getBooks', false), server('getConfig'), server('getRecent'), server('getStock')]).then(function (results) {
    applyLoad([results[0], results[3], results[2]]);
    if (results[1].status === 'fulfilled') {
      state.config = results[1].value;
      fillUploadSelects();
    } else showBanner(results[1].reason.message, 'bad');
  });
}
function applyLoad(results) {
  var booksRes = results[0];
  var stockRes = results[1];
  var recentRes = results[2];
  if (booksRes.status === 'fulfilled') {
    state.books = booksRes.value;
    state.error = '';
  } else state.error = booksRes.reason.message;
  state.stockLoading = false;
  if (stockRes.status === 'fulfilled') {
    applyStock(stockRes.value.items || []);
    state.stockError = '';
  } else {
    state.stockError = stockRes.reason.message;
    renderMatches();
  }
  if (recentRes && recentRes.status === 'fulfilled') renderRecent(recentRes.value.items || []);
  else if (recentRes && recentRes.status === 'rejected') renderRecentError(recentRes.reason.message);
  state.loading = false;
  state.refreshing = false;
  if (state.view !== 'upload') paint();
  else setReloadLabel();
}

function bindUpload() {
  els = {
    form: document.getElementById('form'),
    title: document.getElementById('title'),
    price: document.getElementById('price'),
    size: document.getElementById('size'),
    gender: document.getElementById('gender'),
    condition: document.getElementById('condition'),
    conditionNote: document.getElementById('conditionNote'),
    category: document.getElementById('category'),
    botNote: document.getElementById('botNote'),
    file: document.getElementById('file'),
    banner: document.getElementById('banner'),
    matches: document.getElementById('matches'),
    matchHint: document.getElementById('matchHint'),
    selectedBar: document.getElementById('selectedBar'),
    skuValue: document.getElementById('skuValue'),
    skuWarn: document.getElementById('skuWarn'),
    plan: document.getElementById('plan'),
    photoList: document.getElementById('photoList'),
    photoMeta: document.getElementById('photoMeta'),
    progress: document.getElementById('progress'),
    progressBar: document.getElementById('progressBar'),
    progressFill: document.getElementById('progressFill'),
    progressText: document.getElementById('progressText'),
    send: document.getElementById('send'),
    refresh: document.getElementById('refreshStock'),
    recent: document.getElementById('recent'),
    submitWrap: document.getElementById('submitWrap')
  };
  renderMatches();
  renderRecent([]);
  els.title.addEventListener('input', function () { state.showAll = false; renderMatches(); });
  els.size.addEventListener('change', function () { state.showAll = false; renderMatches(); });
  els.form.addEventListener('input', function () { if (els.banner.classList.contains('good')) hideBanner(); });
  els.form.addEventListener('submit', function (event) { event.preventDefault(); });
  els.refresh.addEventListener('click', refreshStock);
  els.send.addEventListener('click', sendToBot);
  els.file.addEventListener('change', function () {
    var files = Array.prototype.slice.call(els.file.files || []);
    els.file.value = '';
    addFiles(files);
  });
  document.querySelectorAll('.chip input').forEach(function (input) {
    input.addEventListener('change', function () {
      input.closest('.chip').classList.toggle('on', input.checked);
      renderPlan();
    });
  });
  els.matches.addEventListener('click', function (event) {
    var more = event.target.closest('[data-action="more"]');
    if (more) { state.showAll = true; renderMatches(); return; }
    var button = event.target.closest('[data-row]');
    if (!button) return;
    var rowNumber = Number(button.getAttribute('data-row'));
    var item = state.items.filter(function (row) { return row.rowNumber === rowNumber; })[0];
    if (item) choose(item);
  });
  els.photoList.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    if (!button) return;
    var id = Number(button.getAttribute('data-id'));
    var action = button.getAttribute('data-action');
    if (action === 'remove') removePhoto(id);
    if (action === 'up') movePhoto(id, -1);
    if (action === 'down') movePhoto(id, 1);
  });
}

function server(name, payload) {
  return new Promise(function (resolve, reject) {
    if (typeof google === 'undefined' || !google.script || !google.script.run) {
      reject(new Error('Open this page from the deployed web app link, while signed in to Google.'));
      return;
    }
    var runner = google.script.run
      .withSuccessHandler(function (res) {
        if (!res || res.ok === false) {
          reject(new Error((res && res.error) || 'Something went wrong.'));
          return;
        }
        resolve(res);
      })
      .withFailureHandler(function (err) {
        reject(new Error((err && err.message) || 'The connection failed. Check you are signed in, then try again.'));
      });
    if (name === 'getConfig') runner.getConfig();
    else if (name === 'getStock') runner.getStock();
    else if (name === 'getRecent') runner.getRecent();
    else if (name === 'getBooks') runner.getBooks(!!payload);
    else if (name === 'startItem') runner.startItem(payload);
    else if (name === 'addPhoto') runner.addPhoto(payload);
    else if (name === 'finishItem') runner.finishItem(payload);
    else if (name === 'abortItem') runner.abortItem(payload);
    else reject(new Error('Unknown request.'));
  });
}
function fillUploadSelects() {
  if (!state.config) return;
  fillSelect(els.size, state.config.sizes, 'Choose UK size');
  fillSelect(els.gender, state.config.genders, "Choose Men's or Women's");
  fillSelect(els.condition, state.config.conditions, 'Choose condition');
  fillSelect(els.category, state.config.categories, 'Choose category');
}
function fillSelect(select, options, placeholder) {
  var current = select.value;
  select.innerHTML = '';
  var first = document.createElement('option');
  first.value = '';
  first.textContent = placeholder;
  select.appendChild(first);
  (options || []).forEach(function (value) {
    var option = document.createElement('option');
    option.value = value;
    option.textContent = value;
    select.appendChild(option);
  });
  if (current && (options || []).indexOf(current) !== -1) select.value = current;
}
function refreshStock() {
  if (state.demo) { renderMatches(); return; }
  state.stockLoading = true;
  state.stockError = '';
  renderMatches();
  server('getStock').then(function (res) {
    state.stockLoading = false;
    applyStock(res.items || []);
  }).catch(function (err) {
    state.stockLoading = false;
    state.stockError = err.message;
    renderMatches();
  });
}
function applyStock(items) {
  state.items = items || [];
  if (state.selected) {
    var still = state.items.filter(function (item) {
      return item.rowNumber === state.selected.rowNumber && item.sku === state.selected.sku;
    })[0];
    state.selected = still || null;
  }
  renderSku();
  renderMatches();
}
function choose(item) {
  state.selected = item;
  if (!els.size.value && item.size) {
    var exists = Array.prototype.some.call(els.size.options, function (option) { return option.value === item.size; });
    if (exists) els.size.value = item.size;
  }
  renderSku();
  renderMatches();
}
function clearSelection() {
  state.selected = null;
  renderSku();
  renderMatches();
}
function renderSku() {
  var item = state.selected;
  renderSelected();
  if (!item) {
    els.skuValue.textContent = 'Pick a stock row';
    els.skuWarn.hidden = true;
    return;
  }
  if (item.sku) {
    els.skuValue.textContent = item.sku;
    els.skuWarn.hidden = true;
  } else {
    els.skuValue.textContent = 'No SKU in the sheet yet';
    els.skuWarn.hidden = false;
  }
}
function renderSelected() {
  els.selectedBar.innerHTML = '';
  if (!state.selected) { els.selectedBar.hidden = true; return; }
  els.selectedBar.hidden = false;
  var copy = document.createElement('p');
  copy.className = 'selected-copy';
  copy.textContent = 'Selected · ' + (state.selected.sku || 'No SKU') + ' · ' + (state.selected.item || '');
  var clear = document.createElement('button');
  clear.type = 'button';
  clear.className = 'text-button';
  clear.textContent = 'Clear';
  clear.addEventListener('click', clearSelection);
  els.selectedBar.appendChild(copy);
  els.selectedBar.appendChild(clear);
}
function renderMatches() {
  var box = els.matches;
  if (!box) return;
  box.innerHTML = '';
  if (state.stockLoading) { box.appendChild(el('p', 'empty', 'Loading unsold stock…')); return; }
  if (state.stockError) { box.appendChild(el('p', 'empty', state.stockError)); return; }
  if (!state.items.length) {
    box.appendChild(el('p', 'empty', 'No unsold rows on Inventory Tracker.'));
    return;
  }
  var ranked = rankItems(state.items, els.title.value, els.size.value);
  var limit = state.showAll ? ranked.length : 12;
  ranked.slice(0, limit).forEach(function (row) {
    var item = row.item;
    var selected = state.selected && state.selected.rowNumber === item.rowNumber;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'match' + (selected ? ' selected' : '');
    button.setAttribute('role', 'option');
    button.setAttribute('aria-selected', selected ? 'true' : 'false');
    button.setAttribute('data-row', String(item.rowNumber));
    var top = el('span', 'match-top');
    top.appendChild(el('b', '', item.sku || 'No SKU'));
    if (item.size) top.appendChild(el('span', '', item.size));
    button.appendChild(top);
    button.appendChild(el('span', 'match-item', item.item || 'Untitled row'));
    var meta = item.status || 'No status';
    button.appendChild(el('span', 'match-status', item.colour ? meta + ' · ' + item.colour : meta));
    box.appendChild(button);
  });
  if (ranked.length > limit) {
    var more = document.createElement('button');
    more.type = 'button';
    more.className = 'text-button';
    more.setAttribute('data-action', 'more');
    more.textContent = 'Show all ' + ranked.length + ' rows';
    box.appendChild(more);
  }
  els.matchHint.textContent = els.title.value.trim().length > 2 && ranked.length && ranked[0].score < 45
    ? 'No close row for that title. Scroll the list and pick the right one. Photos are not matched on their own.'
    : 'Sold rows stay off this list. Pick the row yourself. Photos are not matched on their own.';
}
function renderPlan() {
  var plans = planDestinations(selectedPlatforms(), { ebayDepop: 'ebay', vinted: 'vinted' });
  els.plan.textContent = plans.length
    ? 'Files into: ' + plans.map(function (plan) { return plan.label; }).join(' and ') + '.'
    : 'Tick at least one. eBay and Depop share one Drive folder. Vinted has its own.';
}
function selectedPlatforms() {
  return Array.prototype.map.call(document.querySelectorAll('input[name="platform"]:checked'), function (input) { return input.value; });
}
function addFiles(files) {
  var maxPhotos = (state.config && state.config.maxPhotos) || 20;
  var queue = files.slice();
  function next() {
    if (!queue.length) { renderPhotos(); return; }
    if (state.photos.length >= maxPhotos) {
      showBanner('Too many photos. ' + maxPhotos + ' is the limit for one item.', 'bad');
      renderPhotos();
      return;
    }
    var file = queue.shift();
    state.preparing += 1;
    renderPhotos();
    compressImage(file).then(function (compressed) {
      state.photos.push({ id: ++state.photoSeq, url: URL.createObjectURL(compressed.blob), base64: compressed.base64, bytes: compressed.bytes });
    }).catch(function () {
      showBanner('Could not use ' + (file.name || 'that photo') + '. On iPhone, set Camera > Formats to Most Compatible, or choose a JPEG.', 'bad');
    }).then(function () {
      state.preparing -= 1;
      next();
    });
  }
  next();
}
function removePhoto(id) {
  var photo = state.photos.filter(function (item) { return item.id === id; })[0];
  if (photo) URL.revokeObjectURL(photo.url);
  state.photos = state.photos.filter(function (item) { return item.id !== id; });
  renderPhotos();
}
function movePhoto(id, direction) {
  var index = -1;
  state.photos.forEach(function (photo, i) { if (photo.id === id) index = i; });
  var target = index + direction;
  if (index < 0 || target < 0 || target >= state.photos.length) return;
  var next = state.photos.slice();
  var moved = next.splice(index, 1)[0];
  next.splice(target, 0, moved);
  state.photos = next;
  renderPhotos();
}
function renderPhotos() {
  els.photoList.innerHTML = '';
  state.photos.forEach(function (photo, index) {
    var row = el('div', 'photo');
    var img = document.createElement('img');
    img.src = photo.url;
    img.alt = 'Photo ' + photoFileName(index + 1);
    row.appendChild(img);
    var body = el('div', 'photo-body');
    body.appendChild(el('strong', '', photoFileName(index + 1)));
    body.appendChild(el('span', 'muted', Math.max(1, Math.round(photo.bytes / 1024)) + ' KB'));
    var actions = el('div', 'photo-actions');
    actions.appendChild(photoButton('Up', 'up', photo.id, index === 0));
    actions.appendChild(photoButton('Down', 'down', photo.id, index === state.photos.length - 1));
    actions.appendChild(photoButton('Remove', 'remove', photo.id, false));
    body.appendChild(actions);
    row.appendChild(body);
    els.photoList.appendChild(row);
  });
  if (state.preparing) els.photoList.appendChild(el('p', 'empty', 'Preparing photo…'));
  var count = state.photos.length;
  els.photoMeta.textContent = count
    ? count + (count === 1 ? ' photo. ' : ' photos. ') + 'Order is the order they are numbered.'
    : 'No photos yet. Camera or photo library. They are resized on this phone before upload.';
}
function photoButton(label, action, id, disabled) {
  var button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('data-action', action);
  button.setAttribute('data-id', String(id));
  button.disabled = disabled;
  return button;
}
function decodeImage(file) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file).catch(function () { return loadImageElement(file); });
  return loadImageElement(file);
}
function loadImageElement(file) {
  return new Promise(function (resolve, reject) {
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}
function renderJpeg(source, maxSide, quality) {
  var scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  var canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  var ctx = canvas.getContext('2d', { alpha: false });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise(function (resolve, reject) {
    canvas.toBlob(function (blob) { if (blob) resolve(blob); else reject(new Error('compress')); }, 'image/jpeg', quality);
  });
}
function compressImage(file) {
  return decodeImage(file).then(function (source) {
    return renderJpeg(source, 1600, 0.82).then(function (first) {
      if (first.size > 900000) {
        return renderJpeg(source, 1280, 0.72).then(function (smaller) {
          if (source.close) source.close();
          return smaller;
        });
      }
      if (source.close) source.close();
      return first;
    });
  }).then(function (blob) {
    if (!blob || blob.size > 2000000) throw new Error('too big');
    return blobToBase64(blob).then(function (base64) { return { blob: blob, base64: base64, bytes: blob.size }; });
  });
}
function blobToBase64(blob) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onload = function () {
      var value = String(reader.result || '');
      var comma = value.indexOf(',');
      resolve(comma === -1 ? value : value.slice(comma + 1));
    };
    reader.onerror = function () { reject(new Error('read')); };
    reader.readAsDataURL(blob);
  });
}
function collectPayload() {
  var selected = state.selected;
  return {
    title: els.title.value,
    price: els.price.value.trim(),
    size: els.size.value,
    gender: els.gender.value,
    condition: els.condition.value,
    conditionNote: els.conditionNote.value,
    category: els.category.value,
    platforms: selectedPlatforms(),
    botNote: els.botNote.value,
    photoCount: state.photos.length,
    rowNumber: selected ? selected.rowNumber : '',
    sku: selected ? selected.sku : '',
    item: selected ? selected.item : ''
  };
}
function sendToBot() {
  if (state.busy) return;
  if (!state.config) { showBanner('Still loading. Try again in a moment.', 'bad'); return; }
  if (state.preparing) { showBanner('Still preparing photos. Try again in a moment.', 'bad'); return; }
  var checked = validateSubmission(collectPayload(), state.config);
  if (checked.error) { showBanner(checked.error, 'bad'); return; }
  if (state.demo) {
    showBanner('Sample mode checks the form, then stops. Open your deployed Wearwhile link to file a pair.', 'bad');
    return;
  }
  state.busy = true;
  els.send.disabled = true;
  els.send.textContent = 'Sending…';
  var total = state.photos.length;
  var steps = total + 2;
  var token = '';
  var started = null;
  setProgress(1 / steps, 'Creating the Drive folder…');
  els.submitWrap.scrollIntoView({ block: 'center' });
  server('startItem', collectPayload()).then(function (res) {
    started = res;
    token = res.token;
    var chain = Promise.resolve();
    state.photos.forEach(function (photo, index) {
      chain = chain.then(function () {
        setProgress((1 + index) / steps, 'Sending photo ' + (index + 1) + ' of ' + total + '…');
        return server('addPhoto', { token: token, index: index + 1, base64: photo.base64 });
      });
    });
    return chain.then(function () {
      setProgress((1 + total) / steps, 'Writing the details…');
      return server('finishItem', { token: token });
    });
  }).then(function (finished) {
    setProgress(1, 'Sent');
    showBanner(successMessage(finished), 'good', true);
    clearForm();
    return server('getRecent').then(function (recent) { renderRecent(recent.items || []); }).catch(function () {});
  }).catch(function (err) {
    var extra = '';
    var aborting = token
      ? server('abortItem', { token: token }).catch(function () {
        extra = ' The half-made folder could not be removed. Delete it in Drive if you see it.';
        if (started && started.destinations) {
          extra += ' ' + started.destinations.map(function (dest) { return dest.label + ': ' + (dest.url || ''); }).join(' ');
        }
      })
      : Promise.resolve();
    return aborting.then(function () {
      showBanner((err.message || 'The send failed. The form is still here.') + extra, 'bad');
    });
  }).then(function () {
    state.busy = false;
    els.send.disabled = false;
    els.send.textContent = 'Send and clear';
    setProgress(null);
  });
}
function successMessage(result) {
  var html = '<strong>Sent.</strong> Filed as ' + esc(result.folderName || 'the item') + '. The form has been cleared.';
  if (result.skuMissing) html += ' No SKU in the sheet yet, so the folder name leaves the SKU out.';
  if (result.warning) html += ' ' + esc(result.warning);
  var links = (result.destinations || []).map(function (dest) {
    var url = safeDriveUrl(dest.url);
    if (!url) return esc(dest.label || 'Folder');
    return '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(dest.label) + ' folder</a>';
  }).join(' · ');
  if (links) html += '<br>' + links;
  return html;
}
function clearForm() {
  els.form.reset();
  document.querySelectorAll('.chip').forEach(function (chip) { chip.classList.remove('on'); });
  state.selected = null;
  state.photos.forEach(function (photo) { URL.revokeObjectURL(photo.url); });
  state.photos = [];
  state.showAll = false;
  renderPhotos();
  renderSku();
  renderMatches();
  renderPlan();
}
function setProgress(fraction, text) {
  if (fraction == null) { els.progress.hidden = true; return; }
  els.progress.hidden = false;
  var pctValue = Math.max(0, Math.min(100, Math.round(fraction * 100)));
  els.progressFill.style.width = pctValue + '%';
  els.progressBar.setAttribute('aria-valuenow', String(pctValue));
  els.progressText.textContent = text || '';
}
function renderRecent(items) {
  els.recent.innerHTML = '';
  if (!items || !items.length) { els.recent.appendChild(el('p', 'empty', 'Nothing sent yet.')); return; }
  items.forEach(function (entry) {
    var card = el('article', 'recent');
    card.appendChild(el('p', 'when', (entry.timeLondon || '') + ' UK'));
    card.appendChild(el('h3', '', (entry.sku || 'No SKU') + ' · ' + (entry.title || '')));
    var count = Number(entry.photoCount) || 0;
    var bits = ['£' + (entry.price || ''), entry.size || '', entry.gender || '', count + (count === 1 ? ' photo' : ' photos')].filter(Boolean);
    card.appendChild(el('p', '', bits.join(' · ')));
    card.appendChild(el('p', '', (entry.destinations || []).join(', ')));
    var links = el('p', 'links');
    (entry.folders || []).forEach(function (folder) {
      var url = safeDriveUrl(folder.url);
      if (!url) return;
      var anchor = document.createElement('a');
      anchor.href = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      anchor.textContent = (folder.label || 'Drive') + ' folder';
      links.appendChild(anchor);
    });
    card.appendChild(links);
    els.recent.appendChild(card);
  });
}
function renderRecentError(message) {
  els.recent.innerHTML = '';
  els.recent.appendChild(el('p', 'empty', message || 'The recent list could not be loaded.'));
}
function showBanner(content, kind, isHtml) {
  els.banner.hidden = false;
  els.banner.className = 'banner ' + kind;
  if (isHtml) els.banner.innerHTML = content;
  else els.banner.textContent = content;
  els.banner.scrollIntoView({ block: 'center' });
}
function hideBanner() {
  els.banner.hidden = true;
  els.banner.textContent = '';
}
function el(tag, className, text) {
  var node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function installManifest() {
  var iconLink = document.querySelector('link[rel="apple-touch-icon"]');
  if (!iconLink) return;
  var manifest = {
    name: 'Wearwhile',
    short_name: 'Wearwhile',
    description: 'Stock, sales, budget, and photo upload for Wearwhile',
    display: 'standalone',
    background_color: '#f3f4f6',
    theme_color: '#f3f4f6',
    start_url: location.pathname + location.search,
    icons: [{ src: iconLink.href, sizes: '180x180', type: 'image/png', purpose: 'any' }]
  };
  var blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
  var link = document.createElement('link');
  link.rel = 'manifest';
  link.href = URL.createObjectURL(blob);
  document.head.appendChild(link);
}

installManifest();
boot();
