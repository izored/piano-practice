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

1. **Choose 2 to 4 bars** in *Bars* in the dock (or click a bar in the strip, drag to choose several). They repeat until you choose others.
2. **Hear it first.** Press **Listen first** (or `H`). Set *Sound* to *My piano* and the piano plays it with its own sound,
   while the notes fall and the keys light up. It repeats until you stop it (`Esc`), then you are back exactly where you were.
3. **One hand, slowly, in Learn.** Choose *Right*, speed 50-60%. The music waits at every note until you play it.
4. **Let the app play the other hand.** Turn on *The other hand plays along* in *Sound*: you play the right hand, the app plays the left.
   Then swap.
5. **Both hands, still in Learn.**
6. **Play in time.** Switch the mode to *Play in time* and press `Space`. After a bar of clicks the music runs in time.
   Each note is judged *on time*, *early*, *late* or *missed*. When a pass is above 90%, raise the tempo by 5-10%.
   Want a set tempo? Click the BPM in the dock and type it, or tap the beat.
7. **Fix the weak bars.** The bar strip shows where you slip (darker grey = more); *Practise next* in *Bars* suggests what to repeat.
8. **Record yourself** (*Record*), then listen back (*Play it back*). You hear things you miss while playing.

Tip: turn on **Hear it first** in the dock in Play in time (or *Play it for me before each round* in *Listen first*) for call and response: the app plays the bars, then it is your turn, again and again.

## The screen

| Part | What it shows |
|---|---|
| Home | continue where you left off, the bars worth a few minutes, your pieces, *Add a piece*, *Which hand is which* |
| Top bar | *Home*, *Learn* or *Play in time*, your piano (click it if it is not showing up), *Sound*, *Record*, *Settings* |
| Title | the bar you are in, the piece, *Sheet music* or *Falling notes*, *Listen first*; below the music, what to play now (Learn) or your score (Play in time) |
| Bar strip | one cell per bar: sky = the bars being repeated, darker grey = more slips; the outline is the current bar |
| Dock | *Hands*, start again, play or pause, back and skip, *Speed*, the metronome and the BPM, and *Bars* to choose what to repeat |
| Sheet | the music around the current bar, the bar on light blue, the notes to play now in blue |
| Falling notes | notes come down towards the keys; bar numbers on the left; the other hand is faded |
| Keyboard | the keys to play now, in the hand's colour |

Colours: **blue** = right hand, **amber** = left hand, **green** = correct, **red** = wrong.

## Learn

The music flows at your tempo and stops at each note or chord until you play it.

- A chord counts when **all its keys are down together**, in any order.
- A repeated note must be **pressed again**; holding it from before does not count.
- **Wrong keys** turn red and never move the music on. With *A wrong key stops the chord* on (Settings › Practice), a wrong key you are still holding stops the chord from counting.
- When you practise one hand, keys of the **other hand** are never wrong, so you can play hands together if you like.
- Playing ahead is fine: the music jumps to you. `←` goes back one note, `→` skips one.

## Play in time

The music runs in time. Press `Space` (or *Start*) to begin; one bar of clicks counts you in.

- Each note you should play is judged when you press its key: **on time**, **early** or **late** (the label shows by how many milliseconds), or **missed** if you don't play it. A key that matches no note is **wrong**.
- The timing window grows at slow tempos, so slow practice is not judged harder than it should be.
- After each pass you get a summary: the percentage (wrong keys count against it) and whether you tend to **rush** or **drag**.
- *Click on every beat* (`M`, or the metronome in the dock) clicks on every beat; the first beat of the bar is accented. See [Tempo and metronome](#tempo-and-metronome).

## Listen

Press **Listen first** or `H` to hear (in Learn, the play button and `Space` play from the bar you are in to the end of the bars you chose):

- *this phrase*: the bar you are in and the next one,
- *the bars you chose*, or
- *the whole piece*.

Turn on *Only my hand* to hear just the hand you are practising. It plays at your practice tempo on the *Sound* output.
Press `Space` or play to pause it and again to carry on from the same note; `H` or `Esc` stops it. Afterwards you continue at the same note (Learn), or the round starts again (Play in time).

**On repeat.** With *Repeat until I choose others* on (in *Bars*, or `L`), a Listen plays again and again until you stop it:
hear a piece for as long as you like before you play it. Choose other bars while it plays and it carries on with those.
Turn Repeat off to hear it once. *Hear it first* always plays once, then it is your turn.

## Tempo and metronome

The dock has the **speed** (30% to 300%), the **metronome** (click on / off; its light blinks on every beat, blue on beat 1)
and the **BPM**, beats a minute. Click the BPM to open *Tempo*:

- **Type a BPM**, or step it with − and +. The speed changes to match: 100% is the tempo in the file.
- **Tap the beat here**: tap 3 or 4 times on the beat and the tempo follows your taps.
- *Click on every beat*, and *the notes in between too* for softer clicks on the eighths.
- The click plays in *Play in time* (the bar of clicks before each round always) and while you listen.

How it counts:

- **A beat is what musicians count**: a quarter note in 4/4 and 3/4, a half note in 2/2, and a dotted quarter
  (three eighths) in 6/8, 9/8 and 12/8. So a 6/8 bar has 2 beats. *Tempo* says what a beat is in your piece.
- **The speed multiplies every tempo of the file.** At 150% each part is 1.5 times faster. If the file slows down or
  speeds up (a *ritardando*, or a recorded pianist's *rubato*), it still does, and the click follows it.
- **The BPM is the middle tempo of the bars you chose**, times the speed. When the tempo changes inside them,
  *Tempo* shows from what to what.
- Some files are slower than the music (a MIDI with no tempo plays at 60). Go past 100% to reach the real tempo.

## Sound and your piano

*Sound* (top bar) chooses where the app plays notes: **This computer** or **My piano** (a MIDI output).
With the piano selected, the piano plays the music with its own sound: Listen, *The other hand plays along* and your recordings.

- *Test* plays a short chord on the chosen output.
- The volume slider sets how loud the app plays. Very quiet notes in a file are lifted so you can still hear them.
- The speakers need **one click on the page** before the browser lets them make sound.
- Some pianos send the notes they receive straight back. The app recognises this echo and does not score it.
- When the app stops, it releases only the notes it played and lifts only a pedal it pressed itself.
- On many pianos the app's pedal and your own foot pedal act on the same sustain. If you pedal yourself, choose
  **None** for the piece, so the app does not lift or press it while you play.

## Sustain pedal

In *Sound*, each piece has a pedal choice (the chip under the sheet shows it):

- **As written**: the pedal stored in the MIDI file. Many files have none (the menu then says so). This is the
  default for files that have a pedal.
- **Suggested**, the default for files without one: the app works out a pedal for you. It changes where the left-hand harmony changes (usually once
  a bar), holds over tied and broken chords, and lifts when the left hand rests. A good starting point; your teacher or
  your ear may prefer other changes.
- **None**.

What it does:

- **Listen** and **The other hand plays along** press the pedal while the app plays, on the piano or the speakers. With the piano
  as *Sound*, the pedal also holds the notes you play, as if someone pressed it for you (choose **None** if you
  pedal yourself). The line under the music shows **Ped.** while the app holds it.
- The **sheet** shows the pedal under the left hand: *Ped.*, a line while it is down, and a notch where it changes
  (lift and press again just after the new notes). A suggested pedal is drawn in grey.
- The **falling notes** get a pedal lane at the right: pedal blocks come down like notes, with a small gap where the
  pedal changes (lighter when suggested). Next to the keyboard, the **Pedal** key gets an outline when the music wants
  the pedal down, and lights up when your foot presses it (grey when the app holds it).
- **Save bars as MIDI** keeps the pedal in the file, and **Record** records your own pedal.

## Your bar stats

Every bar you finish is saved for each piece and hand, in this browser only.

- Wrong keys and missed notes count fully; early, late and long hesitations count half.
- The score is a moving average, so getting better shows quickly.
- *Practise next* suggests loops around the weakest bars for the hands you selected. Click one to repeat it.
- *Forget the slips in this piece* (in *Bars*) forgets the stats of the current piece.

## Record and export

- **Record** (top bar, then the big button) records what you play, pedals included. In Play in time the take starts with the count-in, so the bars line up when you open the file in a DAW.
- **Play it back** plays the recording back on the *Sound* output, for example the piano.
- **Save as MIDI** saves the recording as a MIDI file.
- **Save bars …** saves the selected bars of the piece (both hands) as a MIDI file, for Studio Pro, MuseScore or the piano.

## Sheet music

The sheet shows a line of bars around the bar you are in. It is drawn from the piece's MIDI data, so it works for any
piece, but it is a **simplified transcription**: one voice per hand (a note held under moving notes of the same hand is shortened), notes quantised to 32nds, no triplets, fingering or dynamics.
Choose *Falling notes* next to the title to see the notes come down instead.

When you run the app yourself and a PDF with the same name sits next to the piece (for example `my-pieces/song.mid` and `my-pieces/song.pdf`),
a **PDF** button opens it. To jump to the right page, add `my-pieces/song.json` with the first bar of each page:

```
{ "pdfPages": [1, 34, 58] }
```

## Your own pieces

- When you run the app yourself (`npm start`), put `.mid` files in the **`my-pieces/`** folder and reload the page. This folder is never published: keep scores you don't own the rights to there.
- Or, also in the online version, click **Add a piece** on Home or drop a file on the page. It is kept in this browser.
- **Which hand is which** (on Home, and right after you add a piece) sets which part of the file is which hand. Files with two or more tracks get one part per track (the higher one is the right hand); one track with several channels uses the channels; one track with one channel is split at a pitch you choose.

Where to get MIDI files: in MuseScore, *File → Export → MIDI*. From a PDF you need a MIDI or MusicXML version
first, for example with MuseScore's PDF import. Check the result against the PDF: optical recognition makes mistakes.

To see what the app makes of a file: `npm run inspect -- my-pieces/song.mid --bars`

## Settings

Click **Settings** (the sliders icon) on Home or Practice. Its pages: Piano and sound, Practice, Screen (with the **Look**: Light, Dark or Like this computer), Playback, Use as an app and About; then the Guide and What's new.

- **Keep playing when another window is in front** (Settings › Playback). Normally Listen, the other hand, the click,
  Play in time and takes pause as soon as you switch to another window, so nothing plays on its own. Turn this on to let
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

Add options to the app's address to open it on a piece, bars, hands, mode and speed:

```
https://izored.github.io/piano-practice/?piece=demo-ode-to-joy&from=9&to=12&hands=RL&mode=wait&tempo=70
```

`piece` is the file name without `.mid`, `hands` is `R`, `L` or `RL`, `mode` is `wait` or `play`, `tempo` is the speed in percent (30 to 300).
`pedal` is `file` (as written), `auto` (suggested) or `off`.
`open=settings`, `open=guide`, `open=news` or `open=help` opens that page; `open=home`, `open=connect` or `open=practice` opens that screen.

## Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play in time: start / pause · Learn: play from here to the end of the chosen bars · during Listen: pause / carry on |
| `H` | Listen / stop |
| `Esc` | stop Listen |
| `W` / `P` | Learn / Play in time |
| `1` `2` `3` | right hand / left hand / both |
| `R` | restart the range |
| `←` `→` | back one note / skip one note (Learn) · during Listen: a bar back / forward |
| `L` | repeat the bars on / off |
| `M` | click on every beat on / off |
| `[` `]` (or `-` `+`) | speed −5% / +5% (to the next multiple of 5) |

## Troubleshooting

**The piano does not show up.** Click the piano chip at the top (or *It's not showing up*): it lists what the browser sees and the keys that get through.
See also the [Piano and MIDI FAQ](#piano-and-midi-faq).
Use a USB cable (Bluetooth MIDI often does not appear in Chrome on Windows), allow MIDI in the site settings
(the icon left of the address bar), close other programs that use the piano (DAWs such as Studio Pro), then click *Look again*.

**No sound from the speakers.** Click the page once, then *Test*. Check that *Sound* is set to *This computer*.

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

**It's not showing up shows no keys when I press them.** First make sure you are pressing keys while you watch the list. If it stays
empty, another program has the piano's port: close DAWs (Fender Studio Pro, formerly Studio One…), piano apps and
other browser tabs that use MIDI, then click *Look again*.

**Every key shows twice, on two channels.** The piano's **Dual / Layer** voice is on: the piano sends the main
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
