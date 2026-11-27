// SPDX-License-Identifier: GPL-3.0-or-later
// Choose bars: the bars to practise and whether they repeat, the bars worth practising next,
// and forgetting the slips of a piece. (Today inline in the Practice controls; a panel in the redesign.)
import { barScore, suggestLoops } from '../stats.js';

const $ = (id) => document.getElementById(id);

function markup() {
  return {
    'slot-bars': `
    <div class="group">
      <span class="label">Bars</span>
      <input id="fromBar" type="number" min="1" value="1" aria-label="From bar">
      <span class="muted">to</span>
      <input id="toBar" type="number" min="1" value="1" aria-label="To bar">
      <button id="allBarsBtn" type="button" title="Whole piece">All</button>
      <label class="check"><input id="loopChk" type="checkbox" checked> Loop</label>
    </div>`,
    'slot-bars-meta': `
      <span id="suggest" class="suggest"></span>
      <span class="legend" aria-label="Colour scale">
        <span class="muted">mistakes</span>
        <span class="cell nodata" title="not practised yet"></span>
        <span class="cell s0" title="under 5%"></span><span class="cell s1" title="5–15%"></span><span class="cell s2" title="15–30%"></span><span class="cell s3" title="30–50%"></span><span class="cell s4" title="50% or more"></span>
        <span class="muted">few → many</span>
      </span>
      <button id="resetStats" type="button" class="small" title="Forget the practice stats of this piece">Reset stats</button>`,
  };
}

function mount(app) {
  const range = () => app.setRange(Number($('fromBar').value) || 1, Number($('toBar').value) || 1);
  $('fromBar').addEventListener('change', range);
  $('toBar').addEventListener('change', range);
  $('allBarsBtn').addEventListener('click', () => app.allBars());
  $('loopChk').addEventListener('change', (e) => app.setLoop(e.target.checked));
  $('resetStats').addEventListener('click', () => app.resetStats());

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
      box.textContent = hasData ? 'No weak bars right now. Nice!' : 'Play a few passes: your weakest bars will show here.';
      return;
    }
    const label = document.createElement('span');
    label.className = 'muted';
    label.textContent = 'Practise next: ';
    box.append(label);
    for (const s of sugg) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.textContent = `${s.from === s.to ? `Bar ${s.from}` : `Bars ${s.from}–${s.to}`} · ${Math.round(s.score * 100)}%`;
      b.title = 'Loop these bars';
      b.addEventListener('click', () => app.setRange(s.from, s.to, true));
      box.append(b);
    }
  }

  return {
    sync() {
      const { from, to } = app.range();
      $('fromBar').value = from;
      $('toBar').value = to;
      $('loopChk').checked = app.settings.loop;
    },
    pieceChanged() {
      $('fromBar').max = $('toBar').max = app.piece.bars.length;
    },
    barsChanged: renderSuggestions,
  };
}

export default { name: 'bars', kind: 'slots', markup, mount };
