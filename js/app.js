// SPDX-License-Identifier: GPL-3.0-or-later
// Entry point: owns the settings, the state and the engines (practice, sound, MIDI, recording),
// and hands them to the interface modules in js/ui/ as `app`. Each module owns its own markup and
// listeners; js/ui/shell.js puts them in the page, shows one screen at a time and opens the panels.
import { loadPiece, barIndexAt, RIGHT, LEFT } from './piece.js';
import { WaitEngine } from './wait-mode.js';
import { PlayAlongEngine } from './play-along.js';
import { clampSpeed, stepSpeed, referenceTempo, speedForBpm, nextClick, SPEED_MIN, SPEED_MAX } from './tempo.js';
import { MidiInput } from './midi-input.js';
import { KeyLayout, drawKeyboard, COLORS } from './keyboard.js';
import { drawWaterfall } from './waterfall.js';
import { Sound } from './sound.js';
import { NotePlayer } from './player.js';
import { exportBars, exportRecording, safeFileName } from './export.js';
import { SheetView } from './notation-view.js';
import { KeyFilter, sameDevice } from './key-filter.js';
import { effectivePedal, pedalEventsIn, ringEnds, sustainIntervals } from './pedal.js';
import { VERSION } from './version.js';
import { PassTracker, EMPTY } from './stats.js';
import { listPieces, loadBytes, saveImported, removeImported, store } from './library.js';
import { applyLook } from './ui/theme.js';
import { Shell } from './ui/shell.js';
import connect from './ui/connect.js';
import help from './ui/help.js';
import home from './ui/home.js';
import practice from './ui/practice.js';
import panelBars from './ui/panel-bars.js';
import panelListen from './ui/panel-listen.js';
import panelSound from './ui/panel-sound.js';
import panelTempo from './ui/panel-tempo.js';
import panelRecord from './ui/panel-record.js';
import panelPass from './ui/panel-pass.js';
import panelAdd from './ui/panel-add.js';
import panelHands from './ui/panel-hands.js';
import settingsPanel from './ui/settings.js';
import guide from './ui/guide.js';

const DEFAULTS = {
  mode: 'wait', hands: 'R', tempo: 60, loop: true, strict: true, names: true, fit: false, lookahead: 2,
  metronome: false, metroSub: false, accomp: false, volume: 80, outputName: null, device: null, piece: null, sheet: true,
  listenWhat: 'phrase', listenMine: false, echo: false, background: false, look: 'auto',
};
const firstRun = store.get('pp.settings', null) == null; // nothing saved yet: start on Connect your piano
const settings = { ...DEFAULTS, ...store.get('pp.settings', {}) };
const saveSettings = () => store.set('pp.settings', settings);
applyLook(settings.look);

let library = [];
let entry = null;
let bytes = null;
let piece = null;
let engine = null; // WaitEngine or PlayAlongEngine
let pieceCfg = {}; // saved per piece: { from, to, handMap, splitPitch, pedal }
let snapOffset = 0; // smooths the jump when you play ahead of the cursor
let midiOff = false; // ?nomidi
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
  return { x: layout.width, w: pedalLaneW(), target: !!piece && pedalWanted(tick + piece.ppq / 4), suggested: !!pedalInfo.suggested, foot: footPedal, app: appDown };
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

// ---------- the interface ----------

const shell = new Shell([connect, help, home, practice, panelBars, panelListen, panelSound, panelTempo, panelRecord, panelPass, panelAdd, panelHands, settingsPanel, guide]);
const ui = shell.ui;
const syncControls = () => shell.call('sync');
const renderBars = () => shell.call('barsChanged');
const showMessage = (title, detail, opts) => ui.practice.showMessage(title, detail, opts);
const hideMessage = () => ui.practice.hideMessage();
const toast = (text, ms) => ui.practice.toast(text, ms);

/** Everything the interface modules read and call. State is read through getters, so it is always current. */
const app = {
  VERSION, settings, saveSettings, store, midi, sound, layout, held, MidiInput,
  get library() { return library; },
  get entry() { return entry; },
  get piece() { return piece; },
  get engine() { return engine; },
  get pieceCfg() { return pieceCfg; },
  get tracker() { return tracker; },
  get pedalInfo() { return pedalInfo; },
  get accomp() { return accomp; },
  get keys() { return keys; },
  get listen() { return listen; },
  get recording() { return recording; },
  get take() { return take; },
  get takePlay() { return takePlay; },
  get snapOffset() { return snapOffset; },
  get midiOff() { return midiOff; },
  get sheet() { return sheet; },
  get shell() { return shell; },
  get ui() { return ui; },
  isPlay: () => isPlay(),
  handsSet: () => handsSet(),
  range: () => ({ from: pieceCfg.from || 1, to: pieceCfg.to || (piece ? piece.bars.length : 1) }),
  // practice
  selectPiece: (id) => {
    const item = library.find((p) => p.id === id);
    if (item) openEntry(item);
  },
  importFile: (f) => importFile(f),
  openPdf: () => openPdf(),
  setHands: (h) => setHands(h),
  setMode: (m) => setMode(m),
  setTempo: (pct) => setTempo(pct),
  stepTempo: (dir) => setTempo(stepSpeed(settings.tempo, dir)),
  setBpm: (bpm) => setBpm(bpm),
  tempoRef: () => tempoRef(),
  lastClick: (now) => lastClick(now),
  setRange: (from, to, loop) => setRange(from, to, loop),
  allBars: () => piece && setRange(1, piece.bars.length),
  setLoop: (on) => setLoop(on),
  setSetting: (key, value) => setSetting(key, value),
  togglePlay: () => togglePlay(),
  restart: () => restart(),
  back: () => back(),
  skip: () => (listen ? listenJump(1) : engine && !isPlay() && engine.skip()),
  toggleListen: () => (listen ? stopListen() : startListen()),
  startListen: (what, then) => startListen(what, then),
  stopListen: () => stopListen(),
  pauseListen: () => pauseListen(),
  resumeListen: () => resumeListen(),
  noteOn: (p) => noteOn(p),
  noteOff: (p) => noteOff(p),
  resize: () => resize(),
  resetStats: () => resetStats(),
  // hands
  applyHands: (handMap, splitPitch) => applyHands(handMap, splitPitch),
  forgetImported: () => forgetImported(),
  // sound and pedal
  setOutput: (id) => setOutput(id),
  currentOutput: () => currentOutput(),
  testSound: () => testSound(),
  setAccomp: (on) => setAccomp(on),
  pedalMode: () => pedalMode(),
  hasWrittenPedal: () => !!piece && sustainIntervals(piece.pedalEvents, piece.endTick).length > 0,
  setPedalMode: (m) => setPedalMode(m),
  // record and export
  toggleRecord: () => toggleRecord(),
  toggleTake: () => (takePlay ? stopTake() : playTake()),
  saveTake: () => saveTake(),
  saveBars: () => saveBars(),
  // look, app, docs
  setLook: (v) => {
    settings.look = v;
    saveSettings();
    applyLook(v);
  },
  registerOffline: () => registerOffline(),
  isStandalone: () => isStandalone(),
  openGuide: (tab, anchor, from) => shell.open('guide', tab, anchor, from),
  open: (name, ...args) => shell.open(name, ...args),
  show: (name) => shell.show(name),
  toast: (t, ms) => toast(t, ms),
  showMessage: (t, d, o) => showMessage(t, d, o),
  hideMessage: () => hideMessage(),
};

shell.render(app);

// ---------- canvases ----------

const sheetCanvas = document.getElementById('sheet');
const sheet = new SheetView(sheetCanvas);
let sheetSize = { w: 0, h: 0 };
let pieceMeta = null; // optional my-pieces/<name>.json, e.g. { "pdfPages": [1, 34, 58] }
const wfCanvas = document.getElementById('waterfall');
const kbCanvas = document.getElementById('keyboard');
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
  const r = sheetCanvas.getBoundingClientRect();
  sheetSize = { w: r.width, h: r.height };
  sheet.key = null;
  wfSize = fitCanvas(wfCanvas, wfCtx);
  kbSize = fitCanvas(kbCanvas, kbCtx);
  layout.resize(kbSize.w - pedalLaneW());
}
new ResizeObserver(resize).observe(document.body);

shell.mount(app);

// ---------- pieces ----------

async function refreshLibrary() {
  library = await listPieces();
  shell.call('libraryChanged');
}

async function openEntry(e) {
  try {
    setPiece(e, await loadBytes(e));
  } catch (err) {
    showMessage(`Could not open ${e.name}`, err.message, { everywhere: true });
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
  document.title = `${e.name} · Piano Practice`;

  const n = piece.bars.length;
  cfg.from = clamp(cfg.from ?? 1, 1, n);
  cfg.to = clamp(cfg.to ?? n, cfg.from, n);
  tracker = new PassTracker(validStats(store.get('pp.stats.' + e.id, null)));
  loadMeta(e);
  refreshPedal();
  enteredBars.clear();
  shell.call('pieceChanged');
  applyKeyRange();
  makeEngine();
}

async function loadMeta(e) {
  pieceMeta = null;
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
    showMessage(`${file.name} is not a MIDI file this app can read`, err.message, { everywhere: true });
    return;
  }
  let e = saveImported(name, data);
  if (!e) {
    e = { id: 'session:' + name, name, source: 'session' };
    showMessage('Opened for this session only', 'Browser storage is full. To keep it, copy the file into the my-pieces/ folder.', { everywhere: true });
  }
  await refreshLibrary();
  if (e.source === 'session') {
    library.push(e);
    shell.call('libraryChanged');
  }
  setPiece(e, data);
}

/** Hands for this piece (Which hand is which): save the choice and reload the piece with it. */
function applyHands(handMap, splitPitch) {
  pieceCfg.handMap = handMap;
  pieceCfg.splitPitch = splitPitch;
  savePieceCfg();
  setPiece(entry, bytes);
}

async function forgetImported() {
  removeImported(entry.name);
  store.set('pp.piece.' + entry.id, {});
  store.set('pp.stats.' + entry.id, EMPTY());
  await refreshLibrary();
  if (library.length) openEntry(library[0]);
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
      addFeedback(pitch, '×', COLORS.soft); // the key itself is red while held; the mark that floats away is grey
      tracker.add(barIndexAt(piece.bars, Math.max(0, tick)) + 1, handNear(pitch, tick), 'wrong');
    });
    engine.on('pass', (s) => {
      if (tracker.flush()) saveStats();
      shell.call('pass', s);
      if (settings.echo && settings.loop && !quietPass) startListen('range', 'start');
    });
    engine.on('done', () => {
      showMessage('End of these bars', 'Press Space or play to go again.');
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
      if (settings.echo) startListen('range', null, true);
    });
    engine.on('done', () => showMessage('End of these bars', 'Press R or Start again to go again.'));
  }
  configure();
}

function configure() {
  if (!engine) return;
  stopListen();
  const n = piece.bars.length;
  let from = clamp(parseInt(pieceCfg.from, 10) || 1, 1, n);
  let to = clamp(parseInt(pieceCfg.to, 10) || n, 1, n);
  if (to < from) [from, to] = [to, from];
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
  renderBars();
  const empty = isPlay() ? !engine.expected.length : !engine.steps.length;
  if (empty) {
    const who = settings.hands === 'R' ? 'right hand' : settings.hands === 'L' ? 'left hand' : 'either hand';
    showMessage(`No notes for the ${who} in bars ${from}–${to}`, 'Choose other bars, or the other hand.');
  } else if (isPlay()) {
    showMessage('Play in time', 'Press Space or play. One bar of clicks counts you in.');
  }
  syncControls();
}

function onPlayResult({ note, kind, offsetMs }) {
  if (kind === 'missed') return;
  const now = performance.now();
  goodFlashes.set(note.pitch, now);
  const label = kind === 'ontime' ? 'on time' : `${kind} ${Math.round(Math.abs(offsetMs))} ms`;
  addFeedback(note.pitch, label, kind === 'ontime' ? COLORS.ok : COLORS.soft);
}

function addFeedback(pitch, text, color) {
  const now = performance.now();
  const last = feedback[feedback.length - 1];
  if (last && now - last.t < 40 && last.text.split(' ')[0] === text.split(' ')[0]) return; // one label per chord
  feedback.push({ pitch, text, color, t: now });
  if (feedback.length > 24) feedback.shift();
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
  renderBars();
}

function resetStats() {
  if (!entry || !confirm(`Reset the practice stats for "${entry.name}"? This cannot be undone.`)) return;
  tracker = new PassTracker(EMPTY());
  saveStats();
}

/** Play-along: fold in bars whose notes have all been judged. */
function flushPlayedBars() {
  if (!isPlay() || !engine || engine.paused) return;
  const tail = piece.ppq; // one beat after the bar: its last notes are judged by then
  const done = new Set([...tracker.pendingBars].filter((b) => piece.bars[b - 1].endTick + tail < engine.clock));
  if (done.size && tracker.flush(done)) saveStats();
}

function setRange(from, to, loop) {
  // listening to the bars you chose, on repeat: it carries on with the bars you choose now
  const again = !!listen && listen.repeatable && !listen.paused && listen.engine.options.loop && (listen.what === 'range' || listen.what === 'rest');
  pieceCfg.from = Math.min(from, to);
  pieceCfg.to = Math.max(from, to);
  if (loop && !settings.loop) {
    settings.loop = true;
    saveSettings();
  }
  configure();
  if (again) startListen('range');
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
      shell.call('midiChanged');
    }
    return;
  }
  held.add(pitch);
  record({ time, type: 'on', pitch, velocity });
  // only on Practice: a key pressed on Connect or Help to try the piano is not a slip in bar 1
  if (engine && !listen && !takePlay && shell.current === 'practice') engine.noteOn(pitch, time);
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
  if (listen) return listen.paused ? resumeListen() : pauseListen();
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

/** Work out this piece's pedal (as written in the file, suggested, or none). */
function refreshPedal() {
  if (!piece) return;
  pedalInfo = effectivePedal(piece, pedalMode());
  pedalRing = ringEnds(piece, pedalInfo.intervals);
  maxRing = 0;
  for (const n of piece.notes) if (pedalRing.has(n.id)) maxRing = Math.max(maxRing, pedalRing.get(n.id) - n.startTick);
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
  syncControls();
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

/** The MIDI output chosen in Sound, if it is there: { id, name } or undefined (computer speakers). */
function currentOutput() {
  const outs = midi.outputs;
  return outs.find((o) => o.name === settings.outputName) || outs.find((o) => sameDevice(o.name, settings.outputName));
}

function renderOutputs() {
  const cur = currentOutput();
  const port = cur ? midi.outputPort(cur.id) : null;
  if (port && (!sound.midiOut || sound.midiOut.port !== port)) sound.setTarget(port);
  else if (!port && sound.midiOut) {
    sound.setTarget(null);
    toast(`${settings.outputName} is not available: sound goes to the computer speakers.`);
  }
  shell.call('outputsChanged');
}

async function setOutput(id) {
  const port = midi.outputPort(id);
  if (port) {
    try {
      await port.open();
    } catch (e) {
      toast(`Could not open ${port.name} (${e.name}). Another program may be using it: close it and choose it again.`, 7000);
      settings.outputName = null;
      saveSettings();
      sound.setTarget(null);
      shell.call('outputsChanged');
      return;
    }
  }
  settings.outputName = port ? port.name : null;
  saveSettings();
  stopSound();
  sound.setTarget(port);
  if (!port) sound.synth.ensure();
}

// ---------- settings that only need saving, or a small side effect ----------

function setSetting(key, value) {
  settings[key] = value;
  saveSettings();
  if (key === 'fit') applyKeyRange();
  else if (key === 'strict' && engine && !isPlay()) engine.options.strict = value;
  else if (key === 'sheet') {
    syncControls();
    resize();
  } else if (key === 'metronome' || key === 'echo') {
    if (value) sound.synth.ensure();
    syncControls();
  } else if (key === 'volume') sound.setVolume(value / 100);
}

function setLoop(on) {
  settings.loop = on;
  saveSettings();
  if (engine) {
    engine.setLoop(on);
    if (on && !isPlay()) hideMessage();
  }
  if (listen && listen.repeatable) listen.engine.setLoop(on); // a Listen you started repeats, or ends at the end of this round
  syncControls();
}

// ---------- Listen: hear a reference, then carry on practising ----------

/**
 * Play a passage through the chosen output (your piano or the speakers) and show it falling,
 * then return to practice exactly where you were.
 * what: 'phrase' (the current bar and the next), 'range' (the loop range), 'piece', or 'rest' (from the bar you are in
 *       to the end of the bars you chose: what the play button does in Learn).
 * then: 'start' = start the play-along pass afterwards (hear-it-first flow).
 * A Listen you start yourself repeats while "Repeat until I choose others" is on, until you stop it (Esc, H):
 * to hear a piece for as long as you like. 'rest' goes round the bars you chose. The Listens the app plays
 * before your turn (Hear it first: `then`, or `echo` in Learn) play once.
 */
function startListen(what = settings.listenWhat, then = null, echo = false) {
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
  else if (what === 'rest') [from, to] = [here, engine.options.toBar];
  else [from, to] = [here, Math.min(n, here + 1)];
  const hands = settings.listenMine ? handsSet() : new Set([RIGHT, LEFT]);
  const repeatable = !then && !echo;
  const loopFrom = what === 'rest' ? engine.options.fromBar : from; // round the bars you chose, from here
  const le = new PlayAlongEngine(piece, { score: false });
  le.configure({ hands, fromBar: loopFrom, toBar: to, loop: repeatable && settings.loop, tempo: settings.tempo / 100, countIn: 0 });
  const startTick = piece.bars[from - 1].startTick;
  let first = le.expected.find((x) => x.startTick >= startTick);
  let from0 = startTick;
  if (!first && le.options.loop && le.expected.length) [first, from0] = [le.expected[0], le.rangeStart]; // nothing left here: from the top
  if (!first) {
    toast(`Nothing to hear in ${from === to ? `bar ${from}` : `bars ${from}–${to}`}.`);
    return;
  }
  if (isPlay()) engine.pause();
  stopSound();
  // start just before the first note rather than on a silent bar
  le.clock = Math.max(from0, first.startTick - piece.ppq / 2);
  const player = new NotePlayer(sound);
  player.setNotes(le.expected);
  player.setPedal(pedalEventsIn(pedalInfo.events, le.rangeStart, le.rangeEnd));
  player.seek(le.clock); // the pedal as it is there; earlier notes of a 'rest' round are not played
  le.on('done', () => stopListen(true));
  le.on('loop', () => {
    if (listen && listen.engine === le) listen.from = le.options.fromBar; // the next round is the whole range
  });
  le.start();
  hideMessage();
  listen = { engine: le, player, from, to, then, paused: false, what, repeatable };
  syncControls();
}

/** Pause a Listen where it is (play or Space carries on from there; H or Esc stops it). */
function pauseListen() {
  if (!listen || listen.paused) return;
  listen.paused = true;
  listen.engine.pause();
  listen.player.stop();
  sound.allOff();
  syncControls();
}

function resumeListen() {
  if (!listen || !listen.paused) return;
  sound.synth.ensure();
  listen.paused = false;
  listen.player.seek(listen.engine.clock, { quiet: true }); // the pedal goes down again as the music moves
  listen.engine.start();
  syncControls();
}

/** Stop listening and give the music back to you. */
function stopListen(finished = false) {
  if (!listen) return;
  const { then, player } = listen;
  listen = null;
  player.stop();
  sound.allOff();
  if (isPlay() && engine) {
    discardPass();
    engine.restart();
    // hear-first: the pass starts after listening (also when you stop the Listen early)
    if (then === 'start') startPass();
    else showMessage('Your turn', 'Press Space or play when you are ready.');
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
    toast(`Take ready: ${notes} notes, ${Math.round((r.endMs - r.startMs) / 1000)} s. Play it back or save it as MIDI in Record.`);
  }
  syncControls();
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

function download(data, name) {
  const url = URL.createObjectURL(new Blob([data], { type: 'audio/midi' }));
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
// (not on the next animation frame). Where they fall comes from js/tempo.js: on every beat of the score
// (beat 1 of a bar louder, the in-between notes softer if you want them), turned into seconds through the
// file's tempo map at your speed, so the click follows the tempo changes of the piece.
// They play in Play in time (always during the count-in) and during a Listen.
const beatsScheduled = new Set();
let metroEngine = null; // the engine the scheduled clicks belong to
let metroAt = { clock: 0, loop: 0 }; // where it was at the last frame
const LOOKAHEAD = 0.12; // seconds
const clickLog = []; // { at: performance.now() when it sounds, level } for the beat light

/** Audio output delay plus about one frame of display delay, in ms (subtracted from key presses). */
function latencyMs() {
  const ctx = sound.synth.ctx;
  const audio = ctx ? (ctx.baseLatency || 0) + (ctx.outputLatency || 0) : 0;
  return Math.min(80, Math.round(audio * 1000 + 12));
}

/** The engine whose clicks sound now: a Listen that plays, or a running Play in time pass. */
function clickingEngine() {
  if (listen) return listen.paused || !settings.metronome ? null : listen.engine;
  if (!isPlay() || !engine || engine.paused || engine.done) return null;
  return engine;
}

/** Schedule every click due in the next LOOKAHEAD seconds, from the tick the engine was at a frame ago. */
function metronome(from) {
  const e = clickingEngine();
  const fresh = e !== metroEngine;
  // another engine, or a jump back (not a loop): the clicks from here on are new
  if (fresh || (e && e.clock + 1 < metroAt.clock && e.loopCount === metroAt.loop)) beatsScheduled.clear();
  metroEngine = e;
  if (!e) return;
  metroAt = { clock: e.clock, loop: e.loopCount };
  const pass = { rangeStart: e.rangeStart, rangeEnd: e.rangeEnd, countInTicks: e.countInTicks, fromBar: e.options.fromBar };
  const opts = { subdivide: !!settings.metroSub };
  // from where it was a frame ago (clicks crossed during the frame), but never more than 0.25 s back: after a
  // jump forward (skip a bar in a Listen) the clicks it jumped over are not played all at once
  let t = fresh ? e.clock : Math.max(Math.min(from, e.clock), e.clock - e.tps() * 0.25);
  for (let guard = 0; guard < 64; guard++) {
    let c = nextClick(piece.bars, pass, t, opts);
    let key;
    if (c) key = `${e.loopCount}:${c.tick}`;
    else if (e.options.loop) {
      // the loop point is beat 1 of the next count-in
      c = { tick: e.rangeEnd, level: 2, countIn: true };
      key = `${e.loopCount + 1}:${e.rangeStart - e.countInTicks}`;
    } else return;
    if (!c.countIn && !settings.metronome) return;
    const inSec = e.realSec(e.clock, c.tick);
    if (inSec > LOOKAHEAD) return;
    if (!beatsScheduled.has(key)) {
      beatsScheduled.add(key);
      if (beatsScheduled.size > 256) beatsScheduled.delete(beatsScheduled.values().next().value);
      sound.clickAt(Math.max(0, inSec), c.level);
      clickLog.push({ at: performance.now() + Math.max(0, inSec) * 1000 + latencyMs(), level: c.level });
      if (clickLog.length > 16) clickLog.shift();
    }
    if (c.tick >= e.rangeEnd) return;
    t = c.tick + 1;
  }
}

/** The last click heard by `now` (performance.now()): { at, level }, or null. */
function lastClick(now) {
  for (let i = clickLog.length - 1; i >= 0; i--) if (clickLog[i].at <= now) return clickLog[i];
  return null;
}

// ---------- drawing ----------

let lastFrame = performance.now();
/** Advance everything that plays or scores. Runs from the animation frame, or from a worker clock in the background. */
function tick(now, maxDt = 0.1) {
  const dt = Math.min(maxDt, Math.max(0, (now - lastFrame) / 1000));
  lastFrame = now;
  if (listen) {
    const l = listen;
    const before = l.engine.clock;
    l.engine.update(dt, now);
    metronome(before);
    l.player.update(l.engine.clock, now, { tempoMap: piece.tempoMap, tempo: settings.tempo / 100, maxLag: piece.ppq / 4 });
    if (listen) shell.call('barCursor', piece.bars[barIndexAt(piece.bars, Math.max(0, l.engine.clock))].number);
  } else if (engine) {
    const before = engine.clock;
    engine.update(dt, now);
    snapOffset *= Math.exp(-dt * 12);
    if (snapOffset < 1) snapOffset = 0;
    metronome(before);
    updateAccompaniment(now);
    flushPlayedBars();
    shell.call('barCursor', piece.bars[barIndexAt(piece.bars, Math.max(0, engine.clock - snapOffset))].number);
  }
  updateTake(now);
}

function frame(now) {
  tick(now);
  if (recording) shell.call('recordTick', now);
  draw(now);
  shell.call('frame', now);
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

// ---------- modes, hands, tempo ----------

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

/** The practice speed in percent (30-300%): it multiplies every tempo of the file, so tempo changes keep their shape. */
function setTempo(pct) {
  settings.tempo = clampSpeed(pct);
  saveSettings();
  if (engine) engine.setTempo(settings.tempo / 100);
  if (listen) listen.engine.setTempo(settings.tempo / 100); // a Listen follows the speed at once too
  syncControls();
}

/** Set the speed so the bars you practise go at `bpm` beats a minute (their middle tempo, see js/tempo.js). */
function setBpm(bpm) {
  const ref = tempoRef();
  if (ref && Number(bpm) > 0) setTempo(speedForBpm(bpm, ref));
  else syncControls();
}

let refCache = { key: '', ref: null };
/** What 100% means for the bars you practise: their middle tempo and their beat (see js/tempo.js). */
function tempoRef() {
  if (!piece) return null;
  const { from, to } = app.range();
  const key = `${entry && entry.id}|${piece.notes.length}|${from}|${to}`;
  if (refCache.key !== key || refCache.piece !== piece) refCache = { key, piece, ref: referenceTempo(piece, from, to) };
  return refCache.ref;
}

/**
 * During a Listen (playing or paused), back and skip jump it a bar: back to the start of this bar, or to the
 * bar before when you are at its start; skip to the next bar. It stays inside the bars it plays.
 */
function listenJump(dir) {
  const l = listen;
  if (!l || !piece) return;
  const bars = piece.bars;
  const i = barIndexAt(bars, Math.max(0, l.engine.clock));
  let target;
  if (dir < 0) target = l.engine.clock - bars[i].startTick > bars[i].beatTicks / 2 ? bars[i].startTick : bars[Math.max(0, i - 1)].startTick;
  else target = i + 1 < bars.length ? bars[i + 1].startTick : l.engine.rangeEnd;
  target = clamp(target, l.engine.rangeStart, l.engine.rangeEnd - 1);
  l.engine.clock = target;
  l.engine.lastNow = null;
  l.player.seek(target, { quiet: l.paused });
  shell.call('barCursor', bars[barIndexAt(bars, target)].number);
}

function back() {
  if (listen) return listenJump(-1);
  if (!engine || isPlay()) return;
  discardPass();
  engine.back();
  snapOffset = 0;
  hideMessage();
}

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
    showMessage('Play in time', 'Press Space or play. One bar of clicks counts you in.');
  } else if (engine.steps.length) {
    hideMessage();
    if (settings.echo) startListen('range', null, true);
  }
  syncControls();
}

// ---------- audio unlock, background playback ----------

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

// ---------- MIDI ----------

midi.on('status', () => {
  shell.call('midiChanged');
  renderOutputs();
});
midi.on('devices', () => {
  shell.call('midiChanged');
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
midi.on('message', () => shell.call('midiMessage'));

// ---------- using it as an app ----------

/** The offline copy (service worker) is for the installed app only: a normal tab never gets one. */
function registerOffline() {
  if ('serviceWorker' in navigator && globalThis.isSecureContext && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

function isStandalone() {
  return !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
}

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
 *   ?piece=demo-ode-to-joy&from=9&to=12&hands=RL&mode=wait&tempo=70&pedal=auto
 * plus &nomidi (do not ask for MIDI access, e.g. for screenshots) and
 * &open=settings | guide | news | help | home | connect.
 */
function linkOptions() {
  const q = new URLSearchParams((globalThis.location && globalThis.location.search) || '');
  const o = {};
  if (q.get('hands') && ['R', 'L', 'RL'].includes(q.get('hands').toUpperCase())) o.hands = q.get('hands').toUpperCase();
  if (q.get('mode') && ['wait', 'play'].includes(q.get('mode'))) o.mode = q.get('mode');
  if (q.get('tempo') && Number(q.get('tempo')) >= SPEED_MIN) o.tempo = clamp(Math.round(Number(q.get('tempo'))), SPEED_MIN, SPEED_MAX);
  const pedal = ['file', 'auto', 'off'].includes(q.get('pedal')) ? q.get('pedal') : null;
  return { settings: o, piece: q.get('piece'), from: Number(q.get('from')) || null, to: Number(q.get('to')) || null, pedal, nomidi: q.has('nomidi'), open: q.get('open') };
}

async function start() {
  const link = linkOptions();
  Object.assign(settings, link.settings);
  // a link that sets up practice opens Practice; otherwise Home (Connect your piano the first time)
  const practiceLink = !!(link.piece || link.from || link.to || link.pedal || Object.keys(link.settings).length);
  shell.show(practiceLink ? 'practice' : firstRun && !link.nomidi ? 'connect' : 'home');
  resize();
  sound.setVolume(settings.volume / 100);
  syncControls();
  renderOutputs(); // 'Computer speakers' is always there; MIDI outputs are added when access is granted
  if (link.nomidi) {
    midiOff = true;
    shell.call('midiChanged');
  } else {
    shell.call('midiChanged');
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
  else showMessage('No pieces yet', 'Add a piece: open a MIDI file, or put .mid files in the my-pieces/ folder.', { everywhere: true });
  requestAnimationFrame(frame);
  // ?open=settings | guide | news | help | home | connect | practice
  if (link.open === 'settings') shell.open('settings');
  else if (link.open === 'guide' || link.open === 'news') shell.open('guide', link.open);
  else if (link.open === 'help') shell.open('help');
  else if (link.open === 'practice') shell.show('practice');
  else if (link.open === 'home' || link.open === 'connect') shell.show(link.open);
}

start();
