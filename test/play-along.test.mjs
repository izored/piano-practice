// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { writeMidi, noteEvents } from '../js/midi-writer.js';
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
  assert.deepEqual(timingWindows(0.6), { onTime: 0.06, ok: 0.18 });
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
  assert.equal(e.accuracy, 0.6, '3 played of 4 notes, plus 1 wrong key');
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

/** A synthetic 4/4 piece: bars 1-2 at 60 BPM, then 120 BPM; right hand plays repeated C5 eighths in bars 3-4. */
function synth() {
  const notes = [];
  for (let t = 3840; t < 7680; t += 240) notes.push({ startTick: t, endTick: t + 200, pitch: 72, velocity: 70 });
  const events = [
    { tick: 0, type: 'tempo', usPerQuarter: 1e6 },
    { tick: 3840, type: 'tempo', usPerQuarter: 5e5 },
    { tick: 0, type: 'timesig', numerator: 4, denominator: 4 },
    ...noteEvents(notes),
  ];
  return buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events }] })));
}

test('a player who is late every time is told "late", never "early"', () => {
  const p = synth();
  const e = new PlayAlongEngine(p);
  e.configure({ hands: new Set(['R']), fromBar: 3, toBar: 3, loop: false, countIn: 1 });
  e.start();
  const kinds = [];
  e.on('result', (r) => kinds.push(r.kind));
  let now = 0;
  const lateTicks = 0.13 * 960; // 130 ms at 120 BPM
  for (const n of e.expected) {
    while (e.clock < n.startTick + lateTicks) e.update(0.005, (now += 5));
    e.noteOn(72, now);
  }
  while (!e.done) e.update(0.01, (now += 10));
  assert.ok(kinds.length >= 8);
  assert.ok(kinds.every((k) => k === 'late'), kinds.join(','));
  assert.equal(e.stats.wrong, 0);
});

test('the count-in runs at the tempo of the first practised bar', () => {
  const p = synth();
  const e = new PlayAlongEngine(p);
  e.configure({ hands: new Set(['R']), fromBar: 3, toBar: 3, loop: false, countIn: 1 });
  e.start();
  let t = 0;
  while (e.countingIn) {
    e.update(0.01, t * 1000);
    t += 0.01;
  }
  assert.ok(Math.abs(t - 2) < 0.03, `count-in took ${t.toFixed(2)} s, expected 2 s at 120 BPM`);
});

test('looping keeps the beat even and still judges the last note during the next count-in', () => {
  // bar 3 (120 BPM): a note on beat 1 and one 60 ticks (62 ms) before the loop point
  const notes = [3840, 5700].map((t) => ({ startTick: t, endTick: t + 50, pitch: 72, velocity: 70 }));
  const events = [
    { tick: 0, type: 'tempo', usPerQuarter: 1e6 },
    { tick: 3840, type: 'tempo', usPerQuarter: 5e5 },
    ...noteEvents(notes),
  ];
  const p = buildPiece(parseMidi(writeMidi({ ppq: 480, tracks: [{ events }] })));
  const e = new PlayAlongEngine(p);
  e.configure({ hands: new Set(['R']), fromBar: 3, toBar: 3, loop: true, countIn: 1 });
  e.start();
  const passes = [];
  e.on('pass', (s) => passes.push(s));
  let now = 0;
  while (e.clock < 3840) e.update(0.004, (now += 4));
  e.noteOn(72, now); // first note, on time
  while (e.loopCount === 0) e.update(0.004, (now += 4));
  const base = e.rangeStart - e.countInTicks;
  assert.ok(e.clock - base < 0.01 * e.tps(), 'no gap at the loop point: the count-in starts right away');
  // 100 ms after the last note = 38 ms after the loop point
  while (e.clock - base < 5700 + 96 - e.rangeEnd) e.update(0.002, (now += 2));
  assert.ok(e.countingIn);
  e.noteOn(72, now);
  while (!passes.length) e.update(0.004, (now += 4));
  assert.equal(passes[0].missed, 0, 'the late last note counted for the finished pass');
  assert.equal(passes[0].late, 1);
  assert.equal(passes[0].ontime, 1);
  assert.equal(e.stats.wrong, 0, 'not a wrong key in the new pass');
});
