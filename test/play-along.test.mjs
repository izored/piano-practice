// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece } from '../js/piece.js';
import { PlayAlongEngine, timingWindows } from '../js/play-along.js';

const ode = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 'ode' });

/** Run the clock to a tick (approximately) in small steps, with a fake performance.now(). */
function runTo(e, tick, clock) {
  while (e.clock < tick && !e.done) {
    clock.now += 10;
    e.update(0.01, clock.now);
  }
}

function make(opts = {}) {
  const e = new PlayAlongEngine(ode);
  e.configure({ hands: new Set(['R']), fromBar: 1, toBar: 1, loop: false, tempo: 1, countIn: 1, ...opts });
  const clock = { now: 0 };
  e.start();
  e.update(0, clock.now);
  return { e, clock };
}

test('timing windows scale with tempo and stay within limits', () => {
  assert.deepEqual(timingWindows(0.6), { onTime: 0.054, ok: 0.18 });
  const slow = timingWindows(2);
  assert.equal(slow.onTime, 0.12);
  assert.equal(slow.ok, 0.35);
});

test('count-in runs one bar before the range', () => {
  const { e } = make();
  assert.equal(e.clock, -1920);
  assert.ok(e.countingIn);
});

test('on time, early, late and missed are told apart; stray keys are wrong', () => {
  const { e, clock } = make();
  const results = [];
  e.on('result', (r) => results.push(r.kind));
  e.on('wrong', () => results.push('wrong'));
  // bar 1 RH: E5 E5 F5 G5 at ticks 0, 480, 960, 1440 (100 BPM: one beat = 0.6 s)
  runTo(e, 0, clock);
  e.noteOn(76, clock.now); // on time
  runTo(e, 480 - 96, clock); // 0.12 s before the second E5
  e.noteOn(76, clock.now); // early
  runTo(e, 960 + 96, clock); // 0.12 s after F5
  e.noteOn(77, clock.now); // late
  e.noteOn(30, clock.now); // wrong
  runTo(e, 1920 + 1000, clock); // G5 never played
  assert.deepEqual(results, ['ontime', 'early', 'late', 'wrong', 'missed']);
  assert.equal(e.stats.total, 4);
  assert.equal(e.accuracy, 0.75);
  assert.ok(e.done);
});

test('event timestamps between frames are taken into account', () => {
  const { e, clock } = make();
  runTo(e, -100, clock); // ~0.12 s before the first note (100 BPM: 800 ticks/s)
  // the key went down 250 ms after the last frame: ~0.13 s after the note, so late, not early
  const r = e.noteOn(76, clock.now + 250);
  assert.equal(r.kind, 'late');
});

test('other-hand keys are not wrong when practising one hand', () => {
  const { e, clock } = make();
  runTo(e, 0, clock);
  assert.equal(e.noteOn(48, clock.now), null); // C3 of the left-hand chord
  assert.equal(e.stats.wrong, 0);
});

test('loop restarts the pass and reports a summary', () => {
  const { e, clock } = make({ loop: true });
  const passes = [];
  e.on('pass', (s) => passes.push(s));
  for (let i = 0; i < 2000 && !passes.length; i++) {
    clock.now += 10;
    e.update(0.01, clock.now);
  }
  assert.equal(passes.length, 1);
  assert.equal(passes[0].missed, 4);
  assert.equal(e.loopCount, 1);
  assert.ok(e.clock < 0, 'back in the count-in');
});

test('listen mode (score off) never judges notes', () => {
  const e = new PlayAlongEngine(ode, { score: false });
  e.configure({ hands: new Set(['R', 'L']), fromBar: 1, toBar: 2, loop: false, countIn: 0 });
  e.start();
  let judged = 0;
  e.on('result', () => judged++);
  const clock = { now: 0 };
  runTo(e, 3840 + 10, clock);
  assert.equal(e.noteOn(76, clock.now), null);
  assert.equal(judged, 0);
  assert.ok(e.done);
});
