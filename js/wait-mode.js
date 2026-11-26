// SPDX-License-Identifier: GPL-3.0-or-later
// Wait mode: the music flows at the chosen tempo, but stops at each note or chord
// until you play it. Playing ahead is allowed: the cursor jumps forward to you.
// Pure logic (no DOM), so it can be tested in Node.

/**
 * Group the selected hands' notes into steps (a single note or a chord).
 * Notes whose onsets are within `ppq/12` ticks of each other (chained) form one chord,
 * so rolled chords and slightly humanised MIDI still count as one step.
 */
export function buildSteps(piece, { hands, fromBar = 1, toBar = Infinity }) {
  const { ppq, bars } = piece;
  const first = Math.max(1, Math.min(fromBar, bars.length));
  const last = Math.max(first, Math.min(toBar, bars.length));
  const rangeStart = bars[first - 1].startTick;
  const rangeEnd = bars[last - 1].endTick;
  const gap = Math.max(1, Math.round(ppq / 12));
  const maxSpan = ppq / 2;

  const chosen = piece.notes.filter((n) => hands.has(n.hand) && n.startTick >= rangeStart && n.startTick < rangeEnd);
  const others = piece.notes.filter((n) => !hands.has(n.hand));

  const steps = [];
  let cur = null;
  for (const n of chosen) {
    if (cur && n.startTick - cur.lastTick <= gap && n.startTick - cur.tick <= maxSpan) {
      cur.notes.push(n);
      cur.lastTick = n.startTick;
    } else {
      cur = { tick: n.startTick, lastTick: n.startTick, notes: [n] };
      steps.push(cur);
    }
  }
  steps.forEach((s, i) => {
    s.index = i;
    s.bar = s.notes[0].bar;
    s.pitches = new Set(s.notes.map((n) => n.pitch));
    s.handOf = new Map();
    for (const n of s.notes) {
      const prev = s.handOf.get(n.pitch);
      s.handOf.set(n.pitch, prev && prev !== n.hand ? 'B' : n.hand);
    }
    // Keys of the other hand that are sounding or about to sound here: pressing them is
    // not counted as a mistake, so you can play hands together while practising one.
    s.neutral = new Set();
    for (const o of others) {
      if (o.startTick <= s.tick + ppq && o.endTick > s.tick - ppq / 2 && !s.pitches.has(o.pitch)) s.neutral.add(o.pitch);
    }
  });
  return { steps, rangeStart, rangeEnd, fromBar: first, toBar: last };
}

export class WaitEngine {
  constructor(piece) {
    this.piece = piece;
    this.held = new Set();
    this.listeners = {};
    this.options = { hands: new Set(['R', 'L']), fromBar: 1, toBar: piece.bars.length, loop: true, tempo: 1, strict: true };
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
    const built = buildSteps(this.piece, this.options);
    this.steps = built.steps;
    this.rangeStart = built.rangeStart;
    this.rangeEnd = built.rangeEnd;
    this.options.fromBar = built.fromBar;
    this.options.toBar = built.toBar;
    this.loopCount = 0;
    this.restart();
  }

  setTempo(tempo) {
    this.options.tempo = tempo;
  }

  setLoop(loop) {
    this.options.loop = loop;
    if (loop && this.done) this.restart();
  }

  restart() {
    this.index = 0;
    this.finished = this.steps.length === 0; // all steps played, cursor running to the end of the range
    this.done = this.steps.length === 0; // stopped at the end (loop off)
    this.stats = { hits: 0, wrong: 0, skipped: 0 };
    const leadIn = this.piece.bars[0] ? this.piece.bars[0].endTick - this.piece.bars[0].startTick : this.piece.ppq * 4;
    this.clock = this.steps.length ? Math.max(this.rangeStart, this.steps[0].tick - leadIn) : this.rangeStart;
    this.activate();
    this.emit('restart', this);
  }

  activate() {
    this.fresh = new Set();
    this.wrongHeld = new Set();
    this.stepWrong = 0;
    this.stepStartedAt = null;
  }

  get step() {
    return this.finished ? null : this.steps[this.index];
  }

  /** Has the cursor reached the current step (i.e. are we waiting for you)? */
  get waiting() {
    const s = this.step;
    return !!s && this.clock >= s.tick;
  }

  noteOn(pitch, now = performance.now()) {
    this.held.add(pitch);
    const s = this.step;
    if (!s) return;
    if (s.pitches.has(pitch)) {
      this.fresh.add(pitch);
    } else if (!s.neutral.has(pitch)) {
      this.wrongHeld.add(pitch);
      this.stepWrong++;
      this.stats.wrong++;
      this.emit('wrong', { pitch, step: s });
    }
    this.check(now);
  }

  noteOff(pitch, now = performance.now()) {
    this.held.delete(pitch);
    this.fresh.delete(pitch);
    const hadWrong = this.wrongHeld.delete(pitch);
    if (hadWrong) this.check(now);
  }

  /** Release everything (e.g. device disconnected). */
  allOff() {
    this.held.clear();
    this.fresh.clear();
    this.wrongHeld.clear();
  }

  check(now) {
    const s = this.step;
    if (!s) return;
    for (const p of s.pitches) if (!this.fresh.has(p)) return;
    if (this.options.strict && this.wrongHeld.size) return;
    this.complete(now, false);
  }

  complete(now, skipped) {
    const s = this.step;
    if (!s) return;
    if (skipped) this.stats.skipped++;
    else this.stats.hits++;
    const jump = Math.max(0, s.tick - this.clock); // played ahead of the cursor: it jumps to you
    const result = { step: s, wrong: this.stepWrong, skipped, jump, waitedMs: this.stepStartedAt == null ? 0 : now - this.stepStartedAt };
    if (this.clock < s.tick) this.clock = s.tick;
    this.index++;
    this.activate();
    if (this.index >= this.steps.length) this.finished = true;
    this.emit('step', result);
  }

  skip() {
    this.complete(performance.now(), true);
  }

  back() {
    if (this.finished && this.steps.length) {
      this.finished = false;
      this.done = false;
      this.index = this.steps.length;
    }
    if (this.index > 0) this.index--;
    this.clock = this.steps.length ? this.steps[this.index].tick : this.rangeStart;
    this.activate();
  }

  /** Advance the cursor. dt in seconds. */
  update(dt, now = performance.now()) {
    if (this.done) return;
    const tps = this.piece.tempoMap.ticksPerSecond(this.clock) * this.options.tempo;
    const limit = this.finished ? this.rangeEnd : this.steps[this.index].tick;
    this.clock = Math.min(limit, this.clock + dt * tps);
    if (!this.finished && this.clock >= limit && this.stepStartedAt == null) this.stepStartedAt = now;
    if (this.finished && this.clock >= this.rangeEnd) {
      if (this.options.loop && this.steps.length) {
        this.loopCount++;
        const loops = this.loopCount;
        this.restart();
        this.loopCount = loops;
        this.emit('loop', loops);
      } else {
        this.done = true;
        this.emit('done', this.stats);
      }
    }
  }
}
