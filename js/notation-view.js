// SPDX-License-Identifier: GPL-3.0-or-later
// Draws the notation from js/notation.js with VexFlow (vendor/vexflow, MIT), on a canvas:
// one line of a few bars around the current bar, the current bar highlighted and the notes
// you have to play now in the "now" colour.
import { buildNotation, vexKey, diatonicStep } from './notation.js';

// Colours from the design tokens (setSheetColors). The notation stays in ink; the current bar sits on sky-wash and the
// notes to play now are sky-deep, in both hands (the staff says which hand). Defaults: the light theme.
const C = { paper: '#ffffff', ink: '#1d1d1f', wash: '#e6f4ff', now: '#0a6ebd', soft: '#6e6e73', suggested: '#8e8e93' };
const TOKENS = { paper: 'paper', ink: 'ink', wash: 'sky-wash', now: 'sky-deep', soft: 'graphite', suggested: 'pedal-suggested' };

/** Read the colours again from the tokens, e.g. setSheetColors(tokenColor) after the Look changes. */
export function setSheetColors(read) {
  for (const [k, t] of Object.entries(TOKENS)) {
    const v = String(read(t, C[k]) || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(v)) C[k] = v;
  }
}
const REST_KEY = { treble: 'b/4', bass: 'd/3' };
const STAFF_GAP = 92; // px between the tops of the two staves
const LEFT = 22; // room for the brace
// diatonic steps of the top and bottom staff lines (C4 = 28)
const LINES = { treble: { top: 38, bottom: 30 }, bass: { top: 26, bottom: 18 } };

export class SheetView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx2d = canvas.getContext('2d');
    this.key = null;
    this.cache = new WeakMap(); // piece -> Map(range -> notation); a new piece object starts afresh
    this.error = null;
  }

  get VF() {
    const V = globalThis.Vex;
    return V ? V.Flow || V : null;
  }

  get available() {
    return !!this.VF;
  }

  /** How many bars fit on one line at this width. */
  static barsPerSystem(width) {
    return Math.max(1, Math.min(6, Math.floor((width - 90) / 230)));
  }

  modelFor(piece, first, last) {
    if (!this.cache.has(piece)) this.cache.set(piece, new Map());
    const m = this.cache.get(piece);
    const k = first + '-' + last;
    if (!m.has(k)) m.set(k, buildNotation(piece, first, last));
    return m.get(k);
  }

  /**
   * state: { piece, barNo, highlight: Map(noteId -> hand), width, height, dpr,
   *          pedal: { intervals: [{ down, up }], suggested } }
   * Returns the bar range shown.
   */
  render(state) {
    const VF = this.VF;
    const { piece, width, height } = state;
    if (!VF || !piece || width < 50 || height < 50) return null;
    const per = SheetView.barsPerSystem(width);
    const first = Math.floor((state.barNo - 1) / per) * per + 1;
    const last = Math.min(piece.bars.length, first + per - 1);
    const hl = state.highlight || new Map();
    if (this.lastPiece !== piece) {
      this.lastPiece = piece;
      this.key = null;
    }
    const pedal = state.pedal && state.pedal.intervals ? state.pedal : { intervals: [], suggested: false };
    const sysStart = piece.bars[first - 1].startTick;
    const sysEnd = piece.bars[last - 1].endTick;
    const pedalHere = pedal.intervals.filter((iv) => iv.up > sysStart && iv.down < sysEnd);
    const key = [first, last, state.barNo, [...hl.keys()].join(','), width, height, pedal.suggested, pedalHere.map((iv) => iv.down + '-' + iv.up).join(',')].join('|');
    if (key === this.key) return { first, last };
    this.key = key;
    const model = this.modelFor(piece, first, last);

    // room for notes far above the upper staff or below the lower one
    let above = 0, below = 0;
    for (const bar of model.bars) {
      for (const ev of bar.staves.R) if (!ev.rest) above = Math.max(above, diatonicStep(ev.keys[ev.keys.length - 1], piece.preferFlats) - LINES[bar.clefs.R].top);
      for (const ev of bar.staves.L) if (!ev.rest) below = Math.max(below, LINES[bar.clefs.L].bottom - diatonicStep(ev.keys[0], piece.preferFlats));
    }
    const extraTop = Math.max(0, above * 5 + 16 - 40);
    const extraBottom = Math.max(0, below * 5 + 16 - 34);
    const pedalRoom = pedalHere.length ? 26 : 0;
    const needed = 8 + extraTop + STAFF_GAP + 80 + 34 + extraBottom + pedalRoom + 14;

    const dpr = state.dpr || 1;
    const c = this.canvas;
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const g = this.ctx2d;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.paper;
    g.fillRect(0, 0, width, height);

    const scale = Math.max(0.45, Math.min(1.1, height / needed));
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const W = width / scale;
    const ctx = new VF.CanvasContext(g);
    ctx.setFillStyle(C.ink);
    ctx.setStrokeStyle(C.ink);

    try {
      this.draw(VF, ctx, g, model, piece, state.barNo, hl, W, 8 + extraTop, { intervals: pedalHere, suggested: pedal.suggested, line: Math.max(0, Math.ceil(below / 2) - 1) });
      this.error = null;
    } catch (e) {
      this.error = e;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = C.ink;
      g.font = '14px Inter, system-ui, sans-serif';
      g.fillText(`Could not draw these bars: ${e.message}`, 12, 24);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = C.soft;
    g.font = '500 12px Inter, system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText('Drawn from the MIDI file, simplified' + (pedalHere.length && pedal.suggested ? ' · pedal: suggested' : ''), width - 10, height - 8);
    g.textAlign = 'left';
    return { first, last };
  }

  draw(VF, ctx, g, model, piece, barNo, hl, W, top, pedal = null) {
    const n = model.bars.length;
    const firstExtra = 58 + Math.abs(piece.key.sharpsFlats || 0) * 10 + 26;
    const barW = Math.max(120, (W - LEFT - 10 - firstExtra) / n);
    let x = LEFT;
    const lastNote = { R: null, L: null }; // for ties over the bar line
    let prevSig = null;
    const prevClef = { R: null, L: null };
    const lowNotes = []; // lower staff notes with their ticks, for the pedal line
    const barStarts = []; // where each bar's notes begin, for the pedal line
    let lastLow = null;

    model.bars.forEach((bar, i) => {
      const w = barW + (i === 0 ? firstExtra : 0);
      const sig = `${bar.numerator}/${bar.denominator}`;
      const up = new VF.Stave(x, top, w);
      const low = new VF.Stave(x, top + STAFF_GAP, w);
      lastLow = low;
      for (const [hand, stave] of [['R', up], ['L', low]]) {
        const clef = bar.clefs[hand];
        if (i === 0) stave.addClef(clef);
        else if (clef !== prevClef[hand]) stave.addClef(clef, 'small');
        prevClef[hand] = clef;
        if (i === 0) stave.addKeySignature(model.key);
      }
      if (sig !== prevSig) {
        up.addTimeSignature(sig);
        low.addTimeSignature(sig);
      }
      prevSig = sig;
      up.setMeasure(bar.number);

      if (bar.number === barNo) {
        const y0 = up.getYForLine(0) - 22;
        const y1 = low.getYForLine(4) + 22;
        const inset = i === 0 ? firstExtra - 12 : 0;
        g.save();
        g.fillStyle = C.wash;
        g.fillRect(x + inset, y0, w - inset, y1 - y0);
        g.restore();
      }
      up.setContext(ctx).draw();
      low.setContext(ctx).draw();
      if (i === 0) {
        new VF.StaveConnector(up, low).setType('brace').setContext(ctx).draw();
        new VF.StaveConnector(up, low).setType('singleLeft').setContext(ctx).draw();
      }
      new VF.StaveConnector(up, low).setType('singleRight').setContext(ctx).draw();

      const voices = [];
      const beams = [];
      const ties = [];
      for (const [hand, stave] of [['R', up], ['L', low]]) {
        const clef = bar.clefs[hand];
        const notes = [];
        const events = bar.staves[hand];
        events.forEach((ev, e) => {
          const color = ev.noteIds.some((id) => hl.has(id)) ? C.now : null;
          const indices = ev.rest ? [] : ev.keys.map((_, j) => j);
          ev.pieces.forEach((p, k) => {
            const note = new VF.StaveNote({
              keys: ev.rest ? [REST_KEY[clef]] : ev.keys.map((pitch) => vexKey(pitch, piece.preferFlats)),
              duration: p.duration + (ev.rest ? 'r' : ''),
              dots: p.dots,
              clef,
              auto_stem: true,
              align_center: !!ev.wholeBar,
            });
            if (p.dots) VF.Dot.buildAndAttach([note], { all: true });
            if (color) note.setStyle({ fillStyle: color, strokeStyle: color });
            if (!ev.rest && k === 0 && ev.tiedFromPrev) {
              // from the previous bar, or from the edge of the line when it began on the line before
              const prev = lastNote[hand] && lastNote[hand].tie ? lastNote[hand].note : null;
              ties.push(new VF.StaveTie({ first_note: prev, last_note: note, first_indices: indices, last_indices: indices }));
            }
            if (!ev.rest && k > 0) {
              ties.push(new VF.StaveTie({ first_note: notes[notes.length - 1], last_note: note, first_indices: indices, last_indices: indices }));
            }
            notes.push(note);
            // (a whole-bar rest sits in the middle of the bar: the bar start stands for it)
            if (hand === 'L' && !ev.wholeBar) lowNotes.push({ note, tick: p.tick ?? ev.startTick });
            lastNote[hand] = ev.rest ? null : { note, tie: !!p.tieToNext };
            // held into the next line: a tie to the edge
            if (i === n - 1 && e === events.length - 1 && k === ev.pieces.length - 1 && !ev.rest && p.tieToNext) {
              ties.push(new VF.StaveTie({ first_note: note, last_note: null, first_indices: indices, last_indices: indices }));
            }
          });
        });
        const voice = new VF.Voice({ num_beats: bar.numerator, beat_value: bar.denominator }).setMode(VF.Voice.Mode.SOFT);
        voice.addTickables(notes);
        VF.Accidental.applyAccidentals([voice], model.key);
        if (notes.filter((nt) => !nt.isRest()).length > 1) beams.push(...VF.Beam.generateBeams(notes, { groups: VF.Beam.getDefaultBeamGroups(sig) }));
        voices.push([voice, stave]);
      }
      const startX = Math.max(up.getNoteStartX(), low.getNoteStartX());
      up.setNoteStartX(startX);
      low.setNoteStartX(startX);
      barStarts.push({ tick: bar.startTick, x: startX });
      const formatter = new VF.Formatter();
      for (const [v] of voices) formatter.joinVoices([v]);
      formatter.format(voices.map(([v]) => v), Math.max(40, up.getNoteEndX() - startX - 14));
      for (const [v, stave] of voices) v.draw(ctx, stave);
      for (const b of beams) b.setContext(ctx).draw();
      for (const t of ties) t.setContext(ctx).draw();
      x += w;
    });
    if (pedal && pedal.intervals.length && barStarts.length) {
      try {
        this.drawPedal(g, piece, lowNotes, barStarts, pedal, lastLow, x, model.bars[n - 1]);
      } catch {
        // a pedal mark that cannot be placed is left out rather than breaking the sheet
      }
    }
  }

  /**
   * "Ped." and a line under the lower staff: a notch where the pedal changes, a hook where it
   * comes up; a pedal still down at the end of the line runs to the edge. A suggested pedal is grey.
   */
  drawPedal(g, piece, lowNotes, barStarts, pedal, lowStave, endX, lastBar) {
    const unit = piece.ppq / 8; // a 32nd note
    const delay = Math.max(1, Math.round(piece.ppq / 16)); // the suggested pedal presses this late
    const CHANGE = piece.ppq / 4; // a lift and a press this close together are one change (a notch)
    // where things are on this line: bar starts and the lower staff's notes
    const pts = [...barStarts, ...lowNotes.map((n) => ({ tick: n.tick, x: n.note.getAbsoluteX() }))].sort(
      (a, b) => a.tick - b.tick || b.x - a.x,
    );
    const t0 = barStarts[0].tick;
    const last = piece.bars[lastBar.number - 1];
    const t1 = lastBar.startTick + (last.endTick - last.startTick);
    const lineStart = barStarts[0].x - 8;
    const lineEnd = endX - 4;
    const y = lowStave.getYForBottomText((pedal.line || 0) + 3);
    const color = pedal.suggested ? C.suggested : C.ink;
    g.save();
    g.strokeStyle = color;
    g.fillStyle = color;
    g.lineWidth = 1.2;
    g.font = 'italic 700 14px Georgia, "Times New Roman", serif';
    const textW = (g.measureText && g.measureText('Ped.').width) || 30;
    const xAt = (t) => {
      const p = pts.find((m) => m.tick >= t - unit / 2);
      return p ? p.x : lineEnd;
    };
    const ivs = pedal.intervals;
    const isChange = (a, b) => !!a && !!b && b.down >= a.up && b.down - a.up <= CHANGE;
    for (let i = 0; i < ivs.length; i++) {
      const iv = ivs[i];
      const prev = ivs[i - 1];
      const next = ivs[i + 1];
      // a press in the last 32nd of a line belongs to the next line
      if (iv.up <= t0 || iv.down >= t1 - unit) continue;
      const fromChange = isChange(prev, iv) && prev.up > t0; // the notch is on this line
      const toChange = isChange(iv, next) && next.down < t1 - unit;
      let x0;
      let label = false;
      if (iv.down < t0 - unit) x0 = lineStart; // carried over from the line before: in from the edge
      else if (fromChange) x0 = xAt(prev.up) + 5; // goes on from the notch
      else {
        // a fresh press: "Ped." (at the start of the line when it is pressed there)
        x0 = iv.down - t0 <= unit ? lineStart : Math.min(xAt(iv.down - delay), lineEnd - textW - 8);
        label = true;
      }
      const x1 = iv.up >= t1 ? lineEnd : Math.max(x0, Math.min(lineEnd, xAt(iv.up)));
      let from = x0;
      if (label) {
        g.fillText('Ped.', x0 - 4, y + 4);
        from = x0 + textW;
      }
      const to = toChange ? x1 - 5 : x1;
      g.beginPath();
      if (to > from) {
        g.moveTo(from, y);
        g.lineTo(to, y);
      }
      if (toChange) {
        // the notch: lift and press again
        g.moveTo(x1 - 5, y);
        g.lineTo(x1, y - 8);
        g.lineTo(x1 + 5, y);
      } else if (iv.up < t1) {
        g.moveTo(x1, y);
        g.lineTo(x1, y - 8);
      }
      g.stroke();
    }
    g.restore();
  }
}
