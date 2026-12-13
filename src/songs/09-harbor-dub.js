// ─────────────────────────────────────────────────────────────
//  Harbor Dub: roots dub in B minor, 74 bpm, about five minutes.
//
//  A sunny harbor at dusk: a fat, round, melodic bass rolling under
//  one-drop drums, off-beat guitar chops and an organ "bubble", a
//  melodica singing the tune, and sirens swooping over the water.
//
//  Dub is a way of mixing as much as a groove. The engineer "throws"
//  single hits (a snare, a chop, the end of a melody phrase) into a
//  tape echo by opening its send for a moment, and mutes whole
//  instruments so only bass and drums are left, then brings them back
//  in through the echoes. Here the conductor at the bottom does that
//  on every 16th note: it reads the automation lanes (levels, sends,
//  filters) and opens the echo sends for any hit marked as a throw.
//
//  The drums and the guitar chops are recordings, and a recorded
//  chromatic harmonica (a free reed, like the melodica) plays the tune
//  with the player's own vibrato (see src/lib/samples.js). The bass is a
//  recorded bass guitar over a sine sub. The organ and siren are
//  synthesized.
//
//  Form (bars):
//     0  Intro     echoing chops and organ, a melodica teaser, drums
//                  creep in muffled, a tom roll, and the bass drops in
//     8  Riddim    the full groove; snare throws every four bars
//    24  Melody    the melodica tune, then again in harmony
//    40  Dub       stripped to bass and drums; chops, organ and the tune
//                  fade back in through the echoes
//    56  Melody 2  a new tune over new chords, then the main tune with
//                  a rockers beat (kick on 1 and 3)
//    72  Deep Dub  a sliding half-time bass under muffled drums, bending
//                  echoes, everything rebuilding piece by piece
//    84  Outro     one last pass of the tune, then the band falls away
//                  and the echoes slow down and fade
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Harbor Dub",
  description:
    "Roots dub in B minor with a light swing: one-drop drums, a deep rolling bass, melodica, organ bubble, sirens and echo throws.",
  style: "Roots dub", // a short label for the song list
  bpm: 74,
  tags: ["chill", "bass-heavy", "global", "groovy", "opus-5-5-extra"],
  swing: 0.22,
  length: 92, // bars, about five minutes
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Riddim", start: 8, type: "riddim" },
    { name: "Melody", start: 24, type: "melody" },
    { name: "Dub", start: 40, type: "dub" },
    { name: "Melody 2", start: 56, type: "melody2" },
    { name: "Deep Dub", start: 72, type: "deep" },
    { name: "Outro", start: 84, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// Each chord's voicings: the guitar chop (high and short), and the
// organ's two hands for the bubble (h = upper chord, l = lower chord).
const CHORDS = {
  Bm: { chop: ["F#4", "B4", "D5"], h: ["B3", "D4", "F#4"], l: ["F#3", "B3", "D4"] },
  A: { chop: ["E4", "A4", "C#5"], h: ["A3", "C#4", "E4"], l: ["E3", "A3", "C#4"] },
  G: { chop: ["D4", "G4", "B4"], h: ["G3", "B3", "D4"], l: ["D3", "G3", "B3"] },
  Em: { chop: ["E4", "G4", "B4"], h: ["G3", "B3", "E4"], l: ["E3", "G3", "B3"] },
  "F#": { chop: ["F#4", "A#4", "C#5"], h: ["F#3", "A#3", "C#4"], l: ["C#3", "F#3", "A#3"] },
};
const RIDDIM = ["Bm", "Bm", "G", "A"]; // the main cycle, one chord per bar
const BRIDGE = ["Em", "Em", "Bm", "Bm", "Em", "Em", "G", "F#"]; // Melody 2's new chords

// ── Bass: the star of the song ───────────────────────────────
// Note names, one per 16th note: "-" holds, "." is silence,
// "~" after a note slides into it from the note before.
const BASS_RIDDIM = [
  "B1 - - .  .  .  D2  - F#2 - - .  E2  - D2  -", // Bm
  "B1 - - -  -  .  A1  - B1  - . .  .   . F#1 -", // Bm
  "G1 - - .  .  .  B1  - D2  - - .  B1  - G1  -", // G
  "A1 - - .  .  .  C#2 - E2  - - .  D2  - C#2 -", // A
  "B1 - - .  .  .  D2  - F#2 - - .  E2  - D2  -", // Bm
  "B1 - - -  -  .  A1  - B1  - . .  D2  - E2  -", // Bm
  "G1 - - .  .  .  B1  - D2  - - .  E2  - D2  -", // G
  "A1 - - .  A1 .  C#2 - E2  - F#2 - E2 - C#2 -", // A, walking up to the top
];

// Melody 2's first half, under the new chords
const BASS_BRIDGE = [
  "E1  - - .  .  .  G1  - B1  - - .  A1 - G1  -", // Em
  "E1  - - -  -  .  D2  - E2  - . .  B1 - G1  -", // Em
  "B1  - - .  .  .  D2  - F#2 - - .  E2 - D2  -", // Bm
  "B1  - - -  -  .  A1  - B1  - . .  .  . F#1 -", // Bm
  "E1  - - .  .  .  G1  - B1  - - .  A1 - G1  -", // Em
  "E1  - - .  E1 .  G1  - B1  - . .  E2 - D2  -", // Em
  "G1  - - .  .  .  B1  - D2  - - .  B1 - G1  -", // G
  "F#1 - - .  .  .  A#1 - C#2 - - .  E2 - C#2 -", // F#, pulling home to Bm
];

// Deep Dub: half-time, long notes and slides
const BASS_DEEP = [
  "B1~ - - - - - - - .   . F#1 - B1  - - -", // Bm
  "D2~ - - - - - B1 - -  - .   . .   . A1 -", // Bm
  "G1  - - - - - - - .   . D2  - B1  - - -", // G
  "A1  - - - - - - - E1~ - -   - A1~ - - -", // A, down an octave and back
];

const BASS_PICKUP = ".  . . . . . . . . . . . . . F#1 -"; // the last bar of the intro
const OUTRO_BASS = [
  "B1 - - .  .  .  D2 - F#2 - - .  E2  - D2 -",
  "B1 - - -  -  .  A1 - G1  - - -  F#1 - -  -", // walking down
  "B1 - - -  -  -  -  - -   - - -  -   - -  -", // and home
];

// ── Melodica ─────────────────────────────────────────────────
// Same format as the bass; "*" after a note throws it into the echo.
const MELODY_A = [
  ".   . . . F#4 - A4 - B4  - - - - - - -", // Bm
  "D5  - - - C#5 - B4 - A4  - - - - - . .", // Bm
  ".   . . . G4  - B4 - D5  - - - E5 - D5 -", // G
  "C#5* - - - - - - - .   . . . A4 - B4 -", // A
  "D5  - - - - - E5 - F#5 - - - E5 - D5 -", // Bm
  "E5  - - - D5 - B4 - -   - - - .  . A4 -", // Bm
  "B4  - - - D5 - - - B4  - G4 - - - - -", // G
  "A4  - - - - - B4 - C#5* - - - - - - -", // A, left hanging for the echo
];

// The second tune, over the bridge chords
const MELODY_B = [
  ".   . . . B4  - - - E5  - - - G5  - - -", // Em
  "F#5 - - - E5  - D5 - E5  - - - -   - . .", // Em
  ".   . . . D5  - - - F#5 - - - B5  - - -", // Bm
  "A5  - - - F#5 - E5 - D5* - - - -   - . .", // Bm
  ".   . . . B4  - - - E5  - - - G5  - - -", // Em
  "A5  - - - G5  - F#5 - E5 - - - D5  - E5 -", // Em
  "D5  - - - B4  - - - G4  - - - B4  - D5 -", // G
  "C#5 - - - -   - A#4 - - - C#5 - E5* - - -", // F#
];

// Pieces of the tune floating back in during the dubs
const DUB_LEAD = [
  ".    . . . F#4 - A4 - B4* - - - - - . .",
  ".    . . . .   . .  . .   . . . . . . .",
  ".    . . . G4  - B4 - D5  - - - E5 - D5* -",
  "C#5* - - - -   - -  - .   . . . A4 - B4 -",
];
const DEEP_LEAD = [
  "D5*  - - - - - - - .  . .  . .   . . .",
  ".    . . . . . . . E5 - D5 - B4* - - -",
  ".    . . . G4 - B4 - D5* - - - . . . .",
  "C#5  - - - - - - - A4 - B4 - C#5* - - -",
];
const OUTRO_LEAD = "B4* - - - - - - - - - - - . . . ."; // the last note, thrown

// ── Drums, chops and organ ───────────────────────────────────
// One character per 16th note (spaces are just for reading).
//   kick:   x = hit
//   rim:    x = rimshot, o = ghost rimshot, T = full snare thrown into
//           the echo, S = snare splashed into the spring and the echo
//   hats:   x = closed, o = soft, O = open
//   chop:   x = guitar chop, o = soft upstroke, T = chop thrown into the echo
//   bubble: h = organ right hand (upper chord), l = left hand (lower chord)
const KICK = {
  drop: ".... .... x... ....", // one-drop: nothing on beat 1, everything on 3
  rockers: "x... .... x... ....",
  last: "x... .... .... ....",
};
const RIM = {
  plain: ".... .... x... ....",
  ghost: ".... .... x... ..o.",
  thrown: ".... .... T... ....",
  splash: ".... .... S... ....",
  first: "S... .... .... ....",
  pickup: ".... .... .... T...",
};
const HATS = {
  sparse: "..x. ..x. ..x. ..x.",
  lilt: "x.ox x.o. x.ox x.o.",
  open: "x.ox x.o. x.ox x.O.",
  busy: "x.ox xoxx x.ox xoO.",
};
const CHOP = {
  plain: ".... x... .... x...", // the skank, on beats 2 and 4
  double: ".... x... .... x.o.",
  thrown: ".... x... .... T...",
  doubleThrown: ".... x... .... x.T.",
  last: "T... .... .... ....",
};
const BUBBLE = {
  full: ".hlh .hlh .hlh .hlh",
  light: "..lh ..lh ..lh ..lh",
};

// One-off events: [bar, step, kind]
const SIRENS = [
  [0, 8, "rise"], [6, 0, "wail"], [16, 8, "wail"], [40, 0, "wail"], [46, 8, "rise"],
  [63, 8, "rise"], [72, 0, "fall"], [79, 8, "rise"], [88, 0, "wail"], [90, 0, "fall"],
];
const CRASHES = { 8: 0.5, 24: 0.6, 56: 0.6, 64: 0.7, 84: 0.6, 90: 0.8 }; // bar: velocity

// ── Automation: the dub mix ──────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump. "Dry" is what you hear
// directly; "echo" is how much goes into the tape echo.

// Guitar chops: echo-only in the intro, cut at bar 39 beat 3, and back
// in through the echoes in each dub
const CHOP_DRY = automation([
  [0, 0.3], [6, 0.6], [8, 1],
  [39.5, 1], [39.5, 0], [46, 0], [48, 0.85], [56, 1],
  [72, 1], [72, 0], [78, 0], [80, 0.8], [84, 1],
  [88, 1], [88, 0], [89.9, 0], [89.95, 0.9], // up again just before the last chord
]);
const CHOP_ECHO = automation([
  [0, 0.7], [6, 0.35], [8, 0.1],
  [39.5, 0.1], [39.5, 0], [44, 0], [44, 0.8], [48, 0.4], [52, 0.15], [56, 0.1],
  [72, 0.1], [72, 0], [76, 0], [76, 0.8], [80, 0.35], [84, 0.1],
  [88, 0.1], [88, 0.7],
]);

// Organ bubble: muffled in the intro, gone in the dubs until it swims back
const ORGAN_DRY = automation([
  [0, 0.6], [8, 1],
  [39.5, 1], [39.5, 0], [48, 0], [52, 0.9], [56, 1],
  [72, 1], [72, 0], [80, 0], [82, 0.9], [84, 1],
  [86, 1], [88, 0],
]);
const ORGAN_ECHO = automation([
  [0, 0.2], [8, 0.06],
  [39.5, 0.06], [39.5, 0], [48, 0], [48, 0.5], [52, 0.15], [56, 0.06],
  [72, 0.06], [72, 0], [80, 0], [80, 0.5], [84, 0.06],
  [86, 0.06], [87, 0.5], [88, 0],
]);
const ORGAN_CUTOFF = automation(
  [
    [0, 400], [8, 2600],
    [40, 2600], [48, 600], [54, 2600],
    [72, 2600], [80, 500], [84, 2600],
    [86, 2600], [88, 600],
  ],
  { exponential: true },
);

// Melodica: up front in the melody sections, distant and echoey elsewhere
const LEAD_DRY = automation([
  [0, 0.4], [8, 0.4], [8, 1],
  [40, 1], [40, 0.45], [56, 0.45], [56, 1],
  [72, 1], [72, 0.45], [84, 0.45], [84, 1],
  [88, 1], [88, 0.55],
]);
const LEAD_ECHO = automation([
  [0, 0.6], [8, 0.6], [8, 0.12],
  [40, 0.12], [40, 0.6], [56, 0.6], [56, 0.12],
  [72, 0.12], [72, 0.6], [84, 0.6], [84, 0.12],
  [88, 0.12], [88, 0.6],
]);

// Echo feedback: longer tails in the dubs and at the very end
const ECHO_FEEDBACK = automation([
  [0, 0.55], [8, 0.45],
  [39, 0.45], [40, 0.6], [55, 0.6], [56, 0.45],
  [71, 0.45], [72, 0.64], [83, 0.6], [84, 0.48],
  [88, 0.5], [92, 0.66],
]);

// Echo time, as a multiple of a dotted 8th. Twisting it while echoes are
// ringing bends their pitch, like grabbing the knob on a tape echo.
const ECHO_BEND = automation([
  [45.5, 1], [46, 0.72], [46.75, 0.72], [47.25, 1],
  [77, 1], [77.5, 1.35], [78.25, 1.35], [79, 1],
  [90, 1], [91.5, 1.5],
]);

// Drums: muffled as they creep in, and underwater in the Deep Dub
const DRUM_CUTOFF = automation(
  [
    [0, 1800], [7, 2500], [8, 16000],
    [72, 16000], [72, 800], [76, 800], [80, 4000], [84, 16000],
    [90, 16000], [92, 1500],
  ],
  { exponential: true },
);

// The bass's upper layer: pulled back in the Deep Dub so the sub takes over
const BASS_TONE = automation([[0, 1], [72, 1], [72, 0.55], [80, 0.55], [82, 1]]);

const OUT_LEVEL = automation([[0, 1], [90, 1], [92, 0.03]], { exponential: true });

// ── Little helpers ───────────────────────────────────────────
// A repeatable "random" number in [0, 1) for each (bar, step, salt),
// so humanized velocities are the same every time a bar plays.
function hash(bar, step, salt = 0) {
  let h = Math.imul(bar + 1, 73856093) ^ Math.imul(step + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The character of a grid pattern on this step ("." for no pattern)
const grids = new Map();
function grid(pattern, step) {
  if (!pattern) return ".";
  if (!grids.has(pattern)) grids.set(pattern, pattern.replace(/[\s|]/g, ""));
  return grids.get(pattern)[step % 16] ?? ".";
}

// Is a note marked "*" (thrown) sounding on this step of a melody line?
function isThrown(line, step) {
  for (let i = step; i >= 0; i--) {
    const n = lineAt(line, i);
    if (n) return i + n.length > step && n.note.endsWith("*");
  }
  return false;
}

// Harmony a sixth below the tune, staying in B minor
const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const B_MINOR = [11, 1, 2, 4, 6, 7, 9]; // B C# D E F# G A, as pitch classes
const midiOf = (note) => {
  const [, name, octave] = note.match(/^([A-G]#?)(\d)$/);
  return NAMES.indexOf(name) + (Number(octave) + 1) * 12;
};
const noteOf = (midi) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);
function sixthBelow(note) {
  const midi = midiOf(note);
  const i = B_MINOR.indexOf(midi % 12);
  if (i < 0) return null;
  const third = (B_MINOR[(i + 2) % 7] - B_MINOR[i] + 12) % 12;
  return noteOf(midi + third - 12);
}

// ── Arrangement: what each instrument plays in a bar ─────────
// Everything is worked out from the section and bar, so the song plays
// right wherever you start it.
function arrange(section, bar) {
  const b = section.bar; // bar within the section
  const bridge = section.type === "melody2" && b < 8;
  const p = {
    chord: bridge ? BRIDGE[b] : RIDDIM[bar % 4],
    kick: KICK.drop,
    rim: RIM.plain,
    hats: HATS.lilt,
    bass: BASS_RIDDIM[bar % 8],
    chop: CHOP.plain,
    bubble: BUBBLE.full,
    lead: null,
    harmony: false,
    fill: null, // a roll on the last beat: "toms" or "snare"
  };

  switch (section.type) {
    case "intro":
      // Chops and organ through the echo, a teaser of the tune, then the
      // drums creep in and a tom roll drops the bass in at bar 8
      p.kick = b >= 4 ? KICK.drop : null;
      p.rim = b === 0 ? RIM.first : b === 3 ? RIM.pickup : b >= 4 ? RIM.plain : null;
      p.hats = b >= 6 ? HATS.sparse : null;
      p.bass = b === 7 ? BASS_PICKUP : null;
      p.bubble = BUBBLE.light;
      p.lead = b === 2 || b === 3 ? MELODY_A[b - 2] : null;
      p.fill = b === 7 ? "toms" : null;
      break;

    case "riddim":
      // The full groove; the second half gets open hats and double chops
      p.rim = b % 4 === 3 ? RIM.thrown : b >= 8 ? RIM.ghost : RIM.plain;
      p.hats = b < 8 ? HATS.lilt : HATS.open;
      if (b % 8 === 5) p.chop = b >= 8 ? CHOP.doubleThrown : CHOP.thrown;
      else p.chop = b >= 8 ? CHOP.double : CHOP.plain;
      p.fill = b === 7 ? "snare" : b === 15 ? "toms" : null;
      break;

    case "melody":
      // The tune, then again with a harmony. The last bar cuts everything
      // but bass and drums on beat 3 with a big splash.
      p.lead = MELODY_A[b % 8];
      p.harmony = b >= 8;
      p.rim = b === 15 ? RIM.splash : b % 8 === 3 ? RIM.thrown : RIM.ghost;
      p.hats = b < 8 ? HATS.lilt : HATS.open;
      p.chop = b === 15 ? CHOP.thrown : b >= 8 ? CHOP.double : CHOP.plain;
      p.fill = b === 7 ? "toms" : null;
      break;

    case "dub":
      // Bass and drums alone, snare throws every other bar. The chops come
      // back as echoes only (bar 44), the organ swims in (48), and pieces
      // of the tune float past (52).
      p.hats = b < 4 ? null : b < 8 ? HATS.sparse : HATS.lilt;
      p.rim = b === 0 || b === 8 ? RIM.splash : b % 2 === 1 ? RIM.thrown : RIM.plain;
      p.chop = b < 4 ? null : b >= 8 && b % 4 === 3 ? CHOP.thrown : CHOP.plain;
      p.bubble = b < 8 ? null : b < 12 ? BUBBLE.light : BUBBLE.full;
      p.lead = b >= 12 ? DUB_LEAD[b - 12] : null;
      p.fill = b === 7 ? "snare" : b === 15 ? "toms" : null;
      break;

    case "melody2":
      // A new tune over new chords, then the main tune in harmony over a
      // rockers beat
      p.lead = bridge ? MELODY_B[b] : MELODY_A[b % 8];
      p.harmony = !bridge;
      p.bass = bridge ? BASS_BRIDGE[b] : BASS_RIDDIM[bar % 8];
      p.kick = bridge ? KICK.drop : KICK.rockers;
      p.hats = bridge ? HATS.busy : HATS.open;
      p.rim = b % 4 === 3 ? RIM.thrown : RIM.ghost;
      p.chop = bridge ? CHOP.plain : b % 8 === 5 ? CHOP.doubleThrown : CHOP.double;
      p.fill = b === 7 ? "toms" : b === 15 ? "snare" : null;
      break;

    case "deep":
      // The sliding half-time bass under underwater drums; chops return as
      // echoes (76), the riddim bass and organ come back (80)
      p.bass = b < 8 ? BASS_DEEP[b % 4] : BASS_RIDDIM[bar % 8];
      p.hats = b < 4 ? null : b < 8 ? HATS.sparse : HATS.lilt;
      p.rim = b === 0 ? RIM.splash : b % 2 === 1 ? RIM.thrown : RIM.plain;
      p.chop = b < 4 ? null : CHOP.plain;
      p.bubble = b < 8 ? null : BUBBLE.full;
      p.lead = b >= 8 ? DEEP_LEAD[b - 8] : null;
      p.fill = b === 11 ? "toms" : null;
      break;

    case "outro":
      // One last pass of the tune (84), then the band falls away: just
      // kick, snare throws and the bass walking home (88), one last hit
      // that rings out (90), and nothing but echoes (91)
      p.lead = b < 6 ? MELODY_A[bar % 8] : b === 6 ? OUTRO_LEAD : null;
      p.harmony = b < 4;
      p.bass = b < 4 ? BASS_RIDDIM[bar % 8] : (OUTRO_BASS[b - 4] ?? null);
      p.kick = b < 6 ? KICK.drop : b === 6 ? KICK.last : null;
      p.rim = b < 3 ? RIM.ghost : b < 6 ? RIM.thrown : b === 6 ? RIM.first : null;
      p.hats = b < 4 ? HATS.lilt : null;
      p.chop = b < 6 ? CHOP.plain : b === 6 ? CHOP.last : null;
      p.bubble = b < 4 ? BUBBLE.full : null;
      if (b >= 6) p.chord = "Bm"; // the last hit lands home, with the bass
      break;
  }
  return p;
}

// Whether the bass note starting on this step (16 and up: in the next bar)
// slides in. The note before it then has to ring right up to it, because
// portamento only glides from a note that is still sounding.
function slidesIn(bar, step) {
  const next = bar + Math.floor(step / 16);
  if (next >= info.length) return false;
  const bass = arrange(sectionAt(info, next), next).bass;
  return Boolean(bass && lineAt(bass, step % 16)?.note.endsWith("~"));
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "guitar-acoustic", "harmonica", "bass-electric"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// rim, toms and crash are set against the rest of their kit.
const VOLUME = { kick: 1, snare: -8.5, rim: 0, toms: 0, hats: -23, crash: 0, chops: -16.5, melodica: 1.5, bass: -8.5 };

export function createSong() {
  const { add, dispose } = collector();
  const gainTo = (destination, value = 0) => add(new Tone.Gain(value).connect(destination));

  // ── Mixing desk ─────────────────────────────────────────────
  //   drums ─→ drumBus ─→ drumFilter ─┐
  //   bass ─→ bassBus (ducks) ────────┤
  //   chops, organ, melodica, siren ──┼→ out ─→ speakers
  //   echo and spring returns ────────┘
  // Each instrument also has its own sends into the echo and the spring.
  const out = add(new Tone.Gain(1));
  out.chain(add(new Tone.Filter(28, "highpass")), Tone.getDestination()); // clears inaudible rumble

  // Tape echo: a dotted-8th delay whose repeats get darker and thinner
  // each time round, because the filters sit inside the feedback loop.
  const echoIn = add(new Tone.Gain(1));
  const echoDelay = add(new Tone.Delay({ delayTime: 0.6, maxDelay: 2 }));
  const echoLow = add(new Tone.Filter({ type: "highpass", frequency: 320, Q: 0.5 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2700, Q: 0.5 }));
  const echoFeedback = add(new Tone.Gain(0.5));
  echoIn.chain(echoDelay, echoLow, echoTone, echoFeedback, echoDelay);
  echoTone.connect(gainTo(out, 0.8));

  // Spring-ish reverb: a short comb filter (a delay fed back on itself)
  // adds the metallic "boing" before a short, band-limited reverb.
  const springIn = add(new Tone.Gain(1));
  const coil = add(new Tone.Gain(1));
  springIn.chain(add(new Tone.Filter(300, "highpass")), coil);
  coil.chain(add(new Tone.Delay(0.019, 0.05)), add(new Tone.Gain(0.45)), coil);
  coil.chain(
    add(new Tone.Reverb({ decay: 2.3, preDelay: 0.01, wet: 1 })),
    add(new Tone.Filter(4200, "lowpass")),
    gainTo(out, 0.75),
  );
  echoTone.connect(gainTo(springIn, 0.2)); // echoes splash into the spring too

  // A mixer channel: a dry fader to the speakers, an echo send and a spring
  // send. The conductor moves the dry and echo faders on every 16th note.
  function channel({ dry = 0, echo = 0, spring = 0 }) {
    const strip = { input: add(new Tone.Gain(1)), dry: gainTo(out, dry), echo: gainTo(echoIn, echo) };
    strip.input.fan(strip.dry, strip.echo, gainTo(springIn, spring));
    return strip;
  }

  // ── Drums ───────────────────────────────────────────────────
  const drumBus = add(new Tone.Gain(1));
  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -24 }));
  drumBus.chain(drumFilter, out);

  // Snare, rimshot and toms share a channel with echo and spring sends
  const snareOut = add(new Tone.Gain(1).connect(drumBus));
  const drumEcho = gainTo(echoIn); // opened for throws
  const drumSpring = gainTo(springIn, 0.12); // opened for splashes
  snareOut.connect(drumEcho);
  snareOut.connect(drumSpring);

  // The recorded kit
  const kick1 = add(kit("drums", { volume: VOLUME.kick }).connect(drumBus));
  const shells = add(kit("drums", { volume: VOLUME.snare, levels: { rim: VOLUME.rim, tom: VOLUME.toms, tomLow: VOLUME.toms } }));
  shells.connect(snareOut);

  // Hats and crash, kept out of the harsh range by a lowpass
  const cymbals = add(kit("drums", { volume: VOLUME.hats, levels: { crash: VOLUME.crash } }));
  cymbals.chain(add(new Tone.Filter(400, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 })), drumBus);

  // ── Bass: a sine sub plus a warm triangle layer with gentle drive ──
  const bassBus = add(new Tone.Gain(1).connect(out));

  // Dips just before each kick and eases back, so they don't pile up.
  function duck(time, depth = 0.5) {
    const g = bassBus.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.012));
    g.linearRampToValueAtTime(depth, time);
    g.linearRampToValueAtTime(depth, time + 0.05);
    g.linearRampToValueAtTime(1, time + 0.32);
  }

  const bassSub = add(
    new Tone.Synth({
      oscillator: { type: "sine" }, volume: -13.5,
      envelope: { attack: 0.01, decay: 0.4, sustain: 0.85, release: 0.12 },
    }).connect(bassBus),
  );
  // The bass guitar: a recording, rolled off the way a dub bass is (tone
  // knob down, no click of the string), over the sine above. The sub has the
  // weight; the guitar is what small speakers hear.
  const bassToneLevel = add(new Tone.Gain(1).connect(bassBus));
  const bassTone = add(sampler("bass-electric", { release: 0.1, volume: VOLUME.bass }));
  bassTone.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 70, rolloff: -12 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 1100, rolloff: -24 })),
    bassToneLevel,
  );

  // ── Guitar chops: short, muted strums ───────────────────────
  const skank = add(sampler("guitar-acoustic", { release: 0.04, volume: VOLUME.chops }));
  const chops = channel({ spring: 0.25 });
  skank.chain(
    add(new Tone.Filter(450, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 3000, Q: 1.5 })),
    chops.input,
  );

  // ── Organ bubble: drawbar-style partials, played staccato ──
  const organSynth = add(
    new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "custom", partials: [1, 0.5, 0.3, 0.2, 0, 0.12, 0, 0.06] },
      envelope: { attack: 0.004, decay: 0.12, sustain: 0.4, release: 0.04 },
      volume: -23,
    }),
  );
  organSynth.maxPolyphony = 8;
  const organFilter = add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 }));
  const organ = channel({ spring: 0.1 });
  organSynth.chain(organFilter, organ.input);

  // ── Melodica: a chromatic harmonica, another free reed. The recording
  // carries its own breath and vibrato, so it only gets the dub's dark tone.
  const lead = add(sampler("harmonica", { attack: 0.02, release: 0.12, volume: VOLUME.melodica }));
  const melody = channel({ spring: 0.3 });
  lead.chain(
    add(new Tone.Filter(260, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 2800, Q: 0.7 })),
    melody.input,
  );

  // ── Dub siren: a triangle whose pitch swoops, drenched in echo ──
  const siren = add(
    new Tone.Synth({
      oscillator: { type: "triangle" }, volume: -20,
      envelope: { attack: 0.03, decay: 0.01, sustain: 1, release: 0.3 },
    }),
  );
  siren.chain(add(new Tone.Filter(2600, "lowpass")), channel({ dry: 0.45, echo: 0.75, spring: 0.3 }).input);

  // ── Playing the instruments ─────────────────────────────────
  const kick = (time, velocity = 1) => {
    kick1.play("kick", time, velocity);
    duck(time);
  };
  const rim = (time, velocity) => shells.play("rim", time, velocity);
  const snare = (time, velocity) => shells.play("snare", time, velocity);
  const hat = (time, velocity, open = false) => cymbals.play(open ? "hatOpen" : "hat", time, velocity);
  const crash = (time, velocity) => cymbals.play("crash", time, velocity);

  function fill(time, kind) {
    if (kind === "toms") {
      // A triplet roll down the toms across the last beat: E D B on the
      // rack tom, A F# E on the floor tom
      [["tom", 5], ["tom", 3], ["tom", 0], ["tomLow", 5], ["tomLow", 2], ["tomLow", 0]].forEach(([drum, semitones], i) =>
        shells.play(drum, time + steps((i * 2) / 3), 0.55 + i * 0.08, { rate: 2 ** (semitones / 12) }),
      );
    } else {
      // A snare roll that speeds up into 32nds and gets louder
      [0, 1, 2, 2.5, 3, 3.5].forEach((s, i) => snare(time + steps(s), 0.3 + i * 0.12));
    }
  }

  // `held`: the next note slides in from this one, so it rings right up to it
  // A note marked "~" slides in from the note before it: the sub glides, and
  // the string is plucked at the old pitch and bent to the new one.
  let lastBass = null;
  function bassNote(note, length, time, held = false) {
    const slide = note.endsWith("~");
    const name = note.replace("~", "");
    const glide = slide ? steps(1.5) : 0;
    bassSub.portamento = glide;
    const duration = steps(length) * (slide || held ? 1 : 0.92);
    bassSub.triggerAttackRelease(name, duration, time);
    const midi = Tone.Frequency(name).toMidi();
    const from = slide && lastBass !== null ? (lastBass - midi) * 100 : 0;
    const bend = from ? [[0, from], [glide, 0]] : undefined;
    bassTone.triggerAttackRelease(name, duration, time, 0.9, { bend });
    lastBass = midi;
  }

  // A downstroke strums low to high; an upstroke hits the top two strings
  function chop(time, chord, velocity, up = false) {
    const notes = up ? [...CHORDS[chord].chop].reverse().slice(0, 2) : CHORDS[chord].chop;
    notes.forEach((note, i) => skank.triggerAttackRelease(note, 0.06, time + i * 0.007, velocity));
  }

  const bubble = (time, notes, velocity) => organSynth.triggerAttackRelease(notes, steps(0.45), time, velocity);

  function melodica(note, length, time, harmony) {
    const name = note.replace("*", "");
    const duration = Math.max(0.08, steps(length) - 0.035);
    lead.triggerAttackRelease(name, duration, time, 0.8);
    const below = harmony && sixthBelow(name);
    if (below) lead.triggerAttackRelease(below, duration, time, 0.45);
  }

  function sirenSwoop(time, kind) {
    const f = siren.frequency;
    f.cancelAndHoldAtTime(time);
    if (kind === "rise") {
      // One long "whoop" up
      siren.triggerAttack(330, time, 0.7);
      f.exponentialRampToValueAtTime(1250, time + steps(6));
      siren.triggerRelease(time + steps(6));
    } else if (kind === "fall") {
      // A slow dive down over a bar
      siren.triggerAttack(1300, time, 0.6);
      f.exponentialRampToValueAtTime(150, time + steps(16));
      siren.triggerRelease(time + steps(15));
    } else {
      // "wail": eight quick up-swoops, the classic dub siren
      const period = steps(2);
      siren.triggerAttack(420, time, 0.55);
      for (let i = 0; i < 8; i++) {
        const t = time + i * period;
        f.exponentialRampToValueAtTime(1150, t + period * 0.8);
        f.exponentialRampToValueAtTime(420, t + period);
      }
      siren.triggerRelease(time + 8 * period);
    }
  }

  // Plays one 16th note of a bar's parts. Returns which hits were thrown,
  // so the conductor can open the right echo sends.
  function play(time, bar, step, p) {
    const thrown = { drum: false, splash: false, chop: false, lead: false };
    const vary = (salt, amount) => 1 - amount + 2 * amount * hash(bar, step, salt);
    const filling = p.fill && step >= 12; // the roll takes over the last beat

    // Drums
    if (grid(p.kick, step) === "x") kick(time);
    if (!filling) {
      const r = grid(p.rim, step);
      if (r === "x") rim(time, 0.9 * vary(1, 0.08));
      if (r === "o") rim(time, 0.4);
      if (r === "T" || r === "S") {
        snare(time, 0.95);
        thrown.drum = true;
        thrown.splash = r === "S";
      }
      const h = grid(p.hats, step);
      if (h === "x") hat(time, 0.7 * vary(2, 0.12));
      if (h === "o") hat(time, 0.35 * vary(2, 0.15));
      if (h === "O") hat(time, 0.55, true);
    }
    if (p.fill && step === 12) fill(time, p.fill);
    if (p.fill && step === 15) thrown.drum = true; // the end of every roll echoes

    // Bass
    const b = p.bass && lineAt(p.bass, step);
    if (b) bassNote(b.note, b.length, time, slidesIn(bar, step + b.length));

    // Guitar chops and organ bubble
    const c = grid(p.chop, step);
    if (c === "x" || c === "T") chop(time, p.chord, 0.9 * vary(3, 0.08));
    if (c === "o") chop(time, p.chord, 0.5, true);
    thrown.chop = c === "T";
    const o = grid(p.bubble, step);
    if (o === "h" || o === "l") bubble(time, CHORDS[p.chord][o], (o === "l" ? 0.75 : 0.6) * vary(4, 0.1));

    // Melodica
    if (p.lead) {
      const n = lineAt(p.lead, step);
      if (n) melodica(n.note, n.length, time, p.harmony);
      thrown.lead = isThrown(p.lead, step);
    }
    return thrown;
  }

  // ── Moving the faders ───────────────────────────────────────
  // Only sends a new value when it changes. (After a jump everything
  // starts fresh, so the first step sets every fader.)
  const sent = new Map();
  function setParam(param, value, start, glide) {
    if (Math.abs(sent.get(param) - value) < 1e-4) return;
    sent.set(param, value);
    param.rampTo(value, glide, Math.max(0, start));
  }
  const level = (param, value, time) => setParam(param, value, time, 0.03);
  const sweep = (param, value, time) => setParam(param, value, time, 0.05);
  // Sends open just before the hit, so its attack goes into the echo
  const send = (param, value, time) => setParam(param, value, time - 0.012, 0.012);

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;

      // Follow the automation lanes
      level(out.gain, OUT_LEVEL(position), time);
      level(chops.dry.gain, CHOP_DRY(position), time);
      level(organ.dry.gain, ORGAN_DRY(position), time);
      level(melody.dry.gain, LEAD_DRY(position), time);
      level(bassToneLevel.gain, BASS_TONE(position), time);
      level(echoFeedback.gain, ECHO_FEEDBACK(position), time);
      sweep(drumFilter.frequency, DRUM_CUTOFF(position), time);
      sweep(organFilter.frequency, ORGAN_CUTOFF(position), time);
      const echoTime = Math.min(1.9, steps(3) * ECHO_BEND(position)); // follows the tempo slider
      setParam(echoDelay.delayTime, echoTime, time, steps(1));

      // Play this 16th note
      const thrown = play(time, bar, step, arrange(section, bar));

      // One-off events
      const swoop = SIRENS.find(([b, s]) => b === bar && s === step);
      if (swoop) sirenSwoop(time, swoop[2]);
      if (step === 0 && CRASHES[bar]) crash(time, CRASHES[bar]);

      // The dub mix: open the echo sends for thrown hits, otherwise follow the lanes
      send(drumEcho.gain, thrown.drum ? 0.9 : 0, time);
      send(drumSpring.gain, thrown.splash ? 1 : 0.12, time);
      send(chops.echo.gain, thrown.chop ? 1 : CHOP_ECHO(position), time);
      send(melody.echo.gain, thrown.lead ? 0.9 : LEAD_ECHO(position), time);
      send(organ.echo.gain, ORGAN_ECHO(position), time);
    }),
  );

  return dispose;
}
