// SPDX-License-Identifier: GPL-3.0-or-later
// Choose bars: tap a bar or drag across a few, they repeat until you choose others; the bars worth
// practising next; the whole piece; forgetting the slips of a piece. Opened from the dock.
import { barScore, barSummary, scoreStep, suggestLoops } from '../stats.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const barsText = (from, to) => (from === to ? `Bar ${from}` : to === from + 1 ? `Bars ${from} and ${to}` : `Bars ${from} to ${to}`);

function markup() {
  return `
  <dialog id="barsDialog" class="pp-panel pn-dialog" aria-labelledby="barsTitle">
    <div class="pp-panel__head">
      <h2 id="barsTitle" class="pp-panel__title">Choose bars</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <p class="pp-panel__note">Tap a bar, or drag across a few. They repeat until you choose others.</p>
    <div id="barTiles" class="pp-tiles bs-tiles" role="group" aria-label="Bars"></div>
    <div class="bs-row">
      <div class="bs-key" aria-label="Colour key: grey for slips, darker means more">fewer slips<span class="bs-swatch" data-heat="1"></span><span class="bs-swatch" data-heat="2"></span><span class="bs-swatch" data-heat="3"></span><span class="bs-swatch" data-heat="4"></span>more</div>
      <button id="allBarsBtn" type="button" class="pp-btn">Whole piece</button>
    </div>
    <div class="pp-group">
      <div class="pp-row">
        <span>From bar <input id="fromBar" class="bs-num" type="number" min="1" value="1" aria-label="From bar"> to <input id="toBar" class="bs-num" type="number" min="1" value="1" aria-label="To bar"></span>
      </div>
      <div class="pp-row">
        <label id="loopLabel" for="loopChk">Repeat until I choose others<span class="pp-row__sub">L on the keyboard</span></label>
        <button id="loopChk" type="button" class="pp-switch" role="switch" aria-checked="true" aria-labelledby="loopLabel"></button>
      </div>
    </div>
    <div>
      <p class="pp-group__title">Practise next</p>
      <div id="suggest" class="pp-group bs-suggest"></div>
    </div>
    <button id="resetStats" type="button" class="bs-forget">Forget the slips in this piece</button>
  </dialog>`;
}

/** The button in the dock that opens it: "Bars 9–12". */
function slots() {
  return { 'slot-bars': `<button id="barsBtn" type="button" class="pp-btn" title="Choose the bars to practise">${icon('repeat')}<span id="barsBtnText">Bars</span></button>` };
}

function mount(app, shell) {
  const dialog = $('barsDialog');
  let tiles = [];
  let cursor = 0; // the bar being played
  let drag = null; // { from, to } while choosing by dragging across the tiles

  $('barsBtn').addEventListener('click', () => shell.open('bars'));
  const range = () => app.setRange(Number($('fromBar').value) || 1, Number($('toBar').value) || 1);
  $('fromBar').addEventListener('change', range);
  $('toBar').addEventListener('change', range);
  $('allBarsBtn').addEventListener('click', () => app.allBars());
  $('loopChk').addEventListener('click', () => app.setLoop(!app.settings.loop));
  $('resetStats').addEventListener('click', () => app.resetStats()); // it asks first

  // tap a bar, or drag across a few (mouse, pen or finger): the grid follows the pointer
  const grid = $('barTiles');
  const tileAt = (e) => {
    const el = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : e.target;
    const t = el && el.closest ? el.closest('.pp-tile') : null;
    return t && t.dataset && t.dataset.bar ? Number(t.dataset.bar) : null;
  };
  grid.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const b = tileAt(e);
    if (!b) return;
    drag = { from: b, to: b };
    if (grid.setPointerCapture) grid.setPointerCapture(e.pointerId);
    renderTiles();
  });
  grid.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const b = tileAt(e);
    if (b && b !== drag.to) (drag.to = b), renderTiles();
  });
  grid.addEventListener('pointerup', () => {
    if (!drag) return;
    const { from, to } = drag;
    drag = null;
    app.setRange(Math.min(from, to), Math.max(from, to), true);
  });
  grid.addEventListener('pointercancel', () => {
    drag = null; // the finger scrolled the tiles instead
    renderTiles();
  });

  function renderTiles() {
    const piece = app.piece;
    if (!piece || !dialog.open) return;
    const n = piece.bars.length;
    if (tiles.length !== n) {
      tiles = [];
      for (let b = 1; b <= n; b++) {
        const t = document.createElement('button');
        t.type = 'button';
        t.className = 'pp-tile';
        t.textContent = String(b);
        t.dataset.bar = String(b);
        t.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') (e.preventDefault(), app.setRange(b, b, true));
        });
        tiles.push(t);
      }
      $('barTiles').replaceChildren(...tiles);
    }
    const hands = app.handsSet();
    const data = app.tracker.data;
    const { from, to } = drag ? { from: Math.min(drag.from, drag.to), to: Math.max(drag.from, drag.to) } : app.range();
    tiles.forEach((t, i) => {
      const b = i + 1;
      const sum = barSummary(data, b, hands);
      const step = scoreStep(sum.score);
      if (step > 0) t.dataset.heat = String(step);
      else delete t.dataset.heat;
      t.setAttribute('aria-pressed', String(b >= from && b <= to));
      t.setAttribute('aria-current', String(b === cursor));
      t.title = step < 0 ? `Bar ${b}: not practised yet` : `Bar ${b}: ${Math.round(sum.score * 100)}% slips`;
    });
  }

  function renderSuggestions() {
    const piece = app.piece;
    if (!piece) return;
    const box = $('suggest');
    const hands = app.handsSet();
    const data = app.tracker.data;
    const sugg = suggestLoops(data, piece.bars.length, hands);
    box.replaceChildren();
    if (!sugg.length) {
      const hasData = piece.bars.some((b) => barScore(data, b.number, hands) != null);
      const p = document.createElement('p');
      p.className = 'bs-empty';
      p.textContent = hasData ? 'No weak bars right now. Nice!' : 'Play a few rounds: the bars where you slip show up here.';
      box.append(p);
      return;
    }
    sugg.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bs-next';
      b.textContent = barsText(s.from, s.to) + (i === 0 ? ' · most slips' : '');
      b.title = `${Math.round(s.score * 100)}% slips. Repeat these bars`;
      const chev = document.createElement('span');
      chev.innerHTML = icon('open', { size: 20 });
      b.append(chev);
      b.addEventListener('click', () => {
        app.setRange(s.from, s.to, true);
        dialog.close();
      });
      box.append(b);
    });
  }

  return {
    sync() {
      const { from, to } = app.range();
      $('fromBar').value = from;
      $('toBar').value = to;
      $('loopChk').setAttribute('aria-checked', String(!!app.settings.loop));
      const n = app.piece ? app.piece.bars.length : 0;
      $('barsBtnText').textContent = n && from === 1 && to === n ? 'All bars' : from === to ? `Bar ${from}` : `Bars ${from}–${to}`;
      renderTiles();
    },
    pieceChanged() {
      $('fromBar').max = $('toBar').max = app.piece.bars.length;
      tiles = [];
    },
    barsChanged() {
      renderSuggestions();
      renderTiles();
    },
    barCursor(bar) {
      cursor = bar;
      if (dialog.open) renderTiles();
    },
    opened() {
      renderTiles();
      renderSuggestions();
    },
  };
}

export default { name: 'bars', kind: 'dialog', dialog: 'barsDialog', markup, slots, mount };
