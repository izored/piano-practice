// SPDX-License-Identifier: GPL-3.0-or-later
// Turns a parsed MIDI file into a practice "piece": notes with hands, bars, tempo map.
// Works for any MIDI file:
//   - 2+ tracks with notes  -> one part per track (typical score export: upper staff = right hand)
//   - 1 track, 2+ channels  -> one part per channel
//   - 1 track, 1 channel    -> split by pitch (default: middle C and up = right hand)
// The user can override which part is which hand.

import { parseMidi } from './midifile.js';

export const RIGHT = 'R';
export const LEFT = 'L';
export const OFF = 'off';
export const SPLIT = 'split';

export function loadPiece(bytes, opts = {}) {
  return buildPiece(parseMidi(bytes), opts);
}

export function buildPiece(smf, { name = 'Untitled', handMap = null, splitPitch = 60 } = {}) {
  const { ppq } = smf;
  const tempos = [];
  const timeSigs = [];
  const keySigs = [];
  const pedalEvents = []; // sustain (64), sostenuto (66), soft (67)
  const raw = [];
  let fileEnd = 0;

  smf.tracks.forEach((track, ti) => {
    const open = new Map();
    let lastTick = 0;
    for (const ev of track.events) {
      lastTick = Math.max(lastTick, ev.tick);
      if (ev.kind === 'meta') {
        if (ev.type === 0x51 && ev.usPerQuarter > 0) tempos.push({ tick: ev.tick, usPerQuarter: ev.usPerQuarter });
        else if (ev.type === 0x58) timeSigs.push({ tick: ev.tick, numerator: ev.numerator, denominator: ev.denominator });
        else if (ev.type === 0x59) keySigs.push({ tick: ev.tick, sharpsFlats: ev.sharpsFlats, minor: ev.minor });
      } else if (ev.kind === 'cc' && (ev.controller === 64 || ev.controller === 66 || ev.controller === 67)) {
        pedalEvents.push({ tick: ev.tick, controller: ev.controller, value: ev.value, track: ti });
      } else if (ev.kind === 'on') {
        const k = ev.channel * 128 + ev.pitch;
        if (!open.has(k)) open.set(k, []);
        open.get(k).push(ev);
      } else if (ev.kind === 'off') {
        const q = open.get(ev.channel * 128 + ev.pitch);
        if (q && q.length) {
          const on = q.shift();
          raw.push(rawNote(ti, on, ev.tick));
        }
      }
    }
    for (const q of open.values()) for (const on of q) raw.push(rawNote(ti, on, Math.max(lastTick, on.tick + ppq)));
    fileEnd = Math.max(fileEnd, lastTick);
  });

  for (const n of raw) if (n.endTick <= n.startTick) n.endTick = n.startTick + Math.max(1, ppq >> 3);

  const tempoMap = makeTempoMap(tempos, ppq);
  const lastNoteEnd = raw.reduce((m, n) => Math.max(m, n.endTick), 0);
  const bars = makeBars(timeSigs, ppq, Math.max(1, lastNoteEnd || fileEnd));
  for (const b of bars) {
    b.start = tempoMap.tickToSec(b.startTick);
    b.end = tempoMap.tickToSec(b.endTick);
  }

  const parts = makeParts(smf, raw);
  const map = resolveHandMap(parts, handMap);

  const notes = [];
  for (const n of raw) {
    let hand = map[n.part];
    if (hand === SPLIT) hand = n.pitch >= splitPitch ? RIGHT : LEFT;
    if (hand !== RIGHT && hand !== LEFT) continue;
    notes.push({
      ...n,
      hand,
      start: tempoMap.tickToSec(n.startTick),
      end: tempoMap.tickToSec(n.endTick),
      bar: barIndexAt(bars, n.startTick),
    });
  }
  notes.sort((a, b) => a.startTick - b.startTick || a.pitch - b.pitch);
  notes.forEach((n, i) => (n.id = i));

  keySigs.sort((a, b) => a.tick - b.tick);
  const key = keySigs[0] || { sharpsFlats: 0, minor: false };

  return {
    name,
    ppq,
    notes,
    bars,
    parts,
    handMap: map,
    splitPitch,
    tempoMap,
    key,
    keySigs,
    pedalEvents: pedalEvents.sort((a, b) => a.tick - b.tick),
    preferFlats: key.sharpsFlats || 0, // key signature, used to spell note names
    endTick: bars.length ? bars[bars.length - 1].endTick : lastNoteEnd,
    maxNoteTicks: notes.reduce((m, n) => Math.max(m, n.endTick - n.startTick), 0),
    counts: {
      R: notes.filter((n) => n.hand === RIGHT).length,
      L: notes.filter((n) => n.hand === LEFT).length,
    },
  };
}

function rawNote(track, on, endTick) {
  return {
    track,
    channel: on.channel,
    part: null,
    pitch: on.pitch,
    velocity: on.velocity,
    startTick: on.tick,
    endTick,
  };
}

// ---------- tempo ----------

export function makeTempoMap(tempos, ppq) {
  const list = [...tempos].sort((a, b) => a.tick - b.tick);
  const segs = [];
  for (const t of list) {
    if (segs.length && segs[segs.length - 1].tick === t.tick) segs[segs.length - 1].usPerQuarter = t.usPerQuarter;
    else segs.push({ tick: t.tick, usPerQuarter: t.usPerQuarter });
  }
  if (!segs.length || segs[0].tick > 0) segs.unshift({ tick: 0, usPerQuarter: 500000 });
  let sec = 0;
  for (let i = 0; i < segs.length; i++) {
    if (i > 0) sec += ((segs[i].tick - segs[i - 1].tick) * segs[i - 1].usPerQuarter) / 1e6 / ppq;
    segs[i].sec = sec;
  }
  const segAtTick = (tick) => {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].tick <= tick) lo = mid;
      else hi = mid - 1;
    }
    return segs[lo];
  };
  const segAtSec = (s) => {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segs[mid].sec <= s) lo = mid;
      else hi = mid - 1;
    }
    return segs[lo];
  };
  return {
    segments: segs,
    tickToSec(tick) {
      const s = segAtTick(tick);
      return s.sec + ((tick - s.tick) * s.usPerQuarter) / 1e6 / ppq;
    },
    secToTick(sec) {
      const s = segAtSec(sec);
      return s.tick + ((sec - s.sec) * 1e6 * ppq) / s.usPerQuarter;
    },
    /** ticks per second at full tempo, at this tick */
    ticksPerSecond(tick) {
      return (ppq * 1e6) / segAtTick(tick).usPerQuarter;
    },
    bpmAt(tick) {
      return 60e6 / segAtTick(tick).usPerQuarter;
    },
    /** most common tempo, weighted by how long it lasts; used as the "100%" BPM label */
    mainBpm(endTick) {
      const w = new Map();
      segs.forEach((s, i) => {
        const len = (i + 1 < segs.length ? segs[i + 1].tick : endTick) - s.tick;
        const bpm = Math.round(60e6 / s.usPerQuarter);
        w.set(bpm, (w.get(bpm) || 0) + Math.max(0, len));
      });
      let best = 120, bestW = -1;
      for (const [bpm, weight] of w) if (weight > bestW) (best = bpm), (bestW = weight);
      return best;
    },
  };
}

// ---------- bars ----------

export function makeBars(timeSigs, ppq, lastTick) {
  const sigs = [];
  for (const s of [...timeSigs].sort((a, b) => a.tick - b.tick)) {
    if (!(s.numerator > 0 && s.denominator > 0)) continue;
    if (sigs.length && sigs[sigs.length - 1].tick === s.tick) sigs[sigs.length - 1] = s;
    else sigs.push(s);
  }
  if (!sigs.length || sigs[0].tick > 0) sigs.unshift({ tick: 0, numerator: 4, denominator: 4 });

  const bars = [];
  let t = 0;
  let si = 0;
  while (t < lastTick && bars.length < 10000) {
    while (si + 1 < sigs.length && sigs[si + 1].tick <= t) si++;
    const sig = sigs[si];
    let len = Math.round((sig.numerator * ppq * 4) / sig.denominator) || ppq * 4;
    const next = sigs[si + 1];
    if (next && next.tick > t && next.tick < t + len) len = next.tick - t; // time signature changed mid-bar
    bars.push({
      index: bars.length,
      number: bars.length + 1,
      startTick: t,
      endTick: t + len,
      numerator: sig.numerator,
      denominator: sig.denominator,
      beatTicks: Math.round((ppq * 4) / sig.denominator),
    });
    t += len;
  }
  if (!bars.length) bars.push({ index: 0, number: 1, startTick: 0, endTick: ppq * 4, numerator: 4, denominator: 4, beatTicks: ppq });
  return bars;
}

export function barIndexAt(bars, tick) {
  let lo = 0, hi = bars.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bars[mid].startTick <= tick) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

// ---------- parts and hands ----------

function makeParts(smf, raw) {
  const tracksWithNotes = new Set(raw.map((n) => n.track));
  const channelsWithNotes = new Set(raw.map((n) => n.channel));
  let keyOf, labelOf;
  if (tracksWithNotes.size >= 2) {
    keyOf = (n) => 't' + n.track;
    labelOf = (n) => smf.tracks[n.track].name || `Track ${n.track + 1}`;
  } else if (channelsWithNotes.size >= 2) {
    keyOf = (n) => 'c' + n.channel;
    labelOf = (n) => `Channel ${n.channel + 1}`;
  } else {
    keyOf = () => 'all';
    labelOf = (n) => smf.tracks[n.track].name || 'All notes';
  }
  const parts = new Map();
  for (const n of raw) {
    const id = keyOf(n);
    n.part = id;
    if (!parts.has(id)) parts.set(id, { id, label: labelOf(n), count: 0, sum: 0, min: 127, max: 0, drums: true, order: parts.size });
    const p = parts.get(id);
    p.count++;
    p.sum += n.pitch;
    p.min = Math.min(p.min, n.pitch);
    p.max = Math.max(p.max, n.pitch);
    if (n.channel !== 9) p.drums = false;
  }
  return [...parts.values()].map((p) => ({ id: p.id, label: p.label, count: p.count, min: p.min, max: p.max, avg: p.sum / p.count, drums: p.drums, order: p.order }));
}

/** Default hand per part, with optional user overrides. */
export function resolveHandMap(parts, overrides) {
  const map = {};
  const playable = parts.filter((p) => !p.drums);
  for (const p of parts) if (p.drums) map[p.id] = OFF;
  if (playable.length === 1) {
    map[playable[0].id] = SPLIT;
  } else if (playable.length >= 2) {
    const byPitch = [...playable].sort((a, b) => b.avg - a.avg);
    const hi = byPitch[0], lo = byPitch[byPitch.length - 1];
    for (const p of playable) {
      if (p === hi) map[p.id] = RIGHT;
      else if (p === lo) map[p.id] = LEFT;
      else map[p.id] = Math.abs(p.avg - hi.avg) <= Math.abs(p.avg - lo.avg) ? RIGHT : LEFT;
    }
  }
  if (overrides) {
    for (const [id, hand] of Object.entries(overrides)) {
      if (id in map && [RIGHT, LEFT, OFF, SPLIT].includes(hand)) map[id] = hand;
    }
  }
  return map;
}

// ---------- names ----------

const SHARP = [['c', ''], ['c', '#'], ['d', ''], ['d', '#'], ['e', ''], ['f', ''], ['f', '#'], ['g', ''], ['g', '#'], ['a', ''], ['a', '#'], ['b', '']];
const FLAT = [['c', ''], ['d', 'b'], ['d', ''], ['e', 'b'], ['e', ''], ['f', ''], ['g', 'b'], ['g', ''], ['a', 'b'], ['a', ''], ['b', 'b'], ['b', '']];

/**
 * Spell a pitch in a key. `key` is the key signature (sharps > 0, flats < 0), or true/false for
 * plain flats/sharps. Notes of the key follow the signature; the other black keys get the usual
 * spelling: #1, #4 and #5 (leading tones, e.g. C# in F major / D minor), b3 and b7.
 */
export function spell(pitch, key) {
  const sf = typeof key === 'boolean' ? (key ? -1 : 1) : Number(key) || 0;
  const tonic = (((sf * 7) % 12) + 12) % 12;
  const pc = pitch % 12;
  const rel = (pc - tonic + 12) % 12;
  let flat;
  if (![1, 3, 6, 8, 10].includes(pc)) flat = false;
  else if ([1, 6, 8].includes(rel)) flat = false;
  else if ([3, 10].includes(rel)) flat = true;
  else flat = sf < 0;
  const [letter, acc] = (flat ? FLAT : SHARP)[pc];
  return { letter, acc, octave: Math.floor(pitch / 12) - 1 };
}

/** "F#4", "Bb5"... `key`: key signature number (piece.preferFlats) or true/false. */
export function noteName(pitch, key = false) {
  const s = spell(pitch, key);
  return s.letter.toUpperCase() + s.acc + s.octave;
}

export function isBlack(pitch) {
  return [1, 3, 6, 8, 10].includes(pitch % 12);
}
