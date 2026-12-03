// SPDX-License-Identifier: GPL-3.0-or-later
// Practice screen (Music Stand): the top bar (Home, the mode, the piano status, Sound, Record, Settings),
// the piece title with Listen first and the view switch, the sheet music or the falling notes, what to play
// now, the bar strip, the dock (Hands, start again, play, skip, speed, metronome and BPM, bars) and the keyboard, plus the
// keyboard shortcuts. The panels put their buttons in the slots left here (<div class="slot" id="slot-…">).
import { noteName, barIndexAt, RIGHT, LEFT } from '../piece.js';
import { barSummary, barScore, scoreStep } from '../stats.js';
import { setCanvasColors } from '../keyboard.js';
import { setSheetColors } from '../notation-view.js';
import { STATUS_TEXT } from './connect.js';
import { icon } from './icons.js';
import { tokenColor, onThemeChange } from './theme.js';
import { bpmAtSpeed, speedText, SPEED_MIN, SPEED_MAX } from '../tempo.js';

const $ = (id) => document.getElementById(id);
const SOURCE = { mine: 'From your my-pieces folder', folder: 'Demo piece', imported: 'Opened in this browser', session: 'Opened for this session' };
const PEDAL = { file: 'Pedal: as written', auto: 'Pedal: suggested', off: 'Pedal: none' };

function markup(app) {
  return `
  <header class="pr-top">
    <button id="homeBtn" type="button" class="pr-home" title="Your pieces">${icon('back-to')}Home</button>
    <div class="pp-seg pr-mode" role="group" aria-label="Practice mode">
      <button type="button" class="pp-seg__opt" data-mode="wait" title="The music waits for you at every note (W)">Learn</button>
      <button type="button" class="pp-seg__opt" data-mode="play" title="The music keeps going and listens to your timing (P)">Play in time</button>
    </div>
    <div class="pr-top__end">
      <button id="helpBtn" type="button" class="pp-chip pr-chip pp-chip--looking" title="Piano not showing up? Click for help."><span class="pp-chip__dot"></span><span id="midiStatus" role="status">Looking for your piano</span></button>
      <button id="retryBtn" type="button" class="pp-btn pp-btn--outline" hidden>Look again</button>
      <div class="slot" id="slot-sound"></div>
      <div class="slot" id="slot-record"></div>
      <button id="settingsBtn" type="button" class="pp-icon-btn st-news-dot" aria-label="Settings, the Guide and What's new" title="Settings, Guide, What's new">${icon('settings')}</button>
    </div>
  </header>

  <div id="practiceMain" class="pr-main pr-main--fill">
    <div class="pr-head">
      <div class="pr-title">
        <p class="pr-eyebrow" aria-live="off">Bar <span id="barNow">–</span> of <span id="barTotal">–</span></p>
        <h1 id="pieceTitle" class="pr-name">Piano Practice</h1>
        <p id="pieceSource" class="pr-sub"></p>
      </div>
      <div class="pr-head__end">
        <button id="pdfBtn" type="button" class="pp-btn pp-btn--outline" title="Open the original sheet music (PDF) at the page of this bar" hidden>${icon('open')}PDF</button>
        <div class="pp-seg" role="group" aria-label="What to show">
          <button id="viewSheet" type="button" class="pp-seg__opt" aria-pressed="true">Sheet music</button>
          <button id="viewNotes" type="button" class="pp-seg__opt" aria-pressed="false">Falling notes</button>
        </div>
        <div class="slot" id="slot-listen"></div>
      </div>
    </div>

    <section id="sheetPanel" class="pr-sheet" aria-label="Sheet music">
      <canvas id="sheet"></canvas>
    </section>

    <div class="pr-instr" aria-live="polite">
      <p id="nextNotes" class="pr-next">Loading…</p>
      <p id="progress" class="pr-progress"></p>
      <button id="pedalChip" type="button" class="pr-pedal" hidden><span class="pr-pedal__mark"></span><span id="pedalText">Pedal</span></button>
    </div>

    <div class="pr-strip">
      <span class="pr-strip__label">Bars</span>
      <div id="barStrip" class="bar-strip" role="img" aria-label="Practice stats per bar" title="Click a bar to repeat it, drag across bars to repeat several"></div>
      <span id="rangeText" class="pr-strip__range"></span>
    </div>
  </div>

  <div class="pr-dockrow">
    <div class="pp-dock" role="toolbar" aria-label="Practice controls">
      <div class="pp-seg pp-seg--ink" role="group" aria-label="Hands">
        <button type="button" class="pp-seg__opt" data-hands="L" title="Left hand (2)"><span class="pp-hand pp-hand--left"></span>Left</button>
        <button type="button" class="pp-seg__opt" data-hands="RL" title="Both hands (3)">Both</button>
        <button type="button" class="pp-seg__opt" data-hands="R" title="Right hand (1)"><span class="pp-hand pp-hand--right"></span>Right</button>
      </div>
      <span class="pp-dock__sep" aria-hidden="true"></span>
      <button id="restartBtn" type="button" class="pp-icon-btn pp-icon-btn--ghost" aria-label="Start again" title="Start again (R)">${icon('start-again')}</button>
      <button id="backBtn" type="button" class="pp-icon-btn pp-icon-btn--ghost" aria-label="Back one note" title="Back one note (←)">${icon('back-note')}</button>
      <button id="playBtn" type="button" class="pp-play" aria-label="Start" title="Start or pause (Space)">${icon('play')}</button>
      <button id="skipBtn" type="button" class="pp-icon-btn pp-icon-btn--ghost" aria-label="Skip this note" title="Skip this note (→)">${icon('skip-note')}</button>
      <button id="echoToggle" type="button" class="pp-btn pr-echo" aria-pressed="false" title="Play it for me before each round: the app plays the bars, then it is your turn" hidden>${icon('listen')}Hear it first</button>
      <span class="pp-dock__sep" aria-hidden="true"></span>
      <div class="pp-stepper" role="group" aria-label="Speed">
        <button id="slowerBtn" type="button" class="pp-icon-btn" aria-label="Slower" title="Slower ([)">${icon('slower')}</button>
        <div class="pp-stepper__value" id="tempoValue"><span id="tempoLabel" class="pp-stepper__num">60%</span><span class="pp-stepper__unit">speed</span></div>
        <button id="fasterBtn" type="button" class="pp-icon-btn" aria-label="Faster" title="Faster (])">${icon('faster')}</button>
      </div>
      <div class="slot" id="slot-tempo"></div>
      <span class="pp-dock__sep" aria-hidden="true"></span>
      <div class="slot" id="slot-bars"></div>
    </div>
  </div>

  <section id="stage" class="pr-stage" aria-label="Falling notes" hidden>
    <canvas id="waterfall"></canvas>
  </section>

  <footer class="pr-keys">
    <canvas id="keyboard" title="Click the keys to try it without a piano"></canvas>
  </footer>

`;
}

function mount(app, shell) {
  const { settings } = app;
  const kbCanvas = $('keyboard');

  // ---------- colours of the canvases follow the Look ----------

  const paint = () => {
    setCanvasColors(tokenColor);
    setSheetColors(tokenColor);
    if (app.sheet) app.sheet.key = null; // redraw the sheet in the new colours
  };
  paint();
  onThemeChange(paint);

  // the canvases change size with the view switch and the rows that wrap, not only with the window
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => app.resize());
    for (const el of [$('sheetPanel'), $('stage'), kbCanvas]) if (el) ro.observe(el);
  }

  // ---------- top bar ----------

  $('homeBtn').addEventListener('click', () => app.show('home'));
  $('pdfBtn').addEventListener('click', () => app.openPdf());
  $('retryBtn').addEventListener('click', () => app.midi.retry());
  $('helpBtn').addEventListener('click', () => app.open('help'));
  $('settingsBtn').addEventListener('click', () => app.open('settings'));
  $('pedalChip').addEventListener('click', () => app.open('sound'));

  function renderMidi() {
    const midi = app.midi;
    const chip = $('helpBtn');
    let text;
    let tone;
    if (app.midiOff) (text = 'No piano'), (tone = 'off');
    else if (midi.status === 'connected') (text = 'Piano connected'), (tone = 'on');
    else if (midi.status === 'idle' || midi.status === 'requesting') (text = 'Looking for your piano'), (tone = 'looking');
    else (text = 'No piano'), (tone = 'off');
    $('midiStatus').textContent = text;
    chip.className = 'pp-chip pr-chip' + (tone === 'on' ? '' : ' pp-chip--' + tone);
    const detail = app.midiOff ? 'Started without a piano' : midi.status === 'connected' ? `Connected: ${midi.selectedName}` : (STATUS_TEXT[midi.status] || [midi.status])[0];
    chip.title = `${detail}. Click if your piano is not showing up.`;
    $('retryBtn').hidden = app.midiOff || tone !== 'off';
  }

  // ---------- practice controls ----------

  for (const b of document.querySelectorAll('[data-hands]')) b.addEventListener('click', () => app.setHands(b.dataset.hands));
  for (const b of document.querySelectorAll('[data-mode]')) b.addEventListener('click', () => app.setMode(b.dataset.mode));
  $('slowerBtn').addEventListener('click', () => app.stepTempo(-1));
  $('fasterBtn').addEventListener('click', () => app.stepTempo(1));
  // the big button does what Space does: Play in time starts / pauses; Learn plays this phrase for you
  const transport = () => {
    if (app.listen) app.listen.paused ? app.resumeListen() : app.pauseListen(); // H or Esc stops it
    else if (app.isPlay()) app.togglePlay();
    else app.startListen('rest'); // Learn: play from here to the end of the bars you chose
  };
  $('playBtn').addEventListener('click', transport);
  $('restartBtn').addEventListener('click', () => app.restart());
  $('backBtn').addEventListener('click', () => app.back());
  $('skipBtn').addEventListener('click', () => app.skip());
  $('echoToggle').addEventListener('click', () => app.setSetting('echo', !settings.echo));
  $('viewSheet').addEventListener('click', () => app.setSetting('sheet', true));
  $('viewNotes').addEventListener('click', () => app.setSetting('sheet', false));

  let playIcon = '';
  function sync() {
    const piece = app.piece;
    const engine = app.engine;
    for (const b of document.querySelectorAll('[data-hands]')) b.setAttribute('aria-pressed', String(b.dataset.hands === settings.hands));
    for (const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === settings.mode));
    const ref = app.tempoRef();
    const bpm = ref ? Math.round(bpmAtSpeed(ref, settings.tempo)) : null;
    $('tempoLabel').textContent = speedText(settings.tempo);
    $('tempoValue').title = bpm ? `${bpm} beats a minute. 100% is the tempo in the file` : '';
    $('slowerBtn').disabled = settings.tempo <= SPEED_MIN;
    $('fasterBtn').disabled = settings.tempo >= SPEED_MAX;

    // one view at a time: the sheet music, or the falling notes when there is no sheet
    const canSheet = app.sheet.available;
    const sheetView = settings.sheet && canSheet;
    $('sheetPanel').hidden = !sheetView;
    $('stage').hidden = sheetView;
    $('viewSheet').setAttribute('aria-pressed', String(sheetView));
    $('viewNotes').setAttribute('aria-pressed', String(!sheetView));
    $('viewSheet').disabled = !canSheet;
    $('practiceMain').classList.toggle('pr-main--fill', sheetView);

    const play = app.isPlay();
    const running = !!engine && play && !engine.paused;
    const listening = !!app.listen && !app.listen.paused;
    const label = app.listen ? (listening ? 'Pause' : 'Carry on listening') : play ? (running ? 'Pause' : 'Start') : 'Play from here';
    $('playBtn').setAttribute('aria-label', label);
    $('playBtn').title = (play ? label : 'Play the bars you chose from here, then it is your turn') + ' (Space)';
    const want = running || listening ? 'pause' : 'play';
    if (want !== playIcon) $('playBtn').innerHTML = icon(want);
    playIcon = want;
    $('backBtn').hidden = play;
    $('skipBtn').hidden = play;
    $('echoToggle').hidden = !play; // Play in time: hear the bars before each round, right here
    $('echoToggle').setAttribute('aria-pressed', String(!!settings.echo));

    if (piece) {
      const { from, to } = app.range();
      const bars = from === to ? `bar ${from}` : `bars ${from} to ${to}`;
      $('rangeText').textContent = from === 1 && to === piece.bars.length && !settings.loop ? 'The whole piece' : settings.loop ? `Repeating ${bars}` : `Playing ${bars} once`;
      const mode = app.pedalMode();
      $('pedalChip').hidden = mode === 'off' && !app.hasWrittenPedal();
      $('pedalText').textContent = PEDAL[mode] || PEDAL.off;
      $('pedalChip').dataset.pedal = mode;
    }
  }

  // ---------- what to play now ----------

  let lastStatus = '';
  const mark = (cls) => `<span class="pr-dot pr-dot--${cls}" aria-hidden="true"></span>`;
  const ped = '<span class="ped" title="The sustain pedal is down">Ped.</span>';
  function updateStatus() {
    const { engine, piece, listen } = app;
    if (!engine) return;
    if (listen) {
      const barNo = piece.bars[barIndexAt(piece.bars, Math.max(0, listen.engine.clock))].number;
      const down = listen.player.sustained;
      const again = !!listen.engine.options.loop; // a Listen you started, with Repeat on
      const key = 'listen|' + barNo + '|' + down + '|' + listen.paused + '|' + again + '|' + listen.from;
      if (key === lastStatus) return;
      lastStatus = key;
      $('barNow').textContent = barNo;
      const range = listen.from === listen.to ? `bar ${listen.from}` : `bars ${listen.from}–${listen.to}`;
      if (listen.paused) {
        $('nextNotes').innerHTML = `Listening paused at bar ${barNo} <span class="muted">· play or Space carries on from here</span>`;
        $('progress').textContent = 'Esc stops listening.';
        return;
      }
      $('nextNotes').innerHTML = `Listening to ${range}${again ? ' on repeat' : ''}${down ? ' ' + ped : ''} <span class="muted">· ${app.sound.target === 'midi' ? 'on your piano' : 'on the speakers'}</span>`;
      $('progress').textContent = again ? 'It plays again and again until you stop it. Space pauses, Esc stops.' : 'Then it is your turn. Space pauses, Esc stops.';
      return;
    }
    const clock = Math.max(0, engine.clock - app.snapOffset);
    const barNo = piece.bars[barIndexAt(piece.bars, clock)].number;
    let next = '';
    let progress = '';
    if (app.isPlay()) {
      const s = engine.stats;
      if (engine.paused && !engine.done) next = '<span class="muted">Press play or Space to start</span>';
      else if (engine.countingIn) {
        const bar = piece.bars[engine.options.fromBar - 1];
        const left = Math.ceil((engine.rangeStart - engine.clock) / bar.beatTicks);
        next = `Get ready… <b>${left}</b>`;
      } else {
        const acc = engine.accuracy;
        next = `<b>${s.ontime}</b> on time <span class="muted">·</span> ${s.early} early <span class="muted">·</span> ${s.late} late <span class="muted">·</span> ${s.missed} missed <span class="muted">·</span> ${s.wrong} wrong`;
        if (acc != null) next += ` <span class="muted">·</span> <b>${Math.round(acc * 100)}%</b>`;
      }
      progress = `${s.total} notes in these bars${settings.loop ? ` · round ${engine.loopCount + 1}` : ''}`;
      if (app.accomp.sustained) next += ' ' + ped;
    } else {
      const step = engine.step;
      if (step) {
        const parts = [];
        for (const [hand, cls, label] of [[RIGHT, 'right', 'right hand'], [LEFT, 'left', 'left hand']]) {
          const ps = [...step.handOf].filter(([, h]) => h === hand || h === 'B').map(([p]) => p).sort((a, b) => a - b);
          if (!ps.length) continue;
          const names = ps.map((p) => `<b class="${engine.fresh.has(p) ? 'good' : ''}">${noteName(p, piece.preferFlats).replace(/-?\d+$/, '')}</b>`).join(' ');
          parts.push(`${names} with your ${mark(cls)}${label}`);
        }
        next = parts.length ? 'Play ' + parts.join(' and ') : '';
        if (engine.waiting && engine.wrongHeld.size && settings.strict) next += ' <span class="muted">(let go of the red key)</span>';
      } else if (engine.steps.length) {
        next = settings.loop ? '<span class="muted">Well done. Once more from the start…</span>' : '<span class="muted">You reached the end of these bars</span>';
      }
      if (app.accomp.sustained) next += ' ' + ped;
      const s = engine.stats;
      progress = engine.steps.length
        ? `Note ${Math.min(engine.index + 1, engine.steps.length)} of ${engine.steps.length} · ${s.wrong} wrong ${s.wrong === 1 ? 'key' : 'keys'}${s.skipped ? ` · ${s.skipped} skipped` : ''}${settings.loop ? ` · round ${engine.loopCount + 1}` : ''}`
        : '';
    }
    const key = barNo + '|' + next + '|' + progress;
    if (key === lastStatus) return;
    lastStatus = key;
    $('barNow').textContent = barNo;
    $('nextNotes').innerHTML = next || '&nbsp;';
    $('progress').textContent = progress;
  }

  // A message about practising ("Press Space", "End of these bars") shows on Practice only and waits there;
  // one about what you just did (a file that would not open) shows on any screen: { everywhere: true }.
  let pending = false; // a Practice message kept for when Practice shows again
  function showMessage(title, detail = '', { everywhere = false } = {}) {
    const m = $('message');
    m.innerHTML = '';
    m.append(title);
    if (detail) {
      const s = document.createElement('small');
      s.textContent = detail;
      m.append(s);
    }
    m.dataset.everywhere = String(everywhere);
    const here = everywhere || !shell.current || shell.current === 'practice';
    m.hidden = !here;
    pending = !here;
  }

  function hideMessage() {
    $('message').hidden = true;
    pending = false;
  }
  $('message').addEventListener('click', hideMessage); // a message can always be put away

  let toastTimer = null;
  function toast(text, ms = 5000) {
    const t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), ms);
  }

  // ---------- bar strip: click a bar to repeat it, drag across bars to repeat several ----------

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
      const by = Object.entries(sum.byHand).map(([h, v]) => `${h === 'R' ? 'right hand' : 'left hand'} ${Math.round(v * 100)}%`).join(', ');
      c.title = step < 0 ? `Bar ${b}: not practised yet` : `Bar ${b}: ${Math.round(sum.score * 100)}% slips (${by}), ${sum.passes} ${sum.passes === 1 ? 'round' : 'rounds'}`;
    });
    strip.classList.toggle('dense', n > 120);
    const weak = stripCells.map((c, i) => [i + 1, barScore(data, i + 1, hands)]).filter(([, v]) => v != null && v >= 0.1).sort((x, y) => y[1] - x[1]).slice(0, 8);
    strip.setAttribute('aria-label', weak.length ? `Bars with the most slips: ${weak.map(([b, v]) => `bar ${b} ${Math.round(v * 100)}%`).join(', ')}` : 'No bar with many slips yet');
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
    else if (k === ' ') transport(); // stops a Listen; Play in time: start / pause; Learn: hear this phrase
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
    else if (k === '[' || k === '-') app.stepTempo(-1);
    else if (k === ']' || k === '+' || k === '=') app.stepTempo(1);
    else return;
    e.preventDefault();
  });

  return {
    sync,
    frame: updateStatus,
    pieceChanged() {
      const e = app.entry;
      $('pieceTitle').textContent = e.title || e.name;
      $('pieceSource').textContent = [e.by, SOURCE[e.source]].filter(Boolean).join(' · ');
      $('barTotal').textContent = app.piece.bars.length;
      $('pdfBtn').hidden = !e.pdf;
      stripCells = [];
    },
    barsChanged: renderStrip,
    barCursor,
    midiChanged: renderMidi,
    screenShown(name) {
      if (name === 'practice') {
        if (pending) ($('message').hidden = false), (pending = false);
        return app.resize(); // the canvases had no size while another screen was showing
      }
      const m = $('message');
      if (!m.hidden && m.dataset.everywhere !== 'true') (m.hidden = true), (pending = true);
      // leaving Practice: nothing keeps playing behind Home or Help (Space would not reach it there)
      if (app.listen) app.stopListen();
      if (app.isPlay() && app.engine && !app.engine.paused) app.togglePlay();
    },
    showMessage,
    hideMessage,
    toast,
  };
}

export default { name: 'practice', kind: 'screen', markup, mount };
