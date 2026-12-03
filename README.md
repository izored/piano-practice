# Piano Practice

Learn a piece on your own digital piano. Piano Practice listens to your piano over MIDI, shows what to
play (falling notes, an 88-key keyboard and sheet music), waits for you or plays along in time, plays
the music on your piano so you can hear it first, and remembers which bars give you trouble.

![Piano Practice on Ode to Joy in Learn: the sheet music with bar 9 on light blue and a suggested pedal, the line that says what to play with each hand, the bar strip, the dock with Hands, play and speed, and the keyboard with the keys to play in blue and amber](docs/screenshot.png)

| Home | Falling notes | Sound and pedal |
|---|---|---|
| ![Home: continue where you left off, the bars worth a few minutes, your pieces, and a footer with who made it](docs/screenshot-home.png) | ![The falling notes coming down to the keys, right hand in blue, left hand in amber, with the pedal lane](docs/screenshot-notes.png) | ![The Sound and pedal panel over Practice: this computer or your piano, volume, the click on every beat, and the pedal as written, suggested or none](docs/screenshot-sound.png) |

**Use it now:** <https://izored.github.io/piano-practice/> in Chrome or Edge, with your piano connected by USB.
Nothing to install, and nothing leaves your computer. If you like, it can also run as an app with its own window
and icon (see [Use it as an app](docs/GUIDE.md#use-it-as-an-app-optional)).

## What it does

- **Learn** (wait mode): the music waits at every note or chord until you play it. Chords count in any order; wrong keys are shown and never move on.
- **Play in time** (play-along): the music runs in time after a count-in; each note is judged on time, early, late or missed, with a pass summary that tells you if you rush or drag.
- **Listen first**: hear the phrase, the bars you chose or the whole piece (on your piano, with its own sound), then carry on where you were. *Play it for me before each round* for call and response.
- **Hands**: right, left or both; *The other hand plays along* while you practise one hand.
- **Bars, speed and tempo**: repeat any bars, speed 30-300%, set the BPM or tap it, and a metronome that follows the tempo changes of the piece.
- **Bar stats**: a strip shows where you slip and suggests the bars worth repeating next; Home shows them too.
- **Sheet music** drawn from the piece, with the current bar highlighted, plus the original PDF if you have it.
- **Sustain pedal**: as written in the file or suggested, played by Listen and shown on the sheet and in the falling notes.
- **Record and export**: record yourself (pedals included), play the take back on the piano, save takes and bar ranges as `.mid` files for Studio Pro, MuseScore or the piano.
- **Any MIDI file**: demo pieces included; add your own from Home, and say which hand is which.
- **A calm look for every age**: white page, black ink, sky blue for the right hand, amber for the left, big buttons and plain words. Light, dark, or like your computer.

## Run it on your computer

Needs [Node.js](https://nodejs.org) 18 or newer. No packages to install.

```
npm start
```

Then open <http://localhost:8765> in Chrome and allow MIDI when asked. `Ctrl+C` stops the server.
Port taken? In PowerShell: `$env:PORT=8766; npm start`.

## Documentation

- **[User guide](docs/GUIDE.md)**: a practice routine, every feature, shortcuts and troubleshooting. Also in the app (*Guide*).
- **[What's new](CHANGELOG.md)**: the changes in each version. Also in the app (the version badge).
- **[Contributing](CONTRIBUTING.md)**: development, tests and how releases are made.

## Your own pieces

When you run the app yourself, put `.mid` files in the **`my-pieces/`** folder (git-ignored, so scores you don't
own the rights to are never published) and reload the page. In the online version, or anywhere, click
**Add a piece** on Home (or drop a file): it is kept in your browser. *Which hand is which* sets which part is which hand.
With the local server, a PDF with the same name gets a *PDF* button. See [Your own pieces](docs/GUIDE.md#your-own-pieces).

## Piano not showing up?

Click the piano chip in the app (*It's not showing up*): it shows what the browser sees and the keys that get through. In short: use a USB
cable that carries data (Bluetooth MIDI often does not appear in Chrome on Windows), in the piano's *USB to Host*
port, allow MIDI in the site settings, close other programs using the piano (DAWs), then click **Retry**.
More in the [Piano and MIDI FAQ](docs/GUIDE.md#piano-and-midi-faq).

## Development

```
npm test                                   # unit tests, rendering and app smoke tests (Node only, no browser)
npm run inspect -- pieces/demo-ode-to-joy.mid --bars   # what the app reads from a MIDI file
node tools/make-demos.mjs                  # rebuild the demo pieces
```

```
server.js            static server + /api/pieces (localhost only)
index.html           page shell           css/tokens.css     design tokens (light, dark)
css/components.css   pp- components       css/screens/       one stylesheet per screen or panel
js/app.js            state and engines    js/ui/             screens and panels (shell.js shows them)
js/midifile.js       MIDI reader          js/midi-writer.js  MIDI writer
js/piece.js          notes, hands, bars, tempo map
js/tempo.js          speed, BPM, beats, tap tempo, where the metronome clicks
js/wait-mode.js      wait mode            js/play-along.js   play-along and Listen engine
js/midi-input.js     Web MIDI devices     js/sound.js        speakers synth and MIDI out
js/player.js         plays notes along the clock
js/stats.js          per-bar stats        js/export.js       MIDI export
js/notation.js       MIDI to notation     js/notation-view.js  draws it with VexFlow
js/keyboard.js       keyboard             js/waterfall.js    falling notes
js/key-filter.js     one note per key     brand/about.json   the Made by card
tools/windows/       optional Windows shortcuts and icons (npm run shortcuts)
docs/                user guide           pieces/            demo pieces
my-pieces/           your pieces (not in git)
vendor/vexflow/      VexFlow 4.2.5 (MIT)  vendor/inter/      Inter 4.1 (OFL)
```

## Licence

Copyright (C) 2026 Reda Izo ([izored](https://github.com/izored))

This program is free software: you can redistribute it and/or modify it under the terms of the
GNU General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).

In short: anyone may use, study, change and share this app. If you share a changed version, you must
share its source code too, under the same licence, for free.

Third-party: [VexFlow](https://github.com/0xfe/vexflow) 4.2.5, MIT licence (`vendor/vexflow/LICENSE`), with the
embedded Bravura music font, © Steinberg Media Technologies GmbH, SIL Open Font License 1.1 (`vendor/vexflow/BRAVURA-OFL.txt`).
[Inter](https://rsms.me/inter/) 4.1 by Rasmus Andersson and the Inter Project Authors, SIL Open Font License 1.1 (`vendor/inter/OFL.txt`).
The demo pieces are public-domain melodies in simple arrangements made for this project.
