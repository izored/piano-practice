// SPDX-License-Identifier: GPL-3.0-or-later
// Sound and pedal: where the app plays (speakers or the piano), the volume, the other hand playing
// along and the sustain pedal of this piece. (Today inline in the Practice controls; a panel in the redesign.)
const $ = (id) => document.getElementById(id);

function markup() {
  return {
    'slot-sound': `
    <div class="group sound-group">
      <span class="label">Sound</span>
      <label for="outputSelect" class="sr">Sound output</label>
      <select id="outputSelect" title="Where the app plays notes: the computer speakers, or your piano over MIDI (it then plays with its own sound)"></select>
      <button id="testSoundBtn" type="button" class="small" title="Play a short chord on the selected output">Test</button>
      <input id="volume" type="range" min="0" max="100" step="5" value="80" aria-label="Playback volume" title="Playback volume">
      <label class="check" id="accompLabel" title="While you practise one hand, the app plays the other one"><input id="accompChk" type="checkbox"> Other hand plays</label>
      <label for="pedalSelect" class="sr">Sustain pedal</label>
      <select id="pedalSelect" title="Sustain pedal for this piece: what the app plays (Listen, Other hand plays) and the pedal marks on the sheet">
        <option value="file">Pedal as written</option>
        <option value="auto">Suggested pedal</option>
        <option value="off">No pedal</option>
      </select>
      <label class="check" title="A click on every beat while you play in time (M)"><input id="metroChk" type="checkbox"> Click on every beat</label>
    </div>`,
  };
}

function mount(app) {
  $('outputSelect').addEventListener('change', (e) => app.setOutput(e.target.value));
  $('testSoundBtn').addEventListener('click', () => app.testSound());
  $('volume').addEventListener('input', (e) => app.setSetting('volume', Number(e.target.value)));
  $('accompChk').addEventListener('change', (e) => app.setAccomp(e.target.checked));
  $('pedalSelect').addEventListener('change', (e) => app.setPedalMode(e.target.value));
  $('metroChk').addEventListener('change', (e) => app.setSetting('metronome', e.target.checked));

  return {
    sync() {
      const s = app.settings;
      $('accompChk').checked = s.accomp;
      $('volume').value = s.volume;
      $('metroChk').checked = s.metronome;
      $('accompLabel').hidden = s.hands === 'RL';
      if (!app.piece) return;
      const sel = $('pedalSelect');
      if (sel.options && sel.options[0]) sel.options[0].textContent = app.hasWrittenPedal() ? 'Pedal as written' : 'Pedal as written (none in this file)';
      sel.value = app.pedalMode();
    },
    outputsChanged() {
      const sel = $('outputSelect');
      const outs = app.midi.outputs;
      sel.replaceChildren(new Option('Computer speakers', ''), ...outs.map((o) => new Option(o.name, o.id)));
      const cur = app.currentOutput();
      sel.value = cur ? cur.id : '';
    },
  };
}

export default { name: 'sound', kind: 'slots', markup, mount };
