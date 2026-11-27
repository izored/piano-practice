// SPDX-License-Identifier: GPL-3.0-or-later
// Practice screen: the top bar, the practice controls (mode, hands, speed, play), what to play now,
// the bar strip, the sheet, the falling notes and the keyboard, plus the keyboard shortcuts.
// The panels put their controls in the slots left here (<div class="slot" id="slot-…">).
import { noteName, barIndexAt, RIGHT, LEFT } from '../piece.js';
import { barSummary, barScore, scoreStep } from '../stats.js';
import { STATUS_TEXT } from './connect.js';

const $ = (id) => document.getElementById(id);

function markup() {
  return `
  <header class="topbar">
    <div class="brand">Piano Practice <button id="versionBtn" type="button" class="version" title="What's new">v</button></div>

    <div class="group piece-group">
      <label for="pieceSelect" class="sr">Piece</label>
      <select id="pieceSelect" title="Your pieces (my-pieces/ folder), demo pieces, and files you opened"></select>
      <div class="slot" id="slot-add"></div>
      <div class="slot" id="slot-hands"></div>
      <button id="pdfBtn" type="button" title="Open the original sheet music (PDF) at the page of the current bar" hidden>PDF</button>
    </div>

    <div class="group device-group">
      <span id="midiStatus" class="pill" role="status">Not connected</span>
      <label for="deviceSelect" class="sr">MIDI input</label>
      <select id="deviceSelect" title="MIDI input device"></select>
      <button id="retryBtn" type="button">Retry</button>
      <button id="helpBtn" type="button" title="Piano not showing up?">Help</button>
      <button id="guideBtn" type="button" title="How to use the app">Guide</button>
      <button id="settingsBtn" type="button" title="Settings, using it as an app, who made it">Settings</button>
    </div>
  </header>

  <section class="controls" aria-label="Practice controls">
    <div class="group">
      <span class="label">Mode</span>
      <div class="seg mode-seg" role="group" aria-label="Practice mode">
        <button type="button" data-mode="wait" title="The music waits for you at every note (W)">Wait</button>
        <button type="button" data-mode="play" title="The music runs in time and scores your timing (P)">Play-along</button>
      </div>
    </div>

    <div class="group">
      <span class="label">Hands</span>
      <div class="seg" role="group" aria-label="Hands">
        <button type="button" data-hands="R" class="hand-r">Right</button>
        <button type="button" data-hands="L" class="hand-l">Left</button>
        <button type="button" data-hands="RL" class="hand-b">Both</button>
      </div>
    </div>

    <div class="slot" id="slot-bars"></div>

    <div class="group tempo-group">
      <span class="label">Tempo</span>
      <input id="tempo" type="range" min="30" max="100" step="5" value="60" aria-label="Tempo percent">
      <span id="tempoLabel" class="value">60%</span>
    </div>

    <div class="group">
      <button id="playBtn" type="button" class="primary" title="Start or pause (Space)" hidden>▶ Start</button>
      <button id="backBtn" type="button" title="Previous note (←)">◀ Back</button>
      <button id="restartBtn" type="button" title="Restart range (R)">Restart</button>
      <button id="skipBtn" type="button" title="Skip this note (→)">Skip ▶</button>
      <label class="check" title="Click on every beat in play-along (M)"><input id="metroChk" type="checkbox"> Metronome</label>
    </div>

    <div class="slot" id="slot-listen"></div>
    <div class="slot" id="slot-sound"></div>
    <div class="slot" id="slot-record"></div>

    <div class="group">
      <span class="label">Look ahead</span>
      <input id="lookahead" type="range" min="1" max="6" step="1" value="2" aria-label="Bars visible ahead">
      <label class="check" title="Show only the keys this piece uses, so they are bigger"><input id="fitChk" type="checkbox"> Zoom keys</label>
      <label class="check" id="strictLabel" title="A wrong key that is still held stops the chord from counting"><input id="strictChk" type="checkbox" checked> Strict</label>
      <label class="check"><input id="namesChk" type="checkbox" checked> Names</label>
      <label class="check" title="Show the notes as sheet music, with the current bar highlighted"><input id="sheetChk" type="checkbox" checked> Sheet</label>
    </div>
  </section>

  <section class="status" aria-live="polite">
    <div class="bar-readout"><span class="muted">Bar</span> <span id="barNow">–</span><span class="muted"> / <span id="barTotal">–</span></span></div>
    <div id="nextNotes" class="next-notes">Loading…</div>
    <div id="progress" class="progress muted"></div>
  </section>

  <section class="bars-panel" aria-label="Bars">
    <div id="barStrip" class="bar-strip" role="img" aria-label="Practice stats per bar" title="Click a bar to loop it, drag across bars to loop several"></div>
    <div class="bars-meta"><div class="slot" id="slot-bars-meta"></div></div>
  </section>

  <section id="sheetPanel" class="sheet" aria-label="Sheet music">
    <canvas id="sheet"></canvas>
  </section>

  <main class="stage" id="stage">
    <canvas id="waterfall"></canvas>
    <div class="slot" id="slot-drop"></div>
    <div id="message" class="message" hidden></div>
    <div id="toast" class="toast" role="status" hidden></div>
  </main>

  <footer class="keys">
    <canvas id="keyboard" title="Click keys to test without a piano"></canvas>
  </footer>`;
}

function mount(app, shell) {
  const { settings } = app;
  const kbCanvas = $('keyboard');

  // ---------- top bar ----------

  $('pieceSelect').addEventListener('change', (e) => app.selectPiece(e.target.value));
  $('pdfBtn').addEventListener('click', () => app.openPdf());
  $('deviceSelect').addEventListener('change', (e) => {
    if (e.target.value) app.midi.select(e.target.value);
  });
  $('retryBtn').addEventListener('click', () => app.midi.retry());
  $('helpBtn').addEventListener('click', () => app.open('help'));
  $('guideBtn').addEventListener('click', () => app.openGuide('guide'));
  $('versionBtn').addEventListener('click', () => app.openGuide('news'));
  $('settingsBtn').addEventListener('click', () => app.open('settings'));
  $('versionBtn').textContent = 'v' + app.VERSION;

  function renderLibrary() {
    const library = app.library;
    const sel = $('pieceSelect');
    sel.innerHTML = '';
    const groups = [
      ['My pieces (my-pieces/ folder)', library.filter((p) => p.source === 'mine')],
      ['Demo pieces', library.filter((p) => p.source === 'folder')],
      ['Opened in this browser', library.filter((p) => p.source === 'imported' || p.source === 'session')],
    ];
    for (const [label, items] of groups) {
      if (!items.length) continue;
      const g = document.createElement('optgroup');
      g.label = label;
      for (const p of items) g.append(new Option(p.source === 'session' ? p.name + ' (this session)' : p.name, p.id));
      sel.append(g);
    }
    if (!library.length) sel.append(new Option('No pieces: open a .mid file', ''));
    if (app.entry) sel.value = app.entry.id;
  }

  function renderMidi() {
    const midi = app.midi;
    const pill = $('midiStatus');
    if (app.midiOff) {
      pill.textContent = 'MIDI off';
      pill.className = 'pill';
      $('deviceSelect').replaceChildren(new Option('MIDI off', ''));
      return;
    }
    const [text, cls] = STATUS_TEXT[midi.status] || [midi.status, 'wait'];
    pill.textContent = midi.status === 'connected' ? `Connected: ${midi.selectedName}` : midi.status === 'disconnected' && midi.preferredName ? `Disconnected: ${midi.preferredName}` : text;
    pill.className = 'pill ' + cls;
    $('retryBtn').hidden = midi.status === 'connected';
    const sel = $('deviceSelect');
    const inputs = midi.inputs.filter((i) => i.state === 'connected');
    sel.innerHTML = '';
    if (!inputs.length) sel.append(new Option('No inputs', ''));
    for (const i of inputs) sel.append(new Option(i.name, i.id));
    if (inputs.length > 1) sel.append(new Option('All inputs', app.MidiInput.ALL));
    if (midi.selectedId) sel.value = midi.selectedId;
    sel.disabled = !inputs.length;
  }

  // ---------- practice controls ----------

  for (const b of document.querySelectorAll('[data-hands]')) b.addEventListener('click', () => app.setHands(b.dataset.hands));
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => app.setMode(b.dataset.mode));
  $('tempo').addEventListener('input', (e) => app.setTempo(Number(e.target.value)));
  $('playBtn').addEventListener('click', () => app.togglePlay());
  $('restartBtn').addEventListener('click', () => app.restart());
  $('backBtn').addEventListener('click', () => app.back());
  $('skipBtn').addEventListener('click', () => app.skip());
  $('metroChk').addEventListener('change', (e) => app.setSetting('metronome', e.target.checked));
  $('lookahead').addEventListener('input', (e) => app.setSetting('lookahead', Number(e.target.value)));
  $('fitChk').addEventListener('change', (e) => app.setSetting('fit', e.target.checked));
  $('strictChk').addEventListener('change', (e) => app.setSetting('strict', e.target.checked));
  $('namesChk').addEventListener('change', (e) => app.setSetting('names', e.target.checked));
  $('sheetChk').addEventListener('change', (e) => app.setSetting('sheet', e.target.checked));

  function sync() {
    const piece = app.piece;
    const engine = app.engine;
    for (const b of document.querySelectorAll('[data-hands]')) b.setAttribute('aria-pressed', String(b.dataset.hands === settings.hands));
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
    $('tempo').value = settings.tempo;
    const bpm = piece ? Math.round((piece.tempoMap.mainBpm(piece.endTick) * settings.tempo) / 100) : null;
    $('tempoLabel').textContent = `${settings.tempo}%` + (bpm ? ` · ${bpm} BPM` : '');
    $('strictChk').checked = settings.strict;
    $('namesChk').checked = settings.names;
    $('fitChk').checked = settings.fit;
    $('metroChk').checked = settings.metronome;
    $('lookahead').value = settings.lookahead;
    $('sheetChk').checked = settings.sheet;
    $('sheetPanel').hidden = !settings.sheet || !app.sheet.available;
    const play = app.isPlay();
    $('playBtn').hidden = !play;
    $('playBtn').textContent = engine && play && !engine.paused ? '❚❚ Pause' : '▶ Start';
    $('backBtn').hidden = play;
    $('skipBtn').hidden = play;
    $('strictLabel').hidden = play;
    $('versionBtn').classList.toggle('new', settings.seenVersion !== app.VERSION);
  }

  // ---------- what to play now ----------

  let lastStatus = '';
  function updateStatus() {
    const { engine, piece, listen } = app;
    if (!engine) return;
    if (listen) {
      const barNo = piece.bars[barIndexAt(piece.bars, Math.max(0, listen.engine.clock))].number;
      const ped = listen.player.sustained;
      const key = 'listen|' + barNo + '|' + ped;
      if (key === lastStatus) return;
      lastStatus = key;
      $('barNow').textContent = barNo;
      const range = listen.from === listen.to ? `bar ${listen.from}` : `bars ${listen.from}–${listen.to}`;
      $('nextNotes').innerHTML = `♪ Listening to ${range}${ped ? ' <span class="ped">Ped.</span>' : ''} <span class="muted">· ${app.sound.target === 'midi' ? 'on your piano' : 'on the speakers'} · Space or Esc to stop</span>`;
      $('progress').textContent = 'then it is your turn';
      return;
    }
    const clock = Math.max(0, engine.clock - app.snapOffset);
    const barNo = piece.bars[barIndexAt(piece.bars, clock)].number;
    let next = '';
    let progress = '';
    if (app.isPlay()) {
      const s = engine.stats;
      if (engine.paused && !engine.done) next = '<span class="muted">Paused · Space to start</span>';
      else if (engine.countingIn) {
        const bar = piece.bars[engine.options.fromBar - 1];
        const left = Math.ceil((engine.rangeStart - engine.clock) / bar.beatTicks);
        next = `<span class="muted">Count-in</span> ${left}`;
      } else {
        const acc = engine.accuracy;
        next = `<span class="good">${s.ontime} on time</span> <span class="muted">·</span> ${s.early} early <span class="muted">·</span> ${s.late} late <span class="muted">·</span> ${s.missed} missed <span class="muted">·</span> <span class="${s.wrong ? 'bad' : ''}">${s.wrong} wrong</span>`;
        if (acc != null) next += ` <span class="muted">·</span> <b>${Math.round(acc * 100)}%</b>`;
      }
      progress = `${s.total} notes in range${settings.loop ? ` · pass ${engine.loopCount + 1}` : ''}`;
      if (app.accomp.sustained) next += ' <span class="ped">Ped.</span>';
    } else {
      const step = engine.step;
      if (step) {
        const parts = [];
        for (const [hand, cls, label] of [[RIGHT, 'r', 'RH'], [LEFT, 'l', 'LH']]) {
          const ps = [...step.handOf].filter(([, h]) => h === hand || h === 'B').map(([p]) => p).sort((a, b) => a - b);
          if (!ps.length) continue;
          const names = ps.map((p) => `<span class="${engine.fresh.has(p) ? 'good' : cls}">${noteName(p, piece.preferFlats)}</span>`).join(' ');
          parts.push(`<span class="muted">${label}</span> ${names}`);
        }
        next = parts.join('<span class="muted"> · </span>');
        if (engine.waiting && engine.wrongHeld.size && settings.strict) next += ' <span class="muted">(release the red key)</span>';
      } else if (engine.steps.length) {
        next = settings.loop ? '<span class="muted">Range done, looping…</span>' : '<span class="muted">Range done</span>';
      }
      if (app.accomp.sustained) next += ' <span class="ped">Ped.</span>';
      const s = engine.stats;
      progress = engine.steps.length
        ? `Note ${Math.min(engine.index + 1, engine.steps.length)} of ${engine.steps.length} · wrong keys ${s.wrong}${s.skipped ? ` · skipped ${s.skipped}` : ''}${settings.loop ? ` · loop ${engine.loopCount + 1}` : ''}`
        : '';
    }
    const key = barNo + '|' + next + '|' + progress;
    if (key === lastStatus) return;
    lastStatus = key;
    $('barNow').textContent = barNo;
    $('nextNotes').innerHTML = next || '&nbsp;';
    $('progress').textContent = progress;
  }

  function showMessage(title, detail = '') {
    const m = $('message');
    m.innerHTML = '';
    m.append(title);
    if (detail) {
      const s = document.createElement('small');
      s.textContent = detail;
      m.append(s);
    }
    m.hidden = false;
  }

  function hideMessage() {
    $('message').hidden = true;
  }

  let toastTimer = null;
  function toast(text, ms = 5000) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms);
  }

  // ---------- bar strip: click a bar to loop it, drag across bars to loop several ----------

  let stripCells = [];
  let stripNow = -1;
  let stripDrag = null;

  function renderStrip() {
    const piece = app.piece;
    if (!piece) return;
    const strip = $('barStrip');
    const n = piece.bars.length;
    if (stripCells.length !== n) {
      stripCells = [];
      for (let b = 1; b <= n; b++) {
        const c = document.createElement('span');
        c.dataset.bar = String(b);
        stripCells.push(c);
      }
      strip.replaceChildren(...stripCells);
      stripNow = -1;
    }
    const hands = app.handsSet();
    const data = app.tracker.data;
    const { from, to } = app.range();
    stripCells.forEach((c, i) => {
      const b = i + 1;
      const sum = barSummary(data, b, hands);
      const step = scoreStep(sum.score);
      const sel = stripDrag && b >= Math.min(stripDrag.from, stripDrag.to) && b <= Math.max(stripDrag.from, stripDrag.to);
      c.className = 'cell ' + (step < 0 ? 'nodata' : 's' + step) + (b >= from && b <= to ? ' inrange' : '') + (b === stripNow ? ' now' : '') + (sel ? ' sel' : '');
      const by = Object.entries(sum.byHand).map(([h, v]) => `${h === 'R' ? 'RH' : 'LH'} ${Math.round(v * 100)}%`).join(', ');
      c.title = step < 0 ? `Bar ${b}: not practised yet` : `Bar ${b}: ${Math.round(sum.score * 100)}% mistakes (${by}), ${sum.passes} pass${sum.passes === 1 ? '' : 'es'}`;
    });
    strip.classList.toggle('dense', n > 120);
    const weak = stripCells.map((c, i) => [i + 1, barScore(data, i + 1, hands)]).filter(([, v]) => v != null && v >= 0.1).sort((x, y) => y[1] - x[1]).slice(0, 8);
    strip.setAttribute('aria-label', weak.length ? `Bars with the most mistakes: ${weak.map(([b, v]) => `bar ${b} ${Math.round(v * 100)}%`).join(', ')}` : 'No bar with many mistakes yet');
  }

  function barCursor(barNo) {
    if (barNo === stripNow || !stripCells.length) return;
    const old = stripCells[stripNow - 1];
    if (old) old.className = old.className.replace(' now', '');
    stripNow = barNo;
    if (stripCells[barNo - 1]) stripCells[barNo - 1].className += ' now';
  }

  function stripBarAt(clientX) {
    const n = app.piece.bars.length;
    const r = $('barStrip').getBoundingClientRect();
    return Math.max(1, Math.min(n, Math.floor(((clientX - r.left) / Math.max(1, r.width)) * n) + 1));
  }

  $('barStrip').addEventListener('pointerdown', (e) => {
    if (!app.piece || e.button > 0) return;
    const b = stripBarAt(e.clientX);
    stripDrag = { from: b, to: b };
    if ($('barStrip').setPointerCapture) $('barStrip').setPointerCapture(e.pointerId);
    renderStrip();
  });
  $('barStrip').addEventListener('pointermove', (e) => {
    if (!stripDrag) return;
    const b = stripBarAt(e.clientX);
    if (b !== stripDrag.to) {
      stripDrag.to = b;
      renderStrip();
    }
  });
  $('barStrip').addEventListener('pointerup', () => {
    if (!stripDrag) return;
    const { from, to } = stripDrag;
    stripDrag = null;
    app.setRange(from, to, true);
  });
  $('barStrip').addEventListener('pointercancel', () => {
    stripDrag = null;
    renderStrip();
  });

  // ---------- on-screen keys: click to test without a piano ----------

  let mouseNote = null;
  const keyAt = (e) => {
    const r = kbCanvas.getBoundingClientRect();
    return app.layout.hit(e.clientX - r.left, e.clientY - r.top - 6, r.height - 6);
  };
  kbCanvas.addEventListener('pointerdown', (e) => {
    const p = keyAt(e);
    if (p == null) return;
    kbCanvas.setPointerCapture(e.pointerId);
    mouseNote = p;
    app.noteOn(p);
  });
  kbCanvas.addEventListener('pointermove', (e) => {
    if (mouseNote == null) return;
    const p = keyAt(e);
    if (p != null && p !== mouseNote) {
      app.noteOff(mouseNote);
      mouseNote = p;
      app.noteOn(p);
    }
  });
  const mouseUp = () => {
    if (mouseNote != null) app.noteOff(mouseNote);
    mouseNote = null;
  };
  kbCanvas.addEventListener('pointerup', mouseUp);
  kbCanvas.addEventListener('pointercancel', mouseUp);

  // ---------- keyboard shortcuts ----------

  window.addEventListener('keydown', (e) => {
    const t = e.target;
    const k = e.key;
    if (shell.current !== 'practice') return;
    if (e.ctrlKey || e.metaKey || e.altKey || t.closest('dialog')) return;
    if (t.matches('input[type="number"], input[type="text"], select, textarea')) return;
    if (t.matches('input[type="range"]') && k.startsWith('Arrow')) return;
    if (k === ' ' && e.repeat) return e.preventDefault(); // holding Space must not toggle over and over
    if (k === ' ' && t.matches('button')) t.blur(); // Space is the transport, not "click the focused button"
    if (k === 'r' || k === 'R') app.restart();
    else if (k === ' ') {
      if (app.listen) app.stopListen(); // Space always stops a Listen
      else if (app.isPlay()) app.togglePlay(); // play-along: start / pause
      else app.startListen(); // wait mode: hear this phrase, then carry on
    }
    else if (k === 'h' || k === 'H') app.toggleListen();
    else if (k === 'Escape' && app.listen) app.stopListen();
    else if (k === 'ArrowLeft') app.back();
    else if (k === 'ArrowRight') app.skip();
    else if (k === '1') app.setHands('R');
    else if (k === '2') app.setHands('L');
    else if (k === '3') app.setHands('RL');
    else if (k === 'w' || k === 'W') app.setMode('wait');
    else if (k === 'p' || k === 'P') app.setMode('play');
    else if (k === 'l' || k === 'L') app.setLoop(!settings.loop);
    else if (k === 'm' || k === 'M') app.setSetting('metronome', !settings.metronome);
    else if (k === '[' || k === '-') app.setTempo(settings.tempo - 5);
    else if (k === ']' || k === '+' || k === '=') app.setTempo(settings.tempo + 5);
    else return;
    e.preventDefault();
  });

  return {
    sync,
    frame: updateStatus,
    libraryChanged: renderLibrary,
    pieceChanged() {
      const e = app.entry;
      $('pieceSelect').value = e.id;
      $('barTotal').textContent = app.piece.bars.length;
      $('pdfBtn').hidden = !e.pdf;
      stripCells = [];
    },
    barsChanged: renderStrip,
    barCursor,
    midiChanged: renderMidi,
    screenShown(name) {
      if (name === 'practice') app.resize(); // the canvases had no size while another screen was showing
    },
    showMessage,
    hideMessage,
    toast,
  };
}

export default { name: 'practice', kind: 'screen', markup, mount };
