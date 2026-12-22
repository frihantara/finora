'use strict';
// Jalankan lokal: node scripts/dev.js  (tanpa DATABASE_URL = database sementara di memori)
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('../api/index');
const PUB = path.join(__dirname, '..', 'public');
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.svg': 'image/svg+xml' };

http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const f = path.join(PUB, p);
  if (p !== '/' && f.startsWith(PUB) && fs.existsSync(f) && fs.statSync(f).isFile()) {
    res.setHeader('Content-Type', TYPES[path.extname(f)] || 'application/octet-stream');
    return fs.createReadStream(f).pipe(res);
  }
  return handler(req, res);
}).listen(process.env.PORT || 3000, () => console.log('FINORA di http://localhost:' + (process.env.PORT || 3000)));
