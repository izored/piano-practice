// SPDX-License-Identifier: GPL-3.0-or-later
// Plays a list of notes as the practice clock passes them (other-hand accompaniment, Listen).
// The clock is driven by the practice engine; this only follows it.

export class NotePlayer {
  constructor(sound) {
    this.sound = sound;
    this.notes = [];
    this.idx = 0;
    this.active = new Map(); // pitch -> time (ms) to release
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
      if (limit - n.startTick > maxLag) continue;
      this.sound.noteOn(n.pitch, n.velocity);
      const ms = ((tempoMap.tickToSec(n.endTick) - tempoMap.tickToSec(n.startTick)) / tempo) * 1000;
      this.active.set(n.pitch, now + Math.max(60, ms - 15));
    }
    this.lastLimit = limit;
    for (const [pitch, offAt] of this.active) {
      if (offAt <= now) {
        this.sound.noteOff(pitch);
        this.active.delete(pitch);
      }
    }
  }

  /** Pitches sounding right now (to light the keys during Listen). */
  get sounding() {
    return this.active;
  }

  stop() {
    for (const pitch of this.active.keys()) this.sound.noteOff(pitch);
    this.active.clear();
  }
}
