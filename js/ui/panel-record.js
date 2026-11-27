// SPDX-License-Identifier: GPL-3.0-or-later
// Record yourself: record, play it back, save it as MIDI, and save the bars being practised as MIDI.
// (Today inline in the Practice controls; a panel in the redesign.)
const $ = (id) => document.getElementById(id);

function markup() {
  return {
    'slot-record': `
    <div class="group export-group">
      <button id="recBtn" type="button" class="rec" title="Record what you play, pedal included. In play-along the take starts with the count-in so the bars line up in a DAW.">● Rec</button>
      <button id="playTakeBtn" type="button" title="Play your take back on the Sound output (e.g. the piano)" disabled>▶ Take</button>
      <button id="saveTakeBtn" type="button" title="Save your take as a MIDI file" disabled>⤓ Take .mid</button>
      <button id="exportBarsBtn" type="button" title="Save the selected bars, both hands, as a MIDI file">⤓ Bars .mid</button>
    </div>`,
  };
}

function mount(app) {
  $('recBtn').addEventListener('click', () => app.toggleRecord());
  $('playTakeBtn').addEventListener('click', () => app.toggleTake());
  $('saveTakeBtn').addEventListener('click', () => app.saveTake());
  $('exportBarsBtn').addEventListener('click', () => app.saveBars());

  let shown = -1;
  return {
    sync() {
      $('playTakeBtn').disabled = !app.take;
      $('saveTakeBtn').disabled = !app.take;
      $('playTakeBtn').textContent = app.takePlay ? '■ Stop take' : '▶ Take';
      if (!app.recording) {
        $('recBtn').textContent = '● Rec';
        shown = -1;
      }
      $('recBtn').classList.toggle('on', !!app.recording);
    },
    recordTick(now) {
      const r = app.recording;
      const sec = r.zeroMs == null ? 0 : Math.max(0, Math.floor((now - r.zeroMs) / 1000));
      if (sec === shown) return;
      shown = sec;
      $('recBtn').textContent = `■ Stop rec ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    },
  };
}

export default { name: 'record', kind: 'slots', markup, mount };
