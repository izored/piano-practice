// SPDX-License-Identifier: GPL-3.0-or-later
// Falling-notes view. Notes fall toward the keyboard; the bottom edge is "now".
import { COLORS, roundRect } from './keyboard.js';
import { isBlack, noteName } from './piece.js';

/**
 * view: {
 *   piece, layout, clock (tick at the bottom edge), pxPerTick,
 *   hands: Set of practised hands, rangeStart, rangeEnd,
 *   step (current step or null), doneBefore (tick: practised notes before this are done),
 *   names: boolean
 * }
 */
export function drawWaterfall(ctx, w, h, v) {
  const { piece, layout, clock, pxPerTick } = v;
  ctx.fillStyle = '#101218';
  ctx.fillRect(0, 0, w, h);
  if (!piece || !layout.keys) return;

  const topTick = clock + h / pxPerTick;
  const y = (t) => h - (t - clock) * pxPerTick;

  // key lanes: darker under black keys, thin lines at B|C and E|F
  for (const [p, k] of layout.keys) {
    if (k.black) {
      ctx.fillStyle = '#0c0e13';
      ctx.fillRect(k.x, 0, k.w, h);
    } else if (p % 12 === 0 || p % 12 === 5) {
      ctx.fillStyle = p % 12 === 0 ? '#232836' : '#1a1e28';
      ctx.fillRect(Math.round(k.x), 0, 1, h);
    }
  }

  // beats and bars
  const bars = piece.bars;
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  for (const b of bars) {
    if (b.endTick < clock) continue;
    if (b.startTick > topTick) break;
    for (let t = b.startTick + b.beatTicks; t < b.endTick; t += b.beatTicks) {
      if (t < clock || t > topTick) continue;
      ctx.fillStyle = '#181c25';
      ctx.fillRect(0, Math.round(y(t)), w, 1);
    }
    if (b.startTick >= clock) {
      const yy = Math.round(y(b.startTick));
      ctx.fillStyle = '#2e3544';
      ctx.fillRect(0, yy, w, 1);
      ctx.fillStyle = '#6f7889';
      ctx.fillText(String(b.number), 6, yy - 3);
    }
  }

  // outside the practice range
  ctx.fillStyle = 'rgba(5,6,9,0.62)';
  if (v.rangeEnd < topTick) ctx.fillRect(0, 0, w, Math.max(0, y(v.rangeEnd)));
  if (v.rangeStart > clock) ctx.fillRect(0, y(v.rangeStart), w, h - y(v.rangeStart));
  if (v.rangeEnd < topTick && v.rangeEnd > clock) {
    const yy = y(v.rangeEnd);
    ctx.fillStyle = '#8a93a6';
    ctx.fillRect(0, yy, w, 2);
    ctx.textAlign = 'right';
    ctx.fillText(v.loop ? 'loop end' : 'end of range', w - 8, yy - 4);
    ctx.textAlign = 'left';
  }

  // notes
  const notes = piece.notes;
  const from = firstAtOrAfter(notes, clock - piece.maxNoteTicks - 1);
  const stepIds = new Set(v.step ? v.step.notes.map((n) => n.id) : []);
  const fs = Math.max(9, Math.min(13, layout.W * 0.36));
  for (let i = from; i < notes.length; i++) {
    const n = notes[i];
    if (n.startTick > topTick) break;
    if (n.endTick < clock) continue;
    const k = layout.key(n.pitch);
    if (!k) continue;
    const practised = v.hands.has(n.hand);
    const inRange = n.startTick >= v.rangeStart && n.startTick < v.rangeEnd;
    const y1 = y(n.startTick);
    const y0 = y(n.endTick) + 1.5;
    const hh = Math.max(4, y1 - y0);
    const inset = k.black ? 1 : 2;
    const x = k.x + inset;
    const nw = k.w - inset * 2;
    const color = COLORS[n.hand];
    const isStep = stepIds.has(n.id);
    const done = practised && inRange && n.startTick < v.doneBefore && !isStep;

    ctx.globalAlpha = !practised ? 0.2 : done ? 0.4 : 1;
    ctx.fillStyle = color;
    roundRect(ctx, x, y1 - hh, nw, hh, Math.min(5, nw / 3));
    ctx.fill();
    if (!practised) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (isStep) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (v.names && practised && nw >= 14 && hh >= fs + 4) {
      ctx.fillStyle = isBlack(n.pitch) ? '#0b0d11' : '#0b0d11';
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(noteName(n.pitch, piece.preferFlats).replace(/-?\d+$/, ''), x + nw / 2, y1 - 3);
    }
  }
  ctx.globalAlpha = 1;

  // now line
  ctx.fillStyle = 'rgba(231,233,238,0.35)';
  ctx.fillRect(0, h - 2, w, 2);
}

function firstAtOrAfter(notes, tick) {
  let lo = 0, hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].startTick < tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
