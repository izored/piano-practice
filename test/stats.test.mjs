// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PassTracker, passRate, barScore, scoreStep, suggestLoops, EMPTY } from '../js/stats.js';

test('pass rate weighs wrong and missed fully, timing slips by half', () => {
  const base = { notes: 10, wrong: 0, missed: 0, skipped: 0, early: 0, late: 0, ontime: 0, slow: 0 };
  assert.equal(passRate({ ...base, wrong: 2, missed: 1 }), 0.3);
  assert.equal(passRate({ ...base, early: 2, late: 2 }), 0.2);
  assert.equal(passRate({ ...base, notes: 2, wrong: 9 }), 1);
});

test('tracker folds finished bars into a moving average and keeps unfinished ones pending', () => {
  const t = new PassTracker(EMPTY());
  t.add(3, 'R', 'notes', 4);
  t.add(3, 'R', 'wrong', 2);
  t.add(4, 'R', 'notes', 4);
  assert.ok(t.flush(new Set([3])));
  assert.equal(t.data.bars[3].R.score, 0.5);
  assert.equal(t.data.bars[4], undefined, 'bar 4 not finished yet');
  // a clean second pass pulls the score down
  t.add(3, 'R', 'notes', 4);
  t.flush(new Set([3]));
  assert.ok(Math.abs(t.data.bars[3].R.score - 0.325) < 1e-9);
  assert.equal(t.data.bars[3].R.passes, 2);
  t.discard();
  assert.equal(t.pendingBars.size, 0);
});

test('bar score averages the selected hands that have data', () => {
  const d = EMPTY();
  d.bars[1] = { R: { passes: 1, score: 0.4 }, L: { passes: 1, score: 0.2 } };
  assert.ok(Math.abs(barScore(d, 1, new Set(['R', 'L'])) - 0.3) < 1e-9);
  assert.equal(barScore(d, 1, new Set(['R'])), 0.4);
  assert.equal(barScore(d, 2, new Set(['R'])), null);
  assert.deepEqual([null, 0, 0.1, 0.2, 0.4, 0.9].map(scoreStep), [-1, 0, 1, 2, 3, 4]);
});

test('suggestions start at the weakest bar and grow over weak neighbours', () => {
  const d = EMPTY();
  const set = (b, s) => (d.bars[b] = { R: { passes: 2, score: s } });
  set(10, 0.6); set(11, 0.5); set(12, 0.05); set(30, 0.3); set(31, 0.02); set(50, 0.08);
  const s = suggestLoops(d, 74, new Set(['R']));
  assert.deepEqual(s.map((x) => [x.from, x.to]), [[10, 11], [30, 30]]);
  assert.ok(Math.abs(s[0].score - 0.55) < 1e-9);
});

test('drop forgets bars started midway without saving them', () => {
  const t = new PassTracker(EMPTY());
  t.add(5, 'R', 'notes', 1);
  t.add(6, 'R', 'notes', 3);
  t.drop(new Set([5]));
  assert.deepEqual([...t.pendingBars], [6]);
  t.flush();
  assert.equal(t.data.bars[5], undefined);
  assert.equal(t.data.bars[6].R.passes, 1);
});
