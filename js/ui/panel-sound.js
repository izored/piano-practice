// SPDX-License-Identifier: GPL-3.0-or-later
// Sound and pedal: where the app plays (this computer or your piano), the volume, the other hand
// playing along, a click on every beat, and the sustain pedal of this piece. Opened from Sound in the top bar.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const PEDAL = [
  ['file', 'As written', 'pedalFile'],
  ['auto', 'Suggested', 'pedalAuto'],
  ['off', 'None', 'pedalOff'],
];

function markup() {
  return `
  <dialog id="soundDialog" class="pp-panel pn-dialog" aria-labelledby="soundTitle">
    <div class="pp-panel__head">
      <h2 id="soundTitle" class="pp-panel__title">Sound and pedal</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <div>
      <p class="pp-group__title">Play the music on</p>
      <div class="pp-seg pp-seg--block" role="group" aria-label="Play the music on">
        <button id="outComputer" type="button" class="pp-seg__opt" aria-pressed="true">This computer</button>
        <button id="outPiano" type="button" class="pp-seg__opt" aria-pressed="false">My piano</button>
      </div>
      <p id="outRow" class="sd-out" hidden><label for="outputSelect">Which one </label><select id="outputSelect" class="sd-select"></select></p>
      <p id="outNote" class="pp-panel__note sd-note" hidden>Connect your piano to play the music on it.</p>
    </div>
    <div class="pp-group">
      <div class="pp-row sd-vol">
        <label for="volume">Volume</label>
        <input id="volume" type="range" min="0" max="100" step="5" value="80">
        <button id="testSoundBtn" type="button" class="pp-btn sd-test" title="Play a short chord">Test</button>
      </div>
      <div class="pp-row" id="accompLabel">
        <label id="accompText" for="accompChk">The other hand plays along<span class="pp-row__sub">While you practise one hand</span></label>
        <button id="accompChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="accompText"></button>
      </div>
      <div class="pp-row">
        <label id="metroText" for="metroChk">Click on every beat<span class="pp-row__sub">When the music plays in time, and when you listen (M)</span></label>
        <button id="metroChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="metroText"></button>
      </div>
    </div>
    <div>
      <p class="pp-group__title">Sustain pedal</p>
      <div class="sd-pedal" role="radiogroup" aria-label="Sustain pedal">
        ${PEDAL.map(([v, t, id]) => `<button id="${id}" type="button" class="pp-option" role="radio" aria-checked="false" data-pedal="${v}"><span><span class="pp-option__title">${t}</span><span class="pp-option__sub" id="${id}Sub"></span></span></button>`).join('')}
      </div>
    </div>
    <p class="pp-panel__note">The pedal is what the app plays (Listen, the other hand) and the marks on the sheet music.</p>
  </dialog>`;
}

/** The Sound button in the Practice top bar. */
function slots() {
  return { 'slot-sound': `<button id="soundBtn" type="button" class="pp-btn" title="Sound and pedal">${icon('sound')}Sound</button>` };
}

function mount(app, shell) {
  const s = app.settings;
  $('soundBtn').addEventListener('click', () => shell.open('sound'));
  const output = (id) => Promise.resolve(app.setOutput(id)).then(renderOutput);
  $('outComputer').addEventListener('click', () => output(''));
  $('outPiano').addEventListener('click', () => {
    const outs = app.midi.outputs;
    if (app.currentOutput() || !outs.length) return;
    // the output of the piano you play on, rather than a software synth such as Windows' GS Wavetable
    const word = String(app.midi.selectedName || '').toLowerCase().split(/\s+/)[0];
    const pick = (word && outs.find((o) => o.name.toLowerCase().includes(word))) || outs.find((o) => !/wavetable|microsoft gs/i.test(o.name)) || outs[0];
    output(pick.id);
  });
  $('outputSelect').addEventListener('change', (e) => e.target.value && output(e.target.value));
  $('testSoundBtn').addEventListener('click', () => app.testSound());
  $('volume').addEventListener('input', (e) => app.setSetting('volume', Number(e.target.value)));
  $('accompChk').addEventListener('click', () => app.setAccomp(!s.accomp));
  $('metroChk').addEventListener('click', () => app.setSetting('metronome', !s.metronome));
  for (const [v, , id] of PEDAL) {
    $(id).addEventListener('click', () => {
      if ($(id).getAttribute('aria-disabled') === 'true') return;
      app.setPedalMode(v);
    });
  }

  function renderOutput() {
    const outs = app.midi.outputs;
    const cur = app.currentOutput();
    $('outComputer').setAttribute('aria-pressed', String(!cur));
    $('outPiano').setAttribute('aria-pressed', String(!!cur));
    $('outPiano').disabled = !outs.length;
    $('outNote').hidden = !!outs.length;
    $('outRow').hidden = outs.length < 2; // several MIDI outputs: choose which, even when one did not open
    $('outputSelect').replaceChildren(...(cur ? [] : [new Option('Choose…', '')]), ...outs.map((o) => new Option(o.name, o.id)));
    $('outputSelect').value = cur ? cur.id : '';
  }

  return {
    sync() {
      $('accompChk').setAttribute('aria-checked', String(!!s.accomp));
      $('metroChk').setAttribute('aria-checked', String(!!s.metronome));
      $('volume').value = s.volume;
      $('accompLabel').hidden = s.hands === 'RL';
      if (!app.piece) return;
      const mode = app.pedalMode();
      const written = app.hasWrittenPedal();
      for (const [v, , id] of PEDAL) $(id).setAttribute('aria-checked', String(mode === v));
      $('pedalFile').setAttribute('aria-disabled', String(!written && mode !== 'file'));
      $('pedalFileSub').textContent = written ? 'The pedal marks from the file.' : 'This piece has no pedal in its file.';
      $('pedalAutoSub').textContent = 'Changes with the left-hand harmony, about once a bar. Shown in grey.';
      $('pedalOffSub').textContent = 'Choose this if you pedal yourself.';
    },
    outputsChanged: renderOutput,
    opened: renderOutput,
  };
}

export default { name: 'sound', kind: 'dialog', dialog: 'soundDialog', markup, slots, mount };
