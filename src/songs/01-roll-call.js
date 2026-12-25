// ─────────────────────────────────────────────────────────────
//  Roll Call: carnival bass in G minor, 108 bpm.
//
//  The band is called out one name at a time, and each answers with a
//  tune of its own over a heavy bass and a crowd of hand drums. At the
//  end everybody plays at once: the tunes were written to fit together.
//  About 4:44 (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Hands      a cajón and a shaker; kalimba and claves at 2, congas at 4
//    8   Bass       the bass guitar's riff over a sine sub, and the kick
//    16  Marimba    the backbeat, and the marimba's tune; plucked strings at 24
//    32  Horns      the drop: a growling bass under trumpet, sax and trombone; a flute answers at 40
//    48  Guitar     the kick stops: a nylon guitar sings, the flute joins it at 56
//    64  Saxophone  half-time: long sliding bass notes, a tenor sax solo over E♭ → F → Gm
//    80  Drums      congas, bongos and toms trade two bars each, then trade with the bass
//    96  Everybody  marimba and horns together, then the guitar's tune on top, then the sax breaks loose
//    120 Dismissed  the band thins out, one last hit
//
//  Harmony: Gm7 → B♭ → C7 → E♭ F, a bar each (the C7's E natural is the
//  bright note; E♭ takes it back). Saxophone moves to E♭ → F → Gm → Gm.
//
//  Everything with a skin, a string, a reed or a bar of wood is a
//  recording (src/lib/samples.js), played a few milliseconds behind the
//  beat, a different amount each note. The congas and toms are retuned
//  to notes of G minor (`rate` in CONGA_HITS and TOM_HITS). The bass is
//  three layers (src/lib/bass-music.js): a sine sub that is never
//  distorted, the recorded bass guitar cut below 100 Hz so the sub owns
//  the bottom, and in the drops a growl (detuned saws, a filter that
//  each note moves, a little drive). Every kick ducks all three.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// "groove" sections share one function. `kit` and `bass` name a drum
// pattern and a bass line (see KIT and BASS); every other field is the bar
// of the section where that part comes in.
export const info = {
  title: "Roll Call",
  description:
    "Carnival bass in G minor: a heavy bass and a crowd of hand drums call out marimba, horns, guitar, flute and saxophone one at a time, each with its own tune, and then they all play at once.",
  style: "Carnival bass", // a short label for the song list
  bpm: 108,
  tags: ["playful", "bass-heavy", "global", "groovy", "fable-5-2"],
  length: 128, // bars: 128 × 240 / 108 ≈ 4:44
  sections: [
    { name: "Hands", start: 0, type: "intro" },
    { name: "Bass", start: 8, type: "groove", kit: "walk", bass: "A", rim: 0, claves: 0, congas: 0, kalimba: 0 },
    { name: "Marimba", start: 16, type: "groove", kit: "walk", bass: "A", snare: 0, claves: 0, congas: 0, marimba: 0, pizz: 8, triangle: 8, build: true },
    { name: "Horns", start: 32, type: "groove", kit: "drop", bass: "D", growl: 0, snare: 0, congas: 0, tambourine: 0, cowbell: 8, horns: 0, answer: 8, pizz: 0 },
    { name: "Guitar", start: 48, type: "breakdown" },
    { name: "Saxophone", start: 64, type: "half" },
    { name: "Drums", start: 80, type: "drums" },
    { name: "Everybody", start: 96, type: "groove", kit: "drop", bass: "D", growl: 0, snare: 0, congas: 0, tambourine: 0, cowbell: 0, marimba: 0, horns: 0, tune: 8, kalimba: 8, pizz: 8, breaks: 16, tutti: true },
    { name: "Dismissed", start: 120, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -9, snare: -3, ghost: -9, rim: -9, claps: -12, hats: -6, toms: -3, crash: -19, cajon: 2, shaker: -4, claves: -6, congas: 0, bongos: -2, cowbell: -13, tambourine: -7, triangle: -10, sub: -14, bass: -3, growl: -5, marimba: -3, kalimba: -4, pizz: -9, guitar: 0, flute: -2, trumpet: 0, sax: 0, trombone: 0 };

// ── Harmony ──────────────────────────────────────────────────
// Each chord: its bass note, the three notes the plucked strings play, and
// the long notes the brass holds under the saxophone.
const CHORDS = {
  Gm: { root: "G1", pizz: ["F4", "Bb4", "D5"], low: ["Bb3", "D4"], high: "G4" },
  Bb: { root: "Bb1", pizz: ["F4", "Bb4", "D5"] },
  C: { root: "C2", pizz: ["E4", "Bb4", "D5"] },
  Eb: { root: "Eb2", pizz: ["G4", "Bb4", "Eb5"], low: ["G3", "Bb3"], high: "Eb4" },
  F: { root: "F2", pizz: ["A4", "C5", "F5"], low: ["A3", "C4"], high: "F4" },
  Dsus: { root: "D2", pizz: ["G4", "A4", "D5"], low: ["A3", "D4"], high: "G4" },
};
// The four-bar cycle most of the song turns on; its last bar is two chords
const CYCLE = [["Gm"], ["Bb"], ["C"], ["Eb", "F"]];
// Dismissed ends E♭ F → Gm, so its last two bars skip ahead in the cycle
const LAST_BARS = [0, 1, 2, 3, 0, 1, 3, 0];
// Saxophone's own turn, ending on a D that wants to go home
const LIFT = ["Eb", "F", "Gm", "Gm"];

// ── Drums ────────────────────────────────────────────────────
// One character per 16th note; spaces are ignored.
//   X accent   x hit   o ghost   g the softest ghost   anything else: rest
const KIT = {
  // threes against the beat: the kick answers the bass riff
  walk: { kick: "X..x ..x. ..x. ..x.", snare: ".... X... .... X...", ghost: ".... ...o .o.. ...o", hat: "o.X. o.X. o.X. o.Xo" },
  // the drops: three, three and two, twice a bar
  drop: { kick: "X..x ..x. X..x ..x.", snare: ".... X... .... X...", ghost: ".o.. ...o .... .o.o", hat: "o.X. o.X. o.X. o.Xo" },
  // half-time: the snare waits for beat three
  half: { kick: "X... ...x ..x. ....", snare: ".... .... X... ....", ghost: ".... .o.. .... .o.o", hat: "x.o. x.o. x.o. x.oo" },
};
// The hand drums and the things that are shaken or struck
const HANDS = {
  cajon: "X... .... ..x. ....", // the low drum that starts the song
  shaker: "Xgxg Xgxg Xgxg Xgxg",
  claves: "x..x ..x. ..x. x...",
  cowbell: "X.o. X.o. X.o. X.oo",
  tambourine: ".... X... .... X..o",
  triangle: "..m. ..m. ..m. ..O.", // m: damped by the hand, O: left to ring
};
// Congas, two bars: t a fingertip touch, s/S a slap on the high drum,
// o/O an open note on the middle drum, l/L the low drum
const CONGAS = ["t.t. S.t. t.t. o.O.", "t.t. S.t. t.l. L.O."];
// [hit, velocity, rate]: the three drums are retuned to D3, F3 and B♭3
// (they were recorded at about C♯3, E3 and A3)
const CONGA_HITS = {
  t: ["conga", 0.3, 1.071], o: ["conga", 0.7, 1.071], O: ["conga", 0.92, 1.071],
  s: ["congaHigh", 0.7, 1.084], S: ["congaHigh", 0.95, 1.084],
  l: ["congaLow", 0.7, 1.068], L: ["congaLow", 0.95, 1.068],
};
// The bongos already ring near B♭4 and C4
const BONGO_HITS = { g: ["bongoHigh", 0.3], h: ["bongoHigh", 0.75], H: ["bongoHigh", 1], l: ["bongoLow", 0.75], L: ["bongoLow", 1] };
// Toms on B♭2, G2, F2 and D2 (recorded at about A2 and F♯2): a G minor chord, top to bottom
const TOM_HITS = {
  H: ["tom", 1.079, 0.9], h: ["tom", 0.907, 0.9],
  l: ["tomLow", 0.974, 0.95], L: ["tomLow", 0.819, 1],
};
// The fills that end every eight bars (the second half of the bar)
const FILLS = [
  { snare: ".... .... xx.x ....", toms: ".... .... .... HhlL" },
  { snare: ".... .... x..x ....", toms: ".... .... .hH. lLLL" },
];
// Drums: who plays in each pair of bars when the drums trade
const SOLOS = {
  congas: ["S.so .oS. o.ol .l.S", "SS.o o.S. l.Lo oSoS"],
  bongos: ["H.hl .h.H hlh. l.hH", "hhlh .Hl. hh.l HlHl"],
  toms: ["H..h ..l. H.h. l.L.", "HH.h h.ll H.hl L.LL"],
};
const TRADE = ["congas", "bongos", "toms", "all"];

// ── Bass ─────────────────────────────────────────────────────
// One note per 16th: "-" holds, "." is silence, ">F2" slides the sounding
// note there. A letter after a colon is what the growl's filter does on
// that note: w opens and closes (a "wah"), y starts open and snaps shut,
// o opens slowly. Four bars each unless it says otherwise.
const BASS = {
  // A: the riff. Root, root, the octave popped, a pickup, and a walk to the next chord
  A: `
  G1 -  -  G1 -  .  G2 -  .  .  F2 G2 .  .  D2 -
  Bb1 - -  Bb1 - .  Bb2 - .  .  A2 Bb2 . .  Bb1 B1
  C2 -  -  C2 -  .  C3 -  .  .  Bb2 C3 . .  D2 -
  Eb2 - -  Eb2 - .  Eb2 - F2 -  -  F2 -  .  F2 F#2`,
  // D: the drops. The same roots in threes, with the growl talking
  D: `
  G1:w - -  G1 -  -  G2:y - G1:w - -  G1 -  -  F1 F#1
  Bb1:w - - Bb1 - -  Bb2:y - Bb1:w - - Bb1 - - Bb1 B1
  C2:w - -  C2 -  -  C3:y - C2:w - -  C2 -  -  D2 >Eb2
  Eb2:w - - Eb2 - -  Eb2:y - F2:w - - F2 -  -  F2 >G2`,
  // S: Saxophone, eight bars. Long notes that open slowly, and slides
  S: `
  Eb2:o - - -  -  -  -  -  .  .  Eb2 - -  .  Bb1 -
  F2:o - -  -  -  -  -  -  .  .  F2 -  -  .  C2 -
  G1:o - -  -  -  -  -  -  .  .  G1 -  Bb1 - C2 -
  G1:o - -  -  -  -  G2:y - >F2 - D2 -  Bb1 - C2 D2
  Eb2:o - - -  -  -  -  -  .  .  Eb2 - G2 -  Eb2 -
  F2:o - -  -  -  -  -  -  .  .  F2 -  A2 -  F2 F#2
  G1:o - -  -  -  -  -  -  .  .  G1 -  Bb1 - C2 -
  D2:o - >F2 - -  -  D2 -  C2 -  Bb1 - A1 -  D2 -`,
  // ...and the bar that turns it round, on D
  TURN: "D2:o - - - - - - - D2 - - - D2 - F2 F#2",
  // F: Drums. The bass calls for a bar, then leaves a bar for the drums to answer
  F: `
  G1:w - .  G2:y . G1 -  Bb1 - C2 .  D2:w - F2 G2:y .
  G1 -  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G1:w - .  G2:y . G1 -  Bb1 - C2 .  Db2:w - C2 Bb1 .
  G1 -  .  .  .  .  .  .  .  .  .  .  D2 -  F2 F#2`,
};

// ── The tunes ────────────────────────────────────────────────
// The same notation. After a colon: s scoops up into the note, f lets
// its end fall away.

// The marimba's, eight bars: each chord climbed in threes, then a turn at the top
const MARIMBA = `
  D4 .  G4 .  Bb4 . D4 G4 .  Bb4 . C5 Bb4 . G4 .
  D4 .  F4 .  Bb4 . D4 F4 .  Bb4 . C5 Bb4 . D4 .
  E4 .  G4 .  C5 .  E4 G4 .  C5 .  D5 C5 .  Bb4 .
  Eb4 . G4 .  Bb4 . Eb4 G4 F4 . A4 .  C5 .  A4 F4
  D4 .  G4 .  Bb4 . D4 G4 .  Bb4 . D5 C5 .  Bb4 .
  D4 .  F4 .  Bb4 . D4 F4 .  Bb4 . D5 F5 .  D5 .
  E4 .  G4 .  C5 .  E4 G4 .  C5 .  E5 D5 .  C5 .
  Eb4 . G4 .  Bb4 . Eb5 G4 C5 . A4 .  F4 .  D4 .`;

// The horns', four bars: a call that climbs the chord, and a cadence in threes.
// Trumpet on top, tenor sax under it, trombone an octave below the trumpet
// (and under the sax for the cadence).
const HORNS = {
  top: `
  G4 -  Bb4 - D5 -  -  C5 D5 -  -  -  .  .  F5 -
  D5 -  -  -  .  .  Bb4 C5 D5 - Bb4 - .  .  .  .
  G4 -  Bb4 - C5 -  -  Bb4 C5 - -  -  .  .  E5 -
  G5 -  -  Eb5 - -  Bb4 - C5 -  -  A4 -  -  .  .`,
  middle: `
  D4 -  G4 -  Bb4 - -  A4 Bb4 - -  -  .  .  D5 -
  Bb4 - -  -  .  .  F4 A4 Bb4 - F4 -  .  .  .  .
  E4 -  E4 -  G4 -  -  E4 G4 -  -  -  .  .  C5 -
  Eb5 - -  Bb4 - -  G4 -  A4 -  -  F4 -  -  .  .`,
  low: `
  G3 -  Bb3 - D4 -  -  C4 D4 -  -  -  .  .  F4 -
  D4 -  -  -  .  .  Bb3 C4 D4 - Bb3 - .  .  .  .
  G3 -  Bb3 - C4 -  -  Bb3 C4 - -  -  .  .  E4 -
  Eb4 - -  Bb3 - -  G3 -  A3 -  -  F3 -  -  .  .`,
};
// The flute answers in the gaps the horns leave
const ANSWER = `
  G5 -  -  -  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  F5 G5 Bb5 C6
  D6 -  -  -  -  -  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  Bb5 A5`;

// The guitar's, eight bars: long notes over the same four chords. The flute
// plays it an octave up.
const TUNE = `
  D5 -  -  -  -  -  Bb4 - -  -  C5 -  D5 -  -  -
  F5 -  -  -  -  -  D5 -  -  -  -  -  .  .  Bb4 C5
  D5 -  -  -  -  -  E5 -  -  -  C5 -  G4 -  -  -
  G4 -  -  -  Bb4 - -  -  A4 -  -  -  -  -  .  .
  D5 -  -  -  -  -  Bb4 - -  -  C5 -  D5 -  -  -
  F5 -  -  -  -  -  G5 -  -  -  -  -  .  .  F5 D5
  E5 -  -  -  -  -  D5 -  -  -  C5 -  Bb4 - -  -
  G4 -  -  -  Bb4 - -  -  C5 -  -  -  A4 -  -  -`;

// The saxophone's solo, sixteen bars over E♭ → F → Gm → Gm
const SOLO = `
  .  .  .  .  G4:s - Bb4 - -  -  C5 -  Bb4 - G4 -
  A4:s - -  -  -  -  -  -  .  .  F4 -  A4 -  C5 -
  D5:s - -  -  -  -  -  -  -  -  C5 -  Bb4 - C5 Bb4
  G4:f - -  -  -  -  -  -  .  .  .  .  .  .  .  .
  .  .  .  .  Bb4:s - C5 - -  -  Eb5 - D5 -  Bb4 -
  C5:s - -  -  -  -  -  -  .  .  A4 -  C5 -  F5 -
  G5:s - -  -  -  -  -  -  -  -  F5 -  D5 -  F5 D5
  D5:f - -  -  -  -  -  -  .  .  .  .  .  .  .  .
  G5 -  -  F5 -  -  Eb5 - D5 -  Eb5 - F5 -  G5 -
  A5:s - -  -  -  -  F5 -  -  -  C5 -  D5 -  F5 -
  G5 -  -  -  Bb5:s - -  - G5 -  F5 -  D5 -  C5 -
  D5:f - -  -  -  -  -  -  -  -  -  -  .  .  Bb4 C5
  Eb5 - -  -  D5 -  Bb4 - G4 -  Bb4 - C5 -  D5 -
  C5 -  -  -  A4 -  C5 -  F5:s - -  -  Eb5 - C5 -
  D5 -  -  -  -  -  Db5 - C5 -  Bb4 - G4 -  F4 -
  G4:f - -  -  -  -  -  -  -  -  -  -  .  .  .  .`;
// ...and what it plays when it breaks away from the other horns at the end (four bars)
const BREAKS = `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  F5 -  G5:s - -  -  .  .  D5 F5 G5 Bb5
  C6:s - -  -  Bb5 - G5 -  -  -  .  .  .  .  .  .
  .  .  .  .  .  .  G5 -  A5:s - -  F5 -  -  C5:f -`;

// The kalimba's pattern, four bars: it changes two notes to follow the chords
const KALIMBA = `
  D5 .  G5 .  .  F5 .  D5 .  G5 .  .  Bb4 . C5 .
  D5 .  F5 .  .  G5 .  D5 .  F5 .  .  Bb4 . C5 .
  E5 .  G5 .  .  E5 .  C5 .  G5 .  .  Bb4 . C5 .
  Eb5 . G5 .  .  Bb4 . Eb5 . F5 .  .  A4 .  C5 .`;

// Where the plucked strings play their chords
const PIZZ = { skank: "..x. ..x. ..x. ..x.", sparse: "..x. .... ..x. ...." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit and hand drums come in muffled and open up; they close a little under the guitar
const DRUM_CUTOFF = automation(
  [[0, 4500], [6, 6000], [8, 9000], [16, 14000], [48, 14000], [48, 6000], [60, 6500], [63.75, 10000], [64, 14000]],
  { exponential: true },
);
// Where the growl's filter rests; each note's shape moves around it
const GROWL_CUTOFF = automation(
  [[32, 380], [48, 420], [64, 230], [72, 280], [80, 330], [88, 400], [96, 440], [112, 520], [120, 400]],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[31, 20], [31.9, 220], [32, 20], [62, 20], [63.9, 260], [64, 20], [94.5, 20], [95.9, 260], [96, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [127.4, 1], [128, 0.25]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () =>
  Promise.all(
    ["drums", "hand-percussion", "hand-percussion-2", "bass-electric", "marimba", "kalimba", "strings-pizzicato", "guitar-nylon", "flute", "trumpet", "sax-tenor", "trombone"].map(loadSamples),
  );

const midiOf = new Map();
const midi = (note) => {
  if (!midiOf.has(note)) midiOf.set(note, Tone.Frequency(note).toMidi());
  return midiOf.get(note);
};
const on = (from, sb) => from !== undefined && sb >= from;

export function createSong() {
  const { add, dispose } = collector();
  let step = steps(1); // a 16th note in seconds; the conductor keeps it current

  // ── Mixing ──────────────────────────────────────────────────
  //   kit, hand drums ─→ drumBus ─→ drumTone (muffled at the start) ─┐
  //   sub, bass guitar, growl ─→ bassBus (ducks under every kick) ───┤
  //   marimba, kalimba, strings, guitar, flute, horns ─→ bandBus ────┼→ out ─→ mixHighpass ─→ catcher ─→ speakers
  //   room, echo ────────────────────────────────────────────────────┘
  // Hand drums, plucked strings and mallets are nearly all attack: with
  // nothing to hold them the whole mix would have to sit far below the other
  // songs to keep its peaks in. A fast compressor at the end catches the
  // loudest slaps and plucks, and leaves everything under them alone. (A Web
  // Audio compressor adds makeup gain of its own, 0.6 of what it takes off
  // at full level; the trim after it removes that.)
  const CATCH = { threshold: -4, ratio: 12 };
  const catchTrim = add(new Tone.Gain(Tone.dbToGain(0.6 * CATCH.threshold * (1 - 1 / CATCH.ratio))).toDestination());
  const catcher = add(new Tone.Compressor({ ...CATCH, knee: 0, attack: 0.002, release: 0.12 }).connect(catchTrim));
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).connect(catcher));
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. Nothing under 250 Hz goes
  // into either, so the low end stays dry and in the middle.
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.5, { bright: 6000, dark: 1400 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 14000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const bandBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── The kit ─────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to D2,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("D2", 0.14, time, velocity);
    duckBass(time, 0.35, 0.16);
  }

  // Snare, ghost notes and rim clicks, a little darkened, with some room
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.16));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(150, "highpass")), snareTone);
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }));
  ghostKit.chain(add(new Tone.Filter(200, "highpass")), snareTone);
  // A handful of people clapping with the half-time snare
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.claps }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), snareTone);
  function snare(time, velocity = 1, claps = false) {
    snareKit.play("snare", time, velocity);
    if (claps) clapKit.play("claps", time + 0.004, velocity * 0.7);
  }

  // Everything else sits a few milliseconds behind the beat, a different
  // amount each hit. Each part: its own copy of a kit, a highpass, and its
  // place left to right.
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  const part = (name, volume, highpass, pan, into = kitTone) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), into);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const rimKit = part("drums", VOLUME.rim, 300, 0.1, snareTone);
  const tomKit = part("drums", VOLUME.toms, 60, 0);
  tomKit.connect(toRoom(0.12));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A crash played backwards: it swells up to its own attack, `length` seconds on
  const swell = (time, length, velocity = 0.55) => crashKit.play("crash", time, velocity, { reverse: length });
  function tomHit(symbol, time, bar, s, level = 1) {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(4, bar, s, 23), level * hit[2] * (0.85 + 0.15 * hash(bar, s, 24)), { rate: hit[1] });
  }

  // ── The hand drums ──────────────────────────────────────────
  // The cajón's low note, tuned down a tone to D2
  const cajonKit = part("hand-percussion", VOLUME.cajon, 40, 0);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 700, -0.35);
  const clavesKit = part("hand-percussion", VOLUME.claves, 600, 0.35);
  // The low conga sits in the middle; the other two a little to the left
  const congaKit = part("hand-percussion", VOLUME.congas, 140, -0.2);
  congaKit.connect(toRoom(0.1));
  const tumbaKit = part("hand-percussion", VOLUME.congas, 110, 0);
  const bongoKit = part("hand-percussion-2", VOLUME.bongos, 180, 0.3);
  bongoKit.connect(toRoom(0.1));
  const cowbellKit = part("hand-percussion-2", VOLUME.cowbell, 350, 0.25);
  const tambourineKit = part("hand-percussion-2", VOLUME.tambourine, 700, -0.3);
  const triangleKit = part("hand-percussion-2", VOLUME.triangle, 900, 0.4);
  triangleKit.connect(toRoom(0.2));

  function congaHit(symbol, time, bar, s, level = 1) {
    const hit = CONGA_HITS[symbol];
    if (!hit) return;
    const k = hit[0] === "congaLow" ? tumbaKit : congaKit;
    k.play(hit[0], time + late(7, bar, s, 31), Math.min(1, level * hit[1] * (0.88 + 0.2 * hash(bar, s, 32))), { rate: hit[2] });
  }
  function bongoHit(symbol, time, bar, s, level = 1) {
    const hit = BONGO_HITS[symbol];
    if (hit) bongoKit.play(hit[0], time + late(6, bar, s, 33), Math.min(1.3, level * hit[1] * (0.88 + 0.2 * hash(bar, s, 34))));
  }

  // The hand percussion. Each option is a level; 0 leaves that part out.
  function hands(time, bar, s, { cajon = 0, shaker = 0, claves = 0, congas = 0, cowbell = 0, tambourine = 0, triangle = 0 } = {}) {
    const feel = (salt) => 0.85 + 0.25 * hash(bar, s, salt);
    let v;
    if (cajon && (v = velocityAt(HANDS.cajon, s))) cajonKit.play("cajonBass", time + late(3, bar, s, 41), cajon * v, { rate: 0.906 });
    if (shaker && (v = velocityAt(HANDS.shaker, s))) shakerKit.play("shaker", time + late(6, bar, s, 42), shaker * v * feel(43));
    if (claves && (v = velocityAt(HANDS.claves, s))) clavesKit.play("claves", time + late(5, bar, s, 44), claves * v * feel(45));
    if (congas) congaHit(symbolAt(CONGAS[bar % 2], s), time, bar, s, congas);
    if (cowbell && (v = velocityAt(HANDS.cowbell, s))) cowbellKit.play("cowbell", time + late(4, bar, s, 46), cowbell * v * feel(47));
    if (tambourine && (v = velocityAt(HANDS.tambourine, s))) tambourineKit.play("tambourine", time + late(5, bar, s, 48), tambourine * v * feel(49));
    if (triangle) {
      const symbol = symbolAt(HANDS.triangle, s);
      if (symbol === "m") triangleKit.play("triangleMuted", time + late(5, bar, s, 50), triangle * 0.6 * feel(51));
      if (symbol === "O") triangleKit.play("triangle", time + late(5, bar, s, 50), triangle * 0.8);
    }
  }

  // The kit's beat. `fill` (see FILLS) takes over the second half of the bar.
  function beat(time, bar, s, name, { backbeat = true, rim = false, ghosts = true, hats = 1, claps = false, fill = null, level = 1 } = {}) {
    const pattern = KIT[name];
    const filling = fill && s >= 8;
    const k = velocityAt(pattern.kick, s);
    if (k && !(filling && s > 8)) kick(time, k * level);
    if (filling) {
      const v = velocityAt(fill.snare, s);
      if (v) snare(time, 0.75 * v * level);
      tomHit(symbolAt(fill.toms, s), time, bar, s, level);
      return;
    }
    const v = velocityAt(pattern.snare, s);
    if (v && backbeat) snare(time, v * level, claps);
    else if (v && rim) rimKit.play("rim", time + late(5, bar, s, 12), 0.8 * level);
    const g = velocityAt(pattern.ghost, s);
    if (g && ghosts && backbeat) ghostKit.play("ghost", time + late(6, bar, s, 13), level * g * (0.8 + 0.4 * hash(bar, s, 14)));
    const h = velocityAt(pattern.hat, s);
    if (h && hats) {
      const open = bar % 4 === 3 && s === 14;
      hatKit.play(open ? "hatOpen" : "hat", time + late(4, bar, s, 15), hats * level * h * (0.75 + 0.2 * hash(bar, s, 16)));
    }
  }
  // A snare roll that gets louder: 8ths, then 16ths (p goes 0 → 1)
  function roll(time, bar, s, p) {
    if (p < 0.5 && s % 2) return;
    snareKit.play("snare", time + late(2, bar, s, 17), (0.22 + 0.55 * p) * (0.9 + 0.2 * hash(bar, s, 18)));
  }

  // ── Bass: a sine sub, the bass guitar, and the growl ────────
  const sub = add(subBass({ volume: VOLUME.sub }).connect(bassBus));
  const growl = add(reeseBass({ volume: VOLUME.growl, cutoff: 380, q: 2.5, drive: 0.25, top: 2400 }));
  growl.out.connect(bassBus);
  // The bass guitar leaves everything under 100 Hz to the sub
  const bass = add(sampler("bass-electric", { volume: VOLUME.bass }));
  bass.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 100, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 })),
    bassBus,
  );
  // The sub plays every note in the octave from E1 (41 Hz); the growl an octave above the line
  const subLayer = { synth: sub, pitch: (m) => foldInto(m, 28) };
  const growlLayer = { synth: growl, pitch: (m) => m + 12 };

  // What the growl's filter does across one note (see the shapes above BASS)
  function shapeGrowl(shape, time, length, base) {
    const f = growl.filter.frequency;
    f.cancelAndHoldAtTime(time);
    if (shape === "w") {
      f.linearRampToValueAtTime(base * 0.8, time + 0.008);
      f.exponentialRampToValueAtTime(base * 3.2, time + length * 0.45);
      f.exponentialRampToValueAtTime(base, time + length * 0.95);
    } else if (shape === "y") {
      f.linearRampToValueAtTime(base * 3.6, time + 0.008);
      f.exponentialRampToValueAtTime(base, time + Math.min(length, 0.16));
    } else if (shape === "o") {
      f.linearRampToValueAtTime(base, time + 0.008);
      f.exponentialRampToValueAtTime(base * 2.6, time + length);
    } else {
      f.linearRampToValueAtTime(base, time + 0.008);
    }
  }

  // Plays one event of a bass line on whichever layers are asked for
  function bassNote(event, time, bar, s, { guitar = true, low = true, growls = false, velocity = 1, glide = 0.07 } = {}) {
    const length = Math.max(0.06, event.length * step - 0.015);
    const voices = [];
    if (low) voices.push(subLayer);
    if (growls) {
      voices.push(growlLayer);
      shapeGrowl(event.shape, time, length, GROWL_CUTOFF(bar + s / 16));
    }
    if (voices.length) playBass(voices, event, time, step, { velocity, glide });
    if (guitar) {
      // The bass guitar slides by bending its recording
      const bend = [];
      let from = 0;
      for (const slide of event.slides) {
        const cents = (slide.midi - event.midi) * 100;
        bend.push([slide.at * step, from], [slide.at * step + glide, cents]);
        from = cents;
      }
      if (bend.length) bend.unshift([0, 0]);
      const v = Math.min(1, velocity * (0.82 + 0.16 * hash(bar, s, 61)));
      bass.triggerAttackRelease(hz(event.midi), length, time + late(4, bar, s, 62), v, bend.length ? { bend } : undefined);
    }
  }
  const bassLine = (name, cycleBar, s, time, bar, options) => {
    const event = bassAt(BASS[name], cycleBar * 16 + s);
    if (event) bassNote(event, time, bar, s, options);
  };
  // One held note (the quiet sections): no slides, no shape
  const bassHold = (note, length, time, bar, s, options) =>
    bassNote({ midi: midi(note), length, slides: [], shape: null }, time, bar, s, options);

  // ── The band ────────────────────────────────────────────────
  // Each instrument: a recording, a lowpass, its place left to right, and
  // how much of it goes to the room and the echo
  function seat(player, { top = 6000, pan = 0, roomAmount = 0.2, echoAmount = 0, into = bandBus }) {
    const panner = add(new Tone.Panner(pan));
    player.chain(add(new Tone.Filter({ type: "lowpass", frequency: top, rolloff: -12 })), panner, into);
    if (roomAmount) panner.connect(toRoom(roomAmount));
    if (echoAmount) panner.connect(toEcho(echoAmount));
    return player;
  }
  const marimba = seat(add(sampler("marimba", { volume: VOLUME.marimba })), { pan: -0.25, roomAmount: 0.18, echoAmount: 0.05 });
  const kalimba = seat(add(sampler("kalimba", { volume: VOLUME.kalimba })), { pan: 0.3, roomAmount: 0.25, echoAmount: 0.2 });
  const pizz = seat(add(sampler("strings-pizzicato", { volume: VOLUME.pizz })), { top: 5000, pan: 0.3, roomAmount: 0.24 });
  const guitar = seat(add(sampler("guitar-nylon", { release: 0.6, volume: VOLUME.guitar })), { top: 5500, pan: -0.3, roomAmount: 0.22, echoAmount: 0.1 });
  const flute = seat(add(sampler("flute", { attack: 0.03, release: 0.25, volume: VOLUME.flute })), { pan: 0.25, roomAmount: 0.3, echoAmount: 0.14 });
  const hornBus = add(new Tone.Gain(1).connect(bandBus));
  const trumpet = seat(add(sampler("trumpet", { attack: 0.008, release: 0.14, volume: VOLUME.trumpet })), { top: 4500, pan: 0.15, roomAmount: 0.22, into: hornBus });
  const trombone = seat(add(sampler("trombone", { attack: 0.02, release: 0.16, volume: VOLUME.trombone })), { top: 4000, pan: -0.2, roomAmount: 0.22, into: hornBus });
  // The saxophone gets vibrato on its long notes
  const vibrato = add(new Tone.Vibrato({ frequency: 5.2, depth: 0 }));
  const saxOut = add(new Tone.Gain(1));
  const sax = add(sampler("sax-tenor", { attack: 0.015, release: 0.18, volume: VOLUME.sax }));
  sax.chain(vibrato, saxOut);
  seat(saxOut, { top: 5000, pan: -0.05, roomAmount: 0.25, echoAmount: 0.1, into: hornBus });

  // Plays the note of a tune that starts on this 16th. `index` counts 16ths
  // from the tune's start. `ring` (seconds) lets a plucked or struck note
  // sound on past its written length.
  function sing(player, tune, index, time, { octave = 0, velocity = 0.7, ms = 9, salt = 0, hold = 0.94, ring = 0 } = {}) {
    const n = bassAt(tune, index);
    if (!n) return null;
    const m = n.midi + 12 * octave;
    const length = Math.max(n.length * step * hold, ring);
    const bend = [];
    if (n.shape === "s") bend.push([0, -110], [0.085, 0]);
    if (n.shape === "f") bend.push(...(bend.length ? [] : [[0, 0]]), [length * 0.55, 0], [length + 0.12, -400]);
    const at = time + late(ms, index, m, salt);
    player.triggerAttackRelease(hz(m), length, at, Math.min(1, velocity * (0.92 + 0.16 * hash(index, m, salt + 1))), bend.length ? { bend } : undefined);
    return { at, length };
  }
  // The saxophone alone: vibrato fades in on notes long enough to hold
  function saxSolo(tune, index, time, velocity, salt) {
    const sung = sing(sax, tune, index, time, { velocity, ms: 14, salt });
    if (!sung) return;
    const depth = vibrato.depth;
    depth.cancelAndHoldAtTime(sung.at);
    depth.linearRampToValueAtTime(0, sung.at + 0.03);
    if (sung.length > 0.4) {
      depth.linearRampToValueAtTime(0, sung.at + 0.22);
      depth.linearRampToValueAtTime(0.16, sung.at + Math.min(sung.length, 0.9));
    }
  }
  // The three horns on their call
  function horns(index, time, { level = 1, middle = true } = {}) {
    sing(trumpet, HORNS.top, index, time, { velocity: 0.78 * level, ms: 8, salt: 71 });
    if (middle) sing(sax, HORNS.middle, index, time, { velocity: 0.6 * level, ms: 9, salt: 73 });
    sing(trombone, HORNS.low, index, time, { velocity: 0.74 * level, ms: 10, salt: 75 });
  }
  // A short chord from all three (the stops in Drums and the last hit)
  function hornStab(time, length, velocity = 0.8) {
    trumpet.triggerAttackRelease(["Bb4", "F5"], length, time + 0.004, velocity);
    sax.triggerAttackRelease("D4", length, time + 0.007, velocity * 0.9);
    trombone.triggerAttackRelease("G3", length, time + 0.01, velocity);
  }
  // Long soft notes from trumpet and trombone, under the saxophone
  function brassPad(chord, time, bars, velocity = 0.36) {
    const length = bars * 16 * step - 0.12;
    trombone.triggerAttackRelease(chord.low.map((note) => hz(midi(note))), length, time + 0.012, velocity);
    trumpet.triggerAttackRelease(hz(midi(chord.high)), length, time + 0.02, velocity);
  }
  // The plucked strings' chord
  function pluck(chord, time, bar, s, level = 1) {
    const at = time + late(8, bar, s, 81);
    chord.pizz.forEach((note, i) => pizz.triggerAttackRelease(hz(midi(note)), step * 3, at + i * 0.004, level * (0.6 + 0.14 * hash(bar, s, 82 + i))));
  }
  const chime = (index, time, level = 1) => sing(kalimba, KALIMBA, index, time, { velocity: 0.62 * level, ms: 7, salt: 85, ring: 0.45 });
  const mallets = (index, time, level = 1) => sing(marimba, MARIMBA, index, time, { velocity: 0.74 * level, ms: 7, salt: 87, ring: 0.45 });

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, s, section, sb }: sb counts bars from the start
  // of the section.
  const chordsOf = (cycleBar) => CYCLE[cycleBar];
  const chordAt = (cycleBar, s) => {
    const names = chordsOf(cycleBar);
    return CHORDS[names[names.length > 1 && s >= 8 ? 1 : 0]];
  };

  // Hands: the percussion arrives a pair of hands at a time
  function intro({ time, bar, s, sb }) {
    if (sb === 0 && s === 0) triangleKit.play("triangle", time, 0.7);
    hands(time, bar, s, { cajon: 1, shaker: 0.85 + sb * 0.02, claves: sb >= 2 ? 0.9 : 0, congas: sb >= 4 ? 0.85 : 0 });
    if (sb >= 2) chime((sb % 4) * 16 + s, time, 0.6 + sb * 0.05);
    if (sb >= 6) {
      const h = velocityAt(KIT.walk.hat, s);
      if (h && !(sb === 7 && s >= 8)) hatKit.play("hat", time + late(4, bar, s, 15), 0.8 * h * (0.75 + 0.2 * hash(bar, s, 16)));
    }
    if (sb === 7) {
      if (s === 0) swell(time, step * 16, 0.5);
      if (s >= 8) tomHit(symbolAt(FILLS[1].toms, s), time, bar, s, 0.85);
      // The bass guitar walks in
      const pickup = bassAt(BASS.A, 48 + s);
      if (pickup && s >= 12) bassNote(pickup, time, bar, s, { low: false, velocity: 0.9 });
    }
  }

  // Bass, Marimba, Horns and Everybody (see the fields in info.sections)
  function groove({ time, bar, s, section, sb }) {
    const cycleBar = sb % 4;
    const position = cycleBar * 16 + s;
    const last = sb === section.bars - 1;
    const tutti = section.tutti ? 0.9 : 1; // everybody at once: each a little softer
    const building = section.build && last && s >= 8;

    if (s === 0 && sb % 8 === 0) crash(time, sb === 0 && section.growl !== undefined ? 0.8 : 0.5);
    const fill = sb % 8 === 7 && !building ? FILLS[(sb >> 3) % 2] : null;
    if (building) {
      // Marimba's last half bar: a snare roll into the drop
      if (velocityAt(KIT[section.kit].kick, s)) kick(time, 0.9);
      roll(time, bar, s, (s - 8) / 8);
    } else {
      beat(time, bar, s, section.kit, { backbeat: on(section.snare, sb), rim: on(section.rim, sb), fill });
    }
    if (section.build && last && s === 0) swell(time, step * 16, 0.6);
    if (section.tutti && last && s === 0) swell(time, step * 16, 0.5);

    hands(time, bar, s, {
      shaker: 1,
      claves: on(section.claves, sb) ? 0.9 : 0,
      congas: on(section.congas, sb) ? 1 : 0,
      cowbell: on(section.cowbell, sb) ? 1 : 0,
      tambourine: on(section.tambourine, sb) ? 1 : 0,
      triangle: on(section.triangle, sb) ? 1 : 0,
    });

    bassLine(section.bass, cycleBar, s, time, bar, { growls: on(section.growl, sb) });

    if (on(section.kalimba, sb)) chime(position, time, tutti);
    if (on(section.marimba, sb)) mallets((sb % 8) * 16 + s, time, tutti * (section.tutti && sb >= 8 ? 0.9 : 1));
    if (on(section.pizz, sb) && velocityAt(PIZZ.skank, s)) pluck(chordAt(cycleBar, s), time, bar, s, tutti);
    if (on(section.horns, sb)) horns(position, time, { level: tutti, middle: !on(section.breaks, sb) });
    if (on(section.answer, sb)) sing(flute, ANSWER, position, time, { velocity: 0.72, ms: 10, salt: 91 });
    if (on(section.tune, sb)) {
      const index = (sb % 8) * 16 + s;
      sing(flute, TUNE, index, time, { octave: 1, velocity: 0.7, ms: 11, salt: 93 });
      sing(guitar, TUNE, index, time, { velocity: 0.7, ms: 10, salt: 95, hold: 1 });
    }
    if (on(section.breaks, sb)) saxSolo(BREAKS, position, time, 0.9, 97);
  }

  // Guitar: no kick. The guitar's tune, then the flute an octave above it
  function breakdown({ time, bar, s, section, sb }) {
    const cycleBar = sb % 4;
    const chord = chordAt(cycleBar, s);
    const building = sb >= 12;
    const p = building ? ((sb - 12) * 16 + s) / 64 : 0;
    // The breath before the saxophone: the last beat is nearly empty
    const breath = sb === 15 && s >= 12;

    if (sb === 0 && s === 0) {
      crash(time, 0.45);
      triangleKit.play("triangle", time, 0.8);
    }
    if (!breath) {
      hands(time, bar, s, { cajon: 0.65, shaker: 0.65, triangle: 0.9, congas: sb >= 4 ? 0.7 : 0, claves: sb >= 8 ? 0.7 : 0 });
      // The bass holds each chord's root, and from the second time adds a push
      const names = chordsOf(cycleBar);
      if (names.length === 1) {
        if (s === 0) bassHold(chord.root, sb >= 8 ? 6 : 14, time, bar, s, { velocity: 0.55 });
        if (s === 10 && sb >= 8) bassHold(chord.root, 4, time, bar, s, { velocity: 0.5 });
      } else if (s === 0 || s === 8) bassHold(chord.root, 7, time, bar, s, { velocity: 0.55 });
      if (velocityAt(sb >= 8 ? PIZZ.skank : PIZZ.sparse, s)) pluck(chord, time, bar, s, sb >= 8 ? 0.8 : 0.65);
    }

    const index = (sb % 8) * 16 + s;
    sing(guitar, TUNE, index, time, { velocity: 0.78, ms: 12, salt: 95, hold: 1 });
    if (sb >= 8) {
      sing(flute, TUNE, index, time, { octave: 1, velocity: 0.62, ms: 13, salt: 93 });
      if (!breath) chime(cycleBar * 16 + s, time, 0.85);
    }

    if (building && !breath) {
      // The kick comes back twice a bar, then on every beat, then twice a beat
      const every = sb < 14 ? 8 : sb < 15 ? 4 : 2;
      if (s % every === 0) kick(time, 0.6 + 0.3 * p);
      if (sb >= 14) roll(time, bar, s, (p - 0.5) * 2);
      if (sb === 15 && s >= 4) tomHit("LlhH"[(s - 4) >> 1], time, bar, s, 0.6 + 0.4 * p);
    }
    if (sb === 15 && s === 0) swell(time, step * 16, 0.65);
  }

  // Saxophone: half-time. The bass in long sliding notes, the brass holding
  // chords, and the sax's solo
  function half({ time, bar, s, section, sb }) {
    const last = sb === section.bars - 1;
    const chord = CHORDS[last ? "Dsus" : LIFT[sb % 4]];
    if (sb === 0 && s === 0) {
      crash(time, 0.85);
      tomHit("L", time, bar, s, 1);
    } else if (sb === 8 && s === 0) crash(time, 0.55);

    beat(time, bar, s, "half", { claps: true, hats: 0.9, fill: sb % 8 === 7 ? FILLS[sb >> 3] : null });
    hands(time, bar, s, { shaker: 0.75, congas: sb >= 8 ? 0.7 : 0, triangle: 0.7 });
    // A tambourine with the snare, the second time round
    if (sb >= 8 && s === 8) tambourineKit.play("tambourine", time + 0.004, 0.8);

    const event = last ? bassAt(BASS.TURN, s) : bassAt(BASS.S, (sb % 8) * 16 + s);
    if (event) bassNote(event, time, bar, s, { growls: true, glide: 0.11 });

    if (s === 0) brassPad(chord, time, 1, sb >= 8 ? 0.4 : 0.34);
    if (sb >= 8 && velocityAt(PIZZ.skank, s)) pluck(chord, time, bar, s, 0.75);
    saxSolo(SOLO, sb * 16 + s, time, sb >= 8 ? 0.95 : 0.88, 99);
  }

  // Drums: the hand drums and toms trade two bars each, then trade bars with the bass
  function drums({ time, bar, s, section, sb }) {
    if (sb < 8) {
      const who = TRADE[sb >> 1];
      const b = sb % 2;
      if (s === 0 && b === 0) {
        if (sb === 0) crash(time, 0.6);
        bassHold("G1", 3, time, bar, s, { velocity: 0.95 });
        if (sb > 0) hornStab(time, step * 1.5, 0.72);
      }
      if (s === 0) kick(time, 0.95);
      if (s === 4 || s === 12) hatKit.play("hatPedal", time + late(4, bar, s, 15), 0.7);
      hands(time, bar, s, { shaker: 0.9, claves: 0.9, cowbell: sb >= 4 ? 0.8 : 0 });
      // Everyone gets louder through their second bar; all three play the last pair
      const level = 0.85 + 0.15 * b + (who === "all" ? -0.12 : 0);
      if (who === "congas" || who === "all") congaHit(symbolAt(SOLOS.congas[b], s), time, bar, s, level);
      if (who === "bongos" || who === "all") bongoHit(symbolAt(SOLOS.bongos[b], s), time, bar, s, level * 1.25);
      if (who === "toms" || who === "all") tomHit(symbolAt(SOLOS.toms[b], s), time, bar, s, level * 1.6);
      return;
    }
    const tb = sb - 8; // the bar within the second half
    const cycleBar = tb % 4;
    const answering = cycleBar % 2 === 1;
    // The last beat of all is the breath before Everybody
    const breath = tb === 7 && s >= 12;
    if (breath) return;
    if (tb === 0 && s === 0) crash(time, 0.6);

    if (tb === 7) {
      // One long note climbing an octave, under a roll
      if (s === 0) {
        swell(time, step * 16, 0.65);
        bassNote({ midi: 31, length: 12, slides: [{ at: 1, midi: 43 }], shape: "o" }, time, bar, s, { growls: true, glide: step * 10 });
      }
      if (s % 2 === 0) kick(time, 0.7 + s * 0.02);
      roll(time, bar, s, s / 12);
      if (s % 2 === 0) tomHit("LLllhhHH"[s >> 1], time, bar, s, 0.6 + s * 0.03);
      return;
    }
    beat(time, bar, s, "drop", { ghosts: !answering, hats: 1 });
    hands(time, bar, s, { shaker: 1, claves: 0.9, cowbell: 0.9, tambourine: 1 });
    bassLine("F", cycleBar, s, time, bar, { growls: true });
    if (s === 0 && cycleBar === 0) hornStab(time, step * 1.5, 0.78);
    // The drums answer in the bars the bass leaves empty
    if (answering && s >= 2) {
      const pattern = SOLOS[cycleBar === 1 ? "congas" : "toms"][tb >> 2 === 0 ? 0 : 1];
      if (cycleBar === 1) congaHit(symbolAt(pattern, s), time, bar, s, 1);
      else tomHit(symbolAt(pattern, s), time, bar, s, 1.4);
      if (cycleBar === 3) bongoHit(symbolAt(SOLOS.bongos[tb >> 2 === 0 ? 1 : 0], s), time, bar, s, 0.8);
    } else if (!answering) congaHit(symbolAt(CONGAS[0], s), time, bar, s, 0.9);
  }

  // Dismissed: the riff twice more as the band leaves, then the last hit
  function outro({ time, bar, s, sb }) {
    const cycleBar = LAST_BARS[sb];
    const position = cycleBar * 16 + s;
    if (sb === 7) {
      if (s > 0) return;
      // Everyone on G minor, left to ring
      kick(time, 1);
      crash(time, 0.8);
      tomHit("L", time, bar, s, 1);
      cowbellKit.play("cowbell", time, 0.8);
      bassHold("G1", 12, time, bar, s, { growls: true, velocity: 1 });
      hornStab(time, step * 10, 0.82);
      flute.triggerAttackRelease("G6", step * 10, time + 0.012, 0.6);
      pluck(CHORDS.Gm, time, bar, s, 1);
      ["G3", "D4", "G4", "Bb4", "D5"].forEach((note, i) => guitar.triggerAttackRelease(note, 2.5, time + i * 0.018, 0.75));
      ["G4", "Bb4", "D5", "G5"].forEach((note, i) => kalimba.triggerAttackRelease(note, 2, time + 0.05 + i * 0.045, 0.7));
      // The marimba rolls on the chord, dying away
      for (let i = 0; i < 10; i++) marimba.triggerAttackRelease(i % 2 ? "D5" : "G4", 0.5, time + i * step * 0.5, 0.8 - i * 0.06);
      return;
    }
    if (sb === 0 && s === 0) crash(time, 0.6);
    const fill = sb === 6 ? FILLS[1] : sb === 3 ? FILLS[0] : null;
    beat(time, bar, s, "walk", { backbeat: sb < 4, rim: sb >= 4, hats: sb < 6 ? 1 : 0.7, fill, level: 1 - sb * 0.03 });
    if (sb === 6 && s === 0) swell(time, step * 16, 0.6);
    hands(time, bar, s, { shaker: 1 - sb * 0.05, claves: 0.9, congas: sb < 4 ? 0.9 : 0, triangle: sb >= 4 ? 0.8 : 0 });
    bassLine("A", cycleBar, s, time, bar, { velocity: 0.95 });
    chime(position, time, 0.95);
    if (sb < 4) {
      mallets(position, time, 0.85);
      // The guitar and flute say the start of their tune once more
      sing(guitar, TUNE, position, time, { velocity: 0.7, ms: 10, salt: 95, hold: 1 });
      sing(flute, TUNE, position, time, { octave: 1, velocity: 0.6, ms: 11, salt: 93 });
    } else if (velocityAt(PIZZ.sparse, s)) pluck(chordAt(cycleBar, s), time, bar, s, 0.75);
  }

  const PLAY = { intro, groove, breakdown, half, drums, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step: s }) => {
      if (bar >= info.length) return;
      step = steps(1);
      const section = sectionAt(info, bar);
      const position = bar + s / 16;

      // Follow the automation lanes. A lane is only sent when it moves, which
      // keeps the number of scheduled automation events (and the CPU) down.
      for (const [lane, param] of LANES) {
        const value = lane(position);
        if (first) param.setValueAtTime(value, time);
        else if (value !== lane(position - 1 / 16)) param.rampTo(value, step, time);
      }
      first = false;

      PLAY[section.type]({ time, bar, s, section, sb: section.bar });
    }),
  );

  return dispose;
}
