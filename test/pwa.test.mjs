// SPDX-License-Identifier: GPL-3.0-or-later
// The optional "install as an app" pieces: manifest, icons, offline file list, creator card data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { VERSION } from '../js/version.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root));

function pngSize(buf) {
  assert.equal(buf.toString('ascii', 1, 4), 'PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
}

test('manifest has what Chrome needs to offer installing, with existing icons', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.equal(m.name, 'Piano Practice');
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './', 'relative, so it works on GitHub Pages and localhost');
  for (const icon of m.icons) {
    const [w, h] = pngSize(read(icon.src));
    assert.equal(`${w}x${h}`, icon.sizes, icon.src);
  }
  assert.ok(m.icons.some((i) => i.sizes === '512x512'));
});

test('the Windows icon has 256, 64, 48, 32 and 16 px frames', () => {
  const ico = read('icons/piano-practice.ico');
  assert.equal(ico.readUInt16LE(2), 1, 'icon type');
  const n = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < n; i++) sizes.push(ico[6 + i * 16] || 256);
  assert.deepEqual(sizes, [256, 64, 48, 32, 16]);
});

test('the offline copy lists every app file that exists, and is named after the version', () => {
  const sw = read('sw.js').toString();
  const cache = /const CACHE = '([^']+)'/.exec(sw)[1];
  assert.equal(cache, 'piano-practice-' + VERSION);
  const shell = [...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]);
  for (const f of shell) if (f !== './') assert.ok(existsSync(new URL(f, root)), `${f} is listed but missing`);
  for (const js of readdirSync(new URL('js/', root)).filter((f) => f.endsWith('.js'))) {
    assert.ok(shell.includes('js/' + js), `js/${js} is missing from the offline list in sw.js`);
  }
});

test('creator card data uses only https links (mailto for feedback)', () => {
  const a = JSON.parse(read('brand/about.json'));
  assert.equal(a.name, 'Reda Izo');
  for (const k of ['website', 'repo', 'sponsor', 'coffee']) assert.match(a[k], /^https:\/\//, k);
  assert.match(a.feedback, /^mailto:/);
});
