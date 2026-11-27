// SPDX-License-Identifier: GPL-3.0-or-later
// Home: continue where you left off, your pieces, Add a piece. A minimal stub for now
// (the piece list and the MIDI status), opened with ?open=home.
import { STATUS_TEXT } from './connect.js';

const $ = (id) => document.getElementById(id);

function markup() {
  return `
  <div class="home-screen">
    <h1>Your pieces</h1>
    <p id="homeStatus" class="muted" role="status">–</p>
    <ul id="homePieces" class="home-pieces"></ul>
    <p class="home-actions">
      <button id="homeAdd" type="button">Add a piece</button>
      <button id="homeContinue" type="button" class="primary">Continue</button>
    </p>
  </div>`;
}

function mount(app) {
  $('homeAdd').addEventListener('click', () => app.open('add'));
  $('homeContinue').addEventListener('click', () => app.show('practice'));

  function renderPieces() {
    const list = $('homePieces');
    list.replaceChildren(...app.library.map((p) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = p.name;
      if (app.entry && app.entry.id === p.id) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => {
        app.selectPiece(p.id);
        app.show('practice');
      });
      li.append(b);
      return li;
    }));
  }

  return {
    libraryChanged: renderPieces,
    pieceChanged: renderPieces,
    midiChanged() {
      const midi = app.midi;
      const [text] = app.midiOff ? ['MIDI off'] : STATUS_TEXT[midi.status] || [midi.status];
      $('homeStatus').textContent = midi.status === 'connected' && !app.midiOff ? `Connected: ${midi.selectedName}` : text;
    },
  };
}

export default { name: 'home', kind: 'screen', markup, mount };
