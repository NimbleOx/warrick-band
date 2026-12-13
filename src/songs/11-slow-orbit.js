// ─────────────────────────────────────────────────────────────
//  Slow Orbit: smoky trip-hop in E minor.
//
//  A late-night spy film, drifting in orbit. A dusty, swung
//  breakbeat, a deep slow bass, minor 9th chords on a Rhodes-like
//  FM electric piano, cinematic strings, and a theremin singing
//  the theme with a wide vibrato and long glides between notes.
//  Under everything, the crackle of an old record.
//
//  Form (bars):
//     0  Intro      crackle and strings; the vibraphone hints at the motif
//     8  Beat       the break fades in from another room, then bass and Rhodes
//    16  Theme      the theremin sings the theme: A, A' (with vibes), then a
//                   climbing B phrase that ends with the beat cutting out
//    40  Interlude  the beat drops: piano alone while the strings swell,
//                   and the piano remembers the theme
//    56  Theme 2    fuller: a cello counter-melody, busier drums, a higher climax
//    80  Outro      the theme one last time, a tag on E minor, then the beat
//                   slows into a tape stop and only the record is left
//
//  The drums, the Rhodes, strings, cello and vibraphone are recordings
//  (see src/lib/samples.js). The bass and the theremin are synthesized:
//  an analog bass and a theremin are synthesizers anyway.
//
//  Like Gravity Well, one conductor function (at the bottom) runs on
//  every 16th note and works everything out from the bar and step, so
//  you can jump anywhere. Slow changes are automation lanes.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import {
  automation,
  collector,
  everyStep,
  hit,
  lineAt,
  noteAt,
  sectionAt,
  steps,
} from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Slow Orbit",
  description:
    "Trip-hop in E minor: a dusty swung break, Rhodes minor 9ths, smoky strings and a theremin drifting overhead.",
  style: "Trip-hop", // a short label for the song list
  bpm: 86,
  tags: ["night", "melancholy", "cinematic", "lo-fi", "opus-5-5-extra"],
  swing: 0.32,
  length: 94, // bars, about 4:22
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Beat", start: 8, type: "beat" },
    { name: "Theme", start: 16, type: "theme", phrases: ["A", "A2", "B"] },
    { name: "Interlude", start: 40, type: "interlude" },
    { name: "Theme 2", start: 56, type: "theme", phrases: ["A", "A2", "B2"], full: true },
    { name: "Outro", start: 80, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
//   keys     the Rhodes voicing (mostly rootless: the bass has the root)
//   strings  a wider, lower voicing for the string pad
//   bells    two high notes for the vibraphone accents
//   root     the bass note
const CHORDS = {
  Em9: { root: "E1", keys: ["G3", "D4", "F#4", "B4"], strings: ["E3", "B3", "D4", "G4"], bells: ["F#5", "B5"] },
  Cmaj9: { root: "C2", keys: ["G3", "B3", "D4", "E4"], strings: ["C3", "G3", "E4", "B4"], bells: ["E5", "B5"] },
  Am9: { root: "A1", keys: ["G3", "B3", "C4", "E4"], strings: ["A2", "E3", "C4", "G4"], bells: ["E5", "B5"] },
  B7b9: { root: "B1", keys: ["A3", "C4", "D#4", "F#4"], strings: ["B2", "F#3", "D#4", "A4"], bells: ["D#5", "A5"] },
  D9: { root: "D2", keys: ["F#3", "A3", "C4", "E4"], strings: ["D3", "A3", "F#4", "C5"], bells: ["E5", "A5"] },
  Gmaj9: { root: "G1", keys: ["F#3", "A3", "B3", "D4"], strings: ["G2", "D3", "B3", "F#4"], bells: ["F#5", "A5"] },
  "F#m7b5": { root: "F#1", keys: ["E3", "A3", "C4", "F#4"], strings: ["F#2", "C3", "A3", "E4"], bells: ["C5", "E5"] },
};

// One chord name per bar of each section. Chords change every two bars.
const P1 = ["Em9", "Em9", "Cmaj9", "Cmaj9", "Am9", "Am9", "B7b9", "B7b9"]; // the theme
const P2 = ["Cmaj9", "Cmaj9", "Am9", "Am9", "F#m7b5", "F#m7b5", "B7b9", "B7b9"]; // the climb
// The interlude walks down the circle of fifths and comes home to E minor.
const CIRCLE = ["Am9", "Am9", "D9", "D9", "Gmaj9", "Gmaj9", "Cmaj9", "Cmaj9",
  "F#m7b5", "F#m7b5", "B7b9", "B7b9", "Em9", "Em9", "B7b9", "B7b9"];
const PROGRESSIONS = {
  intro: ["Em9", "Em9", "Em9", "Em9", "Cmaj9", "Cmaj9", "B7b9", "B7b9"],
  beat: P1,
  theme: [...P1, ...P1, ...P2],
  interlude: CIRCLE,
  outro: [...P1, ...Array(8).fill("Em9")],
};

// ── Melodies ─────────────────────────────────────────────────
// One token per 16th note, two bars per line (one chord): a note name
// starts a note, "-" holds it, "." is silence. Notes that touch glide
// into each other, like a real theremin.

// The theremin. The motif is the first four notes: B up to E, then two
// steps up to G (5, 1, 2, b3), sighing back down to the seventh.
const THEREMIN = {
  A: [
    ". . B4 - E5 - - - - - F#5 - G5 - - - | - - - - - - - - F#5 - - - D5 - - -",
    ". . G4 - C5 - - - - - D5 - E5 - - - | - - - - - - - - D5 - - - B4 - - -",
    ". . E5 - A5 - - - - - - - G5 - - - | E5 - - - - - D5 - E5 - - - - - . .",
    "D#5 - - - - - C5 - - - B4 - - - - - | - - - - A4 - G4 - F#4 - - - - - . .",
  ],
  // A': the same opening, answered differently
  A2: [
    ". . B4 - E5 - - - - - F#5 - G5 - - - | - - - - - - - - B5 - - - A5 - G5 -",
    "E5 - - - - - - - . . D5 - E5 - G5 - | - - - - - - - - F#5 - - - E5 - - -",
    ". . E5 - A5 - - - - - - - B5 - - - | A5 - - - - - G5 - E5 - - - - - . .",
    "F#5 - - - - - D#5 - - - - - C5 - - - | B4 - - - - - - - - - - - - - . .",
  ],
  // B: the climb (over P2), ending on the leading chord
  B: [
    "G5 - - - - - - - E5 - - - F#5 - G5 - | B5 - - - - - - - - - A5 - G5 - - -",
    "E5 - - - - - - - . . C5 - D5 - E5 - | G5 - - - - - E5 - - - - - . . . .",
    ". . A4 - C5 - - - E5 - - - - - D5 - | C5 - - - - - - - A4 - - - - - . .",
    "B4 - - - D#5 - - - F#5 - - - A5 - - - | G5 - - - - - - - F#5 - - - - - . .",
  ],
  // B in Theme 2: the same climb, reaching higher
  B2: [
    "G5 - - - - - - - E5 - - - F#5 - G5 - | B5 - - - - - - - - - C6 - B5 - - -",
    "A5 - - - - - - - . . E5 - G5 - A5 - | C6 - - - - - B5 - - - A5 - - - . .",
    ". . A5 - C6 - - - - - B5 - A5 - - - | F#5 - - - - - - - E5 - - - - - . .",
    "D#5 - - - F#5 - - - A5 - - - C6 - - - | B5 - - - - - - - - - - - - - . .",
  ],
  // The outro: the motif twice more, then it winds down
  END: [
    ". . B4 - E5 - - - - - F#5 - G5 - - - | - - - - - - - - F#5 - - - D5 - - -",
    ". . G4 - C5 - - - - - D5 - E5 - - - | - - - - - - - - D5 - - - B4 - - -",
    "C5 - - - - - - - B4 - - - A4 - - - | - - - - - - - - G4 - - - A4 - - -",
    "B4 - - - - - - - - - - - . . . . | . . . . . . . . . . . . . . . .",
  ],
};

// The last four bars (one long line): home on E, held into the tape stop.
const TAG =
  ". . B4 - E5 - - - - - - - - - - - | - - - - - - - - G5 - - - - - F#5 - | " +
  "- - - - - - - - - - - - E5 - - - | - - - - - - - - - - - - - - - -";

// The cello counter-melody (Theme 2): long notes moving against the theremin.
const CELLO = {
  A: [
    "E4 - - - - - - - D4 - - - B3 - - - | - - - - G3 - A3 - B3 - - - - - - -",
    "C4 - - - - - - - B3 - - - G3 - - - | - - - - E3 - F#3 - G3 - - - - - - -",
    "A3 - - - - - - - B3 - - - C4 - - - | - - - - B3 - A3 - G3 - - - - - - -",
    "F#3 - - - - - - - A3 - - - C4 - - - | B3 - - - - - - - D#4 - - - - - - -",
  ],
  B: [
    "E4 - - - - - - - D4 - - - C4 - - - | B3 - - - - - - - - - - - C4 - D4 -",
    "E4 - - - - - - - - - - - C4 - - - | A3 - - - - - - - B3 - - - C4 - - -",
    "A3 - - - - - - - - - - - C4 - - - | E4 - - - - - - - D4 - - - C4 - - -",
    "B3 - - - - - - - - - - - A3 - - - | F#3 - - - - - - - D#3 - - - F#3 - - -",
  ],
};

// The piano's right hand in the interlude, one line per chord of CIRCLE.
// Arcs through each chord, then (third line from the end) the theme itself.
const INTERLUDE_PIANO = [
  ". . . . E5 - - - G5 - - - B5 - - - | A5 - - - - - - - G5 - - - E5 - - -",
  "F#5 - - - - - - - E5 - - - D5 - - - | C5 - - - - - - - A4 - - - - - - -",
  ". . . . D5 - - - F#5 - - - A5 - - - | B5 - - - - - - - A5 - - - F#5 - - -",
  "E5 - - - - - - - D5 - - - B4 - - - | G4 - - - - - - - - - - - . . . .",
  ". . . . C5 - - - E5 - - - A5 - - - | - - - - - - - - F#5 - - - E5 - - -",
  "D#5 - - - - - - - F#5 - - - A5 - - - | G5 - - - - - - - F#5 - - - - - - -",
  ". . B4 - E5 - - - - - F#5 - G5 - - - | - - - - - - - - F#5 - - - D5 - - -",
  "D#5 - - - - - C5 - - - B4 - - - - - | A4 - - - G4 - - - F#4 - - - . . . .",
];

// The vibraphone hinting at the motif in the intro (and echoing it at the end).
const INTRO_BELLS = [
  ". . . . B4 - - - E5 - - - F#5 - G5 - | - - - - - - - - . . . . . . . .",
  ". . . . G4 - - - C5 - - - D5 - E5 - | - - - - - - - - . . . . . . . .",
];

// ── Grids: one character per 16th over a two-bar chord ───────
// Bass:  R root   O root an octave up   F the fifth
//        A a semitone below the next chord's root (a chromatic step into it)
//        - hold   . silence
const BASS = {
  deep: "R--- ---- ---- ---- ---- ---- --.. ..A-",
  theme: "R--- ---- --R- ---- ---- ---- O-.. R-A-",
  full: "R--- --R- --R- ---- ---- --F- O-.. R-A-",
  long: "R--- ---- ---- ---- ---- ---- ---- --..",
};

// Rhodes comping: x = a chord, o = a softer chord, - hold, . silence
const COMP = {
  lazy: "x--- ---- ---- --.. .... .... ..o- ----",
  theme: "x--- ---- --.. o--- ---- ---- ---. ....",
  theme2: "x--- --.. ..o- ---- ---- --.. o--- --..",
  full: "x--- --o- ---- --.. x--- --.. o--- --..",
};

// Vibraphone accents: x = both bells, o = just the first
const BELLS = "......x......... ..........o.....";

// ── Drums: one bar per string, x = hit, o = soft ────────────
// Each part has two bars that alternate. Ghost notes are the quiet
// snare taps between the backbeats that make a break feel alive.
const GROOVES = {
  // The main break
  A: {
    kick: ["x... ..x. ..x. ....", "x... ..x. .x.. ..o."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..o. ...o .o.. ..o.", ".o.. ...o ..o. .o.o"],
    hat: ["x.o. x.oo x.o. x.o.", "x.o. x.o. x.oo x.o."],
    open: [".... .... .... ....", ".... .... .... ..x."],
  },
  // Theme 2: more ghosts, sixteenth hats, extra kicks
  B: {
    kick: ["x... ..x. ..x. ...o", "x.o. ..x. .x.. ...."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..oo ...o .o.o ..o.", ".oo. ...o ..oo .o.o"],
    hat: ["xoxo xoxo xoxo xoxo", "xoxo xoxo xoxo xo.."],
    open: [".... .... .... ....", ".... .... .... ..x."],
  },
  // The climb (B phrase): open hats on the offbeats
  C: {
    kick: ["x... ..x. ..x. ....", "x... ..x. .x.. x..."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..o. ...o .o.. ..o.", ".o.. ...o ..o. ...o"],
    hat: ["x.o. x.o. x.o. x.o.", "x.o. x.o. x.o. x.o."],
    open: [".... ..x. .... ..x.", ".... ..x. .... ...."],
  },
};

// Fills replace parts of the groove for one bar.
const FILLS = {
  // A little run of ghost notes at the end of a phrase
  pickup: { ghost: "..o. ...o .o.o oooo" },
  // A snare run into a new section
  roll: {
    kick: "x... ..x. x... ....",
    snare: ".... x... ..o. xoxx",
    ghost: "..o. ...o o... ....",
    hat: "x.o. x.o. x... ....",
    open: ".... .... .... ....",
  },
  // The beat stops on beat three (into the interlude)
  stop: {
    kick: "x... ..x. x... ....",
    snare: ".... x... x... ....",
    ghost: "..o. ...o .... ....",
    hat: "x.o. x.o. .... ....",
    open: ".... .... .... ....",
  },
};

// The drums coming back at the end of the interlude: snare taps, then toms.
const TOM_FILL = { snare: "........ oooo ...x", toms: "........ .... xxx." };
const TOM_NOTES = { 12: ["tom"], 13: ["tomLow", 2 ** (3 / 12)], 14: ["tomLow"] }; // [hit, rate]

// ── The tape stop and the run-out groove ─────────────────────
const TAPE_START = 91 * 16 + 8; // the 16th note where the tape starts to slow
const TAPE_STEPS = 12; // how long it takes to grind to a halt (in 16ths)
const TAPE_END = TAPE_START + TAPE_STEPS;
const RUNOUT = TAPE_END + 6; // after this the needle sits in the run-out groove
const REVOLUTION = 10; // 16ths per turn of the record (about 34 rpm)

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.

// Strings: they swell in through the intro, sit back under the theremin,
// open up for each climb, and make the big swell in the interlude.
const STRINGS_LEVEL = automation([
  [0, 0.55], [4, 0.9], [8, 0.7], [16, 0.5], [32, 0.5], [34, 0.68], [39, 0.75],
  [40, 0.55], [48, 0.8], [55.5, 1], [56, 0.6], [72, 0.6], [74, 0.75], [80, 0.65], [88, 0.75],
]);
const STRINGS_CUTOFF = automation(
  [
    [0, 900], [6, 3000], [8, 2700], [16, 3000], [32, 3000], [36, 4200], [40, 1800],
    [48, 3200], [55.5, 6500], [56, 3500], [72, 3500], [76, 4800], [80, 3200], [92, 1600],
  ],
  { exponential: true },
);

// The break starts muffled, as if from the next room, and opens up.
const DRUM_CUTOFF = automation([[8, 450], [11.5, 5000], [96, 5000]], { exponential: true });
const HAT_LEVEL = automation([[8, 0], [10, 0], [12, 1]]);

// Drum level: each theme starts a little held back and builds to its climb
const DRUM_LEVEL = automation([
  [8, 0.85], [16, 0.82], [24, 0.9], [32, 1], [40, 1],
  [55, 0.9], [56, 0.9], [64, 0.95], [72, 1], [80, 0.88], [88, 1],
]);

// The piano steps forward when it plays alone in the interlude
const KEYS_LEVEL = automation([[0, 1], [39.5, 1], [40, 2.4], [47.5, 2.4], [48, 1.9], [55.75, 1.9], [56, 1]]);

// More room around the piano when it plays alone
const KEYS_SPACE = automation([[0, 0.2], [39, 0.2], [41, 0.45], [55, 0.45], [56, 0.2]]);

// The record noise comes forward as the music stops, then fades away
const VINYL_LEVEL = automation([[0, 1], [91.5, 1], [92.25, 6], [93.5, 6], [94, 0]]);

// ── Helpers ──────────────────────────────────────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// A small deterministic hash: the same numbers always give the same
// "random" value from 0 to 1, so every bar plays the same way each time.
function hash(...values) {
  let h = 0x811c9dc5;
  for (const v of values) {
    h = Math.imul(h ^ (v | 0), 0x01000193);
    h ^= h >>> 13;
  }
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

function chordNameAt(bar) {
  const section = sectionAt(info, Math.max(0, Math.min(bar, info.length - 1)));
  return PROGRESSIONS[section.type][section.bar];
}
const chordAt = (bar) => CHORDS[chordNameAt(bar)];

// A chord starts on the first bar of a section or when the chord changes.
function chordStarts(bar) {
  return sectionAt(info, bar).bar === 0 || chordNameAt(bar) !== chordNameAt(bar - 1);
}

// The strings bow each new chord, and bow a long chord again every two
// bars (a single bow can't hold for ever).
function bowStarts(bar) {
  let start = bar;
  while (start > 0 && !chordStarts(start)) start--;
  return (bar - start) % 2 === 0;
}
function bowBars(bar) {
  let n = 1;
  while (bar + n < info.length && !bowStarts(bar + n)) n++;
  return n;
}

// Position within a two-bar line (0-31). Sections start on even bars.
const inLine = (sectionBar, step) => (sectionBar % 2) * 16 + step;

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "rhodes", "strings", "vibraphone"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// toms and ghost are set against the rest of their kit.
const VOLUME = {
  shells: 0, toms: 0, snare: -10, ghost: -9.5, hats: -23, crash: -26,
  strings: -12.5, cello: -7, vibes: -13.5, keys: -10,
};

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   instruments ─→ music ─→ glue ─→ dust ─┬─→ dry ───────────┬─→ speakers
  //                                          └─→ tape ─→ wet ───┘
  //   record noise (crackle, hiss, run-out) ─→ vinyl ─→ speakers
  // The tape is a delay line: stretching its delay time slows everything
  // down, pitch and all, like a tape machine losing power. The music only
  // goes through it for the tape stop at the very end (wet is silent until
  // then). The record noise goes around it, so it carries on afterwards.
  const dry = add(new Tone.Gain(1).toDestination());
  const wet = add(new Tone.Gain(0).toDestination());
  const tape = add(new Tone.Delay({ delayTime: 0, maxDelay: 1.5 }).connect(wet));
  const dust = add(new Tone.Filter({ type: "lowpass", frequency: 11000, rolloff: -12 }).connect(dry));
  dust.connect(tape);
  // Gentle glue: just enough to hold the band together, so fills and
  // the climbs can still lift
  const glue = add(
    new Tone.Compressor({ threshold: -16, ratio: 2, knee: 8, attack: 0.03, release: 0.3 }).connect(dust),
  );
  const music = add(new Tone.Gain(0.94).connect(glue)); // -0.5 dB of headroom

  // One shared reverb and one shared echo, fed by send gains
  const reverb = add(new Tone.Reverb({ decay: 4.5, preDelay: 0.03, wet: 1 }).connect(music));
  const reverbSend = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.38, wet: 1 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 }));
  echo.chain(echoTone, music);
  echoTone.connect(reverbSend(0.35));
  const echoSend = (amount) => add(new Tone.Gain(amount).connect(echo));

  // ── Drums ───────────────────────────────────────────────────
  // Kick, snare and ghosts go through gentle saturation (half wet) and a
  // lowpass for the dusty sound; the hats skip it to stay crisp.
  const drumBus = add(new Tone.Gain(1).connect(music));
  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  const drumDrive = add(new Tone.Distortion({ distortion: 0.3, oversample: "4x", wet: 0.45 }).connect(drumTone));

  // The recorded kit: kick and toms, then the snare and its ghost notes
  // with some reverb, all through the drive
  const shells = add(kit("drums", { volume: VOLUME.shells, levels: { tom: VOLUME.toms, tomLow: VOLUME.toms } }).connect(drumDrive));
  const snareFilter = add(new Tone.Filter(260, "highpass").connect(drumDrive));
  snareFilter.connect(reverbSend(0.22));
  const snares = add(kit("drums", { volume: VOLUME.snare, levels: { ghost: VOLUME.ghost } }).connect(snareFilter));

  const hatFilter = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  const hats = add(kit("drums", { volume: VOLUME.hats }));
  hats.chain(add(new Tone.Filter(500, "highpass")), hatFilter);

  // Crash: dark and washy, mostly reverb
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000 }).connect(music));
  crashTone.connect(reverbSend(0.5));
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone);

  // Swell: a reversed-cymbal whoosh into the next section
  const swellFilter = add(new Tone.Filter(500, "highpass").connect(music));
  swellFilter.connect(reverbSend(0.4));
  const swellSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.05 },
      volume: -30,
    }).connect(swellFilter),
  );

  // ── Bass: a deep, round analog bass with a soft "bwow" at the start
  //    of each note. It ducks under the kick so they don't fight. ──
  const bassBus = add(new Tone.Gain(1).connect(music));
  const bass = add(
    new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      filter: { type: "lowpass", rolloff: -24, Q: 1.2 },
      filterEnvelope: { attack: 0.02, decay: 0.6, sustain: 0.35, release: 0.4, baseFrequency: 85, octaves: 2.6 },
      envelope: { attack: 0.012, decay: 0.4, sustain: 0.85, release: 0.3 },
      portamento: 0.05,
      volume: -14,
    }).connect(bassBus),
  );

  function duck(time, amount = 1) {
    const g = bassBus.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    g.linearRampToValueAtTime(1 - 0.55 * amount, time);
    g.linearRampToValueAtTime(1, time + 0.28);
  }

  // ── Rhodes: a recorded one, through a stereo tremolo like an old
  //    suitcase piano ──────────────────────────────────────────
  const keysTremolo = add(new Tone.Tremolo({ frequency: 4.2, depth: 0.45, spread: 120 }).connect(music).start());
  const keysSpace = add(new Tone.Gain(0.2).connect(reverb));
  keysTremolo.connect(keysSpace);
  const keysGain = add(new Tone.Gain(1).connect(keysTremolo)); // follows KEYS_LEVEL
  const keysTone = add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 }).connect(keysGain));
  const keys = add(sampler("rhodes", { release: 0.6, volume: VOLUME.keys }).connect(keysTone));

  // ── Strings: slow attacks, through a lowpass that the automation
  //    opens and closes ───────────────────────────────────────
  const stringGain = add(new Tone.Gain(0).connect(music));
  stringGain.connect(reverbSend(0.45));
  const stringTone = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -12, Q: 0.7 }).connect(stringGain));
  const strings = add(sampler("strings", { attack: 2.2, release: 2, volume: VOLUME.strings }).connect(stringTone));

  // ── Theremin: a sine with portamento (it glides between notes that
  //    touch) and a wide vibrato that blooms as each note is held ──
  const thereminGain = add(new Tone.Gain(1).connect(music));
  thereminGain.connect(reverbSend(0.4));
  thereminGain.connect(echoSend(0.28));
  const thereminTone = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 }).connect(thereminGain));
  const theremin = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.12, decay: 0.3, sustain: 0.9, release: 0.5 },
      portamento: 0.16,
      volume: -14,
    }).connect(thereminTone),
  );
  // Vibrato of up to ±36 cents (a third of a semitone each way)
  const vibrato = add(new Tone.LFO({ frequency: 5.3, min: -36, max: 36, amplitude: 0.5 }));
  vibrato.connect(theremin.detune);
  vibrato.start();

  // ── Cello: the Theme 2 counter-melody, low and bowed ─────────
  const celloGain = add(new Tone.Gain(1).connect(music));
  celloGain.connect(reverbSend(0.45));
  const celloTone = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 }).connect(celloGain));
  const cello = add(sampler("strings", { attack: 0.2, release: 0.6, volume: VOLUME.cello }).connect(celloTone));

  // ── Vibraphone, with the motor's tremolo. Also plays the harp-like
  //    glissandos. ──────────────────────────────────────────────
  const vibesGain = add(new Tone.Gain(1).connect(music));
  vibesGain.connect(reverbSend(0.5));
  vibesGain.connect(echoSend(0.3));
  const vibesTremolo = add(new Tone.Tremolo({ frequency: 5.5, depth: 0.3, spread: 60 }).connect(vibesGain).start());
  const vibes = add(sampler("vibraphone", { release: 1.2, volume: VOLUME.vibes }).connect(vibesTremolo));

  // ── The record: sparse filtered ticks, a faint hiss, and the
  //    thump of the run-out groove at the end ────────────────────
  const vinyl = add(new Tone.Gain(1).toDestination());
  const crackleTone = add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -12 }).connect(vinyl));
  const crackle = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.0005, decay: 0.008, sustain: 0, release: 0.02 },
      volume: -32,
    }).chain(add(new Tone.Filter(1400, "highpass")), crackleTone),
  );
  const thump = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2,
      envelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.05 },
      volume: -30,
    }).connect(vinyl),
  );
  const hissTone = add(new Tone.Filter({ type: "bandpass", frequency: 3000, Q: 0.5 }).connect(vinyl));
  const hiss = add(new Tone.Noise({ type: "pink", volume: -38 }).connect(hissTone));
  hiss.sync().start(0); // follows the transport, so it starts wherever playback does

  // ── Playing things ──────────────────────────────────────────
  function kick(time, velocity = 1) {
    shells.play("kick", time, velocity);
    duck(time, velocity);
  }
  const snare = (time, velocity = 1) => snares.play("snare", time, velocity);
  const hat = (time, velocity, open = false) => hats.play(open ? "hatOpen" : "hat", time, velocity);
  const crash = (time, velocity) => crashes.play("crash", time, velocity);

  function swell(time, length) {
    swellSynth.envelope.attack = length;
    const f = swellFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.linearRampToValueAtTime(500, time + 0.01);
    f.exponentialRampToValueAtTime(7000, time + length);
    swellSynth.triggerAttackRelease(length, time, 0.8);
  }

  // One bar of the break. A fill swaps in some of its parts.
  function drums(time, bar, step, groove, { fill = null, hats = true } = {}) {
    const p = bar % 2;
    const f = fill ? FILLS[fill] : {};
    const human = (salt) => 0.88 + 0.12 * hash(bar, step, salt);

    const k = hit(f.kick ?? groove.kick[p], step);
    const s = hit(f.snare ?? groove.snare[p], step);
    if (k) kick(time, k * human(1));
    if (s) {
      const rising = fill === "roll" && step >= 8 ? 0.75 + (step - 8) * 0.04 : 1;
      snare(time, s * human(2) * rising);
    } else {
      let g = hit(f.ghost ?? groove.ghost[p], step);
      if (!g && step % 2 === 1 && hash(bar, step, 3) < 0.07) g = 0.6; // a stray ghost now and then
      // Ghosts sit a few milliseconds late, which makes the groove lazier.
      if (g) snares.play("ghost", time + 0.004 + 0.008 * hash(bar, step, 4), 0.55 * g * human(5));
    }
    if (hats) {
      const level = HAT_LEVEL(bar + step / 16);
      const open = hit(f.open ?? groove.open[p], step);
      const h = open || hit(f.hat ?? groove.hat[p], step);
      if (h && level > 0.01) hat(time, h * level * human(6), open > 0);
    }
  }

  // The drums coming back at the end of the interlude
  function tomFill(time, step) {
    const s = hit(TOM_FILL.snare, step);
    if (s) snare(time, s === 1 ? 0.9 : 0.2 + (step - 8) * 0.07);
    if (hit(TOM_FILL.toms, step)) {
      const [drum, rate] = TOM_NOTES[step];
      shells.play(drum, time, 0.75, { rate });
    }
  }

  function bassLine(pattern, i, time, bar, velocity = 0.9) {
    const b = noteAt(pattern, i);
    if (!b) return;
    const note =
      b.symbol === "A"
        ? transpose(chordAt(bar + (i < 16 ? 2 : 1)).root, -1) // a step below the next chord
        : transpose(chordAt(bar).root, { R: 0, O: 12, F: 7 }[b.symbol]);
    bass.triggerAttackRelease(note, steps(b.length), time, velocity);
  }

  // A chord, rolled a little from the bottom up like a real hand
  function rolled(notes, length, time, velocity, seed, spread = 0.014) {
    notes.forEach((note, k) => {
      const v = velocity * (0.85 + 0.15 * hash(seed, k, 9));
      keys.triggerAttackRelease(note, Math.max(0.05, length - k * spread), time + k * spread, v);
    });
  }

  function comp(pattern, i, time, bar, level = 1) {
    const c = noteAt(pattern, i);
    if (c) rolled(chordAt(bar).keys, steps(c.length), time, (c.symbol === "x" ? 0.7 : 0.5) * level, bar * 32 + i);
  }

  function playLine(synth, line, i, time, velocity, octave = 0) {
    const n = lineAt(line, i);
    if (n) synth.triggerAttackRelease(transpose(n.note, octave), steps(n.length), time, velocity);
    return n;
  }

  function sing(line, i, time, velocity = 0.9) {
    const n = lineAt(line, i);
    if (!n) return;
    const length = steps(n.length);
    // Long notes sing out a little more.
    theremin.triggerAttackRelease(n.note, length, time, velocity * (0.85 + 0.15 * Math.min(1, n.length / 8)));
    // The vibrato starts narrow and opens up as the note is held.
    const depth = vibrato.amplitude;
    depth.cancelAndHoldAtTime(time);
    depth.linearRampToValueAtTime(0.25, time + 0.08);
    depth.linearRampToValueAtTime(1, time + 0.08 + Math.min(0.8, length * 0.6));
  }

  function bells(i, time, bar, level) {
    const v = hit(BELLS, i);
    if (!v) return;
    const [low, high] = chordAt(bar).bells;
    if (v === 1) {
      vibes.triggerAttackRelease(high, 1.2, time, 0.5 * level);
      vibes.triggerAttackRelease(low, 1.2, time + 0.03, 0.42 * level);
    } else {
      vibes.triggerAttackRelease(low, 1, time, 0.36 * level);
    }
  }

  // Harp-like glissando up through a chord on the vibraphone
  function gliss(chord, time, count = 6, velocity = 0.4) {
    const notes = [...chord.keys.map((n) => transpose(n, 12)), ...chord.keys.map((n) => transpose(n, 24))];
    notes.slice(0, count).forEach((note, k) => {
      vibes.triggerAttackRelease(note, 0.6, time + k * steps(0.5), velocity * (0.7 + (0.3 * k) / count));
    });
  }

  // The tape stop. While the delay time grows as t²/2T, the tape's speed
  // falls in a straight line from full speed to a standstill, so the
  // pitch slides down faster and faster. The level fades out as it stops.
  function tapeStop(time) {
    const length = steps(TAPE_STEPS);
    const points = 64;
    const curve = Array.from({ length: points + 1 }, (_, k) => {
      const t = (k / points) * length;
      return (t * t) / (2 * length);
    });
    // Switch over to the tape path (the delay is still near zero, so the
    // two paths sound the same during the 10 ms crossfade).
    dry.gain.cancelAndHoldAtTime(time);
    dry.gain.linearRampToValueAtTime(0, time + 0.01);
    tape.delayTime.cancelAndHoldAtTime(time);
    tape.delayTime.setValueCurveAtTime(curve, time, length);
    const g = wet.gain;
    g.cancelAndHoldAtTime(time);
    g.linearRampToValueAtTime(1, time + 0.01);
    g.linearRampToValueAtTime(1, time + length * 0.4);
    g.linearRampToValueAtTime(0.45, time + length * 0.78);
    g.linearRampToValueAtTime(0, time + length * 0.97);
    // Everything is silent after this: let the voices go.
    const end = time + length;
    strings.releaseAll(end);
    keys.releaseAll(end);
    vibes.releaseAll(end);
    cello.releaseAll(end);
    for (const synth of [theremin, bass]) synth.triggerRelease(end);
  }

  // The record: zero to two tiny ticks per 16th, now and then a louder
  // pop, and after the tape stop the needle bumping the run-out groove.
  // A noise source can't be started earlier than a start it already has
  // scheduled, so ticks go out strictly in time order, and any tick that
  // would land on the tail of the previous one is skipped.
  let nextTick = 0;
  function tick(time, length, velocity) {
    if (time < nextTick) return;
    crackle.triggerAttackRelease(length, time, velocity);
    nextTick = time + length + 0.03; // the tick has fully died away by then
  }
  function record(time, n) {
    const rate = n >= TAPE_END ? 0.42 : 0.3;
    const ticks = [];
    for (const k of [0, 1]) {
      if (hash(n, k, 21) >= rate) continue;
      const r = hash(n, k, 23);
      ticks.push({ at: time + hash(n, k, 22) * steps(0.7), length: 0.001 + 0.004 * r, velocity: 0.1 + 0.9 * r ** 5 });
    }
    if (n >= RUNOUT && (n - RUNOUT) % REVOLUTION === 0) {
      thump.triggerAttackRelease("A1", 0.1, time, 0.8);
      ticks.push({ at: time + 0.015, length: 0.004, velocity: 0.7 });
    }
    ticks.sort((a, b) => a.at - b.at).forEach((t) => tick(t.at, t.length, t.velocity));
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }; section.bar counts from the
  // start of the section. The strings are played by the conductor.

  function intro({ time, bar, step, section }) {
    const sb = section.bar;
    // The vibraphone hints at the motif, far away
    if (sb >= 2 && sb < 6) playLine(vibes, INTRO_BELLS[Math.floor((sb - 2) / 2)], inLine(sb, step), time, 0.42);
    if (sb === section.bars - 1) {
      if (step === 0) swell(time, steps(16));
      if (step === 8) gliss(chordAt(bar), time, 6, 0.35);
    }
  }

  function beat({ time, bar, step, section }) {
    const sb = section.bar;
    const i = inLine(sb, step);
    const last = sb === section.bars - 1;
    drums(time, bar, step, GROOVES.A, { fill: last ? "roll" : sb === 3 ? "pickup" : null });
    bassLine(BASS.deep, i, time, bar);
    if (sb >= 4) comp(COMP.lazy, i, time, bar);
    if (last) {
      if (step === 8) swell(time, steps(8));
      if (step === 12) gliss(chordAt(bar + 1), time, 5, 0.35);
    }
  }

  function theme({ time, bar, step, section }) {
    const phrase = Math.floor(section.bar / 8);
    const name = section.phrases[phrase];
    const phraseBar = section.bar % 8;
    const line = Math.floor(phraseBar / 2);
    const i = inLine(phraseBar, step);
    const full = Boolean(section.full);
    const last = section.bar === section.bars - 1;
    const intoInterlude = last && info.sections[section.index + 1]?.type === "interlude";

    // Drums: groove A, the open-hat groove for the climb, the busier
    // groove B in Theme 2; fills at the end of each phrase.
    let fill = null;
    if (last) fill = intoInterlude ? "stop" : "roll";
    else if (phraseBar === 7) fill = phrase === 1 ? "roll" : "pickup";
    const groove = full ? GROOVES.B : name === "B" ? GROOVES.C : GROOVES.A;
    drums(time, bar, step, groove, { fill });
    if (step === 0 && phraseBar === 0) crash(time, section.bar > 0 ? 0.45 : full ? 1 : 0.8);
    if (intoInterlude && step === 8) crash(time, 0.9); // the beat drops out here
    if (last && !intoInterlude && step === 8) swell(time, steps(8));

    // Bass and Rhodes get busier phrase by phrase
    if (!(intoInterlude && step > 8)) {
      const style = full ? ["theme", "full", "full"][phrase] : ["deep", "theme", "theme"][phrase];
      bassLine(BASS[style], i, time, bar);
    }
    const compStyle = full ? ["theme2", "full", "full"][phrase] : ["theme", "theme2", "theme2"][phrase];
    comp(COMP[compStyle], i, time, bar);

    // The theremin sings; in Theme 2 the cello answers underneath
    sing(THEREMIN[name][line], i, time);
    if (full) playLine(cello, CELLO[name === "B2" ? "B" : "A"][line], i, time, 0.75);

    // Vibraphone accents from the second phrase on (all through Theme 2),
    // and a glissando into the climb
    if (full || phrase > 0) bells(i, time, bar, full ? 1 : 0.8);
    if (phrase === 1 && phraseBar === 7 && step === 8) gliss(chordAt(bar + 1), time);
  }

  function interlude({ time, bar, step, section }) {
    const sb = section.bar;
    const i = inLine(sb, step);
    // Piano alone: a soft left-hand chord (without the top note, which is
    // where the right hand plays), and the right hand on top
    if (i === 0) rolled(chordAt(bar).keys.slice(0, 3), steps(26), time, 0.55, bar, 0.03);
    playLine(keys, INTERLUDE_PIANO[Math.floor(sb / 2)], i, time, 0.72);
    // The bass returns for the second half, as the strings swell
    if (sb >= 8) bassLine(BASS.long, i, time, bar, 0.75);
    if (sb === 7 && step === 8) gliss(chordAt(bar + 1), time, 6, 0.32);
    if (sb === section.bars - 1) {
      if (step === 0) swell(time, steps(16));
      tomFill(time, step);
    }
  }

  function outro({ time, bar, step, section }) {
    const n = bar * 16 + step;
    if (n === TAPE_START) tapeStop(time);
    const sb = section.bar;
    const i = inLine(sb, step);
    if (step === 0 && (sb === 0 || sb === 8)) crash(time, sb === 0 ? 0.75 : 0.55);

    if (sb < 8) {
      // The theme one last time; the hats drop out for a few bars
      drums(time, bar, step, GROOVES.A, { fill: sb === 7 ? "pickup" : null, hats: sb < 4 || sb === 7 });
      bassLine(BASS.theme, i, time, bar);
      comp(COMP.theme, i, time, bar);
      sing(THEREMIN.END[Math.floor(sb / 2)], i, time, 0.85);
      if (sb < 4) playLine(cello, CELLO.A[Math.floor(sb / 2)], i, time, 0.65);
    } else {
      // The tag: home on E minor, the whole band, until the tape stops
      drums(time, bar, step, GROOVES.A);
      bassLine(BASS.theme, i, time, bar);
      comp(COMP.lazy, i, time, bar);
      sing(TAG, (sb - 8) * 16 + step, time);
      // Four bars on one note: two bows, the second taking over smoothly
      if (sb === 8 && step === 0) {
        cello.triggerAttackRelease("E3", steps(34), time, 0.6);
        cello.triggerAttackRelease("E3", steps(30), time + steps(32), 0.55);
      }
      if (sb === 10) playLine(vibes, INTRO_BELLS[0], step, time, 0.32, 12); // the motif, an octave up
    }
  }

  const PLAY = { intro, beat, theme, interlude, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const n = bar * 16 + step;

      // Follow the automation lanes.
      const glide = steps(1);
      stringTone.frequency.rampTo(STRINGS_CUTOFF(position), glide, time);
      stringGain.gain.rampTo(STRINGS_LEVEL(position), glide, time);
      drumTone.frequency.rampTo(DRUM_CUTOFF(position), glide, time);
      drumBus.gain.rampTo(DRUM_LEVEL(position), glide, time);
      keysGain.gain.rampTo(KEYS_LEVEL(position), glide, time);
      keysSpace.gain.rampTo(KEYS_SPACE(position), glide, time);
      vinyl.gain.rampTo(VINYL_LEVEL(position + 1 / 16), glide, time); // reaches 0 as the song ends

      // If the song is played again after it ended, put the tape back:
      // the dry path on, the tape path off and rewound. (On a fresh song
      // nothing here is scheduled at all.)
      if (step === 0 && n < TAPE_START && dry.gain.getValueAtTime(time) < 0.999) {
        wet.gain.cancelAndHoldAtTime(time);
        wet.gain.linearRampToValueAtTime(0, time + 0.01);
        tape.delayTime.cancelAndHoldAtTime(time + 0.01);
        tape.delayTime.linearRampToValueAtTime(0, time + 0.03);
        dry.gain.cancelAndHoldAtTime(time);
        dry.gain.linearRampToValueAtTime(1, time + glide);
      }

      record(time, n);
      if (n >= TAPE_END) return; // only the record is left

      // Strings: a new bow on every chord change and every two bars of a
      // long chord. A new chord takes over cleanly; a fresh bow on the same
      // chord overlaps the old one by half a bar, so there's no dip.
      if (step === 0 && n < TAPE_START && bowStarts(bar)) {
        const next = bar + bowBars(bar);
        const sameChord = next < info.length && !chordStarts(next);
        const length = bowBars(bar) * 16 + (sameChord ? 8 : -2);
        strings.triggerAttackRelease(chordAt(bar).strings, steps(length), time, 0.75);
      }

      PLAY[section.type]({ time, bar, step, section });
    }),
  );

  return dispose;
}
