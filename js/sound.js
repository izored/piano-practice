// SPDX-License-Identifier: GPL-3.0-or-later
// Sound output. Two targets:
//   - the computer speakers: a small Web Audio piano-like synth (no samples to download)
//   - a MIDI output port, usually your digital piano: it plays the notes with its own sound
// plus metronome clicks (always on the speakers).

export class Synth {
  constructor() {
    this.ctx = null;
    this.voices = new Map();
    this.volume = 0.8;
  }

  /** Create or resume the audio context. Chrome only allows this after a click or key press. */
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.value = v;
  }

  noteOn(pitch, velocity = 80) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.noteOff(pitch, 0.03);
    const t = ctx.currentTime;
    const f = 440 * 2 ** ((pitch - 69) / 12);
    const vel = Math.max(1, Math.min(127, velocity)) / 127;
    const peak = 0.05 + 0.3 * vel ** 1.4;
    const ring = 0.5 + 2.6 * Math.max(0, 1 - (pitch - 21) / 87); // low notes ring longer

    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.setTargetAtTime(peak * 0.4, t + 0.005, 0.09);
    g.gain.setTargetAtTime(0.0001, t + 0.3, ring);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = 0.6;
    filter.frequency.setValueAtTime(Math.min(14000, f * (3 + 7 * vel)), t);
    filter.frequency.setTargetAtTime(Math.min(8000, f * 2.2), t, 0.35);

    const oscs = [];
    const add = (type, mult, gain) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * mult;
      const og = ctx.createGain();
      og.gain.value = gain;
      o.connect(og).connect(filter);
      o.start(t);
      oscs.push(o);
    };
    add('triangle', 1, 1);
    add('sine', 2, 0.22);
    add('sawtooth', 1.0015, 0.05);
    filter.connect(g).connect(this.master);
    this.voices.set(pitch, { g, oscs });
  }

  noteOff(pitch, release = 0.16) {
    const v = this.voices.get(pitch);
    if (!v || !this.ctx) return;
    const t = this.ctx.currentTime;
    v.g.gain.cancelScheduledValues(t);
    v.g.gain.setValueAtTime(v.g.gain.value, t);
    v.g.gain.setTargetAtTime(0.0001, t, release / 3);
    for (const o of v.oscs) o.stop(t + release * 2 + 0.05);
    this.voices.delete(pitch);
  }

  allOff() {
    for (const p of [...this.voices.keys()]) this.noteOff(p, 0.05);
  }

  click(accent = false) {
    this.clickAt(0, accent);
  }

  /** A metronome click `inSec` seconds from now, scheduled on the audio clock (no frame jitter). */
  clickAt(inSec, accent = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime + Math.max(0, inSec);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = accent ? 1760 : 1175;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(accent ? 0.5 : 0.3, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + 0.06);
  }
}

/** Notes sent to a MIDI output (your piano). */
export class MidiOut {
  constructor(port, channel = 0) {
    this.port = port;
    this.channel = channel;
    this.sounding = new Set();
    this.error = '';
  }

  send(bytes) {
    try {
      this.port.send(bytes);
      return true;
    } catch (e) {
      this.error = `${e.name}: ${e.message}`;
      return false;
    }
  }

  noteOn(pitch, velocity) {
    if (this.sounding.has(pitch)) this.send([0x80 | this.channel, pitch, 0]);
    if (this.send([0x90 | this.channel, pitch, Math.max(1, Math.min(127, Math.round(velocity)))])) this.sounding.add(pitch);
  }

  noteOff(pitch) {
    if (!this.sounding.has(pitch)) return;
    this.send([0x80 | this.channel, pitch, 0]);
    this.sounding.delete(pitch);
  }

  /** Release every note we started, then "all notes off" and sustain off: no stuck notes on the piano. */
  allOff() {
    for (const p of this.sounding) this.send([0x80 | this.channel, p, 0]);
    this.sounding.clear();
    this.send([0xb0 | this.channel, 64, 0]);
    this.send([0xb0 | this.channel, 123, 0]);
  }
}

/**
 * Routes playback notes to the chosen target.
 * Velocity: quiet notes are lifted to `floor` so a pp passage is still audible, then scaled by volume.
 */
export class Sound {
  constructor() {
    this.synth = new Synth();
    this.midiOut = null;
    this.volume = 0.8;
    this.floor = 45;
    this.sentAt = new Map(); // pitch -> time sent to the piano (to ignore the piano echoing it back)
    this.sustain = false;
    this.sustained = new Set();
  }

  /** port: a Web MIDI output, or null for the speakers. */
  setTarget(port) {
    this.allOff();
    this.midiOut = port ? new MidiOut(port) : null;
  }

  get target() {
    return this.midiOut ? 'midi' : 'speakers';
  }

  setVolume(v) {
    this.volume = v;
    this.synth.setVolume(v);
  }

  velocity(v) {
    const lifted = Math.max(this.floor, v ?? 80);
    return this.midiOut ? Math.max(1, Math.round(lifted * (0.25 + 0.75 * this.volume))) : lifted;
  }

  noteOn(pitch, velocity) {
    if (this.midiOut) {
      this.midiOut.noteOn(pitch, this.velocity(velocity));
      this.sentAt.set(pitch, performance.now());
    } else {
      this.synth.noteOn(pitch, this.velocity(velocity));
    }
  }

  noteOff(pitch) {
    if (this.midiOut) this.midiOut.noteOff(pitch);
    else if (this.sustain) this.sustained.add(pitch);
    else this.synth.noteOff(pitch);
  }

  /** Sustain pedal (when playing back a recording). */
  pedal(down) {
    if (this.midiOut) {
      this.midiOut.send([0xb0 | this.midiOut.channel, 64, down ? 127 : 0]);
      return;
    }
    this.sustain = down;
    if (!down) {
      for (const p of this.sustained) this.synth.noteOff(p);
      this.sustained.clear();
    }
  }

  allOff() {
    this.sustain = false;
    this.sustained.clear();
    if (this.midiOut) this.midiOut.allOff();
    this.synth.allOff();
  }

  click(accent) {
    this.synth.click(accent);
  }

  clickAt(inSec, accent) {
    this.synth.clickAt(inSec, accent);
  }

  /** Did we just send this note to the piano? Then an incoming note-on is probably its echo. */
  isEcho(pitch, now = performance.now()) {
    const t = this.sentAt.get(pitch);
    return t != null && now - t < 30;
  }
}
