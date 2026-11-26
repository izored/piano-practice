// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { loadPiece } from '../js/piece.js';
import { buildNotation, splitDuration, vexKey, keySpec } from '../js/notation.js';

const ode = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 'ode' });
const units = (ev) => ev.pieces.reduce((s, p) => s + ({ w: 32, h: 16, q: 8, 8: 4, 16: 2, 32: 1 }[p.duration] * (p.dots ? 1.5 : 1)), 0);

test('durations split into standard values, at the beat when they start off it', () => {
  assert.deepEqual(splitDuration(0, 24, 8).map((p) => p.duration + '.'.repeat(p.dots)), ['h.']);
  assert.deepEqual(splitDuration(4, 12, 8).map((p) => p.duration + '.'.repeat(p.dots)), ['8', 'q']);
  assert.deepEqual(splitDuration(0, 20, 8).map((p) => p.duration + '.'.repeat(p.dots)), ['h', '8']);
});

test('pitch spelling follows the key signature and the usual chromatic spellings', () => {
  assert.equal(vexKey(70, true), 'bb/4');
  assert.equal(vexKey(70, 2), 'a#/4', 'D major: A# (#5)');
  assert.equal(vexKey(70, 0), 'bb/4', 'C major: Bb (b7)');
  assert.equal(vexKey(73, -1), 'c#/5', 'F major / D minor: C# (leading tone)');
  assert.equal(vexKey(63, -1), 'eb/4', 'F major: Eb (b7)');
  assert.equal(vexKey(66, 1), 'f#/4');
  assert.equal(vexKey(60, false), 'c/4');
  assert.equal(keySpec({ sharpsFlats: -1 }), 'F');
  assert.equal(keySpec({ sharpsFlats: 2 }), 'D');
});

test('Ode to Joy bar 4: E dotted quarter, D eighth, D half; left hand a whole-bar chord', () => {
  const n = buildNotation(ode, 4, 4);
  const rh = n.bars[0].staves.R;
  assert.deepEqual(rh.map((e) => e.pieces.map((p) => p.duration + '.'.repeat(p.dots)).join('~')), ['q.', '8', 'h']);
  assert.deepEqual(rh.map((e) => e.keys), [[76], [74], [74]]);
  const lh = n.bars[0].staves.L;
  assert.equal(lh.length, 1);
  assert.deepEqual(lh[0].keys, [47, 50, 55]);
  assert.equal(n.clefs.R, 'treble');
  assert.equal(n.clefs.L, 'bass');
});

test('every bar adds up to the time signature, for both hands', () => {
  const n = buildNotation(ode, 1, 16);
  for (const b of n.bars) {
    for (const hand of ['R', 'L']) {
      const total = b.staves[hand].reduce((s, e) => s + (e.wholeBar ? 32 : units(e)), 0);
      assert.equal(total, (b.numerator * 32) / b.denominator, `bar ${b.number} ${hand}`);
    }
  }
});

const LALA = new URL('../my-pieces/lalaland-up-1.mid', import.meta.url);
test('La La Land x Up: ties across bars, rests, treble-clef left hand', { skip: existsSync(LALA) ? false : 'personal file not present' }, () => {
  const p = loadPiece(readFileSync(LALA), { name: 'lala' });
  const n = buildNotation(p, 15, 18);
  assert.equal(n.clefs.L, 'treble', 'the left hand plays in the treble clef here');
  assert.equal(n.bars[0].clefs.L, 'treble');
  const lh15 = n.bars[0].staves.L, lh16 = n.bars[1].staves.L;
  assert.ok(lh15[0].pieces.at(-1).tieToNext, 'bar 15 chord tied into bar 16');
  assert.ok(lh16[0].tiedFromPrev);
  for (const b of buildNotation(p, 1, 74).bars) {
    for (const hand of ['R', 'L']) {
      const total = b.staves[hand].reduce((s, e) => s + (e.wholeBar ? 24 : units(e)), 0);
      assert.equal(total, 24, `bar ${b.number} ${hand} adds up to 3/4`);
    }
  }
});

test('humanised MIDI: slightly short and early notes still read as plain quarters', () => {
  const ppq = 480;
  // a bar of 4/4 quarters played at 90% length, the third one 20 ticks early
  const notes = [0, 480, 940, 1440].map((t, i) => ({ id: i, hand: 'R', pitch: 72, startTick: t, endTick: t + 430, velocity: 70 }));
  const piece = { ppq, key: { sharpsFlats: 0 }, preferFlats: 0, notes, bars: [{ index: 0, number: 1, startTick: 0, endTick: 1920, numerator: 4, denominator: 4, beatTicks: 480 }, { index: 1, number: 2, startTick: 1920, endTick: 3840, numerator: 4, denominator: 4, beatTicks: 480 }] };
  for (const n of notes) n.bar = 0;
  const ev = buildNotation(piece, 1, 1).bars[0].staves.R;
  assert.deepEqual(ev.map((e) => (e.rest ? 'r' : '') + e.pieces.map((p) => p.duration + '.'.repeat(p.dots)).join('~')), ['q', 'q', 'q', 'q']);
});

test('6/8: four eighths from the downbeat are split at the dotted-quarter beat', () => {
  assert.deepEqual(splitDuration(0, 16, 12).map((p) => p.duration + '.'.repeat(p.dots)), ['q.', '8']);
});

test('a note held from before the line is carried into its first bar', () => {
  const ppq = 480;
  const notes = [{ id: 0, hand: 'L', pitch: 48, startTick: 0, endTick: 3 * 1920, velocity: 60, bar: 0 }];
  const bars = [0, 1, 2].map((i) => ({ index: i, number: i + 1, startTick: i * 1920, endTick: (i + 1) * 1920, numerator: 4, denominator: 4, beatTicks: 480 }));
  const piece = { ppq, key: { sharpsFlats: 0 }, preferFlats: 0, notes, bars };
  const ev = buildNotation(piece, 3, 3).bars[0].staves.L;
  assert.equal(ev.length, 1);
  assert.equal(ev[0].rest, false);
  assert.ok(ev[0].tiedFromPrev);
});
