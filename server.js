// Tiny static server for the practice app. No dependencies.
// Run: node server.js   then open http://localhost:8765
// Web MIDI needs a secure context; http://localhost counts as one.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PIECES_DIR = path.join(ROOT, 'pieces');
const PORT = Number(process.env.PORT) || 8765;
const HOST = '127.0.0.1'; // only reachable from this computer

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mid': 'audio/midi',
  '.midi': 'audio/midi',
  '.pdf': 'application/pdf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

function listPieces() {
  let files = [];
  try {
    files = fs.readdirSync(PIECES_DIR);
  } catch {
    return [];
  }
  return files
    .filter((f) => /\.(mid|midi)$/i.test(f))
    .sort((a, b) => a.localeCompare(b))
    .map((f) => {
      const base = f.replace(/\.(mid|midi)$/i, '');
      const pdf = files.find((g) => g.toLowerCase() === (base + '.pdf').toLowerCase());
      return { file: f, url: 'pieces/' + encodeURIComponent(f), pdf: pdf ? 'pieces/' + encodeURIComponent(pdf) : null };
    });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  if (url.pathname === '/api/pieces') {
    res.writeHead(200, { 'Content-Type': TYPES['.json'], 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(listPieces()));
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep) || /[\\/]\.(git|claude)([\\/]|$)/.test(file)) {
    res.writeHead(403).end();
    return;
  }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': TYPES['.txt'] }).end('Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Try:  set PORT=8766 && node server.js  (cmd)  or  $env:PORT=8766; node server.js  (PowerShell)`);
  } else {
    console.error(e);
  }
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`Piano practice app running at  http://localhost:${PORT}`);
  console.log(`Pieces folder: ${PIECES_DIR}  (${listPieces().length} MIDI file(s))`);
  console.log('Open that URL in Chrome. Press Ctrl+C here to stop.');
});
