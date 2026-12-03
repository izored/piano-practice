// SPDX-License-Identifier: GPL-3.0-or-later
// Service worker: lets the installed app open without a connection.
// Network first (you always get the latest version when online), the saved copy when offline.
const CACHE = 'piano-practice-0.6.1';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/components.css',
  'css/app.css',
  'css/shell.css',
  'css/screens/connect.css',
  'css/screens/help.css',
  'css/screens/home.css',
  'css/screens/practice.css',
  'css/screens/panel-bars.css',
  'css/screens/panel-listen.css',
  'css/screens/panel-sound.css',
  'css/screens/panel-tempo.css',
  'css/screens/panel-record.css',
  'css/screens/panel-pass.css',
  'css/screens/panel-add.css',
  'css/screens/panel-hands.css',
  'css/screens/settings.css',
  'css/screens/guide.css',
  'js/app.js',
  'js/export.js',
  'js/key-filter.js',
  'js/keyboard.js',
  'js/library.js',
  'js/markdown.js',
  'js/midi-input.js',
  'js/midi-writer.js',
  'js/midifile.js',
  'js/notation-view.js',
  'js/notation.js',
  'js/pedal.js',
  'js/piece.js',
  'js/play-along.js',
  'js/player.js',
  'js/sound.js',
  'js/stats.js',
  'js/tempo.js',
  'js/version.js',
  'js/wait-mode.js',
  'js/waterfall.js',
  'js/ui/connect.js',
  'js/ui/guide.js',
  'js/ui/help.js',
  'js/ui/home.js',
  'js/ui/icons.js',
  'js/ui/panel-add.js',
  'js/ui/panel-bars.js',
  'js/ui/panel-hands.js',
  'js/ui/panel-listen.js',
  'js/ui/panel-pass.js',
  'js/ui/panel-record.js',
  'js/ui/panel-sound.js',
  'js/ui/panel-tempo.js',
  'js/ui/practice.js',
  'js/ui/settings.js',
  'js/ui/shell.js',
  'js/ui/theme.js',
  'vendor/vexflow/vexflow-bravura.js',
  'vendor/inter/Inter-Regular.woff2',
  'vendor/inter/Inter-Medium.woff2',
  'vendor/inter/Inter-SemiBold.woff2',
  'vendor/inter/Inter-Bold.woff2',
  'pieces/index.json',
  'pieces/demo-ode-to-joy.mid',
  'pieces/demo-five-finger-warm-up.mid',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon.svg',
  'docs/GUIDE.md',
  'CHANGELOG.md',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' skips the browser's HTTP cache, so a new version never stores old files
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('piano-practice-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  const live = url.pathname.includes('/api/'); // the local piece list is never cached
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && !live) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then((r) => r || (req.mode === 'navigate' ? caches.match('./') : Response.error()))),
  );
});
