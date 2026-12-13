// ─────────────────────────────────────────────────────────────
//  Paper Lanterns: future bass in F major, 150 bpm, half-time.
//
//  Lanterns let go over dark water. A soft piano starts on its own,
//  a beat wakes up underneath, and two drops of pumping supersaw
//  chords carry a "vocal chop" hook up into the sky. The harmony
//  sits between F major and its relative, D minor: the A7 at the end
//  of each phrase pulls toward D minor, then the music lifts a half
//  step to Bb instead. The home chord, Fmaj9, gets its big moment
//  only at the very end.
//
//  Form (bars):
//     0  Intro    piano over water and a dark pad glow; the chords open up
//    16  Verse    half-time beat (kick on 1, clap on 3), 808, chop melody
//    32  Build    chords on 8ths then 16ths, snare roll, riser
//    40  Drop     pumping supersaw stabs, the hook, trap hats, gliding 808
//    56  Verse 2  calmer, but the chords keep pumping; piano counter-melody
//    72  Build 2  like the first, ending in chord stutters
//    80  Drop 2   stuttering chords and a new answer to the hook, a
//                 floating lift (bars 96-99), a quick rebuild, a final run
//   112  Outro    the piano returns, the beat sinks, home on F major
//
//  The piano and the crash cymbal are recordings (see src/lib/samples.js);
//  the rest is the synthesizers future bass is made of.
//
//  Like Gravity Well, one function (the conductor, at the bottom) runs
//  on every 16th note and works everything out from (bar, step,
//  section), so playback can start at any section. Slow changes are
//  automation lanes (see AUTOMATION).
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, noteAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Paper Lanterns",
  description:
    "Future bass in F major with D minor colors, 150 bpm half-time: pumping supersaw chords, a vocal-chop hook, trap hats and a gliding 808.",
  style: "Future bass", // a short label for the song list
  bpm: 150,
  tags: ["uplifting", "dance", "half-time", "opus-5-5-extra"],
  length: 132, // bars, about 3:31
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Verse", start: 16, type: "verse" },
    { name: "Build", start: 32, type: "build" },
    { name: "Drop", start: 40, type: "drop" },
    { name: "Verse 2", start: 56, type: "verse", second: true },
    { name: "Build 2", start: 72, type: "build", second: true },
    { name: "Drop 2", start: 80, type: "drop", second: true },
    { name: "Outro", start: 112, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// Four close supersaw voices per chord (the root an octave above the
// 808 is added as a fifth "body" voice). The 808 plays the root.
const CHORDS = {
  Bb: { root: "Bb1", voices: ["D4", "F4", "A4", "C5"] }, // Bbmaj9
  C: { root: "C2", voices: ["E4", "G4", "C5", "D5"] }, // Cadd9
  Dm: { root: "D2", voices: ["F4", "A4", "C5", "E5"] }, // Dm9
  Gm: { root: "G1", voices: ["F4", "A4", "Bb4", "D5"] }, // Gm9
  A7: { root: "A1", voices: ["E4", "G4", "A4", "C#5"] }, // A7: the pull toward D minor
  F: { root: "F1", voices: ["E4", "G4", "A4", "C5"] }, // Fmaj9: home
};

// One chord per bar, per section type (they repeat if a section is longer).
const PROGRESSIONS = {
  intro: ["Dm", "Dm", "Bb", "Bb", "F", "F", "C", "C", "Dm", "Dm", "Bb", "Bb", "F", "F", "Gm", "A7"],
  verse: ["Dm", "Dm", "Bb", "Bb", "F", "F", "C", "C"],
  build: ["Bb", "C", "Dm", "Gm", "Bb", "C", "A7", "A7"],
  drop: ["Bb", "C", "Dm", "Gm", "Bb", "C", "Dm", "A7"],
  outro: ["Bb", "C", "Dm", "Gm", "Bb", "C", "Dm", "A7", "Bb", "Bb", "C", "C", "Dm", "Dm", "Bb", "C", "F", "F", "F", "F"],
};

function chordAt(bar) {
  const section = sectionAt(info, Math.max(0, Math.min(bar, info.length - 1)));
  const progression = PROGRESSIONS[section.type];
  return progression[section.bar % progression.length];
}
const chordChanged = (bar) => chordAt(bar) !== chordAt(bar - 1);
// How many bars (up to max) the chord at this bar lasts
function chordLength(bar, max) {
  let n = 1;
  while (n < max && chordAt(bar + n) === chordAt(bar)) n++;
  return n;
}

// ── The vocal chop ───────────────────────────────────────────
// Melody lines, one token per 16th note: "-" holds, "." rests.
// A token is a note plus a vowel, e.g. "F5o": a (ah), e (eh), i (ee),
// o (oh), u (oo). A leading ~ glides into the note from the one before.
// Each vowel is three formant frequencies (pitched up, like a sped-up voice).
const VOWELS = {
  a: [1000, 1450, 3000],
  e: [800, 2000, 3100],
  i: [600, 2500, 3400],
  o: [700, 1100, 2800],
  u: [550, 900, 2600],
};

// The hook: a 3+3+2 bounce that falls and then leaps up.
const HOOK = [
  "F5o  .  .  D5a  .  .  C5i  .  D5a  .  F5o  .  .  G5a  -  -", // Bb
  "~F5a -  .  D5o  .  .  C5a  .  A4i  -  -    -  .  .    C5o .", // C
  "F5o  .  .  D5a  .  .  C5i  .  D5a  .  F5o  .  .  A5a  -  -", // Dm
  "~G5a -  -  F5o  .  .  D5a  .  C5i  -  -    -  .  .    .   .", // Gm
];
const HOOK_A7 = "E5a - - C#5o . . A4a - . . . . . . . ."; // the A7 bar that ends a phrase

// Drop 2's new answer: off the beat, flowing 8ths, higher up.
const ANSWER = [
  ".   .  A5o  .  C6a  .  A5a  .  G5i  -  F5a  -  D5o   -  .  .", // Bb
  ".   .  E5o  .  G5a  .  E5a  .  D5i  -  C5a  -  D5o   -  -  -", // C
  ".   .  A5o  .  C6a  .  A5a  .  G5i  -  F5a  -  ~A5o  -  .  .", // Dm
  "G5a -  -    -  E5o  -  -    -  C#5a -  -    -  ~E5i  -  .  .", // A7
];

// The verse line: sparser, lower, starting on beat 2.
const VERSE_CHOP = [
  ".   .  .  .  A4o  .  C5a  .  D5a  -  -  -  .    .  .    .", // Dm
  ".   .  .  .  .    .  .    .  C5i  .  A4a .  F4u  -  -    -", // Dm
  ".   .  .  .  A4o  .  C5a  .  D5a  -  -  -  F5i  -  D5a  -", // Bb
  "C5a -  -  -  .    .  .    .  .    .  .  .  .    .  .    .", // Bb
  ".   .  .  .  A4o  .  C5a  .  E5a  -  -  -  .    .  .    .", // F
  ".   .  .  .  .    .  .    .  D5i  .  C5a .  A4u  -  -    -", // F
  ".   .  .  .  G4o  .  A4a  .  C5a  -  -  -  D5i  -  E5a  -", // C
  "D5a -  -  -  ~C5o -  -    -  .    .  .  .  .    .  .    .", // C
];
// The second time round, the last two bars climb up into the build.
const VERSE_CHOP_B = [
  ...VERSE_CHOP.slice(0, 6),
  "G4o  .  A4a .  C5a  -  -  -  D5i  -  E5a  -  F5o  -  G5a  -", // C
  "~A5a -  -   -  -    -  -  -  .    .  .    .  .    .  .    .", // C
];

const BUILD_CHOP = [
  ...HOOK,
  HOOK[0],
  HOOK[1],
  "E5a . . C#5o . . A4a . C#5o . E5a . . A5i - -", // A7
  "A5o . A5a . G5a . E5i - . . . . . . . .", // A7, then a breath before the drop
];
const DROP_CHOP = [...HOOK, HOOK[0], HOOK[1], HOOK[2], HOOK_A7];
const DROP2_CHOP = [...HOOK, ...ANSWER];
const LIFT_CHOP = [ANSWER[0], ANSWER[1], ANSWER[2], HOOK[3]];
const REBUILD_CHOP = [null, null, null, null, HOOK[0], HOOK[1], HOOK[2], BUILD_CHOP[7]];
const OUTRO_CHOP = [HOOK[0], HOOK[1], HOOK[2], HOOK_A7];
const FAREWELL = "F5o - - - . . . . C5a - - - . . . .";

// ── Piano ────────────────────────────────────────────────────
// The intro melody is the hook slowed down to quarter notes.
const INTRO_PIANO = [
  "F5 - - - D5  - - - C5 - - - D5 - - -", // Dm
  "F5 - - - -   - - - A4 - - - .  . . .",
  "F5 - - - D5  - - - C5 - - - D5 - - -", // Bb
  "G5 - - - -   - - - F5 - - - .  . . .",
  "A5 - - - G5  - - - E5 - - - C5 - - -", // F
  "E5 - - - -   - - - .  . . . C5 - D5 -",
  "E5 - - - D5  - - - C5 - - - G4 - - -", // C
  "C5 - - - -   - - - .  . . . .  . . .",
  "F5 - - - D5  - - - C5 - - - D5 - - -", // Dm
  "F5 - - - -   - - - A4 - - - .  . . .",
  "F5 - - - D5  - - - C5 - - - D5 - - -", // Bb
  "G5 - - - -   - - - F5 - - - .  . . .",
  "A5 - - - G5  - - - E5 - - - C5 - - -", // F
  "E5 - - - -   - - - .  . . . .  . . .",
  "D5 - - - Bb4 - - - D5 - - - G5 - - -", // Gm
  "E5 - - - -   - - - C#5 - - - A4 - - -", // A7
];

// Verse 2's counter-melody, long notes over the verse chords
const PIANO_COUNTER = [
  "A5 - - - - - - - G5 - F5 - E5 - - -", // Dm
  "F5 - - - D5 - - - .  . .  . .  . . .",
  "D5 - - - - - - - C5 - D5 - F5 - - -", // Bb
  "G5 - - - F5 - - - .  . .  . .  . . .",
  "A5 - - - - - - - G5 - A5 - C6 - - -", // F
  "A5 - - - G5 - - - .  . .  . .  . . .",
  "G5 - - - - - - - E5 - D5 - C5 - - -", // C
  "D5 - - - - - - - E5 - -  - G5 - - -",
];

// The outro: the hook once more, then a slow walk home (E rising to F at the end)
const OUTRO_PIANO = [
  "F5  - - - D5 - - - C5 - - - D5 - - -", // Bb
  "F5  - - - D5 - - - C5 - - - A4 - - -", // C
  "F5  - - - D5 - - - C5 - - - D5 - - -", // Dm
  "G5  - - - F5 - - - D5 - - - C5 - - -", // Gm
  "D5  - - - -  - - - F5 - - - A5 - - -", // Bb
  "G5  - - - -  - - - E5 - - - .  . . .", // C
  "F5  - - - E5 - - - D5 - - - A4 - - -", // Dm
  "C#5 - - - -  - - - E5 - - - .  . . .", // A7
  "D5  - - - -  - - - .  . . . .  . . .", // Bb
  "F5  - - - -  - - - D5 - - - C5 - - -", // Bb
  "E5  - - - -  - - - .  . . . .  . . .", // C
  "G5  - - - -  - - - E5 - - - D5 - - -", // C
  "F5  - - - -  - - - .  . . . .  . . .", // Dm
  "A5  - - - -  - - - F5 - - - E5 - - -", // Dm
  "D5  - - - -  - - - .  . . . .  . . .", // Bb
  "C5  - - - -  - - - D5 - - - E5 - - -", // C
  "F5  - - - -  - - - -  - - - -  - - -", // F, home
];

// Which chord note the sparkling arpeggio plays on each 8th note
const ARP_ORDER = [0, 2, 1, 3, 2, 0, 3, 1];

// ── Chord rhythms (one character per 16th) ───────────────────
//   x  stab (held while "-")      o  softer stab      h  soft pad
//   w  pitch-bend swell: the NEXT bar's chord rises an octave into its downbeat
//   s  stutter in 32nds           t  stutter in 16th-note triplets
//   d  dive: the chord bends down an octave
const CHORD_STYLES = {
  x: { velocity: 0.85 },
  o: { velocity: 0.55 },
  h: { velocity: 0.65, attack: 0.3, release: 0.3 },
  w: { velocity: 0.8, swell: -1200 },
  s: { velocity: 0.85, gate: 1 / 2 },
  t: { velocity: 0.85, gate: 2 / 3 },
  d: { velocity: 0.8, dive: -1200 },
};
// (A swell needs a short gap before it, so the old chord has faded
// before the voices drop an octave to start rising.)
const DROP_CHORDS = [
  "x--- ---- x--- --x-", // Bb
  "x--- --x- ---- x---", // C
  "x--- ---- x--- --x-", // Dm
  "x--- ---- x--. w---", // Gm, swelling into Bb
  "x--- ---- x--- --x-", // Bb
  "x--- --x- ---- x---", // C
  "x--- ---- x-x- --x-", // Dm
  "x--- --x. w--- ----", // A7, swelling into Bb
];
const DROP2_CHORDS = [
  "x--- ---- s--- --x-",
  "x--- --x- t--- t---",
  "x--- ---- s--- --x-",
  "x--- ---- s-s. w---",
  "x--- ---- s--- --x-",
  "x--- --x- t--- t---",
  "x-x- --x- s--- s---",
  "x--- --x. w--- ----",
];
const DROP_END = "x--- --x. d--- --.."; // drop 1 dives into verse 2 (and fades before it)
const DROP2_END = "t--- s--. d--- --.."; // drop 2 stutters, then dives into the outro
const BUILD_CHORDS = [
  "x-x- x-x- x-x- x-x-",
  "x-x- x-x- x-x- x-x-",
  "x-x- x-x- x-x- x-x-",
  "x-x- x-x- x-x- x-x-",
  "xxxx xxxx xxxx xxxx",
  "xxxx xxxx xxxx xxxx",
  "xxxx xxxx xxxx xxxx",
  "xxxx xxx. w--- ----",
];
const BUILD2_CHORDS = [...BUILD_CHORDS.slice(0, 6), "s--- s--- s--- s---", "t--- t--. w--- ----"];
const VERSE2_CHORDS = ["x--- ---- x--- --o-", "x--- ---- x--- ----"];
const LIFT_CHORDS = ["h--- ---- ---- ----", "h--- ---- ---- ----", "h--- ---- ---- ----", "h--- --.. w--- ----"];

// ── 808 (one character per 16th) ─────────────────────────────
//   x  root     o  root an octave up     d  dive down an octave
//   g  root, gliding in from the note before     G  octave up, gliding
const DROP_808 = [
  "x--- ---- --x- ----", // Bb
  "g--- ---- --x- --o-", // C  (slides up from Bb)
  "g--- ---- --x- ----", // Dm (slides down from the high C)
  "x--- --x- ---- G---", // Gm (leaps up an octave)
  "g--- ---- --x- ----", // Bb (slides back down)
  "g--- ---- --x- --o-", // C
  "g--- ---- x--- --x-", // Dm
  "x--- --x- ---- ----", // A7
];
const DROP2_808 = [
  "x--- ---- --x- -G--",
  "g--- ---- x--- --o-",
  "g--- --x- ---- x---",
  "x--- ---- x-G- ----",
  "g--- ---- --x- -G--",
  "g--- ---- x--- --o-",
  "g--- --x- --x- x---",
  "x--- --x- ---- ----",
];
const DROP_808_END = "x--- --x- d--- --..";
const VERSE_808 = [
  "x--- ---- ---- ----",
  ".... .... x--- --x-",
  "x--- ---- ---- ----",
  ".... .... x--- ----",
  "x--- ---- ---- ----",
  ".... .... x--- --x-",
  "x--- ---- ---- ----",
  ".... .... x--- -G--",
];
const VERSE2_808 = [
  "x--- ---- --x- ----",
  ".... ..x- x--- --o-",
  "g--- ---- --x- ----",
  ".... ..x- x--- ----",
  "x--- ---- --x- ----",
  ".... ..x- x--- --o-",
  "g--- ---- --x- ----",
  ".... .... x--- -G--",
];
const LIFT_808 = ["x--- ---- ---- ----", "g--- ---- ---- ----", "g--- ---- ---- ----", "g--- ---- ---- ----"];

// ── Drums ────────────────────────────────────────────────────
// Kicks and ghost snares: x = hit, o = soft. The clap + snare is always on beat 3.
const VERSE_KICK = ["x... .... .... ....", "x... .... ..x. ....", "x... .... .... ....", "x... ..x. .... .x.."];
const DROP_KICK = [
  "x... .... .... ....",
  "x... .... ..x. ....",
  "x... .... .... ....",
  "x... .... ..x. .x..",
  "x... .... .... ....",
  "x... .... ..x. ....",
  "x... .... .... ..x.",
  "x... ..x. .... ....",
];
const DROP_GHOSTS = [
  ".... .... .... ....",
  ".... .... .... ..o.",
  ".... .... .... ....",
  ".... .... .... o..o",
  ".... .... .... ....",
  ".... .... .... ..o.",
  ".... .... ...o ....",
  ".... .... .... ....",
];
// Trap hats: x = hit, o = soft, O = open,
//   r = two 32nds, t = 16th-note triplet (3 hits over two steps; leave a "." after it),
//   T = 32nd-note triplet (3 hits in one step), q = four 64ths (a buzz)
const VERSE_HATS = ["x.o. x.o. x.o. x.o.", "x.o. x.o. x.o. t.o.", "x.o. x.oo x.o. x.o.", "x.o. x.o. x.o. t.rr"];
const DROP_HATS = [
  "x.x. x.x. x.x. x.x.",
  "x.x. x.x. x.x. x.rr",
  "x.x. x.x. x.x. x.x.",
  "x.x. x.t. .x.x t.rr",
  "x.x. x.x. x.x. x.x.",
  "x.x. x.x. x.xr x.x.",
  "x.x. x.x. x.x. t.t.",
  "x.x. x.x. rrrr TTTT",
];
const DROP_HATS_B = [
  "x.xx x.x. x.xx x.x.",
  "x.x. x.t. x.x. t.rr",
  "x.xx x.x. x.xx x.x.",
  "x.x. t.t. x.x. TTrr",
  "x.xx x.x. x.xx x.O.",
  "x.x. x.t. x.x. t.rr",
  "x.xx x.x. t.t. t.t.",
  "x.x. x.x. rrrr qqqq",
];
const DROP2_HATS = [
  "x.xo x.xo x.xo x.xo",
  "x.xo x.t. x.xo t.rr",
  "x.xo x.xo x.xr x.xo",
  "x.xo t.t. x.xo TTrr",
  "x.xo x.xo x.xo x.O.",
  "x.xo x.t. x.xo t.rr",
  "x.xo x.xo t.t. t.t.",
  "x.xo x.xo rrrr qqqq",
];
const LIFT_HATS = ["t.t. t.t. t.t. t.t.", "t.t. t.t. t.t. t.t.", "t.t. t.t. t.t. t.t.", "t.t. t.t. rrrr qqqq"];

// Snare roll speed through a build: a hit every n 16ths (0.5 = 32nds)
const BUILD1 = { chords: BUILD_CHORDS, chop: BUILD_CHOP, rolls: [4, 4, 2, 2, 1, 1, 0.5, 0.5], first: 0 };
const BUILD2 = { chords: BUILD2_CHORDS, chop: BUILD_CHOP, rolls: [4, 2, 2, 1, 1, 1, 0.5, 0.5], first: 0 };
// The 4-bar rebuild inside drop 2 plays the last half of a build
const REBUILD = { chords: BUILD2_CHORDS, chop: REBUILD_CHOP, rolls: BUILD1.rolls, first: 4 };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points, read by the conductor on every 16th note.

// Supersaw brightness: muffled pads, opening through each build to about 4 kHz in the
// drops (any higher and the saws turn harsh)
const CHORD_CUTOFF = automation(
  [
    [0, 400], [8, 450], [16, 1300], [31, 2200],
    [32, 1400], [39.5, 3600], [40, 4000], [55.5, 4000],
    [56, 1800], [71, 3000], [72, 1500], [79.5, 3600], [80, 4200],
    [95.9, 4200], [96, 3200], [100, 3400], [103.5, 3600], [104, 4200], [111.5, 4200],
    [112, 3200], [126, 1300], [128, 2200], [132, 500],
  ],
  { exponential: true },
);

// Drums: a muffled heartbeat in the intro, waking up through the verse, sinking in the outro
const DRUM_CUTOFF = automation(
  [
    [0, 1000], [15, 1000], [16, 7000], [31, 15000], [40, 18000],
    [55.9, 18000], [56, 8000], [62, 16000], [80, 18000],
    [112, 18000], [119, 1500], [132, 800],
  ],
  { exponential: true },
);

// The chop is far away at first, then opens up into each drop
const CHOP_CUTOFF = automation(
  [
    [0, 900], [15, 1400], [16, 2200], [31, 3500],
    [32, 1500], [39.5, 4500], [40, 4800], [55.9, 4800],
    [56, 3000], [71, 3800], [72, 1500], [79.5, 4500], [80, 4800], [111.5, 4800],
    [112, 4000], [132, 900],
  ],
  { exponential: true },
);

// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [
    [32, 20], [39.9, 300], [40, 20],
    [72, 20], [79.9, 350], [80, 20],
    [100, 20], [103.9, 300], [104, 20],
  ],
  { exponential: true },
);

// One noise source plays three parts: water (intro, outro), risers, and a downlifter
const FX_LEVEL = automation([
  [0, 0.15], [2, 0.6], [14, 0.6], [15, 0.35], [15.9, 0.6], [16.1, 0], // water, then a whoosh
  [32, 0], [39.5, 0.9], [39.6, 0], // riser
  [55.5, 0], [55.55, 0.5], [57.5, 0], // downlifter after the drop
  [72, 0], [79.5, 1], [79.6, 0], // riser
  [100, 0], [103.5, 0.8], [103.6, 0], // short riser in drop 2
  [112, 0], [114, 0.35], [128, 0.35], [132, 0], // water again
]);
const FX_FREQ = automation(
  [
    [0, 700], [15, 700], [16, 4000], [32, 400], [39.5, 4500],
    [55.5, 4500], [57.5, 300], [72, 400], [79.5, 4500],
    [100, 500], [103.5, 4500], [112, 700],
  ],
  { exponential: true },
);

// Piano level: up front in the intro, where it plays nearly alone
const PIANO_LEVEL = automation([[0, 2.8], [8, 2.8], [12, 1.6], [16, 1]]);

const FADE = automation([[128, 1], [132, 0.04]], { exponential: true });

// ── Small helpers ────────────────────────────────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toNote();
const chordNotes = (name) => [transpose(CHORDS[name].root, 12), ...CHORDS[name].voices];

// A deterministic "random" number in [0, 1) for (a, b, salt): the same bar always plays the same way.
function hash(a, b, salt = 0) {
  let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The character at this step of a grid (spaces ignored)
const cells = new Map();
function cellAt(pattern, step) {
  if (!cells.has(pattern)) cells.set(pattern, pattern.replace(/[\s|]/g, ""));
  return cells.get(pattern)[step % 16];
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["piano", "drums"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { piano: -8, crash: -27 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumFilter ─────────────────────┐
  //   808 ─→ bassDuck (ducks under the kick) ──┤
  //   chords ─→ filter ─→ gate ─→ pump ────────┼→ out ─→ mixHighpass ─→ speakers
  //   chop, piano, effects ────────────────────┘
  // One reverb and one delay, fed by send gains.
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));
  const reverbTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000 }).connect(out));
  const reverb = add(new Tone.Reverb({ decay: 4.5, preDelay: 0.03 }).connect(reverbTone));
  const delay = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.33, wet: 1 }));
  const delayTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500 }));
  delay.chain(delayTone, out);
  const send = (from, to, amount) => from.connect(add(new Tone.Gain(amount)).connect(to));
  send(delayTone, reverb, 0.3);

  // A smooth gain dip that eases back: the sidechain "pump".
  function dip(param, time, depth, recover) {
    param.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    param.linearRampToValueAtTime(depth, time);
    param.linearRampToValueAtTime(depth, time + 0.025);
    param.linearRampToValueAtTime(depth + (1 - depth) * 0.7, time + recover * 0.5);
    param.linearRampToValueAtTime(1, time + recover);
  }

  // ── Drums ───────────────────────────────────────────────────
  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 1000 }).connect(out));
  const bassDuck = add(new Tone.Gain(1).connect(out));

  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045, octaves: 6, volume: -7,
      envelope: { attack: 0.001, decay: 0.38, sustain: 0, release: 0.05 },
    }).connect(drumFilter),
  );
  function kick(time, velocity = 1) {
    kickSynth.triggerAttackRelease("A1", 0.3, time, velocity);
    dip(bassDuck.gain, time, 0.25, 0.16); // the 808 gets out of the kick's way
  }

  // Clap: three quick bursts of band-passed noise, the last one with a tail
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 }).connect(drumFilter));
  const clapFilter = add(new Tone.Filter({ type: "bandpass", frequency: 1200, Q: 0.8 }).connect(clapTone));
  send(clapTone, reverb, 0.25);
  const clapSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" }, volume: -11,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.02 },
    }).connect(clapFilter),
  );
  function clap(time, velocity = 1) {
    [0, 0.012, 0.024].forEach((offset, i) => {
      const decay = i === 2 ? 0.16 : 0.01;
      clapSynth.envelope.decay = decay;
      clapSynth.triggerAttackRelease(decay, time + offset, velocity * (i === 2 ? 1 : 0.7));
    });
  }

  // Snare: noise plus a short tuned body, layered under the clap
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -24 }).connect(drumFilter));
  const snareFilter = add(new Tone.Filter({ type: "highpass", frequency: 400 }).connect(snareTone));
  send(snareTone, reverb, 0.15);
  const snareNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "white" }, volume: -19,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.02 },
    }).connect(snareFilter),
  );
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.015, octaves: 2, volume: -17,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.03 },
    }).connect(drumFilter),
  );
  function snare(time, velocity = 1, pitch = "G3") {
    snareNoise.triggerAttackRelease(0.16, time, velocity);
    snareBody.triggerAttackRelease(pitch, 0.1, time, velocity);
  }
  function backbeat(time, velocity = 1, withSnare = true) {
    clap(time, velocity);
    if (withSnare) snare(time, velocity * 0.8);
  }

  // Hats: white noise through a highpass, short decays (longer for an open hat)
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" }, volume: -28,
      envelope: { attack: 0.001, decay: 0.035, sustain: 0, release: 0.02 },
    }),
  );
  hatSynth.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 8000 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 11000 })), // takes the sizzle off
    drumFilter,
  );
  function hat(time, velocity, decay = 0.035) {
    hatSynth.envelope.decay = decay;
    hatSynth.triggerAttackRelease(decay, time, velocity);
  }
  function hatStep(pattern, step, time, level, bar) {
    const v = level * (0.85 + 0.15 * hash(bar, step, 11));
    const at = (offset, velocity, decay) => hat(time + steps(offset), velocity * v, decay);
    switch (cellAt(pattern, step)) {
      case "x": at(0, 0.8); break;
      case "o": at(0, 0.45); break;
      case "O": at(0, 0.6, 0.22); break;
      case "r": at(0, 0.65); at(0.5, 0.45); break;
      case "t": [0, 2 / 3, 4 / 3].forEach((o, i) => at(o, 0.45 + i * 0.12)); break;
      case "T": [0, 1 / 3, 2 / 3].forEach((o, i) => at(o, 0.4 + i * 0.12)); break;
      case "q": [0, 0.25, 0.5, 0.75].forEach((o, i) => at(o, 0.3 + i * 0.1)); break;
    }
  }

  // Crash: a recorded cymbal
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000 }).connect(out));
  send(crashTone, reverb, 0.35);
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  crashes.chain(add(new Tone.Filter({ type: "highpass", frequency: 400 })), crashTone);
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // ── 808: a sine with a little drive (so it's heard on small speakers) ──
  const sub = add(
    new Tone.Synth({
      oscillator: { type: "sine" }, volume: -8,
      envelope: { attack: 0.004, decay: 0.6, sustain: 0.7, release: 0.12 },
    }),
  );
  sub.chain(
    add(new Tone.Distortion({ distortion: 0.12, oversample: "4x" })),
    add(new Tone.Filter({ type: "lowpass", frequency: 650, rolloff: -24 })),
    add(new Tone.Gain(0.8)),
    bassDuck,
  );
  function bass808(symbol, root, time, length, velocity = 1) {
    const note = transpose(root, symbol === "o" || symbol === "G" ? 12 : 0);
    const d = sub.detune;
    d.cancelAndHoldAtTime(time);
    d.linearRampToValueAtTime(0, time + 0.01);
    if (symbol === "d") d.linearRampToValueAtTime(-1200, time + length);
    sub.portamento = symbol === "g" || symbol === "G" ? 0.07 : 0; // glides only on g / G
    sub.triggerAttackRelease(note, length, time, velocity);
  }

  // ── Supersaw chords: five mono voices (so each can bend its pitch),
  //    through a lowpass, a stutter gate and the sidechain pump ──
  const chordFilter = add(new Tone.Filter({ type: "lowpass", frequency: 400, rolloff: -24 }));
  const chordGate = add(new Tone.Gain(1)); // stutters
  const chordPump = add(new Tone.Gain(1)); // sidechain
  chordFilter.chain(chordGate, chordPump, out);
  send(chordPump, reverb, 0.22);
  const voices = [0, 1, 2, 3, 4].map(() =>
    add(
      new Tone.Synth({
        oscillator: { type: "fatsawtooth", count: 3, spread: 32 }, volume: -12,
        envelope: { attack: 0.006, decay: 0.4, sustain: 0.75, release: 0.2 },
      }).connect(chordFilter),
    ),
  );

  // Play a chord. bend: start this many cents low and rise to pitch (a swell);
  // dive: fall this many cents over the note.
  function chordHit(name, time, length, { velocity = 0.85, attack = 0.006, release = 0.2, bend = 0, dive = 0 } = {}) {
    chordNotes(name).forEach((note, i) => {
      const voice = voices[i];
      const d = voice.detune;
      d.cancelAndHoldAtTime(time);
      d.linearRampToValueAtTime(bend, time + 0.008);
      d.linearRampToValueAtTime(dive, time + length);
      voice.envelope.attack = attack;
      voice.envelope.release = release;
      voice.triggerAttackRelease(note, length, time, velocity * (i === 0 ? 0.7 : 1));
    });
  }
  // A held pad that lasts as long as its chord (up to two bars)
  function padChord(time, bar, { velocity = 0.6, attack = 0.3, release = 0.6 } = {}) {
    const length = steps(16 * chordLength(bar, 2)) - 0.05;
    chordHit(chordAt(bar), time, length, { velocity, attack, release });
  }

  // Heavy pumping: the chords duck on the beat and swell back in.
  const pump = (time, depth) => dip(chordPump.gain, time, depth, 0.34);

  // Chops the chord with fast gain ramps (never jumps, so no clicks).
  function stutter(time, length, rate) {
    const g = chordGate.gain;
    const end = time + length;
    const open = Math.max(0.012, rate * 0.5);
    g.cancelAndHoldAtTime(time);
    for (let i = 0, t = time; t < end - 0.01; i++, t += rate) {
      if (i > 0) g.linearRampToValueAtTime(0.06, t);
      g.linearRampToValueAtTime(1, t + 0.005);
      g.linearRampToValueAtTime(1, t + open);
      g.linearRampToValueAtTime(0.06, t + open + 0.008);
    }
    g.linearRampToValueAtTime(0.06, end);
    g.linearRampToValueAtTime(1, end + 0.008);
  }

  function playChordGrid(grid, time, bar, step, level = 1) {
    const n = noteAt(grid, step);
    if (!n) return;
    const style = CHORD_STYLES[n.symbol];
    const length = steps(n.length);
    const velocity = style.velocity * level;
    if (style.swell) {
      // Rises from an octave below into the next bar's chord, fading in as it goes
      chordHit(chordAt(bar + 1), time, length + 0.02, { velocity, attack: length * 0.9, bend: style.swell });
    } else if (style.dive) {
      chordHit(chordAt(bar), time, length, { velocity, release: 0.3, dive: style.dive });
    } else {
      if (style.gate) stutter(time, length, steps(style.gate));
      const gap = 0.03; // a tiny gap so repeated stabs re-articulate
      chordHit(chordAt(bar), time, Math.max(0.04, length - gap), {
        velocity,
        attack: style.attack ?? 0.006,
        release: style.release ?? 0.2,
      });
    }
  }

  // ── Vocal chop: a sawtooth through three band-pass "formant" filters
  //    (the vowel), with a small scoop up into each note ──
  const chop = add(
    new Tone.Synth({
      oscillator: { type: "sawtooth" }, volume: -7,
      envelope: { attack: 0.004, decay: 0.16, sustain: 0.4, release: 0.09 },
    }),
  );
  const chopIn = add(new Tone.Gain(1));
  const chopSum = add(new Tone.Gain(1));
  const chopFilter = add(new Tone.Filter({ type: "lowpass", frequency: 900 }));
  chop.connect(chopIn);
  const formants = VOWELS.a.map((frequency, i) => {
    const band = add(new Tone.Filter({ type: "bandpass", frequency, Q: [5, 6, 7][i] }));
    chopIn.chain(band, add(new Tone.Gain([1, 0.8, 0.35][i])), chopSum);
    return band;
  });
  chopIn.chain(add(new Tone.Gain(0.12)), chopSum); // a little dry saw for body
  chopSum.chain(chopFilter, out);
  send(chopFilter, delay, 0.22);
  send(chopFilter, reverb, 0.25);

  function chopNote(token, time, length, velocity) {
    const [, glide, note, vowel] = /^(~?)([A-G][#b]?\d)([aeiou]?)$/.exec(token);
    VOWELS[vowel || "a"].forEach((f, i) => {
      formants[i].frequency.cancelAndHoldAtTime(time);
      formants[i].frequency.exponentialRampToValueAtTime(f, time + 0.015);
    });
    const d = chop.detune;
    d.cancelAndHoldAtTime(time);
    if (glide) {
      d.linearRampToValueAtTime(0, time + 0.006);
    } else {
      d.linearRampToValueAtTime(-70, time + 0.006); // start a little flat...
      d.linearRampToValueAtTime(0, time + 0.07); // ...and scoop up to pitch
    }
    chop.portamento = glide ? 0.06 : 0;
    chop.triggerAttackRelease(note, Math.max(0.05, length - 0.015), time, velocity);
  }
  function chopLine(line, time, step, velocity) {
    if (!line) return;
    const n = lineAt(line, step);
    if (n) chopNote(n.note, time, steps(n.length), velocity);
  }

  // ── Piano: played softly, a little darkened ────────────────
  const piano = add(sampler("piano", { release: 0.4, volume: VOLUME.piano }));
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 }));
  const pianoLevel = add(new Tone.Gain(1)); // see PIANO_LEVEL
  piano.chain(pianoTone, pianoLevel, out);
  send(pianoLevel, reverb, 0.45);
  send(pianoLevel, delay, 0.12);

  function pianoLine(line, time, step, velocity) {
    const n = line && lineAt(line, step);
    if (n) piano.triggerAttackRelease(n.note, Math.min(steps(n.length), 0.9), time, velocity);
  }
  // Left hand: root and fifth on the downbeat, a chord tone on beat 3
  function pianoLeftHand(time, step, name, velocity, withBeat3 = true) {
    const root = transpose(CHORDS[name].root, 12);
    if (step === 0) piano.triggerAttackRelease([root, transpose(root, 7)], 1.0, time, velocity);
    if (step === 8 && withBeat3) piano.triggerAttackRelease(CHORDS[name].voices[0], 0.7, time, velocity * 0.8);
  }
  // High sparkles on the 8th notes: lanterns catching the light
  function pianoArp(time, bar, step, velocity) {
    if (step % 2) return;
    const note = transpose(CHORDS[chordAt(bar)].voices[ARP_ORDER[step / 2]], 12);
    piano.triggerAttackRelease(note, 0.18, time, velocity * (0.8 + 0.2 * hash(bar, step, 7)));
  }
  // A few scattered high notes (verse 1)
  function pianoPlinks(time, bar, step) {
    if (!hit("x... ..x. ..x. ....", step) || hash(bar, step, 3) < 0.3) return;
    const v = CHORDS[chordAt(bar)].voices;
    const note = transpose(v[Math.floor(hash(bar, step, 5) * 4)], 12);
    piano.triggerAttackRelease(note, 0.4, time, 0.3 + 0.15 * hash(bar, step, 9));
  }

  // ── Noise effects: water, risers and a downlifter (levels drawn in FX_LEVEL) ──
  const fxFilter = add(new Tone.Filter({ type: "bandpass", frequency: 700, Q: 1.2 }));
  const fxGain = add(new Tone.Gain(0));
  const fx = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" }, volume: -14,
      envelope: { attack: 0.4, decay: 0.1, sustain: 1, release: 0.4 },
    }),
  );
  fx.chain(fxFilter, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 })), fxGain, out);
  send(fxGain, reverb, 0.45);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }; section.bar counts from its start.

  function intro({ time, bar, step, section }) {
    const sb = section.bar;
    const name = chordAt(bar);
    if (sb === 0 && step === 0) fx.triggerAttackRelease(steps(16 * 16), time); // water
    // The piano, alone at first
    pianoLeftHand(time, step, name, sb % 2 === 0 ? 0.5 : 0.38);
    pianoLine(INTRO_PIANO[sb], time, step, 0.5);
    // Supersaw pads under a nearly closed filter: a low glow at first, fuller from bar 8
    if (step === 0 && sb < 14 && (sb === 0 || chordChanged(bar))) {
      padChord(time, bar, { velocity: sb < 8 ? 0.4 : 0.5, attack: 1.2 });
    }
    if (step === 0 && sb === 14) chordHit("Gm", time, steps(13), { velocity: 0.5, attack: 0.6 });
    // The first pitch-bend swell: A7 rises an octave into the verse
    if (step === 0 && sb === 15) {
      chordHit("A7", time, steps(16) + 0.02, { velocity: 0.6, attack: steps(14), bend: -1200 });
    }
    // The hook, far away, and a muffled heartbeat
    if (sb === 12) chopLine(HOOK[0], time, step, 0.5);
    if (sb === 14) chopLine(HOOK[3], time, step, 0.5);
    if (sb >= 12 && hit("x... .... ..o. ....", step)) kick(time, step === 0 ? 0.6 : 0.4);
  }

  function verse({ time, bar, step, section }) {
    const sb = section.bar;
    const pb = sb % 8;
    const second = section.second;
    const name = chordAt(bar);
    const fill = sb === section.bars - 1 && step > 8; // snare fill into the build

    if (sb === 0 && step === 0) crash(time, second ? 0.7 : 0.45);

    // Chords: soft pads in verse 1; half-time stabs that keep pumping in verse 2
    if (second) {
      playChordGrid(VERSE2_CHORDS[pb % 2], time, bar, step, 0.8);
      if (step % 4 === 0) pump(time, step % 8 === 0 ? 0.25 : 0.5);
    } else {
      if (step === 0 && (sb === 0 || chordChanged(bar))) padChord(time, bar, { velocity: 0.6, attack: 0.3, release: 0.4 });
      if (step === 0 || step === 8) pump(time, 0.55);
    }

    // Drums: kick on 1, clap on 3 (plus a snare in verse 2), hats from bar 4
    const k = hit(VERSE_KICK[sb % 4], step);
    if (k && !fill) kick(time, 0.9 * k);
    if (step === 8) backbeat(time, second ? 0.85 : 0.7, second);
    if (fill && [10, 12, 13, 14, 15].includes(step)) snare(time, 0.35 + (step - 8) * 0.08);
    if (fill && step === 15) snare(time + steps(0.5), 0.95);
    if ((second || sb >= 4) && !fill) {
      const hats = !second && sb < 8 ? "o.o. o.o. o.o. o.o." : VERSE_HATS[sb % 4];
      hatStep(hats, step, time, second ? 0.85 : 0.7, bar);
    }

    // 808: joins at bar 4 in verse 1, with more movement in verse 2
    if (second || sb >= 4) {
      const n = noteAt((second ? VERSE2_808 : VERSE_808)[pb], step);
      if (n) bass808(n.symbol, CHORDS[name].root, time, steps(n.length), 0.85);
    }

    // Piano: scattered plinks, then a soft arpeggio; verse 2 adds a counter-melody
    if (!second && sb < 8) pianoPlinks(time, bar, step);
    else if (!second || sb < 8) pianoArp(time, bar, step, 0.3);
    else pianoLine(PIANO_COUNTER[pb], time, step, 0.45);

    chopLine((sb < 8 ? VERSE_CHOP : VERSE_CHOP_B)[pb], time, step, 0.75);
  }

  // A build, bar i of 8 (the rebuild in drop 2 starts at i = 4)
  function buildUp(time, bar, step, i, plan) {
    const progress = (i - plan.first + step / 16) / (8 - plan.first);
    if (i === plan.first && step === 0) fx.triggerAttackRelease(steps((8 - plan.first) * 16 - 8), time); // riser
    playChordGrid(plan.chords[i], time, bar, step, 0.7 + 0.3 * progress);
    chopLine(plan.chop[i], time, step, 0.7 + 0.25 * progress);
    if (i === 7 && step >= 8) return; // a breath before the drop: only the swell rises
    // Kick on every beat, getting stronger, out for the last two bars
    if (i < 6 && step % 4 === 0) {
      kick(time, 0.6 + 0.4 * progress);
      pump(time, 0.45);
    }
    if (i < 4 && step % 2 === 0) hat(time, 0.45);
    // Snare roll that speeds up and rises in pitch
    const every = plan.rolls[i];
    const pitch = transpose("G3", Math.round(progress * 12));
    const velocity = 0.25 + 0.6 * progress;
    if (every < 1) {
      snare(time, velocity, pitch);
      snare(time + steps(0.5), velocity, pitch);
    } else if (step % every === 0) {
      snare(time, velocity, pitch);
    }
  }

  function build({ time, bar, step, section }) {
    buildUp(time, bar, step, section.bar, section.second ? BUILD2 : BUILD1);
  }

  // Drop 2's floating middle: pads, the answer, triplet hats, no kick
  function lift(time, bar, step, lb) {
    if (lb === 0 && step === 0) {
      crash(time, 0.6);
      kick(time, 0.8);
    }
    playChordGrid(LIFT_CHORDS[lb], time, bar, step);
    if (step === 8) clap(time, 0.55);
    hatStep(LIFT_HATS[lb], step, time, 0.55, bar);
    const n = noteAt(LIFT_808[lb], step);
    if (n) bass808(n.symbol, CHORDS[chordAt(bar)].root, time, steps(n.length), 0.7);
    chopLine(LIFT_CHOP[lb], time, step, 0.85);
    pianoArp(time, bar, step, 0.32);
  }

  function drop({ time, bar, step, section }) {
    const sb = section.bar;
    const pb = sb % 8;
    const second = section.second;
    if (second && sb >= 16 && sb < 20) return lift(time, bar, step, sb - 16);
    if (second && sb >= 20 && sb < 24) return buildUp(time, bar, step, sb - 16, REBUILD);

    const root = CHORDS[chordAt(bar)].root;
    const lastBar = sb === section.bars - 1;
    const ending = lastBar && step >= 8; // the dive into the next section

    if (step === 0 && (sb === 0 || sb === 24)) crash(time, 1);
    else if (step === 0 && sb === 8) crash(time, 0.6);

    // Chords, pumping hard on every beat
    const grid = lastBar ? (second ? DROP2_END : DROP_END) : (second ? DROP2_CHORDS : DROP_CHORDS)[pb];
    playChordGrid(grid, time, bar, step);
    if (step % 4 === 0 && !ending) pump(time, step % 8 === 0 ? 0.08 : 0.3);

    // 808
    const n = noteAt(lastBar ? DROP_808_END : (second ? DROP2_808 : DROP_808)[pb], step);
    if (n) bass808(n.symbol, root, time, steps(n.length));

    // Drums: half-time kick and clap + snare, trap hats with rolls
    const k = hit(DROP_KICK[pb], step);
    if (k && !ending) kick(time, k);
    if (step === 8) backbeat(time, 1);
    if (!ending) {
      const ghost = hit(DROP_GHOSTS[pb], step);
      if (ghost) snare(time, ghost * 0.8);
      const hats = second ? DROP2_HATS : sb < 8 ? DROP_HATS : DROP_HATS_B;
      hatStep(hats[pb], step, time, 1, bar);
    }
    if (lastBar && step === 8 && !second) fx.triggerAttackRelease(steps(24), time); // downlifter

    // The hook (and, in drop 2, its new answer)
    chopLine((second ? DROP2_CHOP : DROP_CHOP)[pb], time, step, 0.95);
    // Piano sparkle in the second half of every 16 bars
    if (sb % 16 >= 8) pianoArp(time, bar, step, 0.28);
  }

  function outro({ time, bar, step, section }) {
    const sb = section.bar;
    const name = chordAt(bar);
    const root = CHORDS[name].root;
    if (sb === 0 && step === 0) {
      crash(time, 0.8);
      fx.triggerAttackRelease(steps(20 * 16), time); // water again
    }

    // The piano returns with the hook, then walks home to F
    if (sb < 16) pianoLeftHand(time, step, name, 0.45, sb !== 15);
    pianoLine(OUTRO_PIANO[sb], time, step, 0.5);
    if (sb === 16 && step === 0) {
      ["F2", "C3", "A3", "E4"].forEach((note, i) => piano.triggerAttackRelease(note, 3, time + steps(i / 2), 0.45));
    }

    // Chords: still pumping for 8 bars, then pads, then the last swell home to Fmaj9
    if (sb < 8) {
      playChordGrid("x--- ---- x--- ----", time, bar, step, 0.75);
      if (step === 0 || step === 8) pump(time, 0.45);
    } else if (sb < 15) {
      if (step === 0 && (sb === 8 || chordChanged(bar))) padChord(time, bar, { velocity: 0.6, attack: 0.4 });
    } else if (sb === 15) {
      playChordGrid("h--- --.. w--- ----", time, bar, step, 0.8);
    } else if (sb === 16 && step === 0) {
      chordHit("F", time, steps(60), { velocity: 0.7, attack: 0.08, release: 1.5 });
    }

    // The beat keeps going as it sinks underwater (see DRUM_CUTOFF)
    if (sb < 8) {
      const k = hit(VERSE_KICK[sb % 4], step);
      if (k) kick(time, 0.85 * k);
      if (step === 8) backbeat(time, 0.7);
      hatStep(VERSE_HATS[sb % 4], step, time, 0.7, bar);
    }

    // 808: a root on every bar, then long notes, then one last low F
    if (sb < 8 && step === 0) bass808("x", root, time, steps(16), 0.75);
    if (sb >= 8 && sb < 16 && step === 0 && (sb === 8 || chordChanged(bar))) {
      bass808("x", root, time, steps(16 * chordLength(bar, 2)), 0.6);
    }
    if (sb === 16 && step === 0) bass808("x", "F1", time, steps(40), 0.6);

    // The chop echoes the hook once more, and says goodbye
    if (sb >= 4 && sb < 8) chopLine(OUTRO_CHOP[sb - 4], time, step, 0.55);
    if (sb === 16) chopLine(FAREWELL, time, step, 0.55);
  }

  const PLAY = { intro, verse, build, drop, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let primed = false; // the first step snaps the lanes into place quickly
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;

      // Follow the automation lanes.
      const glide = primed ? steps(1) : 0.005;
      primed = true;
      // Water rises and falls slowly (every 4 bars) in the intro and outro
      const calm = section.type === "intro" || section.type === "outro";
      const waves = calm ? 0.7 + 0.3 * Math.sin((position * Math.PI) / 2) : 1;
      chordFilter.frequency.rampTo(CHORD_CUTOFF(position), glide, time);
      drumFilter.frequency.rampTo(DRUM_CUTOFF(position), glide, time);
      chopFilter.frequency.rampTo(CHOP_CUTOFF(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      fxFilter.frequency.rampTo(FX_FREQ(position), glide, time);
      fxGain.gain.rampTo(FX_LEVEL(position) * waves, glide, time);
      pianoLevel.gain.rampTo(PIANO_LEVEL(position), glide, time);
      out.gain.rampTo(FADE(position), glide, time);

      PLAY[section.type]({ time, bar, step, section });
    }),
  );

  return dispose;
}
