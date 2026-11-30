var assert = require('assert');
var fs = require('fs');
var path = require('path');
var build = require('../scripts/build-index.js').build;

function test(name, fn) {
  try {
    fn();
    console.log('ok', name);
  } catch (err) {
    console.error('FAIL', name);
    throw err;
  }
}

function between(html, start, end) {
  var i = html.indexOf(start);
  var j = html.indexOf(end);
  assert.ok(i !== -1 && j > i, start);
  return html.slice(i + start.length, j).trim();
}

var html = fs.readFileSync(path.join(__dirname, '../Index.html'), 'utf8');

test('Index.html is the built app', function () {
  assert.strictEqual(html, build());
});

test('embedded logic and books match the script files', function () {
  assert.strictEqual(between(html, '/*__LOGIC_START__*/', '/*__LOGIC_END__*/'), fs.readFileSync(path.join(__dirname, '../Logic.gs'), 'utf8').trim());
  assert.strictEqual(between(html, '/*__BOOKS_START__*/', '/*__BOOKS_END__*/'), fs.readFileSync(path.join(__dirname, '../Books.gs'), 'utf8').trim());
  assert.strictEqual(between(html, '/*__CLIENT_START__*/', '/*__CLIENT_END__*/'), fs.readFileSync(path.join(__dirname, '../ui/client.js'), 'utf8').trim());
});

test('the manifest scope matches SpreadsheetApp.openById', function () {
  var manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../appsscript.json'), 'utf8'));
  var scopes = manifest.oauthScopes;
  assert.ok(scopes.indexOf('https://www.googleapis.com/auth/spreadsheets') !== -1);
  assert.strictEqual(scopes.indexOf('https://www.googleapis.com/auth/spreadsheets.readonly'), -1);
  assert.ok(scopes.indexOf('https://www.googleapis.com/auth/drive') !== -1);
  assert.ok(scopes.indexOf('https://www.googleapis.com/auth/script.storage') !== -1);
  assert.ok(scopes.indexOf('https://www.googleapis.com/auth/userinfo.email') !== -1);
  assert.deepStrictEqual(manifest.dependencies, {});
});

test('the page can be installed on a phone', function () {
  assert.ok(html.indexOf('apple-mobile-web-app-capable') !== -1);
  assert.ok(html.indexOf('apple-touch-icon') !== -1);
  assert.ok(html.indexOf('Wearwhile') !== -1);
});
