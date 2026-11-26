// SPDX-License-Identifier: GPL-3.0-or-later
// Web MIDI input: device list, selection, connection state, note on/off.
import { sameDevice } from './key-filter.js';

// status values:
//   'unsupported'  browser has no Web MIDI (use Chrome or Edge)
//   'insecure'     page not on http://localhost or https
//   'requesting'   waiting for the permission prompt
//   'denied'       permission blocked
//   'no-devices'   access granted, but no MIDI inputs are visible
//   'choose'       inputs exist, none selected
//   'busy'         port could not be opened (often another app has it)
//   'connected'    listening to the selected input
//   'disconnected' selected device went away

const ALL = '__all__';

export class MidiInput {
  constructor() {
    this.access = null;
    this.selectedId = null;
    this.status = 'idle';
    this.error = '';
    this.listeners = {};
    this.monitor = [];
    this.messageCount = 0;
    this.attached = new Set();
    this.onMessage = this.onMessage.bind(this);
  }

  on(event, fn) {
    (this.listeners[event] ||= []).push(fn);
  }

  emit(event, data) {
    for (const fn of this.listeners[event] || []) fn(data);
  }

  setStatus(status, error = '') {
    this.status = status;
    this.error = error;
    this.emit('status', this);
  }

  async init(preferredName) {
    this.preferredName = preferredName || null;
    if (!('requestMIDIAccess' in navigator)) return this.setStatus('unsupported');
    if (!window.isSecureContext) return this.setStatus('insecure');
    this.setStatus('requesting');
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
    } catch (e) {
      return this.setStatus('denied', `${e.name}: ${e.message}`);
    }
    this.access.onstatechange = () => this.refresh();
    this.refresh();
  }

  get inputs() {
    if (!this.access) return [];
    return [...this.access.inputs.values()].map((i) => ({ id: i.id, name: i.name || 'MIDI input', manufacturer: i.manufacturer || '', state: i.state, connection: i.connection }));
  }

  /** MIDI outputs: usually the piano itself, so it can play notes with its own sound. */
  get outputs() {
    if (!this.access) return [];
    return [...this.access.outputs.values()].filter((o) => o.state === 'connected').map((o) => ({ id: o.id, name: o.name || 'MIDI output' }));
  }

  outputPort(id) {
    return (this.access && id && this.access.outputs.get(id)) || null;
  }

  get selectedName() {
    if (this.selectedId === ALL) return 'All MIDI inputs';
    const i = this.access && this.access.inputs.get(this.selectedId);
    return i ? i.name : '';
  }

  isAttached(id) {
    for (const a of this.attached) if (a.id === id) return true;
    return false;
  }

  refresh() {
    const inputs = this.inputs.filter((i) => i.state === 'connected');
    this.emit('devices', inputs);
    if (this.selecting) return; // opening a port fires statechange; ignore our own events

    if (this.selectedId === ALL) {
      if (!inputs.length) {
        this.detachAll();
        this.emit('alloff');
        return this.setStatus('no-devices');
      }
      if (inputs.some((i) => !this.isAttached(i.id))) this.select(ALL);
      return;
    }

    if (this.selectedId) {
      // Same port, or the same device back under a new id after replugging.
      const cur = inputs.find((i) => i.id === this.selectedId) || inputs.find((i) => sameDevice(i.name, this.preferredName));
      if (cur) {
        if (!this.isAttached(cur.id) && this.status !== 'busy') this.select(cur.id);
        return;
      }
      if (this.attached.size || this.status === 'connected') {
        this.detachAll();
        this.emit('alloff');
      }
      return this.setStatus('disconnected');
    }

    if (!inputs.length) return this.setStatus('no-devices');
    // First time: the remembered device by name, otherwise the first input.
    // ("2- DYNATONE Digital Piano" is the same piano on another USB port)
    const byName = this.preferredName && (inputs.find((i) => i.name === this.preferredName) || inputs.find((i) => sameDevice(i.name, this.preferredName)));
    this.select((byName || inputs[0]).id);
  }

  detachAll() {
    for (const input of this.attached) input.onmidimessage = null;
    this.attached.clear();
  }

  /** Retry after an error: re-request access if needed, otherwise reopen the port. */
  retry() {
    if (!this.access) return this.init(this.preferredName);
    const inputs = this.inputs.filter((i) => i.state === 'connected');
    if (!inputs.length) return this.setStatus(this.selectedId ? 'disconnected' : 'no-devices');
    const id = this.selectedId === ALL ? ALL : (inputs.find((i) => i.id === this.selectedId) || inputs.find((i) => sameDevice(i.name, this.preferredName)) || inputs[0]).id;
    return this.select(id);
  }

  async select(id) {
    if (!this.access) return;
    this.selecting = true;
    try {
      this.detachAll();
      this.emit('alloff');
      this.selectedId = id;
      const targets = id === ALL ? [...this.access.inputs.values()].filter((i) => i.state === 'connected') : [this.access.inputs.get(id)].filter((i) => i && i.state === 'connected');
      if (!targets.length) return this.setStatus(this.inputs.length ? 'disconnected' : 'no-devices');
      const failures = [];
      for (const input of targets) {
        try {
          await input.open();
          input.onmidimessage = this.onMessage;
          this.attached.add(input);
        } catch (e) {
          failures.push(`${input.name}: ${e.name} ${e.message}`);
        }
      }
      if (!this.attached.size) return this.setStatus('busy', failures.join('\n'));
      if (id !== ALL) this.preferredName = targets[0].name;
      this.emit('selected', { id, name: this.selectedName });
      this.setStatus('connected', failures.join('\n'));
    } finally {
      this.selecting = false;
    }
  }

  onMessage(e) {
    const d = e.data;
    if (!d || !d.length) return;
    const st = d[0];
    if (st >= 0xf0) return; // clock, active sensing, sysex
    this.messageCount++;
    const hi = st & 0xf0;
    const ch = (st & 0x0f) + 1;
    let text;
    if (hi === 0x90 && d[2] > 0) {
      this.emit('noteon', { pitch: d[1], velocity: d[2], channel: ch, time: e.timeStamp });
      text = `note on   ${d[1]} vel ${d[2]} ch ${ch}`;
    } else if (hi === 0x80 || hi === 0x90) {
      this.emit('noteoff', { pitch: d[1], channel: ch, time: e.timeStamp });
      text = `note off  ${d[1]}${hi === 0x90 ? ' (on, vel 0)' : ''} ch ${ch}`;
    } else if (hi === 0xb0) {
      if (d[1] === 64) this.emit('pedal', d[2] >= 64);
      this.emit('cc', { controller: d[1], value: d[2], channel: ch, time: e.timeStamp });
      text = `control   ${d[1]} = ${d[2]} ch ${ch}`;
    } else {
      text = [...d].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    }
    this.monitor.push(text);
    if (this.monitor.length > 12) this.monitor.shift();
    this.emit('message', text);
  }
}

MidiInput.ALL = ALL;
