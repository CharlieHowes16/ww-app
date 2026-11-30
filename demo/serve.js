var http = require('http');
var fs = require('fs');
var path = require('path');

var root = path.join(__dirname, '..');
var port = Number(process.env.PORT) || 4173;

var server = http.createServer(function (req, res) {
  var url = (req.url || '/').split('?')[0];
  if (url !== '/' && url !== '/Index.html') {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  fs.createReadStream(path.join(root, 'Index.html')).pipe(res);
});

server.listen(port, '127.0.0.1', function () {
  console.log('Sample preview: http://127.0.0.1:' + port + '/?demo=1');
});
