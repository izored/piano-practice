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
    // Until Chrome lets audio start (after a click or key press on the page), stay silent:
    // scheduling into a stopped context would play every note at once later.
    if (!ctx || ctx.state !== 'running') return;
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
    if (v.g.gain.cancelAndHoldAtTime) v.g.gain.cancelAndHoldAtTime(t); // keeps the current level: no pop
    else {
      v.g.gain.cancelScheduledValues(t);
      v.g.gain.setValueAtTime(Math.min(v.g.gain.value, 0.4), t);
    }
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

  /**
   * A metronome click `inSec` seconds from now, scheduled on the audio clock (no frame jitter).
   * level: 2 = beat 1 of a bar (high and loud), 1 = a beat, 0 = a note in between (low and soft).
   * true / false still mean beat 1 / a beat.
   */
  clickAt(inSec, level = 1) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const lv = level === true ? 2 : level === false ? 1 : level;
    const [freq, gain, len] = lv >= 2 ? [1760, 0.5, 0.05] : lv === 1 ? [1175, 0.3, 0.05] : [880, 0.12, 0.035];
    const t = ctx.currentTime + Math.max(0, inSec);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(this.ctx.destination);
    o.start(t);
    o.stop(t + len + 0.01);
  }
}

/** Notes sent to a MIDI output (your piano). */
export class MidiOut {
  constructor(port, channel = 0) {
    this.port = port;
    this.channel = channel;
    this.sounding = new Set();
    this.pedals = new Map(); // controller -> value we sent (to lift only the pedals we pressed)
    this.error = '';
  }

  cc(controller, value) {
    const v = Math.max(0, Math.min(127, Math.round(value)));
    if (this.send([0xb0 | this.channel, controller & 127, v])) {
      // remember any pedal not fully up (a half pedal too), so a stop lifts it
      if (v > 0) this.pedals.set(controller, v);
      else this.pedals.delete(controller);
    }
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

  /**
   * Release the notes we started and lift the pedals we pressed. Only with `reset` (output change,
   * page closing) also send sustain-off and all-notes-off: some pianos treat incoming MIDI like
   * their own keyboard, and that would lift your pedal and cut the notes you are holding.
   */
  allOff(reset = false) {
    for (const p of this.sounding) this.send([0x80 | this.channel, p, 0]);
    this.sounding.clear();
    const lifted = [...this.pedals.keys()];
    for (const c of lifted) this.cc(c, 0);
    if (reset) {
      this.send([0xb0 | this.channel, 64, 0]);
      this.send([0xb0 | this.channel, 123, 0]);
      if (!lifted.includes(64)) lifted.push(64);
    }
    return lifted;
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
    this.ccSentAt = new Map(); // controller -> [{ t, v }]: the pedal changes just sent to the piano
  }

  /** port: a Web MIDI output, or null for the speakers. */
  setTarget(port) {
    this.allOff(true);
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

  /** raw: play the velocity as it is (a recording), without lifting quiet notes or the volume. */
  noteOn(pitch, velocity, raw = false) {
    this.sustained.delete(pitch); // struck again under the pedal: the new note must keep sounding
    if (this.midiOut) {
      const v = raw ? Math.max(1, Math.min(127, Math.round(velocity ?? 64))) : this.velocity(velocity);
      this.midiOut.noteOn(pitch, v);
      this.sentAt.set(pitch, { t: performance.now(), v });
    } else {
      this.synth.noteOn(pitch, raw ? velocity : this.velocity(velocity));
    }
  }

  noteOff(pitch) {
    if (this.midiOut) this.midiOut.noteOff(pitch);
    else if (this.sustain) this.sustained.add(pitch);
    else this.synth.noteOff(pitch);
  }

  /** A pedal (sustain 64, sostenuto 66, soft 67): exact value to the piano; the speakers only know sustain. */
  cc(controller, value) {
    if (this.midiOut) {
      this.midiOut.cc(controller, value);
      this.noteSent(controller, Math.round(value), performance.now());
    } else if (controller === 64) {
      this.pedal(value >= 64);
    }
  }

  /** The piano sending back a pedal change we just sent it (MIDI thru): not your foot. */
  isCcEcho(controller, value, now = performance.now()) {
    const sent = this.ccSentAt.get(controller) || [];
    return sent.some((s) => now - s.t < 40 && s.v === value);
  }

  /** Remember a pedal change we sent (a few, as a lift and a press can go out within milliseconds). */
  noteSent(controller, v, t) {
    const sent = (this.ccSentAt.get(controller) || []).filter((s) => t - s.t < 200);
    sent.push({ t, v });
    this.ccSentAt.set(controller, sent);
  }

  /** Sustain pedal (when playing back a recording). */
  pedal(down) {
    if (this.midiOut) {
      this.cc(64, down ? 127 : 0);
      return;
    }
    this.sustain = down;
    if (!down) {
      for (const p of this.sustained) this.synth.noteOff(p);
      this.sustained.clear();
    }
  }

  allOff(reset = false) {
    this.sustain = false;
    this.sustained.clear();
    if (this.midiOut) {
      const now = performance.now();
      for (const c of this.midiOut.allOff(reset)) this.noteSent(c, 0, now); // so its echo is not your foot
    }
    this.synth.allOff();
  }

  click(accent) {
    this.synth.click(accent);
  }

  clickAt(inSec, level) {
    this.synth.clickAt(inSec, level);
  }

  /**
   * Did we just send this note to the piano? An incoming note-on with the same pitch and the
   * same velocity within 30 ms is its echo (pianos with MIDI thru send our notes back).
   */
  isEcho(pitch, velocity, now = performance.now()) {
    const s = this.sentAt.get(pitch);
    return !!s && now - s.t < 30 && velocity === s.v;
  }

  /** Is audio able to play on the speakers? (Chrome needs a click or key press first.) */
  get audioReady() {
    return this.synth.ready;
  }
}
