// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NotePlayer } from '../js/player.js';
import { makeTempoMap } from '../js/piece.js';

const tempoMap = makeTempoMap([{ tick: 0, usPerQuarter: 500000 }], 480); // 120 BPM: 480 ticks = 0.5 s
const note = (tick, pitch, hand = 'L') => ({ startTick: tick, endTick: tick + 480, pitch, velocity: 60, hand });

function fakeSound() {
  const log = [];
  return { log, noteOn: (p, v) => log.push(['on', p, v]), noteOff: (p) => log.push(['off', p]) };
}

test('plays notes as the clock passes them and releases them after their length', () => {
  const s = fakeSound();
  const pl = new NotePlayer(s);
  pl.setNotes([note(480, 50), note(0, 48), note(960, 52)]);
  const opts = { tempoMap, tempo: 1, maxLag: 480 };
  pl.update(0, 0, opts);
  assert.deepEqual(s.log, [['on', 48, 60]]);
  assert.deepEqual([...pl.sounding], [[48, 'L']]);
  pl.update(479, 100, opts); // held back just before the next note (wait mode)
  assert.equal(s.log.length, 1);
  pl.update(480, 600, opts); // 48 has played for 0.5 s: released; 50 starts
  assert.deepEqual(s.log.slice(1), [['on', 50, 60], ['off', 48]]);
});

test('half tempo doubles how long notes ring', () => {
  const s = fakeSound();
  const pl = new NotePlayer(s);
  pl.setNotes([note(0, 48)]);
  pl.update(0, 0, { tempoMap, tempo: 0.5, maxLag: 480 });
  pl.update(10, 900, { tempoMap, tempo: 0.5, maxLag: 480 });
  assert.equal(s.log.filter((e) => e[0] === 'off').length, 0, 'still sounding after 0.9 s');
  pl.update(10, 1000, { tempoMap, tempo: 0.5, maxLag: 480 });
  assert.deepEqual(s.log.at(-1), ['off', 48]);
});

test('jumping back replays from there; jumping far ahead skips old notes', () => {
  const s = fakeSound();
  const pl = new NotePlayer(s);
  pl.setNotes([note(0, 48), note(480, 50), note(2400, 55)]);
  const opts = { tempoMap, tempo: 1, maxLag: 480 };
  pl.update(480, 0, opts);
  s.log.length = 0;
  pl.update(0, 10, opts); // loop back to the start
  assert.deepEqual(s.log.filter((e) => e[0] === 'on'), [['on', 48, 60]]);
  s.log.length = 0;
  pl.update(2400, 20, opts); // big jump: 480 is too far behind, 2400 plays
  assert.deepEqual(s.log.filter((e) => e[0] === 'on'), [['on', 55, 60]]);
  pl.stop();
  assert.equal(pl.sounding.size, 0);
});

test('after a jump, a note that is still sounding (held bass) plays for what is left of it', () => {
  const s = fakeSound();
  const pl = new NotePlayer(s);
  pl.setNotes([{ startTick: 0, endTick: 4800, pitch: 36, velocity: 60, hand: 'L' }, note(960, 50)]);
  const opts = { tempoMap, tempo: 1, maxLag: 120 };
  pl.update(2400, 0, opts); // jumped from 0 to 2400 in one go
  assert.deepEqual(s.log, [['on', 36, 60]], 'the short note at 960 is over: skipped');
  pl.update(2400, 2400, opts);
  assert.equal(s.log.length, 1, 'bass still sounding after 2.4 s (2.5 s were left)');
  pl.update(2400, 2600, opts);
  assert.deepEqual(s.log.at(-1), ['off', 36]);
});

test('the pedal is pressed and released along the clock, set right after a jump, and lifted on stop', () => {
  const s = fakeSound();
  s.cc = (c, v) => s.log.push(['cc', c, v]);
  const pl = new NotePlayer(s);
  pl.setNotes([note(0, 48), note(960, 50)]);
  pl.setPedal([{ tick: 30, controller: 64, value: 127 }, { tick: 960, controller: 64, value: 0 }, { tick: 990, controller: 64, value: 127 }]);
  const opts = { tempoMap, tempo: 1, maxLag: 120 };
  pl.update(0, 0, opts);
  pl.update(30, 30, opts);
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 127]]);
  assert.ok(pl.sustained);
  s.log.length = 0;
  pl.update(960, 960, opts); // change point: up before the new note
  assert.deepEqual(s.log.slice(0, 2), [['cc', 64, 0], ['on', 50, 60]]);
  s.log.length = 0;
  pl.seek(500); // jump back into the first pedal
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 127]], 'pedal down where we land (it was up)');
  s.log.length = 0;
  pl.stop();
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 0]], 'always lifted when stopping');
  assert.equal(pl.sustained, false);
});

test('after a stop the pedal is pressed again only when the music moves on (not while paused)', () => {
  const s = fakeSound();
  s.cc = (c, v) => s.log.push(['cc', c, v]);
  const pl = new NotePlayer(s);
  pl.setNotes([note(0, 48)]);
  pl.setPedal([{ tick: 30, controller: 64, value: 127 }, { tick: 1900, controller: 64, value: 0 }]);
  const opts = { tempoMap, tempo: 1, maxLag: 120 };
  pl.update(100, 0, opts);
  pl.stop(); // pause, Listen, hidden window
  s.log.length = 0;
  pl.update(100, 50, opts); // still paused: same clock
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [], 'not pressed while paused');
  pl.update(120, 60, opts); // the music goes on
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 127]], 'pressed again');
});

test('the piano gets no "all notes off" on a plain stop; only a pedal the app pressed is lifted', async () => {
  const { Sound } = await import('../js/sound.js');
  const sent = [];
  const sound = new Sound();
  sound.setTarget({ send: (b) => sent.push(b.join(' ')) });
  sent.length = 0;
  sound.allOff();
  assert.deepEqual(sent, [], 'nothing pressed: nothing sent');
  sound.cc(64, 127);
  sound.allOff();
  assert.deepEqual(sent, ['176 64 127', '176 64 0'], 'only our sustain lifted, no CC123');
  assert.ok(sound.isCcEcho(64, 0), 'the piano sending it back is recognised');
  sent.length = 0;
  sound.allOff(true);
  assert.deepEqual(sent, ['176 64 0', '176 123 0'], 'full reset only when asked');
});

test('a menu change while paused does not press the pedal; it goes down when the music moves on', () => {
  const s = fakeSound();
  s.cc = (c, v) => s.log.push(['cc', c, v]);
  const pl = new NotePlayer(s);
  const ev = [{ tick: 30, controller: 64, value: 127 }, { tick: 1900, controller: 64, value: 0 }];
  pl.setNotes([note(0, 48)]);
  pl.setPedal(ev);
  const opts = { tempoMap, tempo: 1, maxLag: 120 };
  pl.update(100, 0, opts);
  pl.stop(); // paused
  s.log.length = 0;
  pl.setPedal(ev);
  pl.seek(100, { quiet: true });
  pl.update(100, 10, opts);
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [], 'nothing while paused');
  assert.equal(pl.sustained, false);
  pl.update(130, 20, opts);
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 127]]);
});

test('new pedal events mid-piece carry on from there instead of replaying every change', () => {
  const s = fakeSound();
  s.cc = (c, v) => s.log.push(['cc', c, v]);
  const pl = new NotePlayer(s);
  const many = [];
  for (let i = 0; i < 10; i++) many.push({ tick: i * 100 + 5, controller: 64, value: 127 }, { tick: i * 100 + 95, controller: 64, value: 0 });
  pl.setNotes([{ pitch: 48, startTick: 0, endTick: 2000, velocity: 80, hand: 'L' }]);
  pl.setPedal(many);
  const opts = { tempoMap, tempo: 1, maxLag: 120 };
  pl.update(950, 0, opts);
  pl.stop();
  pl.setPedal(many);
  s.log.length = 0;
  pl.update(960, 20, opts);
  assert.deepEqual(s.log.filter((e) => e[0] === 'cc'), [['cc', 64, 127]], 'only the pedal in force at 960');
});

test('a half pedal is lifted on stop, and echoes of a quick lift-and-press are both recognised', async () => {
  const { Sound } = await import('../js/sound.js');
  const sent = [];
  const sound = new Sound();
  sound.setTarget({ send: (b) => sent.push(b.join(' ')) });
  sent.length = 0;
  sound.cc(64, 127);
  sound.cc(64, 50);
  sound.allOff();
  assert.deepEqual(sent, ['176 64 127', '176 64 50', '176 64 0']);
  const t = performance.now();
  sound.cc(64, 0);
  sound.cc(64, 127);
  assert.ok(sound.isCcEcho(64, 0, t + 5) && sound.isCcEcho(64, 127, t + 5));
});
