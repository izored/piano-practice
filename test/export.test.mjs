// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { writeMidi, noteEvents } from '../js/midi-writer.js';
import { exportBars, exportRecording, safeFileName } from '../js/export.js';

const ode = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 'Ode' });

test('exporting bars 9-12 gives those bars, both hands, starting at tick 0', () => {
  const out = loadPiece(exportBars(ode, { fromBar: 9, toBar: 12 }), { name: 'x' });
  assert.equal(out.bars.length, 4);
  assert.equal(out.bars[0].numerator, 4);
  assert.equal(Math.round(out.tempoMap.bpmAt(0)), 100);
  const src = ode.notes.filter((n) => n.bar >= 8 && n.bar <= 11);
  assert.equal(out.notes.length, src.length);
  assert.equal(out.notes[0].startTick, 0);
  assert.deepEqual(out.notes.map((n) => n.pitch), src.map((n) => n.pitch));
  assert.equal(out.counts.R, src.filter((n) => n.hand === 'R').length, 'right hand is the higher track');
});

test('export keeps tempo changes and time signature changes inside the range', () => {
  const events = [
    { tick: 0, type: 'tempo', usPerQuarter: 5e5 },
    { tick: 0, type: 'timesig', numerator: 4, denominator: 4 },
    { tick: 3840, type: 'timesig', numerator: 3, denominator: 4 },
    { tick: 4800, type: 'tempo', usPerQuarter: 1e6 },
    ...noteEvents([0, 1920, 3840, 5280].map((t) => ({ startTick: t, endTick: t + 400, pitch: 72 }))),
  ];
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events }] })), { name: 'p' });
  const out = loadPiece(exportBars(p, { fromBar: 2, toBar: 4 }));
  assert.deepEqual(out.bars.map((b) => b.numerator), [4, 3, 3]);
  assert.equal(Math.round(out.tempoMap.bpmAt(0)), 120);
  assert.equal(Math.round(out.tempoMap.bpmAt(4800 - 1920)), 60);
  assert.deepEqual(out.notes.map((n) => n.startTick), [0, 1920, 3360]);
});

test('a recording becomes a file with the right timing, pedal and every note closed', () => {
  const take = {
    startMs: 1000,
    endMs: 4000,
    bpm: 60, // 1 beat = 1 s
    numerator: 3,
    denominator: 4,
    title: 'take',
    events: [
      { time: 1000, type: 'on', pitch: 60, velocity: 70 },
      { time: 1500, type: 'cc', controller: 64, value: 127 },
      { time: 2000, type: 'off', pitch: 60 },
      { time: 2000, type: 'on', pitch: 64, velocity: 50 },
      { time: 2000.2, type: 'off', pitch: 64 }, // very short: still gets a length
      { time: 3000, type: 'on', pitch: 67, velocity: 90 }, // never released
      { time: 3200, type: 'off', pitch: 99 }, // never pressed: ignored
    ],
  };
  const smf = parseMidi(exportRecording(take));
  const p = buildPiece(smf);
  assert.deepEqual(p.notes.map((n) => [n.startTick, n.pitch, n.velocity]), [[0, 60, 70], [480, 64, 50], [960, 67, 90]]);
  assert.equal(p.notes[0].endTick, 480);
  assert.ok(p.notes[1].endTick > p.notes[1].startTick);
  assert.equal(p.notes[2].endTick, 1440, 'closed at the end of the take');
  assert.equal(p.bars[0].numerator, 3);
  assert.ok(smf.tracks[0].events.some((e) => e.kind === 'cc' && e.controller === 64 && e.tick === 240));
});

test('file names are safe on Windows', () => {
  assert.equal(safeFileName('La La: "Land"/Up?'), 'La La- -Land-Up-');
  assert.equal(safeFileName(''), 'piece');
});

test('a pedal held at the start or the end of a take is written and released', () => {
  const take = {
    startMs: 0, endMs: 2000, bpm: 120, numerator: 4, denominator: 4,
    initialCC: [{ controller: 64, value: 127 }],
    events: [{ time: 0, type: 'on', pitch: 60, velocity: 60 }, { time: 500, type: 'off', pitch: 60 }],
  };
  const ccs = parseMidi(exportRecording(take)).tracks[0].events.filter((e) => e.kind === 'cc' && e.controller === 64);
  assert.deepEqual(ccs.map((e) => [e.tick, e.value]), [[0, 127], [1921, 0]]);
});

test('same pitch in both hands: the earlier note ends where the next one starts', () => {
  const events = [
    ...noteEvents([{ startTick: 0, endTick: 960, pitch: 67 }], 0),
    ...noteEvents([{ startTick: 480, endTick: 720, pitch: 67 }, { startTick: 0, endTick: 400, pitch: 48 }, { startTick: 3840, endTick: 4000, pitch: 48 }], 1),
  ]; // bar 2 is empty, bar 3 has a note
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events: events.filter((e) => e.channel === 0) }, { events: events.filter((e) => e.channel === 1) }] })));
  const smf = parseMidi(exportBars(p, { fromBar: 1, toBar: 2 }));
  const g = buildPiece(smf).notes.filter((n) => n.pitch === 67);
  assert.deepEqual(g.map((n) => [n.startTick, n.endTick]), [[0, 480], [480, 720]]);
  const eot = smf.tracks[0].events.find((e) => e.endOfTrack);
  assert.equal(eot.tick, 3840, 'the file lasts the whole range, trailing empty bar included');
});

test('exported bars keep the pedal, including a pedal already down at the first bar', () => {
  const pedal = [{ tick: 30, controller: 64, value: 127 }, { tick: 3840, controller: 64, value: 0 }, { tick: 3870, controller: 64, value: 127 }, { tick: 5760, controller: 64, value: 0 }];
  const smf = parseMidi(exportBars(ode, { fromBar: 2, toBar: 3, pedal }));
  const cc = smf.tracks[0].events.filter((e) => e.kind === 'cc' && e.controller === 64).map((e) => [e.tick, e.value]);
  assert.deepEqual(cc, [[0, 127], [1920, 0], [1950, 127], [3840, 0]]);
});
