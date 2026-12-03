// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { writeMidi, noteEvents } from '../js/midi-writer.js';
import { PlayAlongEngine } from '../js/play-along.js';
import {
  SPEED_MIN, SPEED_MAX, clampSpeed, stepSpeed, speedText, beatOf, beatBpm, referenceTempo, speedForBpm, bpmAtSpeed, bpmRange, TapTempo, nextClick,
} from '../js/tempo.js';

const ode = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 'ode' });
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);

/** A piece from tempo and time signature events, with one note per bar so it has bars. */
function synth({ ppq = 480, tempos, sigs, bars = 8, barTicks = ppq * 4 }) {
  const notes = [];
  for (let i = 0; i < bars; i++) notes.push({ startTick: i * barTicks, endTick: i * barTicks + 100, pitch: 72, velocity: 70 });
  const events = [
    ...tempos.map(([tick, bpm]) => ({ tick, type: 'tempo', usPerQuarter: Math.round(60e6 / bpm) })),
    ...sigs.map(([tick, numerator, denominator]) => ({ tick, type: 'timesig', numerator, denominator })),
    ...noteEvents(notes),
  ];
  return buildPiece(parseMidi(writeMidi({ ppq, tracks: [{ events }] })));
}

const bar = (numerator, denominator, ppq = 480) => ({ numerator, denominator, beatTicks: (ppq * 4) / denominator, startTick: 0, endTick: (numerator * ppq * 4) / denominator });

test('speed: clamped to 30-300%, steps go to the next multiple of 5', () => {
  assert.equal(SPEED_MIN, 30);
  assert.equal(SPEED_MAX, 300);
  assert.equal(clampSpeed(10), 30);
  assert.equal(clampSpeed(500), 300);
  assert.equal(clampSpeed('abc'), 100);
  assert.equal(clampSpeed(109.090909), 109.09);
  assert.equal(stepSpeed(100, 1), 105, 'past 100% now');
  assert.equal(stepSpeed(109.09, 1), 110);
  assert.equal(stepSpeed(109.09, -1), 105);
  assert.equal(stepSpeed(110, -1), 105);
  assert.equal(stepSpeed(300, 1), 300);
  assert.equal(stepSpeed(30, -1), 30);
  assert.equal(speedText(109.09), '109%');
});

test('the beat we count: the bottom note in simple time, a dotted note of three in compound time', () => {
  const q = beatOf(bar(4, 4));
  assert.deepEqual([q.ticks, q.perBar, q.compound, q.sub, q.name, q.symbol, q.subName], [480, 4, false, 2, 'quarter note', '♩', 'eighth note']);
  assert.deepEqual([beatOf(bar(3, 4)).perBar, beatOf(bar(3, 4)).ticks], [3, 480]);
  const cut = beatOf(bar(2, 2));
  assert.deepEqual([cut.ticks, cut.perBar, cut.name, cut.subName], [960, 2, 'half note', 'quarter note']);
  const six = beatOf(bar(6, 8));
  assert.deepEqual([six.ticks, six.perBar, six.compound, six.sub, six.subTicks, six.name, six.symbol, six.subName], [720, 2, true, 3, 240, 'dotted quarter note', '♩.', 'eighth note']);
  assert.deepEqual([beatOf(bar(12, 8)).perBar, beatOf(bar(9, 8)).perBar], [4, 3]);
  const three8 = beatOf(bar(3, 8));
  assert.deepEqual([three8.ticks, three8.perBar, three8.compound, three8.name, three8.symbol], [240, 3, false, 'eighth note', '♪']);
  assert.equal(beatOf(bar(8, 8)).perBar, 8, '8/8 counts eighths');
});

test('beats a minute: quarter BPM × ppq / beat ticks', () => {
  near(beatBpm(90, 480, 720), 60); // 6/8 at ♩ = 90: ♩. = 60
  near(beatBpm(66, 384, 576), 44); // Chopin Op. 9/2 in 12/8: ♩ = 66 is ♩. = 44 (and ♪ = 132)
  near(beatBpm(66, 384, 192), 132);
  near(beatBpm(120, 480, 960), 60); // 2/2: half notes
});

test('the reference tempo of the chosen bars is the middle tempo, weighted by length', () => {
  // bars 1-2 at 60, bars 3-8 at 120
  const p = synth({ tempos: [[0, 60], [3840, 120]], sigs: [[0, 4, 4]] });
  const all = referenceTempo(p, 1, 8);
  near(all.beatBpm, 120, 1e-3);
  near(all.minBpm, 60, 1e-3);
  near(all.maxBpm, 120, 1e-3);
  assert.equal(all.changes, 1);
  assert.equal(all.varies, true);
  const slow = referenceTempo(p, 1, 2);
  near(slow.beatBpm, 60, 1e-3);
  assert.equal(slow.changes, 0);
  assert.equal(slow.varies, false);
  // a short extreme (a fermata) does not move it
  const rubato = synth({ tempos: [[0, 100], [1920, 27], [2040, 100], [5760, 110], [5880, 100]], sigs: [[0, 4, 4]] });
  near(referenceTempo(rubato).beatBpm, 100, 1e-3);
  near(referenceTempo(rubato).minBpm, 27, 1e-3);
});

test('the reference counts the beat of the time signature: 6/8 in dotted quarters', () => {
  const p = synth({ tempos: [[0, 90]], sigs: [[0, 6, 8]], barTicks: 1440 });
  const ref = referenceTempo(p);
  assert.equal(ref.beat.name, 'dotted quarter note');
  near(ref.quarterBpm, 90, 1e-3);
  near(ref.beatBpm, 60, 1e-3);
});

test('a BPM sets the speed, and the speed gives back the BPM', () => {
  const ref = referenceTempo(ode); // 100 BPM in 4/4
  near(ref.beatBpm, 100, 1e-3);
  assert.equal(speedForBpm(72, ref), 72);
  assert.equal(speedForBpm(160, ref), 160);
  assert.equal(speedForBpm(1000, ref), SPEED_MAX);
  near(bpmAtSpeed(ref, 250), 250, 1e-3);
  assert.deepEqual(bpmRange(ref), { min: 30, max: 300 });
  // Moonlight III's file is at 60 (LilyPond's default): a Presto at 168 is 280%
  const moon = synth({ tempos: [[0, 60]], sigs: [[0, 4, 4]] });
  assert.equal(speedForBpm(168, referenceTempo(moon)), 280);
});

test('speed multiplies every tempo: the changes keep their shape', () => {
  const p = synth({ tempos: [[0, 60], [3840, 120]], sigs: [[0, 4, 4]] });
  const e = new PlayAlongEngine(p, { score: false });
  e.configure({ hands: new Set(['R', 'L']), fromBar: 1, toBar: 4, loop: false, tempo: 2, countIn: 0 });
  near(e.realSec(0, 3840), 4); // 2 bars at 60, twice as fast: 8 s / 2
  near(e.realSec(3840, 7680), 2); // 2 bars at 120, twice as fast: 4 s / 2
});

test('tap tempo: the average gap of the last taps; a long pause or an odd gap starts over', () => {
  const t = new TapTempo();
  assert.equal(t.tap(0), null);
  near(t.tap(500), 120);
  near(t.tap(1000), 120);
  near(t.tap(1520), 60000 / (1520 / 3));
  assert.equal(t.tap(5000), null, 'a pause of more than 2 s');
  near(t.tap(5750), 80);
  assert.equal(t.tap(5900), null, 'much shorter than the others: start over');
  near(t.tap(6050), 400);
  const many = new TapTempo({ keep: 4 });
  for (let i = 0; i < 10; i++) many.tap(i * 600);
  assert.equal(many.times.length, 5);
  near(many.tap(6000), 100);
});

test('clicks: count-in, then every beat, beat 1 louder; none past the end', () => {
  const p = synth({ tempos: [[0, 120]], sigs: [[0, 4, 4]] });
  const pass = { rangeStart: 1920, rangeEnd: 5760, countInTicks: 1920, fromBar: 2 };
  const clicks = [];
  for (let t = 0, c; (c = nextClick(p.bars, pass, t)); t = c.tick + 1) clicks.push(c);
  assert.equal(clicks.length, 4 + 8, 'one bar of count-in, then 2 bars');
  assert.deepEqual(clicks.slice(0, 5).map((c) => [c.tick, c.level, c.countIn]), [[0, 2, true], [480, 1, true], [960, 1, true], [1440, 1, true], [1920, 2, false]]);
  assert.deepEqual(clicks.slice(-4).map((c) => c.level), [2, 1, 1, 1]);
  assert.equal(nextClick(p.bars, pass, 5760), null);
  assert.equal(nextClick(p.bars, pass, 960).tick, 960, 'a click on the tick itself');
});

test('clicks in 6/8: two beats a bar, the eighths in between softer', () => {
  const p = synth({ tempos: [[0, 90]], sigs: [[0, 6, 8]], barTicks: 1440 });
  const pass = { rangeStart: 0, rangeEnd: 1440, countInTicks: 0, fromBar: 1 };
  const list = (subdivide) => {
    const out = [];
    for (let t = 0, c; (c = nextClick(p.bars, pass, t, { subdivide })); t = c.tick + 1) out.push([c.tick, c.level]);
    return out;
  };
  assert.deepEqual(list(false), [[0, 2], [720, 1]]);
  assert.deepEqual(list(true), [[0, 2], [240, 0], [480, 0], [720, 1], [960, 0], [1200, 0]]);
});

test('clicks follow a change of time signature, and the eighths of 4/4', () => {
  // bar 1 in 4/4, bar 2 in 3/4
  const p = synth({ tempos: [[0, 120]], sigs: [[0, 4, 4], [1920, 3, 4]], bars: 2 });
  assert.equal(p.bars[1].numerator, 3);
  const pass = { rangeStart: 0, rangeEnd: p.bars[1].endTick, countInTicks: 0, fromBar: 1 };
  const ticks = [];
  for (let t = 0, c; (c = nextClick(p.bars, pass, t, { subdivide: true })); t = c.tick + 1) ticks.push(`${c.tick}:${c.level}`);
  assert.equal(ticks.length, 8 + 6);
  assert.deepEqual(ticks.slice(0, 3), ['0:2', '240:0', '480:1']);
  assert.equal(ticks[8], '1920:2', 'beat 1 of the 3/4 bar');
});
