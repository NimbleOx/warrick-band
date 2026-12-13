// ─────────────────────────────────────────────────────────────
//  Pastel Highway: 1980s city pop in F major, 112 bpm.
//
//  A convertible on a seaside highway at golden hour: glossy, warm
//  and a little sentimental. The band: a busy finger/slap bass with
//  octave pops, a bright FM electric piano, clean funk guitar chops
//  (short saw plucks through a bandpass), a synth brass section, disco
//  drums with claps and open hats, lush strings in the choruses and a
//  flute singing the tune.
//
//  The harmony lives on major 7th and 9th chords and secondary
//  dominants (A7 → Dm, D7 → Gm, G7 → C), with a minor iv (Bbm6) for the
//  bittersweet moment and maj7 chords sliding down in the bridge.
//
//  Form (bars):
//     0  Intro         brass fanfare: the chorus hook in close harmony over
//                      the full band, then stabs and a tom fill
//     8  Verse         the lead sings over finger bass, electric piano and
//                      light guitar; at bar 16 the hats go to 16ths, the
//                      guitar gets busier and the brass starts answering
//    24  Pre           the chords climb, four on the floor, strings creep in;
//                      a snare roll, a noise swell and a disco string run
//    32  Chorus        disco drums, slap octave bass, strings and the hook;
//                      the brass answers whenever the lead holds a note
//    48  Verse 2       busy from the start
//    56  Pre 2
//    64  Chorus 2      full brass, and a falling chromatic string line
//    80  Bridge        new changes; the electric piano takes a solo, then a
//                      tom fill and a brass swell on Db7 lift everything...
//    88  Final Chorus  ...a half step up, into G flat major; the brass sings
//                      the hook in harmony under the lead
//   104  Outro         the hook again with the brass under it, resolving to
//                      the tonic as everything fades
//
//  The drums, claps, strings, flute, bass and guitar are recordings
//  (see src/lib/samples.js). The electric piano and brass are the
//  synthesizers they were on records like this.
//
//  Like Gravity Well, one conductor function runs on every 16th note
//  (at the bottom) and works everything out from (bar, step, section),
//  so playback can start at any section. Each chord is written once and
//  shared: bass, electric piano, guitar, brass and strings all read the
//  same chord, moved up by the section's key (1 = a half step up).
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
  title: "Pastel Highway",
  description:
    "1980s city pop in F major: slap bass, FM electric piano, funk guitar, brass stabs, disco drums and a big singing chorus.",
  style: "City pop", // a short label for the song list
  bpm: 112,
  swing: 0.08,
  length: 112, // bars: 112 × 240 / 112 = 4:00
  tags: ["uplifting", "retro", "groovy", "opus-5-5-extra"],
  // key: semitones above F major. full: brass on every phrase plus the string line.
  // final: the brass sings the second hook in harmony under the lead.
  sections: [
    { name: "Intro", start: 0, type: "intro", key: 0 },
    { name: "Verse", start: 8, type: "verse", key: 0 },
    { name: "Pre", start: 24, type: "pre", key: 0 },
    { name: "Chorus", start: 32, type: "chorus", key: 0 },
    { name: "Verse 2", start: 48, type: "verse", key: 0, second: true },
    { name: "Pre 2", start: 56, type: "pre", key: 0 },
    { name: "Chorus 2", start: 64, type: "chorus", key: 0, full: true },
    { name: "Bridge", start: 80, type: "bridge", key: 0 },
    { name: "Final Chorus", start: 88, type: "chorus", key: 1, full: true, final: true },
    { name: "Outro", start: 104, type: "outro", key: 1 },
  ],
};

// ── Pitch helpers (plain math: no Tone objects at the top level) ──
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** "Bb4" → MIDI note number (60 is middle C) */
function midi(name) {
  const [, letter, accidental, octave] = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  return LETTERS[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0) + (Number(octave) + 1) * 12;
}
/** MIDI note number → Hz */
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Deterministic "randomness": the same (a, b, c) always gives the same 0–1 number.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a + 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 0x165667b1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 13), 0x297a2d39);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// ── Harmony ──────────────────────────────────────────────────
// Each chord: the bass note, the electric piano's voicing (rootless, so it
// leaves the low end to the bass), and three intervals the bass riffs use
// (five, seven, third: semitones above the bass note). The guitar plays the
// top three notes of the voicing; brass and strings play it an octave up.
const chord = (bass, ep, { five = 7, seven = 10, third = 4 } = {}) => ({
  bass: midi(bass),
  ep: ep.map(midi),
  five,
  seven,
  third,
});
const Fmaj9 = chord("F1", ["A3", "C4", "E4", "G4"], { seven: 11 });
const Em7b5 = chord("E1", ["G3", "Bb3", "D4", "E4"], { five: 6, third: 3 });
const A7 = chord("A1", ["G3", "C#4", "F4", "A4"]); // A7(b13), leaning into Dm
const Dm9 = chord("D2", ["F3", "A3", "C4", "E4"], { third: 3 });
const Cm9 = chord("C2", ["Bb3", "D4", "Eb4", "G4"], { third: 3 });
const F13 = chord("F1", ["A3", "D4", "Eb4", "G4"]);
const Bbmaj9 = chord("Bb1", ["A3", "C4", "D4", "F4"], { seven: 11 });
const Am11 = chord("A1", ["G3", "C4", "D4", "E4"], { third: 3 });
const D9 = chord("D2", ["F#3", "A3", "C4", "E4"]);
const Gm9 = chord("G1", ["Bb3", "D4", "F4", "A4"], { third: 3 });
const C9sus = chord("C2", ["Bb3", "D4", "F4", "G4"], { third: 5 });
const C13 = chord("C2", ["Bb3", "D4", "E4", "A4"]);
const C9 = chord("C2", ["Bb3", "D4", "E4", "G4"]);
const Dm7overC = chord("C2", ["F3", "A3", "C4", "D4"], { five: 9, seven: 12, third: 5 });
const G13 = chord("G1", ["F3", "B3", "D4", "E4"]);
const Bbm6 = chord("Bb1", ["Bb3", "Db4", "F4", "G4"], { seven: 9, third: 3 }); // the minor iv
// Bridge colours
const Ebmaj9 = chord("Eb2", ["G3", "Bb3", "D4", "F4"], { seven: 11 });
const Dbmaj9 = chord("Db2", ["F3", "Ab3", "C4", "Eb4"], { seven: 11 });
const Cm9low = chord("C2", ["Eb3", "G3", "Bb3", "D4"], { third: 3 });
const F13low = chord("F1", ["Eb3", "A3", "C4", "D4"]);
const Abm9 = chord("Ab1", ["B3", "Eb4", "Gb4", "Bb4"], { third: 3 });
const Db13 = chord("Db2", ["B3", "Eb4", "F4", "Bb4"]); // V of G flat: the key change

// One entry per bar; [a, b] splits the bar (b arrives on beat 3).
const VERSE = [Fmaj9, [Em7b5, A7], Dm9, [Cm9, F13], Bbmaj9, [Am11, D9], Gm9, [C9sus, C13]];
const PRE = [Dm9, Dm7overC, Bbmaj9, [Am11, D9], Gm9, Am11, Bbmaj9, [C9sus, C13]];
const CHORUS = [
  Bbmaj9, C9, Am11, Dm9, Gm9, A7, [Dm9, G13], [C9sus, C13],
  Bbmaj9, C9, Am11, Dm9, Gm9, Bbm6, [Am11, D9], [Gm9, C13],
];
// Maj7 chords sliding down by half steps, then a ii–V into G flat
const BRIDGE = [Ebmaj9, Dm9, Dbmaj9, [Cm9low, F13low], Bbmaj9, [Am11, D9], Gm9, [Abm9, Db13]];
const OUTRO = [Bbmaj9, C9, Am11, Dm9, Bbmaj9, C9, Fmaj9, Fmaj9];
const PROGRESSIONS = { intro: CHORUS, verse: VERSE, pre: PRE, chorus: CHORUS, bridge: BRIDGE, outro: OUTRO };

/** The chord sounding at (bar, step), with the key it's in. */
function harmonyAt(bar, step) {
  const section = sectionAt(info, Math.min(bar, info.length - 1));
  const progression = PROGRESSIONS[section.type];
  const entry = progression[section.bar % progression.length];
  const split = Array.isArray(entry);
  return { chord: split ? entry[step < 8 ? 0 : 1] : entry, key: section.key, split };
}

// Comping anticipates: a chord hit on the last 16th before a change (or an
// eighth before it, if held) already plays the next chord. Very funk.
function chordFor(bar, step, length = 1) {
  const pushed = step % 8 === 7 || (step % 8 === 6 && length >= 2);
  if (!pushed) return harmonyAt(bar, step);
  return step < 8 ? harmonyAt(bar, 8) : harmonyAt(bar + 1, 0);
}

// ── The lead melody ──────────────────────────────────────────
// One line per bar, one token per 16th: "-" holds, "." rests.
const VERSE_A = [
  ".   .   A4  C5   E5  -   D5  C5   D5  -   C5  A4   -   -   .   .",
  "G4  -   -   A4   Bb4 -   A4  G4   A4  -   -   -    .   .   E4  G4",
  "F4  -   -   E4   F4  -   A4  -    C5  -   -   -    E5  -   D5  C5",
  "D5  -   C5  -    Bb4 -   G4  -    A4  -   -   -    .   .   .   .",
  ".   .   D5  F5   A5  -   G5  F5   G5  -   F5  D5   -   -   .   .",
  "C5  -   -   D5   E5  -   D5  C5   D5  -   -   -    .   .   A4  C5",
  "Bb4 -   A4  Bb4  D5  -   -   F5   -   -   D5  -    A5  -   G5  F5",
  "G5  -   -   -    F5  -   -   -    E5  -   -   -    .   .   .   .",
];
// The second time round, bars 1 and 5 reach higher
const VERSE_B = [
  ".   .   A4  C5   E5  -   G5  E5   D5  -   C5  A4   -   -   .   .",
  VERSE_A[1],
  VERSE_A[2],
  VERSE_A[3],
  ".   .   D5  F5   A5  -   C6  A5   G5  -   F5  D5   -   -   .   .",
  VERSE_A[5],
  VERSE_A[6],
  VERSE_A[7],
];
// Pre-chorus: one rhythm moved up three times, then a climb to C6
const PRE_MELODY = [
  ".   .   D5  E5   F5  -   E5  D5   -   -   A4  -    -   -   .   .",
  ".   .   D5  E5   F5  -   E5  D5   -   -   C5  -    -   -   .   .",
  ".   .   D5  F5   A5  -   G5  F5   -   -   D5  -    -   -   .   .",
  "E5  -   -   -    -   -   C5  -    D5  -   -   -    F#5 -   -   -",
  "G5  -   -   -    -   -   F5  G5   A5  -   -   -    G5  -   F5  -",
  "E5  -   -   -    -   -   C5  D5   E5  -   -   -    G5  -   A5  -",
  "C6  -   -   -    -   -   A5  -    F5  -   -   -    G5  -   A5  -",
  "Bb5 -   -   -    A5  -   -   -    G5  -   -   -    .   .   .   .",
];
// The hook. Its rhythm (notes on 16ths 0, 3 and 6, the "3-3-2") leaps up on
// the third note every other bar: A F C, G E A, F D Bb.
const HOOK = [
  "A5  -   -   F5   -   -   C6  -    -   -   -   -    A5  -   G5  -",
  "G5  -   -   -    -   -   -   -    .   .   E5  -    F5  -   G5  -",
  "G5  -   -   E5   -   -   A5  -    -   -   -   -    E5  -   D5  -",
  "E5  -   -   -    -   -   -   -    .   .   .   .    D5  -   E5  -",
  "F5  -   -   D5   -   -   Bb5 -    -   -   -   -    A5  -   G5  -",
  "A5  -   -   -    F5  -   -   -    C#5 -   -   -    E5  -   G5  -",
  "F5  -   -   E5   D5  -   A4  -    B4  -   D5  -    F5  -   -   -",
  "F5  -   -   -    -   -   -   -    E5  -   F5  -    G5  -   -   -",
];
const HOOK_2 = [
  HOOK[0],
  HOOK[1],
  HOOK[2],
  HOOK[3],
  HOOK[4],
  "F5  -   -   -    -   -   Db5 -    -   -   -   -    F5  -   G5  -", // over the minor iv
  "A5  -   -   -    G5  -   E5  -    F#5 -   -   -    A5  -   C6  -",
  "Bb5 -   -   -    A5  -   -   -    G5  -   -   -    .   .   .   .",
];
const CHORUS_MELODY = [...HOOK, ...HOOK_2];
// Outro: the hook twice, then A, G, F: home at last
const OUTRO_MELODY = [
  HOOK[0], HOOK[1], HOOK[2], HOOK[3], HOOK[0], HOOK[1],
  "A5  -   -   G5   -   -   F5  -    -   -   -   -    -   -   -   -",
  ".   .   .   .    .   .   .   .    .   .   .   .    .   .   .   .",
];

// The electric piano solo over the bridge changes
const SOLO = [
  ".   .   Bb4 D5   F5  G5  Bb5 -    -   -   G5  F5   D5  -   -   -",
  ".   .   .   .    E5  F5  A5  C6   -   -   A5  -    E5  F5  D5  -",
  "C5  -   Eb5 F5   Ab5 -   C6  -    Bb5 Ab5 F5  -    Eb5 -   C5  -",
  "D5  Eb5 G5  Bb5  D6  -   C6  Bb5  A5  -   -   G5   F5  -   Eb5 -",
  "D5  -   -   -    .   .   F5  G5   A5  C6  D6  -    C6  A5  F5  -",
  "E5  -   G5  A5   C6  -   A5  G5   F#5 A5  C6  D6   C6  A5  F#5 D5",
  "Bb5 -   -   A5   -   F5  -   D5   -   -   F5  G5   A5  Bb5 C6  D6",
  "Eb6 -   -   B5   -   Ab5 -   Gb5  F5  -   -   -    .   .   .   .",
];

// The strings' falling chromatic line in the fuller choruses (chorus bar → line)
const HOLD = "-   -   -   -    -   -   -   -    -   -   -   -    -   -   -";
const STRING_LINE = {
  4: `D6  ${HOLD}`,
  5: `C#6 ${HOLD}`,
  6: "C6  -   -   -    -   -   -   -    B5  -   -   -    -   -   -   -",
  7: `Bb5 ${HOLD}`,
  12: `D6  ${HOLD}`,
  13: `Db6 ${HOLD}`,
  14: `C6  ${HOLD}`,
  15: `Bb5 ${HOLD}`,
};
// Disco string run up into a chorus: a mixolydian scale from the chord's root
const RUN = [0, 2, 4, 5, 7, 9, 10, 12];

// ── Bass riffs ───────────────────────────────────────────────
// Tokens: R root, O octave pop, 5 fifth, 7 seventh (pop), 3 third,
// x muted ghost note, a approach note (a half step under the next chord's
// root), "-" hold, "." rest. Pitches come from the chord at that step.
const BASS = {
  finger: [
    "R  -  .  x   .  R  O  .   x  R  .  5   .  O  x  a",
    "R  -  .  x   .  R  O  .   R  -  .  7   .  O  5  a",
  ],
  fingerTurn: "R  .  O  x   7  x  5  x   O  7  5  3   R  x  O  a",
  pre: [
    "R  -  R  x   R  -  O  -   R  -  R  x   5  -  O  -",
    "R  -  R  x   R  -  O  -   R  -  R  x   O  7  5  a",
  ],
  preTurn: "R  -  R  -   R  -  R  -   R  R  R  R   O  O  7  a",
  slap: [
    "R  .  O  x   R  x  O  .   R  .  O  x   R  5  O  .",
    "R  .  O  x   R  x  O  R   .  R  O  x   7  x  O  a",
  ],
  slapTurn: "R  .  O  x   R  x  O  .   O  7  5  3   R  .  O  a",
  bridge: [
    "R  -  -  .   .  .  5  -   O  -  .  7   -  .  5  a",
    "R  -  -  x   .  R  5  -   O  -  7  -   5  -  3  a",
  ],
};
// Bass articulations, played on a fingered bass: the lowpass's peak and
// resting cutoff (Hz), how fast it closes (s), level, sub level. A slap
// opens it wide and snaps shut; a pop, an octave up, stays brighter.
const ARTICULATION = {
  slap: { peak: 4000, base: 1100, decay: 0.12, level: 0.9, sub: 0.8 },
  finger: { peak: 2200, base: 1000, decay: 0.2, level: 0.85, sub: 0.85 },
  pop: { peak: 5000, base: 2000, decay: 0.16, level: 0.72, sub: 0 },
  ghost: { peak: 1200, base: 500, decay: 0.03, level: 0.3, sub: 0 },
};

// ── Comping rhythms (x = play, - = hold, . = rest; 2-bar patterns) ──
// Electric piano. The chorus pattern echoes the hook's 3-3-2 rhythm.
const COMP = {
  verse: ["x--. ..x- ..x. .x--", "x--. ..x- .... x---"],
  pre: ["x--- ---- x--- ----", "x--- ---- ..x- ----"],
  chorus: ["x--x --x- ..x- .x-.", "x--x --x- ..x- -.x-"],
  bridge: ["x--- ---- ..x- ----", ".... x--- ..x- ----"],
};
// Guitar: x = a chop, o = a muted scratch
const CHOPS = {
  light: ["..x. ..xo ..x. .ox.", "..x. ..xo .ox. ..x."],
  busy: ["o.x. oxo. o.x. oxox", "o.x. oxo. o.xo .ox."],
  pre: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. .xx."],
  chorus: [".ox. xox. .ox. xoxo", ".ox. xox. .oxo x.x."],
  bridge: ["..x. .... ..x. ....", ".... ..x. ..x. ...."],
};
// Brass stabs, one row per bar of an 8-bar phrase
const BRASS = {
  // Chorus: a hit on the downbeat, then answers while the lead holds a note
  chorus: [
    "x-.. .... .... ....",
    "...x -.x- .... ....",
    ".... .... .... ....",
    "...x -.x- ..x. ....",
    ".... .... .... ....",
    ".... .... .... ....",
    "x-.. ..x- .... ....",
    ".... .... ..x- x---",
  ],
  chorusLight: [0, 1, 3], // the rows the first chorus uses
  verse: {
    3: ".... .... .... x.x-",
    7: ".... .... ..x. x---",
  },
  // The end of the intro fanfare
  intro: ["x-.. x-.. ..x- .x-.", "x-.. .... ..x- x---"],
};

// ── Drums (2-bar patterns; x = hit, o = ghost / soft) ────────
const BEATS = {
  verse: {
    kick: ["x... ..x. x... ....", "x... ..x. x.x. ...."],
    snare: [".... x... .... x...", ".... x..o .... x..."],
    hat: ["x.x. x.x. x.x. x.x.", "x.x. x.x. x.x. x.x."],
    busyHat: ["xoxo xoxo xoxo xoxo", "xoxo xoxo xoxo xoxx"],
    open: [".... .... .... ....", ".... .... .... ..x."],
  },
  pre: {
    kick: ["x... x... x... x...", "x... x... x... x..."],
    snare: [".... x... .... x...", ".... x... .... x..o"],
    hat: ["xoxo xoxo xoxo xoxo", "xoxo xoxo xoxo xoxo"],
    open: [".... .... .... ..x.", ".... .... .... ..x."],
  },
  // Disco: four on the floor, claps with the snare, open hats on the offbeats
  disco: {
    kick: ["x... x... x... x...", "x... x... x... x..."],
    snare: [".... x... .... x...", ".... x... .... x..o"],
    hat: ["x..o x..o x..o x..o", "x..o x..o x..o x.oo"],
    open: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. ..x."],
    clap: true,
  },
  bridge: {
    kick: ["x... ...x ..x. ....", "x... .... ..x. ..x."],
    snare: [".... x... .... x...", ".... x... ..o. x..."],
    hat: ["xoxo xoxo xoxo xoxo", "xoxo xoxo xoxo xoxo"],
    open: [".... .... .... ....", ".... .... .... ..x."],
  },
};
const BEAT_FOR = { intro: "disco", verse: "verse", pre: "pre", chorus: "disco", bridge: "bridge", outro: "disco" };

// Fills: one character per 16th from step `from`.
// s snare, h m l high/mid/low tom, k kick, . rest
const FILLS = {
  toms: { from: 8, line: "k.hhmmls" },
  roll: { from: 0, line: "s.s.s.s.ssssssss", keepKick: true }, // pre → chorus
  small: [
    { from: 12, line: "s.ss" },
    { from: 12, line: ".sss" },
    { from: 12, line: "hhml" },
    { from: 12, line: "s.hl" },
  ],
};
const TOMS = { h: ["tom", 2 ** (3 / 12)], m: ["tom", 1], l: ["tomLow", 1] }; // [hit, rate]
const CRASH = { intro: 1, verse: 0.55, chorus: 1, bridge: 0.6, outro: 0.8 }; // on each section's first beat

function fillFor(section, b, bar) {
  if (section.type === "outro") return null;
  const small = FILLS.small[Math.floor(hash(bar, 0, 11) * FILLS.small.length)];
  if (b === section.bars - 1) {
    if (section.type === "pre") return FILLS.roll;
    if (section.type === "verse") return small;
    return FILLS.toms;
  }
  return b % 8 === 7 ? small : null;
}

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th.

// Strings: full under the fanfare, out for the verses, in through each
// pre-chorus, big in the choruses, soft under the solo
const STRINGS = automation([
  [0, 1.6], [7.75, 1.6], [8, 0],
  [28, 0], [31.9, 1.1], [32, 3.4], [47.75, 3.4], [48, 0],
  [60, 0], [63.9, 1.1], [64, 3.4], [79.75, 3.4], [80, 0.6], [87.9, 0.8], [88, 3.6], [112, 3.6],
]);

// How loud the bass, lead and brass sit in each kind of section (gains; 1 = as
// built). The choruses lift with body (strings above, electric piano, brass,
// bass) rather than with a louder lead or louder drums: the lead is the
// smoothest, brightest layer, and pushing it made the choruses glassy.
const LEVELS = {
  intro: { bass: 1.15, lead: 1, brass: 2 },
  verse: { bass: 1.08, lead: 1.12, brass: 1.1 },
  pre: { bass: 1.05, lead: 1.05, brass: 1.05 },
  chorus: { bass: 1.2, lead: 1, brass: 1.7 },
  bridge: { bass: 1.05, lead: 1, brass: 1.2 },
  outro: { bass: 1.2, lead: 1, brass: 1.7 },
};
const FINAL_LIFT = 1; // (was 1.07: the last chorus already peaks near the limit)

// Electric piano comping velocity per kind of section
const COMP_LEVEL = { intro: 0.68, verse: 0.66, pre: 0.6, chorus: 0.95, bridge: 0.36, outro: 0.92 };

// Guitar bandpass centre: darker in the verses, brighter in the choruses
const GUITAR_TONE = automation(
  [
    [0, 1800], [8, 1300], [16, 1500], [24, 1500], [31.9, 2300], [32, 1900], [47.9, 1900],
    [48, 1500], [56, 1500], [63.9, 2300], [64, 2000], [79.9, 2000], [80, 1200], [88, 2100], [112, 1900],
  ],
  { exponential: true },
);

// The lift: the whole mix thins out (a rising highpass) just before each chorus
const LIFT = automation(
  [
    [29, 20], [31.95, 170], [32, 20],
    [61, 20], [63.95, 170], [64, 20],
    [86, 20], [87.95, 200], [88, 20],
  ],
  { exponential: true },
);

const FADE = automation([[107, 1], [112, 0.03]], { exponential: true });

// Pad envelope for the strings (the run into a chorus swaps in a fast one)
const PAD = { attack: 0.35, release: 0.8 };
const RUN_ENVELOPE = { attack: 0.015, release: 0.3 };

// Close harmony for the brass: the chord tones just under a melody note,
// skipping any a half step from the voice above (too crunchy for horns).
function closeHarmony(top, c, key) {
  const tones = new Set([c.bass, ...c.ep].map((m) => (m + key) % 12));
  const voices = [];
  let above = top;
  for (let m = top - 1; m > top - 12 && voices.length < 3; m--) {
    if (tones.has(m % 12) && above - m > 1) {
      voices.push(m);
      above = m;
    }
  }
  return voices;
}

// The sub plays the bass note folded down to E2 or below.
const fold = (m) => (m > 40 ? fold(m - 12) : m);

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "strings", "flute", "bass-electric", "guitar-electric"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// ghost, toms and openHat are set against the rest of their kit.
const VOLUME = { kick: 0, snare: -8.5, ghost: -13, toms: 0, claps: -21, hats: -31, openHat: 0, crash: -39, strings: -19.5, flute: 1, bass: -5.5, guitar: -15.5 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumBus ────────────────────────────────────┐
  //   bass, sub ─→ bassLevel ─→ bassBus (ducks under kick) ┤
  //   keys, strings, brass ─→ bed (dips a little on kicks) ┤
  //   guitar, lead, bed ─→ musicBus ───────────────────────┴→ mix ─→ lift ─→ fader ─→ speakers
  //   one reverb (dark, short), one delay and one stereo chorus ("ensemble"), fed by sends
  // The two kick dips stop the kick, bass, brass and strings peaking all at once.
  const fader = add(new Tone.Gain(1).toDestination()); // the outro fade
  const lift = add(new Tone.Filter({ type: "highpass", frequency: 20, Q: 0.5 }).connect(fader));
  const mix = add(new Tone.Gain(0.94).connect(lift)); // -0.5 dB of headroom for the chorus peaks

  const reverbTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(mix));
  const reverb = add(new Tone.Reverb({ decay: 1.8, preDelay: 0.02, wet: 1 }).connect(reverbTone));
  const send = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const delay = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.28, wet: 1 }).connect(mix));
  delay.connect(send(0.25));
  const echo = (amount) => add(new Tone.Gain(amount).connect(delay));

  const drumBus = add(new Tone.Gain(1).connect(mix));
  const bassBus = add(new Tone.Gain(1).connect(mix));
  const bassLevel = add(new Tone.Gain(1).connect(bassBus)); // follows LEVELS
  const musicBus = add(new Tone.Gain(1).connect(mix));
  const bed = add(new Tone.Gain(1).connect(musicBus));
  // The 80s shimmer: a slow stereo chorus on the electric piano and strings
  const ensemble = add(
    new Tone.Chorus({ frequency: 0.9, delayTime: 3.2, depth: 0.5, spread: 180, wet: 0.5 }).start().connect(bed),
  );

  // Sidechain: on each kick the bass dips well down, and the bed (keys,
  // strings, brass) dips a little, then both ease back.
  function duck(time) {
    for (const [g, depth, recover] of [[bassBus.gain, 0.35, 0.17], [bed.gain, 0.8, 0.16]]) {
      g.cancelAndHoldAtTime(Math.max(0, time - 0.01));
      g.linearRampToValueAtTime(depth, time);
      g.linearRampToValueAtTime(depth, time + 0.025);
      g.linearRampToValueAtTime(1, time + recover);
    }
  }

  // ── Drums ───────────────────────────────────────────────────
  // The recorded kit: kick dry; snare, ghosts and toms with a little room
  const kick1 = add(kit("drums", { volume: VOLUME.kick }).connect(drumBus));
  const shells = add(kit("drums", { volume: VOLUME.snare, levels: { ghost: VOLUME.ghost, tom: VOLUME.toms, tomLow: VOLUME.toms } }));
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  shells.chain(snareTone, drumBus);
  snareTone.connect(send(0.15));

  // Claps, with a roomy tail
  const claps = add(kit("hand-percussion", { volume: VOLUME.claps }));
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  claps.chain(clapTone, drumBus);
  clapTone.connect(send(0.3));

  // Hats, closed and open, a little to the right. A lowpass keeps them
  // silky rather than sizzly.
  const hatPan = add(new Tone.Panner(0.25).connect(drumBus));
  const hatTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }).connect(hatPan));
  const hats = add(kit("drums", { volume: VOLUME.hats, levels: { hatOpen: VOLUME.openHat } }));
  hats.chain(add(new Tone.Filter(500, "highpass")), hatTone);

  // Crash: kept dark and in the background
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone, drumBus);
  crashTone.connect(send(0.3));

  const kick = (time, velocity = 1) => {
    kick1.play("kick", time, velocity);
    duck(time);
  };
  const snare = (time, velocity = 1) => shells.play("snare", time, velocity);
  const ghost = (time, velocity) => shells.play("ghost", time, velocity);
  const clap = (time, velocity = 1) => claps.play("claps", time, velocity);
  const tom = (time, [hitName, rate], velocity = 0.85) => shells.play(hitName, time, velocity, { rate });
  const hat = (time, velocity) => hats.play("hat", time, velocity);
  const openHat = (time, velocity) => hats.play("hatOpen", time, velocity);
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // ── Bass: a recorded electric bass through a lowpass with a very
  //    fast envelope (thumbs thump, pops snap, ghosts tick), plus a sine sub
  const sub = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.005, decay: 0.05, sustain: 1, release: 0.08 },
      volume: -16,
    }).connect(bassLevel),
  );
  const bassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 1000, rolloff: -24, Q: 0.9 })); // -24 stacks two filters, so keep Q low
  const bassGuitar = add(sampler("bass-electric", { volume: VOLUME.bass }));
  bassGuitar.chain(bassFilter, add(new Tone.Filter(35, "highpass")), bassLevel);

  function bassNote(token, length, bar, step, time, style) {
    let note;
    let kind = style;
    if (token === "a") {
      const next = step < 8 ? harmonyAt(bar, 8) : harmonyAt(bar + 1, 0);
      note = next.chord.bass + next.key - 1;
    } else {
      const { chord: c, key } = harmonyAt(bar, step);
      const [interval, articulation] = {
        O: [12, "pop"],
        7: [c.seven, "pop"],
        5: [c.five],
        3: [c.third],
        x: [0, "ghost"],
      }[token] ?? [0];
      note = c.bass + key + interval;
      kind = articulation ?? style;
    }
    const a = ARTICULATION[kind];
    const f = bassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(a.peak, time + 0.004);
    f.exponentialRampToValueAtTime(a.base, time + a.decay);
    const duration = kind === "ghost" ? 0.04 : length * 0.9;
    bassGuitar.triggerAttackRelease(hz(note), duration, time, a.level);
    if (a.sub) sub.triggerAttackRelease(hz(fold(note)), duration, time, a.sub);
  }

  // ── Electric piano: FM, one-to-one ratio, with a modulation envelope
  //    that starts bright ("bark") and mellows, through the ensemble
  const epTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 }));
  const ep = add(
    new Tone.PolySynth({
      voice: Tone.FMSynth,
      maxPolyphony: 24,
      options: {
        harmonicity: 1,
        modulationIndex: 3.5,
        oscillator: { type: "sine" },
        modulation: { type: "sine" },
        // short releases keep fewer voices sounding at once (CPU)
        envelope: { attack: 0.003, decay: 1.4, sustain: 0.25, release: 0.3 },
        modulationEnvelope: { attack: 0.002, decay: 0.5, sustain: 0.2, release: 0.3 },
      },
      volume: -21,
    }),
  );
  ep.chain(epTone, ensemble);
  epTone.connect(send(0.2));
  const epEcho = echo(0.05); // turned up for the solo
  epTone.connect(epEcho);

  const epChord = ({ chord: c, key }, time, duration, velocity) =>
    ep.triggerAttackRelease(c.ep.map((m) => hz(m + key)), duration, time, velocity);

  // ── Guitar: short chops of a recorded electric guitar through a
  //    bandpass, panned left
  const guitarTone = add(new Tone.Filter({ type: "bandpass", frequency: 1500, Q: 0.8 }));
  const guitar = add(sampler("guitar-electric", { volume: VOLUME.guitar, release: 0.04 }));
  const guitarPan = add(new Tone.Panner(-0.35).connect(musicBus));
  guitar.chain(
    add(new Tone.Filter(250, "highpass")),
    guitarTone,
    add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 })),
    guitarPan,
  );
  guitarPan.connect(send(0.1));

  // ── Brass: two detuned saws per note; every stab blips a shared
  //    lowpass open and shut, like a synth brass patch
  const brassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -24, Q: 1.2 }));
  const brass = add(
    new Tone.PolySynth({
      voice: Tone.Synth,
      maxPolyphony: 24,
      options: {
        oscillator: { type: "fatsawtooth", count: 3, spread: 14 },
        // a soft-ish attack and a high sustain: body without a spiky peak
        envelope: { attack: 0.018, decay: 0.3, sustain: 0.75, release: 0.12 },
      },
      volume: -24,
    }),
  );
  const brassLevel = add(new Tone.Gain(1)); // follows LEVELS
  const brassPan = add(new Tone.Panner(0.15).connect(bed));
  brass.chain(brassFilter, add(new Tone.Filter(160, "highpass")), brassLevel, brassPan);
  brassPan.connect(send(0.2));

  function brassBlip(time, length, bright = 2600) {
    const f = brassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(bright, time + 0.03);
    f.exponentialRampToValueAtTime(bright * 0.35, time + Math.min(0.35, length));
  }
  function brassStab({ chord: c, key }, time, length, velocity = 0.7) {
    brassBlip(time, length);
    brass.triggerAttackRelease(c.ep.map((m) => hz(m + 12 + key)), length * 0.85, time, velocity);
  }
  // A crescendo into the next section: the filter opens over the whole note
  function brassSwell({ chord: c, key }, time, length) {
    const f = brassFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(350, time + 0.01);
    f.exponentialRampToValueAtTime(3200, time + length);
    brass.triggerAttackRelease(c.ep.map((m) => hz(m + 12 + key)), length, time, 0.7);
  }
  // A melody note in close harmony; withTop adds the tune itself on top
  function brassHarmony(top, harmony, time, length, velocity, withTop) {
    const voices = closeHarmony(top, harmony.chord, harmony.key);
    if (withTop) voices.push(top);
    brassBlip(time, length, 2400);
    brass.triggerAttackRelease(voices.map(hz), length, time, velocity);
  }

  // ── Strings: slow attack, through the ensemble. The runs into the
  //    choruses are a second section that bows quickly. ─────────
  const stringTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  const stringLevel = add(new Tone.Gain(0)); // follows STRINGS
  stringTone.chain(stringLevel, ensemble);
  stringLevel.connect(send(0.35));
  const strings = add(sampler("strings", { ...PAD, volume: VOLUME.strings }).connect(stringTone));
  const stringRuns = add(sampler("strings", { ...RUN_ENVELOPE, volume: VOLUME.strings }).connect(stringTone));

  // ── Lead: a recorded flute, with its own breath and vibrato. Each note
  //    fades into the next, so a phrase is played in one breath.
  // A lowpass takes the air off the top: high notes would otherwise make the choruses glassy
  const leadTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }));
  const leadLevel = add(new Tone.Gain(1).connect(musicBus)); // follows LEVELS
  const lead = add(sampler("flute", { attack: 0.01, release: 0.16, volume: VOLUME.flute }));
  lead.chain(leadTone, leadLevel);
  leadLevel.connect(send(0.22));
  leadLevel.connect(echo(0.14));

  const leadNote = (note, time, length, velocity) => lead.triggerAttackRelease(hz(note), length, time, velocity);

  // ── Swell: pink noise rising up through a highpass into a chorus ──
  const swellFilter = add(new Tone.Filter({ type: "highpass", frequency: 400 }));
  const swellNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.04 },
      volume: -28,
    }),
  );
  swellNoise.chain(swellFilter, musicBus);
  swellFilter.connect(send(0.4));

  function swell(time, length) {
    swellNoise.envelope.attack = length;
    const f = swellFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(400, time + 0.01);
    f.exponentialRampToValueAtTime(4000, time + length);
    swellNoise.triggerAttackRelease(length, time);
  }

  // ── The parts ───────────────────────────────────────────────
  // Each gets { time, bar, step, section, b } where b is the bar within the section.
  const lastBar = (section, b) => b === section.bars - 1;
  const intoChorus = (section, b) => (section.type === "pre" || section.type === "bridge") && lastBar(section, b);

  function drums({ time, bar, step, section, b }) {
    const { type } = section;
    if (step === 0 && b === 0 && CRASH[type]) crash(time, CRASH[type]);
    if (step === 0 && b === 8 && type === "chorus") crash(time, 0.5);
    if (type === "outro" && b >= 6) {
      if (b === 6 && step === 0) {
        kick(time);
        crash(time, 0.8);
      }
      return;
    }

    const beat = BEATS[BEAT_FOR[type]];
    const i = b % 2;
    const k = hit(beat.kick[i], step);
    const fill = fillFor(section, b, bar);

    if (fill && step >= fill.from) {
      const token = fill.line[step - fill.from];
      if (token === "k" || (fill.keepKick && step < 12 && k)) kick(time, 0.95);
      const velocity = fill === FILLS.roll ? 0.3 + (0.7 * step) / 15 : 0.85;
      if (token === "s") snare(time, velocity);
      else if (TOMS[token]) tom(time, TOMS[token], velocity);
      return;
    }

    if (k) kick(time, step === 0 ? 1 : 0.85);
    const s = hit(beat.snare[i], step);
    if (s >= 1) {
      snare(time, 0.95);
      if (beat.clap || (type === "pre" && b >= 6)) clap(time, 0.9);
    } else if (s) {
      ghost(time, 0.16 + 0.08 * hash(bar, step, 1));
    }
    const busy = type === "verse" && (section.second || b >= 8);
    const o = hit(beat.open[i], step);
    const h = hit((busy ? beat.busyHat : beat.hat)[i], step);
    if (o) openHat(time, 0.6);
    else if (h) hat(time, h * (0.6 + 0.25 * hash(bar, step, 2)));
  }

  function bass({ time, bar, step, section, b }) {
    const { type } = section;
    const turn = b % 8 === 7;
    let line;
    let style = "finger";
    if (type === "verse") line = turn ? BASS.fingerTurn : BASS.finger[b % 2];
    else if (type === "pre") line = lastBar(section, b) ? BASS.preTurn : BASS.pre[b % 2];
    else if (type === "bridge") line = lastBar(section, b) ? BASS.finger[1] : BASS.bridge[b % 2];
    else if (type === "outro" && b >= 6) {
      // The last chord: one long root note under the fade
      if (b === 6 && step === 0) bassNote("R", steps(32), bar, step, time, "finger");
      return;
    } else {
      line = turn ? BASS.slapTurn : BASS.slap[b % 2];
      style = "slap";
    }
    const n = lineAt(line, step);
    if (n) bassNote(n.note, steps(n.length), bar, step, time, style);
  }

  function keys({ time, bar, step, section, b }) {
    const { type } = section;
    if (type === "outro" && b >= 6) {
      if (b === 6 && step === 0) epChord(harmonyAt(bar, 0), time, steps(30), 0.6);
      return;
    }
    const grid = COMP[type === "intro" || type === "outro" ? "chorus" : type];
    const n = noteAt(grid[b % 2], step);
    if (n) epChord(chordFor(bar, step, n.length), time, steps(n.length) * 0.92, COMP_LEVEL[type]);
    // The solo, an octave above the comping
    if (type === "bridge") {
      const s = lineAt(SOLO[b % SOLO.length], step);
      if (s) ep.triggerAttackRelease(hz(midi(s.note)), steps(s.length) * 0.9, time, 0.82 + 0.15 * hash(bar, step, 3));
    }
  }

  function chops({ time, bar, step, section, b }) {
    const { type } = section;
    if (type === "outro" && b >= 6) return;
    let grid;
    if (type === "verse") grid = section.second || b >= 8 ? CHOPS.busy : CHOPS.light;
    else grid = CHOPS[type === "intro" || type === "outro" ? "chorus" : type];
    const v = hit(grid[b % 2], step);
    if (!v) return;
    const { chord: c, key } = chordFor(bar, step);
    const notes = c.ep.slice(1).map((m) => hz(m + key));
    if (v >= 1) guitar.triggerAttackRelease(notes, 0.05, time, 0.75 + 0.2 * hash(bar, step, 5));
    else guitar.triggerAttackRelease(notes.slice(1), 0.02, time, 0.3);
  }

  function horns({ time, bar, step, section, b }) {
    const { type } = section;
    // Intro fanfare: the hook in full close harmony
    if (type === "intro" && b < 6) {
      const n = lineAt(HOOK[b], step);
      if (n) brassHarmony(midi(n.note) + section.key, harmonyAt(bar, step), time, steps(n.length) * 0.9, 0.65, true);
      return;
    }
    // Outro: the same harmony, under the lead this time
    if (type === "outro") {
      if (b < 6) {
        const n = lineAt(OUTRO_MELODY[b], step);
        if (n) brassHarmony(midi(n.note) + section.key, harmonyAt(bar, step), time, steps(n.length) * 0.9, 0.55, false);
      } else if (b === 6 && step === 0) {
        brassStab(harmonyAt(bar, 0), time, steps(12), 0.6);
      }
      return;
    }
    if (intoChorus(section, b)) {
      if (step === 8) brassSwell(harmonyAt(bar, 8), time, steps(8));
      return;
    }
    // Final chorus: the horns join the singer for the second statement of the hook
    if (section.final && b >= 8 && b < 12) {
      const n = lineAt(CHORUS_MELODY[b], step);
      if (n) brassHarmony(midi(n.note) + section.key, harmonyAt(bar, step), time, steps(n.length) * 0.9, 0.58, false);
      return;
    }
    let grid = null;
    if (type === "intro") grid = BRASS.intro[b - 6];
    else if (type === "chorus" && (section.full || BRASS.chorusLight.includes(b % 8))) grid = BRASS.chorus[b % 8];
    else if (type === "verse" && (section.second || b >= 8)) grid = BRASS.verse[b % 8];
    if (!grid) return;
    const n = noteAt(grid, step);
    if (n) brassStab(chordFor(bar, step, n.length), time, steps(n.length));
  }

  function pads({ time, bar, step, section, b }) {
    const { type } = section;
    const on = type !== "verse" && (type !== "pre" || b >= 4);
    if (!on) return;
    // The run into a chorus, up the scale of the chord that leads there
    if (intoChorus(section, b) && step >= 8) {
      const { chord: c, key } = harmonyAt(bar, 8);
      const note = 72 + ((c.bass + key) % 12) + RUN[step - 8];
      stringRuns.triggerAttackRelease(hz(note), steps(1) * 0.9, time, 0.45 + 0.06 * (step - 8));
      return;
    }
    // Chords: on every change, held until the next one
    const harmony = harmonyAt(bar, step);
    const final = type === "outro" && b >= 6;
    if (step === 0 || (step === 8 && harmony.split && !final)) {
      if (final && b === 7) return;
      const length = final ? steps(30) : steps(harmony.split || intoChorus(section, b) ? 8 : 16) + 0.05;
      const { chord: c, key } = harmony;
      strings.triggerAttackRelease(c.ep.map((m) => hz(m + 12 + key)), length, time, 0.6);
    }
    // The falling chromatic line on top in the fuller choruses
    const line = type === "chorus" && section.full ? STRING_LINE[b] : null;
    const n = line && lineAt(line, step);
    if (n) strings.triggerAttackRelease(hz(midi(n.note) + section.key), steps(n.length), time, 0.7);
  }

  function singer({ time, bar, step, section, b }) {
    const { type } = section;
    let line = null;
    if (type === "verse") line = section.second || b >= 8 ? VERSE_B[b % 8] : VERSE_A[b];
    else if (type === "pre") line = PRE_MELODY[b % 8];
    else if (type === "chorus") line = CHORUS_MELODY[b % 16];
    else if (type === "outro") line = OUTRO_MELODY[b];
    const n = line && lineAt(line, step);
    if (!n) return;
    const level = { verse: 0.8, pre: 0.88, chorus: 1, outro: 0.95 }[type];
    leadNote(midi(n.note) + section.key, time, steps(n.length) * 0.94, level * (0.88 + 0.12 * hash(bar, step, 7)));
  }

  function effects({ time, step, section, b }) {
    if (intoChorus(section, b) && step === 0) swell(time, steps(16));
  }

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;

      // Follow the automation lanes.
      const glide = steps(1);
      stringLevel.gain.rampTo(STRINGS(position), glide, time);
      guitarTone.frequency.rampTo(GUITAR_TONE(position), glide, time);
      lift.frequency.rampTo(LIFT(position), glide, time);
      fader.gain.rampTo(FADE(position), glide, time);
      if (step === 0) epEcho.gain.rampTo(section.type === "bridge" ? 0.2 : 0.05, 0.3, time);
      const levels = LEVELS[section.type];
      const boost = section.final || section.type === "outro" ? FINAL_LIFT : 1;
      bassLevel.gain.rampTo(levels.bass, glide, time);
      leadLevel.gain.rampTo(levels.lead, glide, time);
      brassLevel.gain.rampTo(levels.brass * boost, glide, time);

      // A band's feel: each player sits up to a few milliseconds behind the
      // beat, by a different amount every step (the pads and effects don't).
      // The bass locks with the drums, so the kick still ducks it first.
      const now = { time, bar, step, section, b: section.bar };
      const behind = (ms, salt) => ({ ...now, time: time + (ms / 1000) * hash(bar, step, salt) });
      const rhythm = behind(2, 31);
      drums(rhythm);
      bass(rhythm);
      keys(behind(10, 33));
      chops(behind(8, 34));
      horns(behind(12, 35));
      pads(now);
      singer(behind(12, 36));
      effects(now);
    }),
  );

  return dispose;
}
