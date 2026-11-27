// SPDX-License-Identifier: GPL-3.0-or-later
// Settings: the Look (Light / Dark / Like this computer), playback in the background, using it as an
// app (optional), who made it, and the credits.
import { LOOKS, LOOK_LABELS } from './theme.js';

const $ = (id) => document.getElementById(id);

const safeHref = (u, ...schemes) => {
  try {
    const x = new URL(u);
    return schemes.includes(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
};

function markup() {
  return `
  <dialog id="settingsDialog" class="guide-dialog settings-dialog" aria-label="Settings">
    <div class="guide-head">
      <h2>Settings</h2>
      <form method="dialog"><button value="close">Close</button></form>
    </div>
    <div class="doc settings-body">
      <section class="set-card">
        <h3>Look</h3>
        <p><label for="lookSelect">Colours </label><select id="lookSelect">${LOOKS.map((v) => `<option value="${v}">${LOOK_LABELS[v]}</option>`).join('')}</select></p>
        <p class="muted">Light is a white page with black ink. Dark is easier on the eyes in a dim room. <i>Like this computer</i> follows the computer's own setting.</p>
      </section>

      <section class="set-card">
        <h3>Piano and practice</h3>
        <p><label for="deviceSelect">Your piano </label><select id="deviceSelect"></select></p>
        <p><label class="check"><input id="strictChk" type="checkbox"> A wrong key stops the chord</label></p>
        <p><label class="check"><input id="namesChk" type="checkbox"> Note names on the keys</label></p>
        <p><label class="check"><input id="fitChk" type="checkbox"> Bigger keys: only the ones this piece uses</label></p>
        <p><label for="lookahead">Bars ahead in the falling notes </label><input id="lookahead" type="range" min="1" max="6" step="1"></p>
      </section>

      <section class="set-card">
        <h3>Playback</h3>
        <label class="check"><input id="bgPlayChk" type="checkbox"> Keep playing when Piano Practice is in the background</label>
        <p class="muted">Listen, <i>Other hand plays</i>, the metronome, play-along and your takes carry on, on the piano or the speakers, while you look at another window (a PDF, a video lesson). When this is off they pause as soon as you switch away, so nothing plays on its own.</p>
      </section>

      <section class="set-card">
        <h3>Use as an app <span class="muted">(optional)</span></h3>
        <p class="muted">Piano Practice works in a normal browser tab. If you prefer, it can have its own window and icon.</p>
        <p><button id="installBtn" type="button" class="primary" hidden>Install Piano Practice</button> <span id="installNote" class="muted"></span></p>
        <p class="muted">On Windows you can also put it in the Start menu and have it start with Windows.</p>
        <p><a id="appHowTo" class="btn small" href="https://github.com/izored/piano-practice/blob/main/docs/GUIDE.md#use-it-as-an-app-optional" target="_blank" rel="noopener noreferrer">How to set it up (on GitHub)</a></p>
      </section>

      <section class="set-card about-card">
        <span class="eyebrow">Made by</span>
        <div class="about-name" id="aboutName">Reda Izo</div>
        <div class="about-role" id="aboutRole">Creative Director · Piano Practice</div>
        <p class="about-bio" id="aboutBio">I build tools I want to use. Piano Practice helps you learn a piece on your own digital piano. On your machine.</p>
        <div class="btn-row" id="aboutLinks"></div>
        <div class="about-support">
          <p class="muted">Piano Practice is free and open source. If it's useful to you, a star on GitHub helps other people find it.</p>
          <div class="btn-row" id="aboutActions"></div>
        </div>
        <p class="about-version muted" id="aboutVersion"></p>
        <p class="about-disclaimer muted">Provided as is, without any warranty: you use Piano Practice at your own risk.</p>
      </section>

      <section class="set-card">
        <h3>Credits</h3>
        <ul>
          <li>Sheet music drawn with <a href="https://github.com/0xfe/vexflow" target="_blank" rel="noopener noreferrer">VexFlow</a> (MIT licence) and the <a href="https://github.com/steinbergmedia/bravura" target="_blank" rel="noopener noreferrer">Bravura</a> music font by Steinberg (SIL Open Font Licence).</li>
          <li>Text set in <a href="https://rsms.me/inter/" target="_blank" rel="noopener noreferrer">Inter</a> by Rasmus Andersson (SIL Open Font Licence).</li>
          <li>Demo pieces: <i>Ode to Joy</i> by Ludwig van Beethoven and a five-finger warm-up, public-domain melodies in simple arrangements made for this app.</li>
          <li>Talks to your piano through the browser's <a href="https://www.w3.org/TR/webmidi/" target="_blank" rel="noopener noreferrer">Web MIDI</a> standard. No account, no tracking: everything stays in your browser.</li>
        </ul>
      </section>
    </div>
  </dialog>`;
}

function mount(app) {
  const { settings } = app;
  let installEvent = null; // Chrome's install offer, kept for the Install button (installing is optional)
  let about = null;

  function renderInstall() {
    const btn = $('installBtn');
    const note = $('installNote');
    const standalone = app.isStandalone();
    btn.hidden = !installEvent || standalone;
    if (standalone) note.textContent = 'You are using the installed app.';
    else if (installEvent) note.textContent = 'Its own window, with an icon on the desktop and in the Start menu.';
    else note.textContent = 'In Chrome or Edge, use the install icon at the right of the address bar.';
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    renderInstall();
  });
  window.addEventListener('appinstalled', () => {
    app.registerOffline();
    installEvent = null;
    renderInstall();
    app.toast('Piano Practice is installed: open it from the Start menu or the desktop icon.');
  });
  $('installBtn').addEventListener('click', async () => {
    if (!installEvent) return;
    installEvent.prompt();
    try {
      await installEvent.userChoice;
    } catch {
      // the person closed the prompt
    }
    installEvent = null;
    renderInstall();
  });

  async function loadAbout() {
    try {
      const res = await fetch('brand/about.json', { cache: 'no-cache' });
      about = res.ok ? await res.json() : {};
    } catch {
      about = {};
    }
  }

  function renderAbout() {
    const a = about || {};
    $('aboutName').textContent = a.name || 'Piano Practice';
    $('aboutRole').textContent = [a.role, 'Piano Practice'].filter(Boolean).join(' · ');
    if (a.bio) $('aboutBio').textContent = a.bio;
    const repo = (safeHref(a.repo, 'https:') || 'https://github.com/izored/piano-practice').replace(/\/+$/, '');
    const link = (label, href, cls = 'small') => {
      if (!href) return null;
      const el = document.createElement('a');
      el.className = 'btn ' + cls;
      el.href = href;
      el.textContent = label;
      if (!href.startsWith('mailto:')) (el.target = '_blank'), (el.rel = 'noopener noreferrer');
      return el;
    };
    $('appHowTo').href = repo + '/blob/main/docs/GUIDE.md#use-it-as-an-app-optional';
    const site = safeHref(a.website, 'https:');
    $('aboutLinks').replaceChildren(...[site && link(new URL(site).host, site), link('GitHub', repo)].filter(Boolean));
    $('aboutActions').replaceChildren(...[
      link('★ Star on GitHub', repo, 'small primary'),
      link('Send feedback', safeHref(a.feedback, 'https:', 'mailto:')),
      link('Report a problem', repo + '/issues/new'),
      link('Sponsor', safeHref(a.sponsor, 'https:')),
      link('Buy me a coffee', safeHref(a.coffee, 'https:')),
    ].filter(Boolean));
    const lic = document.createElement('a');
    lic.href = repo + '/blob/main/LICENSE';
    lic.target = '_blank';
    lic.rel = 'noopener noreferrer';
    lic.textContent = 'Licence: ' + (a.license || 'GPL-3.0-or-later');
    const news = document.createElement('a');
    news.href = '#';
    news.textContent = "What's new";
    news.addEventListener('click', (e) => {
      e.preventDefault();
      $('settingsDialog').close();
      app.openGuide('news');
    });
    $('aboutVersion').replaceChildren('Version ' + app.VERSION + ' · ', lic, ' · ', news);
  }

  async function open() {
    $('bgPlayChk').checked = settings.background;
    $('lookSelect').value = settings.look;
    renderInstall();
    if (!about) await loadAbout();
    renderAbout();
    if (!$('settingsDialog').open) $('settingsDialog').showModal();
  }

  $('bgPlayChk').addEventListener('change', (e) => app.setSetting('background', e.target.checked));
  $('lookSelect').addEventListener('change', (e) => app.setLook(e.target.value));
  $('deviceSelect').addEventListener('change', (e) => {
    if (e.target.value) app.midi.select(e.target.value);
  });
  $('strictChk').addEventListener('change', (e) => app.setSetting('strict', e.target.checked));
  $('namesChk').addEventListener('change', (e) => app.setSetting('names', e.target.checked));
  $('fitChk').addEventListener('change', (e) => app.setSetting('fit', e.target.checked));
  $('lookahead').addEventListener('input', (e) => app.setSetting('lookahead', Number(e.target.value)));

  function sync() {
    $('strictChk').checked = settings.strict;
    $('namesChk').checked = settings.names;
    $('fitChk').checked = settings.fit;
    $('lookahead').value = settings.lookahead;
  }

  function renderDevices() {
    const midi = app.midi;
    const sel = $('deviceSelect');
    if (app.midiOff) {
      sel.replaceChildren(new Option('No piano (started without one)', ''));
      sel.disabled = true;
      return;
    }
    const inputs = midi.inputs.filter((i) => i.state === 'connected');
    sel.replaceChildren(...(inputs.length ? inputs.map((i) => new Option(i.name, i.id)) : [new Option('No piano found', '')]));
    if (inputs.length > 1) sel.append(new Option('All of them', app.MidiInput.ALL));
    if (midi.selectedId) sel.value = midi.selectedId;
    sel.disabled = !inputs.length;
  }

  return { open, sync, midiChanged: renderDevices };
}

export default { name: 'settings', kind: 'dialog', dialog: 'settingsDialog', markup, mount };
