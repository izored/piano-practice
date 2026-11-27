// SPDX-License-Identifier: GPL-3.0-or-later
// The 22 icons of the Piano Practice design system (Icons group) as inline
// SVG strings. Stroke icons on a 24px grid, 1.8 stroke, round caps and joins;
// play, pause, record and the skip triangles are filled. Everything is drawn
// in currentColor so an icon follows the text colour and the theme.
//
//   import { icon } from './ui/icons.js';
//   button.innerHTML = icon('play');            // decorative, inside a labelled button
//   button.innerHTML = icon('close', { label: 'Close' }); // an icon alone

const F = 'fill="currentColor" stroke="none"';

/** Inner markup of each icon, keyed by its design-system name. */
export const ICON_PATHS = {
  'play': `<path d="M8 5.8v12.4a1 1 0 0 0 1.5.86l10-6.2a1 1 0 0 0 0-1.72l-10-6.2A1 1 0 0 0 8 5.8z" ${F}/>`,
  'pause': `<rect x="6.5" y="5" width="4" height="14" rx="1.2" ${F}/><rect x="13.5" y="5" width="4" height="14" rx="1.2" ${F}/>`,
  'start-again': '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>',
  'skip-note': `<path d="M6 6.5v11l8-5.5z" ${F}/><path d="M17.5 6v12"/>`,
  'back-note': `<path d="M18 6.5v11l-8-5.5z" ${F}/><path d="M6.5 6v12"/>`,
  'listen': '<path d="M4 16v-4a8 8 0 0 1 16 0v4"/><rect x="3.5" y="14.5" width="4" height="6" rx="1.6"/><rect x="16.5" y="14.5" width="4" height="6" rx="1.6"/>',
  'sound': '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  'pedal': '<path d="M8.5 4h7l1.5 12h-10z"/><path d="M5 20h14"/>',
  'metronome': '<path d="M9 3.5h6l4 17H5z"/><path d="M12 15.5l5-9"/><path d="M7.4 15.5h9.2"/>',
  'repeat': '<path d="M17 3.5l3 3-3 3"/><path d="M4 11v-1.5a3 3 0 0 1 3-3h13"/><path d="M7 20.5l-3-3 3-3"/><path d="M20 13v1.5a3 3 0 0 1-3 3H4"/>',
  'slower': '<path d="M6 12h12"/>',
  'faster': '<path d="M12 6v12"/><path d="M6 12h12"/>',
  'record': `<circle cx="12" cy="12" r="6" ${F}/>`,
  'save': '<path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 20h14"/>',
  'add-piece': '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M11 17.5V11l4-1"/><circle cx="9.5" cy="17.5" r="1.5"/>',
  'piano': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7.5 12v7M12 12v7M16.5 12v7"/><path d="M6 5v7h3V5M10.5 5v7h3V5M15 5v7h3V5"/>',
  'settings': '<path d="M4 7h9"/><path d="M17 7h3"/><circle cx="15" cy="7" r="2"/><path d="M4 17h3"/><path d="M11 17h9"/><circle cx="9" cy="17" r="2"/>',
  'help': '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.6.3-1 .9-1 1.6v.5"/><path d="M12 17h.01"/>',
  'back-to': '<path d="M15 5l-7 7 7 7"/>',
  'open': '<path d="M9 5l7 7-7 7"/>',
  'close': '<path d="M6 6l12 12"/><path d="M18 6L6 18"/>',
  'done': '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
};

export const ICON_NAMES = Object.keys(ICON_PATHS);

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/**
 * One icon as an SVG string. Without a label it is aria-hidden (the button
 * around it carries the name); with { label } it gets role="img" and that name.
 */
export function icon(name, { size = 24, label = '' } = {}) {
  const inner = ICON_PATHS[name];
  if (!inner) throw new Error(`Unknown icon: ${name}`);
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ${a11y}>${inner}</svg>`;
}

/**
 * The logo mark, three notes climbing. The two behind are in currentColor,
 * the next one in sky (var(--sky)), so it follows the theme.
 */
export function logoMark({ size = 28, label = '' } = {}) {
  const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true" focusable="false"';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64" ${a11y}><circle cx="14" cy="46" r="8.5" fill="currentColor"/><circle cx="32" cy="32" r="8.5" fill="currentColor"/><circle cx="50" cy="18" r="8.5" fill="var(--sky, #47B5FF)"/></svg>`;
}
