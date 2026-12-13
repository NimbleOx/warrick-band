// ─────────────────────────────────────────────────────────────
//  Ember Drift: chillstep (melodic dubstep) in C# minor, 140 bpm half-time.
//
//  Watching embers float up from a campfire under the stars. The fire
//  crackles, and a soft felt piano plays the motif: three notes climbing
//  a chord like a spark lifting off, the last one left to hang. A
//  half-time beat drifts in, and the drops are weighty but smooth: a warm,
//  rounded wobble bass that sings its own slow line (its filter opens and
//  closes on quarter and half notes, no growls), a deep sine sub under it,
//  both ducking under the kick, and a soaring lead that carries the
//  piano's motif. The breakdown hands the tune to pitched vocal chops
//  (formant plucks), the second drop adds a counter-melody, and the piano
//  closes the song alone.
//
//  Form (bars):
//     0  Intro      piano motif and pads by the fire; a soft sub and rising
//                   "embers" (little high glows) from bar 8
//    16  Verse      a muffled half-time beat and the sub; hats at 24; a vocal
//                   chop hint at 30; the wobble bass is previewed from 32
//    40  Build      riser, snare roll, climbing piano arpeggios; the mix thins
//                   out and everything stops for a breath on the last beat
//    48  Drop 1     wobble, sub and the lead (the motif); at 64 the vocal chops
//                   take the tune over a busier bass line; at 72 the lead
//                   returns and reaches its peak while the chops answer; at the
//                   end the bass sinks an octave into ...
//    80  Breakdown  piano and pads; vocal chops from 88; a heartbeat from 96
//   104  Build 2    bigger: the roll starts at once and the lead climbs over it
//   112  Drop 2     busier drums, the lead and a new counter-melody floating
//                   above it; at 128 a slower switch (half-note wobbles, chops
//                   and a high piano); at 136 everything returns for the climax
//   152  Outro      the piano alone (the pad fading under it), and a rolled
//                   C#m9 at 164 that rings out while the fire crackles on
//
//  The piano and the crash cymbal are recordings (see
//  src/lib/samples.js); the rest is synthesized.
//
//  Like Gravity Well, one conductor (at the bottom) runs on every 16th
//  note and works everything out from the bar and step, so you can jump
//  to any section. Slow changes are automation lanes (see AUTOMATION).
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Ember Drift",
  description:
    "Half-time chillstep in C# minor: a felt piano motif, warm rounded wobbles over a deep sub, vocal chops and a soaring lead.",
  style: "Chillstep", // a short label for the song list
  bpm: 140,
  tags: ["chill", "melancholy", "bass-heavy", "half-time", "opus-5-5-extra"],
  length: 172, // bars, about 4:55
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Verse", start: 16, type: "verse" },
    { name: "Build", start: 40, type: "build" },
    {
      name: "Drop 1",
      start: 48,
      type: "drop",
      // One entry per 8-bar phrase: which lead line, bass line and groove
      // play, and what the vocal chops do ("lead" = the tune, "answer" =
      // short replies in the gaps).
      plan: [
        { lead: "A", bass: "A", drums: "A" },
        { lead: "A2", bass: "A", drums: "A" },
        { chops: "lead", bass: "B", drums: "A" },
        { lead: "A2", chops: "answer", bass: "B", drums: "A" },
      ],
    },
    { name: "Breakdown", start: 80, type: "breakdown" },
    { name: "Build 2", start: 104, type: "build", big: true },
    {
      name: "Drop 2",
      start: 112,
      type: "drop",
      plan: [
        { lead: "A", counter: "A", bass: "C", drums: "B" },
        { lead: "A2", counter: "A2", bass: "C", drums: "B" },
        { chops: "lead", piano: true, bass: "D", drums: "S" },
        { lead: "A", counter: "A", bass: "C", drums: "B" },
        { lead: "A2", counter: "A2", chops: "answer", bass: "C", drums: "B" },
      ],
    },
    { name: "Outro", start: 152, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
//   bass  the wobble's note (the sub plays it folded down to 37-75 Hz)
//   pad   the pad voicing          lh   the piano's left hand
//   arp   four chord tones for the build arpeggios and the embers
// (B#, the leading tone of C# minor, sounds as C.)
const CHORDS = {
  "C#m9": { bass: "C#2", pad: ["C#3", "G#3", "D#4", "E4"], lh: ["C#3", "G#3"], arp: ["G#4", "C#5", "D#5", "E5"] },
  Amaj9: { bass: "A1", pad: ["E3", "G#3", "B3", "C#4"], lh: ["A2", "E3"], arp: ["E4", "G#4", "B4", "C#5"] },
  "F#m9": { bass: "F#2", pad: ["E3", "A3", "C#4", "G#4"], lh: ["F#2", "C#3"], arp: ["F#4", "A4", "C#5", "E5"] },
  "G#7sus": { bass: "G#1", pad: ["F#3", "C#4", "D#4", "G#4"], lh: ["G#2", "D#3"], arp: ["G#4", "C#5", "D#5", "F#5"] },
  "G#7": { bass: "G#1", pad: ["F#3", "B#3", "D#4", "G#4"], lh: ["G#2", "D#3"], arp: ["G#4", "B#4", "D#5", "F#5"] },
  B6: { bass: "B1", pad: ["F#3", "B3", "D#4", "G#4"], lh: ["B2", "F#3"], arp: ["F#4", "G#4", "B4", "D#5"] },
  // The drop chords: closer voicings that sit above the bass
  "C#m": { bass: "C#2", pad: ["G#3", "B3", "C#4", "E4"], lh: ["C#3", "G#3"], arp: ["G#4", "C#5", "E5", "G#5"] },
  A: { bass: "A1", pad: ["A3", "C#4", "E4", "G#4"], lh: ["A2", "E3"], arp: ["A4", "C#5", "E5", "G#5"] },
  E: { bass: "E2", pad: ["G#3", "B3", "E4", "F#4"], lh: ["E2", "B2"], arp: ["G#4", "B4", "E5", "F#5"] },
  B: { bass: "B1", pad: ["F#3", "B3", "D#4", "F#4"], lh: ["B2", "F#3"], arp: ["F#4", "B4", "D#5", "F#5"] },
};

// One chord per bar. Chords last two bars, except the G#7sus → G#7 turn.
const PV = ["C#m9", "C#m9", "Amaj9", "Amaj9", "F#m9", "F#m9", "G#7sus", "G#7"]; // the fire: i VI iv V
const PD = ["C#m", "C#m", "A", "A", "E", "E", "B", "B"]; // the drift: i VI III VII
const PB = ["Amaj9", "Amaj9", "B6", "B6", "C#m9", "C#m9", "G#7sus", "G#7"]; // the climb: VI VII i V
const PROGRESSIONS = {
  intro: PV,
  verse: PV,
  build: PB,
  drop: PD,
  breakdown: PV,
  // Twice round, then Amaj9 settling onto C#m9 for the last chord
  outro: [...PV, ...PV.slice(0, 4), ...Array(8).fill("C#m9")],
};

// ── Melodies ─────────────────────────────────────────────────
// One token per 16th note, one line per bar: a note name starts a note,
// "-" holds it, "." is silence (see lineAt in music.js).
// The motif is the rhythm 3 + 3 + 10 sixteenths: a spark lifting off.
const REST = ". . . . . . . . . . . . . . . .";

const PIANO = {
  // The motif, plain (over PV)
  A: [
    "C#5 - - E5 - - G#5 - - - - - - - . .",
    "D#5 - - E5 - - B4 - - - - - - - . .",
    "C#5 - - E5 - - A5 - - - - - - - . .",
    "G#5 - - E5 - - B4 - - - - - - - . .",
    "C#5 - - F#5 - - A5 - - - - - - - . .",
    "G#5 - - F#5 - - C#5 - - - - - - - . .",
    "C#5 - - D#5 - - G#5 - - - - - - - . .",
    "F#5 - - D#5 - - B#4 - - - - - - - . .",
  ],
  // The motif with sparks flying off the end of each bar (over PV)
  B: [
    "C#5 - - E5 - - G#5 - - - B5 - G#5 - E5 -",
    "D#5 - - E5 - - B4 - - - . . G#4 - B4 -",
    "C#5 - - E5 - - A5 - - - C#6 - A5 - E5 -",
    "G#5 - - E5 - - B4 - - - . . C#5 - E5 -",
    "C#5 - - F#5 - - A5 - - - C#6 - A5 - F#5 -",
    "G#5 - - F#5 - - C#5 - - - . . E5 - F#5 -",
    "C#5 - - D#5 - - G#5 - - - B5 - G#5 - F#5 -",
    "F#5 - - D#5 - - B#4 - - - D#5 - G#5 - . .",
  ],
  // The motif over the drop chords (PD), played an octave up in Drop 2
  D: [
    "C#5 - - E5 - - G#5 - - - - - - - . .",
    "D#5 - - E5 - - B4 - - - - - - - . .",
    "C#5 - - E5 - - A5 - - - - - - - . .",
    "G#5 - - E5 - - B4 - - - - - - - . .",
    "B4 - - E5 - - G#5 - - - - - - - . .",
    "F#5 - - E5 - - B4 - - - - - - - . .",
    "B4 - - D#5 - - F#5 - - - - - - - . .",
    "A5 - - F#5 - - D#5 - - - - - - - . .",
  ],
};

// The lead (over PD). A climbs the motif up the chords; A2 answers it
// and reaches the peak (E6) in its fifth bar.
const LEAD = {
  A: [
    "C#5 - - E5 - - G#5 - - - - - F#5 - E5 -",
    "D#5 - - - - - - - . . C#5 - D#5 - E5 -",
    "C#5 - - E5 - - A5 - - - - - G#5 - E5 -",
    "F#5 - - - - - - - . . E5 - F#5 - G#5 -",
    "E5 - - G#5 - - B5 - - - - - A5 - G#5 -",
    "F#5 - - - - - E5 - - - - - D#5 - E5 -",
    "D#5 - - F#5 - - B5 - - - - - C#6 - B5 -",
    "F#5 - - - - - - - D#5 - - - E5 - D#5 -",
  ],
  A2: [
    "C#5 - - E5 - - G#5 - - - - - B5 - G#5 -",
    "E5 - - - - - - - D#5 - - - C#5 - E5 -",
    "C#5 - - E5 - - C#6 - - - - - B5 - A5 -",
    "G#5 - - - - - - - . . E5 - G#5 - A5 -",
    "E5 - - G#5 - - E6 - - - - - D#6 - B5 -",
    "C#6 - - - - - B5 - - - - - G#5 - - -",
    "D#5 - - F#5 - - D#6 - - - - - C#6 - B5 -",
    "B5 - - - - - - - A5 - - - G#5 - F#5 -",
  ],
  // Build 2: long notes climbing over the snare roll (over PB)
  BUILD: [
    REST, REST, REST, REST,
    "C#5 - - - - - - - - - - - - - - -",
    "E5 - - - - - - - - - - - - - - -",
    "G#5 - - - - - - - - - - - - - - -",
    "B#5 - - - - - - - - - - - . . . .",
  ],
};

// The counter-melody in Drop 2: it moves while the lead holds a note,
// mostly in sixths above it, and dips below for the lead's peak.
const COUNTER = {
  A: [
    ". . . . . . . . E6 - - - D#6 - C#6 -",
    "B5 - - - G#5 - - - . . . . . . . .",
    ". . . . . . . . E6 - - - B5 - C#6 -",
    "C#6 - - - A5 - - - . . . . . . . .",
    ". . . . . . . . G#6 - - - F#6 - E6 -",
    "D#6 - - - B5 - - - . . . . . . . .",
    ". . . . . . . . F#6 - - - E6 - D#6 -",
    "D#6 - - - B5 - - - A5 - - - . . . .",
  ],
  A2: [
    ". . . . . . . . E6 - - - D#6 - E6 -",
    "G#5 - - - - - - - B5 - - - . . . .",
    ". . . . . . . . A5 - - - G#5 - E5 -",
    "E6 - - - C#6 - - - . . . . . . . .",
    ". . . . . . . . G#5 - - - B5 - G#5 -",
    "E5 - - - - - G#5 - - - - - B5 - - -",
    ". . . . . . . . F#5 - - - A5 - B5 -",
    "D#6 - - - - - - - C#6 - - - B5 - - -",
  ],
};

// Vocal chops: stuttered syllables (E5 . E5 .) and little sighs. Odd lines
// are the call; even lines are short replies, which also serve as the
// chops' "answers" to the lead in the drops.
const CHOPS = {
  PV: [
    "E5 . E5 . G#5 - . E5 . . D#5 - C#5 - . .",
    ". . . . . . B4 . C#5 - . . . . . .",
    "E5 . E5 . A5 - . E5 . . G#5 - E5 - . .",
    ". . . . . . C#5 . B4 - . . . . . .",
    "F#5 . F#5 . A5 - . F#5 . . G#5 - E5 - . .",
    ". . . . . . C#5 . E5 - . . . . . .",
    "D#5 . D#5 . G#5 - . F#5 . . D#5 - C#5 - . .",
    ". . . . . . G#4 . B#4 - D#5 - . . . .",
  ],
  PD: [
    "E5 . E5 . G#5 - . E5 . . D#5 - C#5 - . .",
    ". . . . . . B4 . C#5 - . . . . . .",
    "E5 . E5 . A5 - . E5 . . G#5 - E5 - . .",
    ". . . . . . C#5 . B4 - . . . . . .",
    "E5 . E5 . B5 - . G#5 . . F#5 - E5 - . .",
    ". . . . . . B4 . E5 - . . . . . .",
    "D#5 . D#5 . B5 - . F#5 . . D#5 - C#5 - . .",
    ". . . . . . F#4 . B4 - D#5 - F#5 - . .",
  ],
};

// Formants (Hz) of the vowels the chops sing: oh, ah, eh, oo
const VOWELS = {
  o: [560, 1000, 2800],
  a: [850, 1250, 2850],
  e: [700, 1950, 2900],
  u: [400, 900, 2650],
};

// ── Wobble bass lines (over PD) ──────────────────────────────
// One token per 16th: a note name with a wobble rate on the end,
//   h  the filter opens and closes once every half note (slow, "wooow")
//   q  once every quarter note ("wow wow")
//   o  held open, no wobble (a smooth sustained note that glides)
// "-" holds the note, "." is silence. The sub doubles every note.
const WOBBLE = {
  // Drop 1: slow half-note sighs, then a little walk to the next chord
  A: [
    "C#2h - - - - - - - - - - - - - . .",
    "C#2q - - - - - - - B1q - - - G#1q - - -",
    "A1h - - - - - - - - - - - - - . .",
    "A1q - - - - - - - C#2q - - - E2q - - -",
    "E2h - - - - - - - - - - - - - . .",
    "E2q - - - - - - - G#2q - - - F#2q - - -",
    "B1h - - - - - - - - - - - - - . .",
    "B1q - - - D#2q - - - F#2q - - - A2o - - -",
  ],
  // Drop 1, second half: busier, singing up an octave
  B: [
    "C#2q - - - - - - - C#3q - - - B2q - - -",
    "G#2h - - - - - - - E2q - - - D#2q - - -",
    "A1q - - - - - - - A2q - - - G#2q - - -",
    "E2h - - - - - - - C#2q - - - B1q - - -",
    "E2q - - - - - - - E3q - - - D#3q - - -",
    "B2h - - - - - - - G#2q - - - F#2q - - -",
    "B1q - - - - - - - B2q - - - A2q - - -",
    "F#2q - - - G#2q - - - A2q - - - B2o - - -",
  ],
  // Drop 2: octave leaps and more quarter-note wobbles
  C: [
    "C#2q - - - - - - - C#3q - - - G#2q - - -",
    "C#2q - - - E2q - - - G#2h - - - - - - -",
    "A1q - - - - - - - A2q - - - E2q - - -",
    "A1q - - - C#2q - - - E2h - - - - - - -",
    "E2q - - - - - - - E3q - - - B2q - - -",
    "E2q - - - G#2q - - - B2h - - - - - - -",
    "B1q - - - - - - - B2q - - - F#2q - - -",
    "B1q - - - D#2q - - - F#2q - - - A2o - - -",
  ],
  // Drop 2's switch: long, breathing half-note wobbles
  D: [
    "C#2h - - - - - - - - - - - - - - -",
    "C#2h - - - - - - - E2h - - - - - . .",
    "A1h - - - - - - - - - - - - - - -",
    "A1h - - - - - - - C#2h - - - - - . .",
    "E2h - - - - - - - - - - - - - - -",
    "E2h - - - - - - - G#2h - - - - - . .",
    "B1h - - - - - - - - - - - - - - -",
    "B1h - - - - - - - D#2o - - - - - - -",
  ],
};

// ── Drums ────────────────────────────────────────────────────
// x = hit, o = soft hit, one character per 16th. Half-time: the snare
// lands on beat 3. Lists alternate bar by bar.
const GROOVES = {
  // The verse: kick and the big snare, hats join halfway
  verse: {
    kick: ["x... .... .... ....", "x... .... ..o. ...."],
    snare: [".... .... x... ...."],
    hats: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. ..xo"],
  },
  // Drop 1
  A: {
    kick: ["x... .... .... ....", "x... .... ..x. ...."],
    snare: [".... .... x... ....", ".... .... x... ..o."],
    hats: ["x.x. x.x. x.x. x.x.", "x.x. x.x. x.x. x.xo"],
  },
  // Drop 2: a pushier kick and 16th-note hats
  B: {
    kick: ["x... ..x. .... ....", "x... .... ..x. .x.."],
    snare: [".... .... x... ....", ".... .... x... o..o"],
    hats: ["x.o. x.o. x.oo x.o.", "x.o. x.oo x.o. xoxo"],
  },
  // Drop 2's switch: room to breathe
  S: {
    kick: ["x... .... .... ....", "x... .... .... ..o."],
    snare: [".... .... x... ...."],
    hats: ["x... x... x... x...", "x... x... x... x.o."],
  },
};

// Fills for the last bar of a phrase
const FILLS = {
  small: { kick: ["x... .... .... ...."], snare: [".... .... x... o.oo"], hats: ["x.x. x.x. x... ...."] },
  big: { kick: ["x... .... ..x. ...."], snare: [".... .... x.o. xoxx"], hats: ["x.x. x.x. .... ...."] },
};

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor follows these on every 16th note.
// Repeating a bar makes an instant jump (smoothed over one 16th).

// Pad brightness: opens through each build, darker in the quiet parts
const PAD_CUTOFF = automation(
  [
    [0, 650], [16, 1300], [40, 1800], [47.75, 4200], [48, 3600],
    [80, 3600], [80, 1000], [96, 1800], [104, 2000], [111.75, 4400], [112, 3800],
    [152, 3800], [152, 2200], [172, 600],
  ],
  { exponential: true },
);

// Pad level: fuller while the piano is alone (intro, outro), tucked under
// the bass and lead in the drops
const PAD_LEVEL = automation([
  [0, 1.4], [8, 1.4], [16, 0.9], [40, 0.9], [48, 0.6], [80, 0.6], [80, 1], [104, 1], [112, 0.6],
  [152, 0.6], [152, 0.9], [156, 1.05],
]);

// Sub level: the intro's drone fades in over two bars, the outro's fades out
const SUB_LEVEL = automation([[0, 0], [8, 0], [10, 1], [154, 1], [156, 0]]);

// Drums: muffled when the beat first drifts in (and in the breakdown's
// heartbeat), fully open in the drops
const BEAT_CUTOFF = automation(
  [
    [16, 700], [24, 2200], [32, 9000], [48, 16000],
    [80, 16000], [80, 1400], [96, 1400], [104, 3500], [112, 16000],
    [152, 16000], [152, 900],
  ],
  { exponential: true },
);

// How far the wobble's filter opens (Hz): a shy preview in the verse,
// rising through the builds, warmest in Drop 2
const WOBBLE_OPEN = automation(
  [
    [32, 400], [40, 500], [44, 600], [47.75, 1300], [48, 1300], [64, 1450],
    [104, 600], [111.75, 1400], [112, 1400], [136, 1600],
  ],
  { exponential: true },
);

// Thins the whole mix out at the end of each build, so the drop lands
const MIX_HIGHPASS = automation(
  [[0, 20], [46, 20], [47.75, 260], [48, 20], [110, 20], [111.75, 300], [112, 20]],
  { exponential: true },
);

// The campfire (crackle and a low roar): by the fire in the quiet parts
const FIRE = automation([
  [0, 1], [16, 0.8], [28, 0.25], [36, 0],
  [80, 0], [80, 0.8], [96, 0.6], [104, 0],
  [152, 0], [152, 0.5], [158, 1],
]);

// The very end: a slow fade under the last chord
const FADE = automation([[0, 1], [166, 1], [172, 0.04]], { exponential: true });

// Overall trim (about -1.7 dB): a calm chillstep level with room for peaks
const MASTER_LEVEL = 0.82;

// ── Helpers ──────────────────────────────────────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();
const pick = (list, i) => list[i % list.length];

// A small deterministic hash (0-1), so "random" details are the same
// every time a bar plays.
function hash(bar, step, salt = 0) {
  let h = (bar * 374761393 + step * 668265263 + salt * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// The sub plays every bass note folded into 37-75 Hz: deep, never mud.
function subOf(note) {
  let f = Tone.Frequency(note).toFrequency();
  while (f >= 75) f /= 2;
  while (f < 37) f *= 2;
  return f;
}

function chordNameAt(bar) {
  const section = sectionAt(info, Math.max(0, Math.min(bar, info.length - 1)));
  const progression = PROGRESSIONS[section.type];
  return progression[section.bar % progression.length];
}
const chordAt = (bar) => CHORDS[chordNameAt(bar)];

// A chord starts on the first bar of a section or when the chord changes.
const chordStarts = (bar) => sectionAt(info, bar).bar === 0 || chordNameAt(bar) !== chordNameAt(bar - 1);
function chordBars(bar) {
  let n = 1;
  while (bar + n < info.length && !chordStarts(bar + n)) n++;
  return n;
}

const isLastBar = (section) => section.bar === section.bars - 1;

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["piano", "drums"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { piano: -7, crash: -27 };

export function createSong() {
  const { add, dispose } = collector();
  let first = true; // the first 16th of this playback (held sounds start here)

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumBus ─→ drumTone ───────┐
  //   sub, wobble ─→ bassDuck ────────────┤
  //   pad, piano, chops, lead, effects ───┼→ mix ─→ glue ─→ mixHighpass ─→ fade ─→ speakers
  //   reverb and echo returns ────────────┘
  // bassDuck dips on every kick (and a little on the snare) so the low end
  // never piles up.
  const fade = add(new Tone.Gain(MASTER_LEVEL).toDestination());
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20 }).connect(fade));
  const glue = add(
    new Tone.Compressor({ threshold: -14, ratio: 2, knee: 8, attack: 0.03, release: 0.3 }).connect(mixHighpass),
  );
  const mix = add(new Tone.Gain(1).connect(glue));

  // One shared reverb (big and soft) and one dotted-8th echo, fed by sends.
  // Both returns are lowpassed so the tails stay warm.
  const reverb = add(new Tone.Reverb({ decay: 5.5, preDelay: 0.04, wet: 1 }));
  reverb.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 200 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 })),
    mix,
  );
  const reverbSend = (amount) => add(new Tone.Gain(amount).connect(reverb));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2800, rolloff: -12 }));
  echo.chain(echoTone, mix);
  echoTone.connect(reverbSend(0.3));
  const echoSend = (amount) => add(new Tone.Gain(amount).connect(echo));

  // ── Drums ───────────────────────────────────────────────────
  const drumBus = add(new Tone.Gain(1));
  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 700, rolloff: -12 }).connect(mix));
  drumBus.connect(drumTone);

  // Kick: soft attack, round body, tuned to G# (the fifth of the key)
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 5,
      envelope: { attack: 0.001, decay: 0.42, sustain: 0, release: 0.08 },
      volume: -10.5,
    }).connect(drumBus),
  );

  // Snare: noise through a steep lowpass (no fizz) plus a short tuned body,
  // with a big send into the reverb
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -24 }).connect(drumBus));
  snareTone.connect(reverbSend(0.55));
  const snareNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.22, sustain: 0, release: 0.05 },
      volume: -14,
    }),
  );
  snareNoise.chain(add(new Tone.Filter({ type: "highpass", frequency: 280 })), snareTone);
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.05 },
      volume: -15,
    }).connect(drumBus),
  );
  snareBody.connect(reverbSend(0.15));

  // Hats: short, quiet ticks of noise above 8 kHz
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.02 },
      volume: -31,
    }),
  );
  hatSynth.chain(add(new Tone.Filter({ type: "highpass", frequency: 8000 })), drumBus);

  // ── Bass ────────────────────────────────────────────────────
  const bassDuck = add(new Tone.Gain(1).connect(mix));

  // Smooth sidechain: dips just before the hit and eases back up.
  function duck(time, depth, recover) {
    const g = bassDuck.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.012));
    g.linearRampToValueAtTime(depth, time);
    g.linearRampToValueAtTime(depth, time + 0.03);
    g.linearRampToValueAtTime(1, time + recover);
  }

  // Sub: a pure sine, felt more than heard
  const sub = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.015, decay: 0.1, sustain: 1, release: 0.12 },
      portamento: 0.02,
      volume: -15,
    }),
  );
  const subLevel = add(new Tone.Gain(0).connect(bassDuck)); // follows SUB_LEVEL
  sub.connect(subLevel);

  // Wobble: three gently detuned saws through a soft lowpass (low Q, so
  // it says "wow", not "yow") that opens and closes in time with the beat,
  // a touch of warmth, and a second lowpass that rounds off the top. A
  // highpass leaves the deepest octave to the sub.
  const WOBBLE_CLOSED = 170;
  const wobbleFilter = add(new Tone.Filter({ type: "lowpass", frequency: WOBBLE_CLOSED, rolloff: -24, Q: 1.6 }));
  const wobbleWarmth = add(new Tone.Distortion({ distortion: 0.12, oversample: "4x" }));
  const wobbleTone = add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -12 }));
  const wobble = add(
    new Tone.Synth({
      oscillator: { type: "fatsawtooth", count: 3, spread: 18 },
      envelope: { attack: 0.012, decay: 0.05, sustain: 1, release: 0.09 },
      portamento: 0.035,
      volume: -14,
    }),
  );
  wobble.chain(wobbleFilter, wobbleWarmth, wobbleTone, add(new Tone.Filter({ type: "highpass", frequency: 100 })), bassDuck);

  // One wobble note: every move of the filter is a ramp, never a jump.
  function bassNote(token, time, length, open, subLevel = 1) {
    const note = token.slice(0, -1);
    const rate = token.at(-1);
    const f = wobbleFilter.frequency;
    f.cancelAndHoldAtTime(time);
    if (rate === "o") {
      f.exponentialRampToValueAtTime(open * 0.55, time + 0.06);
    } else {
      const period = steps(rate === "q" ? 4 : 8);
      const end = time + length;
      f.exponentialRampToValueAtTime(WOBBLE_CLOSED, time + 0.02);
      for (let t = time; t + period * 0.4 < end; t += period) {
        const peak = t + period * 0.4;
        f.exponentialRampToValueAtTime(open, peak);
        f.exponentialRampToValueAtTime(WOBBLE_CLOSED, Math.max(peak + 0.03, Math.min(t + period, end)));
      }
    }
    wobble.triggerAttackRelease(note, length, time);
    sub.triggerAttackRelease(subOf(note), length, time, subLevel);
  }

  // The wobble bends (up into a drop, or down at the end of Drop 1), then
  // its pitch is put back once it has gone quiet.
  function bend(note, time, length, cents, open, closeTo) {
    const f = wobbleFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(open, time + 0.05);
    f.exponentialRampToValueAtTime(closeTo, time + length);
    const d = wobble.detune;
    d.cancelAndHoldAtTime(time);
    d.linearRampToValueAtTime(cents, time + length);
    d.linearRampToValueAtTime(cents, time + length + 0.12);
    d.linearRampToValueAtTime(0, time + length + 0.17);
    wobble.triggerAttackRelease(note, length, time);
  }

  // Sub on its own: long held roots in the quiet sections
  function drone(time, bar, step, velocity) {
    if (step !== 0 || !(chordStarts(bar) || first)) return;
    sub.triggerAttackRelease(subOf(chordAt(bar).bass), steps(16 * chordBars(bar)) - 0.08, time, velocity);
  }

  // ── Drum hits ───────────────────────────────────────────────
  function kick(time, velocity = 1) {
    kickSynth.triggerAttackRelease("G#1", "8n", time, velocity);
    duck(time, 1 - 0.78 * velocity, 0.3); // wobble and sub drop to about a fifth
  }
  function snare(time, velocity = 1, pitch = "E3") {
    snareNoise.triggerAttackRelease("16n", time, velocity);
    snareBody.triggerAttackRelease(pitch, "16n", time, velocity);
    duck(time, 1 - 0.3 * velocity, 0.16);
  }
  const hat = (time, velocity = 1) => hatSynth.triggerAttackRelease("32n", time, velocity);

  function drums(time, step, groove, index, level = 1, hats = true) {
    const k = hit(pick(groove.kick, index), step);
    const s = hit(pick(groove.snare, index), step);
    const h = hats ? hit(pick(groove.hats, index), step) : 0;
    if (s) snare(time, s * level);
    if (k) kick(time, k * level); // after the snare, so the kick's deeper duck wins
    if (h) hat(time, h * level);
  }

  // ── Pads: lush detuned saws, lowpassed, through a slow stereo chorus ──
  const padFilter = add(new Tone.Filter({ type: "lowpass", frequency: 650, rolloff: -24 }));
  const padLevel = add(new Tone.Gain(0.9));
  const padChorus = add(new Tone.Chorus({ frequency: 0.5, delayTime: 4.5, depth: 0.6, spread: 180, wet: 0.5 }).start());
  const pad = add(
    new Tone.PolySynth({
      voice: Tone.Synth,
      maxPolyphony: 16,
      options: {
        oscillator: { type: "fatsawtooth", count: 3, spread: 30 },
        envelope: { attack: 0.9, decay: 1, sustain: 0.75, release: 2.8 },
      },
      volume: -22,
    }),
  );
  pad.chain(padFilter, padLevel, padChorus, mix);
  padChorus.connect(reverbSend(0.45));

  function padChord(time, bar, step, velocity) {
    if (step !== 0 || !(chordStarts(bar) || first)) return;
    pad.triggerAttackRelease(chordAt(bar).pad, steps(16 * chordBars(bar)) - 0.05, time, velocity);
  }

  // ── Piano: a felt piano (played softly, darkened), with plenty of
  //    reverb and a little echo for air ───────────────────────────
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 3800, rolloff: -12 }).connect(mix));
  pianoTone.connect(reverbSend(0.4));
  pianoTone.connect(echoSend(0.16));
  const piano = add(sampler("piano", { release: 1.6, volume: VOLUME.piano }));
  piano.connect(pianoTone);

  // The motif in the right hand; the left hand strikes root and fifth
  // when the chord changes. Notes ring on a little, like a held pedal.
  function pianoMotif(time, bar, step, line, { octave = 0, level = 1, leftHand = true } = {}) {
    if (leftHand && step === 0 && (chordStarts(bar) || first)) {
      piano.triggerAttackRelease(chordAt(bar).lh, steps(16 * chordBars(bar) - 2), time, 0.5 * level);
    }
    const n = lineAt(line, step);
    if (!n) return;
    const velocity = level * (0.42 + 0.16 * hash(bar, step, 5));
    piano.triggerAttackRelease(transpose(n.note, octave), steps(Math.max(n.length, 8)), time, velocity);
  }

  // ── Vocal chops: a saw through three bandpass filters tuned to the
  //    formants of a vowel. Moving the filters between notes makes it
  //    "sing" oh / ah / eh / oo; a short envelope makes it a pluck. ──
  const chopTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 }).connect(mix));
  chopTone.connect(reverbSend(0.35));
  chopTone.connect(echoSend(0.22));
  const formants = [
    { Q: 5, gain: 1 },
    { Q: 6, gain: 0.55 },
    { Q: 7, gain: 0.3 },
  ].map(({ Q, gain }, i) => {
    const filter = add(new Tone.Filter({ type: "bandpass", frequency: VOWELS.a[i], Q }));
    filter.connect(add(new Tone.Gain(gain).connect(chopTone)));
    return filter;
  });
  const chop = add(
    new Tone.Synth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.005, decay: 0.2, sustain: 0.25, release: 0.1 },
      portamento: 0.012,
      volume: -2,
    }),
  );
  chop.fan(...formants);

  function chopNote(note, time, length, vowel, velocity = 1) {
    VOWELS[vowel].forEach((freq, i) => {
      formants[i].frequency.cancelAndHoldAtTime(time);
      formants[i].frequency.exponentialRampToValueAtTime(freq, time + 0.03);
    });
    // a little scoop up into each note, like a sung syllable
    chop.detune.cancelAndHoldAtTime(time);
    chop.detune.linearRampToValueAtTime(-40, time + 0.004);
    chop.detune.linearRampToValueAtTime(0, time + 0.05);
    chop.triggerAttackRelease(note, length, time, velocity);
  }

  function chopLine(time, bar, step, line, velocity = 1) {
    const n = lineAt(line, step);
    if (!n) return;
    const vowel = "oaeu"[Math.floor(hash(bar, step, 9) * 4)];
    chopNote(n.note, time, steps(n.length) * 0.8, vowel, velocity * (0.85 + 0.15 * hash(bar, step, 10)));
  }

  // ── Lead: a singing saw, lowpassed, with vibrato that blooms on long
  //    notes and a short glide between notes ────────────────────
  const leadTone = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -24, Q: 0.8 }).connect(mix));
  leadTone.connect(echoSend(0.22));
  leadTone.connect(reverbSend(0.35));
  const lead = add(
    new Tone.Synth({
      oscillator: { type: "fatsawtooth", count: 3, spread: 14 },
      envelope: { attack: 0.03, decay: 0.4, sustain: 0.8, release: 0.45 },
      portamento: 0.05,
      volume: -16,
    }),
  );
  lead.connect(leadTone);
  const vibrato = add(new Tone.LFO({ frequency: 5.2, min: -20, max: 20, amplitude: 0 }).start());
  vibrato.connect(lead.detune);

  function leadLine(time, step, line, velocity = 1) {
    const n = lineAt(line, step);
    if (!n) return;
    const length = steps(n.length);
    lead.triggerAttackRelease(n.note, length * 0.92, time, velocity);
    const a = vibrato.amplitude;
    a.cancelAndHoldAtTime(time);
    a.linearRampToValueAtTime(0, time + 0.03);
    if (length > 0.35) {
      a.linearRampToValueAtTime(0, time + 0.2);
      a.linearRampToValueAtTime(1, time + Math.min(0.7, length));
    }
  }

  // ── Counter: a soft triangle "glow", used for the Drop 2 counter-melody
  //    and for the embers (little rising figures) in the quiet parts ──
  const counterTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 }).connect(mix));
  counterTone.connect(echoSend(0.35));
  counterTone.connect(reverbSend(0.4));
  const counter = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.015, decay: 0.5, sustain: 0.45, release: 0.7 },
      portamento: 0.02,
      volume: -20,
    }),
  );
  counter.connect(counterTone);

  function counterLine(time, step, line, velocity = 1) {
    const n = lineAt(line, step);
    if (n) counter.triggerAttackRelease(n.note, steps(n.length) * 0.9, time, velocity);
  }

  // Embers: now and then, three notes of the chord float upward.
  function embers(time, bar, step, chance = 0.4) {
    if (step % 8 !== 4 || hash(bar, step, 11) > chance) return;
    const arp = chordAt(bar).arp;
    const from = Math.floor(hash(bar, step, 12) * 2);
    for (let i = 0; i < 3; i++) {
      counter.triggerAttackRelease(transpose(arp[from + i], 12), steps(1.5), time + steps(i), 0.3 + i * 0.08);
    }
  }

  // ── The campfire: crackling pops and a low, soft roar ──────────
  const fireLevel = add(new Tone.Gain(0).connect(mix));
  const crackleLevel = add(new Tone.Gain(0).connect(mix));
  crackleLevel.connect(reverbSend(0.12));
  const crackle = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.02 },
      volume: -21,
    }),
  );
  crackle.chain(
    add(new Tone.Filter({ type: "bandpass", frequency: 2400, Q: 0.7 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })),
    crackleLevel,
  );
  add(new Tone.Noise({ type: "brown", volume: -18 }).start()).chain(
    add(new Tone.Filter({ type: "bandpass", frequency: 400, Q: 0.6 })),
    fireLevel,
  );

  // Some bars crackle more than others, like a real fire.
  function crackles(time, bar, step) {
    const density = 0.2 + 0.3 * hash(bar, 0, 21);
    if (hash(bar, step, 3) > density) return;
    const velocity = 0.25 + 0.75 * hash(bar, step, 6) ** 2;
    crackle.triggerAttackRelease(0.02, time + steps(hash(bar, step, 4) * 0.8), velocity);
  }

  // ── Transition effects ──────────────────────────────────────
  // Crash: dark and washy, mostly reverb
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -24 }).connect(mix));
  crashTone.connect(reverbSend(0.5));
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  crashes.chain(add(new Tone.Filter({ type: "highpass", frequency: 400 })), crashTone);
  const crashHit = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // Boom: the deep thud under the first beat of a drop
  const boom = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.5,
      octaves: 4,
      envelope: { attack: 0.002, decay: 2.2, sustain: 0, release: 0.4 },
      volume: -15,
    }).connect(mix),
  );

  // Sweep: one noise voice for the riser (builds), the swell (a reversed
  // cymbal into a new section) and the downlifter (after a drop)
  const sweepFilter = add(new Tone.Filter({ type: "bandpass", frequency: 400, Q: 1.2 }));
  const sweepLevel = add(new Tone.Gain(0).connect(mix));
  sweepLevel.connect(reverbSend(0.4));
  const sweep = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.5, decay: 0.1, sustain: 1, release: 0.3 },
      volume: -12,
    }),
  );
  // (a steep lowpass keeps the riser's top end smooth)
  sweep.chain(sweepFilter, add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -24 })), sweepLevel);

  function swell(time, length, level = 0.5) {
    Object.assign(sweep.envelope, { attack: length, attackCurve: "exponential", sustain: 1, release: 0.05 });
    sweepLevel.gain.cancelAndHoldAtTime(time);
    sweepLevel.gain.linearRampToValueAtTime(level, time + 0.02);
    sweepFilter.frequency.cancelAndHoldAtTime(time);
    sweepFilter.frequency.exponentialRampToValueAtTime(600, time + 0.02);
    sweepFilter.frequency.exponentialRampToValueAtTime(5000, time + length);
    sweep.triggerAttackRelease(length, time);
  }

  function downlifter(time, length, level = 0.5) {
    Object.assign(sweep.envelope, { attack: 0.02, attackCurve: "linear", decay: length, sustain: 0, release: 0.1 });
    sweepLevel.gain.cancelAndHoldAtTime(time);
    sweepLevel.gain.linearRampToValueAtTime(level, time + 0.02);
    sweepFilter.frequency.cancelAndHoldAtTime(time);
    sweepFilter.frequency.exponentialRampToValueAtTime(5000, time + 0.02);
    sweepFilter.frequency.exponentialRampToValueAtTime(250, time + length);
    sweep.triggerAttackRelease(length, time);
  }

  function riserStart(time) {
    Object.assign(sweep.envelope, { attack: 0.5, attackCurve: "linear", sustain: 1, release: 0.05 });
    sweepLevel.gain.cancelAndHoldAtTime(time);
    sweepLevel.gain.linearRampToValueAtTime(0.08, time + 0.02);
    sweep.triggerAttack(time);
  }

  function impact(time) {
    boom.triggerAttackRelease("C#1", "2n", time, 0.9);
    crashHit(time, 1);
  }

  // After a drop: a soft crash and a long downward sweep fill the space.
  function wash(time, level = 0.7) {
    crashHit(time, level * 0.8);
    downlifter(time, steps(32), level * 0.6);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.

  function intro({ time, bar, step, section }) {
    padChord(time, bar, step, 0.85);
    const level = section.bar < 8 ? 1.25 : 1.1;
    pianoMotif(time, bar, step, (section.bar < 8 ? PIANO.A : PIANO.B)[section.bar % 8], { level });
    if (section.bar >= 8) {
      drone(time, bar, step, 0.4); // fades in over two bars (SUB_LEVEL)
      embers(time, bar, step);
    }
    if (isLastBar(section) && step === 0) swell(time, steps(16), 0.4);
  }

  function verse({ time, bar, step, section }) {
    if (section.bar === 0 && step === 0) crashHit(time, 0.35);
    padChord(time, bar, step, 0.7);
    const motif = section.bar >= 8 && section.bar < 16 ? PIANO.B : PIANO.A;
    pianoMotif(time, bar, step, motif[section.bar % 8], { level: 0.85 });

    // The beat drifts in: soft at first, firmer as the lowpass opens
    const level = 0.6 + 0.3 * Math.min(1, section.bar / 16);
    if (isLastBar(section)) drums(time, step, FILLS.small, 0, level);
    else drums(time, step, GROOVES.verse, section.bar, level, section.bar >= 8);

    // The sub alone at first, then a shy preview of the wobble
    if (step === 0) {
      const chord = chordAt(bar);
      if (section.bar < 16) sub.triggerAttackRelease(subOf(chord.bass), steps(14), time, 0.75);
      else bassNote(chord.bass + "h", time, steps(14), WOBBLE_OPEN(bar), 0.8);
    }

    // A hint of the vocal chops before the build
    const hint = [14, 15, 22, 23].includes(section.bar);
    if (hint) chopLine(time, bar, step, CHOPS.PV[section.bar % 8], 0.55);
  }

  function build({ time, bar, step, section, progress }) {
    const chord = chordAt(bar);
    const sb = section.bar;

    // The breath before the drop: everything stops on the last beat,
    // except one sung "ah" that rings into the silence.
    if (isLastBar(section) && step >= 12) {
      if (step === 12) {
        sweep.triggerRelease(time);
        pad.releaseAll(time);
        chopNote("G#5", time, steps(4), "a", 0.9);
      }
      return;
    }

    if (sb === 0 && step === 0) crashHit(time, 0.35);
    if (step === 0 && (sb === 0 || first)) riserStart(time);
    sweepFilter.frequency.rampTo(350 * 2 ** (progress * 3.4), steps(1), time);
    sweepLevel.gain.rampTo(0.08 + 0.4 * progress ** 2, steps(1), time);

    padChord(time, bar, step, 0.75);

    // Piano arpeggios: 8ths, an octave higher halfway, 16ths in the last bar
    const every = sb === 7 ? 1 : 2;
    if (step % every === 0) {
      const note = transpose(chord.arp[(step / every) % 4], sb >= 4 ? 12 : 0);
      piano.triggerAttackRelease(note, steps(2), time, 0.22 + 0.3 * progress);
    }

    // Drums: the groove, then four-on-the-floor under a snare roll that
    // speeds up (a hit every n 16ths), doubling to 32nds at the very end.
    const roll = section.big ? [4, 4, 2, 2, 1, 1, 1, 1] : [0, 0, 4, 4, 2, 2, 1, 1];
    const every16 = roll[sb];
    if (every16 === 0) {
      drums(time, step, GROOVES.verse, sb, 0.9);
    } else {
      if (step % every16 === 0) {
        const velocity = 0.22 + 0.38 * progress;
        const pitch = transpose("E3", Math.round(progress * 12));
        snare(time, velocity, pitch);
        const doubled = sb >= (section.big ? 6 : 7);
        if (doubled) snare(time + steps(0.5), velocity * 0.75, pitch);
      }
      // after the snare, so the kick's deeper duck wins (the doubled 32nds
      // only start once the kick has dropped out)
      if (sb < 6 && step % 4 === 0) kick(time, 0.6 + 0.3 * progress);
      if (sb < 4 && step % 2 === 0) hat(time, 0.45);
    }

    // Bass: held sub roots, then quarter wobbles, then the wobble bends
    // up an octave into the drop.
    if (sb < 4) {
      drone(time, bar, step, 0.7);
    } else if (step === 0) {
      const open = WOBBLE_OPEN(bar + 0.5);
      if (sb < 7) {
        bassNote(chord.bass + "q", time, steps(16), open);
      } else {
        bend(chord.bass, time, steps(12), 1200, open, open * 1.4);
        sub.triggerAttackRelease(subOf(chord.bass), steps(12), time);
      }
    }

    if (section.big) leadLine(time, step, LEAD.BUILD[sb], 0.85);
  }

  function drop({ time, bar, step, section }) {
    const phrase = section.plan[Math.floor(section.bar / 8)];
    const phraseBar = section.bar % 8;
    const chord = chordAt(bar);
    const last = isLastBar(section);
    const next = info.sections[section.index + 1];
    const sinking = last && next.type === "breakdown"; // Drop 1 sinks into the breakdown
    const ending = last && !sinking; // Drop 2 fills into the outro

    // Impact on the first beat, a softer crash at each new phrase
    if (step === 0 && section.bar === 0) impact(time);
    else if (step === 0 && phraseBar === 0) crashHit(time, 0.45);

    // Drums
    const groove = GROOVES[phrase.drums];
    if (sinking) {
      if (step < 8) drums(time, step, groove, section.bar);
      if (step === 8) snare(time, 1);
    } else if (ending || phraseBar === 7) {
      drums(time, step, section.bar % 16 === 15 || ending ? FILLS.big : FILLS.small, 0);
    } else {
      drums(time, step, groove, section.bar);
    }

    // Bass: the wobble line (cut short at the end of the drop)
    const b = lineAt(WOBBLE[phrase.bass][phraseBar], step);
    const stopAt = sinking ? 8 : ending ? 12 : 16;
    if (b && step < stopAt) {
      bassNote(b.note, time, steps(Math.min(b.length, stopAt - step)), WOBBLE_OPEN(bar + step / 16));
    }
    // Drop 1's last half bar: the wobble sinks an octave as its filter closes
    if (sinking && step === 8) bend(chord.bass, time, steps(8), -1200, 1200, WOBBLE_CLOSED);

    padChord(time, bar, step, 0.6);

    // Melodies
    if (phrase.lead) leadLine(time, step, LEAD[phrase.lead][phraseBar]);
    if (phrase.counter) counterLine(time, step, COUNTER[phrase.counter][phraseBar]);
    if (phrase.chops === "lead") chopLine(time, bar, step, CHOPS.PD[phraseBar], 1);
    if (phrase.chops === "answer" && phraseBar % 2 === 1) chopLine(time, bar, step, CHOPS.PD[phraseBar], 0.8);
    if (phrase.piano) pianoMotif(time, bar, step, PIANO.D[phraseBar], { octave: 12, level: 0.6, leftHand: false });
  }

  function breakdown({ time, bar, step, section }) {
    if (section.bar === 0 && step === 0) wash(time);
    padChord(time, bar, step, 0.8);
    drone(time, bar, step, 0.55);
    pianoMotif(time, bar, step, (section.bar < 8 ? PIANO.A : PIANO.B)[section.bar % 8]);
    if (section.bar < 8) embers(time, bar, step, 0.3);
    if (section.bar >= 8) chopLine(time, bar, step, CHOPS.PV[section.bar % 8], 0.85);

    // A heartbeat from underwater (see BEAT_CUTOFF), leading to the build
    if (section.bar >= 16) {
      const k = hit("x... .... ..o. ....", step);
      if (k) kick(time, k === 1 ? 0.65 : 0.4);
      if (step === 8) snare(time, 0.5);
      if (section.bar >= 20 && step % 4 === 2) hat(time, 0.5);
    }
    // (one 16th short, so the build's riser starts from silence)
    if (isLastBar(section) && step === 0) swell(time, steps(15), 0.45);
  }

  function outro({ time, bar, step, section }) {
    const sb = section.bar;
    if (sb === 0 && step === 0) {
      wash(time, 0.8);
      boom.triggerAttackRelease("C#1", "2n", time, 0.5);
    }
    padChord(time, bar, step, 0.7);
    if (sb < 4) drone(time, bar, step, 0.45); // eases out over bars 2-4 (SUB_LEVEL)

    // The piano alone: the sparkling version, then the plain motif ...
    if (sb < 8) pianoMotif(time, bar, step, PIANO.B[sb], { level: 1.45 });
    else if (sb < 12) pianoMotif(time, bar, step, PIANO.A[sb - 8], { level: 1.6 });
    // ... and a last C#m9, rolled from the bottom up
    else if (sb === 12 && step === 0) {
      const notes = ["C#2", "G#2", "C#3", "G#3", "D#4", "E4", "G#4", "B4", "D#5"];
      notes.forEach((note, i) => {
        piano.triggerAttackRelease(note, steps(48), time + steps(i * 0.5), 0.5 + 0.04 * i);
      });
    } else if ((sb === 14 || sb === 16) && step === 0) {
      piano.triggerAttackRelease(sb === 14 ? "G#5" : "C#6", steps(32), time, 0.45);
    }

    if (sb >= 4 && sb < 16) embers(time, bar, step, 0.3);
  }

  const PLAY = { intro, verse, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const progress = (section.bar * 16 + step) / (section.bars * 16);

      // Follow the automation lanes.
      const glide = steps(1);
      const beatCutoff = BEAT_CUTOFF(position);
      drumTone.frequency.rampTo(beatCutoff, glide, time);
      snareTone.frequency.rampTo(Math.min(4000, beatCutoff), glide, time);
      padFilter.frequency.rampTo(PAD_CUTOFF(position), glide, time);
      padLevel.gain.rampTo(PAD_LEVEL(position), glide, time);
      subLevel.gain.rampTo(SUB_LEVEL(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      fade.gain.rampTo(FADE(position) * MASTER_LEVEL, glide, time);
      const fire = FIRE(position);
      crackleLevel.gain.rampTo(fire, glide, time);
      fireLevel.gain.rampTo(fire, glide, time);
      if (fire > 0.02) crackles(time, bar, step);

      PLAY[section.type]({ time, bar, step, section, progress });
      first = false;
    }),
  );

  return dispose;
}
