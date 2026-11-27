// SPDX-License-Identifier: GPL-3.0-or-later
// Connect your piano: the first time, or from the piano chip when it is not there. Three steps, a live
// "listening" line, Look again, Try it without a piano. Opened with ?open=connect.
import { icon, logoMark } from './icons.js';

const $ = (id) => document.getElementById(id);

/** Short status of the piano connection, in plain words: [text, tone] with tone 'ok' | 'bad' | 'wait'. */
export const STATUS_TEXT = {
  idle: ['Starting…', 'wait'],
  requesting: ['Waiting for you to allow the piano', 'wait'],
  unsupported: ['This browser cannot talk to a piano: use Chrome or Edge', 'bad'],
  insecure: ['Open it from http://localhost', 'bad'],
  denied: ['The browser was not allowed to use the piano', 'bad'],
  'no-devices': ['No piano found', 'bad'],
  disconnected: ['Your piano was unplugged', 'bad'],
  busy: ['Another program is using the piano', 'bad'],
  connected: ['Piano connected', 'ok'],
};

const ART = `
<svg class="cn-art" viewBox="0 0 520 170" role="img" aria-label="A piano joined to a laptop by a USB cable">
  <rect class="cn-line" x="8" y="58" width="262" height="92" rx="14" stroke-width="2.5"/>
  <rect class="cn-line" x="24" y="88" width="230" height="48" rx="4" stroke-width="2"/>
  <path class="cn-stroke" d="M38.4 88v48M52.8 88v48M67.2 88v48M81.6 88v48M96 88v48M110.4 88v48M124.8 88v48M139.2 88v48M153.6 88v48M168 88v48M182.4 88v48M196.8 88v48M211.2 88v48M225.6 88v48M240 88v48" stroke-width="1.4"/>
  <path class="cn-fill" d="M34 88h9v27h-9zM48 88h9v27h-9zM77 88h9v27h-9zM91.5 88h9v27h-9zM106 88h9v27h-9zM135 88h9v27h-9zM149.5 88h9v27h-9zM178.5 88h9v27h-9zM193 88h9v27h-9zM207 88h9v27h-9zM236 88h9v27h-9z"/>
  <circle class="cn-fill" cx="40" cy="73" r="4"/>
  <rect class="cn-quiet" x="60" y="69" width="44" height="8" rx="4"/>
  <path class="cn-cable" d="M270 82c40 0 30-52 82-52" stroke-width="4" stroke-linecap="round"/>
  <rect class="cn-line" x="352" y="24" width="140" height="96" rx="9" stroke-width="2.5"/>
  <rect class="cn-screen" x="364" y="36" width="116" height="72" rx="3"/>
  <path class="cn-line" d="M332 128h180l-8 12H340z" stroke-width="2.5" stroke-linejoin="round"/>
  <rect class="cn-fill" x="401" y="55" width="5" height="22" rx="2.5"/>
  <rect class="cn-sky" x="413" y="64" width="5" height="22" rx="2.5"/>
  <rect class="cn-fill" x="425" y="50" width="5" height="22" rx="2.5"/>
  <rect class="cn-fill" x="437" y="60" width="5" height="22" rx="2.5"/>
</svg>`;

function markup() {
  return `
  <header class="scr-top">
    <div class="scr-brand">${logoMark({ size: 30 })}Piano Practice</div>
    <button id="connectHelp" type="button" class="scr-link">It's not showing up</button>
  </header>
  <main class="cn-main">
    ${ART}
    <div class="cn-intro">
      <h1 class="cn-title">Connect your piano</h1>
      <p class="cn-lead">Piano Practice listens to your piano through a USB cable.<br>Three steps, about a minute.</p>
    </div>
    <ol class="cn-steps">
      <li class="cn-step"><span class="cn-num">1</span><div><p class="cn-step__title">Plug the cable into your piano</p><p class="cn-step__sub">Use the port marked <strong>USB to Host</strong>, usually on the back. Not the flat one for USB sticks.</p></div></li>
      <li class="cn-step"><span class="cn-num">2</span><div><p class="cn-step__title">Plug the other end into this computer</p><p class="cn-step__sub">Then switch the piano on. If the browser asks to use MIDI devices, choose Allow.</p></div></li>
      <li class="cn-step cn-step--now"><span class="cn-num">3</span><div><p class="cn-step__title">Press any key on your piano</p><p id="connectStatus" class="cn-status" role="status"><span class="cn-dots" aria-hidden="true"><span></span><span></span><span></span></span><span id="connectStatusText">Listening for your piano…</span></p></div></li>
    </ol>
    <div class="cn-actions">
      <button id="connectRetry" type="button" class="pp-btn pp-btn--primary pp-btn--lg">Look again</button>
      <button id="connectGo" type="button" class="pp-btn pp-btn--primary pp-btn--lg" hidden>Continue${icon('open')}</button>
      <button id="connectSkip" type="button" class="pp-btn pp-btn--lg">Try it without a piano</button>
    </div>
    <p class="cn-foot">Works in Chrome and Edge. Nothing you play leaves this computer.</p>
  </main>`;
}

function mount(app) {
  const midi = app.midi;
  let heard = false;
  $('connectRetry').addEventListener('click', () => midi.retry());
  $('connectHelp').addEventListener('click', () => app.open('help'));
  $('connectSkip').addEventListener('click', () => app.show('home'));
  $('connectGo').addEventListener('click', () => app.show('home'));

  function render() {
    const connected = !app.midiOff && midi.status === 'connected';
    const looking = !app.midiOff && (midi.status === 'idle' || midi.status === 'requesting');
    let text;
    if (app.midiOff) text = 'Started without a piano (the link says nomidi). Open Piano Practice without it to use yours.';
    else if (connected) text = heard ? `We heard your piano (${midi.selectedName}). You're ready.` : `${midi.selectedName} is connected. Press a key to try it.`;
    else if (looking || midi.status === 'no-devices') text = 'Listening for your piano…';
    else text = (STATUS_TEXT[midi.status] || [midi.status])[0] + '. See It\'s not showing up.';
    $('connectStatusText').textContent = text;
    $('connectStatus').className = 'cn-status' + (connected ? ' cn-status--ok' : looking || midi.status === 'no-devices' ? ' cn-status--looking' : ' cn-status--off');
    $('connectRetry').hidden = connected || app.midiOff;
    $('connectGo').hidden = !connected;
  }

  return {
    midiChanged() {
      if (midi.status !== 'connected') heard = false;
      render();
    },
    midiMessage() {
      if (!heard && midi.status === 'connected') {
        heard = true;
        render();
      }
    },
  };
}

export default { name: 'connect', kind: 'screen', markup, mount };
