// SPDX-License-Identifier: GPL-3.0-or-later
// Add a piece: open a MIDI file, or drop one on the page.
const $ = (id) => document.getElementById(id);

function markup() {
  return {
    'slot-add': `
      <button id="openBtn" type="button" title="Open a .mid file (or drop one on the page)">Open MIDI…</button>
      <input id="fileInput" type="file" accept=".mid,.midi,audio/midi,audio/x-midi" hidden>`,
    'slot-drop': '<div id="dropHint" class="drop-hint" hidden>Drop a .mid file to open it</div>',
  };
}

function mount(app) {
  /** Ask for a file, as if the button had been clicked. */
  const choose = () => $('fileInput').click();
  $('openBtn').addEventListener('click', choose);
  $('fileInput').addEventListener('change', (e) => {
    const f = e.target.files[0];
    if (f) app.importFile(f);
    e.target.value = '';
  });
  let dragDepth = 0;
  window.addEventListener('dragenter', (e) => {
    if (![...e.dataTransfer.types].includes('Files')) return;
    dragDepth++;
    $('dropHint').hidden = false;
  });
  window.addEventListener('dragleave', () => {
    if (--dragDepth <= 0) (dragDepth = 0), ($('dropHint').hidden = true);
  });
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    dragDepth = 0;
    $('dropHint').hidden = true;
    const f = e.dataTransfer.files[0];
    if (f) app.importFile(f);
  });
  return { open: choose };
}

export default { name: 'add', kind: 'slots', markup, mount };
