// SPDX-License-Identifier: GPL-3.0-or-later
// Draws every system of the demo pieces (and the personal piece when present) with the real
// vendored VexFlow on a recording fake canvas, to catch VexFlow usage errors without a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { loadPiece } from '../js/piece.js';
import { SheetView } from '../js/notation-view.js';
import { effectivePedal } from '../js/pedal.js';

const require = createRequire(import.meta.url);
globalThis.Vex = { Flow: require('../vendor/vexflow/vexflow-bravura.js') };

function fakeCanvas() {
  const calls = { fillText: 0, fill: 0, stroke: 0, fillRect: 0 };
  const state = { font: '10px sans-serif', fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1 };
  const ctx = new Proxy(state, {
    get(t, p) {
      if (p in t) return t[p];
      if (p === 'canvas') return canvas;
      if (p === 'measureText') return (s) => ({ width: String(s).length * 6, actualBoundingBoxAscent: 8, actualBoundingBoxDescent: 2 });
      if (p === 'getTransform') return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      return (...args) => {
        if (p in calls) calls[p]++;
        for (const a of args) if (typeof a === 'number') assert.ok(Number.isFinite(a), `${String(p)}(${args.join(', ')})`);
      };
    },
    set(t, p, v) {
      t[p] = v;
      return true;
    },
  });
  const canvas = { width: 0, height: 0, style: {}, getContext: () => ctx };
  return { canvas, calls };
}

function renderAll(piece) {
  const { canvas, calls } = fakeCanvas();
  const view = new SheetView(canvas);
  assert.ok(view.available);
  const highlight = new Map(piece.notes.slice(0, 3).map((n) => [n.id, n.hand]));
  for (const width of [700, 1400]) {
    for (let bar = 1; bar <= piece.bars.length; bar++) {
      const pedal = effectivePedal(piece, bar % 2 ? 'auto' : 'file');
      const shown = view.render({ piece, barNo: bar, highlight, width, height: 230, dpr: 1, pedal });
      assert.ok(shown && shown.first <= bar && bar <= shown.last);
      assert.equal(view.error, null, `bar ${bar} at ${width}px: ${view.error && view.error.stack}`);
    }
  }
  return calls;
}

test('demo pieces render every bar with VexFlow without errors', () => {
  for (const f of ['demo-ode-to-joy.mid', 'demo-five-finger-warm-up.mid']) {
    const piece = loadPiece(readFileSync(new URL(`../pieces/${f}`, import.meta.url)), { name: f });
    const calls = renderAll(piece);
    assert.ok(calls.fill > 100, 'drew noteheads');
  }
});

const LALA = new URL('../my-pieces/lalaland-up-1.mid', import.meta.url);
test('La La Land x Up renders every bar', { skip: existsSync(LALA) ? false : 'personal file not present' }, () => {
  renderAll(loadPiece(readFileSync(LALA), { name: 'lala' }));
});
