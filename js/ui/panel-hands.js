// SPDX-License-Identifier: GPL-3.0-or-later
// Which hand is which: the hand of each part of the MIDI file (saved per piece), the split point for
// parts played by both hands, and removing a piece added in this browser.
import { noteName, RIGHT, LEFT, OFF, SPLIT } from '../piece.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const CHOICES = [
  [LEFT, 'Left', 'left'],
  [RIGHT, 'Right', 'right'],
  [SPLIT, 'Both', ''],
  [OFF, 'Not played', ''],
];

function markup() {
  return `
  <dialog id="partsDialog" class="pp-panel pn-dialog pn-dialog--wide" aria-labelledby="partsTitle">
    <div class="pp-panel__head">
      <h2 id="partsTitle" class="pp-panel__title">Which hand is which</h2>
      <form method="dialog"><button class="pp-icon-btn" value="cancel" aria-label="Close without changing">${icon('close')}</button></form>
    </div>
    <p class="pp-panel__note">We guessed from the file. Change a part if it is wrong; this is saved for the piece.</p>
    <div id="partsBody" class="pp-group"></div>
    <div id="splitRow" class="hd-split">
      <span><span class="hd-split__title">Parts played by both hands</span><span class="pp-row__sub">Notes from this key up are the right hand</span></span>
      <div class="pp-stepper" role="group" aria-label="Split point">
        <button id="splitDown" type="button" class="pp-icon-btn" aria-label="Lower">${icon('slower')}</button>
        <span class="pp-stepper__value"><span id="splitValue" class="pp-stepper__num">C4</span></span>
        <button id="splitUp" type="button" class="pp-icon-btn" aria-label="Higher">${icon('faster')}</button>
      </div>
    </div>
    <div class="hd-foot">
      <button type="button" id="forgetBtn" class="hd-forget" hidden>Remove this piece from my list</button>
      <button type="button" id="partsApply" class="pp-btn pp-btn--primary pp-btn--lg">Done</button>
    </div>
  </dialog>`;
}

/** The button that opens it, on Home. */
function slots() {
  return { 'slot-home-hands': `<button id="partsBtn" type="button" class="pp-btn pp-btn--lg pp-btn--outline" title="Which part of the file is the right hand, which the left">Which hand is which</button>` };
}

function mount(app) {
  let map = {};
  let split = 60;

  function renderSplit() {
    const piece = app.piece;
    const any = Object.values(map).includes(SPLIT);
    $('splitRow').classList.toggle('hd-split--off', !any);
    $('splitDown').disabled = !any || split <= 36;
    $('splitUp').disabled = !any || split >= 84;
    $('splitValue').textContent = piece ? noteName(split, piece.preferFlats) : '–';
    $('splitValue').title = split === 60 ? 'Middle C' : '';
  }

  function renderParts() {
    const piece = app.piece;
    const body = $('partsBody');
    body.replaceChildren(...piece.parts.map((part, i) => {
      const row = document.createElement('div');
      row.className = 'pp-row hd-part';
      const label = document.createElement('span');
      const title = document.createElement('span');
      title.className = 'hd-part__title';
      title.textContent = `Part ${i + 1} · ${part.label}${part.drums ? ' (drums)' : ''}`;
      const sub = document.createElement('span');
      sub.className = 'pp-row__sub';
      sub.textContent = `${part.count} notes, ${noteName(part.min, piece.preferFlats)} to ${noteName(part.max, piece.preferFlats)}`;
      label.append(title, sub);
      const seg = document.createElement('div');
      seg.className = 'pp-seg pp-seg--ink hd-seg';
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', `Hand for part ${i + 1}`);
      const buttons = CHOICES.map(([value, text, dot]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'pp-seg__opt';
        b.innerHTML = (dot ? `<span class="pp-hand pp-hand--${dot}"></span>` : '') + text;
        if (value === SPLIT) b.title = 'Split by pitch: see the key below';
        b.addEventListener('click', () => {
          map[part.id] = value;
          for (const x of buttons) x.setAttribute('aria-pressed', String(x === b));
          renderSplit();
        });
        b.setAttribute('aria-pressed', String(map[part.id] === value));
        return b;
      });
      seg.append(...buttons);
      row.append(label, seg);
      return row;
    }));
  }

  function open() {
    const piece = app.piece;
    if (!piece) return;
    map = { ...piece.handMap };
    split = piece.splitPitch;
    renderParts();
    renderSplit();
    $('forgetBtn').hidden = app.entry.source !== 'imported';
    if (!$('partsDialog').open) $('partsDialog').showModal();
  }

  $('partsBtn').addEventListener('click', open);
  $('splitDown').addEventListener('click', () => ((split = Math.max(36, split - 1)), renderSplit()));
  $('splitUp').addEventListener('click', () => ((split = Math.min(84, split + 1)), renderSplit()));

  $('partsApply').addEventListener('click', () => {
    $('partsDialog').close();
    const piece = app.piece;
    const changed = !piece || split !== piece.splitPitch || Object.keys(map).some((k) => map[k] !== piece.handMap[k]);
    if (changed) app.applyHands({ ...map }, split); // reloading the piece would start the bars again
  });

  $('forgetBtn').addEventListener('click', () => {
    $('partsDialog').close();
    app.forgetImported();
  });

  return { open };
}

export default { name: 'hands', kind: 'dialog', dialog: 'partsDialog', markup, slots, mount };
