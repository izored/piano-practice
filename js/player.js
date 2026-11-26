// SPDX-License-Identifier: GPL-3.0-or-later
// Plays a list of notes as the practice clock passes them (other-hand accompaniment, Listen).
// The clock is driven by the practice engine; this only follows it.

export class NotePlayer {
  constructor(sound) {
    this.sound = sound;
    this.notes = [];
    this.idx = 0;
    this.active = new Map(); // pitch -> { offAt (ms), hand }
    this.lastLimit = -Infinity;
  }

  setNotes(notes) {
    this.stop();
    this.notes = [...notes].sort((a, b) => a.startTick - b.startTick);
    this.idx = 0;
    this.lastLimit = -Infinity;
  }

  /** Jump: forget what was playing and continue from this tick. */
  seek(tick) {
    this.stop();
    let lo = 0, hi = this.notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.notes[mid].startTick < tick) lo = mid + 1;
      else hi = mid;
    }
    this.idx = lo;
    this.lastLimit = tick;
  }

  /**
   * Play every note that starts at or before `limit` (a tick).
   * tempo: playback speed factor, so note lengths follow the practice tempo.
   * maxLag: notes more than this many ticks behind are skipped (after a jump forward).
   */
  update(limit, now, { tempoMap, tempo, maxLag }) {
    if (limit < this.lastLimit - 1) this.seek(limit);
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

  stop() {
    for (const pitch of this.active.keys()) this.sound.noteOff(pitch);
    this.active.clear();
  }
}
