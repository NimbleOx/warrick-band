// ─────────────────────────────────────────────────────────────
//  Mirrorball Motel: nu-disco in A minor that lifts to C major in
//  the choruses, 118 bpm.
//
//  A roadside motel with a disco in the basement: glitter on the
//  ceiling, a worn carpet, a song that is happy and a little sad at
//  the same time. Four-on-the-floor drums with an open hat on every
//  offbeat, a bouncing octave bass, funky muted guitar chops, lush
//  strings with sweeping runs, a bright analog lead hook, and a
//  talkbox that answers it ("mir-ror-ball... mo-tel").
//
//  The French-house trick: almost the whole band plays through one
//  big lowpass filter (loopFilter, drawn by the LOOP_CUTOFF lane).
//  The intro starts with it nearly shut, so you hear a muffled loop
//  pumping under a clean kick, and it slowly opens. The break shuts
//  it again, the build opens it back up, and the outro closes it.
//
//  Form (bars, counting from 0):
//     0  Intro      the filtered loop: clean kick, muffled band, the filter
//                   opens over 16 bars, the talkbox teases, a riser and a
//                   string run lead into...
//    16  Groove     ...the full band, filter wide open; the lead hook
//                   (in A minor) joins the talkbox at bar 24
//    32  Verse      lighter: the talkbox sings the verse, the lead answers
//                   from bar 40; at bar 48 the chords lift (F G Em Am...)
//                   and a long string run sweeps into...
//    56  Chorus     ...C major: the hook a third higher, bright strings,
//                   talkbox answers, string swoops, then the strings double
//                   the hook; an E7 turns back to A minor
//    80  Break      the filter dives: bass and claps, talkbox echoes; the
//                   kick, hats and guitar creep back in at bar 88
//    96  Build      the filter opens, string runs climb, snare roll, riser
//   104  Chorus 2   swoops from the start; the talkbox and lead swap roles
//                   (bar 112); then everything together
//   128  Outro      the minor hook once more, the filter closes, a falling
//                   string run and a last chord that rings out
//
//  The strings, the guitar and the crash cymbal are recordings (see
//  src/lib/samples.js); the rest of the band is the synthesizers and
//  drum machines of the style.
//
//  Like Gravity Well, one conductor function (at the bottom) runs on
//  every 16th note and works everything out from (bar, step, section),
//  so playback can start at any section and sound right.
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
  title: "Mirrorball Motel",
  description:
    "Nu-disco in A minor lifting to C major: octave bass, sweeping strings, funky guitar, a filtered-loop intro and a talkbox answering the hook.",
  style: "Nu-disco", // a short label for the song list
  bpm: 118,
  swing: 0.1,
  tags: ["playful", "retro", "dance", "groovy", "opus-5-5-extra"],
  length: 148, // bars: 148 × 240 / 118 = 5:01
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Groove", start: 16, type: "groove" },
    { name: "Verse", start: 32, type: "verse" },
    { name: "Chorus", start: 56, type: "chorus" },
    { name: "Break", start: 80, type: "break" },
    { name: "Build", start: 96, type: "build" },
    { name: "Chorus 2", start: 104, type: "chorus", second: true },
    { name: "Outro", start: 128, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// root: the bass note (low octave). third / seventh: semitones above the
// root, for the bass's passing notes. pad: a warm mid voicing for the
// strings, lift: a wider, brighter one for the choruses (a low "cello"
// note plus four high ones; no note doubled at the octave, since saws an
// exact octave apart that start together stack their peaks). gtr: the
// guitar's three-note chop.
const CHORDS = {
  Am9: { root: "A1", third: 3, seventh: 10, pad: ["C4", "E4", "G4", "B4"], lift: ["A3", "G4", "B4", "C5", "E5"], gtr: ["G4", "C5", "E5"] },
  Em7: { root: "E2", third: 3, seventh: 10, pad: ["D4", "E4", "G4", "B4"], lift: ["F#3", "E4", "G4", "B4", "D5"], gtr: ["G4", "B4", "E5"] },
  Fmaj9: { root: "F1", third: 4, seventh: 11, pad: ["C4", "E4", "F4", "A4"], lift: ["F3", "A4", "C5", "E5", "G5"], gtr: ["A4", "C5", "E5"] },
  G6: { root: "G1", third: 4, seventh: 10, pad: ["B3", "D4", "G4", "A4"], lift: ["E4", "A4", "B4", "D5", "G5"], gtr: ["G4", "B4", "D5"] },
  Dm9: { root: "D2", third: 3, seventh: 10, pad: ["C4", "E4", "F4", "A4"], lift: ["D4", "F4", "A4", "C5", "E5"], gtr: ["F4", "A4", "D5"] },
  E7: { root: "E2", third: 4, seventh: 10, pad: ["D4", "E4", "G#4", "B4"], lift: ["F#4", "G#4", "B4", "D5", "E5"], gtr: ["G#4", "B4", "D5"] },
  Cmaj9: { root: "C2", third: 4, seventh: 11, pad: ["B3", "D4", "E4", "G4"], lift: ["C4", "G4", "B4", "D5", "E5"], gtr: ["E4", "G4", "C5"] },
};
const { Am9, Em7, Fmaj9, G6, Dm9, E7, Cmaj9 } = CHORDS;

// One chord per bar.
const LOOP = [Am9, Am9, Fmaj9, G6]; // intro, groove, break, outro: the motel loop
const VERSE = [Am9, Em7, Fmaj9, G6, Am9, Em7, Dm9, E7]; // the E7 is the bittersweet bit
const LIFT = [Fmaj9, G6, Em7, Am9, Dm9, Em7, Fmaj9, G6]; // end of the verse, and the build
const CHORUS = [Cmaj9, Em7, Am9, Fmaj9, Cmaj9, Em7, Dm9, G6]; // C major: the lift

// The chord for bar b of a section (b counts from the section's start).
function chordAt(section, b) {
  switch (section.type) {
    case "verse":
      return b < 16 ? VERSE[b % 8] : LIFT[(b - 16) % 8];
    case "chorus":
      return b === section.bars - 1 ? E7 : CHORUS[b % 8]; // E7 turns back to A minor
    case "build":
      return LIFT[b % 8];
    case "outro":
      return b >= 16 ? Am9 : LOOP[b % 4];
    default:
      return LOOP[b % 4];
  }
}

// The chord after bar b, even across a section boundary (for the bass's
// approach notes).
function nextChord(section, b) {
  if (b + 1 < section.bars) return chordAt(section, b + 1);
  const next = info.sections[section.index + 1];
  return next ? chordAt({ ...next, bars: 16 }, 0) : Am9;
}

// ── Bass: the disco octave bounce ────────────────────────────
// One character per 16th note:
//   r root (low)   o root an octave up   f fifth   s seventh   t the third, up high
//   a approach: one semitone below the next bar's root (a funky passing note)
//   -  hold        .  silence
const BASS = {
  loop: ["r.o. r.o. r.o. r.o.", "r.o. r.o. r.or .o.a", "r.o. r.o. r.o. r.o.", "r.o. r.o. r.o. sofa"],
  verse: ["r-.o .r.o r-.o .or.", "r-.o .r.o r-.o .oa."],
  drive: ["r.r. r.r. r.r. r.r.", "r.r. r.r. r.r. o.oa"], // straight roots, pushing forward
  chorus: ["r.o. r.or .o.r r.oa", "r.o. r.or .o.r r.o.", "r.o. r.or .o.r sofa", "r.o. r.or .o.r tofa"], // busier
  break: ["r-.. .or. ..r. o.a.", "r-.. .or. ..ro .rf."],
};

// ── Guitar chops: x = a muted chop, o = a ghost scratch ──────
const GTR = {
  loop: ["..x. .ox. ..x. .ox.", "..x. .ox. .ox. x.xo"],
  verse: ["..x. ..x. ..x. ..xo", "..x. ..xo ..x. .ox."],
  chorus: ["o.x. o.xo o.x. o.xo", "o.x. o.xo .ox. x.x."],
};

// ── Drums ────────────────────────────────────────────────────
// The kick is always four on the floor, claps on 2 and 4, open hats on
// every offbeat. Closed hats fill in around them (x loud, o soft).
const HATS = {
  beats: "x... x... x... x...",
  sixteenths: "xo.o xo.o xo.o xo.o",
};

// Fills over the second half of a bar: s snare, h m l toms (high, mid,
// low), p a disco syndrum "pew". Wherever a fill has ".", the beat plays on.
const FILLS = {
  flam: ".... .... .... s.ss",
  snare: ".... .... s.s. ssss",
  toms: ".... .... s.h. m.l.",
  run: ".... .... sshh mmll",
  pew: ".... .... .... p...",
};
const TOMS = { h: "E3", m: "C3", l: "A2" };

// ── Melodies ─────────────────────────────────────────────────
// One token per 16th note: a note starts, "-" holds, "." is silence.
// Talkbox tokens carry the syllable it "sings": "C5/mir" (see WORDS).

// The hook in A minor (groove and outro), over the 4-bar loop
const HOOK_MINOR = [
  ".  .  E5 -  G5 -  C6 -  .  B5 -  G5 -  -  E5 -",
  "A5 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .",
  ".  .  E5 -  A5 -  C6 -  .  B5 -  A5 -  -  E5 -",
  "G5 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .",
];
// ...and its talkbox answers, in the gaps
const ANSWER_MINOR = [
  null,
  ".  .  .  .  .  .  .  .  C5/mir - B4/ror - A4/ball - - -",
  null,
  ".  .  .  .  .  .  .  .  .  .  D5/mo - - B4/tel - -",
];

// The same hook in C major, a third higher: the chorus lift
const HOOK_MAJOR = [
  ".  .  G5 -  C6 -  E6 -  .  D6 -  C6 -  -  G5 -",
  "B5 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .",
  ".  .  G5 -  C6 -  E6 -  .  D6 -  C6 -  -  B5 -",
  "A5 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .",
  ".  .  G5 -  C6 -  E6 -  .  D6 -  C6 -  -  G5 -",
  "B5 -  -  -  G5 -  -  -  .  .  .  .  .  .  .  .",
  ".  .  F5 -  A5 -  D6 -  .  E6 -  D6 -  -  C6 -",
  "B5 -  -  -  -  -  -  -  .  .  .  .  .  .  .  .",
];
const ANSWER_MAJOR = [
  null,
  ".  .  .  .  .  .  .  .  G4/mir - A4/ror - B4/ball - - -",
  null,
  ".  .  .  .  .  .  .  .  .  .  C5/mo - - A4/tel - -",
  null,
  ".  .  .  .  .  .  .  .  B4/mir - A4/ror - G4/ball - - -",
  null,
  ".  .  .  .  .  .  .  .  D5/mo - - - B4/tel - - -",
];
// When the talkbox sings the hook (Chorus 2), the syllable for each step
const HOOK_WORDS = { 0: "oh", 2: "mir", 4: "ror", 6: "ball", 9: "mo", 11: "tel", 14: "oh" };

// The verse, sung by the talkbox over VERSE
const VERSE_TALK = [
  ".  .  A4/ne - C5/on - . E5/sign - - D5/on - C5/the - . .",
  "B4/road - - - G4/side - - - . . . . . . . .",
  ".  .  A4/key - C5/to - . F5/room - - E5/nine - C5/teen - . .",
  "D5/down - - - B4/stairs - - - . . . . . . . .",
  ".  .  A4/the - C5/floor - . E5/is - - G5/glow - E5/ing - . .",
  "D5/all - - - B4/night - - - . . . . . . . .",
  "C5/dance - - - A4/a - - - F4/way - - - A4/the - . .",
  "G#4/blue - - - - - - - B4/oh - - - D5/oh - - -",
];
// The lead's little answers in the second half of the verse
const VERSE_LEAD = [
  null,
  ".  .  .  .  .  .  .  .  .  B5 -  G5 -  -  E5 -",
  null,
  ".  .  .  .  .  .  .  .  .  D6 -  B5 -  -  G5 -",
  null,
  ".  .  .  .  .  .  .  .  .  G5 -  B5 -  -  D6 -",
  null,
  null,
];
// Over LIFT (end of the verse, and the build): "mirrorball" climbing
const LIFT_TALK = [
  null,
  ".  .  .  .  .  .  .  .  B4/mir - C5/ror - D5/ball - - -",
  null,
  ".  .  .  .  .  .  .  .  C5/mir - D5/ror - E5/ball - - -",
  null,
  ".  .  .  .  .  .  .  .  D5/mir - E5/ror - G5/ball - - -",
  "C5/mo - - - - - - - A4/tel - - - - - - -",
  "B4/oh - - - - - - - D5/ooh - - - - - - -",
];
const FINAL_TALK = "C5/mo - - - A4/tel - - - - - - - - - - -";

// ── The talkbox's mouth ──────────────────────────────────────
// Each vowel is two formant frequencies (Hz). A syllable glides through
// three shapes: start (consonant), middle (vowel), end.
const VOWELS = {
  i: [300, 2200], e: [540, 1800], a: [760, 1250], aw: [640, 1000], o: [480, 860],
  u: [330, 780], er: [480, 1350], m: [260, 900], n: [300, 1500], l: [380, 1000],
  r: [420, 1200], d: [350, 1600], s: [400, 2000], k: [350, 1900],
};
const WORDS = {
  mir: ["m", "i", "er"], ror: ["r", "o", "er"], ball: ["d", "aw", "l"], mo: ["m", "o", "u"], tel: ["d", "e", "l"],
  ne: ["n", "i", "i"], on: ["a", "aw", "n"], sign: ["s", "a", "i"], the: ["d", "er", "er"], road: ["r", "o", "u"],
  side: ["s", "a", "i"], key: ["k", "i", "i"], to: ["d", "u", "u"], room: ["r", "u", "m"], nine: ["n", "a", "n"],
  teen: ["d", "i", "n"], down: ["d", "a", "u"], stairs: ["s", "e", "er"], floor: ["l", "o", "er"], is: ["i", "i", "s"],
  glow: ["l", "o", "u"], ing: ["i", "i", "n"], all: ["aw", "aw", "l"], night: ["n", "a", "i"], dance: ["d", "a", "n"],
  a: ["er", "er", "er"], way: ["u", "e", "i"], blue: ["l", "u", "u"], oh: ["o", "o", "u"], ooh: ["u", "u", "u"],
};

// ── String runs into sections in the build: bar → [from, to] ─
// Each is a one-octave sweep over the last beat, landing on the next downbeat.
const BUILD_RUNS = { 0: ["G4", "G5"], 2: ["C5", "C6"], 4: ["E5", "E6"], 5: ["F5", "F6"], 6: ["G5", "G6"] };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The French-house filter over the whole band (Hz). Opens through the intro,
// dives for the break, opens through the build, closes in the outro, and
// opens a little for the last chord.
const LOOP_CUTOFF = automation(
  [
    [0, 240], [4, 380], [8, 750], [12, 2200], [15.5, 11000], [16, 20000],
    [79.5, 20000], [80, 520], [88, 640], [96, 900], [100, 2200], [103.5, 12000], [104, 20000],
    [134, 20000], [143.75, 420], [144, 2400], [148, 700],
  ],
  { exponential: true },
);

// How bright the strings are: darker in the verse and break, open in the choruses
const STRING_CUTOFF = automation(
  [
    [0, 2400], [32, 2400], [32, 1700], [48, 1700], [56, 3400],
    [80, 3400], [80, 1500], [96, 1500], [104, 3600], [128, 3600], [128, 3000],
  ],
  { exponential: true },
);

// Thins the mix out at the very end of the lift and the build
const MIX_HIGHPASS = automation(
  [[54, 20], [55.75, 200], [56, 20], [102, 20], [103.75, 320], [104, 20]],
  { exponential: true },
);

// In the break, the claps skip the filter so they stay crisp over the muffled bass
const CLAP_DRY = automation([[80, 0], [80, 0.9], [96, 0.9], [96, 0]]);
// ...and the talkbox echoes further
const TALK_ECHO = automation([[80, 0.18], [80, 0.55], [96, 0.55], [96, 0.18]]);

const FADE = automation([[144, 1], [148, 0.03]], { exponential: true });

// ── Small helpers (plain functions, no Tone objects) ─────────
const tr = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const gridAt = (pattern, step) => pattern.replace(/[\s|]/g, "")[step] ?? ".";

// A deterministic "random" number in [0, 1) for humanizing: the same bar
// and step always give the same value.
function hash(a, b, salt = 0) {
  let h = Math.imul(a + 0x9e37, 0x85ebca6b) ^ Math.imul(b + 0x632b, 0xc2b2ae35) ^ Math.imul(salt + 1, 0x27d4eb2f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// The white keys (A minor = C major) from one note to another, as MIDI numbers
const WHITE = [0, 2, 4, 5, 7, 9, 11];
function whiteKeys(from, to) {
  const a = Tone.Frequency(from).toMidi();
  const b = Tone.Frequency(to).toMidi();
  const dir = b >= a ? 1 : -1;
  const notes = [];
  for (let m = a; dir > 0 ? m <= b : m >= b; m += dir) if (WHITE.includes(m % 12)) notes.push(m);
  return notes;
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["strings", "drums", "guitar-electric"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { pad: -8, runs: -4, crash: -27, guitar: -13.5 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, crash, riser, dry claps ──────────────────────────┐
  //   drums (not the kick) ─────────┐                         │
  //   bass, sub ─→ bassBus (ducks) ─┤                         │
  //   guitar, strings ─→ pump ──────┼─→ loopFilter ───────────┴→ post ─→ mixHighpass ─→ master ─→ speakers
  //   lead, talkbox ─→ voxBus ──────┤                         master ─→ peak catcher ─→ speakers
  //   reverb and delay returns ─────┘
  // The kick skips loopFilter: a clean kick under a muffled loop is the
  // French-house sound. pump dips on every kick (deepest in the intro).

  // The peak catcher: a fast compressor that only acts above -4 dBFS, for the
  // odd moment when bass, strings, lead and chops all crest together. Web
  // Audio compressors add make-up gain (0.6 × threshold × (1 − 1/ratio) dB);
  // the gain after it takes that back off, so everything below the threshold
  // comes out exactly as loud as it went in.
  const CATCH = { threshold: -4, ratio: 20 };
  const catchTrim = add(new Tone.Gain(Tone.dbToGain(0.6 * CATCH.threshold * (1 - 1 / CATCH.ratio))).toDestination());
  const catcher = add(new Tone.Compressor({ ...CATCH, knee: 0, attack: 0.002, release: 0.12 }).connect(catchTrim));
  const master = add(new Tone.Gain(1).connect(catcher));
  const mixHighpass = add(new Tone.Filter(20, "highpass").connect(master));
  const post = add(new Tone.Gain(1).connect(mixHighpass));
  const loopFilter = add(new Tone.Filter({ type: "lowpass", frequency: 20000, rolloff: -24, Q: 2 }).connect(post));

  const drumBus = add(new Tone.Gain(1).connect(loopFilter));
  const bassBus = add(new Tone.Gain(1).connect(loopFilter));
  const pump = add(new Tone.Gain(1).connect(loopFilter));
  const voxBus = add(new Tone.Gain(1).connect(loopFilter));

  // One room reverb and one dotted-8th delay, shared through send gains
  const verbIn = add(new Tone.Gain(1));
  verbIn.chain(
    add(new Tone.Filter(280, "highpass")),
    add(new Tone.Reverb({ decay: 2.6, preDelay: 0.025, wet: 1 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })),
    loopFilter,
  );
  const send = (amount) => add(new Tone.Gain(amount).connect(verbIn));

  const delayIn = add(new Tone.Gain(1));
  delayIn.chain(
    add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.32, wet: 1 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 })),
    add(new Tone.Filter(250, "highpass")),
    loopFilter,
  );
  const echo = (amount) => add(new Tone.Gain(amount).connect(delayIn));

  // A smooth dip: down just before the hit, held for `hold` seconds, back up
  // by `recover` seconds.
  function duck(param, time, depth, recover, hold = 0.02) {
    param.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    param.linearRampToValueAtTime(depth, time);
    param.linearRampToValueAtTime(depth, time + hold);
    param.linearRampToValueAtTime(1, time + recover);
  }

  // ── Drums ───────────────────────────────────────────────────
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.05,
      octaves: 5,
      envelope: { attack: 0.001, decay: 0.3, sustain: 0, release: 0.05 },
      volume: -8.5,
    }).connect(post),
  );

  // Clap: one noise burst, chopped into three quick flutters by a gain
  // (like several hands), through a steep 5 kHz lowpass.
  const clapSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.05 },
      volume: -13,
    }),
  );
  const clapShape = add(new Tone.Gain(1));
  const clapOut = add(new Tone.Gain(1).connect(drumBus));
  clapSynth.chain(
    clapShape,
    add(new Tone.Filter(850, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 })),
    clapOut,
  );
  const clapDry = add(new Tone.Gain(0).connect(post));
  clapOut.connect(clapDry);
  clapOut.connect(send(0.25));

  // Snare: a noise crack plus a short pitched body
  const snareNoise = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.04 },
      volume: -19,
    }),
  );
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 }));
  snareNoise.chain(add(new Tone.Filter(250, "highpass")), snareTone, drumBus);
  snareTone.connect(send(0.15));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.02,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
      volume: -21,
    }).connect(drumBus),
  );

  // Hats: one noise voice, short for closed and longer for open
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.03, sustain: 0, release: 0.03 },
      volume: -30,
    }),
  );
  hatSynth.chain(
    add(new Tone.Filter(7500, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 12000, rolloff: -12 })),
    drumBus,
  );

  // Toms, and the disco syndrum (the same drum with a long pitch drop)
  const tomSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.08,
      octaves: 2.2,
      envelope: { attack: 0.001, decay: 0.35, sustain: 0, release: 0.1 },
      volume: -16,
    }).connect(drumBus),
  );
  tomSynth.connect(send(0.2));

  // Crash and riser skip the loop filter so they stay bright
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone, post);
  crashTone.connect(send(0.3));

  const riserFilter = add(new Tone.Filter({ type: "bandpass", frequency: 400, Q: 1.4 }));
  const riserSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 2, attackCurve: "exponential", decay: 0.01, sustain: 1, release: 0.06 },
      volume: -22,
    }),
  );
  riserSynth.chain(riserFilter, post);
  riserFilter.connect(send(0.3));

  let pumpDepth = 1; // how far the band dips on each kick; set by each section

  function kickHit(time, velocity = 1) {
    kickSynth.triggerAttackRelease("A1", "8n", time, velocity);
    duck(bassBus.gain, time, 0.5, 0.17, 0.06); // under the kick's thump, then back to bouncing
    if (pumpDepth < 1) duck(pump.gain, time, pumpDepth, 0.32);
  }
  function clap(time, velocity = 1) {
    const g = clapShape.gain;
    g.cancelAndHoldAtTime(time);
    g.linearRampToValueAtTime(0.15, time + 0.006);
    g.linearRampToValueAtTime(1, time + 0.01);
    g.linearRampToValueAtTime(0.15, time + 0.016);
    g.linearRampToValueAtTime(1, time + 0.02);
    clapSynth.triggerAttackRelease(0.15, time, velocity);
  }
  function snare(time, velocity = 1, pitch = 0) {
    snareNoise.envelope.decay = 0.15;
    snareNoise.triggerAttackRelease(0.12, time, velocity);
    snareBody.triggerAttackRelease(tr("E3", pitch), 0.08, time, velocity);
  }
  function ghost(time, velocity) {
    snareNoise.envelope.decay = 0.05;
    snareNoise.triggerAttackRelease(0.03, time, velocity);
  }
  function closedHat(time, velocity) {
    hatSynth.envelope.decay = 0.03;
    hatSynth.triggerAttackRelease(0.02, time, velocity);
  }
  function openHat(time, velocity) {
    hatSynth.envelope.decay = 0.2;
    hatSynth.triggerAttackRelease(0.16, time, velocity);
  }
  function tom(time, note, velocity = 0.85) {
    tomSynth.pitchDecay = 0.08;
    tomSynth.octaves = 2.2;
    tomSynth.triggerAttackRelease(note, 0.25, time, velocity);
  }
  function pew(time, velocity = 0.8) {
    tomSynth.pitchDecay = 0.35;
    tomSynth.octaves = 3;
    tomSynth.triggerAttackRelease("A2", 0.45, time, velocity);
  }
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // A noise sweep that rises over `length` seconds and stops on the downbeat.
  function riser(time, length, velocity = 1) {
    riserSynth.envelope.attack = length;
    const f = riserFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(400, time + 0.02);
    f.exponentialRampToValueAtTime(6500, time + length);
    riserSynth.triggerAttackRelease(length, time, velocity);
  }

  // One step of the beat. Options say which parts play.
  function drums(ctx, { kicks = true, kickLevel = 1, claps = true, snares = false, open = true, hats = null, ghosts = false, fill = null, level = 1 } = {}) {
    const { time, bar, step } = ctx;
    if (kicks && step % 4 === 0) kickHit(time, kickLevel);
    const f = fill && step >= 8 ? gridAt(FILLS[fill], step) : ".";
    if (f !== ".") {
      if (f === "s") snare(time, 0.55 + 0.05 * (step - 8));
      else if (f === "p") pew(time);
      else tom(time, TOMS[f]);
      return;
    }
    const backbeat = step === 4 || step === 12;
    if (backbeat && claps) clap(time + 0.006, level); // a hair after the kick
    if (backbeat && snares) snare(time, 0.8 * level);
    if (!backbeat && ghosts && (step === 7 || step === 15) && hash(bar, step, 1) > 0.55) {
      ghost(time, 0.12 + 0.1 * hash(bar, step, 2));
    }
    if (open && step % 4 === 2) openHat(time, level * (0.7 + 0.2 * hash(bar, step, 3)));
    else if (hats) {
      const h = hit(hats, step);
      if (h) closedHat(time, h * level * (0.7 + 0.3 * hash(bar, step, 4)));
    }
  }

  // ── Bass: a plucky saw bouncing in octaves, plus a sine sub ─
  // The saw's own filter envelope gives each note its "pluck"; the
  // sub doubles only the low notes, for weight.
  const bassSynth = add(
    new Tone.MonoSynth({
      oscillator: { type: "sawtooth" },
      filter: { type: "lowpass", rolloff: -24, Q: 0.5 },
      envelope: { attack: 0.003, decay: 0.2, sustain: 0.65, release: 0.05 },
      filterEnvelope: { attack: 0.003, decay: 0.15, sustain: 0.25, release: 0.1, baseFrequency: 150, octaves: 3, exponent: 2 },
      volume: -14,
    }),
  );
  bassSynth.connect(bassBus); // no highpass: its phase shift makes the saw's peaks taller
  const subSynth = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.005, decay: 0.08, sustain: 0.9, release: 0.05 },
      volume: -15,
    }).connect(bassBus),
  );

  function bass(ctx, patterns, level = 1) {
    const { time, step, s, chord, next } = ctx;
    const b = noteAt(patterns[s % patterns.length], step);
    if (!b) return;
    const up = { o: 12, s: chord.seventh, t: 12 + chord.third }[b.symbol];
    const low = up === undefined;
    const note =
      b.symbol === "a" ? tr(next.root, -1) : tr(chord.root, b.symbol === "f" ? 7 : (up ?? 0));
    const length = steps(Math.max(b.length, 1.5)) * 0.85; // short and bouncy
    const velocity = level * (step === 0 ? 1 : low ? 0.92 : 0.8);
    bassSynth.triggerAttackRelease(note, length, time, velocity);
    if (low) subSynth.triggerAttackRelease(note, length, time, level * 0.9);
  }

  // ── Strings: a lush pad and fast runs, sharing one filter and chorus
  const stringFilter = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12, Q: 0.7 }));
  const stringChorus = add(
    new Tone.Chorus({ frequency: 0.5, delayTime: 3.5, depth: 0.6, spread: 180, wet: 0.5 }).start(),
  );
  const strings = add(new Tone.Gain(1).connect(pump));
  stringFilter.chain(add(new Tone.Filter(200, "highpass")), stringChorus, strings);
  strings.connect(send(0.35));

  const pad = add(sampler("strings", { attack: 0.3, release: 1.4, volume: VOLUME.pad }).connect(stringFilter));
  const runSynth = add(sampler("strings", { release: 0.25, volume: VOLUME.runs }).connect(stringFilter));

  // Holds the bar's chord until the chord changes (or the section ends).
  // `from`: the section bar where the pad comes in.
  function pads(ctx, voicing, velocity, from = 0) {
    const { time, step, section, s } = ctx;
    if (step !== 0 || s < from) return;
    const chord = chordAt(section, s);
    if (s > from && chordAt(section, s - 1) === chord) return; // still ringing
    let bars = 1;
    while (s + bars < section.bars && chordAt(section, s + bars) === chord) bars++;
    // Each voice a few ms after the last (inaudible under the slow attack), like
    // players who don't all start the bow at once
    chord[voicing].forEach((note, i) => {
      const offset = [0, 0.0043, 0.0021, 0.0067, 0.0031][i] ?? 0;
      pad.triggerAttackRelease(note, steps(bars * 16 - 0.5) - offset, time + offset, velocity);
    });
  }

  // A sweeping scale (with the octave below) that lands on `to` exactly
  // `length` 16ths after it starts, and holds it for `hold` 16ths.
  function run(time, from, to, length, velocity = 0.7, hold = 4) {
    const notes = whiteKeys(from, to);
    const gap = steps(length) / (notes.length - 1);
    const rising = notes.at(-1) > notes[0];
    notes.forEach((midi, i) => {
      const last = i === notes.length - 1;
      const shape = i / (notes.length - 1);
      const v = velocity * (rising ? 0.55 + 0.45 * shape : 1 - 0.4 * shape);
      runSynth.triggerAttackRelease([hz(midi), hz(midi - 12)], last ? steps(hold) : gap * 1.6, time + i * gap, v);
    });
  }

  // The strings play along with the hook
  function doubleHook(ctx, line, velocity = 0.4) {
    if (!line) return;
    const n = lineAt(line, ctx.step);
    if (n) runSynth.triggerAttackRelease(n.note, steps(n.length) * 0.95, ctx.time, velocity);
  }

  // ── Guitar: short, muted chords with a quick "wah" blip ──────
  const gtr = add(sampler("guitar-electric", { volume: VOLUME.guitar, release: 0.03 }));
  const gtrWah = add(new Tone.Filter({ type: "lowpass", frequency: 1200, rolloff: -12, Q: 3 }));
  const gtrOut = add(new Tone.Panner(0.3).connect(pump));
  gtr.chain(
    add(new Tone.Filter(380, "highpass")),
    gtrWah,
    add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12 })),
    gtrOut,
  );
  gtrOut.connect(send(0.1));
  gtrOut.connect(echo(0.06));

  function guitar(ctx, patterns, level = 1) {
    const { time, bar, step, s, chord } = ctx;
    const v = hit(patterns[s % patterns.length], step);
    if (!v) return;
    const scratch = v < 1;
    // Strum: downstrokes on the 8ths, upstrokes on the 16ths in between
    const notes = step % 2 ? [...chord.gtr].reverse() : chord.gtr;
    const velocity = level * (scratch ? 0.35 : 0.8) * (0.9 + 0.1 * hash(bar, step, 5));
    notes.forEach((note, i) => gtr.triggerAttackRelease(note, scratch ? 0.02 : 0.06, time + i * 0.005, velocity));
    const f = gtrWah.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(scratch ? 1600 : 2800, time + 0.012);
    f.exponentialRampToValueAtTime(1100, time + 0.09);
  }

  // ── Lead: bright but smooth, like an old analog mono synth ──
  // Detuned saws, a filter envelope for the bite, a lowpass to keep it
  // smooth, and vibrato that blooms on long notes.
  const lead = add(
    new Tone.MonoSynth({
      oscillator: { type: "fatsawtooth", count: 3, spread: 14 },
      filter: { type: "lowpass", rolloff: -24, Q: 1.2 },
      envelope: { attack: 0.008, decay: 0.3, sustain: 0.75, release: 0.25 },
      filterEnvelope: { attack: 0.01, decay: 0.35, sustain: 0.55, release: 0.3, baseFrequency: 700, octaves: 2.4 },
      portamento: 0.02,
      volume: -8,
    }),
  );
  const leadVibrato = add(new Tone.Vibrato({ frequency: 5.2, depth: 0 }));
  const leadOut = add(new Tone.Gain(1).connect(voxBus));
  lead.chain(
    add(new Tone.Filter(180, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 })),
    leadVibrato,
    leadOut,
  );
  leadOut.connect(echo(0.2));
  leadOut.connect(send(0.22));

  function melody(ctx, line, velocity = 0.85, octave = 0) {
    if (!line) return;
    const n = lineAt(line, ctx.step);
    if (!n) return;
    const { time } = ctx;
    const length = steps(n.length) * 0.92;
    lead.triggerAttackRelease(tr(n.note.split("/")[0], octave), length, time, velocity);
    const depth = leadVibrato.depth;
    depth.cancelAndHoldAtTime(time);
    depth.linearRampToValueAtTime(0, time + 0.03);
    if (length > 0.35) {
      depth.linearRampToValueAtTime(0, time + 0.18);
      depth.linearRampToValueAtTime(0.09, time + Math.min(length, 0.7));
    }
  }

  // ── Talkbox: saws through two moving bandpass "formants" (the
  //    shape of a mouth) plus a little throat, so each note sings a vowel.
  //    Three slightly detuned saws, not one: a single saw's sharp edges make
  //    the formant filters ring in spikes.
  const talk = add(
    new Tone.Synth({
      oscillator: { type: "fatsawtooth", count: 3, spread: 8 },
      envelope: { attack: 0.015, decay: 0.1, sustain: 0.9, release: 0.08 },
      portamento: 0.03,
      volume: -6.5,
    }),
  );
  const formant1 = add(new Tone.Filter({ type: "bandpass", frequency: 500, Q: 5 }));
  const formant2 = add(new Tone.Filter({ type: "bandpass", frequency: 1200, Q: 7 }));
  const throat = add(new Tone.Filter({ type: "lowpass", frequency: 800, rolloff: -12 }));
  const talkSum = add(new Tone.Gain(1));
  talk.fan(formant1, formant2, throat);
  formant1.connect(add(new Tone.Gain(1.6).connect(talkSum)));
  formant2.connect(add(new Tone.Gain(1.3).connect(talkSum)));
  throat.connect(add(new Tone.Gain(0.25).connect(talkSum)));
  const talkOut = add(new Tone.Gain(1).connect(voxBus));
  talkSum.chain(
    add(new Tone.Vibrato({ frequency: 5.6, depth: 0.04 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })),
    add(new Tone.Panner(-0.15)),
    talkOut,
  );
  const talkEcho = add(new Tone.Gain(0.18).connect(delayIn));
  talkOut.connect(talkEcho);
  talkOut.connect(send(0.2));

  // Sing one syllable: the mouth moves start → vowel (held) → end.
  function say(time, note, word, length, velocity) {
    const [a, b, c] = (WORDS[word] ?? WORDS.oh).map((v) => VOWELS[v]);
    const open = time + Math.min(0.07, length * 0.3);
    const close = time + Math.max(length * 0.7, open - time + 0.01);
    [formant1.frequency, formant2.frequency].forEach((f, i) => {
      f.cancelAndHoldAtTime(time);
      f.exponentialRampToValueAtTime(a[i], time + 0.01);
      f.exponentialRampToValueAtTime(b[i], open);
      f.exponentialRampToValueAtTime(b[i], close);
      f.exponentialRampToValueAtTime(c[i], time + length);
    });
    talk.triggerAttackRelease(note, length, time, velocity);
  }

  function talkLine(ctx, line, velocity = 0.9, octave = 0) {
    if (!line) return;
    const n = lineAt(line, ctx.step);
    if (!n) return;
    const [note, word] = n.note.split("/");
    say(ctx.time, tr(note, octave), word ?? HOOK_WORDS[ctx.step] ?? "oh", steps(n.length) * 0.92, velocity);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets ctx = { time, bar, step, section, s, progress, chord, next }:
  // s is the bar within the section, progress goes 0 → 1 across it.

  function intro(ctx) {
    const { time, step, s } = ctx;
    pumpDepth = 0.5; // the muffled loop breathes hard against the clean kick
    drums(ctx, { kickLevel: 0.9, hats: s >= 8 ? HATS.sixteenths : null, fill: s === 7 ? "flam" : s === 15 ? "toms" : null });
    bass(ctx, BASS.loop);
    guitar(ctx, GTR.loop, 0.85);
    pads(ctx, "pad", 0.5);
    if (s >= 8 && s < 15) talkLine(ctx, ANSWER_MINOR[s % 4], 0.75); // a teaser through the filter
    if (s === 12 && step === 0) riser(time, steps(64), 0.9);
    if (s === 15 && step === 8) run(time, "A4", "A6", 8, 0.7);
  }

  function groove(ctx) {
    const { time, step, s } = ctx;
    pumpDepth = 0.8;
    if (s === 0 && step === 0) crash(time, 0.9);
    drums(ctx, { snares: true, hats: HATS.sixteenths, ghosts: true, fill: s === 7 ? "flam" : s === 15 ? "run" : null });
    bass(ctx, BASS.loop, 0.95);
    guitar(ctx, GTR.loop, 0.9);
    pads(ctx, "pad", 0.6);
    talkLine(ctx, ANSWER_MINOR[s % 4], 0.8);
    if (s >= 8) melody(ctx, HOOK_MINOR[s % 4], 0.8); // the hook arrives, in A minor
    if (s === 15 && step === 12) run(time, "A4", "A5", 4, 0.55);
  }

  function verse(ctx) {
    const { time, step, s } = ctx;
    if (s === 0 && step === 0) crash(time, 0.45);
    if (s < 16) {
      // The talkbox sings; the band steps back (no snare, no strings at first)
      pumpDepth = 0.85;
      const fill = s === 7 ? "pew" : s === 15 ? "flam" : null;
      drums(ctx, { hats: s < 8 ? HATS.beats : HATS.sixteenths, ghosts: s >= 8, fill });
      bass(ctx, BASS.verse);
      guitar(ctx, GTR.verse, 0.95);
      if (s >= 8) pads(ctx, "pad", 0.6, 8);
      talkLine(ctx, VERSE_TALK[s % 8], 1.2);
      if (s >= 8) melody(ctx, VERSE_LEAD[s % 8], 0.7);
      if (s === 15 && step === 12) run(time, "C5", "A5", 4, 0.5);
    } else {
      // The lift: straight driving bass, brighter strings, "mirrorball" climbing
      const l = s - 16;
      pumpDepth = 0.8;
      drums(ctx, { snares: l >= 4, hats: HATS.sixteenths, ghosts: true, fill: l === 7 ? "snare" : null });
      bass(ctx, BASS.drive, 0.95);
      guitar(ctx, GTR.chorus, 0.9);
      pads(ctx, "lift", 0.6 + 0.05 * l);
      talkLine(ctx, LIFT_TALK[l], 1.1);
      if (l === 6 && step === 0) riser(time, steps(32), 0.8);
      if (l === 7 && step === 8) run(time, "C4", "C6", 8, 0.8);
    }
  }

  function chorus(ctx) {
    const { time, step, s, section } = ctx;
    const phrase = Math.floor(s / 8);
    const p = s % 8;
    const last = s === section.bars - 1;
    pumpDepth = 0.75;
    if (p === 0 && step === 0) crash(time, phrase === 0 ? 1 : 0.6);
    const fill = last ? "run" : p === 7 ? (phrase === 0 ? "flam" : "toms") : null;
    drums(ctx, { snares: true, hats: HATS.sixteenths, ghosts: true, fill });
    bass(ctx, BASS.chorus);
    guitar(ctx, GTR.chorus);
    pads(ctx, "lift", 0.95);

    // Chorus 2, second phrase: the talkbox sings the hook and the lead answers
    if (section.second && phrase === 1) {
      talkLine(ctx, HOOK_MAJOR[p], 0.85, -12);
      melody(ctx, ANSWER_MAJOR[p], 0.75, 12);
    } else {
      melody(ctx, HOOK_MAJOR[p], 0.9);
      talkLine(ctx, ANSWER_MAJOR[p], 0.7);
    }
    if (phrase === 2) doubleHook(ctx, HOOK_MAJOR[p]); // the strings join the hook

    // Glittery string swoops into bars 4 and 8 of each phrase
    const swoops = section.second || phrase > 0;
    if (swoops && step === 13 && p === 3) run(time, "G5", "E6", 3, 0.5, 6);
    if (swoops && step === 13 && p === 7 && !last) run(time, "B5", "G6", 3, 0.5, 6);

    // Chorus 1 dives into the break (see LOOP_CUTOFF); Chorus 2 sweeps into the outro
    if (last && section.second) {
      if (step === 0) riser(time, steps(16), 0.7);
      if (step === 8) run(time, "A4", "A6", 8, 0.7);
    }
  }

  function breakdown(ctx) {
    const { time, step, s } = ctx;
    const back = s >= 8; // the kick, hats and guitar creep back in
    pumpDepth = back ? 0.8 : 1;
    if (s === 0 && step === 0) crash(time, 0.5);
    drums(ctx, { kicks: back, kickLevel: 0.85, open: back, fill: s === 7 ? "pew" : s === 15 ? "snare" : null });
    bass(ctx, BASS.break, 1);
    if (back) guitar(ctx, GTR.verse, 0.85);
    pads(ctx, "pad", 0.5);
    if (s >= 4) talkLine(ctx, ANSWER_MINOR[s % 4], 0.95); // echoing (TALK_ECHO)
  }

  function build(ctx) {
    const { time, step, s, progress } = ctx;
    pumpDepth = 0.8;
    if (step % 4 === 0) kickHit(time, 0.75 + 0.25 * progress);
    if (s < 6 && (step === 4 || step === 12)) clap(time + 0.006, 0.9);
    if (s >= 2 && step % 4 === 2) openHat(time, 0.45 + 0.4 * progress);

    // Snare roll: a hit every 8, 4, 2, then 1 sixteenths, rising in pitch,
    // doubled into 32nds over the last two beats
    const every = [8, 8, 4, 4, 2, 2, 1, 1][s];
    if ((step - (every === 8 ? 4 : 0)) % every === 0) {
      const velocity = 0.25 + 0.55 * progress;
      const pitch = Math.round(progress * 7);
      snare(time, velocity, pitch);
      if (s === 7 && step >= 8) snare(time + steps(0.5), velocity, pitch);
    }

    bass(ctx, BASS.drive);
    if (s >= 4) guitar(ctx, GTR.chorus, 0.6 + 0.3 * progress);
    pads(ctx, "lift", 0.65 + 0.3 * progress);
    talkLine(ctx, LIFT_TALK[s], 1.1);

    // String runs climbing higher each time, then a big two-octave sweep
    const runTo = BUILD_RUNS[s];
    if (runTo && step === 12) run(time, runTo[0], runTo[1], 4, 0.5 + 0.3 * progress);
    if (s === 7 && step === 8) run(time, "C4", "C6", 8, 0.85);
    if (s === 4 && step === 0) riser(time, steps(64), 1);
  }

  function outro(ctx) {
    const { time, step, s, chord } = ctx;
    pumpDepth = 0.6;
    if (s === 0 && step === 0) crash(time, 0.9);
    pads(ctx, s >= 16 ? "lift" : "pad", s >= 16 ? 0.8 : 0.5);
    if (s < 16) {
      // The groove plays on while the filter closes (LOOP_CUTOFF); parts drop out
      const fill = s === 7 ? "toms" : s === 15 ? "pew" : null;
      drums(ctx, { snares: s < 12, hats: s < 12 ? HATS.sixteenths : null, open: s < 14, ghosts: s < 8, fill });
      bass(ctx, BASS.loop, 0.95);
      if (s < 14) guitar(ctx, GTR.loop, 0.85);
      if (s < 8) melody(ctx, HOOK_MINOR[s % 4], 0.8);
      if (s < 12) talkLine(ctx, ANSWER_MINOR[s % 4], 0.75);
      if (s === 15 && step === 8) run(time, "A6", "A4", 8, 0.6); // glitter falling
    } else {
      // The last hit: kick, crash, a long bass note and the chord, ringing out
      if (s === 16 && step === 0) {
        kickHit(time, 1);
        crash(time, 1);
        bassSynth.triggerAttackRelease(chord.root, steps(28), time, 0.9);
        subSynth.triggerAttackRelease(chord.root, steps(28), time, 0.9);
      }
      if (s === 16) talkLine(ctx, FINAL_TALK, 0.85);
    }
  }

  const PLAY = { intro, groove, verse, chorus, break: breakdown, build, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let first = true; // the first step after Play: snap the lanes into place
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const s = section.bar;
      const position = bar + step / 16;

      // Follow the automation lanes. On the very first step (say, starting
      // at the break) the filters get there in 5 ms instead of sweeping.
      const glide = first ? 0.005 : steps(1);
      first = false;
      loopFilter.frequency.rampTo(LOOP_CUTOFF(position), glide, time);
      stringFilter.frequency.rampTo(STRING_CUTOFF(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      clapDry.gain.rampTo(CLAP_DRY(position), glide, time);
      talkEcho.gain.rampTo(TALK_ECHO(position), glide, time);
      master.gain.rampTo(FADE(position), glide, time);

      PLAY[section.type]({
        time,
        bar,
        step,
        section,
        s,
        progress: (s * 16 + step) / (section.bars * 16),
        chord: chordAt(section, s),
        next: nextChord(section, s),
      });
    }),
  );

  return dispose;
}
