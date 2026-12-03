// SPDX-License-Identifier: GPL-3.0-or-later
// Listen first: hear this phrase, the bars you chose or the whole piece, only your hand or both, and
// having it played before each round. With Repeat on (Choose bars), it plays again and again until you stop it. Opened from "Listen first" next to the piece title.
import { barIndexAt } from '../piece.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const WHAT = [
  ['phrase', 'This phrase', 'listenPhrase'],
  ['range', 'The bars you chose', 'listenRange'],
  ['piece', 'The whole piece', 'listenPiece'],
];

function markup() {
  return `
  <dialog id="listenDialog" class="pp-panel pn-dialog" aria-labelledby="listenTitle">
    <div class="pp-panel__head">
      <h2 id="listenTitle" class="pp-panel__title">Listen first</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <p id="listenNote" class="pp-panel__note">Hear it, then carry on where you were.</p>
    <div class="ls-options" role="radiogroup" aria-label="What to play">
      ${WHAT.map(([v, t, id]) => `<button id="${id}" type="button" class="pp-option" role="radio" aria-checked="false" data-what="${v}"><span><span class="pp-option__title">${t}</span><span class="pp-option__sub" id="${id}Sub"></span></span></button>`).join('')}
    </div>
    <div class="pp-group">
      <div class="pp-row"><label id="listenMineLabel" for="listenMineChk">Only my hand</label><button id="listenMineChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="listenMineLabel"></button></div>
      <div class="pp-row"><label id="echoLabel" for="echoChk">Play it for me before each round<span class="pp-row__sub">In Play in time, then it is your turn</span></label><button id="echoChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="echoLabel"></button></div>
    </div>
    <button id="listenBtn" type="button" class="pp-btn pp-btn--primary pp-btn--lg ls-go" title="H, or Space in Learn">${icon('listen')}<span id="listenBtnText">Play it for me</span></button>
  </dialog>`;
}

/** The "Listen first" button next to the piece title. */
function slots() {
  return { 'slot-listen': `<button id="listenOpen" type="button" class="pp-btn pp-btn--outline" title="Hear it first (H)">${icon('listen')}<span id="listenOpenText">Listen first</span></button>` };
}

function mount(app, shell) {
  const dialog = $('listenDialog');
  const s = app.settings;

  $('listenOpen').addEventListener('click', () => (app.listen ? app.stopListen() : shell.open('listen')));
  for (const [v, , id] of WHAT) $(id).addEventListener('click', () => (app.setSetting('listenWhat', v), sync()));
  $('listenMineChk').addEventListener('click', () => (app.setSetting('listenMine', !s.listenMine), sync()));
  $('echoChk').addEventListener('click', () => app.setSetting('echo', !s.echo));
  $('listenBtn').addEventListener('click', () => {
    if (dialog.open) dialog.close(); // so the music and the shortcuts are there while it plays
    app.toggleListen();
  });

  function describe() {
    const piece = app.piece;
    const engine = app.engine;
    if (!piece || !engine) return;
    const bar = piece.bars[barIndexAt(piece.bars, Math.max(0, engine.clock))].number;
    const next = Math.min(piece.bars.length, bar + 1);
    const { from, to } = app.range();
    $(WHAT[0][2] + 'Sub').textContent = bar === next ? `Bar ${bar}` : `Bars ${bar} and ${next}`;
    $(WHAT[1][2] + 'Sub').textContent = from === to ? `Bar ${from}` : `Bars ${from} to ${to}`;
    $(WHAT[2][2] + 'Sub').textContent = `${piece.bars.length} bars, at ${Math.round(s.tempo)}% speed`;
    const where = app.sound.target === 'midi' ? 'on your piano' : 'on this computer';
    $('listenNote').textContent = s.loop
      ? `Hear it ${where}, again and again until you stop it (Esc or H). Then carry on from bar ${bar}.`
      : `Hear it ${where} once, then carry on from bar ${bar}.`;
  }

  function sync() {
    for (const [v, , id] of WHAT) $(id).setAttribute('aria-checked', String(s.listenWhat === v));
    $('listenMineChk').setAttribute('aria-checked', String(!!s.listenMine));
    $('echoChk').setAttribute('aria-checked', String(!!s.echo));
    $('listenBtnText').textContent = app.listen ? 'Stop' : 'Play it for me';
    $('listenOpenText').textContent = app.listen ? 'Stop listening' : 'Listen first';
    if (dialog.open) describe();
  }

  return { sync, opened: describe };
}

export default { name: 'listen', kind: 'dialog', dialog: 'listenDialog', markup, slots, mount };
