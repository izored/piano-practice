// SPDX-License-Identifier: GPL-3.0-or-later
// Plays a list of notes, and the sustain pedal, as the practice clock passes them (other-hand
// accompaniment, Listen). The clock is driven by the practice engine; this only follows it.

export class NotePlayer {
  constructor(sound) {
    this.sound = sound;
    this.notes = [];
    this.idx = 0;
    this.active = new Map(); // pitch -> { offAt (ms), hand }
    this.lastLimit = -Infinity;
    this.pedal = []; // [{ tick, controller, value }]
    this.pIdx = 0;
    this.pedalState = new Map(); // controller -> value we last sent
  }

  setNotes(notes) {
    this.stop();
    this.notes = [...notes].sort((a, b) => a.startTick - b.startTick);
    this.idx = 0;
    this.lastLimit = -Infinity;
  }

  /** Pedal events (sustain 64, sostenuto 66, soft 67) to play along with the notes. */
  setPedal(events) {
    this.releasePedal();
    this.pedal = [...events].sort((a, b) => a.tick - b.tick || a.value - b.value);
    // carry on from where the music is, without replaying the changes already passed; the pedal
    // in force there is pressed again when the music moves on
    let p = 0;
    while (p < this.pedal.length && this.pedal[p].tick <= this.lastLimit) p++;
    this.pIdx = p;
    this.resync = p > 0;
  }

  /**
   * Jump: forget what was playing and continue from this tick (the pedal is set as it is there).
   * quiet: the music is not moving (paused, or Listen is playing): press the pedal only once it goes on.
   */
  seek(tick, { quiet = false } = {}) {
    this.stop();
    let lo = 0, hi = this.notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.notes[mid].startTick < tick) lo = mid + 1;
      else hi = mid;
    }
    this.idx = lo;
    this.lastLimit = tick;
    // the pedal in force just before this tick
    const state = new Map();
    let p = 0;
    while (p < this.pedal.length && this.pedal[p].tick < tick) {
      state.set(this.pedal[p].controller, this.pedal[p].value);
      p++;
    }
    this.pIdx = p;
    this.resync = quiet; // stop() set it; quiet leaves the press for when the music moves
    if (quiet) return;
    for (const [controller, value] of state) if (value >= 64) this.sendPedal(controller, value);
  }

  sendPedal(controller, value) {
    if ((this.pedalState.get(controller) ?? 0) === value) return;
    this.pedalState.set(controller, value);
    if (this.sound.cc) this.sound.cc(controller, value);
  }

  /**
   * Play every note and pedal change at or before `limit` (a tick).
   * tempo: playback speed factor, so note lengths follow the practice tempo.
   * maxLag: notes more than this many ticks behind are skipped (after a jump forward).
   */
  update(limit, now, { tempoMap, tempo, maxLag }) {
    if (limit < this.lastLimit - 1) this.seek(limit);
    else if (this.resync && limit > this.lastLimit) {
      // stopped (pause, Listen, hidden window) and the music goes on again: press the pedal
      // again if it is down here. Not while paused (the clock has not moved).
      const state = new Map();
      for (let p = 0; p < this.pIdx; p++) state.set(this.pedal[p].controller, this.pedal[p].value);
      for (const [controller, value] of state) if (value >= 64) this.sendPedal(controller, value);
      this.resync = false;
    }
    // pedal first: a release at a change point clears the old harmony before the new notes
    while (this.pIdx < this.pedal.length && this.pedal[this.pIdx].tick <= limit) {
      const e = this.pedal[this.pIdx++];
      this.sendPedal(e.controller, e.value);
    }
    while (this.idx < this.notes.length && this.notes[this.idx].startTick <= limit) {
      const n = this.notes[this.idx++];
      // After a jump forward, don't fire everything at once: skip notes that are over and
      // let notes that are still sounding (a held bass) play for what is left of them.
      const late = limit - n.startTick > maxLag;
      if (late && n.endTick <= limit) continue;
      const from = late ? limit : n.startTick;
      this.sound.noteOn(n.pitch, n.velocity);
      const ms = ((tempoMap.tickToSec(n.endTick) - tempoMap.tickToSec(from)) / tempo) * 1000;
      this.active.set(n.pitch, { offAt: now + Math.max(60, ms - 15), hand: n.hand });
    }
    this.lastLimit = limit;
    for (const [pitch, a] of this.active) {
      if (a.offAt <= now) {
        this.sound.noteOff(pitch);
        this.active.delete(pitch);
      }
    }
  }

  /** Pitch -> hand of the notes sounding right now (to light the keys). */
  get sounding() {
    const m = new Map();
    for (const [pitch, a] of this.active) m.set(pitch, a.hand);
    return m;
  }

  /** Is the sustain pedal down right now? */
  get sustained() {
    return (this.pedalState.get(64) ?? 0) >= 64;
  }

  releasePedal() {
    for (const [controller, value] of this.pedalState) if (value >= 64) this.sendPedal(controller, 0);
  }

  stop() {
    this.releasePedal();
    this.resync = true;
    for (const pitch of this.active.keys()) this.sound.noteOff(pitch);
    this.active.clear();
  }
}
