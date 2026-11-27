// SPDX-License-Identifier: GPL-3.0-or-later
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../js/version.js';
import { renderMarkdown } from '../js/markdown.js';
import { releaseNotes } from '../tools/release-notes.mjs';

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('version is the same in package.json, js/version.js and the latest CHANGELOG release', () => {
  const pkg = JSON.parse(read('../package.json'));
  assert.equal(pkg.version, VERSION);
  const latest = /^## \[(\d+\.\d+\.\d+)\]/m.exec(read('../CHANGELOG.md'));
  assert.equal(latest[1], VERSION);
});

test('release notes come from the matching CHANGELOG section', () => {
  const notes = releaseNotes(read('../CHANGELOG.md'), 'v' + VERSION);
  assert.match(notes, /^### (Added|Changed|Fixed|Removed)/);
  assert.doesNotMatch(notes, /## \[/);
  assert.match(notes, /Full changelog\*\*: https:\/\/github\.com\/izored\/piano-practice\/compare\//);
  assert.throws(() => releaseNotes(read('../CHANGELOG.md'), '9.9.9'));
});

test('markdown: headings, lists, tables, code and links; HTML and scripts are escaped', () => {
  const html = renderMarkdown('# Title\n\nSome **bold** and `code` and [a link](GUIDE.md).\n\n- one\n- two\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n<script>alert(1)</script>\n\n[x](javascript:alert(1)) <https://example.com>', 'docs/');
  assert.match(html, /<h2 id="title">Title<\/h2>/);
  assert.match(html, /<b>bold<\/b>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /href="docs\/GUIDE\.md"/);
  assert.match(html, /<ul><li>one<\/li><li>two<\/li><\/ul>/);
  assert.match(html, /<td>1<\/td><td>2<\/td>/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /href="https:\/\/example\.com"/);
});

test('the user guide renders', () => {
  const html = renderMarkdown(read('../docs/GUIDE.md'), 'docs/');
  assert.match(html, /user guide/);
  assert.ok(html.length > 5000);
});
