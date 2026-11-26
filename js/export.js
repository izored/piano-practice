// SPDX-License-Identifier: GPL-3.0-or-later
// Export to standard MIDI files: a bar range of the piece, or a recording of what you played.
// Pure logic (no DOM), tested in Node. Files open in any DAW (Studio Pro, MuseScore...) and
// can be played back on a digital piano.
import { writeMidi, noteEvents } from './midi-writer.js';

/** Bars `fromBar`..`toBar` (1-based, inclusive), both hands as two tracks on channel 1. */
export function exportBars(piece, { fromBar, toBar, hands = new Set(['R', 'L']) }) {
  const bars = piece.bars;
  const first = Math.max(1, Math.min(fromBar, bars.length));
  const last = Math.max(first, Math.min(toBar, bars.length));
  const start = bars[first - 1].startTick;
  const end = bars[last - 1].endTick;

  const meta = [{ tick: 0, type: 'text', text: `${piece.name}: bars ${first}-${last}` }];
  // tempo in force at the start, then every change inside the range
  const segs = piece.tempoMap.segments;
  let atStart = segs[0];
  for (const s of segs) if (s.tick <= start) atStart = s;
  meta.push({ tick: 0, type: 'tempo', usPerQuarter: atStart.usPerQuarter });
  for (const s of segs) if (s.tick > start && s.tick < end) meta.push({ tick: s.tick - start, type: 'tempo', usPerQuarter: s.usPerQuarter });
  // time signature at the first bar and wherever it changes
  let prev = null;
  for (let i = first - 1; i < last; i++) {
    const b = bars[i];
    const sig = b.numerator + '/' + b.denominator;
    if (sig !== prev) meta.push({ tick: b.startTick - start, type: 'timesig', numerator: b.numerator, denominator: b.denominator });
    prev = sig;
  }
  meta.push({ tick: 0, type: 'keysig', sharpsFlats: piece.key.sharpsFlats, minor: piece.key.minor });

  const track = (hand) =>
    piece.notes
      .filter((n) => n.hand === hand && hands.has(hand) && n.startTick >= start && n.startTick < end)
      .map((n) => ({ ...n, endTick: Math.min(n.endTick, end) }));
  const tracks = [
    { name: 'Right hand', events: [...meta, { tick: 0, type: 'program', channel: 0, program: 0 }, ...noteEvents(track('R'), 0, start)] },
    { name: 'Left hand', events: noteEvents(track('L'), 0, start) },
  ];
  return writeMidi({ ppq: piece.ppq, tracks });
}

/**
 * A recording of what you played.
 * take: { startMs, bpm, numerator, denominator, title, events: [{ time, type: 'on'|'off'|'cc', pitch, velocity, controller, value }] }
 * Times are performance.now() milliseconds; startMs is time zero (in play-along: the start of the
 * count-in, so with the take's tempo the bars line up with the piece).
 */
export function exportRecording(take, ppq = 480) {
  const ticksPerMs = (take.bpm / 60) * ppq / 1000;
  const tick = (ms) => Math.max(0, Math.round((ms - take.startMs) * ticksPerMs));
  const events = [
    { tick: 0, type: 'text', text: take.title || 'Recording' },
    { tick: 0, type: 'tempo', usPerQuarter: 60e6 / take.bpm },
    { tick: 0, type: 'timesig', numerator: take.numerator || 4, denominator: take.denominator || 4 },
    { tick: 0, type: 'program', channel: 0, program: 0 },
  ];
  const open = new Map(); // pitch -> tick of its note-on
  let lastTick = 0;
  for (const e of [...take.events].sort((a, b) => a.time - b.time)) {
    const t = tick(e.time);
    lastTick = Math.max(lastTick, t);
    if (e.type === 'on') {
      if (open.has(e.pitch)) events.push({ tick: Math.max(t, open.get(e.pitch) + 1), type: 'off', channel: 0, pitch: e.pitch });
      events.push({ tick: t, type: 'on', channel: 0, pitch: e.pitch, velocity: e.velocity || 64 });
      open.set(e.pitch, t);
    } else if (e.type === 'off') {
      if (!open.has(e.pitch)) continue;
      events.push({ tick: Math.max(t, open.get(e.pitch) + 1), type: 'off', channel: 0, pitch: e.pitch });
      open.delete(e.pitch);
    } else if (e.type === 'cc') {
      events.push({ tick: t, type: 'cc', channel: 0, controller: e.controller, value: e.value });
    }
  }
  const endTick = tick(take.endMs ?? take.startMs) || lastTick;
  for (const [pitch, t] of open) events.push({ tick: Math.max(endTick, t + 1), type: 'off', channel: 0, pitch });
  return writeMidi({ ppq, tracks: [{ name: 'Recording', events }] });
}

/** A file name without characters Windows does not allow. */
export function safeFileName(name) {
  return String(name).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'piece';
}
