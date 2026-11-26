// SPDX-License-Identifier: GPL-3.0-or-later
// Key geometry shared by the keyboard and the falling-notes view, and the keyboard renderer.
import { isBlack, noteName } from './piece.js';

// Black key centre offset from the boundary between its white neighbours, in white-key widths.
const BLACK_OFFSET = { 1: -0.09, 3: 0.09, 6: -0.11, 8: 0, 10: 0.11 };

export const COLORS = {
  R: '#4ea8ff',
  L: '#ffb547',
  ok: '#3fd68f',
  bad: '#ff5f5f',
  held: '#9aa0aa',
};

export class KeyLayout {
  constructor(lo = 21, hi = 108) {
    this.setRange(lo, hi);
    this.width = 0;
  }

  setRange(lo, hi) {
    lo = Math.max(21, lo);
    hi = Math.min(108, hi);
    while (isBlack(lo)) lo--;
    while (isBlack(hi)) hi++;
    this.lo = lo;
    this.hi = hi;
    this.whites = 0;
    for (let p = lo; p <= hi; p++) if (!isBlack(p)) this.whites++;
    if (this.width) this.resize(this.width);
  }

  resize(width) {
    this.width = width;
    const W = width / this.whites;
    this.W = W;
    this.bw = W * 0.6;
    this.keys = new Map();
    let wi = 0;
    for (let p = this.lo; p <= this.hi; p++) {
      if (!isBlack(p)) {
        this.keys.set(p, { x: wi * W, w: W, black: false });
        wi++;
      } else {
        const cx = wi * W + BLACK_OFFSET[p % 12] * W;
        this.keys.set(p, { x: cx - this.bw / 2, w: this.bw, black: true });
      }
    }
  }

  key(p) {
    return this.keys && this.keys.get(p);
  }

  /** Which key is at (x, y) on a keyboard of height h? */
  hit(x, y, h) {
    if (!this.keys) return null;
    if (y < h * 0.62) {
      for (const [p, k] of this.keys) if (k.black && x >= k.x && x < k.x + k.w) return p;
    }
    for (const [p, k] of this.keys) if (!k.black && x >= k.x && x < k.x + k.w) return p;
    return null;
  }
}

/**
 * state: {
 *   targets: Map<pitch, 'R'|'L'|'B'>, good: Set, wrong: Set, held: Set,
 *   flashes: Map<pitch, msTimestamp>  (recent wrong notes, fade out)
 *   sounding: Map<pitch, 'R'|'L'>  (notes the app is playing: accompaniment, Listen)
 *   pedalLane: { x, w, target, foot, app }  (the pedal key: the music wants it down / your foot / the app)
 *   preferFlats, now
 * }
 */
export function drawKeyboard(ctx, layout, w, h, state) {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0b0d11';
  ctx.fillRect(0, 0, w, h);
  const top = 6; // felt strip
  const kh = h - top;
  const bh = kh * 0.62;
  const now = state.now || 0;

  const fillFor = (p, black) => {
    if (state.wrong.has(p)) return COLORS.bad;
    if (state.good.has(p)) return COLORS.ok;
    const t = state.targets.get(p);
    if (t === 'R' || t === 'L') return COLORS[t];
    if (t === 'B') return null; // drawn split below
    if (state.held.has(p)) return COLORS.held;
    const f = state.flashes.get(p);
    if (f && now - f < 450) return mix(black ? '#1c1f26' : '#ebe8e2', COLORS.bad, 1 - (now - f) / 450);
    const s = state.sounding && state.sounding.get(p);
    if (s) return mix(black ? '#1c1f26' : '#ebe8e2', COLORS[s] || COLORS.R, 0.6);
    return black ? '#1c1f26' : '#ebe8e2';
  };

  // white keys
  for (const [p, k] of layout.keys) {
    if (k.black) continue;
    const pressed = state.held.has(p);
    const fill = fillFor(p, false);
    const x = k.x + 0.5;
    const kw = k.w - 1;
    ctx.fillStyle = fill || COLORS.R;
    roundRect(ctx, x, top, kw, kh - (pressed ? 0 : 3), 0, Math.min(6, kw * 0.18));
    ctx.fill();
    if (!fill) {
      ctx.fillStyle = COLORS.L;
      roundRect(ctx, x, top + kh / 2, kw, kh / 2 - 3, 0, Math.min(6, kw * 0.18));
      ctx.fill();
    }
    if (!pressed) {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(x, top + kh - 3, kw, 3);
    }
  }
  // black keys
  for (const [p, k] of layout.keys) {
    if (!k.black) continue;
    const pressed = state.held.has(p);
    const fill = fillFor(p, true);
    ctx.fillStyle = fill ? fill : COLORS.R;
    roundRect(ctx, k.x, top, k.w, bh - (pressed ? 0 : 2), 0, Math.min(4, k.w * 0.2));
    ctx.fill();
    if (!fill) {
      ctx.fillStyle = COLORS.L;
      ctx.fillRect(k.x, top + bh / 2, k.w, bh / 2 - 2);
    }
    if (fill === '#1c1f26') {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(k.x + k.w * 0.15, top, k.w * 0.7, bh * 0.85);
    }
  }
  // felt strip
  ctx.fillStyle = '#3a1f26';
  ctx.fillRect(0, 0, w, top);

  if (state.pedalLane && state.pedalLane.w > 0) drawPedalKey(ctx, state.pedalLane, top, h);

  // labels
  const fs = Math.max(9, Math.min(15, layout.W * 0.38));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const [p, k] of layout.keys) {
    const isTarget = state.targets.has(p) || state.good.has(p) || state.wrong.has(p);
    const name = noteName(p, state.preferFlats);
    if (isTarget) {
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      ctx.fillStyle = k.black ? '#0b0d11' : '#0b0d11';
      const y = k.black ? top + bh - 8 : top + kh - 10;
      if (k.black) {
        // label above the black key area on the white keys would collide; draw inside, small
        ctx.font = `700 ${Math.max(8, fs * 0.8)}px system-ui, sans-serif`;
      }
      ctx.fillText(name.replace(/-?\d+$/, ''), k.x + k.w / 2, y - (k.black ? 0 : fs + 2));
      if (!k.black) {
        ctx.font = `600 ${fs * 0.8}px system-ui, sans-serif`;
        ctx.fillText(name.match(/-?\d+$/)[0], k.x + k.w / 2, y);
      }
    } else if (p % 12 === 0 && !k.black) {
      ctx.font = `${p === 60 ? 700 : 500} ${fs * 0.8}px system-ui, sans-serif`;
      ctx.fillStyle = p === 60 ? '#5a606b' : '#8b909a';
      ctx.fillText(name, k.x + k.w / 2, top + kh - 10);
    }
  }
}

/** The sustain pedal, drawn as a key at the right of the keyboard. */
function drawPedalKey(ctx, lane, top, h) {
  const x = lane.x + 5;
  const w = lane.w - 10;
  const y = top + 8;
  const ph = h - y - 10;
  ctx.fillStyle = lane.foot ? '#e7e9ee' : lane.app ? '#8a8f98' : '#1c1f26';
  roundRect(ctx, x, y, w, ph, 6);
  ctx.fill();
  ctx.lineWidth = lane.target ? 2 : 1;
  ctx.strokeStyle = lane.target ? '#c9ced8' : '#2f3542';
  ctx.stroke();
  ctx.save();
  ctx.translate(x + w / 2, y + ph / 2);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = lane.foot || lane.app ? '#0b0d11' : '#8b909a';
  ctx.font = '700 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Pedal', 0, 0);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, rTop, rBottom = rTop) {
  w = Math.max(0, w);
  h = Math.max(0, h);
  rTop = Math.min(rTop, w / 2, h / 2);
  rBottom = Math.min(rBottom, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rTop, y);
  ctx.lineTo(x + w - rTop, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rTop);
  ctx.lineTo(x + w, y + h - rBottom);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rBottom, y + h);
  ctx.lineTo(x + rBottom, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rBottom);
  ctx.lineTo(x, y + rTop);
  ctx.quadraticCurveTo(x, y, x + rTop, y);
  ctx.closePath();
}

function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (s) => [(s >> 16) & 255, (s >> 8) & 255, s & 255];
  const [r1, g1, b1] = ch(pa), [r2, g2, b2] = ch(pb);
  const r = Math.round(r1 + (r2 - r1) * t), g = Math.round(g1 + (g2 - g1) * t), bl = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r},${g},${bl})`;
}
