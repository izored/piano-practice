// SPDX-License-Identifier: GPL-3.0-or-later
// One key = one note. Many digital pianos send every key twice when a Dual / Layer voice is on
// (for example MAIN on channel 1 and LAYER on channel 2). Without this, play-along would count
// the second copy as a wrong key. Split voices use other channels for other keys, which is fine.
// Pure logic (no DOM), tested in Node.

const SAME_PRESS_MS = 40; // a copy on another channel arrives within a few milliseconds

export class KeyFilter {
  constructor() {
    this.down = new Map(); // pitch -> { channel, time } of the note-on we passed on
    this.copies = new Map(); // pitch -> Set of channels whose copy we swallowed
    this.duplicates = 0; // how many copies we swallowed (to tell the player why)
    this.lastDuplicate = 0; // when the last copy came (performance.now)
  }

  /** A note-on: true if it is a real key press, false if it is a copy on another channel. */
  noteOn(pitch, channel = 0, time = 0) {
    const d = this.down.get(pitch);
    if (d && d.channel !== channel && time - d.time <= SAME_PRESS_MS) {
      if (!this.copies.has(pitch)) this.copies.set(pitch, new Set());
      this.copies.get(pitch).add(channel);
      this.duplicates++;
      this.lastDuplicate = time;
      return false;
    }
    this.down.set(pitch, { channel, time });
    this.copies.delete(pitch); // a new real press: forget copies left from before
    return true;
  }

  /** A note-off: true if it releases the key, false if it only ends a swallowed copy. */
  noteOff(pitch, channel = 0) {
    const copies = this.copies.get(pitch);
    if (copies && copies.has(channel)) {
      copies.delete(channel);
      if (!copies.size) this.copies.delete(pitch);
      return false;
    }
    // the key itself (or a note-off we cannot place: release it rather than leave it stuck).
    // Copies stay listed until their own note-off, or until the next real press of this key.
    this.down.delete(pitch);
    return true;
  }

  clear() {
    this.down.clear();
    this.copies.clear();
    this.duplicates = 0;
    this.lastDuplicate = 0;
  }
}

/** Windows numbers a second instance of a device ("2- DYNATONE Digital Piano"): same piano. */
export function sameDevice(a, b) {
  const norm = (s) => String(s || '').replace(/^\s*\d+\s*-\s*/, '').trim().toLowerCase();
  return !!a && !!b && norm(a) === norm(b);
}
