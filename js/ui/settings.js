// SPDX-License-Identifier: GPL-3.0-or-later
// Settings: Piano and sound, Practice, Screen (with the Look), Playback, Use as an app (optional), About
// (who made it, the credits), then the Guide and What's new. A full-window panel over the screen.
import { LOOKS, LOOK_LABELS } from './theme.js';
import { icon, logoMark } from './icons.js';

const $ = (id) => document.getElementById(id);
const SECTIONS = [
  ['piano', 'Piano and sound'],
  ['practice', 'Practice'],
  ['screen', 'Screen'],
  ['playback', 'Playback'],
  ['app', 'Use as an app'],
  ['about', 'About'],
];
const LOOK_IDS = { light: 'lookLight', dark: 'lookDark', auto: 'lookAuto' };

const safeHref = (u, ...schemes) => {
  try {
    const x = new URL(u);
    return schemes.includes(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
};

const sw = (id, title, sub = '') => `
  <div class="pp-row st-row"><label id="${id}Label" for="${id}">${title}${sub ? `<span class="pp-row__sub">${sub}</span>` : ''}</label><button id="${id}" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="${id}Label"></button></div>`;

function markup() {
  return `
  <dialog id="settingsDialog" class="pn-dialog st-sheet" aria-labelledby="settingsTitle">
    <nav class="st-nav" aria-label="Settings pages">
      <div class="st-nav__head">
        <h1 id="settingsTitle" class="st-title">Settings</h1>
      </div>
      ${SECTIONS.map(([id, label]) => `<button type="button" class="st-nav__item" data-section="${id}" id="stNav-${id}" aria-current="false">${label}</button>`).join('')}
      <div class="st-nav__sep"></div>
      <button id="guideBtn" type="button" class="st-nav__item">Guide</button>
      <button id="versionBtn" type="button" class="st-nav__item">What's new <span class="pp-tag st-new">New</span></button>
    </nav>

    <form method="dialog" class="st-close"><button class="pp-icon-btn" value="close" aria-label="Close settings" title="Close (Esc)">${icon('close')}</button></form>

    <div class="st-main" id="settingsMain">
      <section class="st-section" data-page="piano">
        <h2 class="st-h2">Piano and sound</h2>
        <div class="st-block">
          <p class="pp-group__title">Your piano</p>
          <div class="pp-group">
            <div class="pp-row st-row"><label for="deviceSelect">Piano</label><select id="deviceSelect" class="st-select"></select></div>
            <div class="pp-row st-row"><span id="settingsPianoText">–</span><button id="settingsRetry" type="button" class="pp-btn st-white">Look again</button></div>
            <button id="settingsHelp" type="button" class="pp-row st-link">It's not showing up${icon('open', { size: 20 })}</button>
          </div>
        </div>
        <div class="st-block">
          <p class="pp-group__title">Sound</p>
          <div class="pp-group">
            <div class="pp-row st-row"><span>Play the music on</span>
              <div class="pp-seg st-seg" role="group" aria-label="Play the music on">
                <button id="setOutComputer" type="button" class="pp-seg__opt">This computer</button>
                <button id="setOutPiano" type="button" class="pp-seg__opt">My piano</button>
              </div>
            </div>
            <div class="pp-row st-row"><label for="setVolume">Volume</label><input id="setVolume" class="st-range" type="range" min="0" max="100" step="5"><button id="setTestSound" type="button" class="pp-btn st-white">Test</button></div>
          </div>
          <p class="st-note">The sustain pedal is chosen for each piece, in Sound on the Practice screen.</p>
        </div>
      </section>

      <section class="st-section" data-page="practice" hidden>
        <h2 class="st-h2">Practice</h2>
        <div class="pp-group">
          ${sw('strictChk', 'A wrong key stops the chord', 'A wrong key you are still holding keeps the chord from counting')}
          ${sw('setMetroChk', 'Click on every beat', 'In Play in time; the first beat of each bar is louder')}
          ${sw('setEchoChk', 'Play it for me before each round', 'The app plays the bars, then it is your turn')}
          ${sw('setMineChk', 'Listen to only my hand', 'Listen first plays just the hand you practise')}
        </div>
      </section>

      <section class="st-section" data-page="screen" hidden>
        <h2 class="st-h2">Screen</h2>
        <div class="pp-group">
          ${sw('namesChk', 'Note names on the keys')}
          ${sw('fitChk', 'Bigger keys', 'Show only the keys this piece uses')}
          <div class="pp-row st-row"><span>Bars ahead<span class="pp-row__sub">How far the falling notes look ahead</span></span>
            <div class="pp-stepper" role="group" aria-label="Bars ahead">
              <button id="aheadDown" type="button" class="pp-icon-btn st-white" aria-label="Fewer">${icon('slower')}</button>
              <span class="pp-stepper__value"><span id="lookahead" class="pp-stepper__num">2</span></span>
              <button id="aheadUp" type="button" class="pp-icon-btn st-white" aria-label="More">${icon('faster')}</button>
            </div>
          </div>
          <div class="pp-row st-row"><span>Look<span class="pp-row__sub">Light is a white page with black ink; Dark is easier in a dim room</span></span>
            <div class="pp-seg pp-seg--ink st-seg" role="group" aria-label="Look">
              ${LOOKS.map((v) => `<button id="${LOOK_IDS[v]}" type="button" class="pp-seg__opt" data-look="${v}">${LOOK_LABELS[v]}</button>`).join('')}
            </div>
          </div>
        </div>
      </section>

      <section class="st-section" data-page="playback" hidden>
        <h2 class="st-h2">Playback</h2>
        <div class="pp-group">${sw('bgPlayChk', 'Keep playing when another window is in front')}</div>
        <p class="st-text">Listen, the other hand, the beat, Play in time and your recording carry on while you read a PDF or watch a lesson in another window. When this is off they pause as soon as you switch away, so nothing plays on its own.</p>
      </section>

      <section class="st-section" data-page="app" hidden>
        <h2 class="st-h2">Use as an app</h2>
        <div class="pp-card st-card">
          <p class="st-text">Piano Practice works in a normal browser tab. If you prefer, it can have its own window and icon, and open even without a connection. Nothing changes unless you choose it.</p>
          <div><button id="installBtn" type="button" class="pp-btn pp-btn--primary pp-btn--lg" hidden>Install Piano Practice</button></div>
          <p id="installNote" class="st-note"></p>
          <p class="st-note">On Windows it can also go in the Start menu and start with Windows. <a id="appHowTo" class="st-a" href="https://github.com/izored/piano-practice/blob/main/docs/GUIDE.md#use-it-as-an-app-optional" target="_blank" rel="noopener noreferrer">How to set it up</a></p>
        </div>
      </section>

      <section class="st-section" data-page="about" hidden>
        <h2 class="st-h2">About</h2>
        <div class="pp-card st-card about-card">
          <div class="st-brand">${logoMark({ size: 40 })}<span>Piano Practice</span></div>
          <div>
            <p class="pp-group__title st-made">Made by</p>
            <p class="st-name" id="aboutName">Reda Izo</p>
            <p class="st-role" id="aboutRole">Creative Director · Piano Practice</p>
          </div>
          <p class="st-text" id="aboutBio">I build tools I want to use. Piano Practice helps you learn a piece on your own digital piano. On your machine.</p>
          <div class="st-links" id="aboutLinks"></div>
          <div class="pp-group st-support">
            <p class="st-support__text">Piano Practice is free and open source. If it helps you, a star on GitHub helps other people find it.</p>
            <div class="st-links" id="aboutActions"></div>
          </div>
          <p class="st-small" id="aboutVersion"></p>
          <p class="st-small">Provided as is, without any warranty: you use Piano Practice at your own risk.</p>
        </div>
        <div class="st-block">
          <p class="pp-group__title">Credits</p>
          <ul class="pp-group st-credits">
            <li>Sheet music drawn with <a class="st-a" href="https://github.com/0xfe/vexflow" target="_blank" rel="noopener noreferrer">VexFlow</a> (MIT licence) and the <a class="st-a" href="https://github.com/steinbergmedia/bravura" target="_blank" rel="noopener noreferrer">Bravura</a> music font by Steinberg (SIL Open Font Licence).</li>
            <li>Text set in <a class="st-a" href="https://rsms.me/inter/" target="_blank" rel="noopener noreferrer">Inter</a> by Rasmus Andersson (SIL Open Font Licence).</li>
            <li>Demo pieces: <i>Ode to Joy</i> by Ludwig van Beethoven and a five-finger warm-up, public-domain melodies in simple arrangements made for this app.</li>
            <li>Talks to your piano through the browser's <a class="st-a" href="https://www.w3.org/TR/webmidi/" target="_blank" rel="noopener noreferrer">Web MIDI</a> standard. No account, no tracking: everything stays in your browser.</li>
          </ul>
        </div>
      </section>
    </div>
  </dialog>`;
}

function mount(app) {
  const { settings } = app;
  const dialog = $('settingsDialog');
  let installEvent = null; // Chrome's install offer, kept for the Install button (installing is optional)
  let about = null;
  let page = 'piano';

  function show(name) {
    page = SECTIONS.some(([id]) => id === name) ? name : 'piano';
    for (const s of document.querySelectorAll('[data-page]')) s.hidden = s.dataset.page !== page;
    for (const [id] of SECTIONS) $('stNav-' + id).setAttribute('aria-current', id === page ? 'page' : 'false');
    if ($('settingsMain').scrollTo) $('settingsMain').scrollTo(0, 0);
  }
  for (const [id] of SECTIONS) {
    $('stNav-' + id).addEventListener('click', () => {
      show(id);
      // on a narrow window the list sits above the page: bring the page into view
      const narrow = globalThis.matchMedia && globalThis.matchMedia('(max-width: 840px)').matches;
      if (narrow && $('settingsMain').scrollIntoView) $('settingsMain').scrollIntoView({ block: 'start' });
    });
  }

  // ---------- Guide and What's new ----------

  $('guideBtn').addEventListener('click', () => {
    if (dialog.open) dialog.close();
    app.openGuide('guide', null, 'settings');
  });
  $('versionBtn').addEventListener('click', () => {
    if (dialog.open) dialog.close();
    app.openGuide('news', null, 'settings');
  });

  // ---------- Piano and sound ----------

  $('deviceSelect').addEventListener('change', (e) => {
    if (e.target.value) app.midi.select(e.target.value);
  });
  $('settingsRetry').addEventListener('click', () => app.midi.retry());
  $('settingsHelp').addEventListener('click', () => {
    dialog.close();
    app.open('help');
  });
  const output = (id) => Promise.resolve(app.setOutput(id)).then(renderOutput);
  $('setOutComputer').addEventListener('click', () => output(''));
  $('setOutPiano').addEventListener('click', () => {
    const outs = app.midi.outputs;
    if (app.currentOutput() || !outs.length) return;
    const word = String(app.midi.selectedName || '').toLowerCase().split(/\s+/)[0];
    const pick = (word && outs.find((o) => o.name.toLowerCase().includes(word))) || outs.find((o) => !/wavetable|microsoft gs/i.test(o.name)) || outs[0];
    output(pick.id);
  });
  $('setVolume').addEventListener('input', (e) => app.setSetting('volume', Number(e.target.value)));
  $('setTestSound').addEventListener('click', () => app.testSound());

  function renderOutput() {
    const outs = app.midi.outputs;
    const cur = app.currentOutput();
    $('setOutComputer').setAttribute('aria-pressed', String(!cur));
    $('setOutPiano').setAttribute('aria-pressed', String(!!cur));
    $('setOutPiano').disabled = !outs.length;
    $('setOutPiano').title = cur ? cur.name : outs.length ? '' : 'Connect your piano first';
  }

  function renderDevices() {
    const midi = app.midi;
    const sel = $('deviceSelect');
    const connected = !app.midiOff && midi.status === 'connected';
    $('settingsPianoText').textContent = app.midiOff ? 'Started without a piano (the link says nomidi)' : connected ? `${midi.selectedName}, connected` : 'No piano connected';
    $('settingsRetry').hidden = connected || app.midiOff;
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

  // ---------- Practice, Screen, Playback ----------

  const SWITCHES = {
    strictChk: 'strict',
    setMetroChk: 'metronome',
    setEchoChk: 'echo',
    setMineChk: 'listenMine',
    namesChk: 'names',
    fitChk: 'fit',
    bgPlayChk: 'background',
  };
  for (const [id, key] of Object.entries(SWITCHES)) {
    $(id).addEventListener('click', () => {
      app.setSetting(key, !settings[key]);
      sync();
    });
  }
  const ahead = (d) => {
    app.setSetting('lookahead', Math.max(1, Math.min(6, (Number(settings.lookahead) || 2) + d)));
    sync();
  };
  $('aheadDown').addEventListener('click', () => ahead(-1));
  $('aheadUp').addEventListener('click', () => ahead(1));
  for (const v of LOOKS) {
    $(LOOK_IDS[v]).addEventListener('click', () => {
      app.setLook(v);
      sync();
    });
  }

  function sync() {
    for (const [id, key] of Object.entries(SWITCHES)) $(id).setAttribute('aria-checked', String(!!settings[key]));
    $('lookahead').textContent = settings.lookahead;
    $('aheadDown').disabled = settings.lookahead <= 1;
    $('aheadUp').disabled = settings.lookahead >= 6;
    for (const v of LOOKS) $(LOOK_IDS[v]).setAttribute('aria-pressed', String((settings.look || 'auto') === v));
    $('setVolume').value = settings.volume;
    // the "new" mark: on What's new here, and a dot on the Settings buttons until it has been read
    const fresh = settings.seenVersion !== app.VERSION;
    $('versionBtn').classList.toggle('new', fresh);
    for (const id of ['settingsBtn', 'homeSettings']) {
      const b = $(id);
      if (b && b.classList) b.classList.toggle('st-has-news', fresh);
    }
  }

  // ---------- Use as an app ----------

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

  // ---------- About ----------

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
    const link = (label, href, cls = 'pp-btn') => {
      if (!href) return null;
      const el = document.createElement('a');
      el.className = cls;
      el.href = href;
      el.textContent = label;
      if (!href.startsWith('mailto:')) (el.target = '_blank'), (el.rel = 'noopener noreferrer');
      return el;
    };
    $('appHowTo').href = repo + '/blob/main/docs/GUIDE.md#use-it-as-an-app-optional';
    const site = safeHref(a.website, 'https:');
    $('aboutLinks').replaceChildren(...[site && link(new URL(site).host, site), link('Code on GitHub', repo)].filter(Boolean));
    $('aboutActions').replaceChildren(...[
      link('★ Star on GitHub', repo, 'pp-btn pp-btn--primary'),
      link('Send feedback', safeHref(a.feedback, 'https:', 'mailto:'), 'pp-btn st-white'),
      link('Report a problem', repo + '/issues/new', 'pp-btn st-white'),
      link('Sponsor', safeHref(a.sponsor, 'https:'), 'pp-btn st-white'),
      link('Buy me a coffee', safeHref(a.coffee, 'https:'), 'pp-btn st-white'),
    ].filter(Boolean));
    const lic = document.createElement('a');
    lic.className = 'st-a';
    lic.href = repo + '/blob/main/LICENSE';
    lic.target = '_blank';
    lic.rel = 'noopener noreferrer';
    lic.textContent = 'Licence: ' + (a.license || 'GPL-3.0-or-later');
    $('aboutVersion').replaceChildren('Version ' + app.VERSION + ' · ', lic);
  }

  async function open(section) {
    sync();
    renderDevices();
    renderOutput();
    renderInstall();
    show(section || page);
    if (!about) await loadAbout();
    renderAbout();
    if (!dialog.open) dialog.showModal();
  }

  return { open, sync, midiChanged: renderDevices, outputsChanged: renderOutput };
}

export default { name: 'settings', kind: 'dialog', dialog: 'settingsDialog', markup, mount };
