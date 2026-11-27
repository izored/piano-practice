// SPDX-License-Identifier: GPL-3.0-or-later
// Record yourself: record what you play (notes and pedal), play it back, save it as MIDI, and save
// the bars you are practising as MIDI. Opened from Record in the Practice top bar.
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const SAVE = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7 10.5l5 5 5-5"/><path d="M5 20h14"/></svg>';
const clock = (sec) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

function markup() {
  return `
  <dialog id="recordDialog" class="pp-panel pn-dialog" aria-labelledby="recordTitle">
    <div class="pp-panel__head">
      <h2 id="recordTitle" class="pp-panel__title">Record yourself</h2>
      <form method="dialog"><button class="pp-icon-btn" value="close" aria-label="Close">${icon('close')}</button></form>
    </div>
    <div class="rc-start">
      <button id="recBtn" type="button" class="rc-big" aria-label="Start recording"><span class="rc-big__mark"></span></button>
      <p id="recText" class="rc-start__title">Start recording</p>
      <p class="rc-start__sub">Your notes and your pedal. In Play in time, the count-in too, so the bars line up later.</p>
    </div>
    <div class="rc-sep"></div>
    <div class="pp-group rc-take">
      <div>
        <p class="rc-take__title">Your take</p>
        <p id="takeInfo" class="rc-take__sub">Nothing recorded yet.</p>
      </div>
      <div class="rc-take__buttons">
        <button id="playTakeBtn" type="button" class="pp-btn rc-white" disabled>${icon('play', { size: 18 })}<span id="playTakeText">Play it back</span></button>
        <button id="saveTakeBtn" type="button" class="pp-btn rc-white" disabled>${SAVE}Save as MIDI</button>
      </div>
    </div>
    <div class="rc-bars">
      <div>
        <p id="exportBarsTitle" class="rc-take__title">Save these bars</p>
        <p class="rc-take__sub">Both hands, pedal included, as MIDI</p>
      </div>
      <button id="exportBarsBtn" type="button" class="pp-icon-btn" aria-label="Save these bars as MIDI">${SAVE}</button>
    </div>
  </dialog>`;
}

/** The Record button in the Practice top bar; it shows the time while recording. */
function slots() {
  return { 'slot-record': `<button id="recordOpen" type="button" class="pp-btn pr-rec" title="Record yourself"><span class="pr-rec__dot"></span><span id="recordOpenText">Record</span></button>` };
}

function mount(app, shell) {
  const dialog = $('recordDialog');
  let shown = -1;
  let took = 0; // when the last take finished

  $('recordOpen').addEventListener('click', () => shell.open('record'));
  $('recBtn').addEventListener('click', () => {
    const starting = !app.recording;
    if (!starting) took = Date.now();
    app.toggleRecord();
    if (starting && app.recording && dialog.open) dialog.close(); // play: the music and the shortcuts are there
  });
  $('playTakeBtn').addEventListener('click', () => app.toggleTake());
  $('saveTakeBtn').addEventListener('click', () => app.saveTake());
  $('exportBarsBtn').addEventListener('click', () => app.saveBars());

  return {
    sync() {
      const rec = !!app.recording;
      const { from, to } = app.range();
      const bars = from === to ? `bar ${from}` : `bars ${from}–${to}`;
      $('playTakeBtn').disabled = !app.take;
      $('saveTakeBtn').disabled = !app.take;
      $('playTakeText').textContent = app.takePlay ? 'Stop' : 'Play it back';
      $('takeInfo').textContent = app.take ? `Ready to play back or save${took ? ' · recorded ' + (Date.now() - took < 60000 ? 'just now' : 'earlier') : ''}` : 'Nothing recorded yet.';
      $('exportBarsTitle').textContent = `Save ${bars}`;
      $('exportBarsBtn').setAttribute('aria-label', `Save ${bars} as MIDI`);
      $('recBtn').classList.toggle('on', rec);
      $('recordOpen').classList.toggle('on', rec);
      if (!rec) {
        $('recText').textContent = 'Start recording';
        $('recBtn').setAttribute('aria-label', 'Start recording');
        $('recordOpenText').textContent = 'Record';
        shown = -1;
      }
    },
    recordTick(now) {
      const r = app.recording;
      const sec = r.zeroMs == null ? 0 : Math.max(0, Math.floor((now - r.zeroMs) / 1000));
      if (sec === shown) return;
      shown = sec;
      $('recText').textContent = `Stop recording · ${clock(sec)}`;
      $('recBtn').setAttribute('aria-label', 'Stop recording');
      $('recordOpenText').textContent = `Recording ${clock(sec)}`;
    },
  };
}

export default { name: 'record', kind: 'dialog', dialog: 'recordDialog', markup, slots, mount };
