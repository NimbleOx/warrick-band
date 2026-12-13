// ─────────────────────────────────────────────────────────────
//  Copper Sun: afro house in A minor (A Dorian), 122 bpm.
//
//  Golden late-afternoon heat, a crowd moving together. Congas, a
//  shaker and a bell that plays three against four keep rolling over
//  a four-on-the-floor kick. A log drum knocks out a pitched line, and
//  a deep bass rolls underneath, ducking out of the kick's way. The
//  hook is a kalimba (FM synthesis: a bright metal "tine" at the start
//  of each note that fades to a pure tone) playing a 3+3+2 figure, and
//  a chant (sawtooth voices through vowel formant filters) answers it.
//  The F sharp (the Dorian sixth, heard in the D9 chord) gives the
//  minor key its warm, hopeful glow.
//
//  Form (bars):
//     0  Intro      the percussion builds: congas, shaker, bell and a hum, then
//                   the kick arrives muffled at 4, log drum and hats at 8,
//                   the bass and a first glimpse of the hook at 12
//    16  Groove     the full groove on Am9 / D9; bongos and the crowd humming
//                   at 24; a rolling bass and fragments of the hook at 32
//    40  Hook       the kalimba hook over an 8-bar progression; from 48 the
//                   chant answers it; from 56 the hook climbs higher
//    72  Breakdown  kick and bass drop out, the percussion thins; the pad and
//                   the chant bloom over C, G, Am, D; the hook returns at 80
//    88  Build      the kick comes back muffled, the congas roll faster, a
//                   riser, the hook's first bar on repeat, a breath at the end
//    96  Main       the hook doubled an octave down, a marimba counter-rhythm
//                   in triplets, the chant in two-part harmony
//   128  Outro      one last hook and answer, then the band leaves one by one
//                   until only the drums are left at dusk; a last kalimba note
//                   and hum ring out over the final two bars as they fade
//
//  The congas, bongos, shaker, marimba and crash are recordings (see
//  src/lib/samples.js); the kick, hats, bell, log drum, kalimba and
//  chant are synthesized, as house music's often are.
//
//  Like Gravity Well, one conductor function runs on every 16th note
//  (at the bottom) and works everything out from (bar, step, section),
//  so you can jump to any section and it plays right. Slow changes
//  (filters opening, the pad swelling) are automation lanes.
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
  title: "Copper Sun",
  description:
    "Afro house in A minor (Dorian), warm and rolling: congas, a three-against-four bell, log drums, a kalimba hook and a chanting choir.",
  style: "Afro house", // a short label for the song list
  bpm: 122,
  swing: 0.1,
  length: 152, // bars: 152 × 240 / 122 = 299 s, about 4:59
  tags: ["uplifting", "global", "dance", "groovy", "opus-5-5-extra"],
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Groove", start: 16, type: "groove" },
    { name: "Hook", start: 40, type: "hook" },
    { name: "Breakdown", start: 72, type: "breakdown" },
    { name: "Build", start: 88, type: "build" },
    { name: "Main", start: 96, type: "main" },
    { name: "Outro", start: 128, type: "outro" },
  ],
};

// ── Harmony (A Dorian: A B C D E F# G) ───────────────────────
//   bass   the bass note          log    the log drum's home note
//   pad    the warm pad voicing   choir  the chant's chord (top: an extra high voice)
//   arp    the marimba's notes, low to high
const CHORDS = {
  Am9: {
    bass: "A1", log: "A2",
    pad: ["A3", "C4", "E4", "G4", "B4"],
    choir: ["C4", "E4", "A4"], top: "B4",
    arp: ["A3", "C4", "E4", "G4"],
  },
  Cmaj9: {
    bass: "C2", log: "C3",
    pad: ["C3", "B3", "D4", "E4", "G4"],
    choir: ["E4", "G4", "B4"], top: "D5",
    arp: ["C4", "E4", "G4", "B4"],
  },
  D9: {
    bass: "D2", log: "D3",
    pad: ["D3", "C4", "E4", "F#4", "A4"],
    choir: ["D4", "F#4", "A4"], top: "E5",
    arp: ["D4", "F#4", "A4", "C5"],
  },
  G6: {
    bass: "G1", log: "G2",
    pad: ["G3", "B3", "D4", "E4", "A4"],
    choir: ["B3", "E4", "A4"], top: "D5",
    arp: ["G3", "B3", "D4", "E4"],
  },
};
const { Am9, Cmaj9, D9, G6 } = CHORDS;

const VAMP = [Am9, Am9, D9, D9]; // the groove: i to IV, the Dorian lift
const PROG = [Am9, Am9, Cmaj9, D9, Am9, Am9, G6, D9]; // the hook's 8 bars
const BREAK = [Cmaj9, Cmaj9, G6, G6, Am9, Am9, D9, D9]; // the breakdown, 2 bars each

// ── The kalimba hook ─────────────────────────────────────────
// One token per 16th ("." is silence; kalimba notes ring on their own).
// Bars 1–2 and 5–6 are the hook: a falling 3+3+2 figure and a little run
// back up. Bars 3–4 and 7–8 are the kalimba's own answer, played only
// until the chant takes over that job.
const HOOK = [
  "E5  .  .  D5  .  .  C5  .  A4  .  C5  D5  .  E5  .  .", // Am9
  "G5  .  .  E5  .  .  D5  .  E5  .  .   .   A4 .  C5  .", // Am9
  "D5  .  .  B4  .  .  G4  .  E5  .  .   .   D5 .  B4  .", // Cmaj9
  "F#5 .  .  E5  .  .  D5  .  A4  .  .   .   C5 .  D5  .", // D9
  "E5  .  .  D5  .  .  C5  .  A4  .  C5  D5  .  E5  .  .", // Am9
  "G5  .  .  E5  .  .  D5  .  A5  .  .   .   G5 .  F#5 .", // Am9, reaching up
  "E5  .  .  D5  .  .  B4  .  A4  .  .   .   B4 .  D5  .", // G6
  "A5  .  .  F#5 .  .  E5  .  D5  .  .   .   C5 .  D5  .", // D9
];
// The same hook a step higher (the second half of Hook and Main)
const HOOK_HIGH = [
  "A5  .  .  G5  .  .  E5  .  D5  .  E5  G5  .  A5  .  .",
  "B5  .  .  A5  .  .  G5  .  A5  .  .   .   E5 .  G5  .",
  HOOK[2],
  HOOK[3],
  "A5  .  .  G5  .  .  E5  .  D5  .  E5  G5  .  A5  .  .",
  "B5  .  .  A5  .  .  G5  .  E5  .  .   .   D5 .  E5  .",
  HOOK[6],
  HOOK[7],
];
const HOOK_BARS = [0, 1, 4, 5]; // the bars of the progression where the hook plays

// ── The chant's answers ──────────────────────────────────────
// For bars 3, 4, 7 and 8 of the progression (indexes 2, 3, 6, 7). The
// same 3+3+2 shape as the hook, sung slower. "-" holds a note. Each note
// sings the next word; a word is a slide between vowels (see WORDS).
const ANSWERS = {
  2: { line: "G4  -  -  E4  -  -  D4  -  -  -  -  -  .  .  .  .", words: ["yo", "weh", "ah"] }, // Cmaj9
  3: { line: "F#4 -  -  E4  -  -  D4  -  -  -  .  .  A3  -  C4  -", words: ["eh", "yo", "weh", "ah", "eh"] }, // D9
  6: { line: "G4  -  -  E4  -  -  D4  -  B3  -  -  -  .  .  .  .", words: ["yo", "weh", "eh", "ah"] }, // G6
  7: { line: "A4  -  -  F#4 -  -  E4  -  -  -  D4  -  -  -  .  .", words: ["eh", "yo", "weh", "ah"] }, // D9
};

// Vowel formants (the three resonances that make a vowel), in Hz
const VOWELS = {
  mm: [260, 750, 2300],
  oo: [320, 800, 2300],
  oh: [480, 880, 2450],
  ah: [720, 1150, 2550],
  eh: [520, 1750, 2550],
  ee: [300, 2150, 2900],
};
const FORMANT_Q = [5, 7, 8];
const FORMANT_GAINS = [1.6, 1.1, 0.45];
// Each word slides through these vowels over the length of the note
const WORDS = {
  hum: ["mm", "oo", "mm"],
  bloom: ["oo", "ah", "oh"],
  rise: ["oh", "ah", "eh"],
  yo: ["ee", "oh"],
  weh: ["oo", "eh"],
  ah: ["ah", "oh"],
  eh: ["eh", "ah"],
};

// ── Percussion ───────────────────────────────────────────────
// Congas and bongos, one token per 16th:
//   l  low conga, open      h  high conga, open     m  high conga, muted
//   s  slap                  b  bongo                .  rest
// Each symbol is a recorded hand-drum hit, how fast it plays (2 is an
// octave up) and how hard
const CONGA = {
  l: { hit: "congaLow", rate: 1, velocity: 0.9 }, // the low drum, open
  h: { hit: "conga", rate: 1, velocity: 0.8 }, // the high drum, open
  m: { hit: "conga", rate: 1, velocity: 0.45 }, // the same, muted (played softly)
  s: { hit: "congaHigh", rate: 1, velocity: 1 }, // a slap
  b: { hit: "congaHigh", rate: 2 ** (3 / 12), velocity: 0.6 }, // a bongo
};
// Two-bar patterns
const CONGAS = {
  intro: ["..h. ...l ..h. ...l", "..h. ...l ..h. .hl."],
  A: ["..h. m.hl ..h. mh.l", "..h. m.hl ..hh .l.l"],
  B: ["b.hb s.hl bbh. sh.l", "b.hb s.hl b.hh bl.l"], // with bongos and slaps
  break: ["..h. .... ..l. ....", ".... ..h. .... .hl."],
};
// The fill at the end of every 8 bars (only the second half is used)
const CONGA_FILL = "........ bbhh shll";

// Shaker on the 16ths (x = accent, o = soft), and an open hat on the offbeats
const SHAKERS = {
  soft: "o.o. o.xo o.o. o.xo",
  A: "ooxo ooxo ooxo ooxo",
  B: "oxxo ooxo oxxo ooxx",
};
const HATS = {
  A: "..x. ..x. ..x. ..x.",
  B: "..x. ..x. ..x. ..xo",
};
// The bell is worked out, not written: see bell() in createSong. It strikes
// every third 16th (three against the kick's four), with an accent every
// three beats (three against the bar's four).

// Log drum lines: semitones above the chord's log note ("." rests).
// Always on the last 16th of a beat (steps 3, 7, 11, 15): a pickup into
// the next kick, and never on the same step as a bass note.
const LOGS = {
  sparse: [
    ". . . . . . . 0 . . . . . . . 12",
    ". . . . . . . 0 . . . 7 . . . .",
  ],
  A: [
    ". . . 0 . . . 0 . . . 7 . . . 12",
    ". . . 0 . . . 12 . . . . . . . 7",
  ],
  B: [
    ". . . 0 . . . 12 . . . 7 . . . 12",
    ". . . 0 . . . 12 . . . 0 . . . -5",
  ],
};

// Bass lines: semitones above the chord's bass note, "-" holds.
// They stay off the kick's steps (0, 4, 8, 12) and roll in between.
const BASSES = {
  pulse: [
    ". . 0 . . . 0 . . . 0 . . . 0 .",
    ". . 0 . . . 0 . . . 0 . . . 12 .",
  ],
  A: [
    ". . 0 - . . 0 . . . 0 - . 12 7 .",
    ". . 0 - . . 0 . . . 0 - . 7 12 .",
  ],
  B: [
    ". 0 0 . . 0 0 . . 0 0 . . 12 0 .",
    ". 0 0 . . 0 12 . . 0 0 . . 7 12 .",
  ],
};

// The marimba's counter-rhythm in Main: quarter-note triplets (three notes
// in every half bar) against the straight 16ths. Each group is three
// indexes into the chord's arp notes.
const MARIMBA = [[0, 2, 1], [3, 2, 1], [0, 2, 3], [2, 1, 0]];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points, read by the conductor on every 16th note.
// Repeating a bar makes an instant jump.

// Kick, log drum and bass: muffled as they arrive in the intro and the
// build, opening to full brightness, sinking again in the outro
const LOW_CUTOFF = automation(
  [
    [0, 400], [4, 500], [12, 2200], [15.75, 12000], [16, 16000],
    [87.75, 16000], [88, 900], [95.75, 9000], [96, 16000],
    [144, 16000], [150, 900],
  ],
  { exponential: true },
);

// The bass's own tone: dark in the intro, a deep drone in the breakdown
const BASS_CUTOFF = automation(
  [
    [0, 320], [12, 320], [16, 650], [40, 650], [44, 780], [71.5, 780],
    [72, 260], [88, 260], [88, 420], [96, 900],
    [128, 900], [136, 750], [144, 260],
  ],
  { exponential: true },
);

// Pad brightness: a heat haze at first, blooming open in the breakdown
// and the build, closing at dusk
const PAD_CUTOFF = automation(
  [
    [0, 600], [16, 1300], [40, 1500], [64, 2200], [71.5, 1700],
    [72, 900], [80, 3600], [87.5, 3000], [88, 1400], [95.75, 4500],
    [96, 2400], [128, 2400], [150, 450],
  ],
  { exponential: true },
);

// Pad level: present in the intro, louder in each bigger section, held
// back in the breakdown (its filter is wide open there), gone by bar 147
const PAD_LEVEL = automation([
  [0, 0.74], [15.5, 0.74], [16, 0.64], [39.5, 0.64], [40, 0.99], [71.5, 0.99],
  [72, 0.52], [87.75, 0.52], [88, 0.71], [95.75, 0.71], [96, 0.95],
  [127.5, 0.95], [128, 0.69], [136, 0.69], [147, 0.001],
]);

// Thins the mix out at the end of the build so Main lands harder
const MIX_HIGHPASS = automation([[92, 20], [95.75, 320], [96, 20]], { exponential: true });

// Only the last two bars fade, under the final kalimba note
const FADE_OUT = automation([[0, 1], [150, 1], [152, 0.05]], { exponential: true });

// How loud the chant and the bass sit in each kind of section (Main sings in
// two voices, so it sits a little lower there; the breakdown keeps the choir soft)
// The chant is detuned saws through narrow vowel filters: the copies beat, so it peaks
// far above its loudness. These sit about 2 dB under where it first was.
const CHANT_LEVEL = { intro: 0.5, groove: 0.66, hook: 0.78, breakdown: 0.39, build: 0.41, main: 0.71, outro: 0.7 };
const BASS_LEVEL = { intro: 0.85, groove: 0.85, hook: 0.92, breakdown: 0.92, build: 0.85, main: 1, outro: 0.9 };
// The breakdown's drone is soft by velocity, so the level doesn't move under its first note
const DRONE_VELOCITY = 0.29;

// ── Small helpers (plain data, no Tone nodes) ────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// The chant's second voice: a fourth below (a major third below F sharp,
// so it stays in A Dorian)
const below = (note) => transpose(note, note.startsWith("F#") ? -4 : -5);

// Deterministic "randomness": the same (a, b, c) always gives the same 0–1 number.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a ^ 0x5bd1e995, 0x9e3779b1) ^ Math.imul(b + 0x27d4eb2d, 0x85ebca6b) ^ Math.imul(c + 0x165667b1, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// Which note of a line starts on this step (0 = the first note)
function noteIndex(line, step) {
  let i = 0;
  for (let s = 0; s < step; s++) if (lineAt(line, s)) i++;
  return i;
}

// The chord under any bar of any section
function harmonyAt(section, b) {
  switch (section.type) {
    case "intro":
      return b < 8 ? Am9 : VAMP[b % 4];
    case "groove":
      return VAMP[b % 4];
    case "breakdown":
      return BREAK[b % 8];
    case "outro":
      return b < 8 ? PROG[b % 8] : b < 16 ? VAMP[b % 4] : Am9;
    default: // hook, build, main
      return PROG[b % 8];
  }
}

// The chord on this bar, whether it starts here, and how many bars it lasts
function chordRun(section, b) {
  const chord = harmonyAt(section, b);
  let bars = 1;
  while (b + bars < section.bars && harmonyAt(section, b + bars) === chord) bars++;
  const starts = b === 0 || harmonyAt(section, b - 1) !== chord;
  return { chord, starts, bars };
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["hand-percussion", "marimba", "drums"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { congas: -6.5, shaker: -22.5, marimba: -13.5, crash: -28 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, log drum ─→ lowBus ──┐
  //   bass ─→ bassBus (ducked) ──┴→ lowFilter ─┐
  //   congas, shaker, hats, bell ─→ percBus ───┤
  //   pad ─→ padDuck (ducked) ─────────────────┼→ out ─→ mixHighpass ─→ speakers
  //   kalimba, chant, marimba ─→ musicBus ─────┤
  //     (ducked a little)                      │
  //   one reverb and one echo, fed by sends ───┘
  // Every kick ducks the bass, the pad, the music and the percussion, so the kick
  // never lands on top of everything else at full level (that's where the
  // peaks come from) and the whole mix gently pumps.
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, Q: 0 }).toDestination());
  const out = add(new Tone.Gain(FADE_OUT(0)).connect(mixHighpass));

  const reverb = add(new Tone.Reverb({ decay: 3.2, preDelay: 0.025, wet: 1 }).connect(out));
  const send = (amount) => add(new Tone.Gain(amount).connect(reverb));
  // A dotted-eighth echo, darkened so the repeats sit behind the dry sound
  const delay = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.34, wet: 1 }));
  const delayTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 }));
  delay.chain(delayTone, out);
  delayTone.connect(send(0.3));
  const echo = (amount) => add(new Tone.Gain(amount).connect(delay));

  const lowFilter = add(new Tone.Filter({ type: "lowpass", frequency: 400, rolloff: -24, Q: 0 }).connect(out));
  const lowBus = add(new Tone.Gain(1).connect(lowFilter));
  const bassBus = add(new Tone.Gain(1).connect(lowFilter));
  const percTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(out));
  const percBus = add(new Tone.Gain(1).connect(percTone));
  const padDuck = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));

  // Sidechain: dip just before the hit, hold a moment, ease back.
  function duck(param, time, depth, recover, holdFor = 0.03) {
    param.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    param.linearRampToValueAtTime(depth, time);
    param.linearRampToValueAtTime(depth, time + holdFor);
    param.linearRampToValueAtTime(1, time + recover);
  }

  // ── Kick: round and deep, tuned to A ────────────────────────
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.04,
      octaves: 5, // the pitch starts 5× higher and drops to A1
      envelope: { attack: 0.001, decay: 0.45, sustain: 0, release: 0.05 },
      volume: -7,
    }).connect(lowBus),
  );
  // Every kick ducks the bass (to half, for 70 ms), the pad gently, the music a
  // touch, and the percussion for an instant, so its hits don't stack on the kick's
  function kick(time, velocity = 1) {
    kickSynth.triggerAttackRelease("A1", "8n", time, velocity);
    duck(bassBus.gain, time, 0.5, 0.15, 0.07);
    duck(padDuck.gain, time, 0.55, 0.28);
    duck(musicBus.gain, time, 0.65, 0.16);
    duck(percBus.gain, time, 0.6, 0.07, 0.015);
  }
  const kickFloor = (time, step, velocity = 1) => step % 4 === 0 && kick(time, velocity);

  // ── Congas and bongos ──────────────────────────────────────
  const hands = add(kit("hand-percussion", { volume: VOLUME.congas }));
  const congaTone = add(new Tone.Filter({ type: "highpass", frequency: 110 }));
  hands.connect(congaTone);
  congaTone.connect(percBus);
  congaTone.connect(send(0.12));

  function conga(symbol, time, velocity = 1) {
    const c = CONGA[symbol];
    hands.play(c.hit, time, c.velocity * velocity, { rate: c.rate });
  }
  function congas(time, bar, step, patterns, b, level = 1) {
    const n = noteAt(patterns[b % patterns.length], step);
    if (n) conga(n.symbol, time, level * (0.85 + 0.15 * hash(bar, step, 5)));
  }
  // The second half of a bar: a fill that tumbles from the bongos down to the low drum
  function congaFill(time, step, level = 1) {
    const n = noteAt(CONGA_FILL, step);
    if (n) conga(n.symbol, time, level * (0.6 + 0.06 * (step - 8)));
  }

  // ── Shaker (recorded) and open hat (filtered noise), kept soft and
  //    below 7 kHz or so, so the top end stays smooth
  const shaker = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shaker.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 400 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 6500 })),
    percBus,
  );
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.002, decay: 0.11, sustain: 0, release: 0.04 },
      volume: -34,
    }),
  );
  hatSynth.chain(add(new Tone.Filter({ type: "highpass", frequency: 7500 })), percBus);

  function shake(time, bar, step, pattern, level = 1) {
    const v = hit(pattern, step);
    if (v) shaker.play("shaker", time, level * v * (0.85 + 0.15 * hash(bar, step, 3)));
  }
  // Shaker in triplets: three strokes per beat against everything else's four
  function shakeTriplets(time, step, level = 1) {
    if (step % 4 !== 0) return;
    for (let i = 0; i < 3; i++) {
      shaker.play("shaker", time + steps((i * 4) / 3), level * (i === 0 ? 1 : 0.55));
    }
  }
  function hats(time, bar, step, pattern, level = 1) {
    const v = hit(pattern, step);
    if (v) hatSynth.triggerAttackRelease("16n", time, v * level * (0.8 + 0.2 * hash(bar, step, 2)));
  }

  // ── Bell: an agogo-like FM bell, two pitches ───────────────
  const bellSynth = add(
    new Tone.FMSynth({
      harmonicity: 1.5,
      modulationIndex: 3.5,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      envelope: { attack: 0.002, decay: 0.16, sustain: 0, release: 0.05 },
      modulationEnvelope: { attack: 0.002, decay: 0.08, sustain: 0, release: 0.05 },
      volume: -24,
    }),
  );
  const bellTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }));
  bellSynth.chain(add(new Tone.Filter({ type: "highpass", frequency: 400 })), bellTone, percBus);
  bellTone.connect(echo(0.12));

  // Three against four: a strike on every third 16th, counted from the top
  // of the song, so the pattern drifts across the bar lines and comes back
  // into line every three bars. Every fourth strike (every three beats) is
  // the high, accented bell.
  function bell(time, bar, step, level) {
    const n = bar * 16 + step;
    if (n % 3 !== 0) return;
    const accent = n % 12 === 0;
    const velocity = level * (accent ? 1 : 0.55) * (0.9 + 0.1 * hash(bar, step, 7));
    bellSynth.triggerAttackRelease(accent ? "A5" : "E5", "32n", time, velocity);
  }

  // ── Log drum: a pitched, woody knock with a little drive ───
  const logSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 1.8, // a quick slide down into the note: "doum"
      envelope: { attack: 0.002, decay: 0.36, sustain: 0, release: 0.08 },
      volume: -15.5,
    }),
  );
  const logTone = add(new Tone.Filter({ type: "lowpass", frequency: 1800, rolloff: -12 }));
  logSynth.chain(add(new Tone.Distortion({ distortion: 0.12, oversample: "4x" })), logTone, lowBus);
  logTone.connect(send(0.08));

  function logLine(time, bar, step, lines, b, chord, level = 1) {
    const n = lineAt(lines[b % lines.length], step);
    if (n) logSynth.triggerAttackRelease(transpose(chord.log, Number(n.note)), "8n", time, level * (0.8 + 0.2 * hash(bar, step, 6)));
  }

  // ── Bass: a sawtooth through a lowpass with a quick filter
  //    envelope, so each note has a soft "dum" and rolls ───────
  const bassSynth = add(
    new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      // Q stays low: with rolloff -24 the two stacked filters double it
      filter: { type: "lowpass", rolloff: -24, Q: 0.7 },
      // a high sustain and a gentle filter sweep keep the notes even (few peaks)
      envelope: { attack: 0.005, decay: 0.4, sustain: 0.88, release: 0.08 },
      filterEnvelope: { attack: 0.004, decay: 0.18, sustain: 0.35, release: 0.1, baseFrequency: 100, octaves: 1.5 },
      volume: -10.5, // it stacked with the pad and chant into -0.3 dBFS peaks at -9
    }),
  );
  const bassTone = add(new Tone.Filter({ type: "lowpass", frequency: 320, rolloff: -24, Q: 0 }));
  const bassLevel = add(new Tone.Gain(0.85)); // per section, see BASS_LEVEL
  // A little drive rounds off the sawtooth's sharp edge (the peaks) and adds warmth;
  // bassTone then takes away the fizz it makes
  bassSynth.chain(add(new Tone.Distortion({ distortion: 0.12, oversample: "4x" })), bassTone, bassLevel, bassBus);

  function bassLine(time, step, lines, b, chord, level = 1) {
    const n = lineAt(lines[b % lines.length], step);
    if (n) bassSynth.triggerAttackRelease(transpose(chord.bass, Number(n.note)), steps(n.length) * 0.9, time, level);
  }

  // ── Pad: detuned saws, warm and dark, swelling slowly ──────
  const pad = add(
    new Tone.PolySynth({
      voice: Tone.Synth,
      maxPolyphony: 20, // a 5-note chord releasing while the next one starts
      options: {
        oscillator: { type: "fatsawtooth", count: 3, spread: 26 },
        envelope: { attack: 0.6, decay: 1, sustain: 0.8, release: 1.6 },
      },
      volume: -22,
    }),
  );
  const padFilter = add(new Tone.Filter({ type: "lowpass", frequency: 600, rolloff: -24, Q: 0.5 }));
  const padLevel = add(new Tone.Gain(0.7));
  pad.chain(padFilter, padLevel, padDuck);
  padLevel.connect(send(0.35));

  // Hold the chord for as long as it lasts
  const padChord = (time, run, velocity = 0.7) =>
    pad.triggerAttackRelease(run.chord.pad, steps(run.bars * 16) - 0.05, time, velocity);

  // ── Kalimba: FM. A sine carrier with a modulator at an inharmonic
  //    ratio (5.9) gives the metal "tine" sound; the modulation dies in
  //    60 ms, leaving a pure tone that fades over a second. ───────
  const kalimba = add(
    new Tone.PolySynth({
      voice: Tone.FMSynth,
      maxPolyphony: 24, // notes ring over each other, doubled in Main
      options: {
        harmonicity: 5.9,
        modulationIndex: 5, // FM depth: 5 / 5.9, a bright but brief tine
        oscillator: { type: "sine" },
        modulation: { type: "sine" },
        envelope: { attack: 0.003, decay: 1.3, sustain: 0, release: 0.9 },
        modulationEnvelope: { attack: 0.002, decay: 0.06, sustain: 0, release: 0.05 },
      },
      volume: -4.5,
    }),
  );
  const kalimbaTone = add(new Tone.Filter({ type: "lowpass", frequency: 5200, rolloff: -12 }));
  kalimba.chain(kalimbaTone, musicBus);
  kalimbaTone.connect(echo(0.22));
  kalimbaTone.connect(send(0.2));

  const pluck = (notes, time, velocity) => kalimba.triggerAttackRelease(notes, 0.4, time, velocity);

  // One bar of a kalimba line. The 3+3+2 notes (steps 0, 3, 6) lean in;
  // the downbeat a little less, since the kick is already there.
  // double: add the same note an octave below, softer (Main)
  function kalimbaLine(time, bar, step, line, level = 1, double = false) {
    const n = lineAt(line, step);
    if (!n) return;
    const accent = step === 0 ? 0.85 : step === 3 || step === 6 ? 1 : 0.78;
    const velocity = level * accent * (0.88 + 0.12 * hash(bar, step, 9));
    pluck(n.note, time, velocity);
    if (double) pluck(transpose(n.note, -12), time, velocity * 0.5);
  }

  // ── Chant: sawtooth voices through three bandpass filters tuned to
  //    vowel formants. The filters slide between vowels on every note,
  //    so the choir sings "yo", "weh", "ah" instead of just "aaa". ──
  const chant = add(
    new Tone.PolySynth({
      voice: Tone.Synth,
      maxPolyphony: 16,
      options: {
        // count stays 3 in a PolySynth (any other count makes new voices
        // rebuild their oscillators off the beat); spread sets the width
        oscillator: { type: "fatsawtooth", count: 3, spread: 14 },
        envelope: { attack: 0.07, decay: 0.3, sustain: 0.92, release: 0.45 },
      },
      volume: -4.5,
    }),
  );
  const chantIn = add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 }));
  const chantSum = add(new Tone.Gain(1));
  chant.connect(chantIn);
  const formants = FORMANT_GAINS.map((gain, i) => {
    const f = add(new Tone.Filter({ type: "bandpass", frequency: VOWELS.ah[i], Q: FORMANT_Q[i] }));
    chantIn.connect(f);
    f.connect(add(new Tone.Gain(gain).connect(chantSum)));
    return f;
  });
  // A little of the dark, unfiltered voice for body
  chantIn.chain(
    add(new Tone.Filter({ type: "lowpass", frequency: 500, rolloff: -12 })),
    add(new Tone.Gain(0.12).connect(chantSum)),
  );
  const chantLevel = add(new Tone.Gain(0.6));
  chantSum.chain(
    add(new Tone.Vibrato({ frequency: 5, depth: 0.06 })),
    add(new Tone.Filter({ type: "highpass", frequency: 140 })),
    chantLevel,
    musicBus,
  );
  chantLevel.connect(send(0.4));
  chantLevel.connect(echo(0.1));

  // Sing notes (one or several) on a word: the formants slide through its vowels.
  function sing(notes, time, length, velocity, word) {
    const shape = WORDS[word].map((v) => VOWELS[v]);
    formants.forEach((f, i) => {
      const freq = f.frequency;
      freq.cancelAndHoldAtTime(time);
      freq.exponentialRampToValueAtTime(shape[0][i], time + 0.02);
      for (let k = 1; k < shape.length; k++) {
        freq.exponentialRampToValueAtTime(shape[k][i], time + 0.02 + (length * 0.85 * k) / (shape.length - 1));
      }
    });
    chant.triggerAttackRelease(notes, length, time, velocity);
  }

  // The chant's answer on bars 3–4 and 7–8 of the progression.
  // harmony: add a second voice a fourth below.
  function answer(time, bar, step, phrase, level = 1, harmony = false) {
    const a = ANSWERS[phrase];
    const n = a && lineAt(a.line, step);
    if (!n) return;
    const word = a.words[noteIndex(a.line, step) % a.words.length];
    const notes = harmony ? [n.note, below(n.note)] : [n.note];
    sing(notes, time, steps(n.length) * 0.92, level * (0.9 + 0.1 * hash(bar, step, 12)), word);
  }

  // The whole choir holding the chord (top: add a high voice)
  function choir(time, run, velocity, word, top = false) {
    const notes = top ? [...run.chord.choir, run.chord.top] : run.chord.choir;
    sing(notes, time, steps(run.bars * 16) - 0.1, velocity, word);
  }

  // ── Marimba: Main's counter-rhythm ─────────────────────────
  const marimba = add(sampler("marimba", { release: 0.1, volume: VOLUME.marimba }));
  const marimbaTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }));
  marimba.chain(marimbaTone, musicBus);
  marimbaTone.connect(send(0.15));

  // Three notes in every half bar, placed with fractional 16th offsets
  function marimbaTriplets(time, b, step, chord, level = 1) {
    if (step % 8 !== 0) return;
    const group = MARIMBA[(b * 2 + step / 8) % MARIMBA.length];
    group.forEach((i, j) => {
      marimba.triggerAttackRelease(chord.arp[i], 0.2, time + steps((j * 8) / 3), level * (j === 0 ? 0.9 : 0.65));
    });
  }

  // ── Transition effects ──────────────────────────────────────
  // Sweep: pink noise through a moving bandpass. Rising (a riser or a
  // swell into the next section) or falling (a downlifter).
  const sweepFilter = add(new Tone.Filter({ type: "bandpass", frequency: 300, Q: 1.2 }));
  const sweepNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 1, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.25 },
      volume: -24,
    }),
  );
  sweepNoise.chain(sweepFilter, out);
  sweepFilter.connect(send(0.4));

  function sweep(time, length, from, to, velocity = 1) {
    const rising = to > from;
    const env = sweepNoise.envelope;
    env.attack = rising ? length * 0.9 : 0.02;
    env.decay = rising ? 0.01 : length;
    env.sustain = rising ? 1 : 0;
    const f = sweepFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(from, time + 0.01);
    f.exponentialRampToValueAtTime(to, time + length);
    sweepNoise.triggerAttackRelease(length, time, velocity);
  }

  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }));
  crashes.chain(add(new Tone.Filter({ type: "highpass", frequency: 400 })), crashTone, out);
  crashTone.connect(send(0.45));
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, b, chord, run, last, progress }:
  // b counts bars from the start of the section, run is the chord's
  // span (see chordRun), last is true on the section's final bar.

  function intro({ time, bar, step, b, chord, run, last }) {
    if (step === 0 && run.starts) padChord(time, run, 0.7);
    // The crowd humming in the heat, under everything
    if (step === 0 && b < 8 && b % 4 === 0) sing(["A3", "E4"], time, steps(62), 0.6, "hum");

    // The percussion builds up
    shake(time, bar, step, b < 4 ? SHAKERS.soft : SHAKERS.A, b < 4 ? 0.75 : 0.85);
    if (last && step >= 8) congaFill(time, step);
    else congas(time, bar, step, b < 8 ? CONGAS.intro : CONGAS.A, b, 0.9);
    bell(time, bar, step, b < 2 ? 0.4 : b < 8 ? 0.55 : 0.7);
    if (b >= 4) kickFloor(time, step, b < 8 ? 0.8 : 0.9); // muffled at first (LOW_CUTOFF)
    if (b >= 8) {
      hats(time, bar, step, HATS.A, 0.8);
      logLine(time, bar, step, LOGS.sparse, b, chord, 0.85);
    }
    if (b >= 12) bassLine(time, step, BASSES.A, b, chord);
    // A first glimpse of the hook, far away in the echo
    if (b === 12 || b === 13) kalimbaLine(time, bar, step, HOOK[b - 12], 0.5);
    if (b === 14 && step === 0) sweep(time, steps(32), 300, 6000, 0.8);
  }

  function groove({ time, bar, step, b, chord, run, last }) {
    if (b === 0 && step === 0) crash(time, 0.75);
    if (step === 0 && run.starts) padChord(time, run, 0.7);

    if (!(last && step >= 12)) kickFloor(time, step); // a one-beat breath before the Hook
    hats(time, bar, step, b < 8 ? HATS.A : HATS.B);
    shake(time, bar, step, SHAKERS.A);
    bell(time, bar, step, 0.75);
    if (b % 8 === 7 && step >= 8) congaFill(time, step);
    else congas(time, bar, step, b < 8 ? CONGAS.A : CONGAS.B, b);
    logLine(time, bar, step, b < 8 ? LOGS.A : LOGS.B, b, chord);
    bassLine(time, step, b < 16 ? BASSES.A : BASSES.B, b, chord);

    // Bars 8–15: the crowd hums the chords
    if (b >= 8 && b < 16 && step === 0 && run.starts) choir(time, run, 0.45, "hum");
    // Bars 16–23: the first three notes of the hook, every four bars
    if (b >= 16 && b % 4 === 0 && step < 8) kalimbaLine(time, bar, step, HOOK[0], 0.55);
    if (last && step === 8) sweep(time, steps(8), 500, 6500, 0.7);
  }

  function hook({ time, bar, step, b, chord, run, last }) {
    const phrase = b % 8;
    if (step === 0 && phrase === 0) crash(time, b === 0 ? 0.9 : 0.5);
    if (step === 0 && run.starts) padChord(time, run, 0.75);

    // On the last half bar the beat falls away into the breakdown.
    if (!(last && step >= 8)) {
      kickFloor(time, step);
      hats(time, bar, step, HATS.B);
      logLine(time, bar, step, b < 16 ? LOGS.A : LOGS.B, b, chord);
      bassLine(time, step, b < 16 ? BASSES.A : BASSES.B, b, chord);
    }
    shake(time, bar, step, b < 24 ? SHAKERS.A : SHAKERS.B);
    bell(time, bar, step, 0.8);
    if (phrase === 7 && step >= 8) congaFill(time, step);
    else congas(time, bar, step, b < 8 ? CONGAS.A : CONGAS.B, b);

    // The hook. For the first 8 bars the kalimba answers itself; after
    // that the chant answers it (in harmony from bar 16).
    const lines = b >= 16 && b < 24 ? HOOK_HIGH : HOOK;
    if (b < 8 || HOOK_BARS.includes(phrase)) kalimbaLine(time, bar, step, lines[phrase], 0.9);
    else answer(time, bar, step, phrase, 0.9, b >= 16);
    if (last && step === 8) sweep(time, steps(8), 400, 7000, 0.8);
  }

  function breakdown({ time, bar, step, b, chord, run, last }) {
    if (b === 0 && step === 0) {
      crash(time, 0.55);
      sweep(time, steps(24), 5000, 250, 0.7); // a downlifter into the space
    }
    // The pad and the chant bloom: long chords, the choir opening "oo-ah-oh",
    // a soft bass drone underneath
    if (step === 0 && run.starts) {
      padChord(time, run, 0.8);
      choir(time, run, b < 8 ? 0.55 : 0.65, "bloom", b >= 8);
      bassSynth.triggerAttackRelease(chord.bass, steps(run.bars * 16) - 0.1, time, DRONE_VELOCITY);
    }

    // What's left of the percussion
    shake(time, bar, step, SHAKERS.soft, 0.6);
    bell(time, bar, step, 0.45);
    if (last && step >= 8) congaFill(time, step, 0.8);
    else congas(time, bar, step, b < 8 ? CONGAS.break : CONGAS.intro, b, 0.75);

    if (b < 8) {
      // Three kalimba notes on each chord, ringing into the echo
      const i = [0, 6, 10].indexOf(step);
      if (b % 2 === 0 && i >= 0) pluck([chord.top, chord.choir[2], chord.choir[1]][i], time, 0.45);
    } else {
      // The hook comes back, its second bar following the chord
      const second = chord === D9 ? HOOK[7] : chord === Am9 ? HOOK[5] : HOOK[1];
      kalimbaLine(time, bar, step, b % 2 === 0 ? HOOK[0] : second, 0.55);
    }
    if (last && step === 8) sweep(time, steps(8), 300, 5000, 0.6);
  }

  function build({ time, bar, step, b, chord, run, last, progress }) {
    // The breath before Main: everything stops on the last beat.
    if (last && step >= 12) {
      if (step === 12) {
        pad.releaseAll(time);
        chant.releaseAll(time);
      }
      return;
    }
    if (b === 0 && step === 0) sweep(time, steps(16 * 7 + 12), 250, 7000, 1);
    if (step === 0 && run.starts) {
      padChord(time, run, 0.8);
      choir(time, run, 0.45 + 0.35 * progress, "rise", b >= 4);
    }

    kickFloor(time, step, 0.75 + 0.25 * progress); // muffled, opening (LOW_CUTOFF)
    if (b < 6) shake(time, bar, step, SHAKERS.A, 0.9);
    else shakeTriplets(time, step, 0.9);
    bell(time, bar, step, 0.8);

    // Congas: the groove, then rolls that get faster
    const v = 0.55 + 0.45 * progress;
    if (b < 4) congas(time, bar, step, CONGAS.B, b);
    else if (b < 6) {
      if (step % 2 === 0) conga(step % 4 === 0 ? "h" : "l", time, v);
    } else {
      conga(step % 2 === 0 ? "h" : "l", time, v);
      if (b === 7) conga(step % 2 === 0 ? "b" : "s", time + steps(0.5), v * 0.8);
    }

    if (b < 4) logLine(time, bar, step, LOGS.A, b, chord, 0.85);
    if (b < 6) bassLine(time, step, BASSES.pulse, b, chord);
    // The hook's first bar on repeat, louder and (from bar 6) doubled
    kalimbaLine(time, bar, step, HOOK[0], 0.6 + 0.4 * progress, b >= 6);
  }

  function main({ time, bar, step, b, chord, run, last }) {
    const phrase = b % 8;
    if (step === 0 && b === 0) crash(time, 1);
    else if (step === 0 && phrase === 0) crash(time, 0.55);
    if (step === 0 && run.starts) padChord(time, run, 0.75);

    kickFloor(time, step);
    hats(time, bar, step, HATS.B);
    // Every other bar of the second and last eight, the shaker rolls in triplets
    const triplets = b % 2 === 1 && ((b >= 8 && b < 16) || b >= 24);
    if (triplets) shakeTriplets(time, step, 0.9);
    else shake(time, bar, step, SHAKERS.B);
    bell(time, bar, step, 0.9);
    if (phrase === 7 && step >= 8) congaFill(time, step);
    else congas(time, bar, step, CONGAS.B, b);
    logLine(time, bar, step, LOGS.B, b, chord);
    bassLine(time, step, BASSES.B, b, chord);

    // The counter-rhythm
    marimbaTriplets(time, b, step, chord, 0.8);

    // The hook, doubled an octave down; the chant answers (in harmony from bar 8),
    // and in the last eight bars the kalimba answers along with it
    const lines = b >= 16 && b < 24 ? HOOK_HIGH : HOOK;
    if (HOOK_BARS.includes(phrase)) {
      kalimbaLine(time, bar, step, lines[phrase], 1, true);
    } else {
      answer(time, bar, step, phrase, 1, b >= 8);
      if (b >= 24) kalimbaLine(time, bar, step, HOOK[phrase], 0.55);
    }
    if (last && step === 8) sweep(time, steps(8), 500, 6000, 0.7);
  }

  function outro({ time, bar, step, b, chord, run }) {
    const phrase = b % 8;
    if (b === 0 && step === 0) crash(time, 0.7);
    if (step === 0 && run.starts) padChord(time, run, 0.7); // fading out (PAD_LEVEL)

    // The band leaves one by one: kalimba and chant at 8, bass, log drum and
    // pad at 16, hats at 20, the kick at 22, where the last note rings out
    if (b < 22) kickFloor(time, step, b < 16 ? 1 : 0.85);
    if (b < 20) hats(time, bar, step, b < 8 ? HATS.B : HATS.A, b < 8 ? 1 : 0.8);
    shake(time, bar, step, b < 20 ? SHAKERS.A : SHAKERS.soft, b < 20 ? 0.9 : 0.75);
    bell(time, bar, step, 0.8);
    if (b < 16 && phrase === 7 && step >= 8) congaFill(time, step);
    else congas(time, bar, step, b < 8 ? CONGAS.B : b < 20 ? CONGAS.A : CONGAS.intro, b);
    if (b < 16) {
      logLine(time, bar, step, b < 8 ? LOGS.B : LOGS.A, b, chord);
      bassLine(time, step, BASSES.A, b, chord);
    }

    if (b < 8) {
      // One last hook and answer
      if (HOOK_BARS.includes(phrase)) kalimbaLine(time, bar, step, HOOK[phrase], 0.85);
      else answer(time, bar, step, phrase, 0.85, true);
    } else if ((b === 8 || b === 12) && step < 8) {
      kalimbaLine(time, bar, step, HOOK[0], 0.45); // the hook, fading into the echo
    }
    // The crowd hums once more; then a last kalimba note and hum ring out
    // over the percussion while the final two bars fade (FADE_OUT)
    if (b === 16 && step === 0) sing(["A3", "E4"], time, steps(60), 0.5, "hum");
    if (b === 22 && step === 0) {
      pluck(["A4", "E5"], time, 0.7);
      sing(["A3", "E4"], time, steps(26), 0.45, "hum");
    }
  }

  const PLAY = { intro, groove, hook, breakdown, build, main, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let firstStep = true; // snap the lanes into place wherever playback starts
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const b = section.bar;
      const position = bar + step / 16;

      // Follow the automation lanes.
      const snap = firstStep;
      firstStep = false;
      const glide = snap ? 0.005 : steps(1);
      lowFilter.frequency.rampTo(LOW_CUTOFF(position), glide, time);
      bassTone.frequency.rampTo(BASS_CUTOFF(position), glide, time);
      padFilter.frequency.rampTo(PAD_CUTOFF(position), glide, time);
      padLevel.gain.rampTo(PAD_LEVEL(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      out.gain.rampTo(FADE_OUT(position), glide, time);
      if (step === 0) {
        chantLevel.gain.rampTo(CHANT_LEVEL[section.type], snap ? 0.005 : 0.1, time);
        bassLevel.gain.rampTo(BASS_LEVEL[section.type], snap ? 0.005 : 0.05, time);
      }

      const run = chordRun(section, b);
      PLAY[section.type]({
        time,
        bar,
        step,
        b,
        chord: run.chord,
        run,
        last: b === section.bars - 1,
        progress: (b * 16 + step) / (section.bars * 16),
      });
    }),
  );

  return dispose;
}
