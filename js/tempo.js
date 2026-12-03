// SPDX-License-Identifier: GPL-3.0-or-later
// Tempo math: the practice speed, beats a minute (BPM), the beat of a bar, tap tempo and where the
// metronome clicks. Pure logic (no DOM), tested in Node.
//
// A MIDI file counts time in ticks (`ppq` ticks per quarter note) and sets its tempo in microseconds per
// quarter note (the Set Tempo event, FF 51). So the BPM of a file always counts quarter notes:
//   quarter BPM = 60,000,000 / microseconds per quarter
// The practice speed multiplies every tempo of the file. At a speed of s (1 = 100%), a stretch of the score
// that takes t seconds as written takes t / s seconds, and a tempo of B is heard as B × s. Tempo changes in
// the file (a ritardando, or the rubato of a recorded pianist) keep their shape at any speed.
//
// The beat we count is not always a quarter note: in 2/2 it is a half note, in 3/8 an eighth note, and in
// 6/8, 9/8 and 12/8 (compound time) a dotted quarter note, three eighths. The BPM the app shows counts that beat:
//   beat BPM = quarter BPM × ppq / ticks of a beat      6/8 at ♩ = 90: ♩. = 90 × 480 / 720 = 60
// It is the reference tempo of the bars you practise times the speed, so choosing a BPM sets
//   speed = BPM you want / reference BPM
// The reference is the middle tempo of those bars: the median of the file's tempos, each weighted by how many
// ticks it lasts. A fermata at 27 or a rush at 182 in a recorded performance does not move it.

import { barIndexAt } from './piece.js';

/** The practice speed, in percent of the written tempo. */
export const SPEED_MIN = 30;
export const SPEED_MAX = 300;
export const SPEED_STEP = 5;

const NOTE = { 1: 'whole note', 2: 'half note', 4: 'quarter note', 8: 'eighth note', 16: 'sixteenth note', 32: 'thirty-second note', 64: 'sixty-fourth note' };
const SYMBOL = { 4: '♩', 8: '♪' };

export function clampSpeed(pct) {
  const v = Number(pct);
  if (!Number.isFinite(v)) return 100;
  return Math.round(Math.max(SPEED_MIN, Math.min(SPEED_MAX, v)) * 100) / 100;
}

/** One step slower (dir < 0) or faster (dir > 0), to the next multiple of 5: 109% goes to 110% or 105%. */
export function stepSpeed(pct, dir, step = SPEED_STEP) {
  const k = dir > 0 ? Math.floor(pct / step + 1e-6) + 1 : Math.ceil(pct / step - 1e-6) - 1;
  return clampSpeed(k * step);
}

/** How a speed reads: "109%". */
export const speedText = (pct) => `${Math.round(pct)}%`;

/**
 * The beat of a bar, as musicians count it: { ticks, perBar, compound, sub, subTicks, unit, dotted, name, symbol, subName }.
 * Compound time (6/8, 9/8, 12/8, 6/4…: the top number a multiple of 3, above 3) counts dotted notes of three;
 * everything else counts the bottom number's note. `sub` is how many in-between clicks make a beat: 3 or 2.
 */
export function beatOf(bar) {
  const num = bar.numerator || 4;
  const den = bar.denominator || 4;
  const noteTicks = bar.beatTicks; // the note of the bottom number, in ticks
  const compound = num > 3 && num % 3 === 0;
  const ticks = compound ? noteTicks * 3 : noteTicks;
  const sub = compound ? 3 : 2;
  const unit = compound ? den / 2 : den;
  const subUnit = compound ? den : den * 2;
  return {
    numerator: num,
    denominator: den,
    ticks,
    perBar: compound ? num / 3 : num,
    compound,
    sub,
    subTicks: ticks / sub,
    unit,
    dotted: compound,
    name: (compound ? 'dotted ' : '') + (NOTE[unit] || `1/${unit} note`),
    symbol: SYMBOL[unit] ? SYMBOL[unit] + (compound ? '.' : '') : '',
    subName: NOTE[subUnit] || `1/${subUnit} note`,
  };
}

/** Beats a minute of a beat `beatTicks` long, at a tempo of `quarterBpm` quarter notes a minute. */
export function beatBpm(quarterBpm, ppq, beatTicks) {
  return (quarterBpm * ppq) / beatTicks;
}

/**
 * The reference tempo of bars fromBar–toBar (numbers from 1): what 100% means there.
 * { quarterBpm, beatBpm, minBpm, maxBpm (in beats a minute), changes (tempo changes inside), varies, beat, ppq }
 */
export function referenceTempo(piece, fromBar = 1, toBar = piece.bars.length) {
  const bars = piece.bars;
  const n = bars.length;
  const a = Math.max(1, Math.min(n, fromBar | 0 || 1));
  const b = Math.max(a, Math.min(n, toBar | 0 || n));
  const start = bars[a - 1].startTick;
  const end = bars[b - 1].endTick;
  const segs = piece.tempoMap.segments;
  const items = [];
  for (let i = 0; i < segs.length; i++) {
    const s0 = Math.max(start, segs[i].tick);
    const s1 = Math.min(end, i + 1 < segs.length ? segs[i + 1].tick : Infinity);
    if (s1 > s0) items.push({ bpm: 60e6 / segs[i].usPerQuarter, ticks: s1 - s0 });
  }
  if (!items.length) items.push({ bpm: piece.tempoMap.bpmAt(start), ticks: 1 });
  const sorted = [...items].sort((x, y) => x.bpm - y.bpm);
  const total = sorted.reduce((s, x) => s + x.ticks, 0);
  let quarterBpm = sorted[0].bpm;
  let acc = 0;
  for (const x of sorted) {
    acc += x.ticks;
    if (acc >= total / 2) {
      quarterBpm = x.bpm;
      break;
    }
  }
  // the beat of the time signature these bars spend longest in
  const bySig = new Map();
  for (let i = a - 1; i < b; i++) {
    const bar = bars[i];
    const key = `${bar.numerator}/${bar.denominator}`;
    const e = bySig.get(key) || { bar, ticks: 0 };
    e.ticks += bar.endTick - bar.startTick;
    bySig.set(key, e);
  }
  let main = bars[a - 1];
  let most = -1;
  for (const e of bySig.values()) if (e.ticks > most) (main = e.bar), (most = e.ticks);
  const beat = beatOf(main);
  const toBeat = (q) => beatBpm(q, piece.ppq, beat.ticks);
  const minBpm = toBeat(sorted[0].bpm);
  const maxBpm = toBeat(sorted[sorted.length - 1].bpm);
  return {
    quarterBpm,
    beatBpm: toBeat(quarterBpm),
    minBpm,
    maxBpm,
    changes: items.length - 1,
    varies: Math.round(maxBpm) !== Math.round(minBpm),
    beat,
    ppq: piece.ppq,
  };
}

/** The speed (percent) that makes the reference tempo `bpm` beats a minute. */
export function speedForBpm(bpm, ref) {
  return clampSpeed((Number(bpm) / ref.beatBpm) * 100);
}

/** Beats a minute heard at a speed (percent), for a reference tempo. */
export function bpmAtSpeed(ref, pct) {
  return (ref.beatBpm * pct) / 100;
}

/** The whole BPM range a reference tempo can reach within the speed limits. */
export function bpmRange(ref) {
  return { min: Math.ceil(bpmAtSpeed(ref, SPEED_MIN) - 1e-9), max: Math.floor(bpmAtSpeed(ref, SPEED_MAX) + 1e-9) };
}

/**
 * Tap tempo: tap on the beat, and it tells you the tempo (the average gap of the last taps).
 * A pause longer than 2 s, or a gap much longer or shorter than the others, starts over.
 */
export class TapTempo {
  constructor({ resetMs = 2000, keep = 6 } = {}) {
    this.resetMs = resetMs;
    this.keep = keep;
    this.times = [];
  }

  /** Average gap between the taps kept, in ms (null before the second tap). */
  get interval() {
    const t = this.times;
    return t.length < 2 ? null : (t[t.length - 1] - t[0]) / (t.length - 1);
  }

  /** A tap at `ms` (a performance.now() time). Returns beats a minute, or null until there are two taps. */
  tap(ms) {
    const last = this.times[this.times.length - 1];
    if (last != null) {
      const gap = ms - last;
      const avg = this.interval;
      if (!(gap > 0) || gap > this.resetMs || (avg && (gap > avg * 1.8 || gap < avg / 1.8))) this.times = [];
    }
    this.times.push(ms);
    if (this.times.length > this.keep + 1) this.times.shift();
    const iv = this.interval;
    return iv ? 60000 / iv : null;
  }

  reset() {
    this.times = [];
  }
}

/** The next click inside the bars at or after `tick`: { tick, level } (level 2 = beat 1, 1 = a beat, 0 = in between). */
function clickInBars(bars, tick, subdivide) {
  for (let i = barIndexAt(bars, Math.max(0, tick)); i < bars.length; i++) {
    const bar = bars[i];
    const beat = beatOf(bar);
    const step = subdivide ? beat.subTicks : beat.ticks;
    const k = Math.max(0, Math.ceil((Math.max(tick, bar.startTick) - bar.startTick) / step - 1e-6));
    const t = Math.round(bar.startTick + k * step);
    if (t < bar.endTick) {
      const off = t - bar.startTick;
      return { tick: t, level: off === 0 ? 2 : off % beat.ticks === 0 ? 1 : 0 };
    }
  }
  return null;
}

/**
 * Where the metronome clicks next in a pass, at or after `tick`: first the count-in (before rangeStart, in the
 * beat of the first bar), then the beats of every bar up to rangeEnd. With `subdivide`, the in-between notes
 * too (the eighths in 4/4 and 6/8). Returns { tick, level, countIn } or null at the end of the pass.
 * pass: { rangeStart, rangeEnd, countInTicks, fromBar }
 */
export function nextClick(bars, pass, tick, { subdivide = false } = {}) {
  const { rangeStart, rangeEnd, countInTicks = 0, fromBar = 1 } = pass;
  if (countInTicks > 0 && tick < rangeStart) {
    const first = bars[Math.max(0, Math.min(bars.length - 1, fromBar - 1))];
    const beat = beatOf(first);
    const step = subdivide ? beat.subTicks : beat.ticks;
    const base = rangeStart - countInTicks;
    const k = Math.max(0, Math.ceil((tick - base) / step - 1e-6));
    const t = Math.round(base + k * step);
    if (t < rangeStart) {
      const off = (t - base) % (first.endTick - first.startTick);
      return { tick: t, level: off === 0 ? 2 : off % beat.ticks === 0 ? 1 : 0, countIn: true };
    }
  }
  const c = clickInBars(bars, Math.max(tick, rangeStart), subdivide);
  if (!c || c.tick >= rangeEnd) return null;
  return { ...c, countIn: false };
}
