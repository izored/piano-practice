// SPDX-License-Identifier: GPL-3.0-or-later
// Play-along mode: the music runs in time at the chosen tempo and every note you are meant to
// play is scored: on time, early, late or missed. Keys that match no note are counted as wrong.
// With `score: false` the same engine drives the Listen playback.
// Pure logic (no DOM), tested in Node.

export const KINDS = ['ontime', 'early', 'late', 'missed'];
const GRACE = 0.05; // s: wait a little longer before calling a note missed (frame vs key timestamps)

/** Timing windows in real seconds, scaled with the length of a beat at the current tempo. */
export function timingWindows(beatSec, leniency = 1) {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  return {
    onTime: clamp(0.1 * beatSec, 0.06, 0.12) * leniency,
    ok: clamp(0.3 * beatSec, 0.18, 0.35) * leniency,
  };
}

function freshStats(total) {
  return { ontime: 0, early: 0, late: 0, missed: 0, wrong: 0, offsetSum: 0, offsetCount: 0, total };
}

export class PlayAlongEngine {
  constructor(piece, { score = true } = {}) {
    this.piece = piece;
    this.score = score;
    this.listeners = {};
    this.paused = true;
    this.latencyMs = 0; // subtracted from key-press times (audio output + display delay)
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
    this.tail = null;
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
    this.finishTail();
    this.clock = this.rangeStart - this.countInTicks;
    this.results = new Map();
    this.missIdx = 0;
    this.done = false;
    this.finished = false;
    this.lastNow = null;
    this.stats = freshStats(this.expected.length);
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

  /** Ticks per second (at the practice tempo). The count-in runs at the tempo of the first bar. */
  tps(tick = this.clock) {
    return this.piece.tempoMap.ticksPerSecond(Math.max(this.rangeStart, tick)) * this.options.tempo;
  }

  /** Score time in seconds, extended before the range at the first bar's tempo (count-in). */
  sec(tick) {
    const tm = this.piece.tempoMap;
    if (tick >= this.rangeStart) return tm.tickToSec(tick);
    return tm.tickToSec(this.rangeStart) - (this.rangeStart - tick) / tm.ticksPerSecond(this.rangeStart);
  }

  /** Seconds of real time between two ticks at the current tempo. */
  realSec(fromTick, toTick) {
    return (this.sec(toTick) - this.sec(fromTick)) / this.options.tempo;
  }

  windowsAt(tick) {
    const beatSec = 60 / this.piece.tempoMap.bpmAt(Math.max(this.rangeStart, tick)) / this.options.tempo;
    return timingWindows(beatSec, this.options.leniency);
  }

  secToTicks(sec) {
    return sec * this.tps();
  }

  /** The clock at a given performance.now() time (MIDI events carry their own timestamps). */
  clockAt(time) {
    if (this.paused || this.lastNow == null || time == null) return this.clock;
    return this.clock + ((time - this.latencyMs - this.lastNow) / 1000) * this.tps();
  }

  update(dt, now = performance.now()) {
    if (this.paused || this.done) {
      this.lastNow = now;
      return;
    }
    this.clock += dt * this.tps();
    this.lastNow = now;
    if (this.score) this.markMisses();
    this.updateTail();
    if (this.options.loop) {
      // Loop exactly at the range end so the beat stays even; the last notes are still
      // judged for a moment during the next count-in (the "tail").
      if (this.clock >= this.rangeEnd) this.loopAround();
    } else {
      const tail = this.score ? this.secToTicks(this.windowsAt(this.rangeEnd).ok + GRACE) : 0;
      if (this.clock >= this.rangeEnd + tail) this.endPass();
    }
  }

  markMisses() {
    while (this.missIdx < this.expected.length) {
      const n = this.expected[this.missIdx];
      if (this.clock < n.startTick) break;
      if (this.realSec(n.startTick, this.clock) <= this.windowsAt(n.startTick).ok + GRACE) break;
      if (!this.results.has(n.id)) this.judge(n, { kind: 'missed' });
      this.missIdx++;
    }
  }

  judge(note, result, pass = this) {
    pass.results.set(note.id, result);
    pass.stats[result.kind]++;
    if (result.offset != null) {
      pass.stats.offsetSum += result.offset;
      pass.stats.offsetCount++;
    }
    const r = { note, kind: result.kind, offsetMs: result.offset != null ? result.offset * 1000 : null };
    this.emit('result', r);
    return r;
  }

  loopAround() {
    // carry the overshoot in seconds: the bar after the range may have another tempo
    const overflowSec = (this.clock - this.rangeEnd) / this.tps(this.rangeEnd - 1);
    // keep the finished pass open for its last notes
    this.tail = this.score ? { results: this.results, stats: this.stats, missIdx: this.missIdx, loop: this.loopCount, elapsed: 0 } : null;
    if (!this.score) this.emitPass({ ...this.stats, loop: this.loopCount });
    this.loopCount++;
    const tail = this.tail;
    this.tail = null; // restart() must not close it
    this.restart();
    this.tail = tail;
    this.clock += overflowSec * this.tps(this.rangeStart);
    this.emit('loop', this.loopCount);
  }

  /** Real seconds since the previous pass ended (we are in the next count-in). */
  tailSec(tick) {
    return (tick - (this.rangeStart - this.countInTicks)) / this.tps(this.rangeStart);
  }

  updateTail() {
    if (!this.tail) return;
    if (this.tailSec(this.clock) > this.windowsAt(this.rangeEnd - 1).ok + GRACE) this.finishTail();
  }

  /** Close the previous pass: every note not played is missed, then report it. */
  finishTail() {
    const t = this.tail;
    if (!t) return;
    this.tail = null;
    for (const n of this.expected) if (!t.results.has(n.id)) this.judge(n, { kind: 'missed' }, t);
    this.emitPass(this.summary(t.stats, t.loop));
  }

  endPass() {
    if (this.score) for (const n of this.expected) if (!this.results.has(n.id)) this.judge(n, { kind: 'missed' });
    this.finished = true;
    const summary = this.summary(this.stats, this.loopCount);
    this.emitPass(summary);
    this.done = true;
    this.paused = true;
    this.emit('done', summary);
  }

  emitPass(summary) {
    this.emit('pass', summary);
  }

  summary(stats, loop) {
    return { ...stats, accuracy: accuracyOf(stats), meanOffsetMs: stats.offsetCount ? (stats.offsetSum / stats.offsetCount) * 1000 : null, loop };
  }

  /** Share of judged notes played (wrong keys count against it). */
  get accuracy() {
    return accuracyOf(this.stats);
  }

  /** Average timing in ms: negative = you play ahead of the beat, positive = behind. */
  get meanOffsetMs() {
    return this.stats.offsetCount ? (this.stats.offsetSum / this.stats.offsetCount) * 1000 : null;
  }

  /**
   * Find the note a key press belongs to: the earliest open note of that pitch inside the
   * window, unless a later one is clearly on time. (Picking the closest instead lets a late
   * press steal the next repeated note and reports dragging as rushing.)
   */
  match(pitch, t, results, w, offsetOf = (n) => this.realSec(n.startTick, t)) {
    let earliest = null;
    let onTime = null;
    for (let i = 0; i < this.expected.length; i++) {
      const n = this.expected[i];
      const off = offsetOf(n); // seconds; negative = early
      if (off < -w.ok * 2) break;
      if (n.pitch !== pitch || results.has(n.id)) continue;
      if (Math.abs(off) > w.ok) continue;
      if (!earliest) earliest = { n, off };
      if (Math.abs(off) <= w.onTime && (!onTime || Math.abs(off) < Math.abs(onTime.off))) onTime = { n, off };
    }
    if (onTime && earliest && Math.abs(earliest.off) > w.onTime) return onTime;
    return earliest;
  }

  noteOn(pitch, time) {
    if (!this.score || this.paused || this.done) return null;
    const t = this.clockAt(time);
    const w = this.windowsAt(t);
    const classify = (off) => (Math.abs(off) <= w.onTime ? 'ontime' : off < 0 ? 'early' : 'late');

    // the last notes of the previous pass, while its tail is open
    if (this.tail) {
      const since = this.tailSec(t);
      const m = this.match(pitch, t, this.tail.results, this.windowsAt(this.rangeEnd - 1), (n) => this.realSec(n.startTick, this.rangeEnd) + since);
      if (m) return this.judge(m.n, { kind: classify(m.off), offset: m.off }, this.tail);
    }
    const m = this.match(pitch, t, this.results, w);
    if (m) return this.judge(m.n, { kind: classify(m.off), offset: m.off });

    // Keys of the other hand near this moment are not mistakes (you may play hands together).
    for (const o of this.others) {
      if (o.startTick > t + this.secToTicks(w.ok) * 2) break;
      if (o.pitch === pitch && Math.abs(this.realSec(o.startTick, t)) <= w.ok) return null;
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
    for (let i = Math.max(0, this.missIdx - 8); i < this.expected.length; i++) {
      const n = this.expected[i];
      if (n.startTick > this.clock + ahead) break;
      if (n.endTick > this.clock && !this.results.has(n.id)) out.push(n);
    }
    return out;
  }
}

function accuracyOf(s) {
  const hits = s.ontime + s.early + s.late;
  const judged = hits + s.missed + s.wrong;
  return judged ? hits / judged : null;
}
