// SPDX-License-Identifier: GPL-3.0-or-later
// Prints the release notes of one version from CHANGELOG.md (used by .github/workflows/release.yml).
// Usage: node tools/release-notes.mjs v0.2.0
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The body of "## [version]" in a Keep-a-Changelog file, plus a "Full changelog" link. */
export function releaseNotes(changelog, version) {
  const v = String(version).replace(/^v/, '');
  const text = changelog.replace(/\r\n?/g, '\n');
  const head = new RegExp(`^## \\[${v.replace(/\./g, '\\.')}\\][^\\n]*$`, 'm');
  const m = head.exec(text);
  if (!m) throw new Error(`No "## [${v}]" section in CHANGELOG.md`);
  const rest = text.slice(m.index + m[0].length);
  const next = rest.search(/^## \[|^\[[^\]]+\]: /m);
  const body = (next < 0 ? rest : rest.slice(0, next)).trim();
  const link = new RegExp(`^\\[${v.replace(/\./g, '\\.')}\\]: (\\S+)`, 'm').exec(text);
  const compare = link && /\/compare\//.test(link[1]) ? `\n\n**Full changelog**: ${link[1]}` : '';
  return body + compare + '\n';
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const version = process.argv[2];
  if (!version) {
    console.error('Usage: node tools/release-notes.mjs v1.2.3');
    process.exit(1);
  }
  process.stdout.write(releaseNotes(readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8'), version));
}
