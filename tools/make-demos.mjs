// SPDX-License-Identifier: GPL-3.0-or-later
// Writes the demo pieces in pieces/ and pieces/index.json (the static piece list used on GitHub Pages).
// The melodies are in the public domain; these simple two-hand arrangements are part of this project.
// Usage: node tools/make-demos.mjs
import { writeFileSync } from 'node:fs';
import { writeMidi } from '../js/midi-writer.js';

const PPQ = 480;
const NAMES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function pitch(name) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error('bad note ' + name);
  return 12 * (Number(m[3]) + 1) + NAMES[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

/** "E5:1 E5:1 F5:1 G5:1 | C3+E3+G3:4 | r:1" -> notes. Beats are quarter notes. */
function part(bars, beatsPerBar, velocity) {
  const notes = [];
  bars.forEach((bar, bi) => {
    let t = bi * beatsPerBar * PPQ;
    for (const tok of bar.trim().split(/\s+/)) {
      const [what, len] = tok.split(':');
      const ticks = Math.round(Number(len) * PPQ);
      if (what !== 'r') {
        for (const n of what.split('+')) notes.push({ pitch: pitch(n), start: t, end: t + ticks - 10, velocity });
      }
      t += ticks;
    }
    const expected = (bi + 1) * beatsPerBar * PPQ;
    if (t !== expected) throw new Error(`bar ${bi + 1} has ${(t - bi * beatsPerBar * PPQ) / PPQ} beats`);
  });
  return notes;
}

function piece({ title, bpm, num, den, rh, lh }) {
  const meta = [
    { tick: 0, type: 'text', text: title },
    { tick: 0, type: 'tempo', usPerQuarter: 60e6 / bpm },
    { tick: 0, type: 'timesig', numerator: num, denominator: den },
    { tick: 0, type: 'keysig', sharpsFlats: 0, minor: false },
  ];
  const ev = (notes, ch) => [
    { tick: 0, type: 'program', channel: ch, program: 0 },
    ...notes.flatMap((n) => [
      { tick: n.start, type: 'on', channel: ch, pitch: n.pitch, velocity: n.velocity },
      { tick: n.end, type: 'off', channel: ch, pitch: n.pitch },
    ]),
  ];
  return writeMidi({
    ppq: PPQ,
    tracks: [
      { name: 'Right hand', events: [...meta, ...ev(rh, 0)] },
      { name: 'Left hand', events: ev(lh, 1) },
    ],
  });
}

// Ode to Joy (Beethoven, Symphony No. 9). Melody in C major, left hand in simple triads.
const C = 'C3+E3+G3', G = 'B2+D3+G3';
const ode = piece({
  title: 'Ode to Joy (Beethoven), simple arrangement',
  bpm: 100,
  num: 4,
  den: 4,
  rh: part([
    'E5:1 E5:1 F5:1 G5:1', 'G5:1 F5:1 E5:1 D5:1', 'C5:1 C5:1 D5:1 E5:1', 'E5:1.5 D5:0.5 D5:2',
    'E5:1 E5:1 F5:1 G5:1', 'G5:1 F5:1 E5:1 D5:1', 'C5:1 C5:1 D5:1 E5:1', 'D5:1.5 C5:0.5 C5:2',
    'D5:1 D5:1 E5:1 C5:1', 'D5:1 E5:0.5 F5:0.5 E5:1 C5:1', 'D5:1 E5:0.5 F5:0.5 E5:1 D5:1', 'C5:1 D5:1 G4:2',
    'E5:1 E5:1 F5:1 G5:1', 'G5:1 F5:1 E5:1 D5:1', 'C5:1 C5:1 D5:1 E5:1', 'D5:1.5 C5:0.5 C5:2',
  ], 4, 82),
  lh: part([
    `${C}:4`, `${G}:4`, `${C}:4`, `${G}:4`,
    `${C}:4`, `${G}:4`, `${C}:4`, `${G}:2 ${C}:2`,
    `${G}:2 ${C}:2`, `${G}:2 ${C}:2`, `${G}:4`, `${C}:2 ${G}:2`,
    `${C}:4`, `${G}:4`, `${C}:4`, `${G}:2 ${C}:2`,
  ], 4, 58),
});

// Five-finger warm-up in 3/4: hands separately in parallel, then chords.
const warm = piece({
  title: 'Five-finger warm-up in C',
  bpm: 90,
  num: 3,
  den: 4,
  rh: part([
    'C5:1 D5:1 E5:1', 'F5:1 G5:1 F5:1', 'E5:1 D5:1 C5:1', 'C5:3',
    'E5+G5:1 D5+F5:1 C5+E5:1', 'D5+F5:1 E5+G5:1 D5+F5:1', 'G5:1 F5:1 D5:1', 'C5+E5+G5:3',
  ], 3, 80),
  // both hands stay in the five-finger C position (RH C5-G5, LH C3-G3)
  lh: part([
    'C3:1 D3:1 E3:1', 'F3:1 G3:1 F3:1', 'E3:1 D3:1 C3:1', 'C3:3',
    'C3+G3:3', 'D3+F3:3', 'D3+G3:3', 'C3+G3:3',
  ], 3, 62),
});

const out = new URL('../pieces/', import.meta.url);
writeFileSync(new URL('demo-ode-to-joy.mid', out), ode);
writeFileSync(new URL('demo-five-finger-warm-up.mid', out), warm);
const index = ['demo-five-finger-warm-up.mid', 'demo-ode-to-joy.mid'].map((file) => ({ file, url: 'pieces/' + file, pdf: null, folder: 'pieces' }));
writeFileSync(new URL('index.json', out), JSON.stringify(index, null, 2) + '\n');
console.log('Wrote', index.map((p) => p.file).join(', '), 'and pieces/index.json');
