// ─────────────────────────────────────────────────────────────
//  Gearbox Funk: glitch-hop funk in B flat minor (Dorian), 108 bpm,
//  swung 16ths.
//
//  A machine shop full of robots having a jam. A slap bass and a
//  ghost-noted funk beat hold the groove, a talkbox-style lead
//  "sings" the main riff, a brass section stabs chords, and between
//  phrases the machines glitch: beat repeats, filter chops and tape
//  stops. Twice the groove drops into a heavier, growling wobble bass
//  that keeps the same funky swing.
//
//  Form (bars):
//     0  Intro        the shop powers up: a motor spins up, clanks, robot chatter,
//                     the beat and the bass fade in, a teaser of the riff
//     8  Groove A     slap bass + funk drums; the talkbox riff at bar 16
//    24  Horns        brass stabs over 8-bar changes, then the horns
//                     answer the lead; a tape stop cuts the power
//    40  Break        drums out, soft horn chords, the lead sings over a
//                     half-time beat, then a 4-bar build
//    52  Glitch Drop  growling wobble bass on the funk groove, beat
//                     repeats, filter chops, another tape stop
//    68  Groove B     a new slap riff climbing through the gears
//                     (Bbm, Cm, Db, Eb), a new lead riff; a build
//    84  Final Drop   wobble bass + talkbox + horns all at once
//   100  Outro        the filter closes, the band powers down (tape stop)
//                     and one last chord rings out
//
//  The horn section is recorded (see src/lib/samples.js): trumpets
//  and trombones. So are the bass and the crash cymbal. The rest is
//  synthesized, robots and all.
//
//  Like Gravity Well, one conductor function runs on every 16th note
//  (at the bottom) and works everything out from (bar, step, section),
//  so you can jump to any section and it plays right.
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
  title: "Gearbox Funk",
  description:
    "Glitch-hop funk in B flat minor (Dorian), swung: slap bass, a talkbox wah lead, brass stabs and growling wobble drops.",
  style: "Glitch-hop funk", // a short label for the song list
  bpm: 108,
  tags: ["playful", "bass-heavy", "groovy", "opus-5-5-extra"],
  swing: 0.25,
  length: 108, // bars: 108 × 240 / 108 = 4:00
  // edits: glitches on the second half of a bar (section bar → kind), see EDITS
  sections: [
    { name: "Intro", start: 0, type: "intro", edits: { 7: "repeat" } },
    { name: "Groove A", start: 8, type: "groove", part: "A", beat: "funkA", leadFrom: 8, edits: { 7: "repeat", 15: "chop" } },
    { name: "Horns", start: 24, type: "groove", part: "H", beat: "funkA", leadFrom: 8, edits: { 7: "repeat", 15: "tape" } },
    { name: "Break", start: 40, type: "breakdown", noSwell: true },
    { name: "Glitch Drop", start: 52, type: "drop", grooves: ["D1", "D2"], edits: { 3: "repeat", 7: "chop", 11: "repeat", 15: "tape" } },
    { name: "Groove B", start: 68, type: "groove", part: "B", beat: "funkB", leadFrom: 0, buildFrom: 12, edits: { 7: "chop" }, noSwell: true, bassLevel: 0.85, leadLevel: 0.8 },
    { name: "Final Drop", start: 84, type: "drop", grooves: ["D1", "D3"], lead: true, edits: { 3: "repeat", 7: "chop", 11: "repeat", 15: "fill" } },
    { name: "Outro", start: 100, type: "outro", edits: { 5: "tapeBar" }, noSwell: true },
  ],
};

// ── Harmony (B flat Dorian: the G natural is the funky note) ──
// root: the slap/sub bass note. horn: the brass voicing (rootless).
// top: the note the lead holds when a tape stop hits.
const CHORDS = {
  Bbm9: { root: "Bb1", horn: ["Db4", "F4", "Ab4", "C5"], top: "F5" },
  Eb9: { root: "Eb2", horn: ["Db4", "F4", "G4", "Bb4"], top: "G5" },
  Dbmaj9: { root: "Db2", horn: ["F4", "Ab4", "C5", "Eb5"], top: "F5" },
  Cm7: { root: "C2", horn: ["Eb4", "G4", "Bb4", "C5"], top: "G5" },
  F7: { root: "F2", horn: ["A3", "Eb4", "Ab4", "C5"], top: "Eb5" }, // F7#9, the turnaround
};
const { Bbm9, Eb9, Dbmaj9, Cm7, F7 } = CHORDS;

const VAMP = [Bbm9, Bbm9, Eb9, Eb9]; // the main funk vamp
const CHANGES = [Bbm9, Bbm9, Eb9, Eb9, Dbmaj9, Cm7, Bbm9, F7]; // the horn section's 8 bars
const STAIRS = [Bbm9, Cm7, Dbmaj9, Eb9]; // Groove B: shifting up through the gears
const BREAK_CHORDS = [Dbmaj9, Cm7, Bbm9, F7];
const BUILD_CHORDS = [Eb9, Eb9, F7, F7];

// ── Slap bass riffs ──────────────────────────────────────────
// One token per 16th: a note is a thumb slap (with sub underneath),
// "^" makes it an octave pop, "x" is a muted ghost note, "-" holds.
const RIFF_A = [
  "Bb1 -  .   x     .   .   Bb2^ Bb1   .   x   Ab1 Bb1   .   Db2^ Bb1 x",
  "Bb1 -  .   x     .   .   Bb2^ .     F1  -   Ab1 .     Bb1 x    Db2 D2",
  "Eb2 -  .   x     .   .   Eb3^ Eb2   .   x   Db2 Eb2   .   G2^  Eb2 x",
  "Eb2 -  .   x     .   .   Eb3^ .     Bb1 -   Db2 .     Eb2 x    E2  F2",
];
// Every 8th bar: a run of pops down and a chromatic walk back up
const TURN_A = "Eb2 x Eb3^ x   Db3^ x Bb2^ x   G2^ x F2 x   Eb2 x E2 F2";

// The horn section's changes: the vamp, then Db, Cm, Bbm and F7#9
const RIFF_H = [
  RIFF_A[0],
  RIFF_A[1],
  RIFF_A[2],
  "Eb2 -  .   x     .   .   Eb3^ .     Bb1 -   Db2 .     Eb2 x    Ab1 C2",
  "Db2 -  .   x     .   .   Db3^ Db2   .   x   C2  Db2   .   Ab2^ x   C2",
  "C2  -  .   x     .   .   C3^  C2    .   x   Bb1 C2    .   G2^  x   B1",
  "Bb1 -  .   x     .   .   Bb2^ Bb1   .   x   Ab1 Bb1   .   Db2^ x   E2",
  "F2  -  .   x     .   .   F3^  .     Eb2 x   C2  .     A1  x    Ab1 A1",
];

// Groove B: busier, popping on the "e" of every beat, one shape moved up each bar
const RIFF_B = [
  "Bb1 .  Bb2^ x    Bb1 x   Ab1  Bb1   .   F1  Ab1 .     Bb2^ .    Bb1  x",
  "C2  .  C3^  x    C2  x   Bb1  C2    .   G1  Bb1 .     C3^  .    C2   x",
  "Db2 .  Db3^ x    Db2 x   C2   Db2   .   Ab1 C2  .     Db3^ .    Db2  x",
  "Eb2 .  Eb3^ x    Eb2 x   Db2  Eb2   .   Bb1 Db2 .     Eb3^ Db3^ Bb2^ G2^",
];
const TURN_B = "Eb2 . Eb3^ x   Eb2 x Db2 Eb2   F2^ x G2^ x   Ab2^ x A2^ x";

// Break: a lazy thumb (t), a ghost (g) and a soft pop (p)
const BREAK_BASS = "t--- .... ..tg ..p.";

// ── Talkbox lead ─────────────────────────────────────────────
// The main riff: a call (bars 1–2) and an answer that lands on G,
// the Dorian sixth (bars 3–4). Plays over the vamp.
const LEAD_A = [
  ".   .   Bb4 -    .   Db5 .   Eb5   -   -   F5  .     Eb5 .   Db5 -",
  "Bb4 -   -   .    .   .   Ab4 Bb4   -   .   .   .     .   .   .   .",
  ".   .   Bb4 -    .   Db5 .   Eb5   -   -   G5  .     F5  .   Eb5 -",
  "Db5 -   .   Bb4  -   .   G4  -     -   -   -   .     .   .   .   .",
];
// Over Db, Cm, Bbm, F7#9 (horn section bars 5–8, and the break).
// The last bar bends Ab up to A, the #9 sliding into the third.
const LEAD_ANSWER = [
  "F5  -   -   Eb5  .   C5  -   .     Ab4 -   .   C5    -   .   Eb5 -",
  "Eb5 -   -   .    G5  -   .   F5    -   Eb5 .   C5    -   -   .   .",
  ".   .   Db5 -    .   C5  .   Bb4   -   -   .   Ab4   .   F4  -   -",
  "Ab4 -   A4  -    -   -   .   .     C5  -   Eb5 -     .   .   .   .",
];
// Groove B: the same little figure climbing a step each bar, then tumbling down
const LEAD_B = [
  "Db5 -   .   Db5  .   Bb4 .   Db5   -   -   F5  -     .   Db5 .   .",
  "Eb5 -   .   Eb5  .   C5  .   Eb5   -   -   G5  -     .   Eb5 .   .",
  "F5  -   .   F5   .   Db5 .   F5    -   -   Ab5 -     .   F5  .   .",
  "G5  -   .   F5   .   Eb5 .   Db5   -   .   Bb4 .     G4  -   -   .",
];

// Formants (two bandpass filters) for the talkbox vowels, in Hz
const VOWELS = { oo: [300, 870], oh: [520, 920], ah: [760, 1250], eh: [530, 1800], ee: [290, 2200] };
// Each note "says" a word: start → middle → end vowel
const WORDS = {
  wow: ["oo", "ah", "oh"],
  yeah: ["ee", "eh", "ah"],
  wah: ["oo", "ah", "ah"],
  rise: ["oo", "oo", "ah"], // the build-up siren
};

// ── Brass stab rhythms (x = stab, o = soft stab, - = hold) ───
const HORN_MAIN = ["x-.. ..x. ..x- .x..", "..x. x-.. ..x. x--."];
// Answers the lead: in the gaps of the riff, then on the downbeats
const HORN_ANSWER = [
  "x... .... .... ....",
  ".... .... ..x. x-.x",
  "x... .... .... ....",
  ".... .... ...x .x-x",
  "x-.. .... .... ....",
  "x-.. .... .... ....",
  "x-.. .... .... ....",
  "x... ..x. .... ....",
];
const HORN_STAIRS = "x-.. ..x. .... ..x-";
const HORN_DROP = ["x-.. .... .... ....", ".... .... ..x. x-.."];
const HORN_BIG = ["x-.. ..x. .... ..x-", ".... x... ..x. x-.."];

// ── Drums (2-bar patterns; x = hit, o = ghost / soft) ────────
const BEATS = {
  // Groove A and Horns: ghost notes all around the backbeat
  funkA: {
    kick: ["x... ...x ..x. ....", "x... .... x.x. ..x."],
    snare: ["...o x..o .o.. x.o.", ".o.. x..o ..o. x..o"],
    hat: ["x.xo x.xo x.xo x.xo", "x.xo x.xo x.xo x.xo"],
    open: [".... .... .... ....", ".... .... .... ..x."],
  },
  // Groove B: busier, with open hats on the "and"s
  funkB: {
    kick: ["x... ..x. .x.. ..x.", "x... ..x. .xx. ...."],
    snare: [".o.. x..o .o.o x..o", "...o x.o. .o.. x.oo"],
    hat: ["x.xo x.xo x.xo x.xo", "x.xo x.xo x.xo xoxx"],
    open: ["..x. .... ..x. ....", "..x. .... ..x. ...."],
  },
  // The drops: big snare on 2 and 4, kick locked to the wobble
  drop: {
    kick: ["x... ..x. .x.. ....", "x..x ..x. .... .x.."],
    snare: [".... x... .... x...", ".... x... ..o. x..o"],
    hat: ["x.x. x.x. x.x. x.x.", "x.xx x.x. x.xx x.xo"],
    open: [".... .... .... ..x.", ".... .... .... ...."],
  },
  // The break: half-time and soft
  half: {
    kick: ["x... .... .... ..x.", "x... .... ..x. ...."],
    snare: [".... .... x... ....", ".... .... x... ...o"],
    hat: ["x.o. x.o. x.o. x.o.", "x.o. x.o. x.o. x.oo"],
  },
};
const CLANK_PRESS = "x... ..x. ..x. ...."; // the machine press in the intro

// ── Drop grooves (growling wobble bass) ──────────────────────
//   h q e t s  a note that wobbles every half / quarter / eighth /
//              eighth-triplet / sixteenth note
//   o  an open stab     g  a "talking" growl (yoi)     x  glitch stutter
//   CAPITALS an octave up    - hold    . silence
// The roots come from the chords (one per bar, 4-bar cycle).
const WOBBLE_RATES = { h: "2n", q: "4n", e: "8n", t: "8t", s: "16n" };
const GROOVES = {
  D1: {
    chords: VAMP,
    open: 2400,
    bass: [
      "e--- --O. .t-- --o.",
      "g--- --o. .q-- -.O.",
      "e--- --O. .t-- --o.",
      "s--- --O- .g-- -.O.",
      "e--- --O. .t-- --o.",
      "g--- --o. .q-- -.xx",
      "t--- --O. .e-- --g-",
      "S-s- O-.. g--- ----",
    ],
  },
  // More talking, more octave jumps
  D2: {
    chords: VAMP,
    open: 2800,
    bass: [
      "g--- -.O. g--- -.o.",
      "t--- --O- .s-- ..O.",
      "g--- -.O. g--- -.o.",
      "q--- ---- S--- e---",
      "g--- -.O. g--- -.o.",
      "t--- --O- .s-- ..O.",
      "G--- -.g- -.G- -.g-",
      "s-s- S-S- t--- ----",
    ],
  },
  // The stairs again, as a wobble: Bbm, Cm, Db, Eb
  D3: {
    chords: STAIRS,
    open: 3000,
    bass: [
      "e--- --O. .g-- --o.",
      "e--- --O. .g-- --o.",
      "e--- --O. .g-- --o.",
      "t--- --T- .G-- -.O.",
      "e--- --O. .g-- --o.",
      "e--- --O. .g-- --o.",
      "e--- --O. .g-- --o.",
      "S-S- T-T- g--- G---",
    ],
  },
};

// The part each groove section plays: chords, bass riff, lead riff
const PARTS = {
  A: { chords: VAMP, bass: RIFF_A, turn: TURN_A, lead: LEAD_A },
  H: { chords: CHANGES, bass: RIFF_H, lead: [...LEAD_A, ...LEAD_ANSWER] },
  B: { chords: STAIRS, bass: RIFF_B, turn: TURN_B, lead: LEAD_B },
};

// ── Glitch edits ─────────────────────────────────────────────
// Each starts on this step of its bar and replaces (or bends) the rest:
//   repeat   beat repeat: one slice stuttered in 8ths, 16ths, 32nds, climbing
//   chop     the whole mix chopped by a lowpass filter (CHOP)
//   tape     tape stop: everything slows down and sinks two octaves
//   tapeBar  the same over a whole bar (the outro's power-down)
//   fill     a tom and snare fill (the end of the final drop)
const EDITS = { repeat: 8, chop: 8, tape: 8, tapeBar: 0, fill: 8 };
const TAPE_EDITS = ["tape", "tapeBar"];
const CHOP = "xxxx xxxx x.x. xx..";
// Beat repeat: which 16ths get hits (offsets in 16ths), and how many came before
const REPEAT = [[0], [], [0], [], [0], [0], [0, 0.5], [0, 0.5]];
const REPEAT_COUNT = [0, 1, 1, 2, 2, 3, 4, 6];

// Slap articulations, played on a fingered bass: filter envelope peak /
// resting cutoff (Hz), decay (s), level
const SLAP = {
  thumb: { peak: 3200, base: 900, decay: 0.12, level: 0.85 },
  pop: { peak: 5000, base: 1800, decay: 0.2, level: 0.8 },
  ghost: { peak: 1200, base: 450, decay: 0.04, level: 0.35 },
};

// Robot chatter: the notes the bleeps pick from (B flat Dorian)
const CHATTER = ["Bb5", "Db6", "Eb6", "F6", "G5", "Ab5", "C6", "F5"];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points, read by the conductor on every 16th.

// Drums and bass: muffled while the shop powers up, underwater in the
// break, closing again in the outro
const BEAT_CUTOFF = automation(
  [
    [0, 300], [4, 1100], [7, 3500], [8, 18000],
    [40, 18000], [40, 900], [46, 1500], [51, 14000], [52, 18000],
    [100, 18000], [104, 800],
  ],
  { exponential: true },
);

// Thins the mix out through each build so the drop lands harder
const MIX_HIGHPASS = automation(
  [
    [48, 20], [51.75, 300], [52, 20],
    [80, 20], [83.75, 280], [84, 20],
  ],
  { exponential: true },
);

const FADE_OUT = automation([[106, 1], [108, 0.02]], { exponential: true });

// How loud the talkbox sits in each kind of section
const LEAD_LEVEL = { intro: 0.8, groove: 1, breakdown: 0.9, drop: 1.2, outro: 0.85 };

// ── Small helpers (plain data, no Tone nodes) ────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// The sub plays the bass note, folded down below 82 Hz.
const subFreq = (note) => {
  let f = Tone.Frequency(note).toFrequency();
  while (f > 82) f /= 2;
  return f;
};

// Deterministic "randomness": the same (a, b, c) always gives the same 0–1 number.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(b + 0x27d4eb2d, 0x85ebca6b) ^ Math.imul(c + 0x165667b1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const grooveName = (section, b) => section.grooves[Math.floor(b / 8) % section.grooves.length];

// The chord under any bar of any section
function harmonyAt(section, b) {
  switch (section.type) {
    case "intro":
      return VAMP[b % 4];
    case "groove": {
      const { chords } = PARTS[section.part];
      return chords[b % chords.length];
    }
    case "breakdown":
      return b < 8 ? BREAK_CHORDS[b % 4] : BUILD_CHORDS[b - 8];
    case "drop":
      return GROOVES[grooveName(section, b)].chords[b % 4];
    default: // outro
      return b < 4 ? VAMP[b % 4] : Bbm9;
  }
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["trumpet", "trombone", "drums", "bass-electric"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { trumpets: -16, trombones: -18, crash: -23, bass: -2 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumBus ─→ drumFilter ────────────┐
  //   slap, sub, wobble ─→ bassBus ─→ bassFilter ─┤
  //   lead, brass, bleeps, clanks ─→ musicBus ─────┼→ out ─→ mixFilter ─→ mixHighpass ─→ speakers
  //   one reverb and one delay, fed by sends ──────┘
  // mixFilter does the filter chops and tape-stop sweeps; bassBus ducks
  // under every kick.
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, Q: 0 }).toDestination());
  const mixFilter = add(new Tone.Filter({ type: "lowpass", frequency: 20000, rolloff: -24, Q: 0 }).connect(mixHighpass));
  const out = add(new Tone.Gain(1).connect(mixFilter));

  const reverb = add(new Tone.Reverb({ decay: 2.6, preDelay: 0.02, wet: 1 }).connect(out));
  const send = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const delay = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.32, wet: 1 }).connect(out));
  delay.connect(send(0.3));
  const echo = (amount) => add(new Tone.Gain(amount).connect(delay));

  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -24, Q: 0 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumFilter));
  const bassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -24, Q: 0 }).connect(out));
  const bassBus = add(new Tone.Gain(1).connect(bassFilter));
  const musicBus = add(new Tone.Gain(1).connect(out));

  // Sidechain: the bass dips just before each kick and eases back.
  function duck(time, depth, recover = 0.16) {
    const g = bassBus.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    g.linearRampToValueAtTime(depth, time);
    g.linearRampToValueAtTime(depth, time + 0.025);
    g.linearRampToValueAtTime(1, time + recover);
  }

  // Every pitched synth that can be tape-stopped resets its pitch on each new note.
  function resetDetune(synth, time) {
    synth.detune.cancelAndHoldAtTime(time);
    synth.detune.linearRampToValueAtTime(0, time + 0.004);
  }

  // ── Drums ───────────────────────────────────────────────────
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 5.5,
      envelope: { attack: 0.001, decay: 0.34, sustain: 0, release: 0.05 },
      volume: -7,
    }).connect(drumBus),
  );

  // The snare: a noise crack plus a pitched body, tuned to B flat
  const snareNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.17, sustain: 0, release: 0.03 },
      volume: -13,
    }),
  );
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 })); // steep, so rolls stay smooth
  snareNoise.chain(add(new Tone.Filter(220, "highpass")), snareTone, drumBus);
  snareTone.connect(send(0.22));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.025,
      octaves: 2.5,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.04 },
      volume: -15,
    }).connect(drumBus),
  );

  // Hats: filtered noise, closed and open
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.032, sustain: 0, release: 0.02 },
      volume: -27,
    }),
  );
  hatSynth.chain(add(new Tone.Filter(8000, "highpass")), drumBus);
  const openSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.002, decay: 0.24, sustain: 0, release: 0.06 },
      volume: -30,
    }),
  );
  openSynth.chain(add(new Tone.Filter(7000, "highpass")), drumBus);

  // Clank: an inharmonic FM "metal" hit, the machine shop's percussion
  const clanker = add(
    new Tone.FMSynth({
      harmonicity: 3.17,
      modulationIndex: 12,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.14, sustain: 0, release: 0.05 },
      modulationEnvelope: { attack: 0.001, decay: 0.06, sustain: 0, release: 0.05 },
      volume: -24,
    }),
  );
  const clankTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }));
  clanker.chain(add(new Tone.Filter(300, "highpass")), clankTone, musicBus); // clear even while the drums are muffled
  clankTone.connect(send(0.25));

  const kick = (time, velocity = 1, depth = 0.7) => {
    kickSynth.triggerAttackRelease("F1", "8n", time, velocity);
    duck(time, depth);
  };
  // fat: the drop snare, longer and lower
  function snare(time, velocity = 1, { fat = false, pitch = 0 } = {}) {
    snareNoise.envelope.decay = fat ? 0.26 : 0.17;
    snareNoise.triggerAttackRelease("16n", time, velocity);
    snareBody.triggerAttackRelease(transpose(fat ? "A2" : "Bb2", pitch), "16n", time, velocity);
    if (fat) duck(time, 0.75, 0.12);
  }
  function ghost(time, velocity) {
    snareNoise.envelope.decay = 0.09;
    snareNoise.triggerAttackRelease("32n", time, velocity);
  }
  const tom = (time, note, velocity) => snareBody.triggerAttackRelease(note, "8n", time, velocity);
  const hat = (time, velocity) => hatSynth.triggerAttackRelease("32n", time, velocity);
  const openHat = (time, velocity) => openSynth.triggerAttackRelease("8n", time, velocity);
  const clank = (time, velocity, bar, step) =>
    clanker.triggerAttackRelease(hash(bar, step, 8) < 0.5 ? "Bb2" : "E3", "32n", time, velocity);

  function drums(time, bar, step, beat, b, { level = 1, fat = false, depth = 0.7, snares = true } = {}) {
    const i = b % 2;
    const k = hit(beat.kick[i], step);
    const s = snares ? hit(beat.snare[i], step) : 0;
    const o = beat.open ? hit(beat.open[i], step) : 0;
    const h = hit(beat.hat[i], step);
    if (k) kick(time, k * level, depth);
    if (s >= 1) {
      snare(time, level, { fat });
      if (!fat && !k) duck(time, 0.8, 0.1); // the bass gives the backbeat a little room
    }
    else if (s) ghost(time, (0.16 + 0.1 * hash(bar, step, 3)) * level);
    if (o) openHat(time, 0.7 * level);
    else if (h) hat(time, h * level * (0.7 + 0.2 * hash(bar, step, 4)));
  }

  // A tom-and-snare fill over the second half of a bar
  function fill(time, step) {
    const i = step - 8;
    if (i === 0) kick(time, 1, 0.3);
    if (i < 4) {
      tom(time, ["Eb3", "Db3", "Bb2", "Ab2"][i], 0.85);
    } else {
      snare(time, 0.5 + (i - 4) * 0.12, { fat: true });
      if (i >= 6) snare(time + steps(0.5), 0.6 + (i - 6) * 0.15, { fat: true });
    }
  }

  // ── Sub: a sine under the bass, felt more than heard ────────
  const sub = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.006, decay: 0.05, sustain: 1, release: 0.08 },
      volume: -14,
    }).connect(bassBus),
  );
  function subNote(note, time, length, velocity = 1) {
    resetDetune(sub, time);
    sub.triggerAttackRelease(subFreq(note), length, time, velocity);
  }

  // ── Slap bass: a recorded electric bass through a lowpass with a
  //    very fast filter envelope (the library has no slap bass: this is
  //    how it slaps). Thumbs thump, pops snap, ghosts tick.
  const slapFilter = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -24, Q: 1.2 }));
  const slapBass = add(sampler("bass-electric", { volume: VOLUME.bass }));
  slapBass.chain(slapFilter, add(new Tone.Filter(38, "highpass")), bassBus);

  // bend: [[seconds, cents], ...] from the note's start (see samples.js)
  function slap(note, time, length, kind = "thumb", velocity = 1, bend) {
    const s = SLAP[kind];
    const f = slapFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(s.peak, time + 0.004);
    f.exponentialRampToValueAtTime(s.base, time + s.decay);
    const duration = kind === "ghost" ? 0.045 : length;
    slapBass.triggerAttackRelease(note, duration, time, s.level * velocity, { bend });
    if (kind === "thumb") subNote(note, time, duration, 0.85 * velocity);
  }

  // Plays one token of a riff ("Bb1", "Bb2^" or "x")
  function playBass(token, time, length, chord, velocity = 1) {
    if (token === "x") return slap(chord.root, time, 0, "ghost", velocity);
    const pop = token.endsWith("^");
    slap(pop ? token.slice(0, -1) : token, time, steps(length) * 0.85, pop ? "pop" : "thumb", velocity);
  }

  function bassLine(part, b, step, time, chord, velocity = 1) {
    const line = part.turn && b % 8 === 7 ? part.turn : part.bass[b % part.bass.length];
    const n = lineAt(line, step);
    if (n) playBass(n.note, time, n.length, chord, velocity);
  }

  // ── Wobble bass for the drops: an FM saw through a lowpass that
  //    opens and closes in time, then drive. The FM amount sweeps on
  //    "g" notes so the bass talks back to the talkbox.
  const dropFilter = add(new Tone.Filter({ type: "lowpass", frequency: 160, rolloff: -24, Q: 2.5 }));
  const dropDrive = add(new Tone.Distortion({ distortion: 0.35, oversample: "4x" }));
  const dropTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })); // no fizz
  const dropBass = add(
    new Tone.FMSynth({
      harmonicity: 1,
      modulationIndex: 2,
      oscillator: { type: "sawtooth" },
      modulation: { type: "sine" },
      envelope: { attack: 0.005, decay: 0.05, sustain: 1, release: 0.06 },
      modulationEnvelope: { attack: 0.005, decay: 0.2, sustain: 1, release: 0.06 },
      volume: -16,
    }),
  );
  // dropLevel: the drops play at 1; the intro's motor runs quieter
  const dropLevel = add(new Tone.Gain(1).connect(bassBus));
  dropBass.chain(dropFilter, dropDrive, dropTone, add(new Tone.Filter(70, "highpass")), dropLevel);

  function dropNote(symbol, root, time, length, open) {
    const kind = symbol.toLowerCase();
    const note = transpose(root, symbol !== kind ? 24 : 12);
    const end = time + length;
    const f = dropFilter.frequency;
    const m = dropBass.modulationIndex;
    f.cancelAndHoldAtTime(time);
    m.cancelAndHoldAtTime(time);
    if (WOBBLE_RATES[kind]) {
      // The wobble: glide open, then slowly close, once per period
      const period = Tone.Time(WOBBLE_RATES[kind]).toSeconds();
      f.exponentialRampToValueAtTime(160, time + 0.008);
      m.linearRampToValueAtTime(2, time + 0.008);
      for (let t = time; t < end - 0.02; t += period) {
        f.exponentialRampToValueAtTime(open, Math.min(t + period * 0.35, end));
        f.exponentialRampToValueAtTime(160, Math.min(t + period, end));
      }
    } else if (kind === "g") {
      // The growl: filter and FM rise and fall together, "yoi"
      f.exponentialRampToValueAtTime(350, time + 0.008);
      f.exponentialRampToValueAtTime(open * 0.9, time + length * 0.45);
      f.exponentialRampToValueAtTime(500, end);
      m.linearRampToValueAtTime(1, time + 0.008);
      m.linearRampToValueAtTime(9, time + length * 0.45);
      m.linearRampToValueAtTime(3, end);
    } else {
      // "o": an open stab that closes quickly
      f.exponentialRampToValueAtTime(open * 0.8, time + 0.008);
      f.exponentialRampToValueAtTime(700, time + Math.min(length, 0.3));
      m.linearRampToValueAtTime(3, time + 0.008);
    }
    resetDetune(dropBass, time);
    dropBass.triggerAttackRelease(note, length, time);
    subNote(root, time, length);
  }

  // Two quick hits per 16th, each a little lower: a glitchy "drrrt"
  function stutter(root, time, step) {
    const half = steps(0.5);
    for (let i = 0; i < 2; i++) {
      const n = (step % 4) * 2 + i;
      const t = time + i * half;
      dropFilter.frequency.cancelAndHoldAtTime(t);
      dropFilter.frequency.exponentialRampToValueAtTime(2600 - n * 200, t + 0.004);
      dropFilter.frequency.exponentialRampToValueAtTime(400, t + half * 0.9);
      resetDetune(dropBass, t);
      dropBass.triggerAttackRelease(transpose(root, 24 - n), half * 0.7, t);
    }
  }

  // ── Talkbox lead: a saw through two moving bandpass filters
  //    (vowel formants) plus a little low body, so each note "talks"
  const lead = add(
    new Tone.Synth({
      oscillator: { type: "fatsawtooth", count: 2, spread: 14 },
      envelope: { attack: 0.012, decay: 0.15, sustain: 0.85, release: 0.1 },
      portamento: 0.035,
      volume: -8,
    }),
  );
  const formant1 = add(new Tone.Filter({ type: "bandpass", frequency: 300, Q: 5 }));
  const formant2 = add(new Tone.Filter({ type: "bandpass", frequency: 870, Q: 7 }));
  const leadBody = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -12 }));
  const leadSum = add(new Tone.Gain(1));
  lead.fan(formant1, formant2, leadBody);
  formant1.connect(add(new Tone.Gain(1.6).connect(leadSum)));
  formant2.connect(add(new Tone.Gain(1.4).connect(leadSum)));
  leadBody.connect(add(new Tone.Gain(0.3).connect(leadSum)));
  const leadLevel = add(new Tone.Gain(1).connect(musicBus));
  leadSum.chain(
    add(new Tone.Vibrato({ frequency: 5.5, depth: 0.05 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })),
    leadLevel,
  );
  const leadEcho = add(new Tone.Gain(0.14).connect(delay));
  leadLevel.connect(leadEcho);
  leadLevel.connect(send(0.18));

  function talk(note, time, length, velocity, word) {
    const [start, middle, end] = WORDS[word].map((v) => VOWELS[v]);
    const mid = time + Math.min(0.16, length * 0.4);
    [formant1.frequency, formant2.frequency].forEach((f, i) => {
      f.cancelAndHoldAtTime(time);
      f.exponentialRampToValueAtTime(start[i], time + 0.01);
      f.exponentialRampToValueAtTime(middle[i], mid);
      f.exponentialRampToValueAtTime(end[i], time + length);
    });
    resetDetune(lead, time);
    lead.triggerAttackRelease(note, length, time, velocity);
  }

  // Long notes say "wow", shorter ones "yeah" or "wah"
  function leadAt(lines, i, step, time, bar, velocity = 0.9) {
    const n = lineAt(lines[i % lines.length], step);
    if (!n) return;
    const word = n.length >= 4 ? "wow" : n.length >= 2 && hash(bar, step, 9) < 0.5 ? "yeah" : "wah";
    talk(n.note, time, steps(n.length) * 0.92, velocity, word);
  }

  // The build-up siren: one long note sliding up an octave, the mouth opening
  function siren(time, length) {
    talk("F4", time, length, 0.75, "rise");
    lead.detune.linearRampToValueAtTime(1200, time + length);
  }

  // ── Brass: recorded trumpets on the top notes of each chord and
  //    trombones under them; every stab blips a shared lowpass open
  //    and shut
  const brassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 800, rolloff: -24, Q: 2 }));
  const trumpets = add(sampler("trumpet", { release: 0.1, volume: VOLUME.trumpets }).connect(brassFilter));
  const trombones = add(sampler("trombone", { release: 0.1, volume: VOLUME.trombones }).connect(brassFilter));
  brassFilter.chain(add(new Tone.Filter(160, "highpass")), musicBus);
  brassFilter.connect(send(0.25));
  const midiOf = (note) => Tone.Frequency(note).toMidi();
  const brass = {
    triggerAttackRelease(notes, length, time, velocity) {
      const sorted = [...notes].sort((a, b) => midiOf(a) - midiOf(b));
      const low = Math.floor(sorted.length / 2);
      trombones.triggerAttackRelease(sorted.slice(0, low), length, time, velocity);
      trumpets.triggerAttackRelease(sorted.slice(low), length, time, velocity);
    },
  };

  // bright: 0 = soft and dark, 1 = a full brassy blip
  function stab(chord, time, length, velocity = 0.85, bright = 0.9) {
    const f = brassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(900 + 3200 * bright, time + 0.012);
    f.exponentialRampToValueAtTime(450 + 800 * bright, time + 0.012 + Math.min(0.2, length * 0.7));
    brass.triggerAttackRelease(chord.horn, length, time, velocity);
  }

  function horns(pattern, step, time, chord, velocity = 0.85, bright = 0.9) {
    const n = pattern && noteAt(pattern, step);
    if (n) stab(chord, time, steps(n.length) * 0.8, (n.symbol === "o" ? 0.6 : 1) * velocity, bright);
  }

  // The break's soft chords: the same brass held for a bar, filter swelling
  function padChord(chord, time) {
    const f = brassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(420, time + 0.02);
    f.exponentialRampToValueAtTime(1100, time + steps(7));
    f.exponentialRampToValueAtTime(520, time + steps(16));
    brass.triggerAttackRelease(chord.horn, steps(15), time, 0.5);
  }

  // ── Robot chatter: little FM bleeps that glide into each other
  const bleeper = add(
    new Tone.FMSynth({
      harmonicity: 2,
      modulationIndex: 5,
      oscillator: { type: "sine" },
      modulation: { type: "triangle" },
      envelope: { attack: 0.003, decay: 0.09, sustain: 0.25, release: 0.06 },
      modulationEnvelope: { attack: 0.002, decay: 0.07, sustain: 0.1, release: 0.05 },
      portamento: 0.02,
      volume: -25,
    }),
  );
  const bleepTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }));
  bleeper.chain(bleepTone, musicBus);
  bleepTone.connect(echo(0.4));

  const bleep = (note, time, length, velocity) => bleeper.triggerAttackRelease(note, length, time, velocity);

  function chatter(time, bar, step, density) {
    if (hash(bar, step, 1) >= density) return;
    const pick = (salt) => CHATTER[Math.floor(hash(bar, step, salt) * CHATTER.length)];
    bleep(pick(2), time, steps(0.45), 0.45 + 0.4 * hash(bar, step, 3));
    if (hash(bar, step, 4) < 0.35) bleep(pick(5), time + steps(0.5), steps(0.4), 0.4);
  }

  // A robot humming the riff, an octave up
  function bleepLine(line, step, time) {
    const n = lineAt(line, step);
    if (n) bleep(transpose(n.note, 12), time, steps(n.length) * 0.7, 0.55);
  }

  // ── Transition effects ──────────────────────────────────────
  // Whoosh: noise through a rising bandpass (builds, and half-bar swells)
  const whooshFilter = add(new Tone.Filter({ type: "bandpass", frequency: 300, Q: 1.2 }));
  const whooshNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.08 },
      volume: -26,
    }),
  );
  whooshNoise.chain(whooshFilter, out);
  whooshFilter.connect(send(0.4));

  function whoosh(time, length, from, to, velocity = 1) {
    whooshNoise.envelope.attack = length * 0.95;
    const f = whooshFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(from, time + 0.01);
    f.exponentialRampToValueAtTime(to, time + length);
    whooshNoise.triggerAttackRelease(length, time, velocity);
  }

  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter(9000, "lowpass"));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone, out);
  crashTone.connect(send(0.5));
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // Boom: the low hit at the start of a drop
  const boom = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.4,
      octaves: 4,
      envelope: { attack: 0.001, decay: 1.8, sustain: 0, release: 0.4 },
      volume: -11,
    }).connect(out),
  );
  function impact(time) {
    boom.triggerAttackRelease("Bb0", "2n", time);
    crash(time, 1);
  }

  // ── Glitch edits ────────────────────────────────────────────
  // Beat repeat: the band jams on one slice in 8ths, 16ths, then 32nds,
  // a semitone higher each time.
  function beatRepeat({ time, step, section, chord }) {
    const i = step - 8;
    const heavy = section.type === "drop";
    REPEAT[i].forEach((offset, j) => {
      const n = REPEAT_COUNT[i] + j;
      const t = time + steps(offset);
      const gap = steps(i < 4 ? 2 : i < 6 ? 1 : 0.5) * 0.75;
      if (n === 0) kick(t, 1, heavy ? 0.3 : 0.7);
      snare(t, 0.4 + n * 0.08, { pitch: n });
      if (heavy) dropNote("o", transpose(chord.root, n), t, gap, 2600);
      else slap(transpose(chord.root, 12 + n), t, gap, "pop", 0.9);
    });
  }

  // Tape stop: hold a bass note (and the lead), then drag every pitch two
  // octaves down. The conductor sweeps mixFilter down at the same time.
  const leadActive = (section, b) =>
    section.type === "outro" ||
    (section.type === "groove" && b >= section.leadFrom) ||
    (section.type === "drop" && section.lead);

  function tapeStop({ time, step, section, b, chord }) {
    const length = steps(16 - step);
    const end = time + length;
    if (section.type === "drop") {
      dropNote("o", chord.root, time, length, 2400);
      dropFilter.frequency.cancelAndHoldAtTime(time + 0.01);
      dropFilter.frequency.exponentialRampToValueAtTime(220, end);
    } else {
      slap(chord.root, time, length, "thumb", 1, [[0.005, 0], [length, -2400]]);
      slapFilter.frequency.cancelAndHoldAtTime(time + 0.01);
      slapFilter.frequency.exponentialRampToValueAtTime(1500, time + 0.03);
      slapFilter.frequency.exponentialRampToValueAtTime(200, end);
    }
    if (leadActive(section, b)) talk(chord.top, time, length, 0.8, "wow");
    for (const synth of [sub, dropBass, lead]) {
      synth.detune.cancelAndHoldAtTime(time + 0.005);
      synth.detune.linearRampToValueAtTime(-2400, end);
    }
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, b, chord, edit, editing }:
  // b counts bars from the start of the section.

  // A 4-bar build: kick on the beat, a snare roll that speeds up, horns on
  // every beat getting brighter, a riser and a siren. Returns true on the
  // silent last beat (the breath before the drop).
  function buildUp({ time, step, k, chord }) {
    const p = (k * 16 + step) / 64;
    if (k === 3 && step >= 12) return true;
    if (k === 0 && step === 0) whoosh(time, steps(60), 220, 9000, 1);
    if (k === 2 && step === 0) siren(time, steps(28));
    if (k < 3 && step % 4 === 0) kick(time, 0.65 + 0.35 * p, 0.6);
    if (k < 2 && step % 2 === 0) hat(time, 0.45);
    if (step % [4, 2, 1, 1][k] === 0) {
      const velocity = 0.3 + 0.45 * p;
      const pitch = Math.round(p * 12);
      snare(time, velocity, { pitch });
      if (k === 3) snare(time + steps(0.5), velocity, { pitch });
    }
    if (step % (k < 3 ? 4 : 2) === 0) stab(chord, time, steps(1), 0.5 + 0.3 * p, 0.25 + 0.75 * p);
    return false;
  }

  // The intro's motor: the wobble synth spinning up an octave over two bars,
  // its filter whirring faster and faster
  function motor(time, length) {
    const end = time + length;
    const f = dropFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(180, time + 0.01);
    for (let t = time, period = 0.5; t < end - 0.05; t += period, period = Math.max(0.09, period * 0.86)) {
      f.exponentialRampToValueAtTime(750, Math.min(t + period * 0.4, end));
      f.exponentialRampToValueAtTime(180, Math.min(t + period, end));
    }
    dropBass.modulationIndex.cancelAndHoldAtTime(time);
    dropBass.modulationIndex.linearRampToValueAtTime(1.5, time + 0.01);
    dropBass.detune.cancelAndHoldAtTime(time);
    dropBass.detune.linearRampToValueAtTime(-1200, time + 0.004); // silent at this point
    dropBass.detune.linearRampToValueAtTime(0, end);
    dropBass.triggerAttackRelease("Bb2", length, time, 0.8);
  }

  function intro({ time, bar, step, b, chord }) {
    if (b === 0 && step === 0) {
      whoosh(time, steps(30), 300, 3000, 1); // power up
      motor(time, steps(32));
    }
    // Clanks hit a little harder in the two empty bars before the beat
    if (b < 7 && hit(CLANK_PRESS, step)) clank(time, step === 0 ? (b < 2 ? 1 : 0.9) : b < 2 ? 0.8 : 0.65, bar, step);
    chatter(time, bar, step, b < 2 ? 0.3 : b < 4 ? 0.14 : 0.06);
    // Kick and hats from bar 3, snares and slap bass from bar 5, all
    // coming up from behind the wall (see BEAT_CUTOFF)
    if (b >= 2) drums(time, bar, step, BEATS.funkA, b, { snares: b >= 4, level: 0.85 });
    if (b >= 4) bassLine(PARTS.A, b, step, time, chord);
    if ((b === 4 || b === 6) && step === 0) stab(chord, time, steps(3), 0.55, 0.4);
    // A teaser of the riff
    if (b === 6) leadAt(LEAD_A, 0, step, time, bar, 0.6);
    if (b === 7) leadAt(LEAD_A, 1, step, time, bar, 0.6);
  }

  function hornPattern(section, b) {
    if (section.part === "H") return b < 8 ? HORN_MAIN[b % 2] : HORN_ANSWER[b - 8];
    if (section.part === "B" && b >= 8 && b < 12) return HORN_STAIRS;
    return null;
  }

  // Groove A, Horns and Groove B
  function groove({ time, bar, step, section, b, chord }) {
    const part = PARTS[section.part];
    const k = section.buildFrom === undefined ? -1 : b - section.buildFrom; // bar of the build
    if (b === 0 && step === 0) {
      crash(time, 0.7);
      if (!hornPattern(section, 0)) stab(chord, time, steps(2), 0.9, 1);
    }
    if (k >= 0) {
      if (buildUp({ time, step, k, chord })) return;
    } else {
      drums(time, bar, step, BEATS[section.beat], b);
      if (step === 14 && b % 2 === 1) clank(time, 0.3, bar, step);
      chatter(time, bar, step, 0.03);
    }
    bassLine(part, b, step, time, chord, section.bassLevel ?? 1);
    horns(hornPattern(section, b), step, time, chord);
    if (b >= section.leadFrom && k < 2) leadAt(part.lead, b - section.leadFrom, step, time, bar, section.leadLevel ?? 0.9);
  }

  function breakdown({ time, bar, step, b, chord }) {
    if (b >= 8) {
      if (buildUp({ time, step, k: b - 8, chord })) return;
      // Disco octaves under the build
      if (step % 4 === 0) slap(chord.root, time, steps(1.6), "thumb", 0.9);
      if (step % 4 === 2) slap(transpose(chord.root, 12), time, steps(1), "pop", 0.8);
      return;
    }
    if (step === 0) {
      if (b === 0) crash(time, 0.45);
      padChord(chord, time);
      if (b < 4) subNote(chord.root, time, steps(15), 0.6);
      if (b % 2 === 0) clank(time, 0.3, bar, step);
    }
    // One bleeper, one note per step: in bar 3 it hums the riff instead of chattering
    if (b === 2) bleepLine(LEAD_A[0], step, time);
    else chatter(time, bar, step, b < 4 ? 0.12 : 0.04);
    if (b >= 4) {
      // Second half: a lazy half-time beat and bass, and the lead sings the answer
      drums(time, bar, step, BEATS.half, b, { level: 0.7 });
      const n = noteAt(BREAK_BASS, step);
      if (n?.symbol === "t") slap(chord.root, time, steps(n.length) * 0.85, "thumb", 0.8);
      if (n?.symbol === "g") slap(chord.root, time, 0, "ghost", 0.8);
      if (n?.symbol === "p") slap(transpose(chord.root, 12), time, steps(n.length), "pop", 0.6);
      leadAt(LEAD_ANSWER, b - 4, step, time, bar, 0.8);
    }
  }

  function drop({ time, bar, step, section, b, chord, edit, editing }) {
    const groove = GROOVES[grooveName(section, b)];
    if (b === 0 && step === 0) impact(time);
    if (b === 8 && step === 0) crash(time, 0.6);

    if (editing && edit === "fill") fill(time, step);
    else drums(time, bar, step, BEATS.drop, b, { fat: true, depth: 0.3 });
    // Glitch Drop: little 32nd-note snare stutters closing some bars
    if (!section.lead && b % 4 === 1 && step >= 14) snare(time + steps(0.5), 0.45, { pitch: step - 12 });

    const n = noteAt(groove.bass[b % 8], step);
    if (n?.symbol === "x") stutter(chord.root, time, step);
    else if (n) dropNote(n.symbol, chord.root, time, steps(n.length), groove.open);

    const pattern = section.lead ? (b < 8 ? HORN_BIG[b % 2] : HORN_STAIRS) : b >= 8 ? HORN_DROP[b % 2] : null;
    horns(pattern, step, time, chord, 0.8, 0.9);

    if (section.lead) leadAt(b < 8 ? LEAD_A : LEAD_B, b, step, time, bar, 1);
    else chatter(time, bar, step, 0.05);
    if (step === 15 && b % 4 === 2) clank(time, 0.4, bar, step);
  }

  // The last hit: a big B flat minor chord that rings out
  function finalHit(time) {
    boom.triggerAttackRelease("Bb0", "2n", time);
    crash(time, 0.9);
    kick(time, 1, 0.3);
    subNote("Bb1", time, steps(22), 0.9);
    const f = brassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(3800, time + 0.015);
    f.exponentialRampToValueAtTime(500, time + steps(26));
    brass.triggerAttackRelease(["Bb3", ...Bbm9.horn], steps(22), time, 0.9);
    talk("Bb4", time, steps(10), 0.8, "wow");
  }

  function outro({ time, bar, step, b, chord }) {
    if (b === 0 && step === 0) {
      crash(time, 0.7);
      stab(chord, time, steps(2), 0.85, 0.8);
    }
    if (b < 4) {
      // One more time round the riff while the filter closes
      drums(time, bar, step, BEATS.funkA, b, { level: 0.9 });
      bassLine(PARTS.A, b, step, time, chord);
      leadAt(LEAD_A, b, step, time, bar, 0.75);
      if (b === 2 && step === 0) stab(chord, time, steps(2), 0.6, 0.5);
      chatter(time, bar, step, 0.04);
      return;
    }
    if (b === 4) {
      // Just the kick, hats and bass, and the robots chattering
      drums(time, bar, step, BEATS.funkA, 0, { snares: false, level: 0.8 });
      bassLine(PARTS.A, 0, step, time, chord);
      chatter(time, bar, step, 0.25);
      return;
    }
    // Section bar 5 is the power-down tape stop (see info.sections), then:
    if (b === 6 && step === 0) finalHit(time);
    if (b === 7 && step === 4) bleep("F5", time, steps(1), 0.5); // "bye-
    if (b === 7 && step === 6) bleep("Bb4", time, steps(4), 0.45); // bye"
  }

  const PLAY = { intro, groove, breakdown, drop, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let firstStep = true; // snap the filters into place wherever playback starts
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const b = section.bar;
      const position = bar + step / 16;
      const chord = harmonyAt(section, b);
      const edit = section.edits?.[b];
      const editing = edit !== undefined && step >= EDITS[edit];

      // Follow the automation lanes.
      const snap = firstStep;
      firstStep = false;
      const glide = snap ? 0.005 : steps(1);
      const beatCutoff = BEAT_CUTOFF(position);
      drumFilter.frequency.rampTo(beatCutoff, glide, time);
      bassFilter.frequency.rampTo(beatCutoff, glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      out.gain.rampTo(FADE_OUT(position), glide, time);

      // The mix lowpass: chopped shut on a rhythm, or sinking under a tape stop
      let cutoff = 20000;
      let cutGlide = 0.01;
      if (editing && edit === "chop") {
        cutoff = hit(CHOP, step) ? 20000 : 420;
        cutGlide = 0.006;
      } else if (editing && TAPE_EDITS.includes(edit)) {
        const t = (step - EDITS[edit] + 1) / (16 - EDITS[edit]);
        cutoff = 16000 * (220 / 16000) ** t;
        cutGlide = steps(1);
      }
      mixFilter.frequency.rampTo(cutoff, cutGlide, time);

      if (step === 0) {
        leadLevel.gain.rampTo(LEAD_LEVEL[section.type], snap ? 0.005 : 0.05, time);
        dropLevel.gain.rampTo(section.type === "intro" ? 0.65 : 1, snap ? 0.005 : 0.05, time);
        leadEcho.gain.rampTo(section.type === "breakdown" ? 0.35 : 0.14, 0.05, time);
      }

      // A half-bar whoosh into the next section (builds have their own riser)
      if (b === section.bars - 1 && step === 8 && !section.noSwell) whoosh(time, steps(8), 500, 7000, 0.7);

      const context = { time, bar, step, section, b, chord, edit, editing };
      if (editing && edit === "repeat") return beatRepeat(context);
      if (editing && TAPE_EDITS.includes(edit)) {
        if (step === EDITS[edit]) tapeStop(context);
        return;
      }
      PLAY[section.type](context);
    }),
  );

  return dispose;
}
