// SPDX-License-Identifier: GPL-3.0-or-later
// Connect your piano: first run and whenever the piano drops out. A minimal stub for now
// (the MIDI status, Look again, Try it without a piano), opened with ?open=connect.
const $ = (id) => document.getElementById(id);

/** Short status of the MIDI connection: [text, tone] with tone 'ok' | 'bad' | 'wait'. */
export const STATUS_TEXT = {
  idle: ['Starting MIDI…', 'wait'],
  requesting: ['Waiting for MIDI permission…', 'wait'],
  unsupported: ['No Web MIDI: use Chrome', 'bad'],
  insecure: ['Open via http://localhost', 'bad'],
  denied: ['MIDI blocked: see Help', 'bad'],
  'no-devices': ['No MIDI device found', 'bad'],
  disconnected: ['Piano disconnected', 'bad'],
  busy: ['Port in use: see Help', 'bad'],
  connected: ['Connected', 'ok'],
};

function markup() {
  return `
  <div class="connect-screen">
    <h1>Connect your piano</h1>
    <p id="connectStatus" class="muted" role="status">–</p>
    <p class="connect-actions">
      <button id="connectRetry" type="button">Look again</button>
      <button id="connectHelp" type="button">It's not showing up</button>
      <button id="connectSkip" type="button" class="primary">Try it without a piano</button>
    </p>
  </div>`;
}

function mount(app) {
  const midi = app.midi;
  $('connectRetry').addEventListener('click', () => midi.retry());
  $('connectHelp').addEventListener('click', () => app.open('help'));
  $('connectSkip').addEventListener('click', () => app.show('practice'));
  return {
    midiChanged() {
      if (app.midiOff) {
        $('connectStatus').textContent = 'MIDI off';
        return;
      }
      const [text] = STATUS_TEXT[midi.status] || [midi.status];
      $('connectStatus').textContent = midi.status === 'connected' ? `Connected: ${midi.selectedName}` : text;
    },
  };
}

export default { name: 'connect', kind: 'screen', markup, mount };
