// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { writeMidi, noteEvents } from '../js/midi-writer.js';
import { sustainIntervals, autoPedal, effectivePedal, pedalEventsIn, intervalsToEvents } from '../js/pedal.js';

const ode = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 'ode' });

test('sustain pedal in a MIDI file is read (with sostenuto and soft) and turned into intervals', () => {
  const events = [
    ...noteEvents([{ startTick: 0, endTick: 400, pitch: 60 }]),
    { tick: 10, type: 'cc', channel: 0, controller: 64, value: 127 },
    { tick: 900, type: 'cc', channel: 0, controller: 64, value: 0 },
    { tick: 960, type: 'cc', channel: 0, controller: 67, value: 100 },
    { tick: 1000, type: 'cc', channel: 0, controller: 64, value: 90 }, // half pedal still counts as down
    { tick: 1000, type: 'cc', channel: 0, controller: 7, value: 100 }, // volume: not a pedal
  ];
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events }] })));
  assert.deepEqual(p.pedalEvents.map((e) => [e.tick, e.controller, e.value]), [[10, 64, 127], [900, 64, 0], [960, 67, 100], [1000, 64, 90]]);
  assert.deepEqual(sustainIntervals(p.pedalEvents, 1920), [{ down: 10, up: 900 }, { down: 1000, up: 1920 }]);
});

test('automatic pedal changes with the left-hand harmony in Ode to Joy', () => {
  const iv = autoPedal(ode);
  // one press per bar, two in bars with two chords (8, 9, 10, 12, 16)
  const perBar = new Map();
  for (const i of iv) {
    const bar = ode.bars.findIndex((b) => i.down >= b.startTick && i.down < b.endTick) + 1;
    perBar.set(bar, (perBar.get(bar) || 0) + 1);
  }
  assert.equal(perBar.get(1), 1);
  assert.equal(perBar.get(8), 2);
  assert.equal(perBar.get(12), 2);
  // the pedal comes up at the change and goes down a 32nd after it, never overlapping
  for (let k = 1; k < iv.length; k++) assert.ok(iv[k].down > iv[k - 1].up);
  assert.equal(iv[0].down, 30);
  assert.equal(iv[0].up, 1920);
});

test('no automatic pedal through bars where the left hand is silent', () => {
  // left hand plays in bar 1 only, the right hand goes on in bar 2
  const lh = noteEvents([{ startTick: 0, endTick: 1900, pitch: 48 }], 1);
  const rh = noteEvents([0, 1920, 2400].map((t) => ({ startTick: t, endTick: t + 400, pitch: 72 })), 0);
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events: rh }, { events: lh }] })));
  const iv = autoPedal(p);
  assert.equal(iv.length, 1);
  assert.ok(iv[0].up <= 1930, 'released when the left hand stops');
});

test('effective pedal: as written, automatic or none; events inside a range start with the pedal already down', () => {
  assert.deepEqual(effectivePedal(ode, 'file').events, []);
  assert.deepEqual(effectivePedal(ode, 'off').events, []);
  const auto = effectivePedal(ode, 'auto');
  assert.ok(auto.suggested && auto.events.length === auto.intervals.length * 2);
  const evs = intervalsToEvents([{ down: 100, up: 2000 }, { down: 2030, up: 3000 }]);
  const inside = pedalEventsIn(evs, 1000, 2500);
  assert.deepEqual(inside.map((e) => [e.tick, e.value]), [[1000, 127], [2000, 0], [2030, 127], [2500, 0]]);
});

const LALA = new URL('../my-pieces/lalaland-up-1.mid', import.meta.url);
test('La La Land x Up: about one change per bar, held over the tied chords, none in the rest bar', { skip: existsSync(LALA) ? false : 'personal file not present' }, () => {
  const p = loadPiece(readFileSync(LALA), { name: 'lala' });
  assert.equal(p.pedalEvents.length, 0, 'the file itself has no pedal');
  const iv = autoPedal(p);
  const barOf = (t) => p.bars.findIndex((b) => t >= b.startTick && t < b.endTick) + 1;
  const bars = iv.map((i) => barOf(i.down));
  assert.ok(iv.length >= 70 && iv.length <= 110, `${iv.length} presses for 74 bars`);
  assert.ok(!bars.includes(16) && !bars.includes(21), 'bar 16 is a tied chord, bar 21 has no left hand');
  assert.ok(iv.some((i) => barOf(i.down) === 15 && barOf(i.up - 1) === 16), 'held through the tied chord of bars 15-16');
  for (const b of [24, 28, 43, 44, 45, 48, 56, 60]) assert.equal(bars.filter((x) => x === b).length, 1, `broken-chord bar ${b}: one press`);
});

test('notes caught by the pedal ring until it lifts, or until the same key is struck again', async () => {
  const { ringEnds } = await import('../js/pedal.js');
  const notes = [
    { id: 0, pitch: 60, startTick: 0, endTick: 200 }, // caught: rings to 960
    { id: 1, pitch: 64, startTick: 240, endTick: 400 }, // same: rings to 960
    { id: 2, pitch: 60, startTick: 480, endTick: 600 }, // C again at 480: cuts note 0 there; this one rings to 960
    { id: 3, pitch: 67, startTick: 1000, endTick: 1100 }, // no pedal: no ring
  ];
  const ring = ringEnds({ notes }, [{ down: 30, up: 960 }]);
  assert.deepEqual([...ring], [[0, 480], [1, 960], [2, 960]]);
});
