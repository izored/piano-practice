// SPDX-License-Identifier: GPL-3.0-or-later
// Which hand is which: pick the hand of each part of the MIDI file (saved per piece),
// and remove an imported piece from the list.
import { noteName, RIGHT, LEFT, OFF, SPLIT } from '../piece.js';

const $ = (id) => document.getElementById(id);
const HAND_LABELS = { [RIGHT]: 'Right hand', [LEFT]: 'Left hand', [SPLIT]: 'Split by pitch', [OFF]: 'Ignore' };

function markup() {
  return `
  <dialog id="partsDialog">
    <form method="dialog" class="dialog-body">
      <h2>Hands for this piece</h2>
      <p class="muted">Pick which part of the MIDI file is played by which hand. This is saved per piece.</p>
      <table class="parts">
        <thead><tr><th>Part</th><th>Notes</th><th>Range</th><th>Hand</th></tr></thead>
        <tbody id="partsBody"></tbody>
      </table>
      <p id="splitRow" class="split-row"><label>Split point: notes from <select id="splitSelect"></select> upward are right hand</label></p>
      <p id="importedRow" hidden><button type="button" id="forgetBtn">Remove this imported piece from the list</button></p>
      <div class="dialog-actions"><button value="cancel">Cancel</button><button type="button" id="partsApply" class="primary">Apply</button></div>
    </form>
  </dialog>`;
}

/** The Hands… button, in the Practice top bar for now. */
function slots() {
  return { 'slot-hands': '<button id="partsBtn" type="button" title="Which part is the right hand, which is the left">Hands…</button>' };
}

function mount(app) {
  function updateSplitRow() {
    const anySplit = [...$('partsBody').querySelectorAll('select')].some((s) => s.value === SPLIT);
    $('splitRow').hidden = !anySplit;
  }

  function open() {
    const piece = app.piece;
    if (!piece) return;
    const body = $('partsBody');
    body.innerHTML = '';
    for (const part of piece.parts) {
      const tr = document.createElement('tr');
      const sel = document.createElement('select');
      sel.dataset.part = part.id;
      for (const [v, label] of Object.entries(HAND_LABELS)) sel.append(new Option(label, v));
      sel.value = piece.handMap[part.id];
      sel.addEventListener('change', updateSplitRow);
      tr.innerHTML = `<td></td><td>${part.count}</td><td>${noteName(part.min, piece.preferFlats)}–${noteName(part.max, piece.preferFlats)}</td><td></td>`;
      tr.cells[0].textContent = part.label + (part.drums ? ' (drums)' : '');
      tr.cells[3].append(sel);
      body.append(tr);
    }
    const split = $('splitSelect');
    split.innerHTML = '';
    for (let p = 36; p <= 84; p++) split.append(new Option(noteName(p, piece.preferFlats) + (p === 60 ? ' (middle C)' : ''), p));
    split.value = piece.splitPitch;
    $('importedRow').hidden = app.entry.source !== 'imported';
    updateSplitRow();
    $('partsDialog').showModal();
  }

  $('partsBtn').addEventListener('click', open);

  $('partsApply').addEventListener('click', () => {
    const map = {};
    for (const s of $('partsBody').querySelectorAll('select')) map[s.dataset.part] = s.value;
    $('partsDialog').close();
    app.applyHands(map, Number($('splitSelect').value));
  });

  $('forgetBtn').addEventListener('click', () => {
    $('partsDialog').close();
    app.forgetImported();
  });

  return { open };
}

export default { name: 'hands', kind: 'dialog', dialog: 'partsDialog', markup, slots, mount };
