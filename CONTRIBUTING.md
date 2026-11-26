# Contributing

Thanks for helping. Piano Practice is plain HTML, CSS and JavaScript modules with no build step and
no dependencies (VexFlow is vendored), so you only need [Node.js](https://nodejs.org) 18 or newer.

## Develop

```
npm start     # http://localhost:8765
npm test      # all tests, in Node, no browser needed
```

- Engines and models are pure JavaScript and tested in Node: `js/wait-mode.js`, `js/play-along.js`,
  `js/stats.js`, `js/export.js`, `js/notation.js`, `js/piece.js`, `js/midifile.js`, `js/midi-writer.js`.
- `test/app-smoke.test.mjs` boots the real `js/app.js` against a fake DOM and drives it; keep it passing.
- Test on a real piano in Chrome before you open a pull request that touches MIDI or timing.
- Never commit copyrighted scores. Demo pieces must be public domain (and your own arrangement);
  personal pieces go in the git-ignored `my-pieces/` folder.
- New source files start with `// SPDX-License-Identifier: GPL-3.0-or-later`.

## Changelog

Every change that users notice gets a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md),
in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) sections *Added*, *Changed*, *Fixed*, *Removed*.
Write for players, not for programmers.

## Release

Versions follow [Semantic Versioning](https://semver.org/). To release version `X.Y.Z`:

1. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD`, add a new empty
   `## [Unreleased]` above it, and update the compare links at the bottom.
2. Set the version in `package.json` and `js/version.js` (`npm test` checks that they match the changelog).
3. Commit, tag and push:
   ```
   git commit -am "Release X.Y.Z"
   git tag vX.Y.Z
   git push origin main --tags
   ```
4. The **Release** workflow (`.github/workflows/release.yml`) runs the tests and creates the GitHub release
   with the notes from that version's changelog section (`node tools/release-notes.mjs vX.Y.Z` shows them).

The app shows the same changelog under *What's new*, and highlights the version badge until it has been read.

## Licence

By contributing you agree that your contribution is licensed under the GNU GPL v3 or later, like the rest of the project.
