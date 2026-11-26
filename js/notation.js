// SPDX-License-Identifier: GPL-3.0-or-later
// Turns the piece's MIDI notes into simple notation: per bar and hand, a sequence of chords and
// rests with standard durations (tied where needed). Right hand on the upper staff, left hand on
// the lower one; each staff gets a treble or bass clef from its pitch range.
// It is a simplified transcription (one voice per hand), good enough to follow along.
// Pure logic (no DOM), tested in Node. js/notation-view.js draws it with VexFlow.

const SHARPS = ['c', 'c#', 'd', 'd#', 'e', 'f', 'f#', 'g', 'g#', 'a', 'a#', 'b'];
const FLATS = ['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'];
const MAJOR = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };

// durations in 32nd notes -> VexFlow duration and dots
const VALUES = [
  [32, 'w', 0], [24, 'h', 1], [16, 'h', 0], [12, 'q', 1], [8, 'q', 0],
  [6, '8', 1], [4, '8', 0], [3, '16', 1], [2, '16', 0], [1, '32', 0],
];

export function vexKey(pitch, preferFlats) {
  return (preferFlats ? FLATS : SHARPS)[pitch % 12] + '/' + (Math.floor(pitch / 12) - 1);
}

export function keySpec(key) {
  return MAJOR[String(Math.max(-7, Math.min(7, key.sharpsFlats || 0)))] || 'C';
}

/**
 * Split a length (32nds) starting at `pos` (32nds from the bar start) into note values,
 * breaking at the beat when a value starts off the beat, so syncopations read clearly.
 */
export function splitDuration(pos, len, beatUnits) {
  const out = [];
  while (len > 0) {
    let room = len;
    const offBeat = pos % beatUnits;
    if (offBeat) room = Math.min(room, beatUnits - offBeat);
    const v = VALUES.find(([u]) => u <= room) || VALUES[VALUES.length - 1];
    out.push({ units: v[0], duration: v[1], dots: v[2] });
    pos += v[0];
    len -= v[0];
  }
  return out;
}

/** Group a hand's notes of one bar into chords (onsets within ppq/12 of each other). */
function chordsOf(notes, ppq) {
  const gap = Math.max(1, Math.round(ppq / 12));
  const out = [];
  let cur = null;
  for (const n of notes) {
    if (cur && n.startTick - cur.last <= gap) {
      cur.notes.push(n);
      cur.last = n.startTick;
    } else {
      cur = { start: n.startTick, last: n.startTick, notes: [n] };
      out.push(cur);
    }
  }
  return out;
}

/**
 * Build notation for bars [fromBar, toBar] (1-based).
 * Returns { key, clefs: { R, L }, bars: [{ number, numerator, denominator, staves: { R: events, L: events } }] }
 * event: { rest, keys, pieces: [{ duration, dots, tieToNext }], startTick, noteIds, tiedFromPrev }
 */
export function buildNotation(piece, fromBar, toBar) {
  const { ppq, bars } = piece;
  const unit = ppq / 8; // a 32nd note
  const q = (t) => Math.round(t / unit);
  const first = Math.max(1, fromBar);
  const last = Math.min(bars.length, toBar);
  const out = { key: keySpec(piece.key), clefs: {}, bars: [] };

  for (const hand of ['R', 'L']) {
    const handNotes = piece.notes.filter((n) => n.hand === hand);
    const inSystem = handNotes.filter((n) => n.bar >= first - 1 && n.bar <= last - 1);
    const avg = inSystem.length ? inSystem.reduce((s, n) => s + n.pitch, 0) / inSystem.length : hand === 'R' ? 72 : 48;
    out.clefs[hand] = hand === 'R' ? (avg < 57 ? 'bass' : 'treble') : avg >= 62 ? 'treble' : 'bass';
  }

  const carry = { R: null, L: null }; // notes held over the bar line: { keys, end (32nds, absolute), ids }
  // a note held into the first bar of the system starts from the bar before
  for (const hand of ['R', 'L']) {
    const prevBar = bars[first - 2];
    if (!prevBar) continue;
    const held = piece.notes.filter((n) => n.hand === hand && n.startTick < prevBar.endTick && n.endTick > prevBar.endTick + unit / 2 && n.startTick >= prevBar.startTick);
    if (held.length) carry[hand] = { keys: held.map((n) => n.pitch), end: Math.max(...held.map((n) => q(n.endTick))), ids: held.map((n) => n.id) };
  }

  for (let b = first; b <= last; b++) {
    const bar = bars[b - 1];
    const b0 = q(bar.startTick);
    const b1 = q(bar.endTick);
    const beatUnits = Math.max(1, Math.round(bar.beatTicks / unit));
    const entry = { number: b, numerator: bar.numerator, denominator: bar.denominator, startTick: bar.startTick, staves: {} };

    for (const hand of ['R', 'L']) {
      const notes = piece.notes.filter((n) => n.hand === hand && n.bar === b - 1);
      const chords = chordsOf(notes, ppq).map((c) => ({
        start: Math.min(b1 - 1, Math.max(b0, q(c.start))),
        end: Math.max(...c.notes.map((n) => q(n.endTick))),
        keys: [...new Set(c.notes.map((n) => n.pitch))].sort((x, y) => x - y),
        ids: c.notes.map((n) => n.id),
        startTick: c.start,
      }));
      // two chords quantised onto the same spot: merge them
      for (let i = chords.length - 1; i > 0; i--) {
        if (chords[i].start === chords[i - 1].start) {
          const a = chords[i - 1], c = chords[i];
          a.keys = [...new Set([...a.keys, ...c.keys])].sort((x, y) => x - y);
          a.ids.push(...c.ids);
          a.end = Math.max(a.end, c.end);
          chords.splice(i, 1);
        }
      }
      const held = carry[hand];
      carry[hand] = null;
      if (held && held.end > b0 && !(chords[0] && chords[0].start === b0)) {
        chords.unshift({ start: b0, end: held.end, keys: held.keys, ids: held.ids, tiedFromPrev: true, startTick: bar.startTick });
      }

      const events = [];
      let pos = b0;
      const pushRest = (from, to) => {
        if (to <= from) return;
        if (from === b0 && to === b1) {
          events.push({ rest: true, wholeBar: true, pieces: [{ duration: 'w', dots: 0 }], startTick: bar.startTick, noteIds: [] });
          return;
        }
        let p = from;
        for (const piece of splitDuration(from - b0, to - from, beatUnits)) {
          events.push({ rest: true, pieces: [{ duration: piece.duration, dots: piece.dots }], startTick: p * unit, noteIds: [] });
          p += piece.units;
        }
      };
      chords.forEach((c, i) => {
        pushRest(pos, c.start);
        const next = i + 1 < chords.length ? chords[i + 1].start : b1;
        const end = Math.max(c.start + 1, Math.min(c.end, next, b1));
        const pieces = splitDuration(c.start - b0, end - c.start, beatUnits).map((p, k, all) => ({ duration: p.duration, dots: p.dots, tieToNext: k < all.length - 1 }));
        const ev = { rest: false, keys: c.keys, pieces, startTick: c.startTick, noteIds: c.ids, tiedFromPrev: !!c.tiedFromPrev };
        events.push(ev);
        pos = end;
        // held past the bar line, with nothing new right at the start of the next bar
        if (i === chords.length - 1 && c.end > b1) {
          ev.pieces[ev.pieces.length - 1].tieToNext = true;
          carry[hand] = { keys: c.keys, end: c.end, ids: c.ids };
        }
      });
      pushRest(pos, b1);
      entry.staves[hand] = events;
    }
    out.bars.push(entry);
  }
  return out;
}
