// SPDX-License-Identifier: GPL-3.0-or-later
// Listen first: hear this phrase, the bars being repeated or the whole piece, only your hand or both,
// and hearing it before each round. (Today inline in the Practice controls; a panel in the redesign.)
const $ = (id) => document.getElementById(id);

function markup() {
  return {
    'slot-listen': `
    <div class="group listen-group">
      <button id="listenBtn" type="button" title="Hear it (H, or Space in wait mode). It plays on the Sound output, e.g. your piano, then you carry on where you were.">♪ Listen</button>
      <label for="listenWhat" class="sr">What to listen to</label>
      <select id="listenWhat" title="What Listen plays">
        <option value="phrase">this phrase (2 bars)</option>
        <option value="range">the loop range</option>
        <option value="piece">the whole piece</option>
      </select>
      <label class="check" title="Listen to the hand you practise only, instead of both hands"><input id="listenMineChk" type="checkbox"> my hand only</label>
      <label class="check" title="Before every pass of the loop, the app plays it first, then it is your turn"><input id="echoChk" type="checkbox"> Hear before each pass</label>
    </div>`,
  };
}

function mount(app) {
  $('listenBtn').addEventListener('click', () => app.toggleListen());
  $('listenWhat').addEventListener('change', (e) => app.setSetting('listenWhat', e.target.value));
  $('listenMineChk').addEventListener('change', (e) => app.setSetting('listenMine', e.target.checked));
  $('echoChk').addEventListener('change', (e) => app.setSetting('echo', e.target.checked));
  return {
    sync() {
      const s = app.settings;
      $('listenWhat').value = s.listenWhat;
      $('listenMineChk').checked = s.listenMine;
      $('echoChk').checked = s.echo;
      $('listenBtn').textContent = app.listen ? '■ Stop' : '♪ Listen';
    },
  };
}

export default { name: 'listen', kind: 'slots', markup, mount };
