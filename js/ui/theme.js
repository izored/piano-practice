// SPDX-License-Identifier: GPL-3.0-or-later
// The Look setting (Light / Dark / Like this computer) and the token colours for the canvases.
//
//   applyLook('auto')           sets data-theme="light" | "dark" on <html>, following the computer when 'auto'
//   tokenColor('sky', '#47b5ff') reads a token (css/tokens.css) for drawing on a canvas
//   onThemeChange((theme) => …) runs after the theme changes (Look setting or the computer's setting)
//
// The canvases (keyboard, falling notes, sheet) read their colours with tokenColor() and redraw from
// onThemeChange(); nothing else needs a hex value.

export const LOOKS = ['light', 'dark', 'auto'];
export const LOOK_LABELS = { light: 'Light', dark: 'Dark', auto: 'Like this computer' };

const listeners = new Set();
let look = 'auto';
let theme = null;
let media = null;

const doc = () => globalThis.document;
const html = () => (doc() && doc().documentElement) || null;

function darkQuery() {
  if (media !== null) return media || null;
  media = (typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(prefers-color-scheme: dark)')) || false;
  if (media) {
    const follow = () => look === 'auto' && setTheme(resolveLook('auto', media.matches));
    if (media.addEventListener) media.addEventListener('change', follow);
    else if (media.addListener) media.addListener(follow);
  }
  return media || null;
}

/** 'light' or 'dark' for a Look value ('auto' follows the computer). */
export function resolveLook(value, computerIsDark = !!(darkQuery() && darkQuery().matches)) {
  if (value === 'light' || value === 'dark') return value;
  return computerIsDark ? 'dark' : 'light';
}

function setTheme(next) {
  const root = html();
  if (root) {
    if (root.dataset) root.dataset.theme = next;
    else if (root.setAttribute) root.setAttribute('data-theme', next);
  }
  // the colour of the installed app's title bar follows the page (paper)
  const meta = doc() && doc().querySelector && doc().querySelector('meta[name="theme-color"]');
  if (meta && meta.setAttribute) meta.setAttribute('content', next === 'dark' ? '#111113' : '#ffffff');
  const changed = next !== theme;
  theme = next;
  if (!changed) return;
  for (const fn of listeners) {
    try {
      fn(next);
    } catch (err) {
      console.error(err);
    }
  }
}

/** Apply a Look value ('light', 'dark' or 'auto') and return the theme now in use. */
export function applyLook(value) {
  look = LOOKS.includes(value) ? value : 'auto';
  setTheme(resolveLook(look));
  return theme;
}

/** The theme in use: 'light' or 'dark'. */
export function currentTheme() {
  return theme || resolveLook(look);
}

/** Call fn(theme) whenever the theme changes. Returns a function that stops it. */
export function onThemeChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** A token's current value, e.g. tokenColor('hand-right'), or the fallback outside a browser. */
export function tokenColor(name, fallback = '') {
  const root = html();
  if (!root || typeof globalThis.getComputedStyle !== 'function') return fallback;
  const v = globalThis.getComputedStyle(root).getPropertyValue('--' + name);
  return (v && v.trim()) || fallback;
}

/** Several tokens at once: tokenColors(['sky', 'sun']) -> { sky: '#47b5ff', sun: '#ffb020' }. */
export function tokenColors(names, fallbacks = {}) {
  return Object.fromEntries(names.map((n) => [n, tokenColor(n, fallbacks[n] || '')]));
}
