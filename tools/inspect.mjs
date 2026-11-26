// SPDX-License-Identifier: GPL-3.0-or-later
// Print what the app will see in a MIDI file: parts, hands, bars, tempo, steps.
// Usage: node tools/inspect.mjs pieces/your-piece.mid [--bars]
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { loadPiece, noteName } from '../js/piece.js';
import { buildSteps } from '../js/wait-mode.js';

const file = process.argv[2];
if (!file) {
  console.log('Usage: node tools/inspect.mjs <file.mid> [--bars]');
  process.exit(1);
}
const piece = loadPiece(readFileSync(file), { name: basename(file) });
const sig = piece.bars[0];
console.log(`${piece.name}`);
console.log(`  PPQ ${piece.ppq}, ${piece.bars.length} bars, starts in ${sig.numerator}/${sig.denominator}, key ${piece.key.sharpsFlats} (${piece.key.sharpsFlats < 0 ? 'flats' : 'sharps'})`);
console.log(`  Tempo: ${piece.tempoMap.segments.map((s) => `${(60e6 / s.usPerQuarter).toFixed(1)} BPM @ bar ${piece.bars[barAt(s.tick)].number}`).join(', ')}`);
console.log(`  Length at 100%: ${piece.tempoMap.tickToSec(piece.endTick).toFixed(1)} s`);
console.log('  Parts:');
for (const p of piece.parts) {
  console.log(`    ${p.id.padEnd(4)} ${p.label.padEnd(16)} ${String(p.count).padStart(4)} notes  ${noteName(p.min)}-${noteName(p.max)}  avg ${p.avg.toFixed(1)}  -> ${piece.handMap[p.id]}`);
}
console.log(`  Right hand ${piece.counts.R} notes, left hand ${piece.counts.L} notes`);
for (const hands of [['R'], ['L'], ['R', 'L']]) {
  const { steps } = buildSteps(piece, { hands: new Set(hands) });
  const chords = steps.filter((s) => s.pitches.size > 1).length;
  console.log(`  Wait-mode steps, ${hands.join('+')}: ${steps.length} (${chords} chords)`);
}
if (process.argv.includes('--bars')) {
  const { steps } = buildSteps(piece, { hands: new Set(['R', 'L']) });
  for (const b of piece.bars) {
    const inBar = steps.filter((s) => s.bar === b.index);
    console.log(`  bar ${String(b.number).padStart(3)}: ` + inBar.map((s) => [...s.handOf].map(([p, h]) => h + ':' + noteName(p, piece.preferFlats)).join(' ')).join(' | '));
  }
}

function barAt(tick) {
  let i = 0;
  while (i + 1 < piece.bars.length && piece.bars[i + 1].startTick <= tick) i++;
  return i;
}
