/**
 * Fictional stock for the sample preview and screenshots.
 * None of these pairs, sellers, or amounts are from WW Bookkeeping.
 */
var WW_SAMPLE = (function () {
  function cell(value, display) {
    return { v: value, d: display == null ? String(value == null ? '' : value) : display };
  }
  function txt(value) { return cell(value || '', value || ''); }
  function blank() { return cell('', ''); }
  function iso(value) {
    if (!value) return blank();
    var p = value.split('-');
    return cell(value, p[2] + '/' + p[1] + '/' + p[0]);
  }
  function gbp(value) {
    if (value == null || value === '') return blank();
    return cell(value, '£' + Number(value).toFixed(2));
  }
  function num(value) {
    if (value == null || value === '') return blank();
    return cell(value, String(value));
  }
  function pack(rows) {
    return {
      values: rows.map(function (row) { return row.map(function (item) { return item.v; }); }),
      display: rows.map(function (row) { return row.map(function (item) { return item.d; }); })
    };
  }

  var pairs = [
    ['1001', 'Northline Court - White - UK 8', "Men's", 'UK 8', 32, 'Sold', 'Vinted', '2026-10-16', '2026-10-18', '2026-10-24', 55, 58, 'Vinted', 'north.shop', 'Vinted (sample)', 6, 'A'],
    ['1002', 'Harbour Shift - Navy - UK 7', "Women's", 'UK 7', 24, 'Sold', 'Depop', '2026-10-18', '2026-10-20', '2026-10-30', 48, 50, 'Depop', 'harbour.room', 'Depop (sample)', 10, 'A'],
    ['1003', 'Fielding 90 - Grey - UK 9', "Men's", 'UK 9', 40, 'Sold', 'eBay', '2026-10-22', '2026-10-25', '2026-11-02', 75, 72, 'eBay', 'field.desk', 'eBay (sample)', 8, 'B'],
    ['1004', 'Cinder Low - Black - UK 6', "Women's", 'UK 6', 18, 'Sold', 'Vinted', '2026-11-01', '2026-11-03', '2026-11-14', 36, 39, 'Vinted', 'cinder.lane', 'Vinted (sample)', 11, 'A'],
    ['1005', 'Marrow Runner - Green - UK 10', "Men's", 'UK 10', 45, 'Sold', 'Depop', '2026-11-06', '2026-11-08', '2026-11-15', 80, 85, 'Depop', 'marrow.studio', 'Depop (sample)', 7, 'A'],
    ['1006', 'Oak Lane - Cream - UK 5', "Women's", 'UK 5', 21, 'Sold', 'Vinted', '2026-11-10', '2026-11-12', '2026-11-16', 42, 44, 'Vinted', 'oak.shelf', 'Vinted (sample)', 4, 'B'],
    ['1007', 'Pier 27 - Red - UK 8', "Men's", 'UK 8', 28, 'Sold', 'Vinted', '2026-11-13', '2026-11-14', '2026-11-18', 52, 55, 'Vinted', 'pier.market', 'Vinted (sample)', 4, 'A'],
    ['1008', 'Lumen Trail - Blue - UK 9', "Men's", 'UK 9', 36, 'Sold', 'Depop', '2026-11-14', '2026-11-16', '2026-11-17', 64, 66, 'Depop', 'lumen.yard', 'Depop (sample)', 1, 'A'],
    ['1009', 'Northline Court - Black - UK 7', "Women's", 'UK 7', 30, 'Available', 'Vinted, Depop', '2026-11-20', '2026-11-22', '', 58, null, '', 'north.shop', 'Vinted (sample)', 8, 'A'],
    ['1010', 'Harbour Shift - Stone - UK 8', "Men's", 'UK 8', 27, 'Available', 'Vinted', '2026-11-21', '2026-11-23', '', 49, null, '', 'harbour.room', 'Depop (sample)', 7, 'B'],
    ['1011', 'Fielding 90 - Navy - UK 6', "Women's", 'UK 6', 38, 'Available', 'Depop', '2026-11-23', '2026-11-25', '', 70, null, '', 'field.desk', 'Depop (sample)', 5, 'A'],
    ['1012', 'Cinder Low - White - UK 9', "Men's", 'UK 9', 22, 'Not Listed', '', '2026-11-24', '', '', null, null, '', 'cinder.lane', 'Vinted (sample)', null, ''],
    ['1013', 'Marrow Runner - Grey - UK 4', "Women's", 'UK 4', 19, 'Not Listed', '', '2026-11-27', '', '', null, null, '', 'marrow.studio', 'Vinted (sample)', null, ''],
    ['1014', 'Oak Lane - Black - UK 11', "Men's", 'UK 11', 26, 'Not Listed', '', '2026-11-28', '', '', null, null, '', 'oak.shelf', 'eBay (sample)', null, ''],
    ['1015', 'Pier 27 - Green - UK 7.5', "Women's", 'UK 7.5', 33, 'Available', 'eBay, Vinted', '2026-11-18', '2026-11-20', '', 60, null, '', 'pier.market', 'eBay (sample)', 10, 'A'],
    ['1016', 'Lumen Trail - Grey - UK 10', "Men's", 'UK 10', 41, 'Sold', 'Vinted', '2026-11-25', '2026-11-26', '2026-11-29', 74, 76, 'Vinted', 'lumen.yard', 'Vinted (sample)', 3, 'B'],
    ['1017', 'Northline Court - Green - UK 5', "Women's", 'UK 5', 20, 'Not Listed', '', '2026-11-29', '', '', null, null, '', 'north.shop', 'Depop (sample)', null, ''],
    ['1018', 'Harbour Shift - Black - UK 9.5', "Men's", 'UK 9.5', 29, 'Sold', 'Depop', '2026-11-09', '2026-11-11', '2026-11-30', 54, 52, 'Depop', 'harbour.room', 'Depop (sample)', 19, 'A']
  ].map(function (row) {
    return {
      sku: row[0], item: row[1], gender: row[2], size: row[3], cost: row[4], status: row[5],
      platform: row[6], bought: row[7], listed: row[8], sold: row[9], listPrice: row[10],
      sale: row[11], salePlatform: row[12], seller: row[13], channel: row[14], days: row[15], grade: row[16]
    };
  });

  var inventory = [[
    txt('SKU'), txt('ITEM'), txt('PURCHASE DATE'), txt('LISTING DATE'), txt('SALE DATE'),
    txt('COST'), txt('DAYS LISTED'), txt('LISTED PRICE'), txt('STATUS'), txt('PLATFORM')
  ]].concat(pairs.map(function (pair) {
    return [
      txt(pair.sku), txt(pair.item), iso(pair.bought), iso(pair.listed), iso(pair.sold),
      gbp(pair.cost), num(pair.days), gbp(pair.listPrice), txt(pair.status), txt(pair.platform)
    ];
  }));

  var profits = [[
    txt('DATE'), txt('ITEM SOLD'), txt('PLATFORM'), txt('REVENUE'), txt('COST PRICE'),
    txt('PROFIT'), txt('ROI'), txt('SKU')
  ]].concat(pairs.filter(function (pair) { return pair.sale != null; }).map(function (pair) {
    return [
      iso(pair.sold), txt(pair.item), txt(pair.salePlatform), gbp(pair.sale), gbp(pair.cost),
      blank(), blank(), txt(pair.sku)
    ];
  }));

  var purchases = [[
    txt('DATE'), txt('TYPE'), txt('PRODUCT'), txt('SIZE'), txt('GENDER'), txt('TOTAL COST'),
    txt('REVENUE EST (TOTAL)'), txt('PROFIT EST'), txt('ROI EST'), txt('GRADE'), txt('SELLER'),
    txt('BOUGHT ON'), txt('INVOICE'), txt('SKU')
  ]].concat(pairs.map(function (pair) {
    return [
      iso(pair.bought), txt('Single'), txt(pair.item), txt(pair.size), txt(pair.gender), gbp(pair.cost),
      gbp(pair.listPrice), blank(), blank(), txt(pair.grade), txt(pair.seller), txt(pair.channel),
      txt('https://example.com/order/' + pair.sku), txt(pair.sku)
    ];
  }));

  var expenses = [[
    txt('DATE'), txt('EXPENSE'), txt('CATEGORY'), txt('COST'), txt('PAYMENT METHOD'), txt('NOTES')
  ]].concat([
    ['2026-10-20', 'Storage boxes', 'Other', 40, 'Card', 'One-off'],
    ['2026-11-12', 'Photo backdrop', 'Other', 16, 'Card', 'One-off'],
    ['2026-11-12', 'Listing tool', 'Subscriptions/apps', 18, 'Card', 'Sample monthly'],
    ['2026-11-20', 'Postage', 'Postage', 12, 'Card', ''],
    ['2026-11-27', 'Mailers', 'Postage', 8, 'Card', '']
  ].map(function (row) {
    return [iso(row[0]), txt(row[1]), txt(row[2]), gbp(row[3]), txt(row[4]), txt(row[5])];
  }));

  var spending = [[txt('WEEK START'), txt('WEEK END'), txt('SPEND GOAL')]].concat(
    ['2026-10-15', '2026-10-22', '2026-10-29', '2026-11-05', '2026-11-12', '2026-11-19', '2026-11-26'].map(function (start) {
      return [iso(start), blank(), gbp(250)];
    })
  );

  function headerOnly(headers) {
    return pack([headers.map(txt)]);
  }

  return {
    today: '2026-11-30',
    updatedLondon: '30 Nov 2026, 09:00',
    recent: [
      { timeLondon: '2026-11-29 18:04:00', sku: '1016', title: 'Lumen Trail Grey', price: '74', size: 'UK 10', gender: "Men's", destinations: ['Vinted'], photoCount: 4, folders: [] },
      { timeLondon: '2026-11-28 11:20:00', sku: '1014', title: 'Oak Lane Black', price: '48', size: 'UK 11', gender: "Men's", destinations: ['eBay & Depop'], photoCount: 6, folders: [] }
    ],
    tabs: {
      'Inventory Tracker': pack(inventory),
      'Item Profits': pack(profits),
      Purchases: pack(purchases),
      Expenses: pack(expenses),
      Spending: pack(spending),
      Cashflow: headerOnly(['MONTH START (12th)', 'MONTH END (11th)', 'REVENUE']),
      'KPI Dash': headerOnly(['WEEK START', 'REVENUE']),
      'Product Performance': headerOnly(['MODEL', 'BRAND'])
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = WW_SAMPLE;
