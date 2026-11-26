import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece, buildPiece } from '../js/piece.js';
import { parseMidi } from '../js/midifile.js';
import { WaitEngine, buildSteps } from '../js/wait-mode.js';

const bytes = readFileSync(new URL('../pieces/lalaland-up-1.mid', import.meta.url));
const piece = loadPiece(bytes, { name: 'test' });

test('reads the La La Land x Up MIDI as expected', () => {
  assert.equal(piece.ppq, 480);
  assert.equal(piece.bars.length, 74);
  assert.equal(piece.bars[0].numerator, 3);
  assert.equal(piece.counts.R, 293);
  assert.equal(piece.counts.L, 345);
  assert.equal(piece.handMap.t0, 'R');
  assert.equal(piece.handMap.t1, 'L');
  assert.equal(piece.tempoMap.mainBpm(piece.endTick), 120);
  // last bar runs at 60 BPM (fermata playback): 3 beats = 3 s
  const last = piece.bars[73];
  assert.ok(Math.abs(last.end - last.start - 3) < 0.01);
});

test('rolled final chord is one step', () => {
  const { steps } = buildSteps(piece, { hands: new Set(['R', 'L']), fromBar: 74, toBar: 74 });
  assert.equal(steps.length, 1);
  assert.deepEqual([...steps[0].pitches].sort((a, b) => a - b), [65, 72, 77, 81, 89]); // LH F4 C5, RH F5 A5 F6
});

function engine(opts) {
  const e = new WaitEngine(piece);
  e.configure(opts);
  return e;
}

test('chord counts when all keys are held, in any order; wrong keys do not advance', () => {
  const e = engine({ hands: new Set(['L']), fromBar: 1, toBar: 2, strict: false });
  assert.deepEqual([...e.step.pitches].sort(), [69, 72, 77]); // A4 C5 F5
  e.noteOn(77);
  e.noteOn(60); // wrong
  assert.equal(e.index, 0);
  e.noteOn(69);
  assert.equal(e.index, 0);
  e.noteOn(72);
  assert.equal(e.index, 1, 'advances once all three are down');
  assert.equal(e.stats.wrong, 1);
});

test('keys must be down at the same time', () => {
  const e = engine({ hands: new Set(['L']), fromBar: 1, toBar: 2 });
  e.noteOn(69); e.noteOff(69);
  e.noteOn(72); e.noteOff(72);
  e.noteOn(77);
  assert.equal(e.index, 0);
  e.noteOn(69); e.noteOn(72);
  assert.equal(e.index, 1);
});

test('holding keys from the previous step does not satisfy a repeated chord', () => {
  // bars 70-71 RH: F6 | A5+C6 | A5+C6 ...
  const e = engine({ hands: new Set(['R']), fromBar: 70, toBar: 70 });
  e.noteOn(89); e.noteOff(89); // F6
  e.noteOn(81); e.noteOn(84); // A5 C6
  assert.equal(e.index, 2);
  // still holding A5 C6: next step is A5 C6 again, must re-press
  assert.equal(e.index, 2);
  e.noteOff(81); e.noteOff(84);
  e.noteOn(81); e.noteOn(84);
  assert.equal(e.index, 3);
});

test('strict mode: a held wrong key blocks until released', () => {
  const e = engine({ hands: new Set(['L']), fromBar: 1, toBar: 2, strict: true });
  e.noteOn(40); // wrong
  e.noteOn(69); e.noteOn(72); e.noteOn(77);
  assert.equal(e.index, 0);
  e.noteOff(40);
  assert.equal(e.index, 1);
});

test('other hand keys are neutral when practising one hand', () => {
  // bar 4 RH F6 at beat 2.5 while LH holds A4 C5 E5
  const e = engine({ hands: new Set(['R']), fromBar: 4, toBar: 4, strict: true });
  e.noteOn(69); e.noteOn(72); e.noteOn(76); // LH chord, held
  assert.equal(e.stats.wrong, 0);
  e.noteOn(89);
  assert.equal(e.index, 1);
});

test('cursor waits at each step and loops the range', () => {
  const e = engine({ hands: new Set(['R']), fromBar: 16, toBar: 16, loop: true, tempo: 1 });
  assert.equal(e.steps.length, 1);
  for (let i = 0; i < 200; i++) e.update(0.05);
  assert.equal(e.clock, e.steps[0].tick, 'stops at the note');
  e.noteOn(82);
  let looped = 0;
  e.on('loop', () => looped++);
  for (let i = 0; i < 100; i++) e.update(0.05);
  assert.equal(looped, 1);
  assert.equal(e.index, 0);
});

test('single-track, single-channel files split by pitch', () => {
  // Build a tiny type-0 file: C4 then C3 then E5.
  const ev = [];
  const note = (dt, p) => ev.push(dt, 0x90, p, 80, 100, 0x80, p, 0);
  note(0, 60); note(0, 48); note(0, 76);
  const trk = [0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, ...ev, 0, 0xff, 0x2f, 0];
  const data = Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 0, 96,
    0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, trk.length, ...trk,
  ]);
  const p = buildPiece(parseMidi(data));
  assert.equal(p.handMap.all, 'split');
  assert.deepEqual(p.notes.map((n) => n.hand), ['R', 'L', 'R']);
});
