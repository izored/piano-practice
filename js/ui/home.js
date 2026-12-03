// SPDX-License-Identifier: GPL-3.0-or-later
// Home: continue where you left off, the bars worth a few minutes, your pieces, Add a piece.
// Opened with ?open=home, the Home button on Practice, and at start when no link sets up practice.
import { barScore, suggestLoops, barSummary, scoreStep } from '../stats.js';
import { icon, logoMark } from './icons.js';

const $ = (id) => document.getElementById(id);
const HANDS = { R: 'right hand', L: 'left hand', RL: 'both hands' };
const SOURCE = { mine: 'Your my-pieces folder', folder: 'Demo piece', imported: 'Added in this browser', session: 'Opened for this session' };

function markup() {
  return `
  <header class="scr-top">
    <div class="scr-brand">${logoMark({ size: 30 })}Piano Practice</div>
    <div class="scr-top__end">
      <button id="homeChip" type="button" class="pp-chip pr-chip pp-chip--looking"><span class="pp-chip__dot"></span><span id="homeStatus" role="status">Looking for your piano</span></button>
      <button id="homeSettings" type="button" class="pp-icon-btn st-news-dot" aria-label="Settings, the Guide and What's new" title="Settings, Guide, What's new">${icon('settings')}</button>
    </div>
  </header>
  <main class="hm-main">
    <div class="hm-cards">
      <section class="hm-continue" aria-label="Continue">
        <div>
          <p class="hm-eyebrow">Continue where you left off</p>
          <h1 id="homeTitle" class="hm-title">Choose a piece</h1>
          <p id="homeDetail" class="hm-detail"></p>
        </div>
        <div class="hm-actions">
          <button id="homeContinue" type="button" class="pp-btn pp-btn--primary pp-btn--lg">${icon('play')}Continue</button>
          <button id="homeListen" type="button" class="pp-btn pp-btn--lg">${icon('listen')}Listen first</button>
          <div class="slot" id="slot-home-hands"></div>
        </div>
      </section>
      <section class="hm-worth" aria-label="Worth a few minutes">
        <p class="hm-eyebrow">Worth a few minutes</p>
        <div>
          <p id="worthTitle" class="hm-worth__title">Nothing to fix yet</p>
          <p id="worthText" class="hm-worth__text">Play a piece through once: the bars where you slip show up here.</p>
        </div>
        <div id="worthBars" class="hm-heat" aria-hidden="true"></div>
        <button id="worthBtn" type="button" class="pp-btn hm-worth__btn" hidden>Practise these bars</button>
      </section>
    </div>

    <section class="hm-pieces" aria-labelledby="homePiecesTitle">
      <div class="hm-pieces__head">
        <h2 id="homePiecesTitle" class="hm-h2">Your pieces</h2>
        <button id="homeAdd" type="button" class="pp-btn">${icon('add-piece')}Add a piece</button>
      </div>
      <ul id="homePieces" class="hm-list"></ul>
      <p class="hm-note">To add your own: open a MIDI file, drop one anywhere on this page, or put it in the my-pieces folder when you run the app yourself.</p>
    </section>

    <footer class="hm-foot" aria-label="About Piano Practice">
      <div class="hm-foot__main">
        <div class="scr-brand">${logoMark({ size: 24 })}Piano Practice</div>
        <p class="hm-foot__who">Made by <strong id="homeAboutName">Reda Izo</strong><span id="homeAboutRole">, Creative Director</span>. <span id="homeAboutBio">I build tools I want to use. Piano Practice helps you learn a piece on your own digital piano. On your machine.</span></p>
        <nav id="homeAboutLinks" class="hm-foot__links" aria-label="Links"></nav>
      </div>
      <div class="hm-foot__side">
        <span id="homeVersion" class="pp-tag pp-tag--quiet">Version</span>
        <p class="hm-foot__small">Free and open source, <a id="homeLicence" class="hm-foot__lic" href="https://github.com/izored/piano-practice/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">GPL-3.0-or-later</a>. No account, no tracking: everything stays in this browser. Sheet music with VexFlow and the Bravura font, text in Inter. Provided as is, without any warranty.</p>
      </div>
    </footer>
  </main>`;
}

const safeHref = (u, ...schemes) => {
  try {
    const x = new URL(u);
    return schemes.includes(x.protocol) ? x.href : null;
  } catch {
    return null;
  }
};

/** The footer: who made it and the links, from brand/about.json (a fork swaps that file for its own). */
async function renderFooter(app) {
  $('homeVersion').textContent = `Version ${app.VERSION}`;
  let a = {};
  try {
    const res = await fetch('brand/about.json', { cache: 'no-cache' });
    if (res.ok) a = await res.json();
  } catch {
    // the defaults in the markup stay
  }
  if (a.name) $('homeAboutName').textContent = a.name;
  $('homeAboutRole').textContent = a.role ? `, ${a.role}` : '';
  if (a.bio) $('homeAboutBio').textContent = a.bio;
  const repo = (safeHref(a.repo, 'https:') || 'https://github.com/izored/piano-practice').replace(/\/+$/, '');
  $('homeLicence').href = repo + '/blob/main/LICENSE';
  if (a.license) $('homeLicence').textContent = a.license;
  const site = safeHref(a.website, 'https:');
  const links = [
    site && ['Website', site],
    ['Code on GitHub', repo],
    ['Send feedback', safeHref(a.feedback, 'https:', 'mailto:')],
    ['Report a problem', repo + '/issues/new'],
    ['Sponsor', safeHref(a.sponsor, 'https:')],
    ['Buy me a coffee', safeHref(a.coffee, 'https:')],
  ].filter((l) => l && l[1]);
  $('homeAboutLinks').replaceChildren(...links.map(([label, href]) => {
    const el = document.createElement('a');
    el.className = 'hm-foot__a';
    el.href = href;
    el.textContent = label;
    if (!href.startsWith('mailto:')) (el.target = '_blank'), (el.rel = 'noopener noreferrer');
    return el;
  }));
}

function mount(app) {
  renderFooter(app);
  let worth = null; // { from, to } suggested by the slips

  $('homeAdd').addEventListener('click', () => app.open('add'));
  $('homeSettings').addEventListener('click', () => app.open('settings'));
  $('homeContinue').addEventListener('click', () => app.show('practice'));
  $('homeListen').addEventListener('click', () => {
    app.show('practice');
    app.open('listen');
  });
  $('homeChip').addEventListener('click', () => (app.midi.status === 'connected' && !app.midiOff ? app.open('help') : app.show('connect')));
  $('worthBtn').addEventListener('click', () => {
    if (!worth) return;
    app.setRange(worth.from, worth.to, true);
    app.show('practice');
  });

  function renderContinue() {
    const piece = app.piece;
    const e = app.entry;
    $('homeContinue').disabled = !piece;
    if ($('partsBtn')) $('partsBtn').disabled = !piece;
    $('homeListen').disabled = !piece;
    if (!piece || !e) {
      $('homeTitle').textContent = 'Choose a piece';
      $('homeDetail').textContent = 'Pick one below, or add your own.';
      return;
    }
    const { from, to } = app.range();
    const bars = from === 1 && to === piece.bars.length ? `all ${piece.bars.length} bars` : from === to ? `bar ${from}` : `bars ${from} to ${to}`;
    $('homeTitle').textContent = e.title || e.name;
    $('homeDetail').textContent = [e.by || SOURCE[e.source], bars, HANDS[app.settings.hands], `${Math.round(app.settings.tempo)}% speed`].filter(Boolean).join(' · ');
  }

  function renderWorth() {
    const piece = app.piece;
    worth = null;
    const box = $('worthBars');
    if (!piece) {
      box.replaceChildren();
      return;
    }
    const hands = app.handsSet();
    const data = app.tracker.data;
    const n = piece.bars.length;
    const s = suggestLoops(data, n, hands)[0];
    const practised = piece.bars.some((b) => barScore(data, b.number, hands) != null);
    if (s) {
      worth = { from: s.from, to: s.to };
      $('worthTitle').textContent = s.from === s.to ? `Bar ${s.from}` : s.to === s.from + 1 ? `Bars ${s.from} and ${s.to}` : `Bars ${s.from} to ${s.to}`;
      $('worthText').textContent = 'You slipped most often here last time.';
    } else {
      $('worthTitle').textContent = practised ? 'No weak bars right now' : 'Nothing to fix yet';
      $('worthText').textContent = practised ? 'Nice. Try the next bars, or a little faster.' : 'Play the piece through once: the bars where you slip show up here.';
    }
    $('worthBtn').hidden = !s;
    // a small map of the piece: grey for slips, darker = more (at most 64 bars, so it stays readable)
    const cells = [];
    if (practised && n <= 64) {
      for (let b = 1; b <= n; b++) {
        const c = document.createElement('span');
        const step = scoreStep(barSummary(data, b, hands).score);
        c.className = 'cell ' + (step < 0 ? 'nodata' : 's' + step) + (worth && b >= worth.from && b <= worth.to ? ' worth' : '');
        cells.push(c);
      }
    }
    box.replaceChildren(...cells);
    box.style.gridTemplateColumns = `repeat(${Math.max(1, Math.min(16, cells.length))}, minmax(0, 1fr))`;
  }

  function renderPieces() {
    const store = app.store;
    const list = $('homePieces');
    list.replaceChildren(...app.library.map((p) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hm-piece';
      const current = app.entry && app.entry.id === p.id;
      if (current) b.setAttribute('aria-current', 'true');
      const cfg = (store && store.get('pp.piece.' + p.id, null)) || {};
      const meta = current && app.piece ? `Bars ${app.range().from}–${app.range().to} · ${Math.round(app.settings.tempo)}%` : cfg.from ? `Bars ${cfg.from}–${cfg.to}` : 'Not started';
      b.innerHTML = `<span class="hm-piece__tile" aria-hidden="true">${icon('piano', { size: 28 })}</span><span class="hm-piece__text"><span class="hm-piece__name"></span><span class="hm-piece__sub"></span></span><span class="hm-piece__meta"></span>${icon('open', { size: 20 })}`;
      const [name, sub, metaEl] = [b.querySelector('.hm-piece__name'), b.querySelector('.hm-piece__sub'), b.querySelector('.hm-piece__meta')];
      if (name) name.textContent = p.source === 'session' ? p.name + ' (this session)' : p.title || p.name;
      if (sub) sub.textContent = [p.by, SOURCE[p.source]].filter(Boolean).join(' · ');
      if (metaEl) metaEl.textContent = meta;
      b.addEventListener('click', () => {
        if (!current) app.selectPiece(p.id);
        app.show('practice');
      });
      li.append(b);
      return li;
    }));
    if (!app.library.length) {
      const li = document.createElement('li');
      li.className = 'hm-empty';
      li.textContent = 'No pieces yet. Add a piece to start.';
      list.append(li);
    }
  }

  const all = () => {
    renderContinue();
    renderPieces();
  };

  return {
    libraryChanged: renderPieces,
    pieceChanged: all,
    sync: renderContinue,
    barsChanged() {
      renderWorth();
      renderContinue();
    },
    screenShown(name) {
      if (name === 'home') {
        all();
        renderWorth();
      }
    },
    midiChanged() {
      const midi = app.midi;
      const connected = !app.midiOff && midi.status === 'connected';
      const looking = !app.midiOff && (midi.status === 'idle' || midi.status === 'requesting');
      $('homeStatus').textContent = connected ? 'Piano connected' : looking ? 'Looking for your piano' : 'No piano';
      $('homeChip').className = 'pp-chip pr-chip' + (connected ? '' : looking ? ' pp-chip--looking' : ' pp-chip--off');
      $('homeChip').title = connected ? `Connected: ${midi.selectedName}` : 'Connect your piano';
    },
  };
}

export default { name: 'home', kind: 'screen', markup, mount };
