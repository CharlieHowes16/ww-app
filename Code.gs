/**
 * Wearwhile
 * Books, stock budget, and photo upload for Charlie Howes.
 * Photos are filed into Google Drive for the listing bots. This app does not
 * post to eBay, Depop, or Vinted, and it never edits WW Bookkeeping.
 *
 * SpreadsheetApp.openById requires the full spreadsheets scope. The read-only
 * scope is rejected even for a read. This file only calls getSheetByName,
 * getRange, getValues, and getDisplayValues. It does not write cells.
 *
 * Deploy: execute as me, access only myself.
 * Folder and spreadsheet IDs live in Script properties, not in this file.
 * Matching, folder names, and column finding live in Logic.gs.
 * Dashboard maths live in Books.gs.
 */

var SHEET_NAME = 'Inventory Tracker';
var POSTED_FOLDER_NAME = 'Posted';
var BOOKS_CACHE_KEY = 'WW_BOOKS_V1';
var BOOKS_CACHE_SECONDS = 180;

var CATEGORIES = ['Trainers', 'Boots', 'Sandals', 'Slides', 'Other'];

var CONDITIONS = [
  'New with tags',
  'New without tags',
  'Very good',
  'Good',
  'Satisfactory'
];

var GENDERS = ["Men's", "Women's"];

var MAX_PHOTOS = 20;
var MAX_PHOTO_BYTES = 2500000;
var MAX_BASE64_CHARS = 4000000;
var LOG_PROPERTY = 'UPLOAD_LOG';
var LOG_LIMIT = 20;
var LOG_MAX_CHARS = 8500;
var PENDING_PREFIX = 'PEND_';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Wearwhile')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * Run once from the editor (select authorise, then Run) to grant access.
 * It only reads the sheet and the two to-post folders. It does not create anything.
 * Opening the sheet needs the full spreadsheets scope; see appsscript.json.
 */
function authorise() {
  var cfg = config_();
  var email = '';
  try { email = String(Session.getActiveUser().getEmail() || ''); } catch (ignore) {}
  Logger.log('Signed in as: ' + (email || '(email not shared)'));
  if (cfg.ownerEmail && email && email.toLowerCase() !== cfg.ownerEmail) {
    throw new Error('OWNER_EMAIL does not match the Google account that ran authorise.');
  }
  var ss = openSpreadsheet_(cfg.spreadsheetId);
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Missing tab: ' + SHEET_NAME);
  var ebay = openFolder_(cfg.ebayDepopFolderId, 'eBay & Depop');
  var vinted = openFolder_(cfg.vintedFolderId, 'Vinted');
  if (ebay.getName() === POSTED_FOLDER_NAME || vinted.getName() === POSTED_FOLDER_NAME) {
    throw new Error('A destination folder is named Posted. Check the folder IDs.');
  }
  Logger.log('Spreadsheet: ' + ss.getName());
  Logger.log('Tab: ' + sheet.getName() + ', rows: ' + sheet.getLastRow());
  Logger.log('eBay & Depop folder: ' + ebay.getName());
  Logger.log('Vinted folder: ' + vinted.getName());
  BOOK_TAB_NAMES.forEach(function (name) {
    Logger.log(ss.getSheetByName(name) ? 'Tab OK: ' + name : 'Missing tab: ' + name);
  });
  Logger.log('Authorisation looks good. Deploy the web app next.');
}

function getConfig() {
  try {
    gate_();
    return {
      ok: true,
      categories: CATEGORIES,
      conditions: CONDITIONS,
      genders: GENDERS,
      sizes: ukSizeOptions(3, 13),
      maxPhotos: MAX_PHOTOS
    };
  } catch (err) {
    return fail_(err);
  }
}

function getStock() {
  try {
    gate_();
    var parsed = readStock_();
    return {
      ok: true,
      items: parsed.items.map(function (item) {
        return {
          rowNumber: item.rowNumber,
          sku: item.sku,
          item: item.item,
          size: item.size,
          colour: item.colour,
          status: item.status
        };
      })
    };
  } catch (err) {
    return fail_(err);
  }
}

function getRecent() {
  try {
    gate_();
    return { ok: true, items: readLog_() };
  } catch (err) {
    return fail_(err);
  }
}

function getBooks(fresh) {
  try {
    gate_();
    return loadBooks_(fresh === true);
  } catch (err) {
    return fail_(err);
  }
}

function startItem(payload) {
  var created = [];
  try {
    gate_();
    var prepared = prepareUpload_(payload);
    var folderName = buildFolderName({
      sku: prepared.sku,
      title: prepared.value.title,
      price: prepared.value.priceLabel,
      condition: prepared.value.condition
    });
    if (folderName === POSTED_FOLDER_NAME || folderName.indexOf(POSTED_FOLDER_NAME + ' (') === 0) {
      throw new Error('Refusing to create a folder named Posted.');
    }
    var parents = destinationFolders_(prepared.plans);
    var destinations = [];
    parents.forEach(function (parent) {
      // Names of child folders are read so a repeat title gets " (2)".
      // The Posted folder is one of those names. It is not opened or changed.
      var existing = [];
      var kids = parent.folder.getFolders();
      while (kids.hasNext()) existing.push(kids.next().getName());
      var name = uniqueName(existing, folderName);
      var child = parent.folder.createFolder(name);
      created.push(child);
      child.createFile(Utilities.newBlob(
        'Upload in progress. If details.json is missing, this send did not finish. You can delete this folder.',
        'text/plain',
        '_uploading.txt'
      ));
      destinations.push({
        key: parent.plan.key,
        label: parent.plan.label,
        platforms: parent.plan.platforms,
        folderId: child.getId(),
        folderUrl: child.getUrl(),
        folderName: name
      });
    });
    var token = Utilities.getUuid();
    savePending_(token, {
      created: Date.now(),
      expectedPhotos: prepared.value.photoCount,
      folderName: folderName,
      folderIds: destinations.map(function (dest) { return dest.folderId; }),
      details: {
        sku: prepared.sku,
        title: prepared.value.title,
        priceGbp: prepared.value.priceGbp,
        priceLabel: prepared.value.priceLabel,
        size: prepared.value.size,
        gender: prepared.value.gender,
        condition: prepared.value.condition,
        conditionNote: prepared.value.conditionNote,
        category: prepared.value.category,
        platforms: prepared.value.platforms,
        botNote: prepared.value.botNote,
        destinations: destinations,
        matchedRow: prepared.matchedRow
      }
    });
    return {
      ok: true,
      token: token,
      folderName: folderName,
      sku: prepared.sku,
      skuMissing: !prepared.sku,
      destinations: destinations.map(publicDestination_)
    };
  } catch (err) {
    trashCreated_(created);
    return fail_(err);
  }
}

function addPhoto(payload) {
  try {
    gate_();
    payload = payload || {};
    var pending = loadPending_(payload.token);
    var index = Number(payload.index);
    if (!isFinite(index) || index < 1 || index > pending.expectedPhotos || Math.floor(index) !== index) {
      throw new Error('Photo number is out of range.');
    }
    var base64 = String(payload.base64 || '');
    var marker = base64.indexOf('base64,');
    if (marker !== -1) base64 = base64.slice(marker + 7);
    base64 = base64.replace(/\s+/g, '');
    if (base64.length > MAX_BASE64_CHARS) {
      throw new Error('A photo is still too large after compressing. Remove it and try again.');
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(base64)) throw new Error('Photo data was not a JPEG.');
    var bytes = Utilities.base64Decode(base64);
    if (!bytes || bytes.length < 100) throw new Error('That photo was empty.');
    if (bytes.length > MAX_PHOTO_BYTES) {
      throw new Error('A photo is still too large after compressing. Remove it and try again.');
    }
    if (byteAt_(bytes, 0) !== 0xFF || byteAt_(bytes, 1) !== 0xD8) {
      throw new Error('A photo was not a JPEG. Add it again from the camera or library.');
    }
    var name = photoFileName(index);
    foldersFromPending_(pending).forEach(function (folder) {
      replaceFile_(folder, name, Utilities.newBlob(bytes, 'image/jpeg', name));
    });
    return { ok: true, name: name };
  } catch (err) {
    return fail_(err);
  }
}

function finishItem(payload) {
  try {
    gate_();
    payload = payload || {};
    var pending = loadPending_(payload.token);
    var folders = foldersFromPending_(pending);
    var expected = expectedPhotoNames(pending.expectedPhotos);
    folders.forEach(function (folder) {
      var missing = missingPhotoNames(jpgNames_(folder), expected);
      if (missing.length) {
        throw new Error('Photos did not all arrive (' + missing.join(', ') + '). Nothing was marked ready.');
      }
    });
    var uploadedAt = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd HH:mm:ss');
    var details = buildDetails({
      sku: pending.details.sku,
      title: pending.details.title,
      priceGbp: pending.details.priceGbp,
      price: pending.details.priceLabel,
      size: pending.details.size,
      gender: pending.details.gender,
      condition: pending.details.condition,
      conditionNote: pending.details.conditionNote,
      category: pending.details.category,
      platforms: pending.details.platforms,
      botNote: pending.details.botNote,
      uploadedAtLondon: uploadedAt,
      photoFiles: expected,
      destinations: pending.details.destinations.map(function (dest) {
        return {
          label: dest.label,
          platforms: dest.platforms,
          folderId: dest.folderId,
          folderUrl: dest.folderUrl,
          folderName: dest.folderName
        };
      }),
      matchedRow: pending.details.matchedRow
    });
    var json = JSON.stringify(details, null, 2);
    var text = formatDetailsText(details);
    folders.forEach(function (folder) {
      replaceFile_(folder, 'details.json', Utilities.newBlob(json, 'application/json', 'details.json'));
      replaceFile_(folder, 'details.txt', Utilities.newBlob(text, 'text/plain', 'details.txt'));
      removeNamed_(folder, '_uploading.txt');
    });
    var entry = {
      timeLondon: uploadedAt,
      sku: details.sku,
      title: details.title,
      price: details.price,
      size: details.size,
      gender: details.gender,
      destinations: details.destinations.map(function (dest) { return dest.label; }),
      photoCount: expected.length,
      folders: details.destinations.map(publicDestination_)
    };
    var warning = '';
    try {
      writeLog_(entry);
    } catch (logErr) {
      warning = 'Photos are in Drive, but the recent list on this phone did not update.';
      Logger.log(warning);
    }
    deletePending_(payload.token);
    return {
      ok: true,
      entry: entry,
      folderName: pending.folderName,
      skuMissing: !details.sku,
      destinations: entry.folders,
      warning: warning
    };
  } catch (err) {
    return fail_(err);
  }
}

function abortItem(payload) {
  try {
    gate_();
    payload = payload || {};
    var pending = null;
    try {
      pending = loadPending_(payload.token);
    } catch (ignore) {
      pending = null;
    }
    if (pending) {
      trashIds_(pending.folderIds);
      deletePending_(payload.token);
    }
    return { ok: true };
  } catch (err) {
    return fail_(err);
  }
}

function fail_(err) {
  var message = err && err.message ? String(err.message) : 'Something went wrong.';
  Logger.log(message);
  return { ok: false, error: message };
}

function publicDestination_(dest) {
  return { label: dest.label, url: dest.folderUrl || dest.url || '' };
}

function byteAt_(bytes, index) {
  var value = bytes[index];
  if (value < 0) value += 256;
  return value;
}

function submissionConfig_() {
  return {
    categories: CATEGORIES,
    conditions: CONDITIONS,
    genders: GENDERS,
    sizes: ukSizeOptions(3, 13),
    maxPhotos: MAX_PHOTOS
  };
}

function readStock_() {
  var cfg = config_();
  var ss = openSpreadsheet_(cfg.spreadsheetId);
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('Could not find the "' + SHEET_NAME + '" tab in WW Bookkeeping.');
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) throw new Error('Inventory Tracker is empty.');
  // Display values keep a SKU such as 0004 as text. This range is only read.
  var rows = sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var parsed = uploadRows(rows);
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

function prepareUpload_(payload) {
  var cfg = config_();
  var checked = validateSubmission(payload, submissionConfig_());
  if (checked.error) throw new Error(checked.error);
  var value = checked.value;
  var plans = planDestinations(value.platforms, {
    ebayDepop: cfg.ebayDepopFolderId,
    vinted: cfg.vintedFolderId
  });
  if (!plans.length) throw new Error('Tick at least one of eBay, Depop or Vinted.');
  var match = findMatchedItem(
    readStock_().items,
    value.rowNumber,
    value.expectedSku,
    value.expectedItem
  );
  if (match.error) throw new Error(match.error);
  var item = match.item;
  return {
    value: value,
    plans: plans,
    sku: item.sku || '',
    matchedRow: {
      sheet: SHEET_NAME,
      spreadsheetId: cfg.spreadsheetId,
      rowNumber: item.rowNumber,
      sku: item.sku || '',
      item: item.item,
      size: item.size,
      colour: item.colour,
      status: item.status,
      cells: item.cells
    }
  };
}

function destinationFolders_(plans) {
  var ids = destinationIds_();
  return plans.map(function (plan) {
    var folder = openFolder_(plan.folderId, plan.label);
    var problem = assertSafeDestination(folder.getId(), folder.getName(), ids, POSTED_FOLDER_NAME);
    if (problem) throw new Error(problem);
    return { plan: plan, folder: folder };
  });
}

function foldersFromPending_(pending) {
  var ids = destinationIds_();
  return (pending.folderIds || []).map(function (id) {
    var folder = DriveApp.getFolderById(id);
    if (folder.getName() === POSTED_FOLDER_NAME) {
      throw new Error('Refusing to change the Posted folder.');
    }
    var parents = folder.getParents();
    if (!parents.hasNext()) throw new Error('Upload folder has no parent. Stopped.');
    var parent = parents.next();
    var problem = assertSafeDestination(parent.getId(), parent.getName(), ids, POSTED_FOLDER_NAME);
    if (problem) throw new Error(problem);
    return folder;
  });
}

function jpgNames_(folder) {
  var names = [];
  var files = folder.getFiles();
  while (files.hasNext()) {
    var name = files.next().getName();
    if (/^\d+\.jpg$/i.test(name)) names.push(name);
  }
  return names;
}

function replaceFile_(folder, name, blob) {
  var existing = folder.getFilesByName(name);
  while (existing.hasNext()) existing.next().setTrashed(true);
  folder.createFile(blob);
}

function removeNamed_(folder, name) {
  var existing = folder.getFilesByName(name);
  while (existing.hasNext()) existing.next().setTrashed(true);
}

function trashCreated_(folders) {
  var ids = [];
  try { ids = destinationIds_(); } catch (ignore) { return; }
  (folders || []).forEach(function (folder) {
    try {
      if (!folder || folder.getName() === POSTED_FOLDER_NAME) return;
      var parents = folder.getParents();
      if (!parents.hasNext()) return;
      var parent = parents.next();
      if (assertSafeDestination(parent.getId(), parent.getName(), ids, POSTED_FOLDER_NAME)) return;
      folder.setTrashed(true);
    } catch (ignore) {}
  });
}

function trashIds_(ids) {
  (ids || []).forEach(function (id) {
    try {
      trashCreated_([DriveApp.getFolderById(id)]);
    } catch (ignore) {}
  });
}

function props_() {
  return PropertiesService.getScriptProperties();
}

function savePending_(token, pending) {
  prunePending_();
  props_().setProperty(PENDING_PREFIX + token, JSON.stringify(pending));
}

function loadPending_(token) {
  if (!token) throw new Error('The upload session was lost. Try sending again.');
  var raw = props_().getProperty(PENDING_PREFIX + token);
  if (!raw) throw new Error('The upload session expired. Try sending again.');
  return JSON.parse(raw);
}

function deletePending_(token) {
  if (token) props_().deleteProperty(PENDING_PREFIX + token);
}

function prunePending_() {
  var all = props_().getProperties();
  var now = Date.now();
  Object.keys(all).forEach(function (key) {
    if (key.indexOf(PENDING_PREFIX) !== 0) return;
    try {
      var value = JSON.parse(all[key]);
      if (!value.created || now - value.created > 24 * 60 * 60 * 1000) props_().deleteProperty(key);
    } catch (err) {
      props_().deleteProperty(key);
    }
  });
}

function readLog_() {
  var raw = props_().getProperty(LOG_PROPERTY);
  if (!raw) return [];
  try {
    var list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    return [];
  }
}

function writeLog_(entry) {
  props_().setProperty(LOG_PROPERTY, JSON.stringify(nextLog(readLog_(), entry, LOG_LIMIT, LOG_MAX_CHARS)));
}

function config_() {
  var stored = props_();
  var spreadsheetId = String(stored.getProperty('SPREADSHEET_ID') || '').trim();
  var ebay = String(stored.getProperty('EBAY_DEPOP_FOLDER_ID') || '').trim();
  var vinted = String(stored.getProperty('VINTED_FOLDER_ID') || '').trim();
  var missing = [];
  if (!spreadsheetId) missing.push('SPREADSHEET_ID');
  if (!ebay) missing.push('EBAY_DEPOP_FOLDER_ID');
  if (!vinted) missing.push('VINTED_FOLDER_ID');
  if (missing.length) {
    throw new Error('Setup is not finished. In Apps Script, open Project settings, Script properties, and add ' + missing.join(', ') + '. Then select authorise and press Run.');
  }
  var every = numberProp_(stored.getProperty('BONUS_EVERY_N'), 5);
  if (every < 1) every = 5;
  return {
    spreadsheetId: spreadsheetId,
    ebayDepopFolderId: ebay,
    vintedFolderId: vinted,
    ownerEmail: String(stored.getProperty('OWNER_EMAIL') || '').trim().toLowerCase(),
    budgetBase: numberProp_(stored.getProperty('WEEKLY_BASE_GBP'), 250),
    budgetBonus: numberProp_(stored.getProperty('BONUS_PER_FIVE_GBP'), 50),
    budgetEvery: every
  };
}

function numberProp_(value, fallback) {
  if (value == null || String(value).trim() === '') return fallback;
  var n = Number(String(value).trim());
  if (!isFinite(n) || n < 0) return fallback;
  return n;
}

function destinationIds_() {
  var cfg = config_();
  return [cfg.ebayDepopFolderId, cfg.vintedFolderId];
}

function gate_() {
  var owner = '';
  try {
    owner = String(props_().getProperty('OWNER_EMAIL') || '').trim().toLowerCase();
  } catch (err) {
    throw new Error('Could not read script properties.');
  }
  if (!owner) return;
  var email = '';
  try { email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase(); } catch (ignore) {}
  if (!email) {
    throw new Error('Wearwhile could not see which Google account is signed in, so it stopped rather than show the books. Run authorise in the Apps Script editor, and deploy the web app as only yourself. If it still fails, delete the OWNER_EMAIL script property.');
  }
  if (email !== owner) throw new Error('Wearwhile is private to its owner.');
}

function openSpreadsheet_(id) {
  try {
    // Full spreadsheets scope is required here. Do not add sheet write calls.
    return SpreadsheetApp.openById(id);
  } catch (err) {
    Logger.log(err && err.message ? err.message : err);
    throw new Error('Could not open WW Bookkeeping. Check SPREADSHEET_ID, and that this Google account can open the sheet.');
  }
}

function openFolder_(id, label) {
  try {
    return DriveApp.getFolderById(id);
  } catch (err) {
    Logger.log(err && err.message ? err.message : err);
    throw new Error('Could not open the ' + label + ' folder. Check its ID in script properties.');
  }
}

function loadBooks_(fresh) {
  if (!fresh) {
    var cached = readBooksCache_();
    if (cached) return cached;
  }
  var cfg = config_();
  var ss = openSpreadsheet_(cfg.spreadsheetId);
  var tabs = {};
  var warnings = [];
  BOOK_TAB_NAMES.forEach(function (name) {
    var tab = readTab_(ss, name);
    if (!tab) warnings.push('Missing tab: ' + name);
    else tabs[name] = tab;
  });
  var today = Utilities.formatDate(new Date(), 'Europe/London', 'yyyy-MM-dd');
  var payload = buildPayload(tabs, {
    today: today,
    budgetBase: cfg.budgetBase,
    budgetBonus: cfg.budgetBonus,
    budgetEvery: cfg.budgetEvery
  });
  payload.warnings = warnings.concat(payload.warnings || []).filter(function (item, index, list) {
    return item && list.indexOf(item) === index;
  });
  payload.updatedLondon = Utilities.formatDate(new Date(), 'Europe/London', 'd MMM yyyy, HH:mm');
  payload.sheetUrl = 'https://docs.google.com/spreadsheets/d/' + cfg.spreadsheetId + '/edit';
  var inventory = tabs['Inventory Tracker'];
  if (inventory && inventory.display) {
    var parsed = uploadRows(inventory.display);
    if (parsed && !parsed.error) {
      payload.stock = (parsed.items || []).map(function (item) {
        return {
          rowNumber: item.rowNumber,
          sku: item.sku,
          item: item.item,
          size: item.size,
          colour: item.colour,
          status: item.status
        };
      });
    }
  }
  payload.ok = true;
  writeBooksCache_(payload);
  return payload;
}

function readTab_(ss, name) {
  var sheet = ss.getSheetByName(name);
  if (!sheet) return null;
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return { values: [], display: [] };
  if (lastRow > 1000) lastRow = 1000;
  if (lastCol > 30) lastCol = 30;
  var range = sheet.getRange(1, 1, lastRow, lastCol);
  var values = range.getValues();
  var display = range.getDisplayValues();
  var plain = [];
  for (var r = 0; r < values.length; r++) {
    var row = [];
    for (var c = 0; c < values[r].length; c++) {
      var value = values[r][c];
      if (Object.prototype.toString.call(value) === '[object Date]' && !isNaN(value.getTime())) {
        row.push(Utilities.formatDate(value, 'Europe/London', 'yyyy-MM-dd'));
      } else {
        row.push(value);
      }
    }
    plain.push(row);
  }
  return {
    values: plain,
    display: display.map(function (row) {
      return row.map(function (cell) { return String(cell == null ? '' : cell).trim(); });
    })
  };
}

function readBooksCache_() {
  try {
    var raw = CacheService.getScriptCache().get(BOOKS_CACHE_KEY);
    if (!raw) return null;
    var parsed = JSON.parse(raw);
    return parsed && parsed.ok ? parsed : null;
  } catch (ignore) {
    return null;
  }
}

function writeBooksCache_(payload) {
  try {
    var raw = JSON.stringify(payload);
    if (raw.length > 90000) return;
    CacheService.getScriptCache().put(BOOKS_CACHE_KEY, raw, BOOKS_CACHE_SECONDS);
  } catch (ignore) {}
}
