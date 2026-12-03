// SPDX-License-Identifier: GPL-3.0-or-later
// Loads the real js/app.js against a minimal fake DOM and drives it: frames, mode switches,
// simulated piano keys. Catches runtime errors in the UI wiring without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
globalThis.Vex = { Flow: createRequire(import.meta.url)('../vendor/vexflow/vexflow-bravura.js') };

const root = new URL('../', import.meta.url);
const errors = [];

function fakeCtx() {
  return new Proxy({}, {
    get: (t, p) => (p in t ? t[p] : () => ({ width: 10 })),
    set: (t, p, v) => ((t[p] = v), true),
  });
}

function el(id = '') {
  const listeners = {};
  const e = {
    id, value: '', checked: false, hidden: false, disabled: false, textContent: '', innerHTML: '', title: '',
    max: '', min: '', open: false, files: [], style: {}, dataset: {}, cells: [],
    className: '', children: [],
    addEventListener: (type, fn) => (listeners[type] ||= []).push(fn),
    dispatch(type, ev = {}) {
      for (const fn of listeners[type] || []) {
        try {
          fn({ target: e, preventDefault() {}, stopPropagation() {}, ...ev });
        } catch (err) {
          errors.push(err);
        }
      }
    },
    click() { e.dispatch('click'); },
    append(...c) { e.children.push(...c); },
    appendChild(c) { e.children.push(c); return c; },
    replaceChildren(...c) { e.children = c; },
    remove() {},
    setAttribute(k, v) { e[k] = v; },
    getAttribute(k) { return e[k]; },
    getContext: () => fakeCtx(),
    getBoundingClientRect: () => ({ width: 1200, height: 400, left: 0, top: 0, right: 1200, bottom: 400 }),
    setPointerCapture() {},
    showModal() { e.open = true; },
    close() { e.open = false; },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    matches: () => false,
    blur() {},
    focus() {},
    scrollIntoView() {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  };
  return e;
}

const elements = new Map();
const byId = (id) => {
  if (!elements.has(id)) elements.set(id, el(id));
  return elements.get(id);
};
const groups = {
  '[data-hands]': ['R', 'L', 'RL'].map((h) => Object.assign(el(), { dataset: { hands: h } })),
  '[data-mode]': ['wait', 'play'].map((m) => Object.assign(el(), { dataset: { mode: m } })),
  '[data-doc]': ['guide', 'news'].map((d) => Object.assign(el(), { dataset: { doc: d } })),
};
let rafCallback = null;
const winListeners = {};
const storage = new Map();

globalThis.window = globalThis;
globalThis.isSecureContext = true;
globalThis.location = { search: '?hands=R&mode=wait', protocol: 'http:' };
globalThis.devicePixelRatio = 1;
globalThis.addEventListener = (type, fn) => (winListeners[type] ||= []).push(fn);
const docListeners = {};
globalThis.document = {
  visibilityState: 'visible',
  addEventListener: (type, fn) => (docListeners[type] ||= []).push(fn),
  getElementById: byId,
  querySelectorAll: (sel) => groups[sel] || [],
  querySelector: () => null,
  createElement: () => el(),
  createElementNS: () => el(),
  body: el('body'),
  documentElement: el('html'),
  title: '',
};
globalThis.Option = function Option(text, value) {
  return Object.assign(el(), { text, value });
};
globalThis.ResizeObserver = class { observe() {} };
const downloads = [];
const realCreate = document.createElement;
document.createElement = (tag) => {
  const e = realCreate(tag);
  if (tag === 'a') e.click = () => downloads.push(e.download);
  return e;
};
globalThis.requestAnimationFrame = (fn) => (rafCallback = fn);
globalThis.localStorage = {
  getItem: (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: (k, v) => storage.set(k, String(v)),
  removeItem: (k) => storage.delete(k),
};
globalThis.fetch = async (url) => {
  const u = String(url);
  if (u.startsWith('api/')) return { ok: false, status: 404 };
  try {
    const data = readFileSync(new URL(u, root));
    return { ok: true, status: 200, json: async () => JSON.parse(data), text: async () => data.toString(), arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.length) };
  } catch {
    return { ok: false, status: 404 };
  }
};
if (!('navigator' in globalThis)) globalThis.navigator = {};

function key(k) {
  for (const fn of winListeners.keydown || []) {
    try {
      fn({ key: k, target: byId('body'), ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
    } catch (err) {
      errors.push(err);
    }
  }
}

let now = 1000;
function frames(n, ms = 16) {
  for (let i = 0; i < n; i++) {
    now += ms;
    const fn = rafCallback;
    rafCallback = null;
    try {
      fn && fn(now);
    } catch (err) {
      errors.push(err);
      return;
    }
  }
}

test('app boots, loads a demo piece and survives wait mode, play-along and key presses', async () => {
  globalThis.performance.now = () => now;
  process.on('unhandledRejection', (e) => errors.push(e));
  await import('../js/app.js');
  for (let i = 0; i < 50 && !rafCallback; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(rafCallback, 'animation loop started');
  assert.equal(errors.length, 0, errors.map((e) => e.stack).join('\n'));
  assert.match(document.title, /demo/i);
  frames(30);
  assert.equal(byId('sheetPanel').hidden, false, 'sheet music shown');

  // wait mode: press the shown keys on the on-screen keyboard path
  key('3'); // both hands
  frames(60);
  assert.match(byId('progress').textContent, /Note 1 of/);
  assert.equal(byId('playBtn').getAttribute('aria-label'), 'Play from here', 'the big button in Learn');
  const kb = byId('keyboard');
  kb.dispatch('pointerdown', { clientX: 600, clientY: 300, pointerId: 1 });
  frames(2);
  kb.dispatch('pointerup', { pointerId: 1 });
  key('ArrowRight'); // skip
  key('ArrowLeft'); // back
  key('r');
  frames(10);

  // play-along
  key('p');
  frames(5);
  assert.equal(byId('playBtn').getAttribute('aria-label'), 'Start');
  assert.equal(byId('playBtn').hidden, false);
  key(' '); // start
  frames(60);
  assert.match(byId('nextNotes').innerHTML, /Get ready/);
  frames(400); // through the count-in and into the music
  assert.match(byId('nextNotes').innerHTML, /missed/, 'nobody plays, so notes are missed');
  frames(300);
  const statsKey = [...storage.keys()].find((k) => k.startsWith('pp.stats.'));
  assert.ok(statsKey, 'per-bar stats saved');
  const saved = JSON.parse(storage.get(statsKey));
  assert.ok(saved.bars[1].R.score > 0.9, 'bar 1 all missed');
  assert.match(byId('barStrip').children[0].className, /\bs4\b/, 'strip shows bar 1 as weak');
  assert.ok(byId('suggest').children.some((c) => /Bar/.test(c.textContent)), 'suggests a loop');
  key('m'); // metronome on
  assert.equal(byId('metroBtn').getAttribute('aria-pressed'), 'true', 'the click in the dock shows it is on');
  const lights = new Set();
  for (let i = 0; i < 100; i++) {
    frames(1);
    lights.add(byId('beatLight').dataset.lit);
  }
  assert.ok(lights.has('one') && lights.has('beat'), `the beat light blinks on beat 1 and the other beats (${[...lights]})`);
  key(' '); // pause
  key('[');
  key(']');
  // other hand plays along (practising the right hand), on the speakers
  key('1');
  byId('accompChk').click(); // the switch: on
  frames(200);
  byId('testSoundBtn').click();
  key('w'); // back to wait mode
  frames(5);
  // record a few on-screen key presses, play the take back, save it and the bars
  byId('recBtn').click();
  for (let i = 0; i < 3; i++) {
    kb.dispatch('pointerdown', { clientX: 400 + i * 40, clientY: 350, pointerId: 2 });
    frames(10);
    kb.dispatch('pointerup', { pointerId: 2 });
    frames(10);
  }
  byId('recBtn').click();
  assert.equal(byId('saveTakeBtn').disabled, false, 'take ready');
  byId('playTakeBtn').click();
  assert.equal(byId('playTakeText').textContent, 'Stop');
  frames(120);
  await new Promise((r) => setTimeout(r, 1600));
  frames(2);
  assert.equal(byId('playTakeText').textContent, 'Play it back', 'take finished');
  byId('saveTakeBtn').click();
  byId('exportBarsBtn').click();
  assert.equal(downloads.length, 2);
  assert.match(downloads[0], /take-\d{8}-\d{4}\.mid$/);
  assert.match(downloads[1], /bars-1-\d+\.mid$/);
  // Listen: plays the phrase, shows it, then gives practice back at the same note
  const before = byId('progress').textContent;
  key('h');
  frames(5);
  assert.match(byId('nextNotes').innerHTML, /Listening to bars? \d/);
  assert.equal(byId('listenBtnText').textContent, 'Stop');
  assert.match(byId('nextNotes').innerHTML, /on repeat/, 'Repeat is on: a Listen you start goes round');
  frames(600); // 2 bars at 60 BPM = 8 s
  assert.match(byId('nextNotes').innerHTML, /Listening to bars? \d/, 'still listening after a round');
  key('l'); // Repeat off: this round is the last
  frames(5);
  assert.doesNotMatch(byId('nextNotes').innerHTML, /on repeat/);
  frames(600);
  assert.doesNotMatch(byId('nextNotes').innerHTML, /Listening/, 'listen finished by itself');
  key('l'); // Repeat on again
  frames(2);
  assert.equal(byId('progress').textContent, before, 'back at the same note');
  key(' '); // Space in wait mode = listen
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening/);
  key(' '); // Space during a Listen pauses it where it is
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening paused at bar \d/);
  assert.equal(byId('playBtn').getAttribute('aria-label'), 'Carry on listening');
  // back and skip jump a paused Listen a bar
  const pausedAt = Number(/paused at bar (\d+)/.exec(byId('nextNotes').innerHTML)[1]);
  key('ArrowRight');
  frames(2);
  assert.match(byId('nextNotes').innerHTML, new RegExp('paused at bar ' + (pausedAt + 1) + '\\b'), 'skip: the next bar');
  key('ArrowLeft');
  frames(2);
  assert.match(byId('nextNotes').innerHTML, new RegExp('paused at bar ' + pausedAt + '\\b'), 'back: the bar before');
  key(']'); // a new speed while it waits
  key(' '); // and it carries on
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening to/);
  key('Escape');
  frames(3);
  assert.doesNotMatch(byId('nextNotes').innerHTML, /Listening/);
  // choosing other bars while it repeats: it carries on with those
  const [from0, to0] = [byId('fromBar').value, byId('toBar').value];
  key(' ');
  frames(3);
  byId('fromBar').value = '3';
  byId('toBar').value = '4';
  byId('toBar').dispatch('change');
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening to bars 3–4 on repeat/);
  key('Escape');
  frames(3);
  byId('fromBar').value = from0;
  byId('toBar').value = to0;
  byId('toBar').dispatch('change');
  frames(3);
  // the Tempo panel: type a BPM past 100%, step it, tap it
  byId('bpmBtn').click();
  assert.equal(byId('tempoDialog').open, true);
  byId('bpmInput').value = '150';
  byId('bpmInput').dispatch('change');
  assert.equal(byId('bpmLabel').textContent, '150');
  assert.equal(byId('tempoLabel').textContent, '167%', 'the warm-up is at 90 in its file: 150 bpm is 167%');
  byId('bpmUp').click();
  assert.equal(byId('bpmLabel').textContent, '151');
  key(']'); // the speed steps to the next multiple of 5
  assert.equal(byId('tempoLabel').textContent, '170%');
  assert.equal(byId('bpmLabel').textContent, '153');
  for (const t of [0, 500, 1000, 1500]) byId('tapBtn').dispatch('pointerdown', { button: 0, timeStamp: 5000 + t });
  assert.equal(byId('bpmLabel').textContent, '120', 'tapped every 500 ms');
  assert.match(byId('tapBtn').textContent, /120 beats a minute/);
  assert.match(byId('tpBeat').textContent, /quarter note/);
  byId('tpSubChk').click(); // the eighths in between too
  key('p');
  key(' ');
  frames(200);
  key(' ');
  byId('tpSubChk').click();
  byId('bpmInput').value = '1000';
  byId('bpmInput').dispatch('change');
  assert.equal(byId('tempoLabel').textContent, '300%', 'no faster than 300%');
  byId('bpmInput').value = '54';
  byId('bpmInput').dispatch('change');
  assert.equal(byId('tempoLabel').textContent, '60%');
  byId('tempoDialog').close();
  key('w');
  frames(5);
  // hear-before-each-pass in play-along
  byId('echoChk').click(); // Play it for me before each round: on
  key('p');
  key(' ');
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening/, 'echo: listen first');
  frames(20);
  // built-in docs render from the Markdown files
  byId('guideBtn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(byId('guideBody').innerHTML, /<h2[^>]*>Piano Practice: user guide<\/h2>/);
  byId('versionBtn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.match(byId('guideBody').innerHTML, /Changelog/);

  // Settings: creator card from brand/about.json
  byId('settingsBtn').click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(byId('settingsDialog').open, true);
  assert.equal(byId('aboutName').textContent, 'Reda Izo');
  assert.ok(byId('aboutLinks').children.some((a) => a.href === 'https://dev.izo.red/'));
  assert.ok(byId('aboutActions').children.some((a) => /^mailto:dev@izo\.red/.test(a.href)));

  // Settings > Look: Like this computer by default (light here), Dark is saved and set on <html>
  assert.equal(byId('lookAuto').getAttribute('aria-pressed'), 'true');
  assert.equal(document.documentElement.dataset.theme, 'light');
  byId('lookDark').click();
  assert.equal(document.documentElement.dataset.theme, 'dark');
  assert.equal(JSON.parse(storage.get('pp.settings')).look, 'dark');
  byId('lookLight').click();
  assert.equal(byId('lookLight').getAttribute('aria-pressed'), 'true');
  // a click on the dimmed page around Settings closes it
  for (const fn of docListeners.pointerdown || []) fn({ target: byId('settingsDialog'), clientX: 1300, clientY: 500 });
  for (const fn of docListeners.click || []) fn({ target: byId('settingsDialog'), clientX: 1300, clientY: 500 });
  assert.equal(byId('settingsDialog').open, false, 'closed by a click outside');
  assert.equal(document.documentElement.dataset.theme, 'light');

  const hide = () => {
    document.visibilityState = 'hidden';
    for (const fn of docListeners.visibilitychange || []) fn();
  };
  const show = () => {
    document.visibilityState = 'visible';
    for (const fn of docListeners.visibilitychange || []) fn();
  };
  // suggested pedal for this piece: Listen holds the pedal and shows it
  byId('pedalAuto').click();
  key('w');
  frames(3);
  key('h');
  frames(30);
  assert.match(byId('nextNotes').innerHTML, /Ped\./, 'pedal shown while listening');
  key('Escape');
  frames(3);
  // background off (default): hiding the window stops a Listen at once
  key('w');
  frames(5);
  key('h');
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening/);
  hide();
  show();
  frames(3);
  assert.doesNotMatch(byId('nextNotes').innerHTML, /Listening/, 'stopped when hidden');

  // background on: the Listen keeps going without animation frames and ends by itself (Repeat off: one round)
  byId('bgPlayChk').click(); // the switch: on
  key('l');
  key('h');
  frames(3);
  assert.match(byId('nextNotes').innerHTML, /Listening/);
  hide();
  for (let i = 0; i < 90; i++) {
    now += 100; // 9 s of "real" time while hidden, driven by the background clock only
    await new Promise((r) => setTimeout(r, 18));
  }
  show();
  frames(3);
  assert.doesNotMatch(byId('nextNotes').innerHTML, /Listening/, 'the Listen played to its end in the background');
  key('l'); // Repeat on again
  assert.equal(errors.length, 0, errors.map((e) => e.stack || e).join('\n'));
});
