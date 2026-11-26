// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KeyFilter, sameDevice } from '../js/key-filter.js';

test('a Dual/Layer piano sending each key on channels 1 and 2 gives one note per key', () => {
  const f = new KeyFilter();
  assert.equal(f.noteOn(60, 1, 1000), true);
  assert.equal(f.noteOn(60, 2, 1001), false, 'the layer copy is swallowed');
  assert.equal(f.noteOff(60, 1), true, 'releasing the key');
  assert.equal(f.noteOff(60, 2), false, "the copy's note-off is swallowed too");
  assert.equal(f.duplicates, 1);
  // the next press works normally
  assert.equal(f.noteOn(60, 1, 2000), true);
});

test('the copy note-off may come first; a missing copy note-off never leaves the key stuck', () => {
  const f = new KeyFilter();
  f.noteOn(64, 1, 0);
  f.noteOn(64, 2, 2);
  assert.equal(f.noteOff(64, 2), false);
  assert.equal(f.noteOff(64, 1), true);
  // copy whose note-off never arrives
  f.noteOn(67, 1, 100);
  f.noteOn(67, 2, 101);
  assert.equal(f.noteOff(67, 1), true);
  assert.equal(f.noteOn(67, 1, 500), true, 'pressing again works');
});

test('split voices (different keys on different channels) and repeated presses are untouched', () => {
  const f = new KeyFilter();
  assert.equal(f.noteOn(40, 3, 0), true);
  assert.equal(f.noteOn(72, 1, 0), true);
  assert.equal(f.noteOff(40, 3), true);
  // same key, same channel, pressed again later
  assert.equal(f.noteOff(72, 1), true);
  assert.equal(f.noteOn(72, 1, 300), true);
  // same key on another channel but much later (not a copy): passes
  assert.equal(f.noteOn(72, 2, 900), true);
  assert.equal(f.duplicates, 0);
});

test('Windows instance numbers do not make a different piano', () => {
  assert.ok(sameDevice('DYNATONE Digital Piano', '2- DYNATONE Digital Piano'));
  assert.ok(sameDevice('3 - Roland FP-30', 'roland fp-30'));
  assert.ok(!sameDevice('DYNATONE Digital Piano', 'loopMIDI Port'));
  assert.ok(!sameDevice('', 'x'));
});
