// SPDX-License-Identifier: GPL-3.0-or-later
// Tempo and metronome: beats a minute (type it, step it or tap it), the speed, the click on every beat and
// the softer clicks in between. In the dock, next to the speed: the click on / off, with a light that blinks
// on every beat, and the BPM, which opens this panel. The math is in js/tempo.js.
import { icon } from './icons.js';
import { bpmAtSpeed, bpmRange, speedText, TapTempo, SPEED_MIN, SPEED_MAX } from '../tempo.js';

const $ = (id) => document.getElementById(id);
const LIGHT_MS = 110; // how long the beat light stays on
const TAP_IDLE_MS = 2500; // after this, the tap button reads "Tap the beat here" again

function markup() {
  return `
  <dialog id="tempoDialog" class="pp-panel pn-dialog" aria-labelledby="tempoTitle">
    <div class="pp-panel__head">
      <h2 id="tempoTitle" class="pp-panel__title">Tempo</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <div class="tp-big" role="group" aria-label="Beats a minute">
      <button id="bpmDown" type="button" class="pp-icon-btn" aria-label="One beat a minute slower" title="One beat a minute slower">${icon('slower')}</button>
      <div class="tp-big__value">
        <input id="bpmInput" class="tp-big__num" type="number" inputmode="numeric" min="1" step="1" aria-label="Beats a minute">
        <span class="tp-big__unit">beats a minute</span>
      </div>
      <button id="bpmUp" type="button" class="pp-icon-btn" aria-label="One beat a minute faster" title="One beat a minute faster">${icon('faster')}</button>
    </div>
    <p id="tpBeat" class="pp-panel__note tp-center"></p>
    <button id="tapBtn" type="button" class="pp-btn pp-btn--outline tp-tap">Tap the beat here</button>
    <div class="pp-group">
      <div class="pp-row">
        <span>Speed<span id="tpSpeedSub" class="pp-row__sub"></span></span>
        <div class="pp-stepper" role="group" aria-label="Speed">
          <button id="tpSlower" type="button" class="pp-icon-btn" aria-label="Slower">${icon('slower')}</button>
          <span id="tpSpeed" class="pp-stepper__num tp-speed">100%</span>
          <button id="tpFaster" type="button" class="pp-icon-btn" aria-label="Faster">${icon('faster')}</button>
        </div>
      </div>
      <div class="pp-row">
        <label id="tpMetroText" for="tpMetroChk">Click on every beat<span class="pp-row__sub">When the music plays in time, and when you listen (M)</span></label>
        <button id="tpMetroChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="tpMetroText"></button>
      </div>
      <div class="pp-row">
        <label id="tpSubText" for="tpSubChk"><span id="tpSubTitle">The notes in between too</span><span class="pp-row__sub">Softer clicks between the beats</span></label>
        <button id="tpSubChk" type="button" class="pp-switch" role="switch" aria-checked="false" aria-labelledby="tpSubText"></button>
      </div>
    </div>
    <p id="tpChanges" class="pp-panel__note" hidden></p>
  </dialog>`;
}

/** In the dock, next to the speed: the click on / off (with the beat light) and the BPM. */
function slots() {
  return {
    'slot-tempo': `
      <div class="tp-dock" role="group" aria-label="Metronome">
        <button id="metroBtn" type="button" class="pp-icon-btn tp-metro" aria-pressed="false" aria-label="Click on every beat" title="Click on every beat (M)">${icon('metronome')}<span id="beatLight" class="tp-light" aria-hidden="true"></span></button>
        <button id="bpmBtn" type="button" class="tp-bpm" title="Tempo: beats a minute, tap the beat"><span id="bpmLabel" class="pp-stepper__num">–</span><span class="pp-stepper__unit">bpm</span></button>
      </div>`,
  };
}

function mount(app, shell) {
  const s = app.settings;
  const taps = new TapTempo();
  let tapTimer = null;
  let lit = '';

  const ref = () => app.tempoRef();
  const bpmNow = () => {
    const r = ref();
    return r ? Math.round(bpmAtSpeed(r, s.tempo)) : null;
  };

  $('bpmBtn').addEventListener('click', () => shell.open('tempo'));
  $('metroBtn').addEventListener('click', () => app.setSetting('metronome', !s.metronome));
  $('tpMetroChk').addEventListener('click', () => app.setSetting('metronome', !s.metronome));
  $('tpSubChk').addEventListener('click', () => app.setSetting('metroSub', !s.metroSub));
  $('tpSlower').addEventListener('click', () => app.stepTempo(-1));
  $('tpFaster').addEventListener('click', () => app.stepTempo(1));
  $('bpmDown').addEventListener('click', () => bpmNow() && app.setBpm(bpmNow() - 1));
  $('bpmUp').addEventListener('click', () => bpmNow() && app.setBpm(bpmNow() + 1));
  $('bpmInput').addEventListener('change', (e) => {
    const v = Math.round(Number(e.target.value));
    if (v > 0) app.setBpm(v);
    sync();
    e.target.value = String(bpmNow() ?? ''); // what it became (a BPM out of reach stops at 30% or 300%)
  });

  // tap tempo: on the press, not the release, so the gaps are the gaps of your taps
  const tap = (ms) => {
    const bpm = taps.tap(ms);
    const btn = $('tapBtn');
    btn.classList.remove('tp-tap--hit');
    void btn.offsetWidth; // restart the flash
    btn.classList.add('tp-tap--hit');
    if (bpm) app.setBpm(Math.round(bpm));
    btn.textContent = bpm ? `${bpmNow()} beats a minute. Keep tapping` : 'Tap again, on the beat';
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => {
      taps.reset();
      btn.textContent = 'Tap the beat here';
    }, TAP_IDLE_MS);
  };
  $('tapBtn').addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    tap(e.timeStamp || performance.now());
  });
  $('tapBtn').addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      tap(e.timeStamp || performance.now());
    }
  });

  function sync() {
    const r = ref();
    const on = !!s.metronome;
    $('metroBtn').setAttribute('aria-pressed', String(on));
    $('tpMetroChk').setAttribute('aria-checked', String(on));
    $('tpSubChk').setAttribute('aria-checked', String(!!s.metroSub));
    $('tpSpeed').textContent = speedText(s.tempo);
    $('tpSlower').disabled = s.tempo <= SPEED_MIN;
    $('tpFaster').disabled = s.tempo >= SPEED_MAX;
    if (!r) {
      $('bpmLabel').textContent = '–';
      $('bpmBtn').disabled = true;
      return;
    }
    const bpm = bpmNow();
    const range = bpmRange(r);
    const b = r.beat;
    $('bpmBtn').disabled = false;
    $('bpmLabel').textContent = String(bpm);
    $('bpmBtn').title = `${bpm} beats a minute, counting ${b.name}s. Tempo: type it, tap it`;
    const input = $('bpmInput');
    if (document.activeElement !== input) input.value = String(bpm);
    input.min = String(range.min);
    input.max = String(range.max);
    $('bpmDown').disabled = bpm <= range.min;
    $('bpmUp').disabled = bpm >= range.max;

    // what a beat is here; in compound time and in 2/2, the notes in between as well (the score may count those)
    const sym = b.symbol ? ` (${b.symbol})` : '';
    let beatText = `One beat is a ${b.name}${sym}, ${b.perBar} in a bar of ${b.numerator}/${b.denominator}.`;
    if (b.compound || b.unit === 2) beatText += ` That is ${Math.round(bpmAtSpeed(r, s.tempo) * b.sub)} ${b.subName}s a minute.`;
    $('tpBeat').textContent = beatText;
    $('tpSubTitle').textContent = `The ${b.subName}s in between too`;
    $('tpSpeedSub').textContent = `100% is the tempo in the file: ${Math.round(r.beatBpm)}`;

    // tempo changes inside these bars: the BPM is their middle tempo, and the click follows the changes
    const changes = $('tpChanges');
    changes.hidden = !r.varies;
    if (r.varies) {
      const lo = Math.round(bpmAtSpeed({ beatBpm: r.minBpm }, s.tempo));
      const hi = Math.round(bpmAtSpeed({ beatBpm: r.maxBpm }, s.tempo));
      changes.textContent = `The tempo changes in these bars, from ${lo} to ${hi} at this speed. ${bpm} is their middle tempo. The speed keeps the changes, and the click follows them.`;
    }
  }

  /** The beat light in the dock: on for a moment at every click you hear (beat 1 in blue). */
  function frame(now) {
    const c = app.lastClick(now);
    const next = c && now - c.at < LIGHT_MS ? (c.level >= 2 ? 'one' : c.level === 1 ? 'beat' : 'sub') : '';
    if (next === lit) return;
    lit = next;
    $('beatLight').dataset.lit = lit;
  }

  return { sync, frame, opened: sync };
}

export default { name: 'tempo', kind: 'dialog', dialog: 'tempoDialog', markup, slots, mount };
