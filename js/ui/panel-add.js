// SPDX-License-Identifier: GPL-3.0-or-later
// Add a piece: drop a MIDI file or choose one, then say which hand is which. A file dropped anywhere on
// the page is added too.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);

const FILE_ICON = '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/><path d="M11 17.5V11l4-1"/><circle cx="9.5" cy="17.5" r="1.5"/></svg>';

function markup() {
  return `
  <dialog id="addDialog" class="pp-panel pn-dialog" aria-labelledby="addTitle">
    <div class="pp-panel__head">
      <h2 id="addTitle" class="pp-panel__title">Add a piece</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <div id="addDrop" class="ad-drop">
      ${FILE_ICON}
      <p class="ad-drop__title">Drop a MIDI file here</p>
      <p class="ad-drop__or">or</p>
      <button id="openBtn" type="button" class="pp-btn pp-btn--primary pp-btn--lg" title="Open a .mid file">Choose a file</button>
      <input id="fileInput" type="file" accept=".mid,.midi,audio/midi,audio/x-midi" hidden>
    </div>
    <p class="pp-panel__note">The piece stays in this browser. Nothing is uploaded.</p>
    <div class="pp-group ad-own">
      <p class="ad-own__title">Running it on your own computer?</p>
      <p class="ad-own__text">Put .mid files in the my-pieces folder and reload. A PDF with the same name opens the original sheet music.</p>
    </div>
  </dialog>
  <div id="dropHint" class="drop-hint" hidden>Drop the MIDI file to add it</div>`;
}

function mount(app) {
  const dialog = $('addDialog');

  /** Add the file, then go to Practice and ask which hand is which. */
  async function take(file) {
    const before = app.entry;
    if (dialog.open) dialog.close();
    await app.importFile(file);
    if (app.entry && app.entry !== before) {
      app.show('practice');
      app.open('hands');
    }
  }

  $('openBtn').addEventListener('click', () => $('fileInput').click());
  $('fileInput').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) take(f);
    e.target.value = '';
  });
  let dragDepth = 0;
  const hint = (on) => {
    $('addDrop').classList.toggle('ad-drop--over', on && dialog.open);
    $('dropHint').hidden = !on || dialog.open;
  };
  window.addEventListener('dragenter', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    dragDepth++;
    hint(true);
  });
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) (dragDepth = 0), hint(false);
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    hint(false);
    const f = e.dataTransfer.files[0];
    if (f) take(f);
  });
  return {};
}

export default { name: 'add', kind: 'dialog', dialog: 'addDialog', markup, mount };
