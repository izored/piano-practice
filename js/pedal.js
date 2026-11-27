// SPDX-License-Identifier: GPL-3.0-or-later
// Sustain pedal: as written in the MIDI file, or suggested automatically for pieces that have none.
// Pure logic (no DOM), tested in Node.

export const PEDAL_CONTROLLERS = [64, 66, 67]; // sustain, sostenuto, soft
export const MODES = ['file', 'auto', 'off'];

/** Sustain pedal intervals [{ down, up }] (ticks) from controller events. Value 64 and up = down. */
export function sustainIntervals(events, endTick = Infinity) {
  const out = [];
  let down = null;
  for (const e of [...events].sort((a, b) => a.tick - b.tick)) {
    if (e.controller !== 64) continue;
    if (e.value >= 64) {
      if (down == null) down = e.tick;
    } else if (down != null) {
      if (e.tick > down) out.push({ down, up: e.tick });
      down = null;
    }
  }
  if (down != null && endTick > down) out.push({ down, up: endTick });
  return out;
}

export function intervalsToEvents(intervals) {
  const out = [];
  for (const iv of intervals) {
    out.push({ tick: iv.down, controller: 64, value: 127 });
    out.push({ tick: iv.up, controller: 64, value: 0 });
  }
  return out.sort((a, b) => a.tick - b.tick || a.value - b.value); // a release before a press at the same tick
}

/**
 * Suggested "legato" pedal, the way pianists usually pedal an accompaniment: the pedal changes
 * where the harmony changes, read from the left hand (or the whole piece if it has no left hand):
 *   - at the first left-hand note of every bar,
 *   - inside a bar only when a new, lower bass note arrives, or when a struck chord (two or more
 *     notes together) brings mostly new notes.
 * Broken chords and a melody over one harmony keep the pedal. The pedal comes up exactly at the
 * change and goes down a 64th note later (so the old harmony is cleared), and comes up when the
 * left hand stops sounding (no pedal through silent bars).
 */
export function autoPedal(piece) {
  const { ppq, bars } = piece;
  const lh = piece.notes.filter((n) => n.hand === 'L');
  const src = lh.length ? lh : piece.notes;
  if (!src.length) return [];
  const gap = Math.max(1, Math.round(ppq / 12));

  // per (bar, beat): first onset, lowest pitch, pitch classes, and the pitch classes of struck chords
  const beats = new Map();
  const sorted = [...src].sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
  for (let i = 0; i < sorted.length; i++) {
    const n = sorted[i];
    const bar = bars[n.bar];
    const compound = bar.numerator % 3 === 0 && bar.numerator > 3 && bar.denominator >= 8;
    const beatTicks = compound ? bar.beatTicks * 3 : bar.beatTicks;
    const key = n.bar * 1000 + Math.floor((n.startTick - bar.startTick) / beatTicks);
    if (!beats.has(key)) beats.set(key, { bar: n.bar, tick: n.startTick, low: n.pitch, pcs: new Set(), chord: new Set() });
    const b = beats.get(key);
    b.tick = Math.min(b.tick, n.startTick);
    b.low = Math.min(b.low, n.pitch);
    b.pcs.add(n.pitch % 12);
    // struck together with another key? (neighbours only: the notes are sorted by time)
    let together = false;
    for (let j = i - 1; j >= 0 && !together && n.startTick - sorted[j].startTick <= gap; j--) together = sorted[j].pitch !== n.pitch;
    for (let j = i + 1; j < sorted.length && !together && sorted[j].startTick - n.startTick <= gap; j++) together = sorted[j].pitch !== n.pitch;
    if (together) b.chord.add(n.pitch % 12);
  }
  const mostlyNew = (pcs, ref) => {
    let known = 0;
    for (const x of pcs) if (ref.has(x)) known++;
    return known / pcs.size < 0.5;
  };

  const changes = [];
  let prev = null;
  let harmony = new Set();
  let bass = Infinity;
  for (const b of [...beats.values()].sort((x, y) => x.tick - y.tick)) {
    const newBar = !prev || b.bar !== prev.bar;
    const lowerBass = b.low < bass && b.low % 12 !== bass % 12;
    const newChord = b.chord.size >= 2 && mostlyNew(b.chord, harmony);
    if (newBar || lowerBass || newChord) {
      changes.push(b.tick);
      harmony = new Set(b.pcs);
      bass = b.low;
    } else {
      for (const x of b.pcs) harmony.add(x);
      bass = Math.min(bass, b.low);
    }
    prev = b;
  }

  const delay = Math.max(1, Math.round(ppq / 16));
  const out = [];
  let first = 0;
  for (let i = 0; i < changes.length; i++) {
    const at = changes[i];
    const next = i + 1 < changes.length ? changes[i + 1] : Infinity;
    // the pedal holds while the left hand sounds (notes started since this change)
    while (first < sorted.length && sorted[first].startTick < at) first++;
    let soundEnd = at;
    for (let j = first; j < sorted.length && sorted[j].startTick < next; j++) soundEnd = Math.max(soundEnd, sorted[j].endTick);
    const down = at + delay;
    const up = Math.min(next, soundEnd + delay);
    if (up > down + delay) out.push({ down, up });
  }
  return out;
}

/** The pedal to play and show for a piece: 'file' (as written), 'auto' (suggested) or 'off'. */
export function effectivePedal(piece, mode = 'file') {
  if (mode === 'off') return { events: [], intervals: [], suggested: false };
  if (mode === 'auto') {
    const intervals = autoPedal(piece);
    return { events: intervalsToEvents(intervals), intervals, suggested: true };
  }
  const events = piece.pedalEvents || [];
  return { events, intervals: sustainIntervals(events, piece.endTick), suggested: false };
}

/** Pedal events between two ticks, starting with the state in force at `from` (a pedal already down). */
export function pedalEventsIn(events, from, to) {
  const state = new Map();
  const inside = [];
  for (const e of events) {
    if (e.tick < from) state.set(e.controller, e.value);
    else if (e.tick < to) inside.push(e);
  }
  const start = [...state].filter(([, v]) => v >= 64).map(([controller, value]) => ({ tick: from, controller, value }));
  const out = [...start, ...inside];
  // release whatever is still down at the end
  const down = new Map();
  for (const e of out) down.set(e.controller, e.value);
  for (const [controller, value] of down) if (value >= 64) out.push({ tick: to, controller, value: 0 });
  return out;
}

/**
 * How long each note keeps ringing under the pedal: Map(noteId -> tick). A note caught by the
 * pedal (still sounding when the pedal is down) rings until the pedal comes up, or until the same
 * key is played again (which cuts the old sound). Notes not caught by the pedal are left out.
 */
export function ringEnds(piece, intervals) {
  const out = new Map();
  if (!intervals.length) return out;
  const nextSame = new Map(); // note id -> start of the next note of the same pitch
  const lastByPitch = new Map();
  for (let i = piece.notes.length - 1; i >= 0; i--) {
    const n = piece.notes[i];
    if (lastByPitch.has(n.pitch)) nextSame.set(n.id, lastByPitch.get(n.pitch));
    lastByPitch.set(n.pitch, n.startTick);
  }
  let k = 0;
  for (const n of piece.notes) {
    // the pedal interval in force when the key is released
    while (k < intervals.length && intervals[k].up <= n.startTick) k++;
    let iv = null;
    for (let j = k; j < intervals.length && intervals[j].down < n.endTick; j++) {
      if (intervals[j].up > n.endTick) {
        iv = intervals[j];
        break;
      }
    }
    if (!iv) continue;
    const end = Math.min(iv.up, nextSame.has(n.id) ? nextSame.get(n.id) : Infinity);
    if (end > n.endTick) out.set(n.id, end);
  }
  return out;
}
