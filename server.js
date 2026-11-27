// SPDX-License-Identifier: GPL-3.0-or-later
// Tiny static server for the practice app. No dependencies.
// Run: node server.js   then open http://localhost:8765
// Web MIDI needs a secure context; http://localhost counts as one.

const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
// pieces/    demo pieces that ship with the app (tracked in git)
// my-pieces/ your own pieces (git-ignored, so copyrighted scores are never published)
const FOLDERS = ['pieces', 'my-pieces'];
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
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/plain; charset=utf-8',
};

function listPieces() {
  const out = [];
  for (const folder of FOLDERS) {
    let files = [];
    try {
      files = fs.readdirSync(path.join(ROOT, folder));
    } catch {
      continue;
    }
    const find = (name) => files.find((g) => g.toLowerCase() === name.toLowerCase());
    for (const f of files.filter((f) => /\.(mid|midi)$/i.test(f)).sort((a, b) => a.localeCompare(b))) {
      const base = f.replace(/\.(mid|midi)$/i, '');
      const pdf = find(base + '.pdf');
      const meta = find(base + '.json');
      out.push({
        file: f,
        folder,
        url: `${folder}/${encodeURIComponent(f)}`,
        pdf: pdf ? `${folder}/${encodeURIComponent(pdf)}` : null,
        meta: meta ? `${folder}/${encodeURIComponent(meta)}` : null,
      });
    }
  }
  return out;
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
  if (rel.includes('\0')) {
    res.writeHead(400).end(); // fs.stat throws on NUL bytes
    return;
  }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  // Windows paths are case-insensitive: block .GIT as well as .git. Only inside the app folder,
  // so the app still runs from a checkout that itself sits under a .claude folder (a worktree).
  if (!file.startsWith(ROOT + path.sep) || /(^|[\\/])\.(git|claude)([\\/]|$)/i.test(file.slice(ROOT.length))) {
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
  const pieces = listPieces();
  for (const folder of FOLDERS) console.log(`  ${folder}/: ${pieces.filter((p) => p.folder === folder).length} MIDI file(s)`);
  console.log('Open that URL in Chrome. Press Ctrl+C here to stop.');
});
