# Changelog

All notable changes to Piano Practice are listed here.

## [0.6.1] - 2026-12-03

### Fixed

- **Repeat until I choose others** repeats a Listen too. A Listen you start (*Listen first*, `H`, or play in Learn) plays again and again until you stop it (`Esc`, `H` or *Stop listening*): hear a piece for as long as you like before you play it. It played once before.

### Changed

- Play in Learn, with Repeat on, goes round the bars you chose, from the bar you are in.
- Choose other bars while a Listen repeats and it carries on with those. Turn Repeat off and this round is the last.
- *Hear it first* still plays once, then it is your turn. To play the bars once in time, use *Play in time*.

## [0.6.0] - 2026-12-03

### Added

- **BPM and a metronome next to the speed.** In the dock: the click on or off (`M`), with a light that blinks on every beat (blue on beat 1), and the BPM, beats a minute.
- **Tempo**, opened from the BPM: type a BPM or step it with − and +, **tap the beat** to set it, *Click on every beat*, and *the notes in between too* for softer clicks on the eighths. It says what a beat is in your piece.
- The click plays while you listen too, not only in Play in time.

### Changed

- **The speed goes up to 300%** (it stopped at 100%). Some files are slower than the music: a MIDI with no tempo plays at 60.
- The speed multiplies every tempo of the file, so a piece that slows down or speeds up still does, and the click follows it. When the tempo changes inside the bars you chose, *Tempo* shows from what to what.
- The BPM is the middle tempo of the bars you chose, and it counts the beat musicians count: a dotted quarter in 6/8, 9/8 and 12/8 (2 clicks in a 6/8 bar, it was 6), a half note in 2/2.
- `[` and `]` step the speed to the next multiple of 5. After a round, *Try faster* stops at 100%, and goes past it only if you did.

## [0.5.2] - 2026-11-27

### Fixed

- During a Listen, playing or paused, the back and skip buttons next to play (and the arrow keys) jump a bar back or forward. They did nothing before.

## [0.5.1] - 2026-11-27

### Fixed

- In Learn, the play button and `Space` play from the bar you are in to the end of the bars you chose, then it is your turn again. They stopped after two bars, even with the whole piece chosen.

## [0.5.0] - 2026-11-27

### Added

- **A new look, "Music Stand":** a white page, black ink, sky blue for the right hand and "now", warm amber for the left hand, the Inter typeface, and big buttons. Every screen is redesigned; every feature, shortcut and link option works as before.
- **Home:** continue where you left off, the bars worth a few minutes, your pieces and *Add a piece*. The app opens here; a link that sets up practice still opens Practice.
- **Connect your piano**, the first time: three steps and a line that says when your piano is heard. **It's not showing up** is now a page of its own, with what the browser sees and the keys that get through.
- Settings › Screen › **Look**: Light, Dark, or Like this computer (the default).
- The pass summary in Play in time is a card with your score, your timing and a next step (a little faster, or slower).
- A new app icon: three notes climbing, on sky blue.
- The big play button is there in Learn too: it plays this phrase for you, like `Space`.
- Click outside a panel to close it.
- Home has a footer with who made Piano Practice, the links and the licence.
- The demo pieces show their titles: *Ode to Joy* by Beethoven and the *Five-finger warm-up*.

### Changed

- The words are the ones a learner would use: *Learn* and *Play in time* (was Wait and Play-along), *Speed*, *Listen first*, *Which hand is which*, *Record yourself*, *Forget the slips in this piece*.
- Practice shows five things: Hands, play, speed, the bars being repeated and Listen first. Choose bars, Listen first, Sound and pedal, and Record yourself open as panels. *Sheet music* or *Falling notes* is a switch by the title.
- Strict, note names, bigger keys and bars ahead moved to Settings (Practice and Screen); the click on every beat is in Sound.
- Keys pressed on Connect or It's not showing up, to try the piano, no longer count in the bar stats.
- In Play in time, **Hear it first** sits in the dock: the app plays the bars before each round, then it is your turn.
- A new speed applies at once while Listen plays. `Space` or play pauses a Listen and carries on from the same note; `H` or `Esc` stops it.
- Under the hood, the interface is one module per screen and panel (`js/ui/`), on design tokens (`css/tokens.css`).

## [0.4.0] - 2026-11-27

### Added

- **Sustain pedal.** Each piece has a pedal choice next to *Sound*: **as written** (the pedal in the MIDI file), **suggested** (the default when the file has no pedal), or **none**.
  - Listen and *Other hand plays* now press the pedal, on the piano or the speakers, so the music sounds legato the way a pianist plays it.
  - The sheet shows the pedal under the left hand: *Ped.* and a line, with a notch where it changes. A suggested pedal is drawn in grey.
  - The falling notes get a pedal lane: pedal blocks come down like notes, and a **Pedal** key next to the keyboard shows when the pedal is wanted and when your foot presses it.
  - **Suggested pedal** for pieces without one: it changes where the left-hand harmony changes, holds over tied chords and broken chords, and lifts when the left hand rests.
  - Sostenuto and soft pedals in a file are played too, and *Bars .mid* exports keep the pedal.
- Link option `pedal=file|auto|off`.

## [0.3.0] - 2026-11-27

### Added

- **Settings** (top bar): a first set of options, the creator card and the credits.
- **Keep playing in the background** (Settings › Playback): Listen, *Other hand plays*, the metronome, play-along and your takes carry on, on the piano or the speakers, while you look at another window. Off by default.
- **Use as an app, if you want** (Settings › Use as an app): install Piano Practice from Chrome or Edge for its own window and icon (it then also opens without a connection), or on Windows put it in the Start menu and start it with Windows. Nothing changes unless you choose it; the [guide](docs/GUIDE.md#use-it-as-an-app-optional) shows how, and how to undo it.
- **Made by** card and credits in Settings, and a Sponsor button on GitHub.
- A **Piano and MIDI FAQ** in the guide and more answers in *Help*, learned while setting up a Dynatone DSP-105: charge-only USB cables, the *USB to Host* port, Dual / Layer and Split voices, Local Control, and why no audio driver is needed.
- The app icon.

### Fixed

- A piano with a Dual / Layer voice sends every key twice, on two MIDI channels. Each key now counts once, so play-along no longer counts the copy as a wrong key.
- The piano is still recognised when Windows renames it after you plug it into another USB port (for example "2- DYNATONE Digital Piano").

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

[0.6.1]: https://github.com/izored/piano-practice/compare/v0.6.0...v0.6.1
[0.6.0]: https://github.com/izored/piano-practice/compare/v0.5.2...v0.6.0
[0.5.2]: https://github.com/izored/piano-practice/compare/v0.5.1...v0.5.2
[0.5.1]: https://github.com/izored/piano-practice/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/izored/piano-practice/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/izored/piano-practice/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/izored/piano-practice/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/izored/piano-practice/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/izored/piano-practice/releases/tag/v0.1.0
