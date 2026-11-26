// SPDX-License-Identifier: GPL-3.0-or-later
// Smoke test: run the canvas renderers against a fake 2D context to catch runtime errors.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadPiece } from '../js/piece.js';
import { WaitEngine } from '../js/wait-mode.js';
import { KeyLayout, drawKeyboard } from '../js/keyboard.js';
import { drawWaterfall } from '../js/waterfall.js';

function fakeCtx() {
  const calls = { fill: 0, fillRect: 0, fillText: 0 };
  const ctx = new Proxy({}, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return (...args) => {
        if (prop in calls) calls[prop]++;
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${String(prop)} got ${a}`);
      };
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    },
  });
  return { ctx, calls };
}

const piece = loadPiece(readFileSync(new URL('../pieces/demo-ode-to-joy.mid', import.meta.url)), { name: 't' });

test('keyboard and waterfall render without errors across the piece', () => {
  for (const [lo, hi] of [[21, 108], [48, 108]]) {
    const layout = new KeyLayout(lo, hi);
    layout.resize(1600);
    assert.equal(layout.keys.size, hi - lo + 1);
    const e = new WaitEngine(piece);
    e.configure({ hands: new Set(['R', 'L']), fromBar: 1, toBar: 16 });
    const wf = fakeCtx();
    const kb = fakeCtx();
    let guard = 0;
    while (!e.finished && guard++ < 1000) {
      e.update(0.25);
      const s = e.step;
      if (s) for (const p of s.pitches) e.noteOn(p);
      drawWaterfall(wf.ctx, 1600, 600, {
        piece, layout, clock: e.clock, pxPerTick: 0.3, hands: new Set(['R']),
        rangeStart: e.rangeStart, rangeEnd: e.rangeEnd, names: true, loop: true, now: 100, sounding: new Set([72]),
        noteState: (n) => ['done', 'ontime', 'early', 'late', 'missed', 'current', null][n.id % 7],
        feedback: [{ pitch: 72, text: 'early 80 ms', color: '#fff', t: 50 }, { pitch: 200, text: 'x', color: '#f00', t: 50 }],
        pedal: { intervals: [{ down: 30, up: 3840 }], suggested: true, laneX: 1566, laneW: 34, ring: new Map(piece.notes.slice(0, 20).map((x) => [x.id, x.endTick + 600])), maxRing: 2400 },
      });
      drawKeyboard(kb.ctx, layout, 1600, 200, {
        targets: e.step ? e.step.handOf : new Map(), good: e.fresh, wrong: e.wrongHeld, held: e.held, flashes: new Map([[30, 0]]), preferFlats: true, now: 100,
      });
      for (const p of [...e.held]) e.noteOff(p);
    }
    assert.ok(e.finished, 'played through every step');
    assert.ok(wf.calls.fill > 500, 'drew notes');
    assert.ok(kb.calls.fillText > 0, 'drew labels');
  }
});

test('key layout: 52 white keys on an 88-key keyboard, hit test finds keys', () => {
  const layout = new KeyLayout();
  layout.resize(1040);
  assert.equal(layout.whites, 52);
  assert.equal(layout.W, 20);
  const c4 = layout.key(60);
  assert.equal(layout.hit(c4.x + c4.w / 2, 190, 200), 60);
  const cs4 = layout.key(61);
  assert.equal(layout.hit(cs4.x + cs4.w / 2, 20, 200), 61);
});
