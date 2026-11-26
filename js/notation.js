// SPDX-License-Identifier: GPL-3.0-or-later
// Turns the piece's MIDI notes into simple notation: per bar and hand, a sequence of chords and
// rests with standard durations (tied where needed). Right hand on the upper staff, left hand on
// the lower one; each staff gets a treble or bass clef per bar (changing only when the hand
// clearly moves). It is a simplified transcription (one voice per hand), good enough to follow
// along; it also tidies MIDI recorded from a real performance (slightly short or early notes).
// Pure logic (no DOM), tested in Node. js/notation-view.js draws it with VexFlow.

import { barIndexAt, spell } from './piece.js';

export { spell };

const LETTER_INDEX = { c: 0, d: 1, e: 2, f: 3, g: 4, a: 5, b: 6 };
const MAJOR = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };

// durations in 32nd notes -> VexFlow duration and dots
const VALUES = [
  [32, 'w', 0], [24, 'h', 1], [16, 'h', 0], [12, 'q', 1], [8, 'q', 0],
  [6, '8', 1], [4, '8', 0], [3, '16', 1], [2, '16', 0], [1, '32', 0],
];

export function vexKey(pitch, key) {
  const s = spell(pitch, key);
  return `${s.letter}${s.acc}/${s.octave}`;
}

/** Diatonic step of a spelled pitch (C4 = 28), to measure how far notes go above or below a staff. */
export function diatonicStep(pitch, key) {
  const s = spell(pitch, key);
  return s.octave * 7 + LETTER_INDEX[s.letter];
}

export function keySpec(key) {
  return MAJOR[String(Math.max(-7, Math.min(7, key.sharpsFlats || 0)))] || 'C';
}

/** Beat length in 32nds: the dotted quarter in 6/8, 9/8, 12/8; otherwise the denominator. */
export function beatUnitsOf(bar) {
  const unit = 32 / bar.denominator;
  return bar.numerator % 3 === 0 && bar.numerator > 3 && bar.denominator >= 8 ? 3 * unit : unit;
}

/**
 * Split a length (32nds) starting at `pos` (32nds from the bar start) into note values,
 * breaking at the beat when a value starts off the beat, so syncopations read clearly.
 */
export function splitDuration(pos, len, beatUnits) {
  const out = [];
  const compound = beatUnits % 3 === 0; // 6/8, 9/8, 12/8: the beat is a dotted quarter
  while (len > 0) {
    let room = len;
    const offBeat = pos % beatUnits;
    if (offBeat) room = Math.min(room, beatUnits - offBeat);
    else if (compound && room > beatUnits) room = Math.floor(room / beatUnits) * beatUnits; // whole beats only
    const v = VALUES.find(([u]) => u <= room) || VALUES[VALUES.length - 1];
    out.push({ units: v[0], duration: v[1], dots: v[2] });
    pos += v[0];
    len -= v[0];
  }
  return out;
}

const prepared = new WeakMap();

/**
 * Per hand: chords with quantised start/end (in 32nds), each assigned to the bar of its rounded
 * start; short gaps before the next chord are closed (legato), long note ends rounded to 16ths.
 * Also a clef per bar, switching only when the hand clearly moves (no flip-flopping).
 */
function prepare(piece) {
  if (prepared.has(piece)) return prepared.get(piece);
  const { ppq, bars } = piece;
  const unit = ppq / 8;
  const gapTicks = Math.max(1, Math.round(ppq / 12));
  const out = { unit, hands: {}, clefs: {} };
  for (const hand of ['R', 'L']) {
    const notes = piece.notes.filter((n) => n.hand === hand);
    const chords = [];
    let cur = null;
    for (const n of notes) {
      if (cur && n.startTick - cur.last <= gapTicks) {
        cur.notes.push(n);
        cur.last = n.startTick;
      } else {
        cur = { first: n.startTick, last: n.startTick, notes: [n] };
        chords.push(cur);
      }
    }
    const list = chords.map((c) => {
      const start = Math.round(c.first / unit);
      let end = Math.max(...c.notes.map((n) => n.endTick / unit));
      end = end - start >= 4 ? Math.round(end / 2) * 2 : Math.round(end);
      return {
        start,
        end: Math.max(start + 1, end),
        keys: [...new Set(c.notes.map((n) => n.pitch))].sort((a, b) => a - b),
        ids: c.notes.map((n) => n.id),
        startTick: c.first,
        bar: barIndexAt(bars, start * unit),
      };
    });
    // merge chords that land on the same 32nd
    for (let i = list.length - 1; i > 0; i--) {
      if (list[i].start === list[i - 1].start) {
        const a = list[i - 1], b = list[i];
        a.keys = [...new Set([...a.keys, ...b.keys])].sort((x, y) => x - y);
        a.ids.push(...b.ids);
        a.end = Math.max(a.end, b.end);
        list.splice(i, 1);
      }
    }
    // legato: close a gap of up to a quarter of a beat before the next chord
    for (let i = 0; i + 1 < list.length; i++) {
      const c = list[i], next = list[i + 1];
      const beat = beatUnitsOf(bars[c.bar]);
      if (next.start > c.end && next.start - c.end <= Math.max(1, beat / 4)) c.end = next.start;
    }
    out.hands[hand] = list;

    // clef per bar, with hysteresis
    const avgByBar = new Map();
    for (const c of list) {
      const a = avgByBar.get(c.bar) || { sum: 0, n: 0 };
      for (const k of c.keys) (a.sum += k), a.n++;
      avgByBar.set(c.bar, a);
    }
    const firstAvg = list.length ? list[0].keys.reduce((s, k) => s + k, 0) / list[0].keys.length : hand === 'R' ? 72 : 48;
    let clef = hand === 'R' ? (firstAvg < 55 ? 'bass' : 'treble') : firstAvg >= 60 ? 'treble' : 'bass';
    const clefs = [];
    for (let b = 0; b < bars.length; b++) {
      const a = avgByBar.get(b);
      if (a) {
        const avg = a.sum / a.n;
        if (clef === 'bass' && avg >= (hand === 'R' ? 60 : 63)) clef = 'treble';
        else if (clef === 'treble' && avg <= (hand === 'R' ? 53 : 56)) clef = 'bass';
      }
      clefs.push(clef);
    }
    out.clefs[hand] = clefs;
  }
  prepared.set(piece, out);
  return out;
}

/**
 * Build notation for bars [fromBar, toBar] (1-based).
 * Returns { key, clefs: { R, L } (of the first bar), bars: [{ number, numerator, denominator,
 *   clefs: { R, L }, staves: { R: events, L: events } }] }
 * event: { rest, keys, pieces: [{ duration, dots, tieToNext, tick }], startTick, noteIds, tiedFromPrev, wholeBar }
 */
export function buildNotation(piece, fromBar, toBar) {
  const { bars } = piece;
  const prep = prepare(piece);
  const unit = prep.unit;
  const first = Math.max(1, fromBar);
  const last = Math.min(bars.length, toBar);
  const out = { key: keySpec(piece.key), clefs: { R: prep.clefs.R[first - 1], L: prep.clefs.L[first - 1] }, bars: [] };

  for (const hand of ['R', 'L']) {
    const list = prep.hands[hand];
    const b0 = Math.round(bars[first - 1].startTick / unit);
    // a note held into the first bar of this line, from any bar before
    const held = list.filter((c) => c.start < b0 && c.end > b0);
    const carry = held.length ? { keys: [...new Set(held.flatMap((c) => c.keys))].sort((a, b) => a - b), end: Math.max(...held.map((c) => c.end)), ids: held.flatMap((c) => c.ids) } : null;
    let pendingCarry = carry;

    for (let b = first; b <= last; b++) {
      const bar = bars[b - 1];
      const s0 = Math.round(bar.startTick / unit);
      const s1 = Math.round(bar.endTick / unit);
      const beatUnits = beatUnitsOf(bar);
      let entry = out.bars[b - first];
      if (!entry) {
        entry = { number: b, numerator: bar.numerator, denominator: bar.denominator, startTick: bar.startTick, clefs: { R: prep.clefs.R[b - 1], L: prep.clefs.L[b - 1] }, staves: {} };
        out.bars.push(entry);
      }
      const chords = list.filter((c) => c.bar === b - 1).map((c) => ({ ...c, start: Math.min(s1 - 1, Math.max(s0, c.start)) }));
      if (pendingCarry && pendingCarry.end > s0 && !(chords[0] && chords[0].start === s0)) {
        chords.unshift({ start: s0, end: pendingCarry.end, keys: pendingCarry.keys, ids: pendingCarry.ids, tiedFromPrev: true, startTick: bar.startTick });
      }
      pendingCarry = null;

      const events = [];
      let pos = s0;
      const pushRest = (from, to) => {
        if (to <= from) return;
        if (from === s0 && to === s1) {
          events.push({ rest: true, wholeBar: true, pieces: [{ duration: 'w', dots: 0, tick: bar.startTick }], startTick: bar.startTick, noteIds: [] });
          return;
        }
        let p = from;
        for (const piece of splitDuration(from - s0, to - from, beatUnits)) {
          events.push({ rest: true, pieces: [{ duration: piece.duration, dots: piece.dots, tick: p * unit }], startTick: p * unit, noteIds: [] });
          p += piece.units;
        }
      };
      chords.forEach((c, i) => {
        if (c.start < pos) return; // overlaps the previous chord after clamping: drop it
        pushRest(pos, c.start);
        const next = i + 1 < chords.length ? chords[i + 1].start : s1;
        const end = Math.max(c.start + 1, Math.min(c.end, next, s1));
        let at = c.start;
        const pieces = splitDuration(c.start - s0, end - c.start, beatUnits).map((p, k, all) => {
          const tick = at * unit;
          at += p.units;
          return { duration: p.duration, dots: p.dots, tieToNext: k < all.length - 1, tick };
        });
        const ev = { rest: false, keys: c.keys, pieces, startTick: c.startTick, noteIds: c.ids, tiedFromPrev: !!c.tiedFromPrev };
        events.push(ev);
        pos = end;
        // held past the bar line
        if (i === chords.length - 1 && c.end > s1) {
          ev.pieces[ev.pieces.length - 1].tieToNext = true;
          pendingCarry = { keys: c.keys, end: c.end, ids: c.ids };
        }
      });
      pushRest(pos, s1);
      entry.staves[hand] = events;
    }
  }
  return out;
}
