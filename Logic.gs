/**
 * Pure helpers for WW Photo Upload.
 * No Google services and no browser APIs, so the same file runs in Apps Script,
 * in the phone page (copied into Index.html), and in the local tests.
 * scripts/build-index.js copies this file into Index.html between the
 * LOGIC markers. test/source.test.js fails if the two copies drift.
 */

var SELLING_PRICE_NOTE = 'priceGbp is the selling price typed into WW Photo Upload. COST in the spreadsheet row is what was paid for the pair, not the listing price.';

function ukSizeOptions(min, max) {
  var sizes = [];
  var start = min * 2;
  var end = max * 2;
  for (var step = start; step <= end; step++) {
    var n = step / 2;
    var label = (n % 1 === 0) ? String(n) : n.toFixed(1);
    sizes.push('UK ' + label);
  }
  return sizes;
}

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/\u00a0/g, ' ')
    .replace(/gray/g, 'grey')
    .replace(/[^a-z0-9.\s]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value) {
  var text = normalizeText(value);
  if (!text) return [];
  return text.split(' ').filter(function (token) {
    if (!token) return false;
    if (/^\d+(?:\.\d+)?$/.test(token)) return true;
    return token.length >= 2;
  });
}

function parseSize(value) {
  var raw = String(value || '').replace(/\u00a0/g, ' ').trim();
  if (!raw) return '';
  var num = '';
  var re = /uk\s*(\d{1,2}(?:\.\d+)?)(?!\d)/gi;
  var match;
  while ((match = re.exec(raw))) num = match[1];
  if (!num && /^\d{1,2}(?:\.\d+)?$/.test(raw)) num = raw;
  if (!num) return '';
  var n = Number(num);
  if (!isFinite(n) || n < 1 || n > 20) return '';
  var rounded = Math.round(n * 10) / 10;
  var label = (rounded % 1 === 0) ? String(rounded) : String(rounded);
  return 'UK ' + label;
}

function sizesMatch(a, b) {
  var left = parseSize(a);
  var right = parseSize(b);
  return Boolean(left) && left === right;
}

function formatPriceForFolder(price) {
  var raw = typeof price === 'number' ? String(price) : String(price == null ? '' : price);
  var cleaned = raw.replace(/[£,\s]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) {
    throw new Error('Enter a price in pounds, such as 45 or 45.50.');
  }
  var n = Number(cleaned);
  if (!isFinite(n) || n <= 0 || n > 100000) {
    throw new Error('Enter a price greater than zero.');
  }
  return n.toFixed(2).replace(/\.00$/, '');
}

function sanitizeFolderPart(value) {
  return String(value || '')
    .replace(/[\\\/:*?"<>|]/g, ' ')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
}

function buildFolderName(parts) {
  var sku = sanitizeFolderPart(parts && parts.sku);
  var condition = sanitizeFolderPart(parts && parts.condition);
  var title = sanitizeFolderPart(parts && parts.title);
  var price = formatPriceForFolder(parts && parts.price);
  if (!title) throw new Error('Use a title with letters or numbers.');
  if (!condition) throw new Error('Choose a condition.');
  var suffix = '-' + price + '-' + condition;
  var prefix = sku ? sku + '-' : '';
  var room = 180 - prefix.length - suffix.length;
  if (room < 3) throw new Error('The folder name is too long.');
  if (title.length > room) title = title.slice(0, room).replace(/[\s-]+$/g, '');
  return prefix + title + suffix;
}

function isAvailableStatus(status) {
  var s = String(status || '')
    .replace(/\u00a0/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!s) return true;
  if (
    s.indexOf('not listed') !== -1 ||
    s.indexOf('unlisted') !== -1 ||
    s.indexOf('unlist') !== -1 ||
    s.indexOf('to list') !== -1 ||
    s.indexOf('in stock') !== -1
  ) {
    return true;
  }
  if (s.indexOf('sold') !== -1) return false;
  if (s.indexOf('listed') !== -1) return false;
  if (s.indexOf('posted') !== -1) return false;
  return true;
}

function findColumn(headerCells, aliases) {
  var cells = (headerCells || []).map(function (cell) {
    return String(cell || '').replace(/\u00a0/g, ' ').trim().toLowerCase();
  });
  var list = aliases || [];
  for (var i = 0; i < list.length; i++) {
    var alias = String(list[i] || '').trim().toLowerCase();
    if (!alias) continue;
    var idx = cells.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

function findHeaderRow(rows, headerNames, scanRows) {
  var limit = Math.min((rows || []).length, scanRows || 15);
  var best = null;
  var keys = Object.keys(headerNames || {});
  for (var r = 0; r < limit; r++) {
    var row = rows[r] || [];
    var columns = {};
    var hits = 0;
    for (var k = 0; k < keys.length; k++) {
      var key = keys[k];
      var idx = findColumn(row, headerNames[key] || []);
      if (idx !== -1) {
        columns[key] = idx;
        hits++;
      }
    }
    var hasSku = Object.prototype.hasOwnProperty.call(columns, 'sku');
    var hasItem = Object.prototype.hasOwnProperty.call(columns, 'item') ||
      Object.prototype.hasOwnProperty.call(columns, 'brand') ||
      Object.prototype.hasOwnProperty.call(columns, 'model');
    var hasStatus = Object.prototype.hasOwnProperty.call(columns, 'status');
    if (hasSku && (hasItem || hasStatus) && (!best || hits > best.hits)) {
      best = { rowIndex: r, columns: columns, hits: hits };
    }
  }
  return best;
}

function composeItemText(row, columns) {
  if (columns.item != null) {
    var direct = String(row[columns.item] || '').trim();
    if (direct) return direct;
  }
  var parts = [];
  ['brand', 'model'].forEach(function (key) {
    if (columns[key] != null) {
      var text = String(row[columns[key]] || '').trim();
      if (text) parts.push(text);
    }
  });
  return parts.join(' ').trim();
}

function resolveSize(row, columns, itemText) {
  if (columns.size != null) {
    var fromColumn = parseSize(row[columns.size]);
    if (fromColumn) return fromColumn;
  }
  return parseSize(itemText) || '';
}

function rowCells(headers, row, ignoreHeaders) {
  var ignore = {};
  (ignoreHeaders || []).forEach(function (name) {
    ignore[String(name || '').trim().toLowerCase()] = true;
  });
  var out = {};
  var head = headers || [];
  for (var i = 0; i < head.length; i++) {
    var key = String(head[i] || '').trim();
    if (!key || ignore[key.toLowerCase()]) continue;
    var text = String(row[i] == null ? '' : row[i]).trim();
    if (!text) continue;
    out[key] = text;
  }
  return out;
}

function parseStockTable(rows, headerNames, options) {
  options = options || {};
  var found = findHeaderRow(rows, headerNames, options.scanRows || 15);
  if (!found) {
    return {
      error: 'Could not find the header row. It needs a SKU column, and an item or status column, in the first rows of Inventory Tracker.'
    };
  }
  var headers = rows[found.rowIndex] || [];
  var items = [];
  for (var r = found.rowIndex + 1; r < rows.length; r++) {
    var row = rows[r] || [];
    var sku = String(row[found.columns.sku] || '').trim();
    var itemText = composeItemText(row, found.columns);
    if (!sku && !itemText) continue;
    var status = found.columns.status != null ? String(row[found.columns.status] || '').trim() : '';
    if (!isAvailableStatus(status)) continue;
    items.push({
      rowNumber: r + 1,
      sku: sku,
      item: itemText,
      size: resolveSize(row, found.columns, itemText),
      colour: found.columns.colour != null ? String(row[found.columns.colour] || '').trim() : '',
      status: status,
      cells: rowCells(headers, row, options.ignoreHeaders)
    });
  }
  return {
    headerRowNumber: found.rowIndex + 1,
    columns: found.columns,
    items: items
  };
}

function uploadHeaderNames() {
  return {
    sku: ['SKU'],
    item: ['ITEM', 'Item', 'Item/Brand/Model/Description', 'Description', 'Product', 'Name', 'Title'],
    brand: ['Brand'],
    model: ['Model'],
    size: ['Size', 'Shoe Size', 'UK Size'],
    colour: ['Colour', 'Color'],
    status: ['Status', 'Listing Status', 'State']
  };
}

function uploadRows(displayRows) {
  return parseStockTable(displayRows, uploadHeaderNames(), {
    scanRows: 15,
    ignoreHeaders: ['SUMMARY']
  });
}

function scoreItem(title, size, item) {
  var qTokens = tokenize(title);
  var iTokens = tokenize(item && item.item);
  var sizeMatches = Boolean(size) && Boolean(item && item.size) && sizesMatch(size, item.size);
  if (!qTokens.length) return sizeMatches ? 50 : 1;
  var seen = {};
  iTokens.forEach(function (token) { seen[token] = true; });
  var overlap = 0;
  qTokens.forEach(function (token) {
    if (seen[token]) overlap++;
  });
  var union = {};
  qTokens.concat(iTokens).forEach(function (token) { union[token] = true; });
  var unionSize = Object.keys(union).length;
  var score = (overlap / qTokens.length) * 70 + (unionSize ? overlap / unionSize : 0) * 30;
  var qn = normalizeText(title);
  var inorm = normalizeText(item && item.item);
  if (qn && inorm.indexOf(qn) !== -1) score += 25;
  if (size) {
    if (sizeMatches) score += 40;
    else if (item && item.size) score -= 10;
  }
  return Math.round(score * 10) / 10;
}

function rankItems(items, title, size) {
  return (items || []).map(function (item, index) {
    return { item: item, index: index, score: scoreItem(title, size, item) };
  }).sort(function (a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  });
}

function canonicalPlatform(name) {
  var key = String(name || '').trim().toLowerCase();
  if (key === 'ebay') return 'eBay';
  if (key === 'depop') return 'Depop';
  if (key === 'vinted') return 'Vinted';
  return '';
}

function normalisePlatforms(list) {
  var found = {};
  (list || []).forEach(function (name) {
    var canon = canonicalPlatform(name);
    if (canon) found[canon] = true;
  });
  return ['eBay', 'Depop', 'Vinted'].filter(function (name) { return found[name]; });
}

function planDestinations(platforms, folderIds) {
  folderIds = folderIds || {};
  var names = normalisePlatforms(platforms);
  var plans = [];
  var shared = names.filter(function (name) { return name === 'eBay' || name === 'Depop'; });
  if (shared.length) {
    plans.push({
      key: 'ebay-depop',
      label: 'eBay & Depop',
      folderId: folderIds.ebayDepop,
      platforms: shared
    });
  }
  if (names.indexOf('Vinted') !== -1) {
    plans.push({
      key: 'vinted',
      label: 'Vinted',
      folderId: folderIds.vinted,
      platforms: ['Vinted']
    });
  }
  return plans;
}

function photoFileName(index) {
  var n = Number(index);
  if (!isFinite(n) || n < 1 || Math.floor(n) !== n) throw new Error('Photo number is invalid.');
  var text = String(n);
  while (text.length < 2) text = '0' + text;
  return text + '.jpg';
}

function expectedPhotoNames(count) {
  var names = [];
  var n = Number(count);
  for (var i = 1; i <= n; i++) names.push(photoFileName(i));
  return names;
}

function missingPhotoNames(actualNames, expectedNames) {
  var have = {};
  (actualNames || []).forEach(function (name) {
    have[String(name).toLowerCase()] = true;
  });
  return (expectedNames || []).filter(function (name) {
    return !have[String(name).toLowerCase()];
  });
}

function buildDetails(input) {
  input = input || {};
  return {
    sku: input.sku || '',
    title: input.title || '',
    priceGbp: input.priceGbp,
    price: input.price || '',
    currency: 'GBP',
    priceNote: SELLING_PRICE_NOTE,
    size: input.size || '',
    condition: input.condition || '',
    conditionNote: input.conditionNote || '',
    category: input.category || '',
    platforms: input.platforms || [],
    botNote: input.botNote || '',
    uploadedAtLondon: input.uploadedAtLondon || '',
    timezone: 'Europe/London',
    photoFiles: input.photoFiles || [],
    destinations: input.destinations || [],
    matchedRow: input.matchedRow || null,
    gender: input.gender || ''
  };
}

function formatDetailsText(details) {
  details = details || {};
  var price = details.price || (details.priceGbp != null ? details.priceGbp : '');
  var platforms = (details.platforms || []).join(', ');
  var photos = (details.photoFiles || []).join('\n');
  var folders = (details.destinations || []).map(function (dest) {
    return '- ' + (dest.label || 'Folder') + ': ' + (dest.folderUrl || dest.folderId || '');
  }).join('\n');
  var matched = details.matchedRow || {};
  var cells = matched.cells || {};
  var cellLines = Object.keys(cells).map(function (key) {
    return key + ': ' + cells[key];
  }).join('\n');
  return [
    'WW Photo Upload',
    'SKU: ' + (details.sku || '—'),
    'Title: ' + (details.title || '—'),
    'Price: £' + (price === '' ? '—' : price) + ' (selling price)',
    'Size: ' + (details.size || '—'),
    'Condition: ' + (details.condition || '—'),
    'Condition note: ' + (details.conditionNote || '—'),
    'Category: ' + (details.category || '—'),
    'Platforms: ' + (platforms || '—'),
    'Note for bot: ' + (details.botNote || '—'),
    'Uploaded: ' + (details.uploadedAtLondon || '—') + ' (UK time)',
    '',
    'Folders:',
    folders || '—',
    '',
    'Photos:',
    photos || '—',
    '',
    'Matched spreadsheet row',
    'Sheet: ' + (matched.sheet || '—'),
    'Row: ' + (matched.rowNumber != null ? matched.rowNumber : '—'),
    cellLines || '—',
    '',
    'Gender: ' + (details.gender || '—')
  ].join('\n');
}

function validateSubmission(input, config) {
  input = input || {};
  config = config || {};
  var title = String(input.title || '').trim().replace(/\s+/g, ' ');
  if (!title) return { error: 'Enter a title.' };
  if (title.length > 140) return { error: 'Title is too long. Keep it under 140 characters.' };
  if (!sanitizeFolderPart(title)) return { error: 'Use a title with letters or numbers.' };

  var priceLabel;
  try {
    priceLabel = formatPriceForFolder(input.price);
  } catch (err) {
    return { error: err.message };
  }

  var size = String(input.size || '').trim();
  if (!size || (config.sizes || []).indexOf(size) === -1) return { error: 'Choose a UK shoe size.' };

  var genders = config.genders || ["Men's", "Women's"];
  var gender = String(input.gender || '').trim();
  if (!gender || genders.indexOf(gender) === -1) return { error: "Choose Men's or Women's." };

  var condition = String(input.condition || '').trim();
  if (!condition || (config.conditions || []).indexOf(condition) === -1) {
    return { error: 'Choose a condition.' };
  }

  var conditionNote = String(input.conditionNote || '').trim();
  if (conditionNote.length > 2000) return { error: 'Condition note is too long.' };

  var category = String(input.category || '').trim();
  if (!category || (config.categories || []).indexOf(category) === -1) {
    return { error: 'Choose a category.' };
  }

  var platforms = normalisePlatforms(input.platforms);
  if (!platforms.length) return { error: 'Tick at least one of eBay, Depop or Vinted.' };

  var botNote = String(input.botNote || '').trim();
  if (botNote.length > 2000) return { error: 'Note for the bot is too long.' };

  var photoCount = Number(input.photoCount);
  var maxPhotos = config.maxPhotos || 20;
  if (!isFinite(photoCount) || Math.floor(photoCount) !== photoCount || photoCount < 1) {
    return { error: 'Add at least one photo.' };
  }
  if (photoCount > maxPhotos) {
    return { error: 'Too many photos. ' + maxPhotos + ' is the limit for one item.' };
  }

  var rowNumber = Number(input.rowNumber);
  if (!isFinite(rowNumber) || rowNumber < 2 || Math.floor(rowNumber) !== rowNumber) {
    return { error: 'Pick the matching stock row. Photos are not matched on their own.' };
  }

  return {
    value: {
      title: title,
      priceGbp: Number(priceLabel),
      priceLabel: priceLabel,
      size: size,
      gender: gender,
      condition: condition,
      conditionNote: conditionNote,
      category: category,
      platforms: platforms,
      botNote: botNote,
      photoCount: photoCount,
      rowNumber: rowNumber,
      expectedSku: String(input.sku == null ? '' : input.sku).trim(),
      expectedItem: String(input.item || '').trim()
    }
  };
}

function findMatchedItem(items, rowNumber, expectedSku, expectedItem) {
  var item = null;
  var list = items || [];
  for (var i = 0; i < list.length; i++) {
    if (list[i].rowNumber === rowNumber) {
      item = list[i];
      break;
    }
  }
  if (!item) {
    return { error: 'That stock row is not available to upload. Refresh the list and pick it again.' };
  }
  if ((item.sku || '') !== (expectedSku || '')) {
    return { error: 'That stock row changed in the sheet. Refresh the list and pick it again.' };
  }
  if (!item.sku && expectedItem && item.item !== expectedItem) {
    return { error: 'That stock row changed in the sheet. Refresh the list and pick it again.' };
  }
  return { item: item };
}

function assertSafeDestination(parentId, parentName, destinationIds, postedName) {
  if (String(parentName || '') === (postedName || 'Posted')) {
    return 'Refusing to put anything in the Posted folder.';
  }
  if ((destinationIds || []).indexOf(parentId) === -1) {
    return 'That folder is not an upload destination.';
  }
  return '';
}

function uniqueName(existingNames, baseName) {
  var taken = {};
  (existingNames || []).forEach(function (name) { taken[name] = true; });
  if (!taken[baseName]) return baseName;
  var n = 2;
  var candidate = baseName + ' (' + n + ')';
  while (taken[candidate]) {
    n++;
    candidate = baseName + ' (' + n + ')';
  }
  return candidate;
}

function nextLog(list, entry, limit, maxChars) {
  var out = [entry].concat(list || []).slice(0, limit || 20);
  var max = maxChars || 8500;
  while (JSON.stringify(out).length > max && out.length > 1) out.pop();
  return out;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SELLING_PRICE_NOTE: SELLING_PRICE_NOTE,
    ukSizeOptions: ukSizeOptions,
    normalizeText: normalizeText,
    tokenize: tokenize,
    parseSize: parseSize,
    sizesMatch: sizesMatch,
    formatPriceForFolder: formatPriceForFolder,
    sanitizeFolderPart: sanitizeFolderPart,
    buildFolderName: buildFolderName,
    isAvailableStatus: isAvailableStatus,
    findColumn: findColumn,
    findHeaderRow: findHeaderRow,
    composeItemText: composeItemText,
    resolveSize: resolveSize,
    rowCells: rowCells,
    parseStockTable: parseStockTable,
    uploadHeaderNames: uploadHeaderNames,
    uploadRows: uploadRows,
    scoreItem: scoreItem,
    rankItems: rankItems,
    canonicalPlatform: canonicalPlatform,
    normalisePlatforms: normalisePlatforms,
    planDestinations: planDestinations,
    photoFileName: photoFileName,
    expectedPhotoNames: expectedPhotoNames,
    missingPhotoNames: missingPhotoNames,
    buildDetails: buildDetails,
    formatDetailsText: formatDetailsText,
    validateSubmission: validateSubmission,
    findMatchedItem: findMatchedItem,
    assertSafeDestination: assertSafeDestination,
    uniqueName: uniqueName,
    nextLog: nextLog
  };
}
