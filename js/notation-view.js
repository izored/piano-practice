// SPDX-License-Identifier: GPL-3.0-or-later
// Draws the notation from js/notation.js with VexFlow (vendor/vexflow, MIT), on a canvas:
// one system of a few bars around the current bar, the current bar highlighted and the notes
// you have to play now coloured by hand.
import { buildNotation, vexKey } from './notation.js';

const PAPER = '#f4f1ea';
const INK = '#1b1d22';
const HIGHLIGHT = '#f6e3a1';
const HAND_INK = { R: '#1f64b8', L: '#a35a00' };
const REST_KEY = { treble: 'b/4', bass: 'd/3' };
const STAFF_GAP = 92; // px between the two staves

export class SheetView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx2d = canvas.getContext('2d');
    this.key = null;
    this.cache = new Map();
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

  /**
   * state: { piece, barNo, highlight: Map(noteId -> hand), width, height, dpr }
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
    const key = [piece.name, piece.notes.length, piece.handMap && JSON.stringify(piece.handMap), first, last, state.barNo, [...hl.keys()].join(','), width, height].join('|');
    if (key === this.key) return { first, last };
    this.key = key;

    const cacheKey = `${piece.name}|${piece.notes.length}|${JSON.stringify(piece.handMap)}|${first}-${last}`;
    if (!this.cache.has(cacheKey)) {
      if (this.cache.size > 40) this.cache.clear();
      this.cache.set(cacheKey, buildNotation(piece, first, last));
    }
    const model = this.cache.get(cacheKey);

    const dpr = state.dpr || 1;
    const c = this.canvas;
    c.width = Math.round(width * dpr);
    c.height = Math.round(height * dpr);
    const g = this.ctx2d;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = PAPER;
    g.fillRect(0, 0, width, height);

    const scale = Math.max(0.6, Math.min(1.1, height / 240));
    g.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    const W = width / scale;
    const ctx = new VF.CanvasContext(g);
    ctx.setFillStyle(INK);
    ctx.setStrokeStyle(INK);

    try {
      this.draw(VF, ctx, g, model, piece, state.barNo, hl, W);
      this.error = null;
    } catch (e) {
      this.error = e;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.fillStyle = INK;
      g.font = '14px system-ui, sans-serif';
      g.fillText(`Could not draw these bars: ${e.message}`, 12, 24);
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#6b6f78';
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText('Notation drawn from the MIDI file (simplified)', width - 10, height - 8);
    g.textAlign = 'left';
    return { first, last };
  }

  draw(VF, ctx, g, model, piece, barNo, hl, W) {
    const n = model.bars.length;
    const top = 8;
    const firstExtra = 58 + Math.abs(piece.key.sharpsFlats || 0) * 10 + 26;
    const barW = Math.max(120, (W - 20 - firstExtra) / n);
    let x = 10;
    const lastNote = { R: null, L: null }; // for ties over the bar line
    let prevSig = null;

    model.bars.forEach((bar, i) => {
      const w = barW + (i === 0 ? firstExtra : 0);
      const sig = `${bar.numerator}/${bar.denominator}`;
      const up = new VF.Stave(x, top, w);
      const low = new VF.Stave(x, top + STAFF_GAP, w);
      if (i === 0) {
        up.addClef(model.clefs.R).addKeySignature(model.key);
        low.addClef(model.clefs.L).addKeySignature(model.key);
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
        g.save();
        g.fillStyle = HIGHLIGHT;
        g.fillRect(x + (i === 0 ? firstExtra - 12 : 0), y0, w - (i === 0 ? firstExtra - 12 : 0), y1 - y0);
        g.restore();
      }
      up.setContext(ctx).draw();
      low.setContext(ctx).draw();
      if (i === 0) {
        new VF.StaveConnector(up, low).setType('brace').setContext(ctx).draw();
        new VF.StaveConnector(up, low).setType('singleLeft').setContext(ctx).draw();
      }
      new VF.StaveConnector(up, low).setType(i === n - 1 ? 'singleRight' : 'singleRight').setContext(ctx).draw();

      const voices = [];
      const beams = [];
      const ties = [];
      for (const [hand, stave] of [['R', up], ['L', low]]) {
        const clef = model.clefs[hand];
        const notes = [];
        for (const ev of bar.staves[hand]) {
          const color = ev.noteIds.some((id) => hl.has(id)) ? HAND_INK[hand] : null;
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
            const indices = ev.rest ? [] : ev.keys.map((_, j) => j);
            if (!ev.rest && k === 0 && ev.tiedFromPrev && lastNote[hand] && lastNote[hand].tie) {
              ties.push(new VF.StaveTie({ first_note: lastNote[hand].note, last_note: note, first_indices: indices, last_indices: indices }));
            }
            if (!ev.rest && k > 0) {
              const prev = notes[notes.length - 1];
              ties.push(new VF.StaveTie({ first_note: prev, last_note: note, first_indices: indices, last_indices: indices }));
            }
            notes.push(note);
            lastNote[hand] = ev.rest ? null : { note, tie: !!p.tieToNext };
          });
        }
        const voice = new VF.Voice({ num_beats: bar.numerator, beat_value: bar.denominator }).setMode(VF.Voice.Mode.SOFT);
        voice.addTickables(notes);
        VF.Accidental.applyAccidentals([voice], model.key);
        const beamable = notes.filter((nt) => !nt.isRest());
        if (beamable.length > 1) beams.push(...VF.Beam.generateBeams(notes, { groups: VF.Beam.getDefaultBeamGroups(sig) }));
        voices.push([voice, stave]);
      }
      const startX = Math.max(up.getNoteStartX(), low.getNoteStartX());
      up.setNoteStartX(startX);
      low.setNoteStartX(startX);
      const formatter = new VF.Formatter();
      for (const [v] of voices) formatter.joinVoices([v]);
      formatter.format(voices.map(([v]) => v), Math.max(40, up.getNoteEndX() - startX - 14));
      for (const [v, stave] of voices) v.draw(ctx, stave);
      for (const b of beams) b.setContext(ctx).draw();
      for (const t of ties) t.setContext(ctx).draw();
      x += w;
    });
  }
}
