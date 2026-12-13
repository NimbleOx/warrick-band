// ─────────────────────────────────────────────────────────────
//  Rainline: liquid drum & bass in C minor, 174 bpm.
//
//  Rain on a city at night: melancholic, but always moving forward.
//  Rhodes-style electric piano voicings (minor 9ths, major 9ths,
//  a lydian #11 and a b9 dominant), a two-step breakbeat, a rolling
//  reese over a clean sine sub, airy pads, and a soft vocal-like lead
//  whose hook ("G, Bb, C ... Eb, D, C, Bb") comes back all through.
//
//  Form (bars):
//    0  Rain      rain, drips and pads; the piano and a muffled kick creep in
//   16  Intro     filtered two-step drums, piano chords, sub; the vocal hums a teaser
//   32  Build     drums open up, snare roll, noise riser, one beat of silence
//   40  Drop 1    two-step + long rolling reese; the vocal hook enters at bar 56
//   72  Break     a different chord walk: piano arpeggios, pads, vocal; then the
//                 piano takes the hook while the beat creeps back
//   96  Build 2   the reese teases under the riser
//  104  Drop 2    a new rolling bass, busier drums, piano skank, then a piano
//                 counter-riff and vocal chops
//  136  Switch    half-time drums, sliding bass, the hook as call and response;
//                 ends with a tape stop
//  152  Bridge    a breath: the hook alone over pads and a soft beat
//  160  Finale    everything open: bright pads and piano, the hook with a harmony
//  192  Outro     the beat sinks into the rain, one last Cm9 rings out
//
//  The drums and the electric piano (a Rhodes) are recordings (see
//  src/lib/samples.js); the pads, bass and vocal are synthesized.
//
//  Everything is driven by one function that runs on every 16th note
//  (the conductor, at the bottom), so you can jump anywhere and it
//  plays right. Slow changes are drawn as automation lanes.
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
import { kit as recordedKit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Rainline",
  description:
    "Liquid drum & bass in C minor: rain, Rhodes-style 9th chords, a rolling reese and a soft vocal hook.",
  style: "Liquid drum & bass", // a short label for the song list
  bpm: 174,
  tags: ["night", "melancholy", "jazzy", "dance", "opus-5-5-extra"],
  length: 216, // bars, about 4:58
  sections: [
    { name: "Rain", start: 0, type: "rain" },
    { name: "Intro", start: 16, type: "intro" },
    { name: "Build", start: 32, type: "build" },
    {
      name: "Drop 1", start: 40, type: "drop",
      // One entry per 8 bars:
      bass: ["A", "A", "A", "A"], //  bass grooves (BASS below)
      kit: ["two", "two", "two", "two"], //  drum kits (KITS)
      keys: ["stab", "stab", "stab", "stab"], //  piano part (KEYS, or "riff")
      vox: [null, null, "melody", "melody"], //  vocal part
      // One entry per 4 bars: "hats/ride" (HATS, RIDES; "-" = no ride)
      hats: ["roll/-", "roll/-", "roll/quarter", "roll2/quarter",
             "off/eighth", "off/eighth", "shuffle/eighth", "roll2/bell"],
      // Fills by bar (the rest of every 8th bar gets a fill picked by hash)
      fills: { 15: "dropout", 31: "toms" },
    },
    { name: "Break", start: 72, type: "breakdown", harmony: "break" },
    { name: "Build 2", start: 96, type: "build", tease: true },
    {
      name: "Drop 2", start: 104, type: "drop",
      bass: ["B", "B", "B", "D"],
      kit: ["busy", "busy", "busy", "busy"],
      keys: ["skank", "skank", "riff", "riff"],
      vox: [null, "chop", null, "chop"],
      hats: ["roll/quarter", "shuffle/quarter", "roll2/eighth", "off/bell",
             "roll/eighth", "shuffle/eighth", "roll2/bell", "open/eighth"],
      fills: { 15: "dropout", 31: "rush" },
    },
    {
      name: "Switch", start: 136, type: "drop",
      bass: ["C", "C"],
      kit: ["half", "busy"],
      keys: ["stab", "stab"],
      vox: ["call", "call"],
      hats: ["open/-", "open/quarter", "roll/eighth", "shuffle/bell"],
      fills: { 7: "triplet", 15: "tapestop" },
    },
    { name: "Bridge", start: 152, type: "bridge" },
    {
      name: "Finale", start: 160, type: "drop",
      bass: ["A", "D", "B", "D"],
      kit: ["two", "two", "busy", "busy"],
      keys: ["full", "full", "full", "full"],
      vox: ["melody", "melody", "harmony", "harmony"],
      hats: ["roll/eighth", "roll2/eighth", "off/bell", "shuffle/eighth",
             "roll/bell", "off/eighth", "roll2/bell", "open/eighth"],
      fills: { 15: "toms", 31: "rush" },
    },
    { name: "Outro", start: 192, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// Each chord: its bass root, a 4-note voicing for the electric piano
// (the pad plays the same voicing an octave up), and the "fifth" the
// bass may jump to, in semitones above the root. Two bars per chord.
const chord = (name, root, notes, five = 7) => ({ name, root, notes, five });

// The main 16-bar walk, used everywhere except the first half of the break
const MAIN = [
  chord("Cm9", "C2", ["Eb3", "G3", "Bb3", "D4"]),
  chord("Abmaj9", "Ab1", ["Eb3", "G3", "Bb3", "C4"]),
  chord("Fm9", "F1", ["Eb3", "Ab3", "C4", "G4"]),
  chord("G7sus4(b9)", "G1", ["F3", "Ab3", "C4", "D4"]),
  chord("Ebmaj9", "Eb2", ["D3", "G3", "Bb3", "F4"]),
  chord("Bb/D", "D2", ["F3", "Bb3", "C4", "D4"], 3),
  chord("Abmaj7#11", "Ab1", ["Eb3", "G3", "C4", "D4"]),
  chord("G7(b9)", "G1", ["F3", "Ab3", "B3", "D4"]),
];

// The break wanders somewhere else for 16 bars before coming home
const BREAK = [
  chord("Abmaj9", "Ab1", ["Eb3", "G3", "Bb3", "C4"]),
  chord("Gm7(11)", "G1", ["F3", "Bb3", "C4", "D4"]),
  chord("Fm9", "F1", ["Eb3", "Ab3", "C4", "G4"]),
  chord("Ebmaj9", "Eb2", ["D3", "G3", "Bb3", "F4"]),
  chord("Dm7b5(11)", "D2", ["F3", "Ab3", "C4", "G4"], 6),
  chord("G7(b9)", "G1", ["F3", "Ab3", "B3", "D4"]),
  chord("Abmaj7#11", "Ab1", ["Eb3", "G3", "C4", "D4"]),
  chord("G7sus4(b9)", "G1", ["F3", "Ab3", "C4", "D4"]),
];

// Chords count from the start of each section (every section is a
// multiple of 8 bars long, so each one starts on a fresh phrase).
function chordFor(section, bar) {
  if (section.type === "outro" && bar >= 16) return MAIN[0]; // home
  if (section.harmony === "break") {
    if (bar < 16) return BREAK[Math.floor(bar / 2)];
    return MAIN[Math.floor((bar - 16) / 2) % MAIN.length];
  }
  return MAIN[Math.floor(bar / 2) % MAIN.length];
}

// ── The vocal hook, one line per bar over the 16-bar main walk ──
// One note per 16th: "-" holds, "." is silence.
const MELODY = [
  "G4  -  -  -  -  -  Bb4 -  C5  -  -  -  -  -  -  -", //  Cm9
  ".   .  .  .  Eb5 -  D5  -  C5  -  -  -  Bb4 -  -  -",
  "G4  -  -  -  -  -  -   -  -   -  -  -  .   .  .  .", //  Abmaj9
  ".   .  .  .  .   .  .   .  Bb4 -  C5  -  Eb5 -  -  -",
  "F5  -  -  -  -  -  Eb5 -  C5  -  -  -  -  -  -  -", //  Fm9
  ".   .  .  .  Ab4 -  C5  -  Eb5 -  -  -  D5  -  C5 -",
  "D5  -  -  -  -  -  -   -  C5  -  -  -  Ab4 -  -  -", //  G7sus4(b9)
  "G4  -  -  -  -  -  -   -  .   .  .  .  .   .  .  .",
  "G4  -  -  -  -  -  Bb4 -  D5  -  -  -  -  -  -  -", //  Ebmaj9: the hook, answered
  ".   .  .  .  F5  -  Eb5 -  D5  -  -  -  Bb4 -  -  -",
  "C5  -  -  -  -  -  -   -  D5  -  -  -  -  -  -  -", //  Bb/D
  ".   .  .  .  .   .  .   .  Bb4 -  C5  -  D5  -  Eb5 -",
  "G5  -  -  -  -  -  F5  -  Eb5 -  -  -  D5  -  -  -", //  Abmaj7#11: the peak
  "C5  -  -  -  -  -  -   -  .   .  .  .  Eb5 -  D5  -",
  "D5  -  -  -  -  -  -   -  F5  -  -  -  Eb5 -  D5  -", //  G7(b9)
  "B4  -  -  -  -  -  -   -  -   -  -  -  .   .  .  .",
];

// The vocal in the middle of the break (bars 8-15 of BREAK)
const BREAK_MELODY = [
  "F4  -  -  -  -  -  Ab4 -  C5  -  -  -  -  -  -  -", //  Dm7b5
  ".   .  .  .  Eb5 -  D5  -  C5  -  -  -  -  -  -  -",
  "B4  -  -  -  -  -  -   -  D5  -  -  -  F5  -  -  -", //  G7(b9)
  "Eb5 -  -  -  -  -  -   -  D5  -  -  -  -  -  -  -",
  "C5  -  -  -  -  -  Eb5 -  D5  -  -  -  -  -  -  -", //  Abmaj7#11
  ".   .  .  .  G4  -  Bb4 -  C5  -  -  -  -  -  -  -", //  the hook, hiding
  "D5  -  -  -  -  -  -   -  C5  -  -  -  -  -  -  -", //  G7sus4(b9)
  ".   .  .  .  .   .  .   .  .   .  .  .  .   .  .  .",
];

// Digits pick a note of the current chord's voicing (0-3), up an
// octave; 4-7 are the same notes two octaves up. Two bars each.
const ARP = "0-1- 2-3- 5--- 3-2- 1-2- 3-4- 6--- 5-.."; //  piano, break
const RIFF = "3.2. 1... 2.0. ..1. 3.2. 1... 0-.. 2..."; //  piano counter-line, Drop 2
const CHOP = "..2. .2.. 3-.. 1... ..2. .2.. 3-.. ..0-"; //  vocal chops, Drop 2

// Piano chord rhythms, two bars each: x = chord, o = softer chord,
// "-" holds, "." lets go. (Spaced so no more than two chords ring at once.)
const KEYS = {
  hold: "x--- ---- ---- ---- ---- ---- ---- ---.",
  intro: "x--- ---- ---- --o- ---- ---- o--- ---.",
  halves: "x--- ---. x--- ---. x--- ---. x--- ---.",
  stab: "x--- ---- --o- ---- ---- --o- ---- ---.",
  skank: "x-.. ..o. ..o- .... o-.. ..x. ..o- ....",
  full: "x--- ---. --x- ---- x--- ---. --x- --..",
};

// ── Bass grooves ─────────────────────────────────────────────
// Two bars each, four per groove (one per chord of an 8-bar phrase).
//   r = root   u = root an octave up   f = the chord's "fifth"
//   - = hold   . = silence
// The reese plays an octave above the sub; the sub stays on the root.
const BASS = {
  // Drop 1: long notes that lock to the kick
  A: [
    "r--- ---- --r- ---- r--- ---. ..u- -f--",
    "r--- ---- --r- --u- ---- --.. --r- ----",
    "r--- ---- --f- ---- r--- ---. ..r- -u--",
    "r--- ---- --r- ---- r--- -.r- ..u- u-f-",
  ],
  // Drop 2: rolling 3+3+3+3+2+2 movement
  B: [
    "r--r --u- -r-- u-r- r--r --u- -f-- u-r-",
    "r--r --u- -r-- u-f- r--r --u- -r-- f-u-",
    "r--r --u- -r-- u-r- r--r --f- -u-- r---",
    "r--r --u- -r-- u-r- r-r- u-r- f-u- r-u-",
  ],
  // Switch: long notes that slide into each other
  C: [
    "r--- ---- ---- u--- r--- ---- f--- u---",
    "r--- ---- ---- u--- f--- ---- r--- ----",
    "r--- ---- ---- u--- r--- --u- ---- r---",
    "r--- ---- --u- --r- u-r- u-r- f--- ----",
  ],
  // Climax: long first bar, busy second bar
  D: [
    "r--- ---- --r- -u-- r--- --.. r-u- -f--",
    "r--- ---- --r- -u-- r--r --u- -r-- u-r-",
    "r--- ---- --f- -u-- r--- --.. r-u- -r--",
    "r--- ---- --r- -u-- r-r- u-r- u-f- u-r-",
  ],
};
const SLIDING = ["C"]; // grooves whose notes glide

// ── Drums ────────────────────────────────────────────────────
// Kick and snare: x = hit, o = soft. Ghosts, hats and ride use LEVELS.
// Two one-bar variations each, alternating.
const KITS = {
  // Two-step: kick on 1 and the "and" of 3, snare on 2 and 4
  two: {
    kick: ["x... .... ..x. ....", "x... .... ..x. ...."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: [".... ...g .g.. ....", "..g. ...g .g.. ..g."],
  },
  // Busier: a double kick and more ghost notes
  busy: {
    kick: ["x... .... ..x. ....", "x.x. .... ..x. ...."],
    snare: [".... x... .... x...", ".... x... .... x..."],
    ghost: ["..g. ...g .g.g ...g", ".... .g.g ..g. .g.g"],
  },
  // Half-time: the snare only on beat 3
  half: {
    kick: ["x... .... ..x. ....", "x... .... ...x ..x."],
    snare: [".... .... x... ....", ".... .... x... ...."],
    ghost: [".... .g.. .... .g.g", "..g. .... ..g. g..g"],
  },
  // No backbeat yet: kick and ghosts only
  soft: {
    kick: ["x... .... ..x. ....", "x... .... ..x. ...."],
    snare: ["....", "...."],
    ghost: [".... ...g .g.. ...g", "..g. ...g .g.. ..g."],
  },
};

// X loud, x normal, o soft, g ghost, O open hat
const LEVELS = { X: 1, x: 0.8, o: 0.5, g: 0.25, O: 0.7 };

const HATS = {
  eighth: "x.o. x.o. x.o. x.o.",
  roll: "xgog xgog xgog xgog",
  roll2: "xgog xgox xgog xoxx",
  off: "ogxg ogxg ogxg ogxg",
  shuffle: "xg.g xgo. xg.g x.og",
  open: "g.O. g.O. g.O. gxO.",
};
const RIDES = {
  quarter: "x... x... x... x...",
  eighth: "x.o. x.o. x.o. x.o.",
  bell: "x..o ..x. .o.. x.o.",
};

// Fills take over the end of a bar, from step `from` on.
const FILLS = {
  roll: { from: 12, snare: ".... .... .... oxxX" },
  toms: { from: 8, snare: ".... .... x.xx .xxX", kick: ".... .... x... ....", toms: true },
  rush: { from: 8, snare: ".... .... gogo xoxX", kick: ".... .... x... ...." },
  triplet: { from: 12, triplet: true },
  dropout: { from: 12, silent: true }, //  everything stops for one beat
  tapestop: { from: 8, silent: true, tapestop: true }, //  the bass winds down
};
const RANDOM_FILLS = ["roll", "toms", "rush", "triplet"];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes a jump.

// Rain: fills the quiet parts, gone in the drops
const RAIN = automation([
  [0, 0.3], [1, 1], [16, 1], [28, 0.55], [36, 0.3], [40, 0],
  [72, 0], [73, 0.85], [90, 0.75], [100, 0.3], [104, 0],
  [152, 0], [153, 0.55], [159, 0.3], [160, 0],
  [194, 0], [204, 0.9], [216, 1],
]);

// Pads: dark in the rain, brighter in each drop, wide open in the finale
const PAD_CUTOFF = automation(
  [
    [0, 450], [8, 900], [16, 1200], [32, 1400], [40, 2600], [72, 3200],
    [72, 1300], [88, 2000], [96, 1500], [104, 2800], [136, 3400], [152, 2800],
    [152, 1500], [160, 6000], [192, 6000], [204, 2200], [216, 700],
  ],
  { exponential: true },
);
// Pads sit back a little in the first two drops, to make room
const PAD_LEVEL = automation([
  [0, 0.4], [2, 1], [40, 1], [40, 0.7], [72, 0.7], [72, 1],
  [104, 1], [104, 0.65], [152, 0.65], [152, 1], [216, 1],
]);

// Drums: muffled in the intro, opening through each build, sinking in the outro
const DRUM_CUTOFF = automation(
  [
    [0, 500], [16, 700], [24, 1400], [31.75, 3500], [39.75, 15000], [40, 18000],
    [72, 18000], [72, 1000], [88, 1000], [96, 2600], [103.75, 15000], [104, 18000],
    [152, 18000], [152, 1800], [159.75, 13000], [160, 18000],
    [192, 18000], [200, 1600], [208, 700], [216, 500],
  ],
  { exponential: true },
);

// The whole bass bus closes as the beat leaves (the sub stays)
const BASS_CUTOFF = automation([[192, 18000], [199, 900], [204, 260]], { exponential: true });

// Centre of the reese's slow filter drift (see the conductor)
const REESE_CUT = automation(
  [
    [0, 400], [40, 800], [56, 1000], [72, 900], [96, 260], [101.75, 1500], [104, 1100],
    [120, 1300], [136, 1400], [152, 1200], [160, 1300], [176, 1600], [192, 1500], [200, 500],
  ],
  { exponential: true },
);

// Piano and vocal brightness
const EP_TONE = automation(
  [[0, 1500], [16, 2000], [40, 3000], [72, 2200], [104, 3200], [152, 2200],
   [160, 4500], [192, 4500], [216, 1400]],
  { exponential: true },
);
const LEAD_TONE = automation(
  [[0, 1600], [40, 2200], [72, 2000], [104, 2600], [152, 1800], [160, 4000], [192, 3600], [200, 1800]],
  { exponential: true },
);

// Thins the whole mix out at the end of each build, so the drop lands
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 260], [40, 20], [101, 20], [103.75, 260], [104, 20],
   [157, 20], [159.75, 220], [160, 20]],
  { exponential: true },
);

const FADE_OUT = automation([[206, 1], [216, 0.03]], { exponential: true });

// Lifts the ambient layers together (rain, drips, pad, piano), keeping their
// balance: the rain intro and the opening of the break would be too quiet otherwise.
const AMBIENCE = automation([
  [0, 2], [12, 2], [16, 1.6], [24, 1],
  [72, 1], [73, 2.24], [76, 2.24], [80, 1.4], [86, 1.4], [90, 1],
]);

// Master level: +1.5 dB, a touch less in the finale where the peaks are highest
const MASTER = automation([[0, 1.19], [160, 1.19], [160, 1.12], [192, 1.12], [192, 1.19]]);

// Noise sweeps (in bars): risers before drops, downlifters after them
const SWEEPS = [
  { from: 14, to: 16, f0: 400, f1: 3500, v0: -46, v1: -30 }, //  rain → intro
  { from: 32, to: 39.75, f0: 300, f1: 9000, v0: -42, v1: -17 }, //  build
  { from: 72, to: 74, f0: 7000, f1: 250, v0: -22, v1: -46 }, //  into the break
  { from: 96, to: 103.75, f0: 300, f1: 9000, v0: -42, v1: -16 }, //  build 2
  { from: 134, to: 136, f0: 700, f1: 7000, v0: -40, v1: -24 }, //  into the switch
  { from: 151, to: 152, f0: 600, f1: 6000, v0: -36, v1: -24 }, //  under the tape stop
  { from: 156, to: 159.75, f0: 400, f1: 8000, v0: -42, v1: -17 }, //  into the finale
  { from: 200, to: 203, f0: 6000, f1: 250, v0: -26, v1: -48 }, //  the beat leaves
];

// ── Small helpers ────────────────────────────────────────────
const stripped = new Map();
const symbolAt = (pattern, i) => {
  if (!stripped.has(pattern)) stripped.set(pattern, pattern.replace(/[\s|]/g, ""));
  return stripped.get(pattern)[i] ?? ".";
};
const level = (pattern, i) => LEVELS[symbolAt(pattern, i)] ?? 0;

// Deterministic "random" number in [0, 1) for a (bar, step, salt):
// the same bar always plays the same way.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x79b9, 0xc2b2ae35) ^ Math.imul(c + 0x7f4a, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const up = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// The harmony voice in the finale: a diatonic sixth below the melody
// (C natural minor), which keeps it inside the chords.
const SCALE = [0, 2, 3, 5, 7, 8, 10];
function sixthBelow(note) {
  const midi = Tone.Frequency(note).toMidi();
  const degree = SCALE.indexOf(midi % 12);
  if (degree < 0) return Tone.Frequency(midi - 9, "midi").toFrequency(); // B natural
  const target = degree - 5;
  const octave = Math.floor(midi / 12) + Math.floor(target / 7);
  return Tone.Frequency(octave * 12 + SCALE[(target + 7) % 7], "midi").toFrequency();
}

function fillFor(section, bar) {
  const name =
    section.fills?.[bar] ??
    (bar % 8 === 7 ? RANDOM_FILLS[Math.floor(hash(section.start + bar, 0, 3) * RANDOM_FILLS.length)] : null);
  return name ? FILLS[name] : null;
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "rhodes"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// ghost and toms are set against the snare, ride against the hats.
const VOLUME = { kick: 1.5, snare: -7, ghost: 0, toms: 0, hats: -23, ride: 0, crash: -25, keys: -18.5 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums → drumBus → drumFilter ─┐
  //   sub, reese → bassBus → bassFilter ─┤
  //   piano, pad → keysBus ──────────────┤
  //   vocal, rain, drips, sweeps ────────┴→ out → mixHighpass → speakers
  // One reverb and one ping-pong delay, fed by send gains.
  // bassBus ducks under every kick; keysBus pumps gently in the drops.
  const mixHighpass = add(new Tone.Filter(20, "highpass").toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));
  const reverb = add(new Tone.Reverb({ decay: 4.5, preDelay: 0.025, wet: 1 }));
  reverb.chain(add(new Tone.Filter(220, "highpass")), out);
  const delay = add(new Tone.PingPongDelay({ delayTime: "8n.", feedback: 0.32, wet: 1 }));
  const delayTone = add(new Tone.Filter(3000, "lowpass"));
  delay.chain(delayTone, out);
  const toReverb = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const toDelay = (amount) => add(new Tone.Gain(amount).connect(delay));
  delayTone.connect(toReverb(0.3));

  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -24, Q: 0.9 }).connect(out));
  drumFilter.connect(toReverb(0.06));
  const drumBus = add(new Tone.Gain(1).connect(drumFilter));
  const bassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -24 }).connect(out));
  const bassBus = add(new Tone.Gain(1).connect(bassFilter));
  const keysBus = add(new Tone.Gain(1).connect(out));

  // A smooth dip that eases back: the sidechain.
  function duck(param, time, depth, recover) {
    param.cancelAndHoldAtTime(Math.max(0, time - 0.008));
    param.linearRampToValueAtTime(depth, time);
    param.linearRampToValueAtTime(depth, time + 0.02);
    param.linearRampToValueAtTime(1, time + recover);
  }

  // ── Drums ───────────────────────────────────────────────────
  const kicks = add(recordedKit("drums", { volume: VOLUME.kick }).connect(drumBus));
  // Snare, ghost notes and the toms in fills
  const shells = add(recordedKit("drums", { volume: VOLUME.snare, levels: { ghost: VOLUME.ghost, tom: VOLUME.toms, tomLow: VOLUME.toms } }));
  shells.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 })), drumBus);
  // Hats and ride, under a lowpass so the top end stays smooth
  const cymbals = add(recordedKit("drums", { volume: VOLUME.hats, levels: { ride: VOLUME.ride } }));
  cymbals.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 })), drumBus);
  // Crash: outside the drum filter, so it stays bright at section changes
  const crashes = add(recordedKit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }));
  crashes.chain(add(new Tone.Filter(300, "highpass")), crashTone, out);
  crashTone.connect(toReverb(0.35));

  const kick = (time, velocity = 1, pump = false) => {
    kicks.play("kick", time, velocity);
    duck(bassBus.gain, time, 1 - 0.78 * velocity, 0.17);
    if (pump) duck(keysBus.gain, time, 0.72, 0.22);
  };
  // `pitch` tunes the drum (G3 is as recorded). A fill with little snare
  // `noise` is played on the toms: the rack tom, then the floor tom
  // for the low notes.
  const snare = (time, velocity = 1, pitch = "G3", noise = 1) => {
    const semitones = Tone.Frequency(pitch).toMidi() - 55;
    if (noise < 0.6) {
      const low = semitones < -4;
      shells.play(low ? "tomLow" : "tom", time, velocity, { rate: 2 ** ((semitones + (low ? 7 : 0)) / 12) });
    } else {
      shells.play(velocity < 0.3 ? "ghost" : "snare", time, velocity, { rate: 2 ** (semitones / 12) });
    }
    if (velocity > 0.6) duck(bassBus.gain, time, 0.6, 0.12);
  };
  const hat = (time, velocity, open = false) => cymbals.play(open ? "hatOpen" : "hat", time, velocity);
  const ride = (time, velocity) => cymbals.play("ride", time, velocity);
  const crash = (time, velocity) => crashes.play("crash", time, velocity);

  function playFill(fill, time, step, amount) {
    if (fill.triplet) {
      // Six snares across the last beat, falling in pitch
      if (step === fill.from) {
        for (let i = 0; i < 6; i++) snare(time + steps((i * 2) / 3), (0.4 + i * 0.11) * amount, up("A3", -i * 2), 0.8);
      }
      return;
    }
    if (fill.kick && hit(fill.kick, step)) kick(time, amount);
    const s = level(fill.snare, step);
    if (s) {
      const pitch = fill.toms ? up("A3", -(step - fill.from) * 1.5) : undefined;
      snare(time, s * amount, pitch, fill.toms ? 0.45 : 1);
    }
  }

  // One 16th of the beat: kit + hats + ride, with an optional fill.
  function beat(time, bar, step, kitName, hatName, rideName, fill, { amount = 1, pump = false } = {}) {
    const kit = KITS[kitName];
    const v = bar % 2;
    if (fill && step >= fill.from) {
      if (fill.silent) return;
      playFill(fill, time, step, amount);
    } else {
      const k = hit(kit.kick[v], step);
      if (k) kick(time, k * amount, pump);
      const s = hit(kit.snare[v], step);
      if (s) snare(time, s * amount);
      const g = level(kit.ghost[v], step);
      if (g) snare(time, g * amount * (0.75 + 0.5 * hash(bar, step, 1)));
    }
    const h = symbolAt(HATS[hatName], step);
    if (h !== ".") hat(time, LEVELS[h] * amount * (0.8 + 0.2 * hash(bar, step, 2)), h === "O");
    const r = rideName === "-" ? 0 : level(RIDES[rideName], step);
    if (r) ride(time, r * amount);
  }

  // ── Bass: a clean sine sub, and a reese above it ────────────
  const sub = add(
    new Tone.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.008, decay: 0.1, sustain: 1, release: 0.08 } }),
  ).connect(bassBus);
  sub.volume.value = -15;

  // Reese: two detuned saws (they beat slowly against each other),
  // a per-note filter envelope, then a second lowpass that drifts
  // slowly (the conductor moves it), gentle drive, and a final lowpass.
  const reeseSweep = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -12, Q: 1 }));
  const reese = add(
    new Tone.MonoSynth({
      oscillator: { type: "fatsawtooth", count: 2, spread: 24 },
      filter: { type: "lowpass", rolloff: -24, Q: 1.5 },
      filterEnvelope: { attack: 0.006, decay: 0.35, sustain: 0.5, release: 0.2, baseFrequency: 260, octaves: 2.4 },
      envelope: { attack: 0.006, decay: 0.2, sustain: 0.9, release: 0.09 },
      volume: -19,
    }),
  );
  const reeseDrive = add(new Tone.Distortion({ distortion: 0.22, oversample: "4x" }));
  reese.chain(reeseSweep, reeseDrive, add(new Tone.Filter(2800, "lowpass")), add(new Tone.Filter(80, "highpass")), bassBus);

  function bassNote(symbol, chord, time, length, { glide = false, withSub = true, velocity = 1 } = {}) {
    const offset = symbol === "u" ? 12 : symbol === "f" ? chord.five : 0;
    reese.portamento = glide ? 0.06 : 0;
    reese.triggerAttackRelease(up(chord.root, 12 + offset), length, time, velocity);
    if (withSub) {
      sub.portamento = glide ? 0.06 : 0;
      sub.triggerAttackRelease(up(chord.root, symbol === "f" ? chord.five : 0), length, time, velocity);
    }
  }

  function subNote(time, note, length, velocity) {
    sub.portamento = 0;
    sub.triggerAttackRelease(note, steps(length), time, velocity);
  }

  // The "tape stop": the bass slows and sinks two octaves.
  function tapeStop(time, chord) {
    const length = steps(12);
    const high = up(chord.root, 12);
    const low = up(chord.root, 0);
    reese.portamento = 0;
    sub.portamento = 0;
    reese.triggerAttackRelease(high, length, time);
    sub.triggerAttackRelease(low, length, time);
    reese.frequency.exponentialRampToValueAtTime(high / 4, time + length);
    sub.frequency.exponentialRampToValueAtTime(low / 4, time + length);
  }

  // ── Electric piano: a recorded Rhodes, through a stereo tremolo ──
  const epTone = add(new Tone.Filter({ type: "lowpass", frequency: 2500, rolloff: -12 }));
  const tremolo = add(new Tone.Tremolo({ frequency: 3.2, depth: 0.35, spread: 140 }).start());
  const ep = add(sampler("rhodes", { release: 0.3, volume: VOLUME.keys }));
  const epLevel = add(new Tone.Gain(1));
  ep.chain(tremolo, epTone, epLevel, keysBus);
  epLevel.connect(toReverb(0.28));
  epLevel.connect(toDelay(0.12));

  // Chords from a 2-bar rhythm in KEYS
  function comp(time, section, bar, step, pattern, amount = 0.7) {
    const n = noteAt(pattern, (bar % 2) * 16 + step);
    if (!n) return;
    const velocity = (n.symbol === "x" ? 1 : 0.65) * amount;
    ep.triggerAttackRelease(chordFor(section, bar).notes, steps(n.length) * 0.92, time, velocity);
  }

  // Single notes picked from the chord by a digit pattern (ARP, RIFF)
  function riff(time, section, bar, step, pattern, amount) {
    const n = noteAt(pattern, (bar % 2) * 16 + step);
    if (!n) return;
    const d = Number(n.symbol);
    const note = up(chordFor(section, bar).notes[d % 4], 12 * (1 + Math.floor(d / 4)));
    ep.triggerAttackRelease(note, steps(n.length) * 0.9, time, amount * (0.8 + 0.2 * hash(bar, step, 4)));
  }

  // A melody line played on the piano
  function keysLine(time, line, step, amount) {
    const n = lineAt(line, step);
    if (n) ep.triggerAttackRelease(n.note, steps(n.length) * 0.9, time, amount);
  }

  // ── Pad: wide detuned saws, slow attack, darkened by a lowpass ──
  const padFilter = add(new Tone.Filter({ type: "lowpass", frequency: 450, rolloff: -24 }));
  const padLevel = add(new Tone.Gain(0));
  const pad = add(
    new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "fatsawtooth", count: 3, spread: 32 },
      envelope: { attack: 1.1, decay: 0.8, sustain: 0.75, release: 2.2 },
      volume: -27,
    }),
  );
  pad.maxPolyphony = 16; // two chords overlap in their long release
  pad.chain(padFilter, padLevel, keysBus);
  padLevel.connect(toReverb(0.5));

  function padChord(time, chord, length = 31, velocity = 0.6) {
    pad.triggerAttackRelease(chord.notes.map((n) => up(n, 12)), steps(length), time, velocity);
  }

  // ── The vocal: a soft saw shaped into vowels by two formant peaks,
  //    with gliding pitch and vibrato that blooms on long notes.
  //    A second voice sings the harmony in the finale. ──────────
  const leadTone = add(new Tone.Filter({ type: "lowpass", frequency: 1600, rolloff: -12 }));
  const formant1 = add(new Tone.Filter({ type: "peaking", frequency: 700, Q: 2.5, gain: 9 }));
  const formant2 = add(new Tone.Filter({ type: "peaking", frequency: 1150, Q: 3, gain: 7 }));
  const vibrato = add(new Tone.Vibrato({ frequency: 5.2, depth: 0 }));
  const leadOut = add(new Tone.Gain(1).connect(out));
  leadOut.connect(toReverb(0.35));
  leadOut.connect(toDelay(0.2));
  const leadIn = add(new Tone.Filter(220, "highpass"));
  leadIn.chain(leadTone, formant1, formant2, vibrato, leadOut);
  const voice = (volume) =>
    add(
      new Tone.Synth({
        oscillator: { type: "sawtooth" },
        envelope: { attack: 0.04, decay: 0.3, sustain: 0.8, release: 0.28 },
        portamento: 0.035,
        volume,
      }),
    ).connect(leadIn);
  const lead = voice(-21);
  const lead2 = voice(-25);

  // Each note opens from "oo" to "ah" and settles towards "oh".
  function vowel(time, length) {
    for (const [f, closed, open, settle] of [[formant1.frequency, 380, 760, 560], [formant2.frequency, 900, 1250, 980]]) {
      f.cancelAndHoldAtTime(time);
      f.exponentialRampToValueAtTime(closed, time + 0.015);
      f.exponentialRampToValueAtTime(open, time + 0.015 + Math.min(0.12, length * 0.5));
      if (length > 0.35) f.exponentialRampToValueAtTime(settle, time + length);
    }
    const d = vibrato.depth;
    d.cancelAndHoldAtTime(time);
    d.linearRampToValueAtTime(0.03, time + 0.015);
    if (length > 0.3) d.linearRampToValueAtTime(0.2, time + Math.min(length, 0.8));
  }

  function sing(time, line, step, { amount = 0.85, harmony = false } = {}) {
    const n = lineAt(line, step);
    if (!n) return;
    const length = steps(n.length) * 0.92;
    vowel(time, length);
    lead.triggerAttackRelease(n.note, length, time, amount);
    if (harmony) lead2.triggerAttackRelease(sixthBelow(n.note), length, time, amount * 0.8);
  }

  function chop(time, section, bar, step) {
    const n = noteAt(CHOP, (bar % 2) * 16 + step);
    if (!n) return;
    const length = steps(n.length) * 0.7;
    vowel(time, length);
    lead.triggerAttackRelease(up(chordFor(section, bar).notes[Number(n.symbol) % 4], 12), length, time, 0.7);
  }

  // ── Rain: pink noise, gently filtered, plus a few drips ─────
  const rainGain = add(new Tone.Gain(0).connect(out));
  rainGain.connect(toReverb(0.3));
  const rainTone = add(new Tone.Filter({ type: "lowpass", frequency: 3600, rolloff: -12 }));
  const rain = add(new Tone.Noise({ type: "pink", volume: -16 }));
  rain.chain(add(new Tone.Filter(500, "highpass")), rainTone, rainGain);
  rain.start();

  // A drip is a tiny sine that bends upwards, placed somewhere in the stereo field
  const dripLevel = add(new Tone.Gain(1).connect(out));
  dripLevel.connect(toReverb(0.7));
  dripLevel.connect(toDelay(0.25));
  const dripPan = add(new Tone.Panner(0).connect(dripLevel));
  const drip = add(
    new Tone.Synth({ oscillator: { type: "sine" }, envelope: { attack: 0.003, decay: 0.06, sustain: 0, release: 0.03 } }),
  ).connect(dripPan);
  drip.volume.value = -30;

  function dripAt(time, bar, step) {
    const f = 1100 * 2 ** (1.2 * hash(bar, step, 7));
    dripPan.pan.rampTo(hash(bar, step, 8) * 1.4 - 0.7, 0.01, Math.max(0, time - 0.02));
    drip.triggerAttackRelease(f, 0.03, time, 0.35 + 0.5 * hash(bar, step, 9));
    drip.frequency.exponentialRampToValueAtTime(f * 1.8, time + 0.045);
  }

  // ── Sweeps: one noise voice for risers and downlifters ──────
  const sweepFilter = add(new Tone.Filter({ type: "bandpass", frequency: 400, Q: 1.6 }));
  const sweep = add(
    new Tone.NoiseSynth({ noise: { type: "white" }, envelope: { attack: 0.08, decay: 0.05, sustain: 1, release: 0.25 } }),
  );
  sweep.volume.value = -40;
  sweep.chain(sweepFilter, out);
  sweepFilter.connect(toReverb(0.45));

  function sweepLane(time, position) {
    const s = SWEEPS.find((s) => position >= s.from && position < s.to);
    if (!s) return;
    const t = (position - s.from) / (s.to - s.from);
    const frequency = s.f0 * (s.f1 / s.f0) ** t;
    const volume = s.v0 + (s.v1 - s.v0) * t;
    if (Math.abs(position - s.from) < 1e-6) {
      sweepFilter.frequency.cancelAndHoldAtTime(time);
      sweepFilter.frequency.exponentialRampToValueAtTime(frequency, time + 0.01);
      sweep.volume.cancelAndHoldAtTime(time);
      sweep.volume.linearRampToValueAtTime(volume, time + 0.01);
      sweep.triggerAttackRelease(steps((s.to - s.from) * 16), time);
    } else {
      sweepFilter.frequency.rampTo(frequency, steps(1), time);
      sweep.volume.rampTo(volume, steps(1), time);
    }
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }; section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.

  function rainSection({ time, step, section }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    if (step === 0 && bar % 2 === 0) padChord(time, chord, 31, 0.55);
    if (bar >= 8) comp(time, section, bar, step, KEYS.hold, 0.5);
    // A muffled heartbeat under the rain
    if (bar >= 12 && hit("x... .... ..x. ....", step)) kick(time, bar >= 14 ? 0.6 : 0.45);
  }

  function intro({ time, step, section }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    if (step === 0 && bar % 2 === 0) {
      padChord(time, chord);
      if (bar >= 8) subNote(time, chord.root, 30, 0.55);
    }
    comp(time, section, bar, step, KEYS.intro, 0.65);
    const fill = bar === 7 ? FILLS.roll : bar === 15 ? FILLS.rush : null;
    beat(time, bar, step, "two", bar < 8 ? "eighth" : "roll", bar < 8 ? "-" : "quarter", fill, { amount: 0.85 });
    // A teaser: the second half of the hook, hummed through the rain
    if (bar >= 8 && bar < 12) sing(time, MELODY[bar], step, { amount: 0.5 });
  }

  function build({ time, step, section, progress }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    const last = bar === section.bars - 1;
    if (step === 0 && bar % 2 === 0) {
      padChord(time, chord);
      // Build 2: the reese hums underneath, its filter rising (REESE_CUT)
      if (section.tease && bar < 6) bassNote("r", chord, time, steps(32), { withSub: false, velocity: 0.8 });
    }
    if (last && step >= 12) return; // one beat of silence before the drop
    comp(time, section, bar, step, bar < 4 ? KEYS.intro : KEYS.halves, 0.6 + 0.35 * progress);
    if (bar < 4) {
      beat(time, bar, step, "two", "roll", bar < 2 ? "-" : "eighth", null);
      return;
    }
    // The roll: quarters, eighths, then sixteenths, rising in pitch
    const roll = (bar - 4 + step / 16) / 4;
    if (bar < 6 && (step === 0 || step === 10)) kick(time, 0.8);
    if (step % 2 === 0) hat(time, 0.45 + 0.3 * roll);
    const every = [4, 2, 2, 1][bar - 4];
    if (step % every === 0) {
      const pitch = up("G3", Math.round(roll * 12));
      const velocity = 0.3 + 0.65 * roll;
      snare(time, velocity, pitch);
      if (last && step >= 8) snare(time + steps(0.5), velocity, pitch);
    }
  }

  // When a bass note should stop: at the end of the section, or where
  // a dropout or tape stop cuts in.
  function noteEnd(section, start, length) {
    let end = Math.min(start + length, section.bars * 16);
    const first = Math.floor(start / 16);
    for (let b = first; b <= first + 1; b++) {
      const f = b < section.bars ? fillFor(section, b) : null;
      const cut = f?.silent ? b * 16 + (f.tapestop ? 0 : f.from) : Infinity;
      if (cut > start) end = Math.min(end, cut);
    }
    return end;
  }

  function drop({ time, step, section }) {
    const bar = section.bar;
    const phrase = Math.floor(bar / 8);
    const chord = chordFor(section, bar);
    const fill = fillFor(section, bar);
    const [hatName, rideName] = section.hats[Math.floor(bar / 4)].split("/");

    if (step === 0) {
      if (bar === 0) crash(time, 1);
      else if (bar % 8 === 0) crash(time, bar % 16 === 0 ? 0.8 : 0.55);
      if (bar % 2 === 0) padChord(time, chord);
    }

    beat(time, bar, step, section.kit[phrase], hatName, rideName, fill, { pump: true });

    // Bass
    const groove = section.bass[phrase];
    if (fill?.tapestop) {
      if (step === 0) tapeStop(time, chord);
    } else if (!(fill?.silent && step >= fill.from)) {
      const n = noteAt(BASS[groove][Math.floor(bar / 2) % 4], (bar % 2) * 16 + step);
      if (n) {
        const start = bar * 16 + step;
        const length = steps(noteEnd(section, start, n.length) - start);
        bassNote(n.symbol, chord, time, length, { glide: SLIDING.includes(groove) });
      }
    }
    if (fill?.tapestop && step >= 8) return; // only the pads and the sweep go on

    // Piano
    const keys = section.keys[phrase];
    if (keys === "riff") riff(time, section, bar, step, RIFF, 0.55);
    else comp(time, section, bar, step, KEYS[keys], keys === "full" ? 0.85 : 0.7);

    // Vocal
    const vox = section.vox[phrase];
    if (vox === "melody" || vox === "harmony") {
      sing(time, MELODY[bar % 16], step, { harmony: vox === "harmony" });
    } else if (vox === "chop") {
      chop(time, section, bar, step);
    } else if (vox === "call" && bar % 2 === 0) {
      // The opening of the hook, then its answer, each left hanging for a bar
      if (bar < 8) sing(time, MELODY[0], step, { amount: 0.75 });
      else if (bar < 14) sing(time, MELODY[8], step, { amount: 0.75 });
    }
  }

  function breakdown({ time, step, section }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    if (step === 0 && bar === 0) crash(time, 0.6);
    if (step === 0 && bar % 2 === 0) {
      padChord(time, chord, 31, 0.65);
      if (bar >= 4) subNote(time, chord.root, 30, 0.5);
    }
    if (bar < 16) {
      // Piano arpeggios over the wandering chords; the vocal joins halfway
      riff(time, section, bar, step, ARP, bar < 8 ? 0.5 : 0.38);
      if (bar >= 8) sing(time, BREAK_MELODY[bar - 8], step, { amount: 0.8 });
      return;
    }
    // Home again: the piano takes the hook while the beat creeps back
    if (step === 0 && bar % 2 === 0) ep.triggerAttackRelease(chord.notes, steps(12), time, 0.35);
    keysLine(time, MELODY[bar - 16], step, 0.6);
    const fill = bar === section.bars - 1 ? FILLS.roll : null;
    beat(time, bar, step, bar < 20 ? "soft" : "two", "eighth", "eighth", fill, { amount: bar < 20 ? 0.6 : 0.8 });
  }

  function bridge({ time, step, section }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    if (step === 0 && bar === 0) crash(time, 0.5);
    if (step === 0 && bar % 2 === 0) {
      padChord(time, chord);
      subNote(time, chord.root, 30, 0.55);
    }
    comp(time, section, bar, step, KEYS.intro, 0.6);
    sing(time, MELODY[bar], step, { amount: 0.7 });
    if (bar === section.bars - 1) {
      // A sixteenth-note snare roll into the finale
      snare(time, 0.3 + 0.045 * step, up("G3", step / 2));
      if (step % 2 === 0) hat(time, 0.6);
      return;
    }
    beat(time, bar, step, bar < 4 ? "soft" : "two", "eighth", "eighth", null, { amount: 0.75 });
  }

  function outro({ time, step, section }) {
    const bar = section.bar;
    const chord = chordFor(section, bar);
    if (bar < 8) {
      // The groove carries on while its filters close (see the automation)
      if (step === 0 && bar === 0) crash(time, 0.7);
      if (step === 0 && bar % 2 === 0) padChord(time, chord);
      beat(time, bar, step, "two", bar < 4 ? "roll" : "eighth", "eighth", bar === 7 ? FILLS.roll : null);
      const n = noteAt(BASS.A[Math.floor(bar / 2) % 4], (bar % 2) * 16 + step);
      if (n) bassNote(n.symbol, chord, time, steps(Math.min(n.length, 8 * 16 - (bar * 16 + step))));
      comp(time, section, bar, step, KEYS.stab, 0.6);
      sing(time, MELODY[bar], step, { amount: 0.7 });
      return;
    }
    if (bar < 16) {
      // Just a soft beat, the piano and the sub, under the returning rain
      if (step === 0 && bar % 2 === 0) {
        padChord(time, chord);
        subNote(time, chord.root, 30, 0.45);
      }
      comp(time, section, bar, step, KEYS.intro, 0.5);
      if (bar < 12) beat(time, bar, step, "soft", "eighth", "eighth", null, { amount: 0.6 });
      else if (level(RIDES.quarter, step)) ride(time, 0.5);
      return;
    }
    // Home: one last Cm9, the first notes of the hook, and the rain
    if (step === 0 && bar === 16) {
      padChord(time, chord, (section.bars - 16) * 16 - 2, 0.6);
      subNote(time, chord.root, 64, 0.4);
      ep.triggerAttackRelease(chord.notes, steps(28), time, 0.45);
    }
    if (bar === 18 || bar === 19) keysLine(time, MELODY[bar - 18], step, 0.4);
    if (step === 0 && bar === 20) ep.triggerAttackRelease(chord.notes, steps(56), time, 0.4);
  }

  const PLAY = { rain: rainSection, intro, build, drop, breakdown, bridge, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const progress = (section.bar * 16 + step) / (section.bars * 16);

      // Follow the automation lanes.
      const glide = steps(1);
      padFilter.frequency.rampTo(PAD_CUTOFF(position), glide, time);
      const ambience = AMBIENCE(position);
      padLevel.gain.rampTo(PAD_LEVEL(position) * ambience, glide, time);
      epLevel.gain.rampTo(ambience, glide, time);
      dripLevel.gain.rampTo(ambience, glide, time);
      drumFilter.frequency.rampTo(DRUM_CUTOFF(position), glide, time);
      bassFilter.frequency.rampTo(BASS_CUTOFF(position), glide, time);
      epTone.frequency.rampTo(EP_TONE(position), glide, time);
      leadTone.frequency.rampTo(LEAD_TONE(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      out.gain.rampTo(FADE_OUT(position) * MASTER(position), glide, time);

      // The reese filter drifts slowly around its lane: one sweep every four bars.
      const drift = 2 ** (0.75 * Math.sin((2 * Math.PI * position) / 4));
      reeseSweep.frequency.rampTo(Math.min(6000, REESE_CUT(position) * drift), glide, time);

      // Rain, swaying a little in tone, and drips at deterministic "random" spots.
      const rainLevel = RAIN(position);
      rainGain.gain.rampTo(rainLevel * ambience, glide, time);
      rainTone.frequency.rampTo(3600 * 2 ** (0.3 * Math.sin((2 * Math.PI * position) / 6)), glide, time);
      if (rainLevel > 0.1 && step % 2 === 1 && hash(bar, step, 5) < 0.25 * rainLevel) {
        dripAt(time + steps(0.8 * hash(bar, step, 6)), bar, step);
      }

      sweepLane(time, position);

      PLAY[section.type]({ time, bar, step, section, progress });
    }),
  );

  return dispose;
}
