// SPDX-License-Identifier: GPL-3.0-or-later
// Per-bar practice statistics, saved per piece in localStorage by the app.
// Pure logic (no DOM), tested in Node.
//
// For every bar and hand we keep totals and a "difficulty" score: the share of mistakes,
// as a moving average over passes so that recent progress shows (0 = clean, 1 = all wrong).
//   mistakes in a pass = wrong + missed + skipped + 0.5 x (early + late + hesitations)

export const EMPTY = () => ({ v: 1, bars: {} });
const KEYS = ['notes', 'wrong', 'missed', 'skipped', 'early', 'late', 'ontime', 'slow'];
const SMOOTH = 0.35; // weight of the newest pass

export function passRate(p) {
  const mistakes = p.wrong + p.missed + p.skipped + 0.5 * (p.early + p.late + p.slow);
  return Math.min(1, mistakes / Math.max(1, p.notes));
}

/** Collects one pass through some bars, then folds each finished bar into the saved stats. */
export class PassTracker {
  constructor(data) {
    this.data = data || EMPTY();
    this.pending = new Map(); // "bar|hand" -> counts for this pass
  }

  add(barNo, hand, kind, n = 1) {
    const key = barNo + '|' + hand;
    if (!this.pending.has(key)) this.pending.set(key, Object.fromEntries(KEYS.map((k) => [k, 0])));
    this.pending.get(key)[kind] += n;
  }

  /** Bars with data in this pass that have not been folded in yet. */
  get pendingBars() {
    return new Set([...this.pending.keys()].map((k) => Number(k.split('|')[0])));
  }

  /** Fold finished bars into the saved stats. Returns true if anything changed. */
  flush(barNos = this.pendingBars, now = Date.now()) {
    let changed = false;
    for (const key of [...this.pending.keys()]) {
      const [barStr, hand] = key.split('|');
      const barNo = Number(barStr);
      if (!barNos.has(barNo)) continue;
      const p = this.pending.get(key);
      this.pending.delete(key);
      if (!p.notes) continue;
      const bar = (this.data.bars[barNo] ||= {});
      const rec = (bar[hand] ||= { passes: 0, score: null, ...Object.fromEntries(KEYS.map((k) => [k, 0])) });
      for (const k of KEYS) rec[k] += p[k];
      const rate = passRate(p);
      rec.score = rec.score == null ? rate : (1 - SMOOTH) * rec.score + SMOOTH * rate;
      rec.passes++;
      rec.last = now;
      changed = true;
    }
    return changed;
  }

  /** Forget the pending data of some bars without saving it. */
  drop(barNos) {
    for (const key of [...this.pending.keys()]) if (barNos.has(Number(key.split('|')[0]))) this.pending.delete(key);
  }

  /** Drop a half-played pass (restart, range change). */
  discard() {
    this.pending.clear();
  }
}

/** Difficulty of one bar for the chosen hands (average of the hands that have data), or null. */
export function barScore(data, barNo, hands) {
  const bar = data.bars[barNo];
  if (!bar) return null;
  const recs = [...hands].map((h) => bar[h]).filter((r) => r && r.passes);
  if (!recs.length) return null;
  return recs.reduce((s, r) => s + r.score, 0) / recs.length;
}

export function barSummary(data, barNo, hands) {
  const bar = data.bars[barNo] || {};
  const recs = [...hands].map((h) => [h, bar[h]]).filter(([, r]) => r && r.passes);
  return {
    score: barScore(data, barNo, hands),
    passes: recs.reduce((m, [, r]) => Math.max(m, r.passes), 0),
    byHand: Object.fromEntries(recs.map(([h, r]) => [h, r.score])),
  };
}

/** 0-4 difficulty step for the colour ramp, or -1 when there is no data. */
export function scoreStep(score) {
  if (score == null) return -1;
  if (score < 0.05) return 0;
  if (score < 0.15) return 1;
  if (score < 0.3) return 2;
  if (score < 0.5) return 3;
  return 4;
}

/**
 * Suggest up to `count` short loops around the weakest bars.
 * Starts at the weakest bar and grows to neighbours that are also weak (up to 4 bars).
 */
export function suggestLoops(data, barCount, hands, { count = 3, minScore = 0.1, maxLen = 4 } = {}) {
  const s = [];
  for (let b = 1; b <= barCount; b++) s[b] = barScore(data, b, hands);
  const used = new Set();
  const out = [];
  const order = [];
  for (let b = 1; b <= barCount; b++) if (s[b] != null && s[b] >= minScore) order.push(b);
  order.sort((a, b) => s[b] - s[a] || a - b);
  for (const b of order) {
    if (out.length >= count) break;
    if (used.has(b)) continue;
    let from = b, to = b;
    const weakEnough = (x) => x >= 1 && x <= barCount && !used.has(x) && s[x] != null && s[x] >= Math.max(minScore, 0.5 * s[b]);
    while (to - from + 1 < maxLen) {
      const left = weakEnough(from - 1) ? s[from - 1] : -1;
      const right = weakEnough(to + 1) ? s[to + 1] : -1;
      if (left < 0 && right < 0) break;
      if (right >= left) to++;
      else from--;
    }
    for (let x = from; x <= to; x++) used.add(x);
    let sum = 0, n = 0;
    for (let x = from; x <= to; x++) if (s[x] != null) (sum += s[x]), n++;
    out.push({ from, to, score: sum / n });
  }
  return out;
}
