// SPDX-License-Identifier: GPL-3.0-or-later
// Play-along mode: the music runs in time at the chosen tempo and every note you are meant to
// play is scored: on time, early, late or missed. Keys that match no note are counted as wrong.
// With `score: false` the same engine drives the Listen playback.
// Pure logic (no DOM), tested in Node.

export const KINDS = ['ontime', 'early', 'late', 'missed'];

/** Timing windows in real seconds, scaled with the length of a beat at the current tempo. */
export function timingWindows(beatSec, leniency = 1) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    onTime: clamp(0.09 * beatSec, 0.05, 0.12) * leniency,
    ok: clamp(0.3 * beatSec, 0.18, 0.35) * leniency,
  };
}

export class PlayAlongEngine {
  constructor(piece, { score = true } = {}) {
    this.piece = piece;
    this.score = score;
    this.listeners = {};
    this.paused = true;
    this.options = { hands: new Set(['R', 'L']), fromBar: 1, toBar: piece.bars.length, loop: true, tempo: 1, countIn: 1, leniency: 1 };
    this.loopCount = 0;
    this.configure({});
  }

  on(event, fn) {
    (this.listeners[event] ||= []).push(fn);
  }

  emit(event, data) {
    for (const fn of this.listeners[event] || []) fn(data);
  }

  configure(opts) {
    Object.assign(this.options, opts);
    const { bars } = this.piece;
    const first = Math.max(1, Math.min(this.options.fromBar, bars.length));
    const last = Math.max(first, Math.min(this.options.toBar, bars.length));
    this.options.fromBar = first;
    this.options.toBar = last;
    this.rangeStart = bars[first - 1].startTick;
    this.rangeEnd = bars[last - 1].endTick;
    const inRange = (n) => n.startTick >= this.rangeStart && n.startTick < this.rangeEnd;
    this.expected = this.piece.notes.filter((n) => this.options.hands.has(n.hand) && inRange(n));
    this.others = this.piece.notes.filter((n) => !this.options.hands.has(n.hand));
    this.loopCount = 0;
    this.restart();
  }

  setTempo(tempo) {
    this.options.tempo = tempo;
  }

  setLoop(loop) {
    this.options.loop = loop;
  }

  get countInTicks() {
    const b = this.piece.bars[this.options.fromBar - 1];
    return Math.round((b.endTick - b.startTick) * (this.options.countIn || 0));
  }

  /** Back to the start of the range (with count-in). Keeps the paused state. */
  restart() {
    this.clock = this.rangeStart - this.countInTicks;
    this.results = new Map();
    this.missIdx = 0;
    this.done = false;
    this.finished = false;
    this.lastNow = null;
    this.stats = { ontime: 0, early: 0, late: 0, missed: 0, wrong: 0, offsetSum: 0, offsetCount: 0, total: this.expected.length };
    this.emit('restart', this);
  }

  start() {
    if (this.done) this.restart();
    this.paused = false;
    this.lastNow = null;
  }

  pause() {
    this.paused = true;
  }

  get step() {
    return null; // no single "current step" in play-along
  }

  get waiting() {
    return false;
  }

  get countingIn() {
    return this.clock < this.rangeStart;
  }

  /** Seconds of real time between two ticks at the current tempo. */
  realSec(fromTick, toTick) {
    const tm = this.piece.tempoMap;
    return (tm.tickToSec(toTick) - tm.tickToSec(fromTick)) / this.options.tempo;
  }

  windowsAt(tick) {
    const beatSec = 60 / this.piece.tempoMap.bpmAt(Math.max(0, tick)) / this.options.tempo;
    return timingWindows(beatSec, this.options.leniency);
  }

  /** The clock at a given performance.now() time (MIDI events carry their own timestamps). */
  clockAt(time) {
    if (this.paused || this.lastNow == null || time == null) return this.clock;
    const tps = this.piece.tempoMap.ticksPerSecond(Math.max(0, this.clock)) * this.options.tempo;
    return this.clock + ((time - this.lastNow) / 1000) * tps;
  }

  update(dt, now = performance.now()) {
    if (this.paused || this.done) {
      this.lastNow = now;
      return;
    }
    const tps = this.piece.tempoMap.ticksPerSecond(Math.max(0, this.clock)) * this.options.tempo;
    this.clock += dt * tps;
    this.lastNow = now;
    if (this.score) this.markMisses();
    const tail = this.score ? this.secToTicks(this.windowsAt(this.rangeEnd).ok) : 0;
    if (this.clock >= this.rangeEnd + tail) this.endPass();
  }

  secToTicks(sec) {
    return sec * this.piece.tempoMap.ticksPerSecond(Math.max(0, this.clock)) * this.options.tempo;
  }

  markMisses() {
    while (this.missIdx < this.expected.length) {
      const n = this.expected[this.missIdx];
      if (this.clock < n.startTick) break;
      const late = this.realSec(n.startTick, this.clock);
      if (late <= this.windowsAt(n.startTick).ok) break;
      if (!this.results.has(n.id)) {
        this.results.set(n.id, { kind: 'missed' });
        this.stats.missed++;
        this.emit('result', { note: n, kind: 'missed' });
      }
      this.missIdx++;
    }
  }

  endPass() {
    if (this.score) {
      for (const n of this.expected) {
        if (!this.results.has(n.id)) {
          this.results.set(n.id, { kind: 'missed' });
          this.stats.missed++;
          this.emit('result', { note: n, kind: 'missed' });
        }
      }
    }
    this.finished = true;
    const summary = { ...this.stats, accuracy: this.accuracy, meanOffsetMs: this.meanOffsetMs, loop: this.loopCount };
    this.emit('pass', summary);
    if (this.options.loop) {
      this.loopCount++;
      this.restart();
      this.emit('loop', this.loopCount);
    } else {
      this.done = true;
      this.paused = true;
      this.emit('done', summary);
    }
  }

  /** Share of judged notes that were played (on time, early or late). */
  get accuracy() {
    const s = this.stats;
    const hits = s.ontime + s.early + s.late;
    const judged = hits + s.missed;
    return judged ? hits / judged : null;
  }

  /** Average timing in ms: negative = you play ahead of the beat, positive = behind. */
  get meanOffsetMs() {
    return this.stats.offsetCount ? (this.stats.offsetSum / this.stats.offsetCount) * 1000 : null;
  }

  noteOn(pitch, time) {
    if (!this.score || this.paused || this.done) return null;
    const t = this.clockAt(time);
    const w = this.windowsAt(t);
    let best = null;
    let bestAbs = Infinity;
    const horizon = t + this.secToTicks(w.ok) * 2;
    for (const n of this.expected) {
      if (n.startTick > horizon) break;
      if (n.pitch !== pitch || this.results.has(n.id)) continue;
      const off = this.realSec(n.startTick, t); // seconds; negative = early
      if (Math.abs(off) <= w.ok && Math.abs(off) < bestAbs) {
        best = n;
        bestAbs = Math.abs(off);
      }
    }
    if (best) {
      const offset = this.realSec(best.startTick, t);
      const kind = Math.abs(offset) <= w.onTime ? 'ontime' : offset < 0 ? 'early' : 'late';
      this.results.set(best.id, { kind, offset });
      this.stats[kind]++;
      this.stats.offsetSum += offset;
      this.stats.offsetCount++;
      const r = { note: best, kind, offsetMs: offset * 1000 };
      this.emit('result', r);
      return r;
    }
    // Keys of the other hand near this moment are not mistakes (you may play hands together).
    for (const o of this.others) {
      if (o.pitch === pitch && Math.abs(this.realSec(o.startTick, t)) <= w.ok) return null;
      if (o.startTick > t + this.secToTicks(w.ok) * 2) break;
    }
    if (t < this.rangeStart - this.secToTicks(w.ok)) return null; // noodling during the count-in
    this.stats.wrong++;
    const r = { pitch, kind: 'wrong', tick: t };
    this.emit('wrong', r);
    return r;
  }

  noteOff() {}

  allOff() {}

  /** Notes of the practised hands that are due right now (for lighting up keys). */
  dueNotes() {
    const w = this.windowsAt(this.clock);
    const ahead = this.secToTicks(Math.min(0.15, w.ok));
    const out = [];
    for (const n of this.expected) {
      if (n.startTick > this.clock + ahead) break;
      if (n.endTick > this.clock && !this.results.has(n.id)) out.push(n);
    }
    return out;
  }
}
