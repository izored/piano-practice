// SPDX-License-Identifier: GPL-3.0-or-later
// The redesign foundation: the Look setting (theme.js), the icons, the tokens, the shell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');

// a tiny browser: <html>, a computer setting that can change, and computed token values
let computerDark = false;
const mediaListeners = [];
const html = { dataset: {} };
globalThis.document = { documentElement: html, querySelector: () => null };
globalThis.matchMedia = () => ({
  get matches() { return computerDark; },
  addEventListener: (type, fn) => mediaListeners.push(fn),
});
globalThis.getComputedStyle = () => ({ getPropertyValue: (n) => (n === '--sky' ? ' #47b5ff ' : '') });

const theme = await import('../js/ui/theme.js');

test('Look: Light, Dark, or Like this computer, which follows the computer while it is chosen', () => {
  const seen = [];
  const stop = theme.onThemeChange((t) => seen.push(t));
  assert.equal(theme.applyLook('auto'), 'light');
  assert.equal(html.dataset.theme, 'light');
  computerDark = true;
  for (const fn of mediaListeners) fn();
  assert.equal(html.dataset.theme, 'dark', 'follows the computer');
  assert.equal(theme.applyLook('light'), 'light');
  for (const fn of mediaListeners) fn();
  assert.equal(html.dataset.theme, 'light', 'a chosen Look stays');
  assert.equal(theme.applyLook('dark'), 'dark');
  assert.equal(theme.applyLook('nonsense'), 'dark', 'unknown values mean Like this computer');
  assert.deepEqual(seen, ['light', 'dark', 'light', 'dark']);
  stop();
  computerDark = false;
  theme.applyLook('auto');
  assert.deepEqual(seen, ['light', 'dark', 'light', 'dark'], 'no calls after stopping');
  assert.equal(theme.tokenColor('sky', '#000'), '#47b5ff');
  assert.equal(theme.tokenColor('nope', '#123'), '#123', 'fallback when the token is not there');
  assert.deepEqual(Object.keys(theme.LOOK_LABELS), ['light', 'dark', 'auto']);
});

test('the 22 icons of the design system, drawn in currentColor', async () => {
  const { ICON_NAMES, icon, logoMark } = await import('../js/ui/icons.js');
  assert.equal(ICON_NAMES.length, 22);
  for (const n of ['play', 'pause', 'listen', 'sound', 'pedal', 'record', 'save', 'add-piece', 'settings', 'help', 'close', 'done']) assert.ok(ICON_NAMES.includes(n), n);
  for (const n of ICON_NAMES) {
    const svg = icon(n);
    assert.match(svg, /stroke="currentColor"/);
    assert.doesNotMatch(svg, /#1D1D1F/i, `${n}: no fixed colour`);
    assert.match(svg, /aria-hidden="true"/);
  }
  assert.match(icon('close', { label: 'Close' }), /role="img" aria-label="Close"/);
  assert.throws(() => icon('nope'));
  assert.match(logoMark(), /var\(--sky/);
});

test('tokens: light on :root, dark under data-theme, Inter from vendor/inter/', () => {
  const css = read('css/tokens.css');
  for (const t of ['paper', 'ink', 'sky', 'sky-deep', 'sun', 'hand-right', 'hand-left', 'pedal-written', 'signal-wrong', 'heat-4', 'shadow-panel']) assert.match(css, new RegExp(`--${t}:`), t);
  assert.match(css, /:root,\s*\[data-theme="light"\]/);
  assert.match(css, /\[data-theme="dark"\][^{]*\{[^}]*--paper: #111113/);
  for (const w of ['Regular', 'Medium', 'SemiBold', 'Bold']) assert.match(css, new RegExp(`vendor/inter/Inter-${w}\\.woff2`));
  const page = read('index.html');
  assert.ok(page.indexOf('css/tokens.css') < page.indexOf('css/app.css'), 'tokens before app.css');
  assert.ok(page.indexOf('css/components.css') < page.indexOf('css/app.css'), 'components before app.css');
  assert.match(read('css/components.css'), /\.pp-btn/);
});

test('every interface module has its stylesheet, linked in the page and listed for offline use', () => {
  const page = read('index.html');
  const sw = read('sw.js');
  const mods = readdirSync(new URL('js/ui/', root)).filter((f) => f.endsWith('.js'));
  for (const m of mods) assert.ok(sw.includes(`'js/ui/${m}'`), `js/ui/${m} in sw.js`);
  for (const m of mods.filter((f) => !['shell.js', 'icons.js', 'theme.js'].includes(f))) {
    const css = 'css/screens/' + m.replace(/\.js$/, '.css');
    assert.ok(page.includes(css), `${css} linked in index.html`);
    assert.ok(sw.includes(`'${css}'`), `${css} in sw.js`);
    assert.match(read(`js/ui/${m}`), /^\/\/ SPDX-License-Identifier: GPL-3\.0-or-later/);
  }
});
