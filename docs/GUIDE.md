# Piano Practice: user guide

Piano Practice helps you learn a piece on your own digital piano. It listens to your piano over MIDI,
shows what to play (falling notes, a keyboard and sheet music), waits for you or plays along in time,
can play the music on your piano for you to hear, and remembers which bars give you trouble.

## Get started

1. **Open the app in Chrome or Edge** (Web MIDI works there, not in Firefox or Safari).
   - Online, nothing to install: <https://izored.github.io/piano-practice/>
   - Or on your computer: install [Node.js](https://nodejs.org) 18 or newer, then in the project folder run `npm start` and open <http://localhost:8765>.
2. **Connect your piano** with a USB cable (the piano's *USB to Host* port) and switch it on.
3. **Allow MIDI** when Chrome asks. The pill at the top right turns green: *Connected: your piano*.
   Press a key: it lights up on the screen keyboard.
4. **Pick a piece** in the list at the top. The demos are *Ode to Joy* and a five-finger warm-up.

No piano at hand? Click the keys of the on-screen keyboard.

## A practice session that works

Learning goes faster in small steps: hear it, play one hand slowly, add the other hand, then speed up.

1. **Choose 2 to 4 bars** in *Bars* (or click a bar in the strip, drag to choose several). Keep *Loop* on.
2. **Hear it first.** Press **♪ Listen** (or `H`). Set *Sound* to your piano and the piano plays it with its own sound,
   while the notes fall and the keys light up. When it ends you are back exactly where you were.
3. **One hand, slowly, in wait mode.** Choose *Right*, tempo 50-60%. The music waits at every note until you play it.
4. **Let the app play the other hand.** Tick *Other hand plays*: you play the right hand, the app plays the left.
   Then swap.
5. **Both hands, still in wait mode.**
6. **Play-along.** Switch the mode to *Play-along* and press `Space`. After a bar of clicks the music runs in time.
   Each note is judged *on time*, *early*, *late* or *missed*. When a pass is above 90%, raise the tempo by 5-10%.
7. **Fix the weak bars.** The strip above the sheet shows where the mistakes are; *Practise next* suggests the loops.
8. **Record yourself** (● Rec), then listen back (▶ Take). You hear things you miss while playing.

Tip: tick **Hear before each pass** for call and response: the app plays the loop, then it is your turn, again and again.

## The screen

| Part | What it shows |
|---|---|
| Top bar | the piece, *Hands…* (which part is which hand), the MIDI connection and *Help* |
| Controls | mode, hands, bars and loop, tempo, Listen, sound, record and export, view options |
| Status line | the bar you are in and the next notes (wait mode), or your score (play-along) |
| Bar strip | one cell per bar: brighter = more mistakes, outlined = not practised yet; the ring is the current bar |
| Sheet | the music around the current bar, the bar highlighted, the notes to play now in colour |
| Falling notes | notes come down towards the keys; bar numbers on the left; the other hand is faded |
| Keyboard | the keys to play now, in the hand's colour |

Colours: **blue** = right hand, **amber** = left hand, **green** = correct, **red** = wrong.

## Wait mode

The music flows at your tempo and stops at each note or chord until you play it.

- A chord counts when **all its keys are down together**, in any order.
- A repeated note must be **pressed again**; holding it from before does not count.
- **Wrong keys** turn red and never move the music on. With *Strict* on, a wrong key you are still holding stops the chord from counting.
- When you practise one hand, keys of the **other hand** are never wrong, so you can play hands together if you like.
- Playing ahead is fine: the music jumps to you. `←` goes back one note, `→` skips one.

## Play-along

The music runs in time. Press `Space` (or *Start*) to begin; one bar of clicks counts you in.

- Each note you should play is judged when you press its key: **on time**, **early** or **late** (the label shows by how many milliseconds), or **missed** if you don't play it. A key that matches no note is **wrong**.
- The timing window grows at slow tempos, so slow practice is not judged harder than it should be.
- After each pass you get a summary: the percentage (wrong keys count against it) and whether you tend to **rush** or **drag**.
- *Metronome* (`M`) clicks on every beat; the first beat of the bar is accented.

## Listen

Press **♪ Listen** or `H` (in wait mode `Space` also works) to hear:

- *this phrase*: the bar you are in and the next one,
- *the loop range*, or
- *the whole piece*.

Tick *my hand only* to hear just the hand you are practising. It plays at your practice tempo on the *Sound* output.
Press `Space`, `H` or `Esc` to stop. Afterwards you continue at the same note (wait mode), or the pass starts again (play-along).

## Sound and your piano

*Sound* chooses where the app plays notes: **Computer speakers** or a **MIDI output**, usually your piano.
With the piano selected, the piano plays the music with its own sound: Listen, *Other hand plays* and your recordings.

- *Test* plays a short chord on the chosen output.
- The volume slider sets how loud the app plays. Very quiet notes in a file are lifted so you can still hear them.
- The speakers need **one click on the page** before the browser lets them make sound.
- Some pianos send the notes they receive straight back. The app recognises this echo and does not score it.
- When the app stops, it releases only the notes it played and lifts only a pedal it pressed itself.
- On many pianos the app's pedal and your own foot pedal act on the same sustain. If you pedal yourself, choose
  **No pedal** for the piece, so the app does not lift or press it while you play.

## Sustain pedal

Next to *Sound*, each piece has a pedal choice:

- **Pedal as written**: the pedal stored in the MIDI file. Many files have none (the menu then says so). This is the
  default for files that have a pedal.
- **Suggested pedal**, the default for files without one: the app works out a pedal for you. It changes where the left-hand harmony changes (usually once
  a bar), holds over tied and broken chords, and lifts when the left hand rests. A good starting point; your teacher or
  your ear may prefer other changes.
- **No pedal**.

What it does:

- **Listen** and **Other hand plays** press the pedal while the app plays, on the piano or the speakers. With the piano
  as *Sound*, the pedal also holds the notes you play, as if someone pressed it for you (choose **No pedal** if you
  pedal yourself). The status line shows **Ped.** while the app holds it.
- The **sheet** shows the pedal under the left hand: *Ped.*, a line while it is down, and a notch where it changes
  (lift and press again just after the new notes). A suggested pedal is drawn in grey.
- The **falling notes** get a pedal lane at the right: pedal blocks come down like notes, with a small gap where the
  pedal changes (lighter when suggested). Next to the keyboard, the **Pedal** key gets an outline when the music wants
  the pedal down, and lights up when your foot presses it (grey when the app holds it).
- **⤓ Bars .mid** keeps the pedal in the file, and **● Rec** records your own pedal.

## Your bar stats

Every bar you finish is saved for each piece and hand, in this browser only.

- Wrong keys and missed notes count fully; early, late and long hesitations count half.
- The score is a moving average, so getting better shows quickly.
- *Practise next* suggests loops around the weakest bars for the hands you selected. Click one to loop it.
- *Reset stats* forgets the stats of the current piece.

## Record and export

- **● Rec** records what you play, pedals included. In play-along the take starts with the count-in, so the bars line up when you open the file in a DAW.
- **▶ Take** plays the recording back on the *Sound* output, for example the piano.
- **⤓ Take .mid** saves the recording as a MIDI file.
- **⤓ Bars .mid** saves the selected bars of the piece (both hands) as a MIDI file, for Studio Pro, MuseScore or the piano.

## Sheet music

The sheet shows a line of bars around the bar you are in. It is drawn from the piece's MIDI data, so it works for any
piece, but it is a **simplified transcription**: one voice per hand (a note held under moving notes of the same hand is shortened), notes quantised to 32nds, no triplets, fingering or dynamics.
Untick *Sheet* to get more room for the falling notes.

When you run the app yourself and a PDF with the same name sits next to the piece (for example `my-pieces/song.mid` and `my-pieces/song.pdf`),
a **PDF** button opens it. To jump to the right page, add `my-pieces/song.json` with the first bar of each page:

```
{ "pdfPages": [1, 34, 58] }
```

## Your own pieces

- When you run the app yourself (`npm start`), put `.mid` files in the **`my-pieces/`** folder and reload the page. This folder is never published: keep scores you don't own the rights to there.
- Or, also in the online version, click **Open MIDI…** or drop a file on the page. It is kept in this browser.
- **Hands…** sets which part of the file is which hand. Files with two or more tracks get one part per track (the higher one is the right hand); one track with several channels uses the channels; one track with one channel is split at a pitch you choose.

Where to get MIDI files: in MuseScore, *File → Export → MIDI*. From a PDF you need a MIDI or MusicXML version
first, for example with MuseScore's PDF import. Check the result against the PDF: optical recognition makes mistakes.

To see what the app makes of a file: `npm run inspect -- my-pieces/song.mid --bars`

## Settings

Click **Settings** in the top bar.

- **Keep playing when Piano Practice is in the background.** Normally Listen, *Other hand plays*, the metronome,
  play-along and takes pause as soon as you switch to another window, so nothing plays on its own. Tick this to let
  them carry on, for example while you read the PDF or watch a lesson in another window.
- **Use as an app** (optional, see below).
- **Made by** and **Credits**: who made the app, where to send feedback, and the open-source parts it uses.

## Use it as an app (optional)

Piano Practice works in a normal browser tab, and that is the default. If you would rather have it in its own window
with its own icon, there are two ways. You can undo both.

### Install it from Chrome or Edge

1. Open Piano Practice in Chrome or Edge.
2. Click **Settings › Install Piano Practice**, or the install icon at the right of the address bar.
3. Piano Practice opens in its own window, with an icon on the desktop and in the Start menu. It also opens when you
   are offline.

To remove it: in the Piano Practice window, click **⋮** (top right) › **Uninstall Piano Practice**.

### Windows: Start menu and start with Windows

This is for when you run Piano Practice on your own computer (with `npm start`, see the README).

1. Open the Piano Practice folder in File Explorer.
2. Click the address bar, type `powershell` and press **Enter**. A blue or black window opens in that folder.
3. Type `npm run shortcuts` and press **Enter**.

You now have **Piano Practice** in the Start menu and on the desktop. It opens in its own window, and the small local
server it needs starts by itself when you sign in to Windows. Start menu replacements such as Start11, and Windows
search, find it too.

| To… | Type |
|---|---|
| not start it when you sign in | `npm run shortcuts -- -NoStartup` |
| also open the window when you sign in | `npm run shortcuts -- -OpenAtSignIn` |
| skip the desktop icon | `npm run shortcuts -- -NoDesktop` |
| remove everything again | `npm run shortcuts -- -Remove` |

If something does not start, the server writes what happened to `%LOCALAPPDATA%\PianoPractice\server.log`.

## Share a practice setup

Add options to the app's address to open it on a piece, bars, hands, mode and tempo:

```
https://izored.github.io/piano-practice/?piece=demo-ode-to-joy&from=9&to=12&hands=RL&mode=wait&tempo=70
```

`piece` is the file name without `.mid`, `hands` is `R`, `L` or `RL`, `mode` is `wait` or `play`.
`pedal` is `file` (as written), `auto` (suggested) or `off`.
`open=settings`, `open=guide`, `open=news` or `open=help` opens that panel.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | play-along: start / pause · wait mode: Listen · during Listen: stop |
| `H` | Listen / stop |
| `Esc` | stop Listen |
| `W` / `P` | wait mode / play-along |
| `1` `2` `3` | right hand / left hand / both |
| `R` | restart the range |
| `←` `→` | back one note / skip one note (wait mode) |
| `L` | loop on / off |
| `M` | metronome on / off |
| `[` `]` (or `-` `+`) | tempo −5% / +5% |

## Troubleshooting

**The piano does not show up.** Click *Help*: it lists what Chrome sees and the last messages from your piano.
See also the [Piano and MIDI FAQ](#piano-and-midi-faq).
Use a USB cable (Bluetooth MIDI often does not appear in Chrome on Windows), allow MIDI in the site settings
(the icon left of the address bar), close other programs that use the piano (DAWs such as Studio Pro), then click *Retry*.

**No sound from the speakers.** Click the page once, then *Test*. Check that *Sound* is set to *Computer speakers*.

**The piano does not play.** Choose the piano in *Sound* and press *Test*. If another program has the piano's port, close it and choose the piano again.

**Timing feels late.** Close other heavy tabs. The app already corrects for the audio and display delay.

## Piano and MIDI FAQ

Answers learned while connecting a Dynatone DSP-105 to a Windows PC. Many apply to other digital pianos too; menus and channel numbers differ between models, so check your piano's manual.

**Do I need a driver?** Usually not. A piano that says *USB MIDI* or *class compliant* works with Windows' own driver.
In Device Manager it shows up under *Sound, video and game controllers* or *Software components*.

**Nothing at all shows up, not even an error in Windows.** The cable probably only charges (many phone cables do).
Use a cable that carries data, such as a printer cable. Plug it into the piano's **USB to Host** port (square USB-B or
USB-C), not the flat **USB memory / USB to Device** port, which is for USB sticks. Switch the piano off and on with the
cable plugged in.

**Windows calls it "2- DYNATONE Digital Piano" now.** Windows numbers a device again when you plug it into another USB
port. Piano Practice treats it as the same piano. Old entries pile up as hidden "ghost" devices; if ports stop
appearing, open Device Manager › View › Show hidden devices and remove the greyed-out entries of your piano.

**Help shows no messages when I press keys.** First make sure you are pressing keys while you watch the list. If it stays
empty, another program has the piano's port: close DAWs (Fender Studio Pro, formerly Studio One…), piano apps and
other browser tabs that use MIDI, then click *Retry*.

**Every key shows twice in Help, on two channels.** The piano's **Dual / Layer** voice is on: the piano sends the main
voice on one channel and the layer on another (on the Dynatone, channel 1 and channel 2). Piano Practice counts each key once, so you can leave it, or press the
Dual / Layer button to turn it off.

**The lower half of the keyboard shows a different channel.** That is the **Split** voice (channel 3 on the Dynatone). Piano Practice listens
to every channel, so both halves work. (In a DAW set to channel 1 only, the lower half would go silent.)

**Should Local Control be on or off?** On. You want to hear your piano while you practise. Local Control *off* only makes
sense when you play a DAW's virtual instruments from the keys. On some Dynatone models it is *SETUP* + the highest key;
check your manual.

**Do I need ASIO4ALL or other audio drivers?** No. Piano Practice uses only MIDI. Audio drivers, sample rates, buffer
sizes and the Windows microphone privacy switch matter for recording or playing a DAW's sound, not here.

**I want to hear the app on the piano.** Choose the piano in **Sound**: the app sends notes over MIDI and the piano plays
them with its own sound. Don't set the piano's *USB audio* as the Windows sound output for this: cheap USB audio in a
piano can crackle, and MIDI has no such problem.

**The speakers crackle.** Audio programs that add virtual sound devices (for example game headset software) can take over
the outputs; remove or disable them and pick your real headphones or speakers in Windows. A *Balanced* power plan can
also cause dropouts on some PCs; the *High performance* plan may help.

## Privacy

Everything stays on your computer. Settings, stats and opened files are kept in this browser's storage;
nothing is sent anywhere.
