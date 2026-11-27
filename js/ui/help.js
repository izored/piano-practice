// SPDX-License-Identifier: GPL-3.0-or-later
// It's not showing up: plain answers when the piano does not connect, what the browser sees,
// and a live monitor of the messages from the piano. (Today a dialog; a screen in the redesign.)
const $ = (id) => document.getElementById(id);

export const HELP_TEXT = {
  idle: 'Starting…',
  requesting: 'Chrome should be asking for permission to use MIDI devices. Click Allow.',
  unsupported: 'This browser has no Web MIDI. Open the app in Chrome or Edge.',
  insecure: 'Web MIDI only works on https or http://localhost. Use the online app, or start the server (npm start) and open http://localhost:8765.',
  denied: 'MIDI permission was refused. Allow it in site settings (icon left of the address bar), then reload the page.',
  'no-devices': 'Chrome has MIDI access but sees no input devices. Check the cable, that the piano is on, and the steps below.',
  disconnected: 'The piano was connected but has gone away. Check the cable and power; it reconnects automatically.',
  busy: 'Chrome sees the piano but could not open it. Another program probably has the port: close it and click Retry.',
  connected: 'Connected. Press a key on the piano: it should appear below and light up on screen.',
};

function markup() {
  return `
  <dialog id="helpDialog">
    <form method="dialog" class="dialog-body">
      <h2>Piano not showing up?</h2>
      <p id="helpStatus" class="help-status"></p>
      <ol class="help-list">
        <li><b>Use Chrome or Edge.</b> Open the online app (https) or, when you run it yourself, <code>http://localhost:8765</code>, not the file directly. Web MIDI only works on https or localhost.</li>
        <li><b>Allow MIDI.</b> Chrome asks “wants to control and reprogram your MIDI devices”. If you blocked it: click the icon left of the address bar → Site settings → <i>MIDI device control</i> → Allow, then reload.</li>
        <li><b>USB cable</b> is the most reliable. Plug the piano's <i>USB to Host</i> port (square USB-B or USB-C) into the computer, switch the piano on, then click <b>Retry</b>. Most pianos need no driver; some Roland, Yamaha and Kawai models want the maker's USB-MIDI driver. In Windows Device Manager the piano should appear under <i>Sound, video and game controllers</i> or <i>Software components</i>.</li>
        <li><b>Another app may have the port.</b> On Windows, a MIDI port can often be used by only one program. Close Studio Pro, other DAWs, piano apps (Piano Companion, Smart Pianist…) and other browser tabs using MIDI, then click <b>Retry</b>.</li>
        <li><b>Bluetooth MIDI</b> often does not show up in Chrome on Windows. Use the cable if you can. Otherwise install the maker's Bluetooth MIDI driver, or a bridge app that exposes Bluetooth MIDI as a normal port.</li>
        <li><b>Nothing at all appears?</b> Many USB cables only charge. Use one that carries data (a printer cable is one), in the piano's <i>USB to Host</i> port, not its flat <i>USB memory</i> port. Switch the piano off and on with the cable plugged in.</li>
        <li><b>Every note counts twice or the stats look odd?</b> A <i>Dual / Layer</i> voice on the piano sends each key twice, on two MIDI channels (channels 1 and 2 on a Dynatone). Piano Practice counts each key once, but you can turn Dual / Layer off on the piano. A <i>Split</i> voice sends the lower keys on another channel: that is fine here.</li>
        <li><b>Keep Local Control on.</b> You want to hear your piano. Local Control off is only for playing a DAW's sounds from the keys.</li>
        <li><b>You don't need ASIO4ALL or audio drivers</b> for Piano Practice: it only uses MIDI. To hear the app on the piano, choose the piano in <i>Sound</i>; don't route the computer's audio to the piano's USB audio (that can crackle).</li>
        <li><b>Still nothing?</b> Unplug and replug the cable, restart Chrome completely (all windows), then reload. More answers in the <a href="#" id="helpFaqLink">FAQ</a>.</li>
      </ol>
      <h3>Detected inputs</h3>
      <pre id="deviceList" class="mono">–</pre>
      <h3>Last messages from the piano</h3>
      <p class="muted">Press a key: lines should appear here. If they do, the connection works.</p>
      <pre id="monitorLog" class="mono">–</pre>
      <div class="dialog-actions"><button type="button" id="helpRetry">Retry connection</button><button value="close">Close</button></div>
    </form>
  </dialog>`;
}

function mount(app, shell) {
  const midi = app.midi;

  function render() {
    $('helpStatus').textContent = (HELP_TEXT[midi.status] || '') + (midi.error ? `\n${midi.error}` : '') +
      (app.keys.lastDuplicate && performance.now() - app.keys.lastDuplicate < 60000 ? '\nYour piano sends each key twice (on two channels): a Dual / Layer voice is on. Piano Practice counts each key once.' : '');
    $('deviceList').textContent = midi.access
      ? midi.inputs.map((i) => `${i.name}${i.manufacturer ? ` (${i.manufacturer})` : ''}  state=${i.state} port=${i.connection}`).join('\n') || 'No MIDI inputs visible to Chrome.'
      : 'No MIDI access yet.';
  }

  $('helpRetry').addEventListener('click', () => midi.retry());
  $('helpFaqLink').addEventListener('click', (e) => {
    e.preventDefault();
    $('helpDialog').close();
    app.openGuide('guide', 'piano-and-midi-faq');
  });

  return {
    open() {
      $('monitorLog').textContent = midi.monitor.length ? midi.monitor.join('\n') : 'Nothing received yet.';
      render();
      if (!$('helpDialog').open) $('helpDialog').showModal();
    },
    midiChanged: render,
    midiMessage() {
      if ($('helpDialog').open) $('monitorLog').textContent = midi.monitor.join('\n');
    },
  };
}

export default { name: 'help', kind: 'dialog', dialog: 'helpDialog', markup, mount };
