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

test('pitch spelling follows the key signature', () => {
  assert.equal(vexKey(70, true), 'bb/4');
  assert.equal(vexKey(70, false), 'a#/4');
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
