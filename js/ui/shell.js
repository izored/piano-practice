// SPDX-License-Identifier: GPL-3.0-or-later
// The shell: puts each UI module's markup in the page, wires it, shows one screen at a time and
// opens panels as <dialog>. js/app.js owns the state and the engines and passes them in as `app`.
//
// A UI module is a plain object:
//   export default {
//     name: 'practice',
//     kind: 'screen' | 'dialog' | 'slots',
//     markup(app),        // 'screen' / 'dialog': an HTML string. 'slots': { slotId: html } to fill
//                         // <div class="slot" id="slotId"> placeholders another module's markup left
//     dialog: 'helpDialog', // 'dialog': the id of the <dialog> it opens
//     slots(app),         // optional, for 'screen' / 'dialog': { slotId: html } to fill as well
//                         // (e.g. the button that opens the dialog, in the Practice top bar)
//     mount(app, shell),  // wires listeners; returns its API: hooks the app calls (below) and functions
//   };
//
// Hooks the shell broadcasts with shell.call(hook, ...args); a module implements only those it needs:
//   sync()               settings or state changed: bring the controls up to date
//   frame(now)           every animation frame
//   libraryChanged()     the piece list changed       pieceChanged()   another piece is open
//   barsChanged()        stats or bar range changed   barCursor(bar)   the bar being played
//   midiChanged()        MIDI status or devices       midiMessage()    a message came from the piano
//   outputsChanged()     the sound outputs changed    pass(summary)    a play-along pass ended
//   recordTick(now)      while recording              screenShown(name)
//   opened() / closed()  this module's dialog opened / closed (called on that module only)

const $ = (id) => document.getElementById(id);

/**
 * A click outside a panel closes it (on the dimmed page around a modal one, anywhere else for a card).
 * Only when the press started outside too, so dragging a slider out of the panel does not close it.
 */
function lightDismiss(d) {
  const outside = (e) => {
    const r = d.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let downOutside = false;
  document.addEventListener('pointerdown', (e) => {
    downOutside = d.open && (e.target === d || !(d.contains && d.contains(e.target))) && outside(e);
  }, true);
  document.addEventListener('click', (e) => {
    const close = downOutside && d.open && outside(e);
    downOutside = false;
    if (!close) return;
    d.close();
    // a modal panel swallows this click on the dimmed page; a card lets it through to what was clicked
  }, true);
}

export class Shell {
  constructor(modules) {
    this.modules = modules;
    this.ui = {}; // name -> the API its mount() returned
    this.sections = {}; // screen name -> <section>
    this.current = null;
  }

  /** Phase 1: put every module's markup in the page (screens first, then slots, then dialogs). */
  render(app) {
    const root = $('app');
    const panels = $('panels');
    const order = ['screen', 'slots', 'dialog'];
    for (const kind of order) {
      for (const m of this.modules) {
        if (kind === 'slots' && m.kind !== 'slots' && m.slots) {
          // a screen or dialog module that also puts a control elsewhere (e.g. the button that opens it)
          for (const [slot, part] of Object.entries(m.slots(app))) {
            const el = $(slot);
            if (el) el.innerHTML = part;
          }
        }
        if (m.kind !== kind) continue;
        const html = m.markup(app);
        if (kind === 'screen') {
          const s = document.createElement('section');
          s.className = 'screen';
          s.id = 'screen-' + m.name;
          s.dataset.screen = m.name;
          s.hidden = true;
          s.innerHTML = html;
          root.append(s);
          this.sections[m.name] = s;
        } else if (kind === 'slots') {
          for (const [slot, part] of Object.entries(html)) {
            const el = $(slot);
            if (el) el.innerHTML = part;
          }
        } else {
          const box = document.createElement('div');
          box.dataset.panel = m.name;
          box.innerHTML = html;
          panels.append(box);
        }
      }
    }
  }

  /** Phase 2: wire every module. */
  mount(app) {
    for (const m of this.modules) {
      this.ui[m.name] = m.mount(app, this) || {};
      if (m.dialog) {
        const d = $(m.dialog);
        d.addEventListener('close', () => this.ui[m.name].closed && this.ui[m.name].closed());
        lightDismiss(d);
      }
    }
    // after choosing in a dropdown or number box, give the keys back to the shortcuts
    window.addEventListener('change', (e) => {
      if (e.target && e.target.closest && e.target.closest('dialog')) return; // in a panel: the shortcuts are off anyway
      if (e.target && e.target.matches && e.target.matches('select, input[type="number"]')) e.target.blur();
    });
  }

  /** Call a hook on every module that has it. */
  call(hook, ...args) {
    for (const api of Object.values(this.ui)) if (typeof api[hook] === 'function') api[hook](...args);
  }

  /** Show one screen ('connect', 'help', 'home' or 'practice') and hide the others. */
  show(name) {
    if (!this.sections[name]) return;
    const changed = this.current !== null && this.current !== name; // not at start: no focus ring before a click
    for (const [n, s] of Object.entries(this.sections)) s.hidden = n !== name;
    this.current = name;
    // the button that was clicked is gone with the old screen: give focus to the new screen's title
    const h = changed && this.sections[name].querySelector && this.sections[name].querySelector('h1');
    if (h && h.focus) {
      if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
      h.focus({ preventScroll: true });
    }
    this.call('screenShown', name);
  }

  /** Open a module's panel as a modal <dialog>. Extra arguments go to its open() first, if it has one. */
  async open(name, ...args) {
    const m = this.modules.find((x) => x.name === name);
    const api = this.ui[name] || {};
    if (!m) return;
    if (typeof api.open === 'function') return api.open(...args); // the module opens its dialog itself
    const d = m.dialog && $(m.dialog);
    if (!d) return;
    if (!d.open) d.showModal();
    if (api.opened) api.opened();
  }

  close(name) {
    const m = this.modules.find((x) => x.name === name);
    const d = m && m.dialog && $(m.dialog);
    if (d && d.open) d.close();
  }

  isOpen(name) {
    const m = this.modules.find((x) => x.name === name);
    const d = m && m.dialog && $(m.dialog);
    return !!(d && d.open);
  }
}
