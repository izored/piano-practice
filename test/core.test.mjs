// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { writeMidi, noteEvents } from '../js/midi-writer.js';
import { WaitEngine, buildSteps } from '../js/wait-mode.js';

const read = (p) => readFileSync(new URL(p, import.meta.url));
const ode = loadPiece(read('../pieces/demo-ode-to-joy.mid'), { name: 'ode' });

function engine(piece, opts) {
  const e = new WaitEngine(piece);
  e.configure(opts);
  return e;
}

test('demo piece: two tracks become right and left hand, 16 bars of 4/4', () => {
  assert.equal(ode.bars.length, 16);
  assert.equal(ode.bars[0].numerator, 4);
  assert.equal(ode.handMap.t0, 'R');
  assert.equal(ode.handMap.t1, 'L');
  assert.equal(ode.counts.R, 62);
  assert.equal(ode.tempoMap.mainBpm(ode.endTick), 100);
});

test('chord counts when all keys are held, in any order; wrong keys do not advance', () => {
  const e = engine(ode, { hands: new Set(['L']), fromBar: 1, toBar: 2, strict: false });
  assert.deepEqual([...e.step.pitches].sort(), [48, 52, 55]); // C3 E3 G3
  e.noteOn(55);
  e.noteOn(60); // wrong
  assert.equal(e.index, 0);
  e.noteOn(48);
  assert.equal(e.index, 0);
  e.noteOn(52);
  assert.equal(e.index, 1, 'advances once all three are down');
  assert.equal(e.stats.wrong, 1);
});

test('keys must be down at the same time', () => {
  const e = engine(ode, { hands: new Set(['L']), fromBar: 1, toBar: 2 });
  e.noteOn(48); e.noteOff(48);
  e.noteOn(52); e.noteOff(52);
  e.noteOn(55);
  assert.equal(e.index, 0);
  e.noteOn(48); e.noteOn(52);
  assert.equal(e.index, 1);
});

test('a repeated note must be pressed again', () => {
  const e = engine(ode, { hands: new Set(['R']), fromBar: 1, toBar: 1 });
  e.noteOn(76); // E5
  assert.equal(e.index, 1);
  // E5 is still held from the first step: the second E5 needs a new press
  e.update(0.5);
  assert.equal(e.index, 1);
  e.noteOff(76);
  e.noteOn(76);
  assert.equal(e.index, 2);
});

test('strict mode: a held wrong key blocks until released', () => {
  const e = engine(ode, { hands: new Set(['L']), fromBar: 1, toBar: 2, strict: true });
  e.noteOn(40); // wrong
  e.noteOn(48); e.noteOn(52); e.noteOn(55);
  assert.equal(e.index, 0);
  e.noteOff(40);
  assert.equal(e.index, 1);
});

test('other hand keys are neutral when practising one hand', () => {
  const e = engine(ode, { hands: new Set(['R']), fromBar: 1, toBar: 1, strict: true });
  e.noteOn(48); e.noteOn(52); e.noteOn(55); // left-hand chord, held
  assert.equal(e.stats.wrong, 0);
  e.noteOn(76);
  assert.equal(e.index, 1);
});

test('cursor waits at each step and loops the range', () => {
  const e = engine(ode, { hands: new Set(['L']), fromBar: 1, toBar: 1, loop: true, tempo: 1 });
  assert.equal(e.steps.length, 1);
  for (let i = 0; i < 200; i++) e.update(0.05);
  assert.equal(e.clock, e.steps[0].tick, 'stops at the chord');
  e.noteOn(48); e.noteOn(52); e.noteOn(55);
  let looped = 0;
  e.on('loop', () => looped++);
  for (let i = 0; i < 100; i++) e.update(0.05);
  assert.equal(looped, 1);
  assert.equal(e.index, 0);
});

test('chords spread over a few ticks (rolled or humanised) are one step', () => {
  const notes = [0, 31, 63].map((t, i) => ({ startTick: t, endTick: 1440, pitch: 60 + i * 4, velocity: 60 }));
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events: noteEvents(notes) }] })));
  const { steps } = buildSteps(p, { hands: new Set(['R', 'L']) });
  assert.equal(steps.length, 1);
  assert.equal(steps[0].pitches.size, 3);
});

test('single-track, single-channel files split by pitch', () => {
  const notes = [60, 48, 76].map((pitch, i) => ({ startTick: i * 100, endTick: i * 100 + 90, pitch }));
  const p = buildPiece(parseMidi(writeMidi({ ppq: 96, tracks: [{ events: noteEvents(notes) }] })));
  assert.equal(p.handMap.all, 'split');
  assert.deepEqual(p.notes.map((n) => n.hand), ['R', 'L', 'R']);
});

test('writer round-trip keeps notes, tempo, time and key signature', () => {
  const notes = [
    { startTick: 0, endTick: 240, pitch: 60, velocity: 90 },
    { startTick: 240, endTick: 1440, pitch: 64, velocity: 40 },
  ];
  const bytes = writeMidi({
    ppq: 480,
    tracks: [{
      name: 'Right hand',
      events: [
        { tick: 0, type: 'tempo', usPerQuarter: 750000 },
        { tick: 0, type: 'timesig', numerator: 3, denominator: 4 },
        { tick: 0, type: 'keysig', sharpsFlats: -2, minor: false },
        { tick: 0, type: 'cc', channel: 0, controller: 64, value: 127 },
        ...noteEvents(notes),
      ],
    }],
  });
  const smf = parseMidi(bytes);
  assert.equal(smf.tracks[0].name, 'Right hand');
  const p = buildPiece(smf);
  assert.deepEqual(p.notes.map((n) => [n.startTick, n.endTick, n.pitch, n.velocity]), [[0, 240, 60, 90], [240, 1440, 64, 40]]);
  assert.equal(Math.round(p.tempoMap.bpmAt(0)), 80);
  assert.equal(p.bars[0].numerator, 3);
  assert.equal(p.key.sharpsFlats, -2);
});

// Personal file (git-ignored): only checked when it is present on this computer.
const LALA = new URL('../my-pieces/lalaland-up-1.mid', import.meta.url);
const skipLala = existsSync(LALA) ? false : 'my-pieces/lalaland-up-1.mid not present';

test('La La Land x Up: reads as analysed', { skip: skipLala }, () => {
  const piece = loadPiece(readFileSync(LALA), { name: 'lala' });
  assert.equal(piece.ppq, 480);
  assert.equal(piece.bars.length, 74);
  assert.equal(piece.bars[0].numerator, 3);
  assert.equal(piece.counts.R, 293);
  assert.equal(piece.counts.L, 345);
  assert.equal(piece.tempoMap.mainBpm(piece.endTick), 120);
  const last = piece.bars[73];
  assert.ok(Math.abs(last.end - last.start - 3) < 0.01, 'last bar at 60 BPM');
  const { steps } = buildSteps(piece, { hands: new Set(['R', 'L']), fromBar: 74, toBar: 74 });
  assert.equal(steps.length, 1, 'rolled final chord is one step');
  assert.deepEqual([...steps[0].pitches].sort((a, b) => a - b), [65, 72, 77, 81, 89]);
});
