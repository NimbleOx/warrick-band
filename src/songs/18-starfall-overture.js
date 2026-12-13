// ─────────────────────────────────────────────────────────────
//  Starfall Overture: an orchestral, cinematic overture that starts
//  in C minor and climbs to E flat major.
//
//  A falling star over an ancient city: mystery, then courage, then
//  triumph. The orchestra is recorded (src/lib/samples.js): a string
//  section (a driving spiccato ostinato, slow legato pads and a soaring
//  violin line), double basses and cellos, horns, trombones, trumpets
//  for the stabs (and the bark of a loud horn), a harp, a glockenspiel
//  for the celesta, timpani, a concert bass drum for the big drums, a
//  snare for rolls and clash cymbals (played backwards for the swells).
//  The choir is still synthesized, a saw pad sung through three formant
//  filters ("ah"), and so is the falling star's whoosh (noise).
//
//  The heroic theme (THEME_MAJOR) leaps up a fourth and climbs in a
//  3+3+2 rhythm, the same rhythm the ostinato accents, then falls back
//  like the star. It is hinted in C minor from the start, fought over
//  in the Storm, and only sung in full, in E flat, in the Triumph.
//
//  Form (104 bars at 92 bpm, about 4:31):
//    Prologue   0  the star falls (a celesta glissando and a falling
//                  whoosh); slow strings and harp; the theme's first
//                  notes on the celesta (bar 4) and the violins (bar 8);
//                  a timpani roll and a cymbal swell
//    Rising    16  the spiccato ostinato and a distant drum heartbeat;
//                  horns take up the theme in C minor (bar 24), then
//                  rolls and a trombone swell (bar 32)
//    Storm     36  full drums and brass: the minor theme on horns and
//                  trombones; the fury (bar 44): rushing violins, brass
//                  stabs, the choir enters; the turn towards E flat
//                  (bar 52); a violin run, rolls and one breath
//    Triumph   60  the theme in full in E flat with choir and brass; the
//                  "courage" phrase (bar 68); the final statement with
//                  horns in harmony (bar 76); a broad cadence (bar 84)
//                  onto a ringing E flat chord
//    Coda      88  quiet again: the star falls once more, the theme's
//                  first notes, a distant horn call, the theme's last
//                  notes, then a final swell (bar 100) and hit (bar 102)
//
//  Like Gravity Well, one conductor function runs on every 16th note
//  (at the bottom) and works everything out from (bar, step, section),
//  so the song plays right from the first bar of any section. Slow
//  changes (filters opening, the choir fading in, the final swell) are
//  drawn as automation lanes.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Starfall Overture",
  description:
    "Orchestral and cinematic, C minor rising to E flat major: spiccato strings, horns, timpani, a choir and a heroic theme.",
  style: "Orchestral", // a short label for the song list
  bpm: 92,
  tags: ["uplifting", "epic", "cinematic", "opus-5-5-extra"],
  length: 104, // bars, about 4:31
  // chords: one entry per bar ("Fm>G" = Fm for two beats, then G).
  sections: [
    {
      name: "Prologue", start: 0, type: "prologue",
      chords: ["Cm", "Cm", "Ab/C", "Ab/C", "Cm", "G/B", "Ab", "Gsus>G",
               "Cm", "G/B", "Ab", "Fm>G", "Cm", "Ab", "Fm", "Gsus>G"],
    },
    {
      name: "Rising", start: 16, type: "rising",
      chords: ["Cm", "Cm", "Ab", "Ab", "Fm", "Fm", "Gsus", "G",
               "Cm", "G", "Ab", "Fm>G", "Cm", "G", "Ab", "Fm>G",
               "Ab", "Fm", "Gsus", "G"],
    },
    {
      name: "Storm", start: 36, type: "storm",
      chords: ["Cm", "G", "Ab", "Fm>G", "Cm", "Fm", "Ab>G", "Cm", // the theme in minor
               "Cm", "Db", "Cm", "Db", "Fm", "Db", "G", "G",      // the fury
               "Ab", "Ab", "Bb", "Bb", "Cm", "Ab", "Bbsus", "Bb"], // the turn towards E flat
    },
    {
      name: "Triumph", start: 60, type: "triumph",
      chords: ["Eb", "Bb/D", "Cm", "Ab", "Eb/G", "Ab", "Fm7>Bb7", "Eb", // the theme
               "Ab", "Bb", "Gm", "Cm", "Ab", "Db", "Bbsus", "Bb",       // courage
               "Eb", "Bb/D", "Cm", "Ab", "Eb/G", "Ab", "Fm7>Bb7", "Eb", // the final statement
               "Ab", "Cb>Db", "Eb", "Eb"],                              // the cadence
    },
    {
      name: "Coda", start: 88, type: "coda",
      chords: ["Eb", "Bb/D", "Cm", "Ab", "Cm", "Ab", "Eb/G", "Ab",
               "Fm7", "Bb7", "Eb", "Eb", "Ab/Bb", "Bb", "Eb", "Eb"],
    },
  ],
};

// The recordings the orchestra plays; the player loads them before the song starts.
export const load = () =>
  Promise.all(
    ["strings", "strings-spiccato", "contrabass", "horn", "trombone", "trumpet", "glockenspiel", "harp", "timpani", "orchestral-percussion"].map(loadSamples),
  );

// ── Harmony ──────────────────────────────────────────────────
// pad: the voicing. Strings play the lower four notes, the choir the upper three.
// root: the chord's root, for the trombones' open fifths, the ostinato
// and the timpani. bass: the low strings' note (differs for inversions).
const CHORDS = {
  Cm: { root: "C", bass: "C", pad: ["G3", "C4", "Eb4", "G4", "C5"] },
  "Ab/C": { root: "Ab", bass: "C", pad: ["Ab3", "C4", "Eb4", "Ab4", "C5"] },
  Ab: { root: "Ab", bass: "Ab", pad: ["Ab3", "C4", "Eb4", "Ab4", "C5"] },
  "G/B": { root: "G", bass: "B", pad: ["G3", "B3", "D4", "G4", "B4"] },
  G: { root: "G", bass: "G", pad: ["G3", "B3", "D4", "G4", "B4"] },
  Gsus: { root: "G", bass: "G", pad: ["G3", "C4", "D4", "G4", "C5"] },
  Gm: { root: "G", bass: "G", pad: ["G3", "Bb3", "D4", "G4", "Bb4"] },
  Fm: { root: "F", bass: "F", pad: ["Ab3", "C4", "F4", "Ab4", "C5"] },
  Fm7: { root: "F", bass: "F", pad: ["Ab3", "C4", "Eb4", "F4", "C5"] },
  // Db major in C minor (the "Neapolitan"): the darkest chord of the storm
  Db: { root: "Db", bass: "Db", pad: ["Ab3", "Db4", "F4", "Ab4", "Db5"] },
  Bb: { root: "Bb", bass: "Bb", pad: ["F3", "Bb3", "D4", "F4", "Bb4"] },
  Bbsus: { root: "Bb", bass: "Bb", pad: ["F3", "Bb3", "Eb4", "F4", "Bb4"] },
  Bb7: { root: "Bb", bass: "Bb", pad: ["F3", "Ab3", "D4", "F4", "Bb4"] },
  "Bb/D": { root: "Bb", bass: "D", pad: ["F3", "Bb3", "D4", "F4", "Bb4"] },
  // Ab over a Bb bass: the hovering chord of the final swell
  "Ab/Bb": { root: "Bb", bass: "Bb", pad: ["Ab3", "C4", "Eb4", "Ab4", "C5"] },
  Eb: { root: "Eb", bass: "Eb", pad: ["G3", "Bb3", "Eb4", "G4", "Bb4"] },
  "Eb/G": { root: "Eb", bass: "G", pad: ["G3", "Bb3", "Eb4", "G4", "Bb4"] },
  // C flat major: borrowed from E flat minor, the big cinematic turn of the cadence
  Cb: { root: "Cb", bass: "Cb", pad: ["Gb3", "Cb4", "Eb4", "Gb4", "Cb5"] },
};

// ── Melodies ─────────────────────────────────────────────────
// One line per bar, one token per 16th: "-" holds, "." is silence.
// They're written at horn pitch; violins and celesta play them up an
// octave or two (see the shift option in the conductor).

// The heroic theme, in E flat. A leap up a fourth, a 3+3+2 climb, then
// a fall back down like the star; the second half climbs higher.
const THEME_MAJOR = [
  "Bb3 -   -   -   -   -   Eb4 -   -   -   -   -   F4  -   G4  -  ", // Eb
  "F4  -   -   -   -   -   -   -   D4  -   -   -   Bb3 -   -   -  ", // Bb/D
  "C4  -   -   -   -   -   Eb4 -   -   -   -   -   G4  -   Ab4 -  ", // Cm
  "G4  -   -   -   -   -   -   -   -   -   -   -   Eb4 -   F4  -  ", // Ab
  "G4  -   -   -   -   -   Bb4 -   -   -   -   -   C5  -   Bb4 -  ", // Eb/G
  "Ab4 -   -   -   -   -   C5  -   -   -   -   -   Eb5 -   D5  -  ", // Ab
  "C5  -   -   -   -   -   -   -   Bb4 -   -   -   Ab4 -   -   -  ", // Fm7 > Bb7
  "G4  -   -   -   -   -   -   -   -   -   -   -   .   .   .   .  ", // Eb
];

// The last statement ends up on the high tonic instead
const THEME_FINAL = [
  ...THEME_MAJOR.slice(0, 6),
  "C5  -   -   -   -   -   -   -   D5  -   -   -   -   -   -   -  ", // Fm7 > Bb7
  "Eb5 -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Eb
];

// The same theme in C minor: how it sounds before the hero has courage
const THEME_MINOR = [
  "G3  -   -   -   -   -   C4  -   -   -   -   -   D4  -   Eb4 -  ", // Cm
  "D4  -   -   -   -   -   -   -   B3  -   -   -   G3  -   -   -  ", // G
  "Ab3 -   -   -   -   -   C4  -   -   -   -   -   Eb4 -   F4  -  ", // Ab
  "Eb4 -   -   -   -   -   -   -   D4  -   -   -   -   -   -   -  ", // Fm > G
  "Eb4 -   -   -   -   -   G4  -   -   -   -   -   Ab4 -   G4  -  ", // Cm
  "F4  -   -   -   -   -   Ab4 -   -   -   -   -   C5  -   Bb4 -  ", // Fm
  "Ab4 -   -   -   -   -   -   -   G4  -   -   -   F4  -   -   -  ", // Ab > G
  "Eb4 -   -   -   -   -   -   -   -   -   -   -   .   .   .   .  ", // Cm
];

// Violins climbing over the trombone swell at the end of Rising
const VIOLIN_RISE = [
  "Eb5 -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Ab
  "F5  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Fm
  "G5  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Gsus
  "Ab5 -   -   -   -   -   -   -   G5  -   -   -   -   -   .   .  ", // G
];

// The fury: a rushing turn figure, then the same a semitone up on Db
const VIOLIN_FURY = [
  "C5  B4  C5  D5  Eb5 -   -   -   D5  C5  B4  C5  G4  -   -   -  ", // Cm
  "Db5 C5  Db5 Eb5 F5  -   -   -   Eb5 Db5 C5  Db5 Ab4 -   -   -  ", // Db
  "C6  B5  C6  D6  Eb6 -   -   -   D6  C6  B5  C6  G5  -   -   -  ", // Cm
  "Db6 C6  Db6 Eb6 F6  -   -   -   Eb6 Db6 C6  Db6 Ab5 -   -   -  ", // Db
  "Ab5 -   -   -   -   -   G5  -   F5  -   -   -   C6  -   -   -  ", // Fm
  "Db6 -   -   -   -   -   C6  -   Ab5 -   -   -   F5  -   -   -  ", // Db
  "G5  -   -   -   -   -   Ab5 -   B5  -   -   -   D6  -   -   -  ", // G
  "F6  -   -   -   -   -   -   -   Eb6 -   -   -   D6  -   B5  -  ", // G
];

// The turn: rising arpeggios that point towards E flat, and a run up
const VIOLIN_TURN = [
  "Eb5 -   -   -   -   -   Ab5 -   -   -   -   -   C6  -   -   -  ", // Ab
  "C6  -   -   -   -   -   -   -   -   -   -   -   Bb5 -   Ab5 -  ", // Ab
  "F5  -   -   -   -   -   Bb5 -   -   -   -   -   D6  -   -   -  ", // Bb
  "D6  -   -   -   -   -   -   -   -   -   -   -   C6  -   Bb5 -  ", // Bb
  "G5  -   -   -   -   -   C6  -   -   -   -   -   Eb6 -   -   -  ", // Cm
  "Eb6 -   -   -   -   -   -   -   -   -   -   -   C6  -   Eb6 -  ", // Ab
  "F6  -   -   -   -   -   -   -   Eb6 -   -   -   -   -   -   -  ", // Bbsus
  "Bb4 C5  D5  Eb5 F5  G5  Ab5 Bb5 C6  D6  Eb6 F6  -   -   .   .  ", // Bb
];

// Courage: the violins soar while the horns answer with the theme's
// opening leap on Bb, C and Db, each one higher
const VIOLIN_COURAGE = [
  "Eb5 -   -   -   -   -   Ab5 -   -   -   -   -   C6  -   -   -  ", // Ab
  "Bb5 -   -   -   -   -   -   -   -   -   -   -   Ab5 -   Bb5 -  ", // Bb
  "D6  -   -   -   -   -   -   -   Bb5 -   -   -   G5  -   -   -  ", // Gm
  "Eb6 -   -   -   -   -   -   -   -   -   -   -   D6  -   C6  -  ", // Cm
  "Ab5 -   -   -   -   -   C6  -   -   -   -   -   Eb6 -   -   -  ", // Ab
  "F6  -   -   -   -   -   -   -   Eb6 -   -   -   Db6 -   -   -  ", // Db
  "Eb6 -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Bbsus
  "D6  -   -   -   -   -   -   -   -   -   -   -   .   .   .   .  ", // Bb
];
const HORN_COURAGE = [
  "C4  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Ab
  "F3  -   -   -   -   -   Bb3 -   -   -   -   -   C4  -   D4  -  ", // Bb
  "D4  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Gm
  "G3  -   -   -   -   -   C4  -   -   -   -   -   D4  -   Eb4 -  ", // Cm
  "Eb4 -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Ab
  "Ab3 -   -   -   -   -   Db4 -   -   -   -   -   Eb4 -   F4  -  ", // Db
  "Eb4 -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Bbsus
  "D4  -   -   -   -   -   -   -   -   -   -   -   .   .   .   .  ", // Bb
];

// The cadence: Ab, then C flat and D flat lifting onto E flat
const CADENCE = [
  "C5  -   -   -   -   -   -   -   Eb5 -   -   -   -   -   -   -  ", // Ab
  "Eb5 -   -   -   -   -   -   -   F5  -   -   -   -   -   -   -  ", // Cb > Db
  "G5  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Eb
];

// Coda: a distant horn remembers the minor theme, then the major one
const HORN_CALL = [
  "G3  -   -   -   -   -   C4  -   -   -   -   -   D4  -   Eb4 -  ", // Cm
  "Eb4 -   -   -   -   -   -   -   -   -   -   -   C4  -   -   -  ", // Ab
  "Bb3 -   -   -   -   -   Eb4 -   -   -   -   -   F4  -   G4  -  ", // Eb/G
  "Ab4 -   -   -   -   -   -   -   -   -   -   -   .   .   .   .  ", // Ab
];

// The theme's last notes, slowed down, on a solo violin line
const CODA_LAST = [
  "C5  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Fm7
  "Bb4 -   -   -   -   -   -   -   Ab4 -   -   -   -   -   -   -  ", // Bb7
  "G4  -   -   -   -   -   -   -   -   -   -   -   -   -   -   -  ", // Eb
];

// ── Rhythm ───────────────────────────────────────────────────
// The spiccato ostinato: which chord tone plays on each 16th
// (0 = root, 1 = fifth, 2 = octave, 3 = the third above the octave).
// Accented in 3+3+2 groups, like the theme.
const OSTINATO = {
  rising: [0, 0, 2, 0, 0, 2, 0, 1, 0, 0, 2, 0, 0, 3, 2, 1],
  storm: [0, 2, 1, 0, 2, 1, 0, 3, 0, 2, 1, 0, 2, 3, 2, 1],
  triumph: [0, 1, 2, 0, 1, 2, 3, 2, 0, 1, 2, 0, 1, 3, 2, 1],
};
const OSTINATO_ACCENTS = "x..x..x. x..x..x.";

// Big drums, one character per 16th (two bars, or one):
//   X x  low drum, loud and soft      H h  higher drum, loud and soft
const DRUMS = {
  pulse: "X... .... .... .... | x... .... .... ....", // a distant heartbeat
  gather: "X... ..x. .... x... | X... ..x. .... x.h.", // the 3+3+2 joins in
  climb: "X... x... X... x...",
  surge: "X.x. X.x. X.x. X.xx",
  storm: "X..h ..X. .hX. h... | X..h ..X. .hX. hhHH",
  broad: "X... .... .... .... | X... .... x... ....", // huge, half-time
  triumph: "X... ..h. X... h.h. | X... ..h. X..h hhHh",
  courage: "X... .... ..h. .... | X... .... X... h.h.",
};

// Timpani: R r = the chord's root (loud, soft), F f = its fifth
const TIMPANI = {
  gather: "R... .... .... .... | r... .... f... r...",
  climb: "R... .... r... ....",
  storm: "R... ..r. ..r. .... | R... ..r. f.f. r...",
  broad: "R... .... r... .... | R... .... f... r.r.",
  triumph: "R... .... f... .... | R... .... f... r.f.",
  courage: "R... .... .... .... | R... .... f... ....",
};

// Snare (orchestral, used sparingly: ruffs and rolls)
const SNARE = {
  storm: ".... .... .... .... | .... .... .... x.xx",
  triumph: ".... .... .... .... | .... .... .... x.x.",
};

// Brass stabs
const STABS = {
  theme: "x... .... .... .... | x... .... .... ..x.",
  fury: "x..x ..x. .... .... | x..x ..x. ..x. x.x.",
  courage: "x... ..x. ..x. .... | x... ..x. ..x. x...",
};

// The harp's arpeggio: which of its nine chord tones on each 8th
const HARP_WAVE = [0, 2, 4, 6, 8, 6, 4, 2];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar (or nearly) makes a quick jump.

// Instrument levels in dB: the first place to look when balancing.
const VOLUME = {
  strings: -15, basses: -10.5, spiccato: -8.5, violins: -2, horns: -5, trombones: -10.5, stabs: -14.5,
  celesta: -16.5, harp: -9, timpani: -10, drum: -8, snare: -19, crash: -22, swell: -21,
};

// Strings brightness and level: dark and soft at the start, open in the
// Triumph, softer in the Coda, then up again for the final hit
const STRINGS_CUTOFF = automation(
  [[0, 2000], [8, 2400], [16, 2800], [32, 3500], [36, 4200], [60, 6000], [86, 6000],
   [88, 2400], [100, 2400], [102, 6000]],
  { exponential: true },
);
const STRINGS_LEVEL = automation([[0, 1], [86, 1], [88, 0.7], [100, 0.7], [102, 1]]);

// The ostinato grows across Rising, holds back at the turn (bar 52),
// and returns for the final swell
const SPICCATO_LEVEL = automation([
  [16, 0.6], [24, 0.8], [32, 0.95], [36, 0.9], [51.9, 0.9], [52, 0.65], [59, 1], [60, 0.9],
  [86, 0.9], [100, 0.35], [102, 1],
]);
const SPICCATO_CUTOFF = automation(
  [[16, 1200], [24, 1800], [32, 2600], [35.9, 4000], [36, 3800], [51.9, 3800], [52, 2800],
   [59.9, 5000], [60, 4500], [86, 4500], [100, 1800], [102, 4500]],
  { exponential: true },
);

// Brass: brighter as the music grows; a sudden hush at the turn (bar 52)
// that swells back, and the long crescendo of the final swell
const BRASS_CUTOFF = automation(
  [[16, 1800], [32, 2400], [35.9, 3200], [36, 3500], [51.9, 3500], [52, 2600], [59.9, 4500],
   [60, 5000], [86, 5000], [88, 2200], [100, 1800], [102, 5500]],
  { exponential: true },
);
const BRASS_LEVEL = automation([
  [0, 1], [51.9, 1], [52, 0.45], [56, 1], [59.9, 1], [60, 0.9], [86, 0.9], [88, 0.6], [99.9, 0.6], [100, 0.15], [102, 1],
]);

// The choir enters in the fury (bar 44) and sings fully in the Triumph.
// Its vowel opens from a dark "oh" (0) to a bright "ah" (1).
const CHOIR_LEVEL = automation([
  [44, 0], [44, 0.45], [52, 0.7], [60, 1], [86, 1], [88, 0.4], [100, 0.4], [102, 1],
]);
const VOWEL = automation([[44, 0.5], [60, 1], [86, 1], [88, 0.15], [100, 0.15], [102, 1]]);
const VOWEL_OH = [450, 800, 2830]; // formant frequencies (Hz)
const VOWEL_AH = [800, 1150, 2900];

// The last hit rings out, then everything fades
const FADE = automation([[102.5, 1], [104, 0.04]], { exponential: true });

// A touch more level for the build and the coda, so the arc from quiet to
// huge isn't steeper than it should be
const MASTER = automation([
  [15.9, 1], [16, 1.12], [35.9, 1.12], [36, 1], [87.9, 1], [88, 1.06], [101.9, 1.06], [102, 1],
]);

// ── Helpers (plain math, no Tone objects) ────────────────────
const LETTER = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const ACCIDENTAL = { "": 0, "#": 1, b: -1 };
const pitchClass = (name) => (LETTER[name[0]] + ACCIDENTAL[name.slice(1)] + 12) % 12;

// Note name → MIDI number ("Eb4" → 63). "Cb4" is B3.
const midiCache = new Map();
function midi(note) {
  if (!midiCache.has(note)) {
    const [, letter, accidental = "", octave] = /^([A-G])(#|b)?(-?\d)$/.exec(note);
    midiCache.set(note, 12 * (Number(octave) + 1) + LETTER[letter] + ACCIDENTAL[accidental]);
  }
  return midiCache.get(note);
}
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const noteHz = (note) => hz(midi(note));

// The lowest MIDI note at or above `low` with this pitch class
const place = (pc, low) => low + ((((pc - low) % 12) + 12) % 12);

const pitchClassesOf = (chord) => chord.pad.map((n) => midi(n) % 12);
const bassNote = (chord) => place(pitchClass(chord.bass), 28); // E1 to D#2
const timpaniNote = (chord, fifth = false) => place((pitchClass(chord.root) + (fifth ? 7 : 0)) % 12, 33); // A1 to G#2
// Root, fifth and octave: the trombones' open, heroic sound
function powerChord(chord) {
  const r = place(pitchClass(chord.root), 41); // F2 to E3
  return [r, r + 7, r + 12];
}
// The ostinato's four tones: root, fifth, octave and the third above
function ostinatoTones(chord) {
  const r = place(pitchClass(chord.root), 43); // G2 to F#3
  const pcs = pitchClassesOf(chord);
  const third = [3, 4, 5].find((i) => pcs.includes((r + i) % 12)) ?? 7;
  return [r, r + 7, r + 12, r + 12 + third];
}
// The second horn: a chord tone 3 to 9 semitones below the melody, or,
// under a passing note, a third below in E flat major
const E_FLAT_MAJOR = [3, 5, 7, 8, 10, 0, 2];
function below(m, pcs) {
  const pool = pcs.includes(m % 12) ? pcs : E_FLAT_MAJOR;
  for (let d = 3; d <= 9; d++) if (pool.includes((m - d + 120) % 12)) return m - d;
  return m - 12;
}

// Each section's chords as a list of { name, at, length } in 16ths.
// A repeated chord is held, but every 4 bars chords start afresh, so
// whatever starts at a phrase (the choir, a new swell) gets its chord.
function chordTimeline(names) {
  const events = [];
  names.forEach((entry, bar) => {
    const parts = entry.split(">");
    parts.forEach((name, i) => {
      const length = 16 / parts.length;
      const at = bar * 16 + i * length;
      const last = events.at(-1);
      if (last && last.name === name && at % 64 !== 0) last.length += length;
      else events.push({ name, at, length });
    });
  });
  return events;
}
const TIMELINES = info.sections.map((s) => chordTimeline(s.chords));
function chordEventAt(section, step) {
  const at = section.bar * 16 + step;
  return TIMELINES[section.index].find((e) => at >= e.at && at < e.at + e.length);
}
const chordHere = (section, step) => CHORDS[chordEventAt(section, step).name];

// A character of a rhythm grid (spaces and | ignored, the grid repeats)
const grids = new Map();
function cell(pattern, i) {
  if (!grids.has(pattern)) grids.set(pattern, pattern.replace(/[\s|]/g, ""));
  const p = grids.get(pattern);
  return p[i % p.length];
}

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

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   instruments ─→ mix ─→ air (lowpass) ─→ fader ─→ ceiling ─→ speakers
  //   sends ─→ hall (one shared reverb, its return lowpassed) ─→ mix
  //   celesta ─→ sparkle (a dotted-8th echo) ─→ mix and hall
  // mix sets the overall level of the song. There's no bus compressor
  // (Web Audio's adds make-up gain and lets fast hits through). The peaks
  // are kept down at the source instead: the big hits are spread over a few
  // milliseconds, voices start their waves out of step (see voicePool), and
  // the saws have no highpass and no resonance on their lowpasses, which
  // would make their waves spikier. The ceiling catches what's left.
  const fader = add(new Tone.Gain(1));
  const air = add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 }).connect(fader));
  const mix = add(new Tone.Gain(1.5).connect(air));

  // The ceiling: a soft clipper on the loudest moments only. Up to -5 dBFS
  // it leaves the sound exactly as it is; above that it rounds the tops of
  // the waves off more and more, so nothing ever passes -2 dBFS. It works
  // on ±2 (halved going in, doubled coming out) so even an overload is
  // rounded off rather than flattened.
  const KNEE = 0.56; // -5 dBFS
  const CEILING = 0.79; // -2 dBFS
  const soften = (x) => {
    const over = Math.abs(x) - KNEE;
    if (over <= 0) return x;
    return Math.sign(x) * (KNEE + (CEILING - KNEE) * Math.tanh(over / (CEILING - KNEE)));
  };
  const ceiling = add(new Tone.WaveShaper((x) => soften(2 * x) / 2, 4096));
  fader.chain(add(new Tone.Gain(0.5)), ceiling, add(new Tone.Gain(2)), Tone.getDestination());

  const hall = add(new Tone.Reverb({ decay: 3.2, preDelay: 0.04, wet: 1 }));
  hall.chain(
    add(new Tone.Filter(160, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })),
    add(new Tone.Gain(0.8)),
    mix,
  );
  const toHall = (amount) => add(new Tone.Gain(amount).connect(hall));

  const sparkle = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }));
  sparkle.connect(add(new Tone.Gain(0.3).connect(mix)));
  sparkle.connect(toHall(0.5));

  // ── Voices ──────────────────────────────────────────────────
  // The choir's voices: a fixed set that take turns, used here instead of Tone's
  // PolySynth. A PolySynth adds voices when the music gets busy and drops
  // them when it gets quiet, but in an offline render the dropped voices are
  // never freed, so they go on costing CPU to the end of the song. These are
  // made once. Each note goes to the voice that fell quiet first, never to
  // one that already has a note starting at the same moment or later.
  // Saw voices each start their wave at a different point in its cycle:
  // when all the notes of a chord start in step, their waves peak together
  // and the chord hits harder than it sounds.
  const PHASES = [0, 135, 270, 45, 180, 315, 90, 225];
  function voicePool(Voice, count, volume, options) {
    const output = add(new Tone.Volume(volume));
    const saw = /saw/.test(options.oscillator?.type ?? "");
    const voiceOptions = (i) => (saw ? { ...options, oscillator: { ...options.oscillator, phase: PHASES[i % 8] } } : options);
    const voices = Array.from({ length: count }, (_, i) => add(new Voice(voiceOptions(i))).connect(output));
    const lastStart = voices.map(() => -Infinity);
    const quietAt = voices.map(() => -Infinity);
    const release = options.envelope.release;
    function triggerAttackRelease(notes, length, time, velocity = 1) {
      for (const note of [notes].flat()) {
        let pick = -1;
        for (let i = 0; i < count; i++) {
          if (lastStart[i] > time - 0.001) continue;
          if (pick < 0 || quietAt[i] < quietAt[pick]) pick = i;
        }
        if (pick < 0) return;
        voices[pick].triggerAttackRelease(note, length, time, velocity);
        lastStart[pick] = time;
        quietAt[pick] = time + length + release;
      }
    }
    return { output, triggerAttackRelease };
  }

  // ── Strings ─────────────────────────────────────────────────
  // Legato pad: the string section bowed in and let go slowly, so chords
  // melt into each other
  const stringsTone = add(new Tone.Filter({ type: "lowpass", frequency: 2000, rolloff: -12 }));
  const stringsLevel = add(new Tone.Gain(1));
  const strings = add(sampler("strings", { attack: 0.5, release: 1.3, volume: VOLUME.strings }));
  strings.chain(stringsTone, stringsLevel, mix);
  stringsLevel.connect(toHall(0.4));

  // Low strings: the chord's bass note on double basses, cellos an octave up
  const lowStrings = add(new Tone.Filter({ type: "lowpass", frequency: 2500, rolloff: -12 }));
  lowStrings.connect(stringsLevel);
  const basses = add(sampler("contrabass", { attack: 0.15, release: 1.2, volume: VOLUME.basses }));
  const cellos = add(sampler("strings", { attack: 0.15, release: 1.2, volume: VOLUME.basses - 4 }));
  basses.connect(lowStrings);
  cellos.connect(lowStrings);

  // Spiccato: short bounced strokes, one (or two) on every 16th, through a
  // lowpass that opens as the music builds
  const spiccatoTone = add(new Tone.Filter({ type: "lowpass", frequency: 1200, rolloff: -12 }));
  const spiccatoLevel = add(new Tone.Gain(0));
  const spiccato = add(sampler("strings-spiccato", { volume: VOLUME.spiccato }));
  spiccato.chain(spiccatoTone, spiccatoLevel, mix);
  spiccatoLevel.connect(toHall(0.15));

  // Violins: the soaring line, on the violins of the string section (with
  // their own vibrato). Notes above D6, the highest recording, are played
  // from it, sped up.
  const violinOut = add(new Tone.Gain(1).connect(mix));
  violinOut.connect(toHall(0.45));
  const violins = add(sampler("strings", { attack: 0.08, release: 0.45, volume: VOLUME.violins }));
  violins.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), violinOut);

  // ── Brass ───────────────────────────────────────────────────
  // Horns carry the theme, trombones play open fifths and swells, and
  // trumpets play the short stabs. When the brass plays loud, a soft
  // trumpet doubles each attack: the bark of a loud horn.
  const brassTone = add(new Tone.Filter({ type: "lowpass", frequency: 1800, rolloff: -12 }));
  const brassLevel = add(new Tone.Gain(1));
  brassTone.chain(brassLevel, mix);
  brassLevel.connect(toHall(0.35));
  const horns = add(sampler("horn", { attack: 0.03, release: 0.5, volume: VOLUME.horns }));
  const trombones = add(sampler("trombone", { attack: 0.06, release: 0.8, volume: VOLUME.trombones }));
  const stabs = add(sampler("trumpet", { release: 0.25, volume: VOLUME.stabs }));
  for (const section of [horns, trombones, stabs]) section.connect(brassTone);

  // ── Choir ───────────────────────────────────────────────────
  // Detuned saws through three bandpass filters at the resonances of a
  // singing voice (formants), plus a little warm body underneath.
  const choir = voicePool(Tone.Synth, 9, -12, {
    oscillator: { type: "fatsawtooth", count: 2, spread: 22 },
    envelope: { attack: 1.1, decay: 0.8, sustain: 0.85, release: 1.6 },
  });
  const choirSum = add(new Tone.Gain(1));
  const formants = VOWEL_AH.map((frequency, i) => {
    const filter = add(new Tone.Filter({ type: "bandpass", frequency, Q: [3, 4, 5][i] }));
    choir.output.chain(filter, add(new Tone.Gain([1, 0.6, 0.25][i])), choirSum);
    return filter;
  });
  choir.output.chain(add(new Tone.Filter(600, "lowpass")), add(new Tone.Gain(0.3)), choirSum);
  const choirLevel = add(new Tone.Gain(0));
  choirSum.chain(add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -24, Q: 0 })), choirLevel, mix);
  choirLevel.connect(toHall(0.7));

  // ── Celesta and harp ────────────────────────────────────────
  // Celesta: a glockenspiel. Its lowest recording is G5: the star's fall
  // below that is played from it, slowed down, so it darkens as it falls.
  const celesta = add(sampler("glockenspiel", { volume: VOLUME.celesta }));
  const celestaOut = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(mix));
  celesta.connect(celestaOut);
  celestaOut.connect(toHall(0.55));
  celestaOut.connect(add(new Tone.Gain(0.3).connect(sparkle)));

  // Harp
  const harp = add(sampler("harp", { volume: VOLUME.harp }));
  const harpOut = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(mix));
  harp.connect(harpOut);
  harpOut.connect(toHall(0.5));

  // ── Percussion ──────────────────────────────────────────────
  const drumBus = add(new Tone.Gain(1).connect(mix));
  drumBus.connect(toHall(0.25));

  // Timpani. The lowest drum is about D2: lower notes are played an octave up.
  const timpani = add(sampler("timpani", { volume: VOLUME.timpani }));
  timpani.chain(add(new Tone.Filter({ type: "lowpass", frequency: 3000 })), drumBus);

  // Big low drums: a concert bass drum, tuned up for the higher hits
  const drum = add(kit("orchestral-percussion", { levels: { bassDrum: VOLUME.drum } }));
  drum.chain(add(new Tone.Filter({ type: "lowpass", frequency: 2200 })), drumBus);

  // Snare, for ruffs and rolls
  const snare = add(kit("orchestral-percussion", { levels: { snare: VOLUME.snare } }));
  snare.chain(
    add(new Tone.Filter(150, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 5500 })),
    drumBus,
  );

  // Clash cymbals, their top end rounded off
  const crash = add(kit("orchestral-percussion", { levels: { cymbals: VOLUME.crash } }));
  const crashOut = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -24, Q: 0 }).connect(mix));
  crash.chain(add(new Tone.Filter(300, "highpass")), crashOut);
  crashOut.connect(toHall(0.4));

  // The cymbal swell into a new section: the clash cymbals' recording played
  // backwards, so the ring grows towards the stroke
  const swellCymbals = add(kit("orchestral-percussion", { levels: { cymbals: VOLUME.swell } }));
  const swellOut = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }).connect(mix));
  swellCymbals.chain(add(new Tone.Filter(300, "highpass")), swellOut);
  swellOut.connect(toHall(0.5));

  // Whoosh: noise that falls from bright to dark, the trail of the falling star
  const whooshFilter = add(new Tone.Filter({ type: "bandpass", frequency: 600, Q: 0.9 }));
  const whoosh = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.1 },
      volume: -21,
    }),
  );
  const whooshOut = add(new Tone.Filter({ type: "lowpass", frequency: 8000 }).connect(mix));
  whoosh.chain(whooshFilter, whooshOut);
  whooshOut.connect(toHall(0.5));

  // ── Playing helpers ─────────────────────────────────────────
  const chordStarts = (section, step) => chordEventAt(section, step).at === section.bar * 16 + step;

  // The big hits are spread over a few milliseconds: drum on the beat,
  // stabs 5 ms later, timpani 8 ms, the crash 16 ms. Each still lands
  // together to the ear, but their peaks don't all stack up at once.
  const STAB_LAG = 0.005;
  const TIMPANI_LAG = 0.008;
  const CRASH_LAG = 0.016;

  // A stab chord (the upper four notes of the voicing)
  function stabChord(time, chord, velocity, length = steps(1.5)) {
    stabs.triggerAttackRelease(chord.pad.slice(1).map(noteHz), length, time + STAB_LAG, velocity);
  }

  // Brass notes (MIDI numbers); `bark` adds a bright stab on the attack
  function brass(synth, notes, length, time, velocity, bark = false) {
    const freqs = notes.map(hz);
    synth.triggerAttackRelease(freqs, length, time, velocity);
    if (bark) stabs.triggerAttackRelease(freqs, Math.min(length, steps(1.5)), time + STAB_LAG, velocity * 0.4);
  }

  // On every chord change: strings, low strings, and whichever of the
  // choir, trombones and horns are given a velocity. `hold` caps how long
  // the chord lasts (in 16ths), `brassHold` the same for the brass only.
  // `bark` brightens the horns' attack (the trombones just swell).
  function harmony(time, section, step, position, options) {
    if (!chordStarts(section, step)) return;
    const { strings: sv = 0, basses: bv = 0, choir: cv = 0, trombones: tv = 0, horns: hv = 0 } = options;
    const { bark = false, hold = Infinity, brassHold = hold } = options;
    const event = chordEventAt(section, step);
    const chord = CHORDS[event.name];
    const length = steps(Math.min(event.length, hold));
    const brassLength = steps(Math.min(event.length, brassHold));
    if (sv) strings.triggerAttackRelease(chord.pad.slice(0, 4).map(noteHz), length, time, sv);
    if (bv) {
      basses.triggerAttackRelease(hz(bassNote(chord)), length, time, bv);
      cellos.triggerAttackRelease(hz(bassNote(chord) + 12), length, time, bv);
    }
    if (cv && CHOIR_LEVEL(position) > 0.01) choir.triggerAttackRelease(chord.pad.slice(2).map(noteHz), length, time, cv);
    if (tv) brass(trombones, powerChord(chord), brassLength, time, tv);
    if (hv) brass(horns, [midi(chord.pad[2]), midi(chord.pad[4])], brassLength, time, hv, bark);
  }

  // The horns' melody, optionally with a second horn below, and with
  // trombones doubling an octave down
  function hornLine(lines, index, step, time, section, options = {}) {
    const { velocity = 0.8, harmonize = false, bark = false, trombones: tv = 0 } = options;
    const n = lineAt(lines[index], step);
    if (!n) return;
    const m = midi(n.note);
    const length = steps(n.length) * 0.96;
    const notes = harmonize ? [m, below(m, pitchClassesOf(chordHere(section, step)))] : [m];
    brass(horns, notes, length, time, velocity, bark);
    if (tv) trombones.triggerAttackRelease(hz(m - 12), length, time, tv);
  }

  // Violins play legato: each note lasts until the next one starts
  function violinLine(lines, index, step, time, { velocity = 0.7, shift = 0 } = {}) {
    const n = lineAt(lines[index], step);
    if (n) violins.triggerAttackRelease(hz(midi(n.note) + shift), steps(n.length), time, velocity);
  }

  function celestaLine(lines, index, step, time, { velocity = 0.6, shift = 24 } = {}) {
    const n = lineAt(lines[index], step);
    if (n) celesta.triggerAttackRelease(hz(midi(n.note) + shift), 1.4, time, velocity);
  }

  // One 16th of the ostinato; `double` adds the octave above on accents
  // (softer, and 3 ms late, so the two waves don't peak together)
  function ostinato(time, section, bar, step, pattern, { velocity = 1, double = false } = {}) {
    const tones = ostinatoTones(chordHere(section, step));
    const accent = cell(OSTINATO_ACCENTS, step) === "x";
    const m = tones[pattern[step]];
    const v = Math.min(1, velocity * (accent ? 1 : 0.55) * (0.94 + 0.1 * hash(bar, step, 7)));
    spiccato.triggerAttackRelease(hz(m), steps(0.6), time, v);
    if (double && accent) spiccato.triggerAttackRelease(hz(m + 12), steps(0.6), time + 0.003, v * 0.6);
  }

  // Harp arpeggios through the chord (a note every `every` 16ths)
  function harpArp(time, section, bar, step, every, velocity) {
    if (step % every) return;
    const chord = chordHere(section, step);
    const tones = [...chord.pad.map(midi), ...chord.pad.slice(1).map((n) => midi(n) + 12)];
    const m = tones[HARP_WAVE[(step / 2) % 8]];
    harp.triggerAttackRelease(hz(m), 1.3, time, velocity * (0.85 + 0.15 * hash(bar, step, 11)));
  }

  // A harp glissando sweeping up through the chord
  function harpGliss(time, chord) {
    const pcs = pitchClassesOf(chord);
    const notes = [];
    for (let m = 51; m <= 87; m++) if (pcs.includes(m % 12)) notes.push(m);
    notes.forEach((m, i) => {
      harp.triggerAttackRelease(hz(m), 1.3, time + steps((i * 3) / notes.length), 0.45 + (0.4 * i) / notes.length);
    });
  }

  // Celesta twinkles: now and then a high chord tone (chosen by a hash)
  function twinkle(time, section, bar, step, density, velocity) {
    if (step % 2 || hash(bar, step, 3) > density) return;
    const pcs = pitchClassesOf(chordHere(section, step));
    const notes = [];
    for (let m = 79; m <= 96; m++) if (pcs.includes(m % 12)) notes.push(m);
    const m = notes[Math.floor(hash(bar, step, 5) * notes.length)];
    celesta.triggerAttackRelease(hz(m), 1.4, time, velocity * (0.6 + 0.4 * hash(bar, step, 9)));
  }

  // The falling star: the celesta tumbles down through the chord while a
  // whoosh of noise falls from bright to dark
  function starFall(time, chord) {
    const pcs = pitchClassesOf(chord);
    const notes = [];
    for (let m = 96; m >= 67; m--) if (pcs.includes(m % 12)) notes.push(m);
    notes.forEach((m, i) => {
      celesta.triggerAttackRelease(hz(m), 1.4, time + steps(i * 0.5 + i * i * 0.03), 0.75 - i * 0.04);
    });
    whoosh.envelope.attack = 0.05;
    whoosh.envelope.attackCurve = "linear";
    whoosh.envelope.release = 2.8;
    const f = whooshFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(6500, time + 0.02);
    f.exponentialRampToValueAtTime(350, time + 3.2);
    whoosh.triggerAttackRelease(0.35, time, 0.5);
  }

  // Cymbal swell: the backwards cymbals grow into the next downbeat (the
  // recording is 5 s long, so a longer swell starts late)
  const swell = (time, length) => swellCymbals.play("cymbals", time, 0.85, { reverse: length });

  const crashHit = (time, velocity = 1) => crash.play("cymbals", time + CRASH_LAG, velocity);

  // Percussion: [rate, velocity] of each drum hit (the high ones are the
  // bass drum tuned up a fifth)
  const DRUM_HITS = { X: [1, 1], x: [1, 0.6], H: [1.5, 0.85], h: [1.5, 0.5] };
  function drumHit(time, symbol, gain = 1) {
    const h = DRUM_HITS[symbol];
    if (h) drum.play("bassDrum", time, Math.min(1, h[1] * gain), { rate: h[0] });
  }
  function timpaniHit(time, chord, symbol, gain = 1) {
    const v = { R: 1, r: 0.6, F: 0.9, f: 0.6 }[symbol];
    if (v) strikeTimpani(time, timpaniNote(chord, symbol === "F" || symbol === "f"), Math.min(1, v * gain));
  }
  function strikeTimpani(time, note, velocity, length = 1.6) {
    timpani.triggerAttackRelease(hz(note < 38 ? note + 12 : note), length, time + TIMPANI_LAG, velocity);
  }
  function timpaniRoll(time, note, velocity) {
    strikeTimpani(time, note, velocity, steps(0.5));
    strikeTimpani(time + steps(0.5), note, velocity * 0.85, steps(0.5));
  }
  const snareHit = (time, velocity) => snare.play("snare", time, velocity);
  function snareRoll(time, velocity) {
    snareHit(time, velocity);
    snareHit(time + steps(0.5), velocity * 0.8);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, position }. section.bar counts
  // bars from the start of the section.

  function prologue({ time, bar, step, section, position }) {
    const b = section.bar;
    harmony(time, section, step, position, { strings: 0.65, basses: 0.6 });
    if (b === 0 && step === 0) starFall(time, chordHere(section, 0));
    // ...and lands far away: one soft timpani rumble
    if (b === 1 && step === 0) strikeTimpani(time, 36, 0.3);
    // The harp starts in quarter notes, then flows in eighths
    if (b >= 2) harpArp(time, section, bar, step, b < 8 ? 4 : 2, b < 8 ? 0.45 : 0.55);
    // The theme's first notes, on the celesta, then quietly on the violins
    if (b === 4 || b === 5) celestaLine(THEME_MINOR, b - 4, step, time, { velocity: 0.55 });
    if (b >= 8 && b < 12) violinLine(THEME_MINOR, b - 8, step, time, { shift: 12, velocity: 0.42 });
    if (b >= 12) twinkle(time, section, bar, step, 0.3, 0.4);
    // A timpani roll on G grows into the Rising, with a cymbal swell
    if (b >= 14) timpaniRoll(time, 43, 0.06 + (0.4 * ((b - 14) * 16 + step)) / 32);
    if (b === 14 && step === 0) swell(time, steps(32));
  }

  function rising({ time, bar, step, section, position }) {
    const b = section.bar;
    const chord = chordHere(section, step);
    const breath = b === section.bars - 1 && step >= 14; // a moment of silence before the Storm
    harmony(time, section, step, position, { strings: 0.6, basses: 0.65, trombones: b >= 16 ? 0.55 : 0 });
    if (!breath) ostinato(time, section, bar, step, OSTINATO.rising, { velocity: 0.9 });

    // Horns take up the minor theme (its first half, twice); the second
    // time trombones join an octave below and violins an octave above.
    if (b >= 8 && b < 16) {
      const i = (b - 8) % 4;
      hornLine(THEME_MINOR, i, step, time, section, { velocity: b < 12 ? 0.6 : 0.75, trombones: b >= 12 ? 0.5 : 0 });
      if (b >= 12) violinLine(THEME_MINOR, i, step, time, { shift: 12, velocity: 0.5 });
    }
    if (b >= 16) violinLine(VIOLIN_RISE, b - 16, step, time, { velocity: 0.6 });

    if (breath) return;
    const i2 = (b % 2) * 16 + step; // position in a two-bar grid
    if (b < 8) {
      // A distant heartbeat, and timpani on each new chord
      drumHit(time, cell(DRUMS.pulse, i2), 0.65);
      if (chordStarts(section, step)) timpaniHit(time, chord, "R", 0.5);
    } else if (b < 16) {
      drumHit(time, cell(DRUMS.gather, i2), 0.75 + (0.2 * (b - 8)) / 8);
      timpaniHit(time, chord, cell(TIMPANI.gather, i2), 0.75);
    } else {
      // The build: drums on every beat, then every 8th, a snare roll and
      // a timpani roll on G, all growing
      const p = ((b - 16) * 16 + step) / 64;
      drumHit(time, cell(b < 18 ? DRUMS.climb : DRUMS.surge, step), 0.7 + 0.3 * p);
      if (b < 19) timpaniHit(time, chord, cell(TIMPANI.climb, step), 0.8);
      else timpaniRoll(time, timpaniNote(chord), 0.3 + 0.5 * p);
      if (b >= 18) snareRoll(time, 0.15 + 0.55 * p);
      if (b === 18 && step === 0) swell(time, steps(32));
    }
  }

  function storm({ time, bar, step, section, position }) {
    const b = section.bar;
    const phase = b < 8 ? "theme" : b < 16 ? "fury" : b < 20 ? "turn" : "ascent";
    const chord = chordHere(section, step);
    const breath = b === section.bars - 1 && step >= 14; // a breath before the Triumph
    const i2 = (b % 2) * 16 + step;

    if (b === 0 && step === 0) crashHit(time);
    harmony(time, section, step, position, {
      strings: 0.75,
      basses: 0.8,
      choir: 0.75,
      trombones: phase === "theme" ? 0 : 0.7, // in the theme they double the horns instead
      horns: phase === "turn" || phase === "ascent" ? 0.6 : 0,
      bark: phase === "ascent",
    });
    if (!breath) ostinato(time, section, bar, step, OSTINATO.storm, { double: true });

    if (phase === "theme") {
      // The minor theme, loud, on horns and trombones
      hornLine(THEME_MINOR, b, step, time, section, { velocity: 0.9, bark: true, trombones: 0.75 });
      if (b >= 4) violinLine(THEME_MINOR, b, step, time, { shift: 12, velocity: 0.7 });
      if (cell(STABS.theme, i2) === "x") stabChord(time, chord, 0.8);
    } else if (phase === "fury") {
      violinLine(VIOLIN_FURY, b - 8, step, time, { velocity: 0.75 });
      if (cell(STABS.fury, i2) === "x") stabChord(time, chord, 0.85);
    } else {
      violinLine(VIOLIN_TURN, b - 16, step, time, { velocity: 0.75 });
    }

    if (breath) return;
    if (phase === "theme" || phase === "fury") {
      drumHit(time, cell(DRUMS.storm, i2));
      timpaniHit(time, chord, cell(TIMPANI.storm, i2), 0.9);
      if (cell(SNARE.storm, i2) === "x") snareHit(time, 0.5);
    } else if (b < 22) {
      drumHit(time, cell(DRUMS.broad, i2));
      timpaniHit(time, chord, cell(TIMPANI.broad, i2), 0.9);
    } else {
      // Bars 58-59: everything rolls and swells up to the Triumph
      const p = ((b - 22) * 16 + step) / 32;
      drumHit(time, cell(DRUMS.surge, step), 0.7 + 0.3 * p);
      if (b === 22) timpaniHit(time, chord, cell(TIMPANI.climb, step), 0.9);
      else timpaniRoll(time, timpaniNote(chord), 0.35 + 0.55 * p);
      snareRoll(time, 0.2 + 0.6 * p);
      if (b === 22 && step === 0) swell(time, steps(32));
    }
  }

  // The dust settling after the cadence: a soft fall on the celesta
  const SETTLE = [94, 91, 87, 82, 79]; // Bb6 G6 Eb6 Bb5 G5

  function triumph({ time, bar, step, section, position }) {
    const b = section.bar;
    const phase = b < 8 ? "theme" : b < 16 ? "courage" : b < 24 ? "final" : "cadence";
    const chord = chordHere(section, step);
    const arrival = b === 26; // bar 86: the big E flat
    const i2 = (b % 2) * 16 + step;

    if (step === 0 && (b === 0 || b === 16 || arrival)) crashHit(time);
    if (step === 0 && (b === 0 || b === 16)) harpGliss(time, chord);
    harmony(time, section, step, position, {
      strings: 0.85,
      basses: 0.9,
      choir: 0.85,
      trombones: phase === "courage" ? 0.65 : 0.8,
      bark: phase !== "courage",
      brassHold: arrival ? 16 : Infinity, // strings and choir ring on, the brass lets go
    });
    if (b < 26) ostinato(time, section, bar, step, OSTINATO.triumph, { double: true });

    if (phase === "theme") {
      hornLine(THEME_MAJOR, b, step, time, section, { velocity: 0.95, bark: true });
      violinLine(THEME_MAJOR, b, step, time, { shift: 12, velocity: 0.8 });
    } else if (phase === "courage") {
      hornLine(HORN_COURAGE, b - 8, step, time, section, { velocity: 0.8 });
      violinLine(VIOLIN_COURAGE, b - 8, step, time, { velocity: 0.85 });
      if (b >= 12 && cell(STABS.courage, i2) === "x") stabChord(time, chord, 0.75);
    } else if (phase === "final") {
      hornLine(THEME_FINAL, b - 16, step, time, section, { velocity: 1, bark: true, harmonize: true });
      violinLine(THEME_FINAL, b - 16, step, time, { shift: 12, velocity: 0.9 });
    } else if (b <= 26) {
      hornLine(CADENCE, b - 24, step, time, section, { velocity: 1, bark: true, harmonize: true });
      violinLine(CADENCE, b - 24, step, time, { shift: 12, velocity: 0.9 });
    }

    // Percussion
    if (arrival) {
      if (step === 0) {
        drumHit(time, "X");
        timpaniHit(time, chord, "R", 0.9);
        stabChord(time, chord, 0.8, steps(3));
      }
    } else if (b === 27) {
      // The chord rings; a timpani roll fades and the celesta falls softly
      timpaniRoll(time, timpaniNote(chord), 0.03 + 0.32 * (1 - step / 16));
      if (step >= 4 && step <= 12 && step % 2 === 0) {
        celesta.triggerAttackRelease(hz(SETTLE[(step - 4) / 2]), 1.4, time, 0.35);
      }
    } else if (phase === "cadence") {
      // Broad hits on each chord, and a roll into the arrival
      if (b === 24 && step === 0) swell(time, steps(32));
      drumHit(time, cell(b === 24 ? "X... .... X... ...." : "X... .... X... X.X.", step));
      if (b === 24 || step < 8) timpaniHit(time, chord, cell("R... .... R... ....", step));
      else timpaniRoll(time, timpaniNote(chord), 0.4 + (0.5 * (step - 8)) / 8);
      if (b === 25 && step >= 8) snareRoll(time, 0.3 + (0.5 * (step - 8)) / 8);
    } else {
      const grid = phase === "courage" ? "courage" : "triumph";
      drumHit(time, cell(DRUMS[grid], i2));
      timpaniHit(time, chord, cell(TIMPANI[grid], i2), 0.9);
      // A roll and a cymbal swell lead into the final statement
      if (b === 15 && step >= 8) snareRoll(time, 0.3 + (0.5 * (step - 8)) / 8);
      else if (cell(SNARE.triumph, i2) === "x") snareHit(time, 0.45);
      if (b === 14 && step === 0) swell(time, steps(32));
    }
  }

  function coda({ time, bar, step, section, position }) {
    const b = section.bar;
    const chord = chordHere(section, step);
    const swelling = b === 12 || b === 13; // bars 100-101: the final swell
    const last = b >= 14; // bars 102-103: the final hit and its echo
    harmony(time, section, step, position, {
      strings: b < 12 ? 0.5 : swelling ? 0.7 : 1,
      basses: b < 12 ? 0.5 : swelling ? 0.7 : 1,
      choir: b < 12 ? 0.6 : 0.9,
      trombones: swelling ? 0.7 : last ? 1 : 0,
      horns: swelling ? 0.7 : 0,
      bark: last,
      // The last chord is a hit: the brass lets go quickly, strings and
      // choir ring on into the fade
      hold: last ? 24 : Infinity,
      brassHold: 10,
    });

    // The star falls again; the celesta remembers the theme's opening,
    // the violins its next two bars, a distant horn calls, and the
    // violins end with the theme's last notes
    if (b === 0 && step === 0) starFall(time, chord);
    if (b < 2) celestaLine(THEME_MAJOR, b, step, time, { velocity: 0.5 });
    if (b === 2 || b === 3) violinLine(THEME_MAJOR, b, step, time, { shift: 12, velocity: 0.4 });
    if (b >= 4 && b < 8) hornLine(HORN_CALL, b - 4, step, time, section, { velocity: 0.5 });
    if (b >= 8 && b < 11) violinLine(CODA_LAST, b - 8, step, time, { shift: 12, velocity: 0.42 });
    if (b < 12) harpArp(time, section, bar, step, b < 8 ? 2 : 4, b < 8 ? 0.5 : 0.4);
    if (b >= 8 && b < 12) twinkle(time, section, bar, step, 0.25, 0.35);

    if (swelling) {
      // Everything grows (see the *_LEVEL lanes): ostinato, timpani roll,
      // snare roll, drums and a cymbal swell
      const p = ((b - 12) * 16 + step) / 32;
      ostinato(time, section, bar, step, OSTINATO.triumph, { velocity: 0.5 + 0.5 * p, double: p > 0.5 });
      timpaniRoll(time, timpaniNote(chord), 0.1 + 0.7 * p);
      if (b === 13) {
        snareRoll(time, 0.15 + (0.6 * step) / 16);
        drumHit(time, cell("X... x... X... x.x.", step), 0.5 + (0.5 * step) / 16);
      }
      if (b === 12 && step === 0) swell(time, steps(32));
    }
    if (b === 14 && step === 0) {
      // The final hit: the whole orchestra on E flat
      crashHit(time);
      drumHit(time, "X");
      strikeTimpani(time, 39, 0.9, 2); // Eb2
      stabChord(time, chord, 0.8, steps(4));
      brass(horns, [67, 70, 75], steps(10), time, 0.85, true); // G4 Bb4 Eb5
    }
  }

  const PLAY = { prologue, rising, storm, triumph, coda };

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;

      // Follow the automation lanes.
      const glide = steps(1);
      stringsTone.frequency.rampTo(STRINGS_CUTOFF(position), glide, time);
      stringsLevel.gain.rampTo(STRINGS_LEVEL(position), glide, time);
      spiccatoTone.frequency.rampTo(SPICCATO_CUTOFF(position), glide, time);
      spiccatoLevel.gain.rampTo(SPICCATO_LEVEL(position), glide, time);
      brassTone.frequency.rampTo(BRASS_CUTOFF(position), glide, time);
      brassLevel.gain.rampTo(BRASS_LEVEL(position), glide, time);
      choirLevel.gain.rampTo(CHOIR_LEVEL(position), glide, time);
      const vowel = VOWEL(position);
      formants.forEach((filter, i) => {
        filter.frequency.rampTo(VOWEL_OH[i] + (VOWEL_AH[i] - VOWEL_OH[i]) * vowel, glide, time);
      });
      fader.gain.rampTo(MASTER(position) * FADE(position), glide, time);

      PLAY[section.type]({ time, bar, step, section, position });
    }),
  );

  return dispose;
}
