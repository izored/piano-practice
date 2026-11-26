// SPDX-License-Identifier: GPL-3.0-or-later
// Standard MIDI File (SMF) reader. Works in the browser and in Node.
// parseMidi(bytes) -> { format, ppq, tracks: [{ name, events: [...] }] }
// Every event has an absolute `tick`. Channel events have `channel` (0-15).

export class MidiParseError extends Error {}

export function parseMidi(input) {
  const d = input instanceof Uint8Array ? input : new Uint8Array(input);
  let start = findChunk(d, 'MThd', 0);
  if (start < 0) throw new MidiParseError('Not a MIDI file (no MThd header).');

  const headerLen = u32(d, start + 4);
  const format = u16(d, start + 8);
  const nTracks = u16(d, start + 10);
  const division = u16(d, start + 12);
  if (division & 0x8000) {
    throw new MidiParseError('This MIDI file uses SMPTE timecode instead of beats. Re-export it with beat-based timing (PPQ).');
  }
  const ppq = division;

  const tracks = [];
  let p = start + 8 + headerLen;
  while (tracks.length < nTracks && p + 8 <= d.length) {
    const id = ascii(d, p, 4);
    let len = u32(d, p + 4);
    const body = p + 8;
    if (body + len > d.length) len = d.length - body; // be lenient with truncated files
    if (id === 'MTrk') tracks.push(parseTrack(d, body, body + len));
    p = body + len;
  }
  if (!tracks.length) throw new MidiParseError('MIDI file has no tracks.');
  return { format, ppq, tracks };
}

function parseTrack(d, p, end) {
  const events = [];
  let tick = 0;
  let status = 0;
  let name = '';
  while (p < end) {
    const [delta, p1] = vlq(d, p);
    p = p1;
    tick += delta;
    if (p >= end) break;
    let b = d[p];

    if (b === 0xff) {
      const type = d[p + 1];
      const [len, p2] = vlq(d, p + 2);
      const data = d.subarray(p2, Math.min(p2 + len, end));
      p = p2 + len;
      const ev = { tick, kind: 'meta', type };
      switch (type) {
        case 0x03: // track name
          ev.text = latin1(data);
          if (!name) name = ev.text.trim();
          break;
        case 0x01: case 0x02: case 0x04: case 0x05: case 0x06: case 0x07:
          ev.text = latin1(data);
          break;
        case 0x2f:
          ev.endOfTrack = true;
          break;
        case 0x51:
          ev.usPerQuarter = (data[0] << 16) | (data[1] << 8) | data[2];
          break;
        case 0x58:
          ev.numerator = data[0];
          ev.denominator = 2 ** data[1];
          break;
        case 0x59:
          ev.sharpsFlats = data[0] > 127 ? data[0] - 256 : data[0];
          ev.minor = data[1] === 1;
          break;
        default:
          break;
      }
      events.push(ev);
      if (ev.endOfTrack) break;
      continue;
    }

    if (b === 0xf0 || b === 0xf7) {
      const [len, p2] = vlq(d, p + 1);
      p = p2 + len;
      events.push({ tick, kind: 'sysex' });
      continue;
    }

    if (b & 0x80) {
      status = b;
      p++;
    } else if (!status) {
      p++; // data byte with no running status: skip it
      continue;
    }

    const hi = status & 0xf0;
    const channel = status & 0x0f;
    const a = d[p];
    if (hi === 0xc0 || hi === 0xd0) {
      p += 1;
      events.push(hi === 0xc0 ? { tick, kind: 'program', channel, program: a } : { tick, kind: 'pressure', channel, value: a });
      continue;
    }
    const v = d[p + 1];
    p += 2;
    if (hi === 0x90 && v > 0) events.push({ tick, kind: 'on', channel, pitch: a, velocity: v });
    else if (hi === 0x80 || hi === 0x90) events.push({ tick, kind: 'off', channel, pitch: a });
    else if (hi === 0xb0) events.push({ tick, kind: 'cc', channel, controller: a, value: v });
    else if (hi === 0xe0) events.push({ tick, kind: 'bend', channel, value: (v << 7) | a });
    else if (hi === 0xa0) events.push({ tick, kind: 'polyPressure', channel, pitch: a, value: v });
  }
  return { name, events };
}

function findChunk(d, id, from) {
  // Usually at 0; RIFF-wrapped (.rmi) files have it a little later.
  for (let i = from; i + 4 <= Math.min(d.length, from + 256); i++) {
    if (ascii(d, i, 4) === id) return i;
  }
  return -1;
}

function vlq(d, p) {
  let v = 0;
  for (let i = 0; i < 4; i++) {
    const b = d[p++];
    v = (v << 7) | (b & 0x7f);
    if (!(b & 0x80)) break;
  }
  return [v, p];
}

const u16 = (d, p) => (d[p] << 8) | d[p + 1];
const u32 = (d, p) => ((d[p] << 24) >>> 0) + ((d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]);
const ascii = (d, p, n) => String.fromCharCode(...d.subarray(p, p + n));
const latin1 = (data) => String.fromCharCode(...data);
