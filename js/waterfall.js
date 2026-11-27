// SPDX-License-Identifier: GPL-3.0-or-later
// Falling-notes view. Notes fall toward the keyboard; the bottom edge is "now".
import { COLORS, roundRect } from './keyboard.js';
import { noteName } from './piece.js';

const FONT = 'Inter, system-ui, sans-serif';

/**
 * view: {
 *   piece, layout, clock (tick at the bottom edge), pxPerTick,
 *   hands: Set of practised hands, rangeStart, rangeEnd, loop,
 *   noteState(note) -> 'current' | 'done' | 'ontime' | 'early' | 'late' | 'missed' | null,
 *   sounding: Set of pitches playing right now (Listen), names: boolean,
 *   feedback: [{ pitch, text, color, t }], now,
 *   pedal: { intervals: [{ down, up }], suggested, laneX, laneW,  (sustain pedal blocks in a lane at the right)
 *            ring: Map(noteId -> tick), maxRing }  (notes that keep ringing under the pedal: a faint tail)
 * }
 */
export function drawWaterfall(ctx, w, h, v) {
  const { piece, layout, clock, pxPerTick } = v;
  ctx.fillStyle = COLORS.paper;
  ctx.fillRect(0, 0, w, h);
  if (!piece || !layout.keys || w < 1 || h < 1) return; // hidden (sheet music view, another screen): nothing to draw

  const topTick = clock + h / pxPerTick;
  const y = (t) => h - (t - clock) * pxPerTick;

  // key lanes: darker under black keys, thin lines at B|C and E|F
  for (const [p, k] of layout.keys) {
    if (k.black) {
      ctx.fillStyle = COLORS.surface;
      ctx.fillRect(k.x, 0, k.w, h);
    } else if (p % 12 === 0 || p % 12 === 5) {
      ctx.fillStyle = p % 12 === 0 ? COLORS.line : COLORS.mist;
      ctx.fillRect(Math.round(k.x), 0, 1, h);
    }
  }

  // beats and bars
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  for (const b of piece.bars) {
    if (b.endTick < clock) continue;
    if (b.startTick > topTick) break;
    for (let t = b.startTick + b.beatTicks; t < b.endTick; t += b.beatTicks) {
      if (t < clock || t > topTick) continue;
      ctx.fillStyle = COLORS.mist;
      ctx.fillRect(0, Math.round(y(t)), w, 1);
    }
    if (b.startTick >= clock) {
      const yy = Math.round(y(b.startTick));
      ctx.fillStyle = COLORS.line;
      ctx.fillRect(0, yy, w, 1);
      ctx.fillStyle = COLORS.soft;
      ctx.fillText(String(b.number), 6, yy - 3);
    }
  }

  // sustain pedal: blocks falling in their own lane, a gap where the pedal changes
  if (v.pedal && v.pedal.laneW > 0) {
    const lx = v.pedal.laneX;
    const lw = v.pedal.laneW;
    ctx.fillStyle = COLORS.surface;
    ctx.fillRect(lx, 0, lw, h);
    ctx.fillStyle = COLORS.line;
    ctx.fillRect(Math.round(lx), 0, 1, h);
    ctx.font = `600 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const iv of v.pedal.intervals) {
      if (iv.up < clock || iv.down > topTick) continue;
      const y0 = Math.max(0, y(iv.up)) + 1;
      const y1 = Math.min(h, y(iv.down));
      if (y1 - y0 < 2) continue;
      ctx.globalAlpha = 1;
      ctx.fillStyle = v.pedal.suggested ? COLORS.pedalSuggested : COLORS.pedalWritten;
      roundRect(ctx, lx + 6, y0, lw - 12, y1 - y0, Math.min(4, (lw - 12) / 3));
      ctx.fill();
      ctx.globalAlpha = 1;
      if (y1 - y0 > 26) {
        ctx.fillStyle = v.pedal.suggested ? COLORS.paper : COLORS.onInk;
        ctx.fillText('Ped', lx + lw / 2, y1 - 4);
      }
    }
    ctx.globalAlpha = 1;
  }

  // outside the practice range
  ctx.fillStyle = COLORS.paper;
  ctx.globalAlpha = 0.7;
  if (v.rangeEnd < topTick) ctx.fillRect(0, 0, w, Math.max(0, y(v.rangeEnd)));
  if (v.rangeStart > clock) ctx.fillRect(0, y(v.rangeStart), w, h - y(v.rangeStart));
  ctx.globalAlpha = 1;
  if (v.rangeEnd < topTick && v.rangeEnd > clock) {
    const yy = y(v.rangeEnd);
    ctx.fillStyle = COLORS.soft;
    ctx.fillRect(0, yy, w, 2);
    ctx.textAlign = 'right';
    ctx.fillText(v.loop ? 'back to the start of these bars' : 'end of these bars', (v.pedal && v.pedal.laneW ? v.pedal.laneX : w) - 8, yy - 4);
    ctx.textAlign = 'left';
  }
  if (v.rangeStart > clock && v.rangeStart < topTick) {
    const yy = y(v.rangeStart);
    ctx.fillStyle = COLORS.soft;
    ctx.fillRect(0, yy, w, 2);
  }

  // notes
  const notes = piece.notes;
  const ring = v.pedal && v.pedal.ring;
  const from = firstAtOrAfter(notes, clock - Math.max(piece.maxNoteTicks, (v.pedal && v.pedal.maxRing) || 0) - 1);
  const fs = Math.max(9, Math.min(13, layout.W * 0.36));
  const stateOf = v.noteState || (() => null);
  for (let i = from; i < notes.length; i++) {
    const n = notes[i];
    if (n.startTick > topTick) break;
    const ringEnd = ring ? ring.get(n.id) : undefined;
    if (Math.max(n.endTick, ringEnd || 0) < clock) continue;
    const k = layout.key(n.pitch);
    if (!k) continue;
    const practised = v.hands.has(n.hand);
    const inRange = n.startTick >= v.rangeStart && n.startTick < v.rangeEnd;
    const state = practised && inRange ? stateOf(n) : null;
    const y1 = y(n.startTick);
    const y0 = y(n.endTick) + 1.5;
    const hh = Math.max(4, y1 - y0);
    const inset = k.black ? 1 : 2;
    const x = k.x + inset;
    const nw = k.w - inset * 2;
    const r = Math.min(5, nw / 3);

    let color = n.hand === 'L' ? COLORS.L : COLORS.R;
    let alpha = practised ? 1 : 0.2;
    if (state === 'done') alpha = 0.4;
    else if (state === 'ontime') color = COLORS.ok;
    else if (state === 'early' || state === 'late') (color = COLORS.ok), (alpha = 0.6);
    else if (state === 'missed') alpha = 0.25;

    // the note rings on under the pedal: a faint, narrower tail (you may lift your finger)
    if (ringEnd > n.endTick) {
      const t1 = y(n.endTick);
      const t0 = Math.max(0, y(ringEnd));
      if (t1 - t0 > 1) {
        ctx.globalAlpha = practised ? 0.26 : 0.1;
        ctx.fillStyle = n.hand === 'L' ? COLORS.L : COLORS.R;
        roundRect(ctx, x + nw * 0.28, t0, nw * 0.44, t1 - t0, Math.min(3, nw * 0.2));
        ctx.fill();
      }
    }

    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    roundRect(ctx, x, y1 - hh, nw, hh, r);
    ctx.fill();
    if (!practised) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    if (state === 'current' || (v.sounding && v.sounding.has(n.pitch) && n.startTick <= clock && n.endTick > clock)) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = COLORS.ink;
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (state === 'missed') {
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = COLORS.soft; // missed: quiet, red is only for a wrong key you hold
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (v.names && practised && nw >= 14 && hh >= fs + 4) {
      ctx.fillStyle = COLORS.label;
      ctx.font = `700 ${fs}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(noteName(n.pitch, piece.preferFlats).replace(/-?\d+$/, ''), x + nw / 2, y1 - 3);
    }
  }
  ctx.globalAlpha = 1;

  // play-along feedback labels, rising and fading above the key
  if (v.feedback && v.feedback.length) {
    ctx.font = `700 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (const f of v.feedback) {
      const k = layout.key(f.pitch);
      if (!k) continue;
      const age = (v.now - f.t) / 900;
      if (age < 0 || age > 1) continue;
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = f.color;
      const cx = Math.min(w - 40, Math.max(40, k.x + k.w / 2));
      ctx.fillText(f.text, cx, h - 10 - age * 40);
    }
    ctx.globalAlpha = 1;
  }

  // now line
  ctx.fillStyle = COLORS.lineStrong;
  ctx.fillRect(0, h - 1, w, 1);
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
