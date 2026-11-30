var assert = require('assert');
var logic = require('../Logic.gs');

function test(name, fn) {
  try {
    fn();
    console.log('ok', name);
  } catch (err) {
    console.error('FAIL', name);
    throw err;
  }
}

test('folder name stays sku-title-price-condition', function () {
  assert.strictEqual(
    logic.buildFolderName({ sku: '1001', title: 'Northline Court White', price: '58', condition: 'Good' }),
    '1001-Northline Court White-58-Good'
  );
});

test('price labels drop trailing pence when whole pounds', function () {
  assert.strictEqual(logic.formatPriceForFolder('45.00'), '45');
  assert.strictEqual(logic.formatPriceForFolder('45.50'), '45.50');
});

test('sold rows are hidden from upload and available rows stay', function () {
  assert.strictEqual(logic.isAvailableStatus('Sold'), false);
  assert.strictEqual(logic.isAvailableStatus('Available'), true);
  assert.strictEqual(logic.isAvailableStatus('Not Listed'), true);
});

test('gender is required and written into the bot files', function () {
  var missing = logic.validateSubmission({
    title: 'Northline Court', price: '58', size: 'UK 8', condition: 'Good',
    category: 'Trainers', platforms: ['Vinted'], photoCount: 1, rowNumber: 2, sku: '1001'
  }, {
    categories: ['Trainers'], conditions: ['Good'], sizes: ['UK 8'], genders: ["Men's", "Women's"], maxPhotos: 20
  });
  assert.ok(missing.error);
  var checked = logic.validateSubmission({
    title: 'Northline Court', price: '58', size: 'UK 8', gender: "Men's", condition: 'Good',
    category: 'Trainers', platforms: ['ebay', 'Depop'], photoCount: 2, rowNumber: 2, sku: '1001', item: 'Northline'
  }, {
    categories: ['Trainers'], conditions: ['Good'], sizes: ['UK 8'], maxPhotos: 20
  });
  assert.strictEqual(checked.value.gender, "Men's");
  assert.deepStrictEqual(checked.value.platforms, ['eBay', 'Depop']);
  var details = logic.buildDetails(checked.value);
  ['sku', 'title', 'priceGbp', 'price', 'currency', 'priceNote', 'size', 'gender', 'condition', 'conditionNote', 'category', 'platforms', 'botNote', 'uploadedAtLondon', 'timezone', 'photoFiles', 'destinations', 'matchedRow'].forEach(function (key) {
    assert.ok(Object.prototype.hasOwnProperty.call(details, key), key);
  });
  assert.ok(logic.formatDetailsText(details).indexOf("Gender: Men's") !== -1);
  assert.ok(logic.formatDetailsText(details).indexOf('Price: £58') !== -1);
});

test('photo names and destinations are unchanged', function () {
  assert.strictEqual(logic.photoFileName(1), '01.jpg');
  assert.deepStrictEqual(logic.expectedPhotoNames(2), ['01.jpg', '02.jpg']);
  var plans = logic.planDestinations(['Vinted', 'eBay'], { ebayDepop: 'ebay-id', vinted: 'vinted-id' });
  assert.strictEqual(plans[0].label, 'eBay & Depop');
  assert.strictEqual(plans[0].folderId, 'ebay-id');
  assert.strictEqual(plans[1].label, 'Vinted');
  assert.strictEqual(logic.uniqueName(['Pair'], 'Pair'), 'Pair (2)');
});

test('upload list uses the inventory headers', function () {
  var parsed = logic.uploadRows([
    ['SKU', 'ITEM', 'STATUS'],
    ['0101', 'Northline Court - White - UK 8', 'Available'],
    ['0102', 'Harbour Shift - Navy - UK 7', 'Sold']
  ]);
  assert.strictEqual(parsed.items.length, 1);
  assert.strictEqual(parsed.items[0].sku, '0101');
  assert.strictEqual(parsed.items[0].size, 'UK 8');
  assert.strictEqual(parsed.items[0].rowNumber, 2);
});
