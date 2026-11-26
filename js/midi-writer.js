// SPDX-License-Identifier: GPL-3.0-or-later
// Standard MIDI File writer (format 1). Works in the browser and in Node.
//
// writeMidi({ ppq, tracks: [{ name, events }] }) -> Uint8Array
// events (ticks are absolute):
//   { tick, type: 'on', channel, pitch, velocity }   { tick, type: 'off', channel, pitch }
//   { tick, type: 'cc', channel, controller, value } { tick, type: 'program', channel, program }
//   { tick, type: 'tempo', usPerQuarter }            { tick, type: 'timesig', numerator, denominator }
//   { tick, type: 'keysig', sharpsFlats, minor }     { tick, type: 'text', text }

const ORDER = { tempo: 0, timesig: 0, keysig: 0, text: 0, program: 1, off: 2, cc: 3, on: 4 };

export function writeMidi({ ppq = 480, tracks }) {
  const parts = [chunk('MThd', [0, 1, (tracks.length >> 8) & 255, tracks.length & 255, (ppq >> 8) & 255, ppq & 255])];
  for (const t of tracks) parts.push(chunk('MTrk', trackBytes(t)));
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function trackBytes({ name, events }) {
  const bytes = [];
  if (name) meta(bytes, 0, 0x03, utf8(name));
  const evs = events
    .map((e, i) => ({ ...e, tick: Math.max(0, Math.round(e.tick)), i }))
    .sort((a, b) => a.tick - b.tick || (ORDER[a.type] ?? 5) - (ORDER[b.type] ?? 5) || a.i - b.i);
  let last = 0;
  for (const e of evs) {
    const delta = e.tick - last;
    last = e.tick;
    const ch = (e.channel ?? 0) & 15;
    switch (e.type) {
      case 'on':
        vlq(bytes, delta);
        bytes.push(0x90 | ch, e.pitch & 127, clamp7(e.velocity ?? 80) || 1);
        break;
      case 'off':
        vlq(bytes, delta);
        bytes.push(0x80 | ch, e.pitch & 127, 0);
        break;
      case 'cc':
        vlq(bytes, delta);
        bytes.push(0xb0 | ch, e.controller & 127, clamp7(e.value));
        break;
      case 'program':
        vlq(bytes, delta);
        bytes.push(0xc0 | ch, e.program & 127);
        break;
      case 'tempo': {
        const us = Math.round(e.usPerQuarter);
        meta(bytes, delta, 0x51, [(us >> 16) & 255, (us >> 8) & 255, us & 255]);
        break;
      }
      case 'timesig':
        meta(bytes, delta, 0x58, [e.numerator, Math.round(Math.log2(e.denominator)), 24, 8]);
        break;
      case 'keysig':
        meta(bytes, delta, 0x59, [(e.sharpsFlats ?? 0) & 255, e.minor ? 1 : 0]);
        break;
      case 'text':
        meta(bytes, delta, 0x01, utf8(e.text));
        break;
      default:
        last -= delta; // unknown event: ignore without shifting time
    }
  }
  meta(bytes, 0, 0x2f, []);
  return bytes;
}

function meta(bytes, delta, type, data) {
  vlq(bytes, delta);
  bytes.push(0xff, type);
  vlq(bytes, data.length);
  for (const b of data) bytes.push(b);
}

function vlq(bytes, v) {
  const stack = [v & 0x7f];
  while ((v >>>= 7)) stack.push((v & 0x7f) | 0x80);
  while (stack.length) bytes.push(stack.pop());
}

function chunk(id, body) {
  const out = new Uint8Array(8 + body.length);
  for (let i = 0; i < 4; i++) out[i] = id.charCodeAt(i);
  const n = body.length;
  out[4] = (n >>> 24) & 255;
  out[5] = (n >>> 16) & 255;
  out[6] = (n >>> 8) & 255;
  out[7] = n & 255;
  out.set(body, 8);
  return out;
}

const clamp7 = (v) => Math.max(0, Math.min(127, Math.round(v)));
const utf8 = (s) => [...new TextEncoder().encode(String(s))];

/** Note list -> on/off events for one channel. notes: [{ startTick, endTick, pitch, velocity }] */
export function noteEvents(notes, channel = 0, shift = 0) {
  const events = [];
  for (const n of notes) {
    const start = Math.round(n.startTick - shift);
    const end = Math.max(start + 1, Math.round(n.endTick - shift)); // offs sort before ons: keep length > 0
    events.push({ tick: start, type: 'on', channel, pitch: n.pitch, velocity: n.velocity ?? 80 });
    events.push({ tick: end, type: 'off', channel, pitch: n.pitch });
  }
  return events;
}
