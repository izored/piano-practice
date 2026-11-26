# Changelog

All notable changes to Piano Practice are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/). Each release on GitHub takes its notes from its section below.

## [Unreleased]

## [0.2.0] - 2026-11-26

### Added

- **Play-along mode**: the music runs in time at your tempo after a one-bar count-in, and every note is judged *on time*, *early*, *late* or *missed*; stray keys count as *wrong*. Falling notes turn green when you hit them, labels show how early or late you were, and each pass ends with a summary that tells you if you tend to rush or drag.
- **Per-bar stats**: every bar you finish is saved per piece and per hand. A colour strip shows where the mistakes are (brighter means more), and **Practise next** suggests the weakest bars as a loop. Click a bar to loop it, drag to loop several.
- **Listen**: press **H** (or Space in wait mode) to hear this phrase, the loop range or the whole piece, then carry on exactly where you were. **Hear before each pass** plays it first on every loop (call and response).
- **Sound output**: the computer speakers, or your digital piano over MIDI so it plays with its own sound. **Other hand plays** accompanies you while you practise one hand. Metronome with accented downbeats.
- **Record and export**: record what you play (pedals included), play the take back on the piano, save it as a `.mid` file; save any bar range as a `.mid` file for Studio Pro, MuseScore or the piano.
- **Sheet music**: notation drawn from the piece for any MIDI file, with the current bar highlighted and the notes to play coloured by hand. A **PDF** button opens the original sheet at the right page when one sits next to the piece.
- Public-domain demo pieces: *Ode to Joy* (Beethoven) and a five-finger warm-up.
- In-app **Guide** and **What's new**, a user guide in `docs/GUIDE.md`, and a hosted version on GitHub Pages.
- Links that open the app on a piece, bars, hands, mode and tempo, to share a practice setup (for example `?piece=demo-ode-to-joy&from=9&to=12&hands=RL`).

### Changed

- Your own pieces go in the `my-pieces/` folder, which git ignores, so copyrighted scores are never published. `pieces/` holds only the demo pieces.
- Licensed under the GNU GPL v3 or later: anyone may use and change the app, and shared changes must stay free.

### Fixed

- The local server no longer crashes on a request containing a NUL byte, and blocks `.git` in any letter case.
- Timing: clicks are scheduled on the audio clock, key presses are compensated for audio and display delay, and loops keep an even beat.
- Stopping sound no longer lifts the sustain pedal on the piano.

## [0.1.0] - 2026-11-26

### Added

- Web MIDI connection with a device picker, connection status and a troubleshooting help panel with a live MIDI monitor.
- Loads any MIDI file; hands come from tracks, channels or a pitch split, and can be reassigned per piece.
- **Wait mode**: waits until you play the right note or chord (any order, all keys held together); wrong keys are shown and never advance.
- 88-key on-screen keyboard with one colour per hand, and falling notes with bar lines.
- Practice controls: right hand, left hand or both; bar range with loop; tempo 30-100%; look-ahead; bigger keys; note names.

[Unreleased]: https://github.com/izored/piano-practice/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/izored/piano-practice/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/izored/piano-practice/releases/tag/v0.1.0
