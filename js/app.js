// SPDX-License-Identifier: GPL-3.0-or-later
import { loadPiece, noteName, barIndexAt, RIGHT, LEFT, OFF, SPLIT } from './piece.js';
import { WaitEngine } from './wait-mode.js';
import { PlayAlongEngine } from './play-along.js';
import { MidiInput } from './midi-input.js';
import { KeyLayout, drawKeyboard, COLORS } from './keyboard.js';
import { drawWaterfall } from './waterfall.js';
import { Sound } from './sound.js';
import { NotePlayer } from './player.js';
import { exportBars, exportRecording, safeFileName } from './export.js';
import { SheetView } from './notation-view.js';
import { renderMarkdown } from './markdown.js';
import { KeyFilter, sameDevice } from './key-filter.js';
import { effectivePedal, pedalEventsIn, ringEnds, sustainIntervals } from './pedal.js';
import { VERSION } from './version.js';
import { PassTracker, EMPTY, barSummary, barScore, scoreStep, suggestLoops } from './stats.js';
import { listPieces, loadBytes, saveImported, removeImported, store } from './library.js';

const $ = (id) => document.getElementById(id);
const DEFAULTS = {
  mode: 'wait', hands: 'R', tempo: 60, loop: true, strict: true, names: true, fit: false, lookahead: 2,
  metronome: false, accomp: false, volume: 80, outputName: null, device: null, piece: null, sheet: true,
  listenWhat: 'phrase', listenMine: false, echo: false, background: false,
};
const settings = { ...DEFAULTS, ...store.get('pp.settings', {}) };
const saveSettings = () => store.set('pp.settings', settings);

let library = [];
let entry = null;
let bytes = null;
let piece = null;
let engine = null; // WaitEngine or PlayAlongEngine
let pieceCfg = {};
let snapOffset = 0; // smooths the jump when you play ahead of the cursor
const held = new Set();
const flashes = new Map(); // pitch -> time of a wrong key (fades red)
const goodFlashes = new Map(); // pitch -> time of a hit in play-along (fades green)
let feedback = []; // floating "early / late" labels in play-along
let tracker = new PassTracker(EMPTY()); // per-bar stats for the current piece
let pedalInfo = { events: [], intervals: [], suggested: false }; // the sustain pedal of this piece (as written / suggested / none)
let footPedal = false; // your own sustain pedal, from the piano
let pedalRing = new Map(); // note id -> tick until which it rings under the pedal
let maxRing = 0;
const PEDAL_LANE = 34; // px at the right of the falling notes and keyboard, when the piece has a pedal
const pedalLaneW = () => (pedalInfo.intervals.length ? PEDAL_LANE : 0);

/** Is the pedal down at this tick in the piece's pedal (as written or suggested)? */
function pedalWanted(tick) {
  const iv = pedalInfo.intervals;
  let lo = 0, hi = iv.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (iv[mid].up <= tick) lo = mid + 1;
    else if (iv[mid].down > tick) hi = mid - 1;
    else return true;
  }
  return false;
}

function pedalView() {
  return { intervals: pedalInfo.intervals, suggested: pedalInfo.suggested, laneX: layout.width, laneW: pedalLaneW(), ring: pedalRing, maxRing };
}

function pedalKey(tick, appDown) {
  // look a 16th ahead: the pedal goes down just after a change, the outline shows it is wanted now
  return { x: layout.width, w: pedalLaneW(), target: !!piece && pedalWanted(tick + piece.ppq / 4), foot: footPedal, app: appDown };
}
const enteredBars = new Set(); // wait mode: bars this pass reached at their first note
let statsSaveFailed = false;
const layout = new KeyLayout();
const midi = new MidiInput();
const sound = new Sound();
const accomp = new NotePlayer(sound); // the other hand, played by the app
let listen = null; // a Listen playback in progress: { engine, player, from, to, then }
let recording = null; // a take being recorded
let take = null; // the last finished take
let takePlay = null; // playing the take back: { t0, idx }

// ---------- canvases ----------

const sheet = new SheetView($('sheet'));
let sheetSize = { w: 0, h: 0 };
let pieceMeta = null; // optional my-pieces/<name>.json, e.g. { "pdfPages": [1, 34, 58] }
const wfCanvas = $('waterfall');
const kbCanvas = $('keyboard');
const wfCtx = wfCanvas.getContext('2d');
const kbCtx = kbCanvas.getContext('2d');
let wfSize = { w: 0, h: 0 };
let kbSize = { w: 0, h: 0 };

function fitCanvas(canvas, ctx) {
  const r = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(r.width * dpr));
  canvas.height = Math.max(1, Math.round(r.height * dpr));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w: r.width, h: r.height };
}

function resize() {
  const r = $('sheet').getBoundingClientRect();
  sheetSize = { w: r.width, h: r.height };
  sheet.key = null;
  wfSize = fitCanvas(wfCanvas, wfCtx);
  kbSize = fitCanvas(kbCanvas, kbCtx);
  layout.resize(kbSize.w - pedalLaneW());
}
new ResizeObserver(resize).observe(document.body);

// ---------- pieces ----------

async function refreshLibrary(selectId) {
  library = await listPieces();
  const sel = $('pieceSelect');
  sel.innerHTML = '';
  const groups = [
    ['My pieces (my-pieces/ folder)', library.filter((p) => p.source === 'mine')],
    ['Demo pieces', library.filter((p) => p.source === 'folder')],
    ['Opened in this browser', library.filter((p) => p.source === 'imported' || p.source === 'session')],
  ];
  for (const [label, items] of groups) {
    if (!items.length) continue;
    const g = document.createElement('optgroup');
    g.label = label;
    for (const p of items) g.append(new Option(p.name, p.id));
    sel.append(g);
  }
  if (!library.length) sel.append(new Option('No pieces: open a .mid file', ''));
  if (selectId) sel.value = selectId;
}

async function openEntry(e) {
  try {
    setPiece(e, await loadBytes(e));
  } catch (err) {
    showMessage(`Could not open ${e.name}`, err.message);
  }
}

function setPiece(e, data) {
  const cfg = store.get('pp.piece.' + e.id, {});
  const p = loadPiece(data, { name: e.name, handMap: cfg.handMap, splitPitch: cfg.splitPitch ?? 60 });
  stopSound();
  entry = e;
  bytes = data;
  pieceCfg = cfg;
  piece = p;
  settings.piece = e.id;
  saveSettings();
  $('pieceSelect').value = e.id;
  document.title = `${e.name} · Piano Practice`;

  const n = piece.bars.length;
  $('fromBar').max = $('toBar').max = n;
  $('barTotal').textContent = n;
  const from = clamp(cfg.from ?? 1, 1, n);
  $('fromBar').value = from;
  $('toBar').value = clamp(cfg.to ?? n, from, n);
  tracker = new PassTracker(validStats(store.get('pp.stats.' + e.id, null)));
  loadMeta(e);
  refreshPedal();
  enteredBars.clear();
  stripCells = [];
  applyKeyRange();
  makeEngine();
}

async function loadMeta(e) {
  pieceMeta = null;
  $('pdfBtn').hidden = !e.pdf;
  if (!e.meta) return;
  try {
    const res = await fetch(e.meta, { cache: 'no-cache' });
    if (res.ok && entry === e) pieceMeta = await res.json();
  } catch {
    // optional file
  }
}

function openPdf() {
  if (!entry || !entry.pdf) return;
  const bar = piece.bars[barIndexAt(piece.bars, Math.max(0, (listen ? listen.engine : engine).clock))].number;
  const pages = (pieceMeta && Array.isArray(pieceMeta.pdfPages) && pieceMeta.pdfPages) || [];
  const page = Math.max(1, pages.filter((b) => b <= bar).length);
  window.open(`${entry.pdf}#page=${page}`, '_blank', 'noopener');
}

/** Sheet music: the current bar highlighted, the notes to play now in the hand colours. */
function drawSheet(clock, highlight) {
  if (!settings.sheet || !sheet.available || !piece) return;
  const barNo = piece.bars[barIndexAt(piece.bars, Math.max(0, clock))].number;
  sheet.render({ piece, barNo, highlight, width: sheetSize.w, height: sheetSize.h, dpr: window.devicePixelRatio || 1, pedal: pedalInfo });
}

function savePieceCfg() {
  if (entry) store.set('pp.piece.' + entry.id, pieceCfg);
}

async function importFile(file) {
  const data = new Uint8Array(await file.arrayBuffer());
  const name = file.name.replace(/\.(mid|midi)$/i, '');
  try {
    loadPiece(data, { name }); // validate before keeping it
  } catch (err) {
    showMessage(`${file.name} is not a MIDI file this app can read`, err.message);
    return;
  }
  let e = saveImported(name, data);
  if (!e) {
    e = { id: 'session:' + name, name, source: 'session' };
    showMessage('Opened for this session only', 'Browser storage is full. To keep it, copy the file into the my-pieces/ folder.');
  }
  await refreshLibrary();
  if (e.source === 'session') $('pieceSelect').append(new Option(name + ' (this session)', e.id));
  setPiece(e, data);
}

// ---------- practice engines ----------

function handsSet() {
  return new Set(settings.hands.split(''));
}

const isPlay = () => settings.mode === 'play';

/** Create the engine for the current mode and piece. */
function makeEngine() {
  if (!piece) return;
  stopListen();
  stopTake();
  stopSound();
  if (isPlay()) {
    engine = new PlayAlongEngine(piece);
    engine.latencyMs = latencyMs();
    engine.on('result', (r) => {
      tracker.add(r.note.bar + 1, r.note.hand, 'notes');
      tracker.add(r.note.bar + 1, r.note.hand, r.kind);
      onPlayResult(r);
    });
    engine.on('wrong', ({ pitch, tick }) => {
      flashes.set(pitch, performance.now());
      addFeedback(pitch, '×', COLORS.bad);
      tracker.add(barIndexAt(piece.bars, Math.max(0, tick)) + 1, handNear(pitch, tick), 'wrong');
    });
    engine.on('pass', (s) => {
      if (tracker.flush()) saveStats();
      onPass(s);
      if (settings.echo && settings.loop && !quietPass) startListen('range', 'start');
    });
    engine.on('done', () => {
      showMessage('End of the range', 'Press Space or Start to play it again.');
      syncControls();
    });
  } else {
    engine = new WaitEngine(piece);
    engine.on('wrong', ({ pitch, step }) => {
      flashes.set(pitch, performance.now());
      tracker.add(step.bar + 1, handNear(pitch, step.tick), 'wrong');
    });
    engine.on('step', (r) => {
      snapOffset += r.jump;
      recordStep(r);
    });
    engine.on('loop', () => {
      snapOffset = 0;
      if (settings.echo) startListen('range');
    });
    engine.on('done', () => showMessage('End of the range', 'Press R or Restart to go again.'));
  }
  configure();
}

function configure() {
  if (!engine) return;
  stopListen();
  const n = piece.bars.length;
  let from = clamp(parseInt($('fromBar').value, 10) || 1, 1, n);
  let to = clamp(parseInt($('toBar').value, 10) || n, 1, n);
  if (to < from) [from, to] = [to, from];
  $('fromBar').value = from;
  $('toBar').value = to;
  pieceCfg.from = from;
  pieceCfg.to = to;
  savePieceCfg();
  stopSound();
  discardPass();
  engine.configure({ hands: handsSet(), fromBar: from, toBar: to, loop: settings.loop, tempo: settings.tempo / 100, strict: settings.strict });
  accomp.setNotes(settings.accomp ? accompNotes() : []);
  accomp.setPedal(accompPedal());
  if (isPlay()) engine.pause();
  snapOffset = 0;
  feedback = [];
  hideMessage();
  renderBarStrip();
  const empty = isPlay() ? !engine.expected.length : !engine.steps.length;
  if (empty) {
    const who = settings.hands === 'R' ? 'right hand' : settings.hands === 'L' ? 'left hand' : 'either hand';
    showMessage(`No notes for the ${who} in bars ${from}–${to}`, 'Pick another bar range or hand.');
  } else if (isPlay()) {
    showMessage('Play-along', 'Press Space or Start. One bar of clicks counts you in.');
  }
  syncControls();
}

function onPlayResult({ note, kind, offsetMs }) {
  if (kind === 'missed') return;
  const now = performance.now();
  goodFlashes.set(note.pitch, now);
  const label = kind === 'ontime' ? 'on time' : `${kind} ${Math.round(Math.abs(offsetMs))} ms`;
  addFeedback(note.pitch, label, kind === 'ontime' ? COLORS.ok : '#d8dde6');
}

function addFeedback(pitch, text, color) {
  const now = performance.now();
  const last = feedback[feedback.length - 1];
  if (last && now - last.t < 40 && last.text.split(' ')[0] === text.split(' ')[0]) return; // one label per chord
  feedback.push({ pitch, text, color, t: now });
  if (feedback.length > 24) feedback.shift();
}

function onPass(s) {
  const pct = s.accuracy == null ? '–' : Math.round(s.accuracy * 100) + '%';
  let tendency = '';
  if (s.meanOffsetMs != null && Math.abs(s.meanOffsetMs) >= 35) {
    tendency = s.meanOffsetMs < 0 ? ` · you tend to rush (${Math.round(-s.meanOffsetMs)} ms early)` : ` · you tend to drag (${Math.round(s.meanOffsetMs)} ms late)`;
  }
  toast(`Pass ${s.loop + 1}: ${pct} · ${s.ontime} on time, ${s.early} early, ${s.late} late, ${s.missed} missed, ${s.wrong} wrong${tendency}`);
}

// ---------- per-bar stats ----------

/** Which hand probably played a wrong key: the hand of the nearest expected note. */
function handNear(pitch, tick, candidates) {
  const hands = handsSet();
  if (hands.size === 1) return [...hands][0];
  const near = candidates || piece.notes.filter((n) => hands.has(n.hand) && Math.abs(n.startTick - tick) <= piece.ppq);
  let best = null;
  for (const n of near) if (!best || Math.abs(n.pitch - pitch) < Math.abs(best.pitch - pitch)) best = n;
  return best ? best.hand : pitch >= 60 ? RIGHT : LEFT;
}

let quietPass = false; // closing a pass because of a restart: report it, but no hear-first
function discardPass() {
  if (isPlay() && engine && engine.tail) {
    quietPass = true;
    engine.finishTail(); // the pass that just ended is complete: save it
    quietPass = false;
  }
  tracker.discard();
  enteredBars.clear();
}

function validStats(d) {
  return d && d.v === 1 && d.bars && typeof d.bars === 'object' ? d : EMPTY();
}

function recordStep(r) {
  const s = r.step;
  const barNo = s.bar + 1;
  const prev = engine.steps[s.index - 1];
  if (!prev || prev.bar !== s.bar) enteredBars.add(barNo); // only whole bars count as a pass
  const beatMs = 60000 / piece.tempoMap.bpmAt(s.tick) / (settings.tempo / 100);
  const hesitated = !r.skipped && r.waitedMs > Math.max(2000, 2 * beatMs);
  for (const hand of new Set(s.notes.map((n) => n.hand))) {
    const n = s.notes.filter((x) => x.hand === hand).length;
    tracker.add(barNo, hand, 'notes', n);
    if (r.skipped) tracker.add(barNo, hand, 'skipped', n);
    if (hesitated) tracker.add(barNo, hand, 'slow');
  }
  // fold in every bar we have left behind
  const next = engine.step;
  const left = [...tracker.pendingBars].filter((b) => !next || b !== next.bar + 1);
  const done = new Set(left.filter((b) => enteredBars.has(b)));
  tracker.drop(new Set(left.filter((b) => !enteredBars.has(b)))); // bars started midway (after Back): not a pass
  for (const b of done) enteredBars.delete(b);
  if (done.size && tracker.flush(done)) saveStats();
}

function saveStats() {
  if (entry && !store.set('pp.stats.' + entry.id, tracker.data) && !statsSaveFailed) {
    statsSaveFailed = true;
    toast('Could not save practice stats: browser storage is full. Remove imported pieces you no longer need.');
  }
  renderBarStrip();
}

/** Play-along: fold in bars whose notes have all been judged. */
function flushPlayedBars() {
  if (!isPlay() || !engine || engine.paused) return;
  const tail = piece.ppq; // one beat after the bar: its last notes are judged by then
  const done = new Set([...tracker.pendingBars].filter((b) => piece.bars[b - 1].endTick + tail < engine.clock));
  if (done.size && tracker.flush(done)) saveStats();
}

let stripCells = [];
let stripNow = -1;
let stripDrag = null;

function renderBarStrip() {
  if (!piece) return;
  const strip = $('barStrip');
  const n = piece.bars.length;
  if (stripCells.length !== n) {
    stripCells = [];
    for (let b = 1; b <= n; b++) {
      const c = document.createElement('span');
      c.dataset.bar = String(b);
      stripCells.push(c);
    }
    strip.replaceChildren(...stripCells);
    stripNow = -1;
  }
  const hands = handsSet();
  const from = Number($('fromBar').value);
  const to = Number($('toBar').value);
  stripCells.forEach((c, i) => {
    const b = i + 1;
    const sum = barSummary(tracker.data, b, hands);
    const step = scoreStep(sum.score);
    const sel = stripDrag && b >= Math.min(stripDrag.from, stripDrag.to) && b <= Math.max(stripDrag.from, stripDrag.to);
    c.className = 'cell ' + (step < 0 ? 'nodata' : 's' + step) + (b >= from && b <= to ? ' inrange' : '') + (b === stripNow ? ' now' : '') + (sel ? ' sel' : '');
    const by = Object.entries(sum.byHand).map(([h, v]) => `${h === 'R' ? 'RH' : 'LH'} ${Math.round(v * 100)}%`).join(', ');
    c.title = step < 0 ? `Bar ${b}: not practised yet` : `Bar ${b}: ${Math.round(sum.score * 100)}% mistakes (${by}), ${sum.passes} pass${sum.passes === 1 ? '' : 'es'}`;
  });
  strip.classList.toggle('dense', n > 120);
  const weak = stripCells.map((c, i) => [i + 1, barScore(tracker.data, i + 1, hands)]).filter(([, v]) => v != null && v >= 0.1).sort((x, y) => y[1] - x[1]).slice(0, 8);
  strip.setAttribute('aria-label', weak.length ? `Bars with the most mistakes: ${weak.map(([b, v]) => `bar ${b} ${Math.round(v * 100)}%`).join(', ')}` : 'No bar with many mistakes yet');
  renderSuggestions();
}

function updateStripCursor(barNo) {
  if (barNo === stripNow || !stripCells.length) return;
  const old = stripCells[stripNow - 1];
  if (old) old.className = old.className.replace(' now', '');
  stripNow = barNo;
  if (stripCells[barNo - 1]) stripCells[barNo - 1].className += ' now';
}

function renderSuggestions() {
  const box = $('suggest');
  const sugg = suggestLoops(tracker.data, piece.bars.length, handsSet());
  box.replaceChildren();
  if (!sugg.length) {
    const hands = handsSet();
    const hasData = piece.bars.some((b) => barScore(tracker.data, b.number, hands) != null);
    box.textContent = hasData ? 'No weak bars right now. Nice!' : 'Play a few passes: your weakest bars will show here.';
    return;
  }
  const label = document.createElement('span');
  label.className = 'muted';
  label.textContent = 'Practise next: ';
  box.append(label);
  for (const s of sugg) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = `${s.from === s.to ? `Bar ${s.from}` : `Bars ${s.from}–${s.to}`} · ${Math.round(s.score * 100)}%`;
    b.title = 'Loop these bars';
    b.addEventListener('click', () => setRange(s.from, s.to, true));
    box.append(b);
  }
}

function setRange(from, to, loop) {
  $('fromBar').value = Math.min(from, to);
  $('toBar').value = Math.max(from, to);
  if (loop && !settings.loop) {
    settings.loop = true;
    saveSettings();
  }
  configure();
}

function stripBarAt(clientX) {
  const r = $('barStrip').getBoundingClientRect();
  return clamp(Math.floor(((clientX - r.left) / Math.max(1, r.width)) * piece.bars.length) + 1, 1, piece.bars.length);
}

function applyKeyRange() {
  if (settings.fit && piece && piece.notes.length) {
    let lo = 127, hi = 0;
    for (const n of piece.notes) (lo = Math.min(lo, n.pitch)), (hi = Math.max(hi, n.pitch));
    layout.setRange(lo - (lo % 12), hi + (12 - (hi % 12)));
  } else {
    layout.setRange(21, 108);
  }
  layout.resize((kbSize.w || kbCanvas.getBoundingClientRect().width) - pedalLaneW());
}

const echoDropped = new Set(); // pitches whose note-on was the piano echoing us: drop their note-off too
const keys = new KeyFilter(); // one key = one note, even when a Dual/Layer voice sends each key twice
let layerHintShown = false;
function noteOn(pitch, time = performance.now(), velocity = 64, channel = 0) {
  if (sound.isEcho(pitch, velocity, time)) {
    echoDropped.add(pitch); // the piano repeating a note we sent it
    return;
  }
  if (!keys.noteOn(pitch, channel, time)) {
    if (keys.duplicates >= 6 && !layerHintShown) {
      layerHintShown = true;
      toast('Your piano sends every key twice (a Dual / Layer voice is on). Piano Practice counts each key once; you can also turn Dual / Layer off on the piano.', 8000);
      renderMidiStatus();
    }
    return;
  }
  held.add(pitch);
  record({ time, type: 'on', pitch, velocity });
  if (engine && !listen && !takePlay) engine.noteOn(pitch, time);
}

function noteOff(pitch, time = performance.now(), channel = 0) {
  if (echoDropped.delete(pitch)) return;
  if (!keys.noteOff(pitch, channel)) return; // end of a doubled copy
  held.delete(pitch);
  record({ time, type: 'off', pitch });
  if (engine) engine.noteOff(pitch, time);
}

function allOff() {
  held.clear();
  keys.clear();
  if (engine) engine.allOff();
}

// ---------- transport (play-along) ----------

function togglePlay() {
  if (!engine || !isPlay()) return;
  sound.synth.ensure(); // audio needs a user gesture
  stopTake();
  if (listen) return stopListen();
  if (engine.paused) {
    hideMessage();
    const atStart = engine.done || engine.clock <= engine.rangeStart - engine.countInTicks + 1;
    if (settings.echo && atStart) return startListen('range', 'start');
    startPass();
  } else {
    engine.pause();
    stopSound();
  }
  syncControls();
}

/** Start (or resume) the play-along clock. */
function startPass() {
  engine.latencyMs = latencyMs();
  beatsScheduled.clear();
  engine.start();
  alignRecording();
}

function stopSound() {
  accomp.stop();
  sound.allOff();
}

// ---------- the other hand, played by the app ----------

function accompNotes() {
  if (!piece || !engine) return [];
  const hands = handsSet();
  return piece.notes.filter((n) => !hands.has(n.hand) && n.startTick >= engine.rangeStart && n.startTick < engine.rangeEnd);
}

let audioHintShown = false;
/** Speakers need one click on the page before Chrome plays sound: say so once. */
function needAudio() {
  if (sound.midiOut || sound.audioReady || audioHintShown) return;
  audioHintShown = true;
  toast('Click anywhere on the page once to turn the sound on (the browser needs a click first).', 6000);
}

// ---------- sustain pedal ----------

/** The pedal choice for this piece; by default the file's pedal, or a suggested one when it has none. */
function pedalMode() {
  if (['file', 'auto', 'off'].includes(pieceCfg.pedal)) return pieceCfg.pedal;
  return piece && sustainIntervals(piece.pedalEvents, piece.endTick).length ? 'file' : 'auto';
}

/** Work out this piece's pedal (as written in the file, suggested, or none) and show the choice. */
function refreshPedal() {
  if (!piece) return;
  pedalInfo = effectivePedal(piece, pedalMode());
  pedalRing = ringEnds(piece, pedalInfo.intervals);
  maxRing = 0;
  for (const n of piece.notes) if (pedalRing.has(n.id)) maxRing = Math.max(maxRing, pedalRing.get(n.id) - n.startTick);
  const sel = $('pedalSelect');
  const written = sustainIntervals(piece.pedalEvents, piece.endTick).length > 0;
  if (sel.options && sel.options[0]) sel.options[0].textContent = written ? 'Pedal as written' : 'Pedal as written (none in this file)';
  sel.value = pedalMode();
  sheet.key = null;
  if (layout.keys) applyKeyRange(); // the pedal lane appears or goes
}

/** The pedal the accompaniment plays: only while the app plays the other hand. */
function accompPedal() {
  if (!engine || !settings.accomp || !accomp.notes.length) return [];
  return pedalEventsIn(pedalInfo.events, engine.rangeStart, engine.rangeEnd);
}

function setPedalMode(mode) {
  pieceCfg.pedal = mode;
  savePieceCfg();
  refreshPedal();
  accomp.setPedal(accompPedal());
  // a menu change never presses the pedal by itself: it goes down when the music moves on
  if (engine) accomp.seek(engine.clock, { quiet: true });
  if (listen) {
    listen.player.setPedal(pedalEventsIn(pedalInfo.events, listen.engine.rangeStart, listen.engine.rangeEnd));
    listen.player.seek(listen.engine.clock);
  }
}

function updateAccompaniment(now) {
  if (!engine || !accomp.notes.length) return;
  needAudio();
  let limit;
  // at the end of the range (loop off) play up to the end, so the pedal comes up there
  // (not when your hand has nothing to play here: then there is nothing to accompany)
  if (engine.done) limit = engine.steps && !engine.steps.length ? accomp.lastLimit : Math.max(accomp.lastLimit, engine.rangeEnd);
  else if (isPlay()) limit = engine.paused ? accomp.lastLimit : engine.clock;
  else limit = engine.waiting ? engine.step.tick - 1 : engine.clock; // wait mode: hold the other hand until you play
  accomp.update(limit, now, { tempoMap: piece.tempoMap, tempo: settings.tempo / 100, maxLag: piece.ppq / 4 });
}

function setAccomp(on) {
  settings.accomp = on;
  saveSettings();
  if (on) {
    sound.synth.ensure();
    needAudio();
  }
  accomp.setNotes(on ? accompNotes() : []);
  accomp.setPedal(accompPedal());
  // not while paused or during Listen (which has its own pedal): when the music moves on
  if (engine) accomp.seek(engine.clock, { quiet: true });
  syncControls();
}

function renderOutputs() {
  const sel = $('outputSelect');
  const outs = midi.outputs;
  sel.replaceChildren(new Option('Computer speakers', ''), ...outs.map((o) => new Option(o.name, o.id)));
  const cur = outs.find((o) => o.name === settings.outputName) || outs.find((o) => sameDevice(o.name, settings.outputName));
  sel.value = cur ? cur.id : '';
  const port = cur ? midi.outputPort(cur.id) : null;
  if (port && (!sound.midiOut || sound.midiOut.port !== port)) sound.setTarget(port);
  else if (!port && sound.midiOut) {
    sound.setTarget(null);
    toast(`${settings.outputName} is not available: sound goes to the computer speakers.`);
  }
}

async function setOutput(id) {
  const port = midi.outputPort(id);
  if (port) {
    try {
      await port.open();
    } catch (e) {
      toast(`Could not open ${port.name} (${e.name}). Another program may be using it: close it and choose it again.`, 7000);
      $('outputSelect').value = '';
      settings.outputName = null;
      saveSettings();
      sound.setTarget(null);
      return;
    }
  }
  settings.outputName = port ? port.name : null;
  saveSettings();
  stopSound();
  sound.setTarget(port);
  if (!port) sound.synth.ensure();
}

// ---------- Listen: hear a reference, then carry on practising ----------

/**
 * Play a passage through the chosen output (your piano or the speakers) and show it falling,
 * then return to practice exactly where you were.
 * what: 'phrase' (the current bar and the next), 'range' (the loop range) or 'piece'.
 * then: 'start' = start the play-along pass afterwards (hear-it-first flow).
 */
function startListen(what = settings.listenWhat, then = null) {
  if (!piece || !engine) return;
  if (listen) stopListen();
  stopTake();
  sound.synth.ensure();
  needAudio();
  const n = piece.bars.length;
  const at = engine.step ? engine.step.bar + 1 : piece.bars[barIndexAt(piece.bars, Math.max(engine.rangeStart, engine.clock))].number;
  const here = clamp(at, engine.options.fromBar, engine.options.toBar);
  let from, to;
  if (what === 'range') [from, to] = [engine.options.fromBar, engine.options.toBar];
  else if (what === 'piece') [from, to] = [1, n];
  else [from, to] = [here, Math.min(n, here + 1)];
  const hands = settings.listenMine ? handsSet() : new Set([RIGHT, LEFT]);
  const le = new PlayAlongEngine(piece, { score: false });
  le.configure({ hands, fromBar: from, toBar: to, loop: false, tempo: settings.tempo / 100, countIn: 0 });
  if (!le.expected.length) {
    toast(`Nothing to hear in ${from === to ? `bar ${from}` : `bars ${from}–${to}`}.`);
    return;
  }
  if (isPlay()) engine.pause();
  stopSound();
  // start just before the first note rather than on a silent bar
  le.clock = Math.max(le.rangeStart, le.expected[0].startTick - piece.ppq / 2);
  const player = new NotePlayer(sound);
  player.setNotes(le.expected);
  player.setPedal(pedalEventsIn(pedalInfo.events, le.rangeStart, le.rangeEnd));
  le.on('done', () => stopListen(true));
  le.start();
  hideMessage();
  listen = { engine: le, player, from, to, then };
  syncControls();
}

/** Stop listening and give the music back to you. */
function stopListen(finished = false) {
  if (!listen) return;
  const { then, player } = listen;
  listen = null;
  player.stop();
  sound.allOff();
  lastStatus = '';
  if (isPlay() && engine) {
    discardPass();
    engine.restart();
    // hear-first: the pass starts after listening (also when you stop the Listen early)
    if (then === 'start') startPass();
    else showMessage('Your turn', 'Press Space to play along.');
  } else {
    if (engine && engine.stepStartedAt != null) engine.stepStartedAt = performance.now(); // listening is not hesitating
    if (finished) toast('Your turn', 1800);
  }
  syncControls();
}

function drawListen(now) {
  const l = listen;
  const clock = l.engine.clock;
  const bar = piece.bars[barIndexAt(piece.bars, Math.max(0, clock))];
  const pxPerTick = (wfSize.h * 0.94) / (settings.lookahead * (bar.endTick - bar.startTick));
  const sounding = l.player.sounding;
  drawSheet(clock, new Map(l.engine.expected.filter((n) => n.startTick <= clock && n.endTick > clock).map((n) => [n.id, n.hand])));
  drawWaterfall(wfCtx, wfSize.w, wfSize.h, {
    piece,
    layout,
    clock,
    pxPerTick,
    hands: l.engine.options.hands,
    rangeStart: l.engine.rangeStart,
    rangeEnd: l.engine.rangeEnd,
    sounding: new Set(sounding.keys()),
    names: settings.names,
    loop: false,
    now,
    pedal: pedalView(),
  });
  drawKeyboard(kbCtx, layout, kbSize.w, kbSize.h, { targets: new Map(), good: new Set(), wrong: new Set(), held, flashes, sounding, preferFlats: piece.preferFlats, now, pedalLane: pedalKey(clock, l.player.sustained) });
}

// ---------- record what you play, export MIDI files ----------

const pedals = new Map(); // controller -> last value from the piano (to know a pedal held when Rec starts)

/** Events are stored in take time (ms from the take's zero), so a later re-alignment cannot move them. */
function record(ev) {
  if (!recording) return;
  if (recording.zeroMs == null) recording.zeroMs = ev.time; // free recording starts at your first key
  recording.events.push({ ...ev, time: ev.time - recording.zeroMs });
}

/**
 * Play-along: put the count-in of the pass that is starting on a bar line of the take, so the
 * bars line up in a DAW. After a pause or restart, the new section starts at the bar after the
 * last recorded note. Key presses are compensated for latency like in the scoring.
 */
function alignRecording() {
  if (!recording || !recording.aligned || !isPlay() || !engine) return;
  const sinceCountIn = engine.realSec(engine.rangeStart - engine.countInTicks, engine.clock);
  const countInMs = performance.now() - sinceCountIn * 1000 + (engine.latencyMs || 0);
  let offset = 0;
  if (recording.events.length) {
    const barMs = recording.numerator * (4 / recording.denominator) * (60000 / recording.bpm);
    offset = (Math.floor(recording.events[recording.events.length - 1].time / barMs) + 1) * barMs;
  }
  recording.zeroMs = countInMs - offset;
}

function toggleRecord() {
  if (!piece || !engine) return;
  if (recording) return stopRecording();
  const bar = piece.bars[engine.options.fromBar - 1];
  const aligned = isPlay();
  recording = {
    zeroMs: null,
    startMs: 0,
    recordedAt: Date.now(),
    initialCC: [64, 66, 67].filter((c) => (pedals.get(c) || 0) >= 64).map((c) => ({ controller: c, value: pedals.get(c) })),
    bpm: Math.round(piece.tempoMap.bpmAt(engine.rangeStart) * settings.tempo) / 100,
    numerator: bar.numerator,
    denominator: bar.denominator,
    title: `${piece.name} (recorded ${new Date().toLocaleString()})`,
    aligned,
    events: [],
  };
  if (aligned && !engine.paused) alignRecording();
  toast(aligned ? 'Recording. It starts with the count-in, so the bars line up in your DAW.' : 'Recording: play when you are ready.', 3000);
  syncControls();
}

function stopRecording() {
  const r = recording;
  recording = null;
  r.endMs = r.zeroMs == null ? 0 : performance.now() - r.zeroMs;
  if (!r.events.some((e) => e.type === 'on')) {
    toast('Nothing was recorded.');
  } else {
    take = r;
    const notes = r.events.filter((e) => e.type === 'on').length;
    toast(`Take ready: ${notes} notes, ${Math.round((r.endMs - r.startMs) / 1000)} s. ▶ Take plays it, ⤓ Take saves it.`);
  }
  syncControls();
}

let recShown = -1;
function updateRecButton(now) {
  const sec = recording.zeroMs == null ? 0 : Math.max(0, Math.floor((now - recording.zeroMs) / 1000));
  if (sec === recShown) return;
  recShown = sec;
  $('recBtn').textContent = `■ Stop rec ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

/** Play the take back on the Sound output: the piano plays exactly what you played. */
function playTake() {
  if (!take) return;
  stopListen();
  if (isPlay() && engine) engine.pause();
  stopSound();
  sound.synth.ensure();
  for (const c of take.initialCC || []) sound.cc(c.controller, c.value);
  takePlay = { t0: performance.now() - Math.max(0, take.events[0].time - take.startMs - 300), idx: 0, events: [...take.events].sort((a, b) => a.time - b.time) };
  syncControls();
}

function stopTake() {
  if (!takePlay) return;
  takePlay = null;
  sound.allOff();
  syncControls();
}

function updateTake(now) {
  if (!takePlay) return;
  const elapsed = now - takePlay.t0;
  const evs = takePlay.events;
  while (takePlay.idx < evs.length && evs[takePlay.idx].time - take.startMs <= elapsed) {
    const e = evs[takePlay.idx++];
    if (e.type === 'on') sound.noteOn(e.pitch, e.velocity, true); // exactly as played
    else if (e.type === 'off') sound.noteOff(e.pitch);
    else sound.cc(e.controller, e.value);
  }
  if (takePlay.idx >= evs.length && !takePlay.ending) {
    takePlay.ending = true; // let the last notes ring, then stop
    const tp = takePlay;
    setTimeout(() => takePlay === tp && stopTake(), 1500);
  }
}

function download(bytes, name) {
  const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function saveTake() {
  if (!take) return;
  const d = new Date(take.recordedAt);
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  download(exportRecording(take, piece ? piece.ppq : 480), `${safeFileName(piece ? piece.name : 'piano')}-take-${stamp}.mid`);
}

function saveBars() {
  if (!piece || !engine) return;
  const { fromBar, toBar } = engine.options;
  download(exportBars(piece, { fromBar, toBar, pedal: pedalInfo.events }), `${safeFileName(piece.name)}-bars-${fromBar}-${toBar}.mid`);
  toast(`Saved bars ${fromBar}–${toBar} (both hands) as a MIDI file.`, 3000);
}

function testSound() {
  sound.synth.ensure();
  if (sound.midiOut) sound.midiOut.error = '';
  [60, 64, 67, 72].forEach((p, i) => {
    setTimeout(() => sound.noteOn(p, 80), i * 180);
    setTimeout(() => sound.noteOff(p), i * 180 + 700);
  });
  setTimeout(() => {
    if (sound.midiOut && sound.midiOut.error) toast(`Could not send to the piano: ${sound.midiOut.error}`);
    else if (!sound.midiOut && !sound.audioReady) toast('No sound yet: click the page once, then Test again.');
  }, 4 * 180 + 800);
}

// metronome: clicks scheduled slightly ahead on the audio clock so they land exactly on the beat
// (not on the next animation frame). Always on during the count-in.
const beatsScheduled = new Set();
const LOOKAHEAD = 0.12; // seconds

/** Audio output delay plus about one frame of display delay, in ms (subtracted from key presses). */
function latencyMs() {
  const ctx = sound.synth.ctx;
  const audio = ctx ? (ctx.baseLatency || 0) + (ctx.outputLatency || 0) : 0;
  return Math.min(80, Math.round(audio * 1000 + 12));
}

/** The next beat at or after `tick` in play-along: { tick, accent, key }. */
function nextBeat(tick) {
  const e = engine;
  const first = piece.bars[e.options.fromBar - 1];
  if (tick < e.rangeStart) {
    const base = e.rangeStart - e.countInTicks;
    const k = Math.max(0, Math.ceil((tick - base) / first.beatTicks - 1e-6));
    const t = base + k * first.beatTicks;
    if (t < e.rangeStart) return { tick: t, accent: k === 0, key: `${e.loopCount}:c${k}`, countIn: true };
    return { tick: e.rangeStart, accent: true, key: `${e.loopCount}:${e.rangeStart}`, countIn: false };
  }
  if (tick >= e.rangeEnd) return null;
  const bar = piece.bars[barIndexAt(piece.bars, tick)];
  const k = Math.ceil((tick - bar.startTick) / bar.beatTicks - 1e-6);
  let t = bar.startTick + k * bar.beatTicks;
  let accent = k === 0;
  if (t >= bar.endTick) (t = bar.endTick), (accent = true);
  if (t >= e.rangeEnd) {
    // the loop point is beat 1 of the next count-in
    if (!e.options.loop) return null;
    return { tick: t, accent: true, key: `${e.loopCount + 1}:c0`, countIn: true };
  }
  return { tick: t, accent, key: `${e.loopCount}:${t}`, countIn: false };
}

function metronome(from = engine && engine.clock) {
  if (!isPlay() || !engine || engine.paused || engine.done || listen) {
    beatsScheduled.clear();
    return;
  }
  const b = nextBeat(Math.min(from, engine.clock));
  if (!b || beatsScheduled.has(b.key)) return;
  if (!b.countIn && !settings.metronome) return;
  const inSec = (b.tick - engine.clock) / engine.tps();
  if (inSec > LOOKAHEAD) return;
  beatsScheduled.add(b.key);
  if (beatsScheduled.size > 64) beatsScheduled.delete(beatsScheduled.values().next().value);
  sound.clickAt(Math.max(0, inSec), b.accent);
}

// ---------- drawing ----------

let lastFrame = performance.now();
/** Advance everything that plays or scores. Runs from the animation frame, or from a worker clock in the background. */
function tick(now, maxDt = 0.1) {
  const dt = Math.min(maxDt, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (listen) {
    const l = listen;
    l.engine.update(dt, now);
    l.player.update(l.engine.clock, now, { tempoMap: piece.tempoMap, tempo: settings.tempo / 100, maxLag: piece.ppq / 4 });
    if (listen) updateStripCursor(piece.bars[barIndexAt(piece.bars, Math.max(0, l.engine.clock))].number);
  } else if (engine) {
    const before = engine.clock;
    engine.update(dt, now);
    snapOffset *= Math.exp(-dt * 12);
    if (snapOffset < 1) snapOffset = 0;
    metronome(before);
    updateAccompaniment(now);
    flushPlayedBars();
    updateStripCursor(piece.bars[barIndexAt(piece.bars, Math.max(0, engine.clock - snapOffset))].number);
  }
  updateTake(now);
}

function frame(now) {
  tick(now);
  if (recording) updateRecButton(now);
  draw(now);
  updateStatus();
  requestAnimationFrame(frame);
}

function noteStateFn() {
  if (isPlay()) {
    const results = engine.results;
    return (n) => {
      const r = results.get(n.id);
      return r ? r.kind : null;
    };
  }
  const step = engine.step;
  const doneBefore = step ? step.tick : engine.rangeEnd;
  const stepIds = new Set(step ? step.notes.map((n) => n.id) : []);
  return (n) => (stepIds.has(n.id) ? 'current' : n.startTick < doneBefore ? 'done' : null);
}

function draw(now) {
  if (!piece || !engine) {
    drawKeyboard(kbCtx, layout, kbSize.w, kbSize.h, { targets: new Map(), good: new Set(), wrong: new Set(), held, flashes, now });
    return;
  }
  if (listen) return drawListen(now);
  const clock = engine.clock - snapOffset;
  const bar = piece.bars[barIndexAt(piece.bars, Math.max(0, clock))];
  const barTicks = bar.endTick - bar.startTick;
  const pxPerTick = (wfSize.h * 0.94) / (settings.lookahead * barTicks);
  feedback = feedback.filter((f) => now - f.t < 900);
  drawWaterfall(wfCtx, wfSize.w, wfSize.h, {
    piece,
    layout,
    clock,
    pxPerTick,
    hands: handsSet(),
    rangeStart: engine.rangeStart,
    rangeEnd: engine.rangeEnd,
    noteState: noteStateFn(),
    names: settings.names,
    loop: settings.loop,
    feedback,
    now,
    pedal: pedalView(),
  });

  let targets, good, wrong;
  const due = isPlay() ? engine.dueNotes() : engine.step ? engine.step.notes : [];
  drawSheet(clock, new Map(due.map((n) => [n.id, n.hand])));
  if (isPlay()) {
    targets = new Map(due.map((n) => [n.pitch, n.hand]));
    good = new Set([...goodFlashes].filter(([, t]) => now - t < 220).map(([p]) => p));
    wrong = new Set([...flashes].filter(([p, t]) => now - t < 220 && held.has(p)).map(([p]) => p));
  } else {
    const step = engine.step;
    targets = step ? step.handOf : new Map();
    good = engine.fresh;
    wrong = engine.wrongHeld;
  }
  drawKeyboard(kbCtx, layout, kbSize.w, kbSize.h, { targets, good, wrong, held, flashes, sounding: accomp.sounding, preferFlats: piece.preferFlats, now, pedalLane: pedalKey(engine.step ? engine.step.tick : clock, accomp.sustained) });
}

let lastStatus = '';
function updateStatus() {
  if (!engine) return;
  if (listen) {
    const barNo = piece.bars[barIndexAt(piece.bars, Math.max(0, listen.engine.clock))].number;
    const ped = listen.player.sustained;
    const key = 'listen|' + barNo + '|' + ped;
    if (key === lastStatus) return;
    lastStatus = key;
    $('barNow').textContent = barNo;
    const range = listen.from === listen.to ? `bar ${listen.from}` : `bars ${listen.from}–${listen.to}`;
    $('nextNotes').innerHTML = `♪ Listening to ${range}${ped ? ' <span class="ped">Ped.</span>' : ''} <span class="muted">· ${sound.target === 'midi' ? 'on your piano' : 'on the speakers'} · Space or Esc to stop</span>`;
    $('progress').textContent = 'then it is your turn';
    return;
  }
  const clock = Math.max(0, engine.clock - snapOffset);
  const barNo = piece.bars[barIndexAt(piece.bars, clock)].number;
  let next = '';
  let progress = '';
  if (isPlay()) {
    const s = engine.stats;
    if (engine.paused && !engine.done) next = '<span class="muted">Paused · Space to start</span>';
    else if (engine.countingIn) {
      const bar = piece.bars[engine.options.fromBar - 1];
      const left = Math.ceil((engine.rangeStart - engine.clock) / bar.beatTicks);
      next = `<span class="muted">Count-in</span> ${left}`;
    } else {
      const acc = engine.accuracy;
      next = `<span class="good">${s.ontime} on time</span> <span class="muted">·</span> ${s.early} early <span class="muted">·</span> ${s.late} late <span class="muted">·</span> ${s.missed} missed <span class="muted">·</span> <span class="${s.wrong ? 'bad' : ''}">${s.wrong} wrong</span>`;
      if (acc != null) next += ` <span class="muted">·</span> <b>${Math.round(acc * 100)}%</b>`;
    }
    progress = `${s.total} notes in range${settings.loop ? ` · pass ${engine.loopCount + 1}` : ''}`;
    if (accomp.sustained) next += ' <span class="ped">Ped.</span>';
  } else {
    const step = engine.step;
    if (step) {
      const parts = [];
      for (const [hand, cls, label] of [[RIGHT, 'r', 'RH'], [LEFT, 'l', 'LH']]) {
        const ps = [...step.handOf].filter(([, h]) => h === hand || h === 'B').map(([p]) => p).sort((a, b) => a - b);
        if (!ps.length) continue;
        const names = ps.map((p) => `<span class="${engine.fresh.has(p) ? 'good' : cls}">${noteName(p, piece.preferFlats)}</span>`).join(' ');
        parts.push(`<span class="muted">${label}</span> ${names}`);
      }
      next = parts.join('<span class="muted"> · </span>');
      if (engine.waiting && engine.wrongHeld.size && settings.strict) next += ' <span class="muted">(release the red key)</span>';
    } else if (engine.steps.length) {
      next = settings.loop ? '<span class="muted">Range done, looping…</span>' : '<span class="muted">Range done</span>';
    }
    if (accomp.sustained) next += ' <span class="ped">Ped.</span>';
    const s = engine.stats;
    progress = engine.steps.length
      ? `Note ${Math.min(engine.index + 1, engine.steps.length)} of ${engine.steps.length} · wrong keys ${s.wrong}${s.skipped ? ` · skipped ${s.skipped}` : ''}${settings.loop ? ` · loop ${engine.loopCount + 1}` : ''}`
      : '';
  }
  const key = barNo + '|' + next + '|' + progress;
  if (key === lastStatus) return;
  lastStatus = key;
  $('barNow').textContent = barNo;
  $('nextNotes').innerHTML = next || '&nbsp;';
  $('progress').textContent = progress;
}

function showMessage(title, detail = '') {
  const m = $('message');
  m.innerHTML = '';
  m.append(title);
  if (detail) {
    const s = document.createElement('small');
    s.textContent = detail;
    m.append(s);
  }
  m.hidden = false;
}

function hideMessage() {
  $('message').hidden = true;
}

let toastTimer = null;
function toast(text, ms = 5000) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

// ---------- controls ----------

function syncControls() {
  for (const b of document.querySelectorAll('[data-hands]')) b.setAttribute('aria-pressed', String(b.dataset.hands === settings.hands));
  for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
  $('tempo').value = settings.tempo;
  const bpm = piece ? Math.round((piece.tempoMap.mainBpm(piece.endTick) * settings.tempo) / 100) : null;
  $('tempoLabel').textContent = `${settings.tempo}%` + (bpm ? ` · ${bpm} BPM` : '');
  $('loopChk').checked = settings.loop;
  $('strictChk').checked = settings.strict;
  $('namesChk').checked = settings.names;
  $('fitChk').checked = settings.fit;
  $('metroChk').checked = settings.metronome;
  $('accompChk').checked = settings.accomp;
  $('listenWhat').value = settings.listenWhat;
  $('listenMineChk').checked = settings.listenMine;
  $('echoChk').checked = settings.echo;
  $('listenBtn').textContent = listen ? '■ Stop' : '♪ Listen';
  $('playTakeBtn').disabled = !take;
  $('saveTakeBtn').disabled = !take;
  $('playTakeBtn').textContent = takePlay ? '■ Stop take' : '▶ Take';
  if (!recording) $('recBtn').textContent = '● Rec';
  $('recBtn').classList.toggle('on', !!recording);
  $('volume').value = settings.volume;
  $('accompLabel').hidden = settings.hands === 'RL';
  $('lookahead').value = settings.lookahead;
  $('sheetChk').checked = settings.sheet;
  $('sheetPanel').hidden = !settings.sheet || !sheet.available;
  const play = isPlay();
  $('playBtn').hidden = !play;
  $('playBtn').textContent = engine && play && !engine.paused ? '❚❚ Pause' : '▶ Start';
  $('backBtn').hidden = play;
  $('skipBtn').hidden = play;
  $('strictLabel').hidden = play;
}

function setHands(h) {
  settings.hands = h;
  saveSettings();
  configure();
}

function setMode(m) {
  if (settings.mode === m) return;
  settings.mode = m;
  saveSettings();
  makeEngine();
}

function setTempo(pct) {
  settings.tempo = clamp(pct, 30, 100);
  saveSettings();
  if (engine) engine.setTempo(settings.tempo / 100);
  syncControls();
}

for (const b of document.querySelectorAll('[data-hands]')) b.addEventListener('click', () => setHands(b.dataset.hands));
for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => setMode(b.dataset.mode));
$('fromBar').addEventListener('change', configure);
$('toBar').addEventListener('change', configure);
$('allBarsBtn').addEventListener('click', () => {
  if (!piece) return;
  $('fromBar').value = 1;
  $('toBar').value = piece.bars.length;
  configure();
});
$('loopChk').addEventListener('change', (e) => {
  settings.loop = e.target.checked;
  saveSettings();
  if (engine) {
    engine.setLoop(settings.loop);
    if (settings.loop && !isPlay()) hideMessage();
  }
});
$('tempo').addEventListener('input', (e) => setTempo(Number(e.target.value)));
$('lookahead').addEventListener('input', (e) => {
  settings.lookahead = Number(e.target.value);
  saveSettings();
});
$('fitChk').addEventListener('change', (e) => {
  settings.fit = e.target.checked;
  saveSettings();
  applyKeyRange();
});
$('strictChk').addEventListener('change', (e) => {
  settings.strict = e.target.checked;
  saveSettings();
  if (engine && !isPlay()) engine.options.strict = settings.strict;
});
$('namesChk').addEventListener('change', (e) => {
  settings.names = e.target.checked;
  saveSettings();
});
$('sheetChk').addEventListener('change', (e) => {
  settings.sheet = e.target.checked;
  saveSettings();
  syncControls();
  resize();
});
$('pdfBtn').addEventListener('click', openPdf);
$('metroChk').addEventListener('change', (e) => {
  settings.metronome = e.target.checked;
  saveSettings();
  if (settings.metronome) sound.synth.ensure();
});
$('playBtn').addEventListener('click', togglePlay);
$('accompChk').addEventListener('change', (e) => setAccomp(e.target.checked));
$('pedalSelect').addEventListener('change', (e) => setPedalMode(e.target.value));
$('recBtn').addEventListener('click', toggleRecord);
$('playTakeBtn').addEventListener('click', () => (takePlay ? stopTake() : playTake()));
$('saveTakeBtn').addEventListener('click', saveTake);
$('exportBarsBtn').addEventListener('click', saveBars);
$('listenBtn').addEventListener('click', () => (listen ? stopListen() : startListen()));
$('listenWhat').addEventListener('change', (e) => {
  settings.listenWhat = e.target.value;
  saveSettings();
});
$('listenMineChk').addEventListener('change', (e) => {
  settings.listenMine = e.target.checked;
  saveSettings();
});
$('echoChk').addEventListener('change', (e) => {
  settings.echo = e.target.checked;
  saveSettings();
  if (settings.echo) sound.synth.ensure();
});
$('outputSelect').addEventListener('change', (e) => setOutput(e.target.value));
$('testSoundBtn').addEventListener('click', testSound);
$('volume').addEventListener('input', (e) => {
  settings.volume = Number(e.target.value);
  saveSettings();
  sound.setVolume(settings.volume / 100);
});
// Chrome starts audio only after a click or key press on the page (piano keys do not count)
const UNLOCK = ['pointerdown', 'pointerup', 'click', 'keydown'];
function unlockAudio() {
  sound.synth.ensure();
  if (sound.audioReady) for (const t of UNLOCK) window.removeEventListener(t, unlockAudio);
}
for (const t of UNLOCK) window.addEventListener(t, unlockAudio);
// release everything on the piano when the tab is hidden or closed (the loop stops then)
// Background tabs get no animation frames and slow timers; a worker keeps the clock going.
// It ticks fast only while something plays, and slowly (to notice a new note) otherwise.
let ticker = null;
function busyInBackground() {
  return !!(listen || takePlay || (engine && isPlay() && !engine.paused && !engine.done) || (engine && !isPlay() && accomp.notes.length));
}
function backgroundTick() {
  tick(performance.now(), 0.25);
  if (ticker) ticker.rate(busyInBackground() ? 12 : 200);
}
function startIntervalTicker() {
  let id = null, ms = 0;
  ticker = {
    rate(r) {
      if (r === ms) return;
      ms = r;
      clearInterval(id);
      id = setInterval(backgroundTick, r);
    },
    stop: () => clearInterval(id),
  };
  ticker.rate(12);
}
function startTicker() {
  if (ticker) return;
  try {
    const src = 'let t; onmessage = (e) => { clearInterval(t); t = setInterval(() => postMessage(0), e.data); };';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    let ms = 0;
    w.onmessage = backgroundTick;
    w.onerror = () => {
      w.terminate();
      ticker = null;
      startIntervalTicker();
    };
    ticker = {
      rate(r) {
        if (r !== ms) w.postMessage((ms = r));
      },
      stop: () => w.terminate(),
    };
    ticker.rate(12);
  } catch {
    startIntervalTicker();
  }
}
function stopTicker() {
  if (ticker) ticker.stop();
  ticker = null;
}

/** Stop everything that plays: used when the window is hidden (setting off) or frozen by the browser. */
function stopAllPlayback() {
  stopListen();
  stopTake();
  if (isPlay() && engine && !engine.paused) {
    engine.pause();
    syncControls();
  }
  stopSound();
}

if (document.addEventListener) {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') {
      stopTicker();
      return;
    }
    if (settings.background) return startTicker(); // keep playing (Settings > Playback)
    stopAllPlayback();
  });
  // Chrome can freeze a hidden tab (Energy Saver): stop cleanly so no note stays on at the piano
  document.addEventListener('freeze', () => {
    stopTicker();
    stopAllPlayback();
  });
}
window.addEventListener('pagehide', () => sound.allOff(true));
$('restartBtn').addEventListener('click', restart);
$('backBtn').addEventListener('click', () => {
  if (!engine || isPlay()) return;
  discardPass();
  engine.back();
  snapOffset = 0;
  hideMessage();
});
$('skipBtn').addEventListener('click', () => engine && !isPlay() && engine.skip());

function restart() {
  if (!engine) return;
  stopListen();
  stopTake();
  stopSound();
  discardPass();
  engine.loopCount = 0;
  engine.restart();
  snapOffset = 0;
  feedback = [];
  if (isPlay()) {
    engine.pause();
    showMessage('Play-along', 'Press Space or Start. One bar of clicks counts you in.');
  } else if (engine.steps.length) {
    hideMessage();
    if (settings.echo) startListen('range');
  }
  syncControls();
}

window.addEventListener('keydown', (e) => {
  const t = e.target;
  const k = e.key;
  if (e.ctrlKey || e.metaKey || e.altKey || t.closest('dialog')) return;
  if (t.matches('input[type="number"], input[type="text"], select, textarea')) return;
  if (t.matches('input[type="range"]') && k.startsWith('Arrow')) return;
  if (k === ' ' && e.repeat) return e.preventDefault(); // holding Space must not toggle over and over
  if (k === ' ' && t.matches('button')) t.blur(); // Space is the transport, not "click the focused button"
  if (k === 'r' || k === 'R') restart();
  else if (k === ' ') {
    if (listen) stopListen(); // Space always stops a Listen
    else if (isPlay()) togglePlay(); // play-along: start / pause
    else startListen(); // wait mode: hear this phrase, then carry on
  }
  else if (k === 'h' || k === 'H') listen ? stopListen() : startListen();
  else if (k === 'Escape' && listen) stopListen();
  else if (k === 'ArrowLeft') $('backBtn').click();
  else if (k === 'ArrowRight') $('skipBtn').click();
  else if (k === '1') setHands('R');
  else if (k === '2') setHands('L');
  else if (k === '3') setHands('RL');
  else if (k === 'w' || k === 'W') setMode('wait');
  else if (k === 'p' || k === 'P') setMode('play');
  else if (k === 'l' || k === 'L') $('loopChk').click();
  else if (k === 'm' || k === 'M') $('metroChk').click();
  else if (k === '[' || k === '-') setTempo(settings.tempo - 5);
  else if (k === ']' || k === '+' || k === '=') setTempo(settings.tempo + 5);
  else return;
  e.preventDefault();
});

// bar strip: click a bar to loop it, drag across bars to loop several
$('barStrip').addEventListener('pointerdown', (e) => {
  if (!piece || e.button > 0) return;
  const b = stripBarAt(e.clientX);
  stripDrag = { from: b, to: b };
  if ($('barStrip').setPointerCapture) $('barStrip').setPointerCapture(e.pointerId);
  renderBarStrip();
});
$('barStrip').addEventListener('pointermove', (e) => {
  if (!stripDrag) return;
  const b = stripBarAt(e.clientX);
  if (b !== stripDrag.to) {
    stripDrag.to = b;
    renderBarStrip();
  }
});
const endStripDrag = () => {
  if (!stripDrag) return;
  const { from, to } = stripDrag;
  stripDrag = null;
  setRange(from, to, true);
};
$('barStrip').addEventListener('pointerup', endStripDrag);
$('barStrip').addEventListener('pointercancel', () => {
  stripDrag = null;
  renderBarStrip();
});
$('resetStats').addEventListener('click', () => {
  if (!entry || !confirm(`Reset the practice stats for "${entry.name}"? This cannot be undone.`)) return;
  tracker = new PassTracker(EMPTY());
  saveStats();
});

// after choosing in a dropdown or number box, give the keys back to the shortcuts
window.addEventListener('change', (e) => {
  if (e.target && e.target.matches && e.target.matches('select, input[type="number"]')) e.target.blur();
});

// piece picker, open, drop
$('pieceSelect').addEventListener('change', (e) => {
  const item = library.find((p) => p.id === e.target.value);
  if (item) openEntry(item);
});
$('openBtn').addEventListener('click', () => $('fileInput').click());
$('fileInput').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (f) importFile(f);
  e.target.value = '';
});
let dragDepth = 0;
window.addEventListener('dragenter', (e) => {
  if (![...e.dataTransfer.types].includes('Files')) return;
  dragDepth++;
  $('dropHint').hidden = false;
});
window.addEventListener('dragleave', () => {
  if (--dragDepth <= 0) (dragDepth = 0), ($('dropHint').hidden = true);
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('dropHint').hidden = true;
  const f = e.dataTransfer.files[0];
  if (f) importFile(f);
});

// on-screen keys: click to test without a piano
let mouseNote = null;
kbCanvas.addEventListener('pointerdown', (e) => {
  const r = kbCanvas.getBoundingClientRect();
  const p = layout.hit(e.clientX - r.left, e.clientY - r.top - 6, r.height - 6);
  if (p == null) return;
  kbCanvas.setPointerCapture(e.pointerId);
  mouseNote = p;
  noteOn(p);
});
kbCanvas.addEventListener('pointermove', (e) => {
  if (mouseNote == null) return;
  const r = kbCanvas.getBoundingClientRect();
  const p = layout.hit(e.clientX - r.left, e.clientY - r.top - 6, r.height - 6);
  if (p != null && p !== mouseNote) {
    noteOff(mouseNote);
    mouseNote = p;
    noteOn(p);
  }
});
const mouseUp = () => {
  if (mouseNote != null) noteOff(mouseNote);
  mouseNote = null;
};
kbCanvas.addEventListener('pointerup', mouseUp);
kbCanvas.addEventListener('pointercancel', mouseUp);

// ---------- hands dialog ----------

const HAND_LABELS = { [RIGHT]: 'Right hand', [LEFT]: 'Left hand', [SPLIT]: 'Split by pitch', [OFF]: 'Ignore' };

$('partsBtn').addEventListener('click', () => {
  if (!piece) return;
  const body = $('partsBody');
  body.innerHTML = '';
  for (const part of piece.parts) {
    const tr = document.createElement('tr');
    const sel = document.createElement('select');
    sel.dataset.part = part.id;
    for (const [v, label] of Object.entries(HAND_LABELS)) sel.append(new Option(label, v));
    sel.value = piece.handMap[part.id];
    sel.addEventListener('change', updateSplitRow);
    tr.innerHTML = `<td></td><td>${part.count}</td><td>${noteName(part.min, piece.preferFlats)}–${noteName(part.max, piece.preferFlats)}</td><td></td>`;
    tr.cells[0].textContent = part.label + (part.drums ? ' (drums)' : '');
    tr.cells[3].append(sel);
    body.append(tr);
  }
  const split = $('splitSelect');
  split.innerHTML = '';
  for (let p = 36; p <= 84; p++) split.append(new Option(noteName(p, piece.preferFlats) + (p === 60 ? ' (middle C)' : ''), p));
  split.value = piece.splitPitch;
  $('importedRow').hidden = entry.source !== 'imported';
  updateSplitRow();
  $('partsDialog').showModal();
});

function updateSplitRow() {
  const anySplit = [...$('partsBody').querySelectorAll('select')].some((s) => s.value === SPLIT);
  $('splitRow').hidden = !anySplit;
}

$('partsApply').addEventListener('click', () => {
  const map = {};
  for (const s of $('partsBody').querySelectorAll('select')) map[s.dataset.part] = s.value;
  pieceCfg.handMap = map;
  pieceCfg.splitPitch = Number($('splitSelect').value);
  savePieceCfg();
  $('partsDialog').close();
  setPiece(entry, bytes);
});

$('forgetBtn').addEventListener('click', async () => {
  removeImported(entry.name);
  store.set('pp.piece.' + entry.id, {});
  store.set('pp.stats.' + entry.id, EMPTY());
  $('partsDialog').close();
  await refreshLibrary();
  if (library.length) openEntry(library[0]);
});

// ---------- MIDI ----------

const STATUS_TEXT = {
  idle: ['Starting MIDI…', 'wait'],
  requesting: ['Waiting for MIDI permission…', 'wait'],
  unsupported: ['No Web MIDI: use Chrome', 'bad'],
  insecure: ['Open via http://localhost', 'bad'],
  denied: ['MIDI blocked: see Help', 'bad'],
  'no-devices': ['No MIDI device found', 'bad'],
  disconnected: ['Piano disconnected', 'bad'],
  busy: ['Port in use: see Help', 'bad'],
  connected: ['Connected', 'ok'],
};

const HELP_TEXT = {
  idle: 'Starting…',
  requesting: 'Chrome should be asking for permission to use MIDI devices. Click Allow.',
  unsupported: 'This browser has no Web MIDI. Open the app in Chrome or Edge.',
  insecure: 'Web MIDI only works on https or http://localhost. Use the online app, or start the server (npm start) and open http://localhost:8765.',
  denied: 'MIDI permission was refused. Allow it in site settings (icon left of the address bar), then reload the page.',
  'no-devices': 'Chrome has MIDI access but sees no input devices. Check the cable, that the piano is on, and the steps below.',
  disconnected: 'The piano was connected but has gone away. Check the cable and power; it reconnects automatically.',
  busy: 'Chrome sees the piano but could not open it. Another program probably has the port: close it and click Retry.',
  connected: 'Connected. Press a key on the piano: it should appear below and light up on screen.',
};

function renderMidiStatus() {
  const [text, cls] = STATUS_TEXT[midi.status] || [midi.status, 'wait'];
  const pill = $('midiStatus');
  pill.textContent = midi.status === 'connected' ? `Connected: ${midi.selectedName}` : midi.status === 'disconnected' && midi.preferredName ? `Disconnected: ${midi.preferredName}` : text;
  pill.className = 'pill ' + cls;
  $('retryBtn').hidden = midi.status === 'connected';
  $('helpStatus').textContent = (HELP_TEXT[midi.status] || '') + (midi.error ? `\n${midi.error}` : '') +
    (keys.lastDuplicate && performance.now() - keys.lastDuplicate < 60000 ? '\nYour piano sends each key twice (on two channels): a Dual / Layer voice is on. Piano Practice counts each key once.' : '');
  renderDevices();
}

function renderDevices() {
  const sel = $('deviceSelect');
  const inputs = midi.inputs.filter((i) => i.state === 'connected');
  sel.innerHTML = '';
  if (!inputs.length) sel.append(new Option('No inputs', ''));
  for (const i of inputs) sel.append(new Option(i.name, i.id));
  if (inputs.length > 1) sel.append(new Option('All inputs', MidiInput.ALL));
  if (midi.selectedId) sel.value = midi.selectedId;
  sel.disabled = !inputs.length;
  $('deviceList').textContent = midi.access
    ? midi.inputs.map((i) => `${i.name}${i.manufacturer ? ` (${i.manufacturer})` : ''}  state=${i.state} port=${i.connection}`).join('\n') || 'No MIDI inputs visible to Chrome.'
    : 'No MIDI access yet.';
}

midi.on('status', () => {
  renderMidiStatus();
  renderOutputs();
});
midi.on('devices', () => {
  renderDevices();
  renderOutputs();
});
midi.on('selected', ({ id, name }) => {
  settings.device = id === MidiInput.ALL ? null : name;
  saveSettings();
});
midi.on('noteon', ({ pitch, time, velocity, channel }) => noteOn(pitch, time, velocity, channel));
midi.on('cc', ({ controller, value, time }) => {
  if (![64, 66, 67].includes(controller)) return; // sustain, sostenuto, soft
  if (sound.isCcEcho(controller, value, time)) return; // the piano repeating a pedal change we sent
  if (controller === 64) footPedal = value >= 64;
  pedals.set(controller, value);
  record({ time, type: 'cc', controller, value });
});
midi.on('noteoff', ({ pitch, time, channel }) => noteOff(pitch, time, channel));
midi.on('alloff', () => {
  footPedal = false;
  allOff();
});
midi.on('message', () => {
  if ($('helpDialog').open) $('monitorLog').textContent = midi.monitor.join('\n');
});

$('deviceSelect').addEventListener('change', (e) => {
  if (e.target.value) midi.select(e.target.value);
});
$('retryBtn').addEventListener('click', () => midi.retry());
$('helpRetry').addEventListener('click', () => midi.retry());
$('helpBtn').addEventListener('click', () => {
  $('monitorLog').textContent = midi.monitor.length ? midi.monitor.join('\n') : 'Nothing received yet.';
  renderMidiStatus();
  $('helpDialog').showModal();
});

// ---------- settings ----------

let installEvent = null; // Chrome's install offer, kept for the Settings button (installing is optional)
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  renderInstall();
});
/** The offline copy (service worker) is for the installed app only: a normal tab never gets one. */
function registerOffline() {
  if ('serviceWorker' in navigator && globalThis.isSecureContext && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

window.addEventListener('appinstalled', () => {
  registerOffline();
  installEvent = null;
  renderInstall();
  toast('Piano Practice is installed: open it from the Start menu or the desktop icon.');
});

function isStandalone() {
  return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}

function renderInstall() {
  const btn = $('installBtn');
  const note = $('installNote');
  btn.hidden = !installEvent || isStandalone();
  if (isStandalone()) note.textContent = 'You are using the installed app.';
  else if (installEvent) note.textContent = 'Its own window, with an icon on the desktop and in the Start menu.';
  else note.textContent = 'In Chrome or Edge, use the install icon at the right of the address bar.';
}

$('installBtn').addEventListener('click', async () => {
  if (!installEvent) return;
  installEvent.prompt();
  try {
    await installEvent.userChoice;
  } catch {
    // the person closed the prompt
  }
  installEvent = null;
  renderInstall();
});

const safeHref = (u, ...schemes) => {
  try {
    const x = new URL(u);
    return schemes.includes(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
};

let about = null;
async function loadAbout() {
  try {
    const res = await fetch('brand/about.json', { cache: 'no-cache' });
    about = res.ok ? await res.json() : {};
  } catch {
    about = {};
  }
}

function renderAbout() {
  const a = about || {};
  $('aboutName').textContent = a.name || 'Piano Practice';
  $('aboutRole').textContent = [a.role, 'Piano Practice'].filter(Boolean).join(' · ');
  if (a.bio) $('aboutBio').textContent = a.bio;
  const repo = (safeHref(a.repo, 'https:') || 'https://github.com/izored/piano-practice').replace(/\/+$/, '');
  const link = (label, href, cls = 'small') => {
    if (!href) return null;
    const el = document.createElement('a');
    el.className = 'btn ' + cls;
    el.href = href;
    el.textContent = label;
    if (!href.startsWith('mailto:')) (el.target = '_blank'), (el.rel = 'noopener noreferrer');
    return el;
  };
  $('appHowTo').href = repo + '/blob/main/docs/GUIDE.md#use-it-as-an-app-optional';
  const site = safeHref(a.website, 'https:');
  $('aboutLinks').replaceChildren(...[site && link(new URL(site).host, site), link('GitHub', repo)].filter(Boolean));
  $('aboutActions').replaceChildren(...[
    link('★ Star on GitHub', repo, 'small primary'),
    link('Send feedback', safeHref(a.feedback, 'https:', 'mailto:')),
    link('Report a problem', repo + '/issues/new'),
    link('Sponsor', safeHref(a.sponsor, 'https:')),
    link('Buy me a coffee', safeHref(a.coffee, 'https:')),
  ].filter(Boolean));
  const lic = document.createElement('a');
  lic.href = repo + '/blob/main/LICENSE';
  lic.target = '_blank';
  lic.rel = 'noopener noreferrer';
  lic.textContent = 'Licence: ' + (a.license || 'GPL-3.0-or-later');
  const news = document.createElement('a');
  news.href = '#';
  news.textContent = "What's new";
  news.addEventListener('click', (e) => {
    e.preventDefault();
    $('settingsDialog').close();
    openGuide('news');
  });
  $('aboutVersion').replaceChildren('Version ' + VERSION + ' · ', lic, ' · ', news);
}

async function openSettings() {
  $('bgPlayChk').checked = settings.background;
  renderInstall();
  if (!about) await loadAbout();
  renderAbout();
  if (!$('settingsDialog').open) $('settingsDialog').showModal();
}

$('settingsBtn').addEventListener('click', openSettings);
$('bgPlayChk').addEventListener('change', (e) => {
  settings.background = e.target.checked;
  saveSettings();
});
$('helpFaqLink').addEventListener('click', (e) => {
  e.preventDefault();
  $('helpDialog').close();
  openGuide('guide', 'piano-and-midi-faq');
});

// ---------- built-in documentation: the guide and the changelog ----------

const DOCS = { guide: ['docs/GUIDE.md', 'docs/'], news: ['CHANGELOG.md', ''] };

async function openGuide(tab = 'guide', anchor = null) {
  const [url, base] = DOCS[tab];
  for (const b of document.querySelectorAll('[data-doc]')) b.setAttribute('aria-pressed', String(b.dataset.doc === tab));
  const body = $('guideBody');
  body.textContent = 'Loading…';
  if (!$('guideDialog').open) $('guideDialog').showModal();
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    body.innerHTML = renderMarkdown(await res.text(), base);
  } catch {
    body.innerHTML = `<p>Could not load ${url}. It is also on <a href="https://github.com/izored/piano-practice" target="_blank" rel="noopener">GitHub</a>.</p>`;
  }
  body.scrollTop = 0;
  if (anchor && body.querySelector) {
    const target = body.querySelector('#' + anchor);
    if (target && target.scrollIntoView) target.scrollIntoView();
  }
  if (tab === 'news') {
    settings.seenVersion = VERSION;
    saveSettings();
    $('versionBtn').classList.remove('new');
  }
}

$('guideBtn').addEventListener('click', () => openGuide('guide'));
$('versionBtn').addEventListener('click', () => openGuide('news'));
for (const b of document.querySelectorAll('[data-doc]')) b.addEventListener('click', () => openGuide(b.dataset.doc));
$('guideBody').addEventListener('click', (e) => {
  // links to the other document open it in place
  const a = e.target.closest && e.target.closest('a');
  if (!a) return;
  const href = a.getAttribute('href') || '';
  if (/CHANGELOG\.md$/.test(href)) (e.preventDefault(), openGuide('news'));
  else if (/GUIDE\.md$/.test(href)) (e.preventDefault(), openGuide('guide'));
});

// ---------- start ----------

// v0.1 kept every piece in pieces/ (id "file:x.mid"); personal pieces now live in my-pieces/ ("mine:x.mid").
function migrateMovedPiece() {
  for (const p of library) {
    if (p.source !== 'mine') continue;
    const oldId = 'file:' + p.id.slice(5);
    if (library.some((q) => q.id === oldId)) continue; // still a demo with that name
    for (const prefix of ['pp.piece.', 'pp.stats.']) {
      const cfg = store.get(prefix + oldId, null);
      if (cfg && !store.get(prefix + p.id, null)) store.set(prefix + p.id, cfg);
    }
    if (settings.piece === oldId) {
      settings.piece = p.id;
      saveSettings();
    }
  }
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

/**
 * Link options, to share a practice setup or open the app in a given state:
 *   ?piece=demo-ode-to-joy&from=9&to=12&hands=RL&mode=wait&tempo=70
 * plus &nomidi (do not ask for MIDI access, e.g. for screenshots).
 */
function linkOptions() {
  const q = new URLSearchParams((globalThis.location && globalThis.location.search) || '');
  const o = {};
  if (q.get('hands') && ['R', 'L', 'RL'].includes(q.get('hands').toUpperCase())) o.hands = q.get('hands').toUpperCase();
  if (q.get('mode') && ['wait', 'play'].includes(q.get('mode'))) o.mode = q.get('mode');
  if (q.get('tempo') && Number(q.get('tempo')) >= 30) o.tempo = clamp(Math.round(Number(q.get('tempo')) / 5) * 5, 30, 100);
  const pedal = ['file', 'auto', 'off'].includes(q.get('pedal')) ? q.get('pedal') : null;
  return { settings: o, piece: q.get('piece'), from: Number(q.get('from')) || null, to: Number(q.get('to')) || null, pedal, nomidi: q.has('nomidi'), open: q.get('open') };
}

async function start() {
  const link = linkOptions();
  Object.assign(settings, link.settings);
  $('versionBtn').textContent = 'v' + VERSION;
  if (settings.seenVersion !== VERSION) $('versionBtn').classList.add('new');
  resize();
  sound.setVolume(settings.volume / 100);
  syncControls();
  renderOutputs(); // 'Computer speakers' is always there; MIDI outputs are added when access is granted
  if (link.nomidi) {
    $('midiStatus').textContent = 'MIDI off';
    $('midiStatus').className = 'pill';
    $('deviceSelect').replaceChildren(new Option('MIDI off', ''));
  } else {
    renderMidiStatus();
    midi.init(settings.device);
  }
  if (isStandalone()) registerOffline(); // only the installed app keeps an offline copy
  await refreshLibrary();
  migrateMovedPiece();
  const wanted = link.piece && library.find((p) => p.name.toLowerCase() === link.piece.toLowerCase());
  if (wanted && (link.from || link.to)) store.set('pp.piece.' + wanted.id, { ...store.get('pp.piece.' + wanted.id, {}), from: link.from || 1, to: link.to || link.from });
  if (wanted && link.pedal) store.set('pp.piece.' + wanted.id, { ...store.get('pp.piece.' + wanted.id, {}), pedal: link.pedal });
  const first = wanted || library.find((p) => p.id === settings.piece) || library[0];
  if (first) await openEntry(first);
  else showMessage('No pieces yet', 'Put .mid files in the my-pieces/ folder, or click Open MIDI…');
  requestAnimationFrame(frame);
  // ?open=settings | guide | news | help
  if (link.open === 'settings') openSettings();
  else if (link.open === 'guide' || link.open === 'news') openGuide(link.open);
  else if (link.open === 'help') $('helpBtn').click();
}

start();
