// SPDX-License-Identifier: GPL-3.0-or-later
// It's not showing up: plain answers when the piano does not connect, what the browser sees, and a live
// monitor of the keys that get through. A screen; app.open('help') shows it and Back returns.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const BACK = { connect: 'Connect your piano', home: 'Home', practice: 'Practice' };

export const HELP_TEXT = {
  idle: 'Starting…',
  requesting: 'The browser should be asking to use MIDI devices. Choose Allow.',
  unsupported: 'This browser cannot talk to a piano. Open Piano Practice in Chrome or Edge.',
  insecure: 'Pianos only work on https or http://localhost. Use the online app, or start the server (npm start) and open http://localhost:8765.',
  denied: 'The browser was told not to use the piano. Allow it in the site settings (the icon left of the address), then reload.',
  'no-devices': 'The browser can use MIDI but sees no piano. Check the cable, that the piano is on, and the list below.',
  disconnected: 'Your piano was connected but has gone. Check the cable and the power; it comes back by itself.',
  busy: 'The browser sees the piano but cannot open it. Another program probably has it: close that program and press Look again.',
  connected: 'Your piano is connected. Press a key: a line appears under Press a key, and the key lights up in Practice.',
};

const STEPS = [
  ['Use Chrome or Edge', 'Firefox and Safari cannot talk to a piano yet. When you run it yourself, open <code>http://localhost:8765</code>, not the file.'],
  ['Allow the piano', 'If the browser asked and you said no: click the icon left of the address, then Site settings, MIDI devices, Allow. Then reload.'],
  ['Use a cable that carries data', 'Many USB cables only charge; a printer cable works. Plug it into the piano\'s <i>USB to Host</i> port, not the flat one for USB sticks. Some Roland, Yamaha and Kawai pianos want the maker\'s USB-MIDI driver.'],
  ['Close other music programs', 'On Windows only one program can use the piano at a time. Close recording software, other piano apps and other tabs, then press Look again.'],
  ['Bluetooth often does not appear', 'Chrome on Windows misses most Bluetooth pianos. Use the cable if you can, or the maker\'s Bluetooth MIDI driver.'],
  ['Still nothing?', 'Unplug and replug the cable, switch the piano off and on, close every Chrome window and open it again.'],
];

function markup() {
  return `
  <header class="scr-top scr-top--line">
    <button id="helpBack" type="button" class="pr-home">${icon('back-to')}<span id="helpBackText">Back</span></button>
    <span id="helpChip" class="pp-chip pp-chip--off"><span class="pp-chip__dot"></span><span id="helpChipText">No piano yet</span></span>
  </header>
  <main class="hp-main">
    <div>
      <h1 class="hp-title">It's not showing up</h1>
      <p class="hp-lead">Go down this list. Most pianos appear after the first two.</p>
    </div>
    <p id="helpStatus" class="hp-status" role="status"></p>
    <div class="hp-cols">
      <div class="hp-list">
        <ol class="hp-steps">
          ${STEPS.map(([t, s], i) => `<li class="hp-step"><span class="hp-num">${i + 1}</span><span><span class="hp-step__title">${t}</span><span class="hp-step__sub">${s}</span></span></li>`).join('')}
        </ol>
        <details class="hp-more">
          <summary>More answers</summary>
          <ul>
            <li><b>Every note counts twice, or the slips look odd?</b> A <i>Dual</i> or <i>Layer</i> voice on the piano sends each key twice, on two channels. Piano Practice counts each key once, but you can turn Dual / Layer off on the piano. A <i>Split</i> voice is fine.</li>
            <li><b>Keep Local Control on.</b> You want to hear your piano. Local Control off is only for playing a computer's sounds from the keys.</li>
            <li><b>No audio drivers needed.</b> Piano Practice only uses MIDI, so you don't need ASIO4ALL. To hear the app on the piano, choose the piano in Sound.</li>
            <li><b>On Windows,</b> the piano should appear in Device Manager under <i>Sound, video and game controllers</i> or <i>Software components</i>.</li>
          </ul>
        </details>
      </div>
      <div class="hp-side">
        <section class="hp-box" aria-labelledby="hpSees">
          <h2 id="hpSees" class="hp-box__title">What the browser sees</h2>
          <dl class="hp-dl">
            <dt>Browser</dt><dd id="helpBrowser">–</dd>
            <dt>Permission</dt><dd id="helpPermission">–</dd>
            <dt>Pianos</dt><dd id="deviceList">–</dd>
          </dl>
        </section>
        <section class="hp-box" aria-labelledby="hpPress">
          <h2 id="hpPress" class="hp-box__title">Press a key</h2>
          <pre id="monitorLog" class="hp-log" role="log">Nothing yet. When a key gets through, a line appears here.</pre>
        </section>
        <div class="hp-actions">
          <button type="button" id="helpRetry" class="pp-btn pp-btn--primary pp-btn--lg">Look again</button>
          <a href="#" id="helpFaqLink" class="scr-link">Piano and MIDI questions</a>
        </div>
      </div>
    </div>
  </main>`;
}

function mount(app, shell) {
  const midi = app.midi;
  let back = 'home';

  function render() {
    const s = midi.status;
    const connected = !app.midiOff && s === 'connected';
    $('helpStatus').textContent = (HELP_TEXT[s] || '') + (midi.error ? ` (${midi.error})` : '') +
      (app.keys.lastDuplicate && performance.now() - app.keys.lastDuplicate < 60000 ? ' Your piano sends each key twice, on two channels: a Dual / Layer voice is on. Piano Practice counts each key once.' : '');
    $('helpBrowser').textContent = s === 'unsupported' ? 'Cannot talk to a piano: use Chrome or Edge' : s === 'insecure' ? 'Needs https or http://localhost' : 'Works with pianos';
    $('helpPermission').textContent = s === 'denied' ? 'Not allowed' : s === 'requesting' ? 'Waiting for you to allow it' : midi.access ? 'Allowed' : '–';
    $('deviceList').textContent = midi.access
      ? midi.inputs.map((i) => `${i.name}${i.manufacturer ? ` (${i.manufacturer})` : ''}${i.state === 'connected' ? '' : ' · unplugged'}${i.connection === 'open' || i.state !== 'connected' ? '' : ' · not opened'}`).join('\n') || 'None found yet'
      : 'None found yet';
    $('helpChipText').textContent = connected ? 'Piano connected' : 'No piano yet';
    $('helpChip').className = 'pp-chip' + (connected ? '' : ' pp-chip--off');
  }

  $('helpBack').addEventListener('click', () => app.show(back));
  $('helpRetry').addEventListener('click', () => midi.retry());
  $('helpFaqLink').addEventListener('click', (e) => {
    e.preventDefault();
    app.openGuide('guide', 'piano-and-midi-faq');
  });

  return {
    open() {
      if (shell.current && shell.current !== 'help') back = shell.current;
      $('helpBackText').textContent = BACK[back] || 'Back';
      $('monitorLog').textContent = midi.monitor.length ? midi.monitor.join('\n') : 'Nothing yet. When a key gets through, a line appears here.';
      render();
      app.show('help');
    },
    midiChanged: render,
    midiMessage() {
      if (shell.current === 'help') $('monitorLog').textContent = midi.monitor.join('\n');
    },
  };
}

export default { name: 'help', kind: 'screen', markup, mount };
