# warrick.band

Original songs written in JavaScript using [Tone.js](https://tonejs.github.io/).

## Run the player

```sh
npm install
npm run dev
```

Open the local URL printed to the console and press **Play** to hear *Roll Call*. While it plays, open [the song file](src/songs/01-roll-call.js) and change `shaker` in `HANDS` to `"x...x...x...x..."`. Each character is a sixteenth note. Save the file and you’ll hear the shaker thin out from sixteenths to one shake on each beat. The playhead keeps moving while you edit.

To generate a song using a given seed, open `/magenta/` and choose one of the [eight styles](#the-magenta-page).

## Listening

Click a title in the library to play it. Press `/` to search by title, style, description, tag or track number. If you search for `piano` and select the tags `chill` and `jazzy`, every result matches all three. Press `Enter` to play the first result or `Esc` to clear the search.

Click a tag beneath the playing song’s title to find the others with that tag. The URL keeps your search, tags, selected song and visualizer, and whether the tracks and the code are showing (`?view=band&tracks=1&code=0`), so you can share what you’re listening to and how you’re looking at it.

Click a section name to cue its first bar. **Pause** holds the song where it is, and **Play** carries on from there. **Stop** returns to the cued bar, which is handy when you want to hear the same transition again. You can change the tempo as you listen. Choosing another song restores its own tempo.

### Playlist

Press **+** on a song, or `A` while it plays, to add it to the playlist. To add every song your search and tags show, click **add these to the playlist** next to the song count. The playlist plays its songs in order, leaving two seconds between them for the last notes to ring out. Under the time, the player shows which song comes next. While a playlist song plays, the skip buttons and `Shift` + `←` / `→` move through the playlist rather than the library.

Drag a song by its grip to reorder the playlist, or focus the grip and press `↑` / `↓`. **Shuffle** puts the songs in a random order, keeping the playing song first. With **Repeat** on, the playlist starts again from the top after the last song. A song with no `length` loops and has no ending, so in the playlist it plays for about three minutes and then fades out. The browser keeps the playlist, so it’s still there the next time you open the player.

| Key | Action |
| --- | --- |
| `Space` | Play or pause |
| `S` | Stop, and go back to where it started |
| `←` / `→` | Jump to the previous or next section |
| `Shift` + `←` / `→` | Change songs within the playlist, or else the filtered list |
| `A` | Add the song to the playlist, or take it out |
| `V` / `Shift` + `V` | Cycle through visualizers in either direction |

**Bars** shows the frequency spectrum with bass on the left. **Scope** traces the waveform. **Waterfall** scrolls the spectrum sideways and marks each section as it begins. In **Halo**, the spectrum forms a ring that expands on bass hits. Bars, Scope and Waterfall are drawn in a strip. Halo, Band and Eclipse get a taller picture, four wide by three tall. The player opens on Eclipse, remembers which view you picked, and the URL carries it (`?view=band`), so a link opens on the same one.

**Band** puts the song’s players on a stage, in 3D, and they play it: the drummer’s sticks land on the drums that are sounding, the pianist’s hands are on the keys that are down, a trombone’s slide goes where the note is. Drag to look round the band; double-click to go back to the front. The band is cast from the song’s own code. The player [runs through a silent copy of the song](src/tracks/record.js) to learn every note each instrument will play, [decides who’s needed](src/stage/lineup.js) (a kick’s click and its body are one drum, a sub under a bass guitar is the bassist’s, a string pad is a section) and poses everybody for exactly where the song is, so a hand sets off for its note before the note sounds. Noises nobody could play, such as risers and sweeps, have no player. The players move to the music too, each by their own amount: they bob on the beat in a quick song (on every other beat in a very fast one) and only sway in a slow one, and each settles into a new mix of the two every eight bars. How far each kind of player goes is in the `MOVES` table in [src/stage/players/common.js](src/stage/players/common.js). The stage needs WebGL and loads [three.js](https://threejs.org/) the first time you choose it. A loading screen covers the picture while a 3D view’s code, the song’s samples and its band are on their way.

**Eclipse** (`?view=eclipse`) puts the musicians on a rooftop under a solar eclipse. The performers, instruments and stage are built in 3D against a [panoramic skyline](src/stage/eclipse/eclipse.webp). Eclipse uses the song’s timing and has its own [casting](src/stage/eclipse/cast.js) and [stage layout](src/stage/eclipse/staging.js). A layered sound can share a keyboard, a player can switch to a muted trumpet during a rest, and the concert may have a different number of players from Band.

The [concert camera](src/stage/eclipse/camera.js) opens on the whole ensemble and cuts to active musicians during playback. Drag to take control and double-click to resume automatic shots. With reduced motion enabled the camera stays on the wide shot until you drag. Press `V` from Band to switch to Eclipse and `Shift` + `V` to return.

## Writing a song

Add a `.js` file to [src/songs](src/songs/). The player reads the files in name order. Give yours a number and a distinct name, such as `101-missing-beat.js`. Each file exports `info` for the player and `createSong()` for the music.

This bass line plays on beats one, two and four. Copy it into a song file and it will appear in the library.

```js
import * as Tone from "tone";
import { collector } from "../lib/music.js";

export const info = {
  title: "Missing Beat",
  description: "A one-bar bass line in D minor.",
  style: "Bass loop",
  bpm: 96,
};

export function createSong() {
  const { add, dispose } = collector();
  const bass = add(new Tone.Synth({ volume: -14 }).toDestination());
  const phrase = add(new Tone.Sequence((time, note) => {
    bass.triggerAttackRelease(note, "8n", time);
  }, ["D2", "F2", null, "A2"], "4n"));

  phrase.start(0);
  return dispose;
}
```

The sequence advances once per quarter note (`"4n"`). Each bass note lasts an eighth (`"8n"`), and `null` leaves beat three empty. Pass the callback’s `time` to each trigger so it lands on the beat. Register instruments, effects and patterns with `add()` so the player can dispose of the old ones when it rebuilds the song.

For a song with an ending, set `info.length` in bars. Without it, the player keeps going until you stop (or, in the playlist, for about three minutes before it fades out). To mark sections, set `info.sections` to a list like `[{ name: "Intro", start: 0 }, { name: "Verse", start: 8 }]`. The score counts bars from zero, so the player shows the start of that verse as bar 9. Optional fields include `swing` (applied to sixteenths) and `tags`. Pick three or four tags for mood, sound and rhythm, then add a “made by” tag. The player groups them according to [src/tags.js](src/tags.js).

### How the songs are put together

[Roll Call](src/songs/01-roll-call.js) calls its band out one instrument at a time over a heavy bass and a crowd of hand drums. Each tune is a string with one note per sixteenth: a dash holds the note, a dot is a rest, and `:s` after a note scoops up into it. The tunes were written over the same four chords, so the last section can play them all at once. Cue **Everybody** and change a note in `TUNE` to hear it against the marimba and the horns. The drums are grids in `KIT` and `HANDS`, and the congas and toms are retuned to notes of the key (`rate` in `CONGA_HITS` and `TOM_HITS`).

[Gravity Well](src/songs/02-gravity-well.js) has three drops. Its `everyStep()` callback reads the current bar and sixteenth note to decide which groove to play. Cue the first **Drop** and edit the bass line in `GROOVES.A`. An `e` sets the filter wobbling in eighth notes, a `t` in triplets. A dash holds the note and a dot leaves a rest. The filter sweeps follow the same clock. Each `automation()` curve gives a value at a particular bar, so the filter is already in the right place when you jump into the song.

[Tidal Relay](src/songs/33-tidal-relay.js) uses the [shared arrangement player](src/lib/arranged-song.js). Its `score` holds the chord voicings, melodies and drum patterns. The sections in `info` choose which of those parts to play. To change what you hear in the **Open Water** bridge, edit the notes in `score.melodies.B`.

[Long Exposure](src/songs/64-long-exposure.js) builds its bass from the [bass-music helpers](src/lib/bass-music.js): a sine sub that is never distorted, under a reese that is cut below 110 Hz and darkened after its drive, so the low end stays clean and the grit never gets scratchy. Its bass lines are written one note per sixteenth, and `>Ab1` slides the sounding note there. Cue **Night Bus** and change a slide in `BASS.C`. [Spring Loaded](src/songs/65-spring-loaded.js) puts a talking wub and a knocking boing over the same sub, and a note's shape after the colon (`G1:y`, `D2:w`) says what the wub's filter does. Every song from 64 to 73 builds its low end on these helpers.

[Counterweight](src/songs/74-counterweight.js) and the other songs from 74 to 83 are short score files played by the [rhythm-section engine](src/lib/backline.js). Each `charts` row is a bass root and a voicing, and the bass cells pick notes from it: `r` root, `o` octave, `t`, `f` and `s` the chord's own third, fifth and seventh, `n` the next root and `c` a half step under it. The sub folds into one octave under a filtered mid bass, the kick ducks them both, and panned parts keep everything under 220 Hz in the middle. Cue **Slip** and change a row of `bass.push`. An electric guitar recorded straight from its pickups sounds like a synth until it goes through an amplifier: [Fault Block](src/songs/83-fault-block.js) gives its lead one with `amp` (a drive, then a speaker's lowpass) and `vibrato` on held notes.

[Flywheel](src/songs/84-flywheel.js) is the first of seventeen songs, 84 to 100, that use nothing but drums and basses (the `rhythm-section` tag finds them). With no chords or lead, the bass line is the tune and the kit is the orchestra: its toms are retuned (`rate` in `TOM_HITS`) so the fills climb and fall, and a second bass answers the first an octave up through an echo. The builds are made from the same parts: claps and toms rolling, and one long bass note sliding up an octave. Cue **Idle** to hear the percussion talk with the kick gone, then the bass alone.

### Recorded instruments

Synths are good at synth sounds, but a piano or a string section built from
oscillators sounds like a cheap keyboard. For real instruments, play recordings.
They live in `public/samples/` (each folder has a README with its source and
license), and `src/lib/samples.js` plays them.

Most songs play their acoustic instruments this way: drums, pianos, strings,
guitars, electric bass, brass, mallets and hand percussion, and the crash
cymbals even of the electronic songs. What is meant to sound like a machine
stays synthesized: most basses, leads and synth pads in the electronic songs, the
drum-machine kicks, hats and claps of house and techno, and every sound in
Gravity Well, Neon Causeway, Acid Cathedral and Cartridge.

A song that uses samples also exports `load()`, and the player waits for it before
calling `createSong()`. The samples download the first time; after that every
rebuild (Stop, a section jump, a save) reuses them, so they play at once:

```js
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const load = () => Promise.all(["piano", "drums"].map(loadSamples));

export function createSong() {
  // Instruments with notes take the same calls as a PolySynth
  const piano = sampler("piano", { release: 0.8 }).toDestination();
  // piano.triggerAttackRelease(["C4", "E4", "G4"], "2n", time, 0.6);

  // Kits play named hits; levels set them against each other, in dB
  const drums = kit("drums", { volume: -6, levels: { hatPedal: -8 } }).toDestination();
  // drums.play("snare", time, 0.7);
  // drums.play("tom", time, 0.8, { rate: 0.8 }); // rate retunes a hit
  // drums.play("crash", time, 0.6, { reverse: 2 }); // backwards, ending on its attack 2 s on
  // drums.play("tom", time, 0.8, { take: 0 }); // always its first recording, not each in turn (for a hit you tune)
}
```

Every recording is levelled when it's built, so volume 0 is about as loud on one
instrument as another. Velocity sets how loud a note is and, where an instrument
was recorded at more than one dynamic, which recording plays, so a soft note
sounds soft rather than just quiet. Kits take turns between recordings of the
same hit, so a repeated hit doesn't sound like a machine. Blue Ledger is a full
example: a recorded kit, plucked bass, piano and muted trumpet, whose scoops and
falls are bends. Velvet Hour's electric bass slides the same way, and Gearbox
Funk's tape stop is a bend two octaves down.

Songs built on `src/lib/arranged-song.js` choose recorded presets by name instead
(`sound: { chords: "piano", lead: "piano", bass: "piano" }`) and export
`load = () => loadArrangement(score)`. The recorded presets are `piano`, `felt` (the
same piano, darkened), `strings` (also every song's pad), `guitar` (steel strings),
`nylon`, `marimba`, `vibes`, `trumpet`, `horn`, `clarinet`, `violin` (solo),
`electric` (a Rhodes), `wurli` (a Wurlitzer) and `bassGuitar` (electric bass, for `bass:`; there `bassVolume` adjusts its level, as
`leadVolume` does the lead's, where without a preset it sets the synth bass's).
`mallet`, `brass` and `reed` are their synthesized counterparts, kept for songs that
want a machine's sound, as are `glass`, `analog` and `pluck`; `organ` is synthesized
because there is no free recording of a Hammond organ.
`kit: true` plays the drums on the recorded kit, and an object swaps single drums
for other hits: Red Mesa Wire's `kit: { rim: "hand-percussion/congaHigh", hat: "hand-percussion/shaker" }`.
Ink on the Platform is the example.

The shared engine plays with a player's feel. The recorded presets and `organ` land a few milliseconds behind the beat, by a different amount on every note,
and no two notes are quite as loud; guitars strum back up on the off-beats. A recorded
kit gets the same feel, its snare laying back the most. Synthesizers and drum machines
keep exact time. The feel is the same on every playback; `sound: { feel: .5 }` halves
it and `feel: 0` turns it off. The engine's room is a convolution reverb whose impulse
`src/lib/room.js` builds once and keeps, so it is there from a section's first note;
`room` (0 to 1) sets its size.

The instruments (their names are what `sampler()` and `kit()` take):

| Kind | Instruments |
| --- | --- |
| Keys | `piano`, `rhodes`, `wurlitzer`, `fm-epiano` (a Yamaha TX81Z: the 1980s FM electric piano), `harpsichord`, `pipe-organ`, `harmonium` (also a stand-in for bandoneon) |
| Strings | `strings` (a section: cellos, violas, violins), `strings-spiccato` (the section's short bounced strokes), `strings-pizzicato` (the section plucked), `violin` (solo), `cello` (solo), `contrabass` (bowed), `contrabass-pizz` (plucked: jazz and tango bass), `harp`, `guitar-nylon`, `guitar-acoustic`, `guitar-electric`, `bass-electric` |
| Brass and wind | `trumpet`, `trumpet-harmon` (muted), `horn`, `trombone`, `tuba`, `sax-tenor`, `flute`, `recorder` (alto), `oboe`, `clarinet`, `bassoon`, `harmonica` (chromatic, with vibrato: also a stand-in for melodica) |
| Tuned percussion | `marimba`, `vibraphone`, `xylophone`, `glockenspiel`, `tubular-bells`, `kalimba`, `timpani` |
| Kits | `drums` (kick, snare, ghost, rim, hat, hatOpen, hatPedal, tom, tomLow, ride, bell, crash), `orchestral-percussion` (bassDrum, cymbals, snare, gong), `hand-percussion` (cajonBass, cajonTone, cajonSlap, claps, clap, shaker, woodblock, claves, anvil, frameDrum, frameDrumMuted, handBell, conga, congaLow, congaHigh), `hand-percussion-2` (bongoHigh, bongoLow, cowbell, agogoHigh, agogoLow, tambourine, tambourineShake, triangle, triangleMuted, guiro, guiroTap, cabasa, sleighBells) |

`src/lib/sample-library.json` lists every file, note and dynamic.

The recordings come from the [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE)
and the [Versilian Community Sample Library](https://github.com/sgossner/VCSL) (both
CC0), the Salamander Grand Piano by Alexander Holm (CC BY 3.0), and
[tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) by Nicholaus
Brosowsky (CC BY 3.0) for the guitars, electric bass, harmonium, cello and tuba, Jeff Learman's
[jRhodes3d](https://github.com/sfzinstruments/jlearman.jRhodes3d) (CC BY 4.0) for the Rhodes, and Greg
Sullivan's [E-Pianos](https://github.com/sfzinstruments/GregSullivan.E-Pianos) (CC BY 3.0) for
the Wurlitzer. Anything licensed CC BY needs a credit in the page footer.

**Adding or changing one:** `scripts/samples.config.js` says which recordings each
instrument uses, pinned to a commit of its source. `npm run samples -- <name>`
(it needs [ffmpeg](https://ffmpeg.org/)) downloads them, applies any EQ the config
gives (`filter`; the electric bass gets its low end back this way), trims the silence
in front so notes land on the beat, checks each note's pitch against its file name, levels
them, writes mono MP3s to `public/samples/<name>/` and updates the library. Run
`npm run samples -- --list` first to see which files it would take and how big the
result will be. Keep the total small: every song that uses an instrument downloads it.

### Sound and timing

If you hear a click when a filter opens or a bass note ducks under the kick, give the change a short ramp. *Gravity Well* dips the bass just before the kick and eases it back in. Leave a little headroom when setting levels. The master limiter starts working at −2 dB.

If a lead sounds harsh, listen to it alongside the hats and snare. Noise drums and bright oscillators can crowd the same frequencies. Try a low-pass filter after the distortion, or lower the hats before turning the lead up. [Cartridge](src/songs/08-cartridge.js) builds its narrow pulse waves from harmonics to control the top end.

If a piano or strings sound like MIDI, check two things. Every note landing exactly on the grid at one loudness sounds mechanical even on recordings: nudge played parts a few milliseconds late and vary their velocity a little, by amounts hashed from the bar and step so every playback is the same (see `late()` in [Lime & Linen](src/songs/21-lime-and-linen.js)). Leave drum machines and sequenced synths on the grid. And Freeverb rings metallically on acoustic sounds: `new Tone.Convolver(roomImpulse(seconds))`, with `roomImpulse` from [src/lib/room.js](src/lib/room.js), sounds like a room and is ready at once after a section jump.

A long release ties up a voice after the note ends. If a four-note pad drops notes on chord changes, try `pad.maxPolyphony = 16`. If two drum hits fall on the same sixteenth, give each drum its own synth. Start continuous sources such as noise beds and LFOs once in `createSong()`, then schedule changes to their level or depth.

The [song helpers](src/lib/music.js) cover drum grids, melody lines, section lookup and automation. For instruments, effects and musical time, see the [Tone.js reference](https://tonejs.github.io/docs/) and [examples](https://tonejs.github.io/examples/).

## The Magenta page

The second page, `/magenta/`, writes a whole song from one number, in one of eight styles.
Google's [Magenta](https://magenta.tensorflow.org/) writes the themes, and the style's
rules shape them and arrange the song around them. The same style and number always make
the same song, so the address (`/magenta/?style=house&song=1234`) is a link back to it.
Press N for a new song, S for the next style.

| Style | Tempo | Form | What makes it |
| --- | --- | --- | --- |
| Techno | 124-132 | club | Four on the floor on a techno drum machine, a rolling off-beat bass, a short saw hook through an echo, dark pads at the peak |
| House | 118-124 | club | A swung four on the floor on a Roland R-8 with congas, rootless ninth-chord stabs in a rhythm of their own, a round bass that follows the chords, a piano hook |
| Drum & Bass | 170-176 | club | Magenta's breakbeat over a two-step kick and snare, on drums cut from a breakbeat, a reese bass (detuned saws over a sine sub), FM bells, wide pads |
| Lo-fi Hip-hop | 78-90 | song | A swung boom-bap on a Korg KPR-77, piano ninth chords changing every bar, a soft plucked bass that follows them, a vibraphone melody, a little tape darkness |
| Synthwave | 100-118 | song | A LinnDrum with kicks on 1 and 3, a gated-reverb snare, straight eighth hats, an eighth-note bass pulse in the choruses, chorused pads, a vibrato saw lead, big tom fills |
| Hip-hop | 86-96 | song | A hard boom-bap on a recorded kit cut from a breakbeat, trumpet stabs, a dark piano melody, an electric bass following the chords, three verses |
| Rock | 112-136 | song | A recorded kit with the kick on 1 and 3, overdriven power chords double-tracked left and right, a lead guitar on the melody, bass eighths in the choruses, a guitar solo |
| Jazz | 118-140 | song | Swung eighths, a walking upright bass the rules write, rootless piano voicings comped in swing rhythms, a saxophone on the melody, a ride cymbal keeping time; head, solo, head |

Magenta's [MusicVAE](https://magenta.withgoogle.com/music-vae) models learned to squeeze a
two-bar pattern into a point in a space of 256 numbers, and back. Any point decodes to a
pattern, and nearby points to similar ones. For each part (drums, bass line, hook), the song
number picks the points, and Magenta writes:

- **Theme A**: the best of four ideas, by the style's taste (a breakbeat for drum & bass,
  a steady kick and hats for techno).
- **A, varied**: a point close to A.
- **Theme B**: a point further from A, related but different.
- **B, varied**: a point close to B.
- **A morph from A to B**: three points on the line between them.

Two models run in the browser: `drums_2bar_lokl_small` for the drums, and `mel_2bar_small`,
which writes both the bass line and the hook. They're about 18 MB each, downloaded from
Google's storage the first time you press Play. Writing a song's themes then takes about
two seconds.

Rock, jazz, hip-hop and lo-fi also run [GrooVAE](https://magenta.withgoogle.com/groovae)
(`groovae_2bar_humanize`, about 16 MB), which learned from drummers playing an electronic
kit. It reads only where a drum pattern's hits are, after the style's rules have shaped it,
and says how a drummer would play each one: how early or late (on average within a fifth of a
16th, at most half of one) and how hard. The player takes all of its timing and
60% of its accents, measured against each drum's own average so the mix stays balanced
(`groove` in a style; `humanize()` in `models.js`). Its answer is its most likely one, so a
song keeps the same feel every time. It adds no swing of its own: the swung styles keep
Tone's.

The electronic styles' basses, hooks and pads are synths, like the songs'. The drums, and the
other styles' instruments, are recorded (`src/magenta/samples.js`), downloaded the first time a
song needs them, from about 200 KB (drum & bass) to 4 MB a style:

- **Piano** (house, lo-fi, hip-hop, jazz): the Salamander Grand Piano by Alexander Holm
  (CC BY 3.0), as Tone.js hosts it, a note every minor third.
- **Drum kits** (every style): one hit of each drum (kick, snare, hi-hat and three toms) from
  the kits Tone.js hosts, taken from Chris Wilson's
  [web-audio-samples](https://github.com/cwilso/web-audio-samples) (his MIT-licensed
  [MIDIDrums](https://github.com/cwilso/MIDIDrums) has the same kits): `acoustic-kit` for rock
  and jazz; `breakbeat13` for hip-hop and `breakbeat8` for drum & bass, cut from breakbeats;
  and drum machines: `Techno` for techno, the Roland R-8 for house, the LinnDrum for synthwave (its snare through the gated reverb), the Korg KPR-77
  for lo-fi. A kit plays the drums its style gives a level (`kit` in a style); their levels
  were matched, hit by hit, to the synth drums they replaced. A drum machine's one hi-hat
  plays whole as the open hat and cut short as the closed one. Hats and snares cut from a
  loop are high-passed to clear the kick's bleed, and bright hats low-passed. No drum is
  synthesized; only the risers and the electronic styles' drop impacts are (filtered noise).
- **The drums a kit doesn't have** (`recorded` in a style's `kit`): rides, rims, claps, open
  hats, toms, house's shaker and congas, and rock's crash, from the songbook's own library
  (`public/samples/`, VCSL by Versilian Studios, CC0). Each drum downloads on its own
  (`LIBRARY_DRUMS` in `samples.js`), and a harder hit plays a harder recording where there is one.
- **Vibraphone** (lo-fi) and **plucked double bass** (lo-fi, jazz): also from the songbook's
  library (VCSL and VSCO 2, CC0).
- **Electric guitar, electric bass, saxophone, trumpet**: Nicholaus Brosowsky's
  [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments) (samples CC BY 3.0),
  a note every three or four semitones. Rock's guitars go through an overdrive and a
  speaker-like low-pass; its chords are double-tracked, left and right 17 ms apart.

**Forms.** `src/magenta/arrange.js` holds two kinds of song, which each style tunes (which
drums come in when, how loud the chords are, how the bass plays):

| Club section | What happens |
| --- | --- |
| Intro | The drums come in one by one, muffled and opening up |
| Groove | The full kit and theme A's bass line; the hook teases, muffled |
| Drop | Everything, on theme A |
| Breakdown | The drums stop, chords swell, the bass holds their roots, and the hook morphs from A into B |
| Build | The kick returns muffled, the drums morph into B, a roll speeds up, a noise riser climbs, then half a beat of silence |
| Peak, Drop 2 | Everything on theme B; the hook doubles an octave up halfway |
| Break, Final | Sometimes: drums alone, swept down and up, then a last drop trading A and B |
| Outro | Back to A, stripped to the kick and hats, closing up and fading |

| Song section | What happens |
| --- | --- |
| Intro | Chords first, the drums coming in muffled |
| Verse | Theme A; the melody joins partway through the first verse |
| Chorus | Theme B, everything up; the last one doubles the melody an octave up |
| Bridge | The drums thin out, chords swell, the bass holds the roots (rock and jazz keep going: their solo), the melody morphs from A into B |
| Outro | Chords and a last look at theme A, the drums closing up, fading |

Within each 8 bars a theme plays as written, with its variation in some loops (the drums
and bass at the end of the phrase, the hook every other loop), and a fill ends the
phrase, chosen from the style's own (synthwave's big tom fills, lo-fi's gaps).

**Rules.** Magenta's models learned mostly from pop and rock MIDI files, so each style in
`src/magenta/styles/` shapes what they write. Some examples:

- **Drums**: techno and house put the kick on every beat and claps on 2 and 4; drum & bass
  lays a two-step kick and snare under Magenta's break and keeps its other kicks for the
  broken feel; lo-fi keeps Magenta's kicks and turns its other snares into rim clicks;
  synthwave plays straight eighths on the hat.
- **Bass**: moved into the key and the style's register. Techno and house move it out of
  the kick's way; house, lo-fi and synthwave move it along with the chords (a diatonic
  transposition of the riff onto each chord); synthwave's choruses replace it with an
  eighth-note pulse on the roots; rock's choruses play eighths on the roots; jazz's bass is
  written by the rules alone, a walking line (the root on 1, notes of the scale above it,
  and on 4 a step into the next chord's root).
- **Hook**: moved into the key and the style's register, with the style's note lengths.
- **Fitting the chords**: the hook and Magenta's bass lines are written once, in the key,
  and the chords change under them. A note held, or on a beat, that lands a semitone above a
  note of the chord (F over C major's E, a flat ninth over the root) steps down onto it
  (`fitToChord()` in `rules.js`). Measured over two songs a style, that was 6-23% of such
  hook notes (hip-hop the most) and up to 9% of bass notes; none rub now. The grids draw a
  moved note in orange.
- **Chords**: written by the rules alone, from the scale (Magenta's melody model doesn't
  do chords), in the style's voicing: sevenths for techno, rootless ninths for house,
  ninths for lo-fi, triads with a doubled root for synthwave, triads for hip-hop's horns,
  power chords (root, fifth, octave) for rock, rootless voicings (3rd, 5th, 7th, 9th) for
  jazz. Diminished chords become the major chord a third below, and a flat ninth is left out.
- **Chord progressions**: each song has three, from the style's lists (`chordAt()` in
  `song.js` says which chord plays in any bar):
  - the **main** one, for the intro, verses, grooves, first drops and outro;
  - the **lift**, for choruses, peaks and theme-B drops: the main one started from its
    third chord, or another of the style's (a final drop that trades A and B trades
    the two progressions too);
  - the **bridge**'s, for breakdowns, bridges and rock's solo, heading for the dominant
    to lead back in (jazz solos over the head's changes instead).

  Within a section, in about 60% of songs every second pass swaps the third chord for its
  relative (the chord a third below, sharing two of its notes: vi for I, ii for IV), and
  the last pass before a new section turns around on the dominant (V, or IV where V is
  already there) to lead into it. A changed chord is never diminished, nor the same as
  the chord next to it. The Chords card shows the pass that's playing, with changed
  chords underlined.
- **Swing**: house and hip-hop a little, lo-fi a lot (Tone's transport swing on 16ths);
  jazz swings its eighths to a triplet feel, and moves Magenta's melody onto them. Every
  style but techno and synthwave also varies its velocities slightly, as a player would,
  and rock, jazz, hip-hop and lo-fi play their drums with GrooVAE's feel (above).

The grids show what each part is playing right now and who wrote it: teal for Magenta,
orange for the rules, outlines for what Magenta wrote and the rules left out (and, on the
drums, for drums that are resting). Drums played with GrooVAE's feel are drawn where they
land, a little off the grid, and as loud as they're played. Press R to switch the rules off and hear Magenta's
patterns as written. Change the key or tempo and the address keeps them; Wildness (how far
Magenta's themes stray) applies to the next new song.

Things to know about Magenta:

- `@magenta/music` hasn't had a release since 2022. It still works, but it brings its own
  older Tone.js (14) and TensorFlow.js (2.8). The page imports only the model code
  (`@magenta/music/esm/music_vae.js`), so Magenta's Tone never loads, and the songs page
  doesn't load Magenta at all.
- The first run of a model at each batch size compiles GPU shaders and can freeze the page
  for a couple of seconds. `load()` in `src/magenta/models.js` runs every batch size the page
  uses once while loading, so it never happens mid-song.
- Decoding a point without a temperature always gives the same pattern, which is what
  lets a number stand for a song. (Magenta's own `sample()` is random every time.)
- Magenta's `logging.setVerbosity()` does nothing, so its "Initialized model" lines stay in
  the console.
- `npm audit` flags Magenta's old dependencies (protobufjs 6, and some browserify tools it
  only uses for audio resampling). The page only feeds them patterns Magenta wrote itself.

- `magenta/index.html` and `src/magenta/`: the Magenta page. `models.js` loads the models
  and asks them for patterns (and GrooVAE for a drummer's feel), `random.js` turns a song number into repeatable randomness,
  `song.js` plans a song and works out its mix, `arrange.js` holds the two song forms,
  `styles/` the eight styles, `rules.js` the rules they share, `rig.js` the instruments,
  `samples.js` the recorded instruments, `engine.js` plays the arrangement, and `main.js` runs the page.
- `vite.config.js`: tells the build about both pages.


## Track list

Each title opens its score. Times are for the song’s original tempo. In the player, the **made by** filter groups tracks by author. Tracks 02–32 are by Claude Opus 5.5 at extra effort (`opus-5-5-extra`). Tracks 33–47 carry the `astra-6-2-high` tag, 48–52 the `qwen-4-35b` tag and 53 the `opus-5-5` tag. Tracks 54–63 are by Claude Fable 5.2 at extra effort (`fable-5-2-extra`). Tracks 64–73 are by Claude Opus 5.5 (`opus-5-5`). Tracks 74–83 carry the `astra-6-3-high` tag. Track 01 and tracks 84–100 are by Claude Fable 5.2 (`fable-5-2`); 84–100 are for drums and basses alone (`rhythm-section`).

| No. | Song | Style and key | BPM | Time | Tags |
| --- | --- | --- | ---: | ---: | --- |
| 01 | [Roll Call](src/songs/01-roll-call.js) | Carnival bass, G minor | 108 | 4:44 | playful, bass-heavy, global, groovy |
| 02 | [Gravity Well](src/songs/02-gravity-well.js) | Half-time bass music, G minor | 140 | 5:01 | dark, epic, bass-heavy, half-time |
| 03 | [Night Swim](src/songs/03-night-swim.js) | Deep house, F minor | 122 | 4:59 | night, dance, hypnotic |
| 04 | [Neon Causeway](src/songs/04-neon-causeway.js) | Synthwave, D minor | 104 | 4:36 | night, uplifting, retro |
| 05 | [Rainline](src/songs/05-rainline.js) | Liquid drum & bass, C minor | 174 | 4:57 | night, melancholy, jazzy, dance |
| 06 | [Glasshouse](src/songs/06-glasshouse.js) | Ambient, partly generative, D Lydian | 66 | 4:07 | chill, dreamy, uplifting |
| 07 | [Acid Cathedral](src/songs/07-acid-cathedral.js) | Acid techno, A minor | 132 | 5:49 | dark, dance, hypnotic |
| 08 | [Cartridge](src/songs/08-cartridge.js) | Chiptune game theme, C major | 150 | 3:05 | playful, uplifting, retro |
| 09 | [Harbor Dub](src/songs/09-harbor-dub.js) | Roots dub, B minor | 74 | 4:58 | chill, bass-heavy, global, groovy |
| 10 | [Paper Lanterns](src/songs/10-paper-lanterns.js) | Future bass, F major | 150 | 3:31 | uplifting, dance, half-time |
| 11 | [Slow Orbit](src/songs/11-slow-orbit.js) | Trip-hop, E minor | 86 | 4:22 | night, melancholy, cinematic, lo-fi |
| 12 | [Gearbox Funk](src/songs/12-gearbox-funk.js) | Glitch-hop funk, B♭ minor | 108 | 4:00 | playful, bass-heavy, groovy |
| 13 | [Copper Sun](src/songs/13-copper-sun.js) | Afro house, A Dorian | 122 | 4:59 | uplifting, global, dance, groovy |
| 14 | [Velvet Hour](src/songs/14-velvet-hour.js) | Neo-soul, E♭ major | 78 | 4:06 | chill, night, jazzy, groovy |
| 15 | [Blue Ledger](src/songs/15-blue-ledger.js) | Small-combo swing, B♭ major | 140 | 4:37 | night, acoustic, jazzy, groovy |
| 16 | [Rude Junction](src/songs/16-rude-junction.js) | Ragga jungle, D minor | 164 | 4:58 | dark, bass-heavy, dance |
| 17 | [Kintsugi](src/songs/17-kintsugi.js) | Cinematic ambient, D *in* scale | 70 | 4:00 | melancholy, acoustic, cinematic, global |
| 18 | [Starfall Overture](src/songs/18-starfall-overture.js) | Orchestral, C minor rising to E♭ major | 92 | 4:31 | uplifting, epic, cinematic |
| 19 | [Pastel Highway](src/songs/19-pastel-highway.js) | 1980s city pop, F major | 112 | 4:00 | uplifting, retro, groovy |
| 20 | [Halcyon Gate](src/songs/20-halcyon-gate.js) | Uplifting trance, B♭ minor to D♭ major | 138 | 6:01 | uplifting, epic, dance |
| 21 | [Lime & Linen](src/songs/21-lime-and-linen.js) | Bossa nova, D major | 132 | 3:30 | chill, acoustic, global, jazzy |
| 22 | [Sodium Streetlight](src/songs/22-sodium-streetlight.js) | UK garage 2-step, G minor | 132 | 4:00 | night, bass-heavy, dance, groovy |
| 23 | [Carbon Lattice](src/songs/23-carbon-lattice.js) | Neurofunk drum & bass, F minor | 172 | 5:01 | dark, bass-heavy, dance |
| 24 | [Phase Garden](src/songs/24-phase-garden.js) | Minimalist phase music, A Mixolydian | 120 | 4:56 | dreamy, acoustic, hypnotic |
| 25 | [Saffron Courtyard](src/songs/25-saffron-courtyard.js) | Rumba flamenca, A Phrygian | 112 | 4:00 | uplifting, acoustic, global, groovy |
| 26 | [Brick & Mortar](src/songs/26-brick-and-mortar.js) | Boom-bap hip-hop, D minor | 90 | 3:33 | chill, jazzy, lo-fi, groovy |
| 27 | [Mirrorball Motel](src/songs/27-mirrorball-motel.js) | Nu-disco, A minor lifting to C major | 118 | 5:01 | playful, retro, dance, groovy |
| 28 | [Lighthouse Keeper](src/songs/28-lighthouse-keeper.js) | Post-rock, D major and B minor | 96 | 6:00 | melancholy, epic, cinematic |
| 29 | [Dust Devil](src/songs/29-dust-devil.js) | Cinematic western, E minor | 84 | 3:31 | epic, acoustic, cinematic |
| 30 | [Tango for a Broken Clock](src/songs/30-broken-clock-tango.js) | Tango nuevo, D minor | 118 | 3:55 | dark, acoustic, global |
| 31 | [Ember Drift](src/songs/31-ember-drift.js) | Half-time chillstep, C♯ minor | 140 | 4:54 | chill, melancholy, bass-heavy, half-time |
| 32 | [Moth Lullaby](src/songs/32-moth-lullaby.js) | Music-box lullaby in 12/8, F major | 56 | 3:08 | dreamy, night, acoustic |
| 33 | [Tidal Relay](src/songs/33-tidal-relay.js) | Progressive breaks, D minor | 128 | 4:15 | night, uplifting, bass-heavy, dance |
| 34 | [Apricot Steps](src/songs/34-apricot-steps.js) | Jazz-funk, E♭ major | 102 | 3:45 | playful, jazzy, groovy |
| 35 | [Red Mesa Wire](src/songs/35-red-mesa-wire.js) | Desert blues, E Dorian | 112 | 4:00 | hypnotic, global, groovy |
| 36 | [Folded Satellites](src/songs/36-folded-satellites.js) | Melodic IDM, A minor | 96 | 4:00 | dreamy, playful, hypnotic |
| 37 | [Sunday Windows](src/songs/37-sunday-windows.js) | Gospel soul, A♭ major | 76 | 3:47 | uplifting, chill, jazzy, groovy |
| 38 | [Afterimage Arcade](src/songs/38-afterimage-arcade.js) | Electro, E minor | 124 | 4:07 | retro, playful, bass-heavy, dance |
| 39 | [Ink on the Platform](src/songs/39-ink-on-the-platform.js) | Chamber piano, G minor | 72 | 4:00 | melancholy, acoustic, cinematic |
| 40 | [Saltwater Polaroid](src/songs/40-saltwater-polaroid.js) | Balearic, D major | 110 | 4:04 | chill, uplifting, dance, groovy |
| 41 | [Five Against the Sky](src/songs/41-five-against-the-sky.js) | Cinematic electronica, C minor | 100 | 4:28 | epic, cinematic, hypnotic |
| 42 | [The Last Tram](src/songs/42-the-last-tram.js) | Dub techno, F♯ minor | 126 | 4:34 | night, dark, dance, hypnotic |
| 43 | [Loose Gravel](src/songs/43-loose-gravel.js) | Freeform bass, F minor | 144 | 3:20 | dark, bass-heavy, half-time |
| 44 | [Kiln Teeth](src/songs/44-kiln-teeth.js) | Warehouse techno, E minor | 138 | 3:42 | dark, bass-heavy, dance, hypnotic |
| 45 | [Pocket Dial](src/songs/45-pocket-dial.js) | Bassline garage, B♭ minor | 132 | 3:23 | playful, bass-heavy, groovy, dance |
| 46 | [Brine Pool](src/songs/46-brine-pool.js) | Deep dub techno, G minor | 122 | 3:56 | night, bass-heavy, hypnotic |
| 47 | [Mercury Switch](src/songs/47-mercury-switch.js) | Acid electro, A minor | 146 | 3:30 | epic, bass-heavy, dance |
| 48 | [Midnight Bloom](src/songs/48-midnight-bloom.js) | Deep house, F minor | 122 | 4:11 | night, bass-heavy, dance, groovy |
| 49 | [Still Water](src/songs/49-still-water.js) | Ambient, A♭ major | 68 | 4:42 | chill, dreamy, cinematic |
| 50 | [Amber](src/songs/50-amber.js) | Neo-soul, E♭ major | 84 | 4:34 | chill, night, jazzy, groovy |
| 51 | [Chrome Coast](src/songs/51-chrome-coast.js) | Synthwave, D minor | 100 | 4:09 | night, uplifting, retro, dance |
| 52 | [Aurora](src/songs/52-aurora.js) | Cinematic, B♭ major | 88 | 4:21 | epic, cinematic, uplifting |
| 53 | [Für Elise](src/songs/53-fur-elise.js) | Classical piano (Beethoven, WoO 59), A minor | 84 | 3:05 | melancholy, acoustic, cinematic |
| 54 | [Obsidian Tide](src/songs/54-obsidian-tide.js) | Melodic techno, F♯ minor | 124 | 5:09 | dark, epic, dance, hypnotic |
| 55 | [Keys to the City](src/songs/55-keys-to-the-city.js) | Piano house, A♭ major | 125 | 4:36 | uplifting, dance, groovy |
| 56 | [Glacier Heart](src/songs/56-glacier-heart.js) | Melodic dubstep, E minor to G major | 150 | 4:28 | epic, melancholy, bass-heavy, half-time |
| 57 | [Jacaranda Avenue](src/songs/57-jacaranda-avenue.js) | Amapiano, G minor | 113 | 4:48 | night, bass-heavy, global, groovy |
| 58 | [Kestrel Dive](src/songs/58-kestrel-dive.js) | Orchestral drum & bass, D minor rising to E minor | 174 | 4:30 | epic, cinematic, bass-heavy, dance |
| 59 | [Plaza Medianoche](src/songs/59-plaza-medianoche.js) | Latin tech house, B minor | 126 | 4:34 | playful, global, dance, groovy |
| 60 | [Marble Lions](src/songs/60-marble-lions.js) | Brass trap, C minor | 142 | 4:03 | dark, cinematic, bass-heavy, half-time |
| 61 | [Halogen Summer](src/songs/61-halogen-summer.js) | Melodic breaks, C♯ minor to E major | 132 | 4:43 | dreamy, uplifting, bass-heavy, dance |
| 62 | [Mirage Engine](src/songs/62-mirage-engine.js) | Psytrance, E Phrygian dominant | 142 | 5:10 | dark, global, dance, hypnotic |
| 63 | [Papaya Riot](src/songs/63-papaya-riot.js) | Moombahton, B♭ minor | 104 | 4:09 | playful, bass-heavy, global, dance |
| 64 | [Long Exposure](src/songs/64-long-exposure.js) | Rollers drum & bass, F minor | 174 | 4:24 | night, bass-heavy, dance, hypnotic |
| 65 | [Spring Loaded](src/songs/65-spring-loaded.js) | Jump-up drum & bass, G minor | 175 | 3:50 | playful, bass-heavy, dance, groovy |
| 66 | [Sea Smoke](src/songs/66-sea-smoke.js) | Atmospheric drum & bass, E♭ minor | 172 | 4:28 | dreamy, bass-heavy, dance, hypnotic |
| 67 | [Pressure Hull](src/songs/67-pressure-hull.js) | Halftime drum & bass, C minor | 170 | 4:08 | dark, bass-heavy, cinematic, half-time |
| 68 | [Cold Rolled](src/songs/68-cold-rolled.js) | Techstep, E minor | 174 | 4:14 | dark, bass-heavy, dance, hypnotic |
| 69 | [Bloco do Sol](src/songs/69-bloco-do-sol.js) | Sambass, A minor | 174 | 4:14 | uplifting, bass-heavy, global, dance |
| 70 | [Knock Twice](src/songs/70-knock-twice.js) | Drumfunk, D minor | 168 | 4:11 | dark, bass-heavy, groovy |
| 71 | [Vigil](src/songs/71-vigil.js) | Deep dubstep, F♯ minor | 140 | 4:07 | night, bass-heavy, half-time, hypnotic |
| 72 | [Low Ceiling](src/songs/72-low-ceiling.js) | Bass house, B minor | 126 | 4:19 | night, bass-heavy, dance, groovy |
| 73 | [Ankle Breaker](src/songs/73-ankle-breaker.js) | Footwork-jungle, C♯ minor | 160 | 4:24 | dark, playful, bass-heavy, dance |
| 74 | [Counterweight](src/songs/74-counterweight.js) | Rolling drum & bass, F minor | 174 | 3:40 | dark, bass-heavy, dance, cinematic |
| 75 | [Tin Roof Sound](src/songs/75-tin-roof-sound.js) | Steppers dub, C minor | 78 | 4:06 | night, bass-heavy, global, groovy |
| 76 | [Cloakroom Ticket](src/songs/76-cloakroom-ticket.js) | Speed garage, G minor | 134 | 3:49 | night, dance, bass-heavy, groovy |
| 77 | [Pawnshop Stereo](src/songs/77-pawnshop-stereo.js) | Big beat, E minor | 98 | 3:45 | playful, retro, bass-heavy, groovy |
| 78 | [House of Cards](src/songs/78-house-of-cards.js) | Jazz trap, B♭ minor | 144 | 3:33 | night, jazzy, bass-heavy, half-time |
| 79 | [Palm Reader](src/songs/79-palm-reader.js) | Amapiano, A Dorian | 113 | 3:57 | uplifting, bass-heavy, global, groovy |
| 80 | [Slag Glass](src/songs/80-slag-glass.js) | Industrial techno, E Phrygian | 138 | 4:24 | dark, dance, bass-heavy, hypnotic |
| 81 | [Canary Express](src/songs/81-canary-express.js) | Samba jungle, G major | 168 | 3:48 | uplifting, global, bass-heavy, dance |
| 82 | [Skip Trace](src/songs/82-skip-trace.js) | Footwork, C♯ minor | 160 | 3:24 | playful, bass-heavy, dance, half-time |
| 83 | [Fault Block](src/songs/83-fault-block.js) | Cinematic bass rock, D minor | 92 | 4:20 | epic, cinematic, bass-heavy, half-time |
| 84 | [Flywheel](src/songs/84-flywheel.js) | Hardgroove techno, G minor | 134 | 4:03 | dark, bass-heavy, rhythm-section, dance, hypnotic |
| 85 | [Silver Box](src/songs/85-silver-box.js) | Acid house, C minor | 124 | 4:00 | night, retro, rhythm-section, dance, hypnotic |
| 86 | [Taxi Rank](src/songs/86-taxi-rank.js) | Gqom, F minor | 127 | 3:46 | dark, night, bass-heavy, rhythm-section, hypnotic |
| 87 | [Skip Rope](src/songs/87-skip-rope.js) | UK funky, D minor | 130 | 3:41 | playful, global, rhythm-section, dance, groovy |
| 88 | [Five to the Bar](src/songs/88-five-to-the-bar.js) | Jersey club, F♯ minor | 140 | 3:25 | playful, bass-heavy, rhythm-section, dance, groovy |
| 89 | [Ladeira](src/songs/89-ladeira.js) | Baile funk, A minor | 130 | 3:48 | playful, bass-heavy, global, rhythm-section, dance |
| 90 | [Eight Bar Switch](src/songs/90-eight-bar-switch.js) | Grime, B minor | 140 | 3:56 | dark, bass-heavy, rhythm-section, dance, half-time |
| 91 | [Slide Rule](src/songs/91-slide-rule.js) | UK drill, C♯ minor | 142 | 3:53 | dark, night, bass-heavy, rhythm-section, half-time |
| 92 | [Negative Space](src/songs/92-negative-space.js) | Minimal drum & bass, B♭ minor | 170 | 3:45 | chill, night, acoustic, rhythm-section, hypnotic |
| 93 | [Crowbar](src/songs/93-crowbar.js) | Dance-punk, G minor | 122 | 3:56 | playful, bass-heavy, rhythm-section, dance, groovy |
| 94 | [Trunk Rattle](src/songs/94-trunk-rattle.js) | Miami bass, E♭ minor | 128 | 3:45 | playful, bass-heavy, retro, rhythm-section, dance |
| 95 | [Candongueiro](src/songs/95-candongueiro.js) | Kuduro, G♯ minor | 138 | 3:42 | playful, bass-heavy, global, rhythm-section, dance |
| 96 | [Yard Tape](src/songs/96-yard-tape.js) | Digital dancehall, A major | 98 | 3:35 | uplifting, playful, retro, rhythm-section, groovy |
| 97 | [Step Forward](src/songs/97-step-forward.js) | Motorik, D Mixolydian | 140 | 3:46 | uplifting, retro, rhythm-section, hypnotic |
| 98 | [Mano a Mano](src/songs/98-mano-a-mano.js) | Afro-Cuban descarga, G Mixolydian | 100 | 4:09 | playful, acoustic, global, rhythm-section, groovy |
| 99 | [Two-Man Job](src/songs/99-two-man-job.js) | Funk, E Dorian | 102 | 3:45 | playful, retro, rhythm-section, groovy |
| 100 | [Hundredweight](src/songs/100-hundredweight.js) | Cinematic percussion, D minor | 100 | 3:50 | epic, bass-heavy, cinematic, rhythm-section, half-time |
