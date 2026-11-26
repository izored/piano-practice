// SPDX-License-Identifier: GPL-3.0-or-later
// Export to standard MIDI files: a bar range of the piece, or a recording of what you played.
// Pure logic (no DOM), tested in Node. Files open in any DAW (Studio Pro, MuseScore...) and
// can be played back on a digital piano.
import { writeMidi, noteEvents } from './midi-writer.js';
import { pedalEventsIn } from './pedal.js';

/** Bars `fromBar`..`toBar` (1-based, inclusive), both hands as two tracks on channel 1, with the pedal given. */
export function exportBars(piece, { fromBar, toBar, hands = new Set(['R', 'L']), pedal = piece.pedalEvents || [] }) {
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
  let key = piece.key;
  for (const k of piece.keySigs || []) if (k.tick <= start) key = k;
  meta.push({ tick: 0, type: 'keysig', sharpsFlats: key.sharpsFlats, minor: key.minor });
  for (const k of piece.keySigs || []) if (k.tick > start && k.tick < end) meta.push({ tick: k.tick - start, type: 'keysig', sharpsFlats: k.sharpsFlats, minor: k.minor });
  meta.push({ tick: end - start, type: 'text', text: 'end' }); // keeps trailing rest bars in the file

  // Both hands share channel 1 (pianos play channel 1). A note must end before the next note of
  // the same pitch starts, or the piano would cut the new one with the old one's note-off.
  const chosen = piece.notes
    .filter((n) => hands.has(n.hand) && n.startTick >= start && n.startTick < end)
    .map((n) => ({ ...n, endTick: Math.min(n.endTick, end) }));
  const nextSame = new Map();
  for (let i = chosen.length - 1; i >= 0; i--) {
    const n = chosen[i];
    const later = nextSame.get(n.pitch);
    if (later != null && later < n.endTick) n.endTick = Math.max(n.startTick + 1, later);
    nextSame.set(n.pitch, n.startTick);
  }
  const track = (hand) => chosen.filter((n) => n.hand === hand);
  const tracks = [
    {
      name: 'Right hand',
      events: [
        ...meta,
        { tick: 0, type: 'program', channel: 0, program: 0 },
        ...noteEvents(track('R'), 0, start),
        ...pedalEventsIn(pedal, start, end).map((e) => ({ tick: e.tick - start, type: 'cc', channel: 0, controller: e.controller, value: e.value })),
      ],
    },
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
  for (const c of take.initialCC || []) events.push({ tick: 0, type: 'cc', channel: 0, controller: c.controller, value: c.value });
  const open = new Map(); // pitch -> tick of its note-on
  const pedal = new Map((take.initialCC || []).map((c) => [c.controller, c.value]));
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
      pedal.set(e.controller, e.value);
    }
  }
  const endTick = Math.max(lastTick, tick(take.endMs ?? take.startMs));
  for (const [pitch, t] of open) events.push({ tick: Math.max(endTick, t + 1), type: 'off', channel: 0, pitch });
  // a pedal still down at the end would keep the piano sustaining
  for (const [controller, value] of pedal) if (value >= 64) events.push({ tick: endTick + 1, type: 'cc', channel: 0, controller, value: 0 });
  return writeMidi({ ppq, tracks: [{ name: 'Recording', events }] });
}

/** A file name without characters Windows does not allow. */
export function safeFileName(name) {
  return String(name).replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'piece';
}
