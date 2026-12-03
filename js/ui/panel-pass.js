// SPDX-License-Identifier: GPL-3.0-or-later
// Pass summary: how a round of Play in time went, with the one big number, the counts, the timing and
// a next step. A card over Practice that does not stop the music (a non-modal <dialog>).
import { icon } from './icons.js';
import { stepSpeed, speedText, SPEED_MIN, SPEED_MAX } from '../tempo.js';

const $ = (id) => document.getElementById(id);

function markup() {
  return `
  <dialog id="passDialog" class="pp-panel pn-dialog ps-card" aria-labelledby="passScore">
    <div class="pp-panel__head">
      <p id="passMeta" class="pp-group__title ps-meta">Round 1</p>
      <button id="passClose" type="button" class="pp-icon-btn" aria-label="Close">${icon('close')}</button>
    </div>
    <div>
      <h2 id="passScore" class="ps-score">–</h2>
      <p id="passLine" class="ps-line"></p>
    </div>
    <div class="ps-counts">
      <div class="ps-count"><p id="passOnTime" class="ps-count__num">0</p><p class="ps-count__label">on time</p></div>
      <div class="ps-count"><p id="passEarly" class="ps-count__num">0</p><p class="ps-count__label">early</p></div>
      <div class="ps-count"><p id="passLate" class="ps-count__num">0</p><p class="ps-count__label">late</p></div>
      <div class="ps-count"><p id="passMissed" class="ps-count__num">0</p><p class="ps-count__label">missed</p></div>
    </div>
    <div id="passTiming" class="ps-timing">
      <div class="ps-timing__track" aria-hidden="true"><span class="ps-timing__beat"></span><span id="passMark" class="ps-timing__mark"></span></div>
      <div class="ps-timing__labels"><span>early</span><span>on the beat</span><span>late</span></div>
    </div>
    <p id="passWrong" class="ps-wrong" hidden><span class="ps-wrong__dot"></span><span id="passWrongText"></span></p>
    <div class="ps-actions">
      <button id="passTry" type="button" class="pp-btn pp-btn--primary pp-btn--lg" hidden>Try</button>
      <button id="passAgain" type="button" class="pp-btn pp-btn--lg">Again</button>
    </div>
  </dialog>`;
}

/** The summary of a pass in words: "Round 2: 92% · 11 on time, …" (also the card's accessible summary). */
export function passText(s) {
  const pct = s.accuracy == null ? '–' : Math.round(s.accuracy * 100) + '%';
  let tendency = '';
  if (s.meanOffsetMs != null && Math.abs(s.meanOffsetMs) >= 35) {
    tendency = s.meanOffsetMs < 0 ? ` · you tend to rush (${Math.round(-s.meanOffsetMs)} ms early)` : ` · you tend to drag (${Math.round(s.meanOffsetMs)} ms late)`;
  }
  return `Round ${s.loop + 1}: ${pct} · ${s.ontime} on time, ${s.early} early, ${s.late} late, ${s.missed} missed, ${s.wrong} wrong${tendency}`;
}

/** A few plain words about the round. */
function verdict(s) {
  const a = s.accuracy;
  let line = a == null ? 'Play a few notes and you get a score.' : a >= 0.9 ? 'Nice and steady.' : a >= 0.75 ? 'Good. A few notes to tidy up.' : a >= 0.5 ? 'Getting there. A little slower helps.' : 'Slow it down and try again.';
  if (s.meanOffsetMs != null && Math.abs(s.meanOffsetMs) >= 35) line += s.meanOffsetMs < 0 ? ' You rush a little.' : ' You are a little behind the beat.';
  return line;
}

function mount(app) {
  const dialog = $('passDialog');
  let tryTempo = null;
  const close = () => dialog.open && dialog.close();
  const again = () => {
    close();
    if (app.settings.loop) return; // with the bars repeating, the next round is already on its way
    app.restart();
    if (app.isPlay() && app.engine && app.engine.paused) app.togglePlay();
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dialog.open) close();
  });
  $('passClose').addEventListener('click', close);
  $('passAgain').addEventListener('click', again);
  $('passTry').addEventListener('click', () => {
    if (tryTempo != null) app.setTempo(tryTempo);
    again();
  });

  function show(s) {
    const tempo = app.settings.tempo;
    $('passMeta').textContent = `Round ${s.loop + 1} · Play in time · ${speedText(tempo)} speed`;
    $('passScore').textContent = s.accuracy == null ? '–' : Math.round(s.accuracy * 100) + '%';
    $('passScore').setAttribute('aria-label', passText(s));
    $('passLine').textContent = verdict(s);
    $('passOnTime').textContent = s.ontime;
    $('passEarly').textContent = s.early;
    $('passLate').textContent = s.late;
    $('passMissed').textContent = s.missed;
    const off = s.meanOffsetMs;
    $('passTiming').hidden = off == null;
    if (off != null) $('passMark').style.left = `${50 + Math.max(-1, Math.min(1, off / 150)) * 45}%`;
    $('passWrong').hidden = !s.wrong;
    $('passWrongText').textContent = s.wrong === 1 ? '1 wrong key' : `${s.wrong} wrong keys`;
    // a next step: faster when it went well, slower when it did not. Faster stops once at the tempo in the
    // file (100%); past it only when you went past it yourself (a file can be slower than the music).
    const faster = tempo < 100 ? Math.min(100, stepSpeed(tempo, 1)) : tempo > 100 && tempo < SPEED_MAX ? stepSpeed(tempo, 1) : null;
    tryTempo = s.accuracy == null ? null : s.accuracy >= 0.85 ? faster : s.accuracy < 0.6 && tempo > SPEED_MIN ? stepSpeed(tempo, -1) : null;
    $('passTry').hidden = tryTempo == null;
    $('passTry').textContent = tryTempo == null ? 'Try' : `Try ${speedText(tryTempo)}`;
    $('passAgain').textContent = `Again at ${speedText(tempo)}`;
    if (!dialog.open) {
      if (typeof dialog.show === 'function') dialog.show();
      else dialog.open = true;
      // a card, not a stop: give the keys back to the shortcuts (Space pauses, it must not press Close)
      const f = document.activeElement;
      if (f && typeof dialog.contains === 'function' && dialog.contains(f) && f.blur) f.blur();
    }
  }

  return {
    pass: show,
    // the card belongs to Play in time: it goes when you leave it or start Learn
    sync() {
      if (dialog.open && !app.isPlay()) close();
    },
    screenShown(name) {
      if (name !== 'practice') close();
    },
  };
}

export default { name: 'pass', kind: 'dialog', dialog: 'passDialog', markup, mount };
