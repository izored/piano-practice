# Piano Practice

A local practice app for a real digital piano over MIDI. It shows falling notes and an 88-key
keyboard, and in **wait mode** it waits until you play the right keys. Works with any MIDI file;
it ships with the *La La Land x Up* medley.

## Run it

Needs [Node.js](https://nodejs.org) 18 or newer (no packages to install).

```
npm start
```

Then open **http://localhost:8765** in **Chrome** (or Edge). Allow MIDI when Chrome asks.
Stop the server with `Ctrl+C`. (`node server.js` does the same as `npm start`.)
Port taken? `$env:PORT=8766; npm start` in PowerShell.

## Practising

- **Wait mode**: the notes flow at the chosen tempo and stop at each note or chord until you play it.
  Chords count when all their keys are down together, in any order. Playing ahead is fine: the
  cursor jumps to you. Wrong keys light up red and never advance.
- **Strict** (on by default): a wrong key that is still held stops a chord from counting.
  When you practise one hand, the other hand's notes are never counted as wrong, so you can play along.
- **Hands**: Right / Left / Both. The other hand is shown faded.
- **Bars**: choose a range; **Loop** repeats it.
- **Tempo**: 30-100% of the file's tempo.
- **Look ahead**: how many bars of falling notes you see. **Zoom keys**: show only the keys the piece uses (bigger keys).
- No piano at hand? Click the on-screen keys.

Colours: right hand blue, left hand amber, correct green, wrong red.

Keyboard shortcuts: `R` restart · `←` back one note · `→` skip a note · `1` `2` `3` right/left/both ·
`L` loop on/off · `[` `]` tempo -/+ 5%.

## Other pieces

- Copy any `.mid` file into the `my-pieces/` folder and reload the page. This folder is git-ignored,
  so scores you don't own the rights to are never published. A PDF with the same name is opened by the PDF button. **Or**
- click **Open MIDI…** (or drop a file on the page). Opened files are kept in this browser.

`pieces/` holds the demo pieces that ship with the app (public-domain melodies in simple arrangements;
regenerate them with `node tools/make-demos.mjs`).

Hands are detected automatically: files with two or more tracks use one part per track (the higher
part is the right hand); a single track with several channels uses channels; a single
track with one channel is split at middle C. If it is wrong, use **Hands…** to choose per part
or move the split point. The choice is saved per piece.

From sheet music: in MuseScore, *File → Export → MIDI*. For a PDF you need a MIDI or MusicXML version
first (for example from MuseScore's PDF import), and check it: optical recognition makes mistakes.

To see what the app makes of a file: `npm run inspect -- pieces/your-file.mid --bars`

## Piano not showing up

Click **Help** in the app: it shows what Chrome sees and the last messages from your piano.
Short version: use a **USB cable** (Bluetooth MIDI often doesn't appear in Chrome on Windows), allow MIDI in
the site settings, close other apps that use the piano's port (DAWs such as Studio Pro), then click **Retry**.

## Notes on the La La Land x Up file

This arrangement is not part of the repository (copyright). Locally, `my-pieces/lalaland-up-1.mid` is a copy of `lalaland-up-1.mid`, left as exported. Where it disagrees with the PDF:

- **Bar 45, right hand, beat 1**: the PDF has E5 + G6; the MIDI has E6 + G7 (an octave higher).
- **Bar 11, right hand**: the PDF shows a half note D (the bar is a beat short); the MIDI holds it as a dotted half.

The file has no tempo marking: 120 BPM is MuseScore's default, and the 60 BPM in the last bar is the fermata.

## Project layout

```
server.js          static server + /api/pieces listing (localhost only)
index.html, css/   page and styles
js/midifile.js     MIDI file reader
js/piece.js        notes, hands, bars, tempo map
js/wait-mode.js    wait-mode engine (no DOM, tested in Node)
js/midi-input.js   Web MIDI devices and messages
js/keyboard.js     key layout + keyboard drawing
js/waterfall.js    falling notes
js/app.js          UI wiring
pieces/            MIDI files shown in the piece list
test/              npm test
```

## License

Copyright (C) 2026 izored

This program is free software: you can redistribute it and/or modify it under the terms of the
GNU General Public License as published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version. See [LICENSE](LICENSE).

In short: anyone may use, study, change and share this app. If you share a changed version, you must
share its source code too, under the same licence, for free.
