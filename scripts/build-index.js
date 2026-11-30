var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');

function read(name) {
  return fs.readFileSync(path.join(root, name), 'utf8').replace(/\s+$/, '');
}

function build() {
  var icon180 = fs.readFileSync(path.join(root, 'icons/icon-180.png')).toString('base64');
  var icon192 = fs.readFileSync(path.join(root, 'icons/icon-192.png')).toString('base64');
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '  <meta name="theme-color" content="#f3f4f6">',
    '  <meta name="application-name" content="Wearwhile">',
    '  <meta name="apple-mobile-web-app-capable" content="yes">',
    '  <meta name="mobile-web-app-capable" content="yes">',
    '  <meta name="apple-mobile-web-app-title" content="Wearwhile">',
    '  <meta name="apple-mobile-web-app-status-bar-style" content="default">',
    '  <meta name="description" content="Stock, sales, budget, and photo upload for Wearwhile.">',
    '  <title>Wearwhile</title>',
    '  <link rel="apple-touch-icon" href="data:image/png;base64,' + icon180 + '">',
    '  <link rel="icon" href="data:image/png;base64,' + icon192 + '">',
    '  <style>',
    read('ui/styles.css'),
    '  </style>',
    '</head>',
    '<body>',
    read('ui/body.html'),
    '<script>',
    '/*__LOGIC_START__*/',
    read('Logic.gs'),
    '/*__LOGIC_END__*/',
    '/*__BOOKS_START__*/',
    read('Books.gs'),
    '/*__BOOKS_END__*/',
    '/*__SAMPLE_START__*/',
    read('ui/sample.js'),
    '/*__SAMPLE_END__*/',
    '/*__CLIENT_START__*/',
    read('ui/client.js'),
    '/*__CLIENT_END__*/',
    '</script>',
    '<noscript>Wearwhile needs JavaScript. Open the deployed web app link.</noscript>',
    '</body>',
    '</html>',
    ''
  ].join('\n');
}

if (require.main === module) {
  fs.writeFileSync(path.join(root, 'Index.html'), build());
  console.log('Wrote Index.html');
}

module.exports = { build: build };
