// ─────────────────────────────────────────────────────────────
//  Ankle Breaker: footwork-jungle in C♯ minor, 160 bpm.
//
//  Two dances in one circle. Footwork's kicks come in threes against the
//  beat, each one a booming sub that drops into its note, with toms
//  stuttering in triplets; jungle answers with a chopped break on the
//  recorded kit, snare edits and rolls, and a rolling reese. Over both, a
//  four-note marimba lick is cut up and stuttered like a sampled voice.
//  About four and a half minutes (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Laces          the marimba lick alone, chopped, over strings; triplet hats (4),
//                       footwork kicks and booms under a lowpass (8), claps and toms (12)
//    16  The Circle     footwork: booms in threes, claps, triplet hats, the chopped lick;
//                       the toms stutter (24)
//    32  Pressure       the build: the break, then a snare roll and the reese opening, a breath
//    40  Ankle Breaker  jungle: the chopped break and the reese; the lick (48); harder edits,
//                       a busier reese and the strings (56); footwork kicks inside the break (64)
//    72  Cypher         footwork again: a boom line that slides, tom runs; the vibraphone (80)
//    88  Shadowbox      strings and a slow vibraphone lick over soft booms; triplet hats (92);
//                       the break at half speed (96); the chopped lick comes back (100)
//    104 Pressure Again the build again
//    112 Crossover      four bars footwork, four bars jungle, back and forth
//    144 Last Circle    both at once: footwork kicks and toms in the break, the reese, the lick
//    160 Cool-down      footwork booms and the lick, thinning; the last boom (172) and the lick alone
//
//  Harmony: C♯ minor for two bars, A, B7, two more of C♯ minor, A, then G♯7
//  pulling back to C♯ minor, eight bars a turn. Shadowbox goes A, B7, C♯ minor,
//  G♯7, two bars each.
//
//  The drums, claps, toms, marimba, vibraphone and strings are recordings;
//  a short synth body sits under the jungle kick and snare. The sub, the
//  boom's knock and the reese are synths: a clean sine sub (from
//  src/lib/bass-music.js) under everything; over it in footwork, a driven
//  triangle an octave up, cut below 110 Hz, that makes the boom audible on
//  small speakers; in jungle, a reese cut below 110 Hz and darkened after
//  its drive.
//
//  Unlike Rude Junction (ragga jungle), there are no ragga stabs, sirens or
//  dub sub here: the jungle is one half of a conversation, and the other
//  half is Chicago.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function. `mode` says which dance: "footwork",
// "jungle", or "crossover" (four bars of each, by turns). Each runs through
// its `phrases`, eight bars apiece: `boom` picks the footwork sub line (see
// BOOM), `reese` the jungle line (see REESE), `breaks` the order of the
// break's bars (see JUNGLE), `toms` the tom pattern (see TOMS), `lick` the
// chopped marimba, `vibes` the vibraphone shadowing it, `ride` the ride
// cymbal and `strings` the strings' chords (both in jungle only).
export const info = {
  title: "Ankle Breaker",
  description:
    "Footwork-jungle in C♯ minor: booming sub kicks in threes and stuttering toms collide with chopped jungle breaks and a rolling reese, under a marimba lick cut into stutters.",
  style: "Footwork-jungle", // a short label for the song list
  bpm: 160,
  tags: ["dark", "playful", "bass-heavy", "dance", "opus-5-5"],
  length: 176, // bars: 176 × 240 / 160 = 4:24
  sections: [
    { name: "Laces", start: 0, type: "intro" },
    {
      name: "The Circle", start: 16, type: "drop", mode: "footwork",
      phrases: [{ boom: "A", lick: true }, { boom: "A", lick: true, toms: "A" }],
    },
    { name: "Pressure", start: 32, type: "build" },
    {
      name: "Ankle Breaker", start: 40, type: "drop", mode: "jungle",
      phrases: [
        { reese: "A", breaks: "J1" },
        { reese: "A", breaks: "J2", lick: true },
        { reese: "B", breaks: "J3", lick: true, strings: true },
        { reese: "B", breaks: "JF", lick: true, strings: true, ride: true },
      ],
    },
    {
      name: "Cypher", start: 72, type: "drop", mode: "footwork",
      phrases: [{ boom: "B", lick: true, toms: "B" }, { boom: "B", lick: true, toms: "B", vibes: true }],
    },
    { name: "Shadowbox", start: 88, type: "breakdown" },
    { name: "Pressure Again", start: 104, type: "build" },
    {
      name: "Crossover", start: 112, type: "drop", mode: "crossover",
      phrases: [
        { boom: "A", reese: "A", breaks: "J2", lick: true },
        { boom: "B", reese: "B", breaks: "J3", lick: true, toms: "A" },
        { boom: "A", reese: "A", breaks: "J2", lick: true, toms: "B", ride: true },
        { boom: "B", reese: "B", breaks: "J3", lick: true, toms: "B", ride: true, vibes: true },
      ],
    },
    {
      name: "Last Circle", start: 144, type: "drop", mode: "jungle",
      phrases: [
        { reese: "B", breaks: "JF", lick: true, toms: "A", ride: true, strings: true },
        { reese: "A", breaks: "JF", lick: true, toms: "B", ride: true, strings: true, vibes: true },
      ],
    },
    { name: "Cool-down", start: 160, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -13, snare: -6, snareBody: -15, ghost: -9, clap: -17, hats: -19, ride: -25, toms: -13, crash: -22, sub: -13, boomTop: -12, reese: -2, marimba: -9, vibes: -12, strings: -11, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, F♯1 to F2); pad: the strings' voicing; lick:
// the four notes the marimba's lick is made of, high to low (the "slices"
// the chops below point at).
const CHORDS = {
  "C#m": { root: 37, pad: [56, 61, 64, 68], lick: [76, 73, 71, 68] }, // G♯ C♯ E G♯ | E C♯ B G♯
  A: { root: 33, pad: [57, 61, 64, 69], lick: [76, 73, 71, 69] }, // A C♯ E A | E C♯ B A
  B: { root: 35, pad: [54, 59, 63, 66], lick: [75, 71, 69, 66] }, // F♯ B D♯ F♯ | D♯ B A F♯: B7
  "G#": { root: 32, pad: [56, 60, 63, 66], lick: [75, 72, 68, 66] }, // G♯ C D♯ F♯ | D♯ C G♯ F♯: G♯7, which leans back to C♯
};
// One chord per bar
const TURN = ["C#m", "C#m", "A", "B", "C#m", "C#m", "A", "G#"];
const PROGRESSION = {
  intro: TURN,
  build: ["C#m", "C#m", "A", "A", "B", "B", "G#", "G#"],
  drop: TURN,
  breakdown: ["A", "A", "B", "B", "C#m", "C#m", "G#", "G#"],
  outro: TURN,
};
const chordNameAt = (type, sb) => {
  const list = PROGRESSION[type];
  return type === "build" ? list[Math.min(sb, list.length - 1)] : list[((sb % list.length) + list.length) % list.length];
};
const chordAt = (type, sb) => CHORDS[chordNameAt(type, sb)];
// How many bars the chord on this bar lasts, up to the end of the section
function chordLength(type, sb, bars) {
  let n = 1;
  while (sb + n < bars && chordNameAt(type, sb + n) === chordNameAt(type, sb)) n++;
  return n;
}

// ── The basses ───────────────────────────────────────────────
// Eight bars a line (one turn), one note per 16th: "-" holds, "." rests,
// ">C#2" slides the sounding note there. Written in the sub's octave; the
// sub folds every note into F♯1–F2.
//
// BOOM: footwork. Each note is a boom on a kick: the sub and its knock start
// a fourth sharp and fall into the note in a few dozen milliseconds (":d"
// falls a whole octave). The notes land on the kicks in threes (see FW_KICK).
const BOOM = {
  A: `
  C#2 - -  C#2 - -  G#1 - -  -  C#2 - -  E2 -  -
  C#2 - -  C#2 - -  B1 -  -  -  -  -  G#1 - >C#2 -
  A1 -  -  A1 -  -  E2 -  -  -  A1 -  -  C#2 - -
  B1 -  -  B1 -  -  F#1 - B1 -  -  B1 -  -  D#2 -
  C#2 - -  C#2 - -  G#1 - -  -  C#2 - -  E2 -  -
  C#2 - -  C#2 - -  B1 -  -  -  -  -  G#1 - E2 -
  A1 -  -  A1 -  -  E2 -  -  -  A1 -  -  C#2 - -
  G#1 - -  G#1 - -  D#2 - G#1 - -  G#1 - -  C2 -`,
  // B: Cypher. Booms off the kicks too, falling an octave on the first, sliding between
  B: `
  C#2:d - - C#2 - -  E2 -  -  -  C#2 - -  G#1 - >B1
  -  -  -  C#2 - -  C#2 - -  -  -  -  E2:d - G#1 -
  A1:d - -  A1 -  -  C#2 - -  -  A1 -  -  E2 -  >C#2
  B1 -  -  B1 -  -  F#1 - D#2 - -  B1 -  -  A1 -
  C#2:d - - C#2 - -  E2 -  -  -  C#2 - -  G#1 - >B1
  -  -  -  C#2 - -  C#2 - -  -  -  -  E2:d - G#1 -
  A1:d - -  A1 -  -  C#2 - -  -  A1 -  -  E2 -  -
  G#1:d - - G#1 - -  D#2 - G#1 - -  C2 -  -  D#2 -`,
};
// REESE: jungle. The reese plays an octave up, the sub under it.
const REESE = {
  // A: long notes rolling on the chords
  A: `
  C#2 - -  -  -  -  -  -  -  -  C#2 - -  -  E2 -
  -  -  -  -  -  -  G#1 - -  -  B1 -  -  -  C#2 -
  A1 -  -  -  -  -  -  -  -  -  A1 -  -  -  C#2 -
  B1 -  -  -  -  -  -  -  -  -  F#1 - -  -  A1 -
  C#2 - -  -  -  -  -  -  -  -  C#2 - -  -  E2 -
  -  -  -  -  -  -  G#1 - -  -  E2 -  -  -  C#2 -
  A1 -  -  -  -  -  -  -  -  -  A1 -  -  -  E2 -
  G#1 - -  -  -  -  -  -  D#2 - -  -  C2 -  -  -`,
  // B: busier, leaping the octave with the break
  B: `
  C#2 - -  C#3 - -  C#2 - -  -  E2 -  G#1 - B1 -
  C#2 - -  -  -  -  C#2 - E2 -  -  -  G#2 - E2 -
  A1 -  -  A2 -  -  A1 -  -  -  C#2 - E2 -  A1 -
  B1 -  -  B2 -  -  B1 -  -  -  D#2 - F#2 - A1 -
  C#2 - -  C#3 - -  C#2 - -  -  E2 -  G#1 - B1 -
  C#2 - -  -  -  -  C#2 - E2 -  -  -  G#1 - >C#2 -
  A1 -  -  A2 -  -  A1 -  -  -  C#2 - E2 -  E2 -
  G#1 - -  G#2 - -  G#1 - -  -  C2 -  D#2 - G#1 -`,
};
// Pressure: the reese holds each chord, then hammers G♯, and stops for the breath
const BUILD = `
  C#2 - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  A1 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  B1 -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  .  .
  G#1 - .  G#1 - .  G#1 - .  G#1 - .  G#1 - G#1 .
  G#1 . G#1 .  G#1 . G#1 .  G#1 G#1 G#1 G#1 .  .  .  .`;

// ── The lick ─────────────────────────────────────────────────
// The four notes of the chord's lick (1 the highest, 4 the lowest), cut up
// like a sampled phrase: "-" lets a note ring, "." damps it, and "1*" plays
// a slice twice in 32nds. Four bars a pattern, the notes following the chords.
const CHOP_A = `
  1* 1  .  1  2  3  4  -  .  .  1  .  1  2  3  4
  .  .  3* 4  .  3  4  .  1* 1  1  .  2  -  -  .
  1* 1  .  1  2  3  4  -  .  .  1  .  1  2  3  4
  4  -  3  -  2  -  1  -  1* 1* 1* 1* 4  .  .  .`;
// Sparser, to leave the break room
const CHOP_B = `
  1  .  .  .  .  .  .  .  1* 1  2  3  4  -  -  -
  .  .  .  .  .  .  .  .  .  .  .  .  3* 3  4  -
  1  .  .  .  .  .  .  .  1* 1  2  3  4  -  -  -
  .  .  .  .  4  .  3  .  2  .  1  .  1* 1* 1  .`;
// Shadowbox: the vibraphone plays the lick slowly, an octave down, and lets it ring
const VIB = `
  1  -  -  -  -  -  2  -  -  -  -  -  3  -  4  -
  -  -  -  -  -  -  -  -  .  .  .  .  .  .  .  .
  1  -  -  -  -  -  2  -  -  -  -  -  3  -  4  -
  -  -  -  -  3  -  -  -  2  -  -  -  1  -  -  -`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost.
// Footwork: the kicks in threes against the beat (3 + 3 + 4 + 3 + 3), claps on two and four.
const FW_KICK = ["X..X ..X. ..X. .X..", "X..X ..X. .... X.X.", "X..X ..X. ..X. .X..", "X..X ..X. X..X ..X."];
const FW_CLAP = [".... x... .... x...", ".... x... ..x. x..."];
// Hats in triplet eighths: twelve to the bar
const TRIP_HATS = "Xoo xoo Xoo xoo";
// Toms in triplet sixteenths, twenty-four to the bar: h high, m middle, l low
const TOMS = {
  A: ["...... ...... ...... ......", "...... ...... ...... h.hm.l", "...... ...... ...... ......", "...... ...... hhh.mm ml.l.l"],
  B: ["...... ...h.h ...... ......", "...... ...... ...m.m h.hm.l", "...... ...h.h ...... ......", "hhh... mmm... lll... hml.hm"],
};
// Jungle: a break of the recorded kit, one bar at a time. In the snare row,
// X and x are the snare, o a ghost, R the snare twice in 32nds, r a ghost twice.
const BREAKS = {
  A: { kick: "X... ..X. ..X. ....", snare: ".... X..o .o.. X..o", hat: "x.x. x.x. x.x. x.x." },
  B: { kick: "..X. .... X.X. ....", snare: ".o.. X.o. .o.o X...", hat: "x.x. x.x. x.x. x.xo" },
  // A with its last beat stuttered
  A2: { kick: "X... ..X. ..X. ....", snare: ".... X..o .o.. R.Rr", hat: "x.x. x.x. x.x. ...." },
  // B with a 32nd-note roll on its last beat
  B2: { kick: "..X. .... X... ....", snare: ".o.. X.o. .o.. RRRR", hat: "x.x. x.x. x.x. ...." },
  // Its second beat played twice, then a hole
  C: { kick: "X... X... ..X. ....", snare: ".... X..o X..o ...X", hat: "x.x. x.x. x.x. ...." },
  // Footwork's kicks in threes, under the break's snares: the collision
  F: { kick: "X..X ..X. ..X. .X..", snare: ".... X..o .o.. X..o", hat: "x.x. x.x. x.x. x.x." },
};
// The break's bars, four at a time
const JUNGLE = { J1: ["A", "B", "A", "B2"], J2: ["A", "B", "A2", "B2"], J3: ["C", "B", "A2", "B2"], JF: ["F", "B", "F", "B2"] };
const RIDE = "x.x. x.x. x.x. x.x.";
const HIT = { X: 1, x: 0.8, o: 0.45, g: 0.28 };

// The hits of a triplet grid (`per` to the bar: 12 or 24) that land within
// this 16th, each with how far into it it falls (in 16ths) and its place in the grid
function tripletsIn(pattern, per, s) {
  const span = 16 / per;
  const hits = [];
  for (let j = Math.ceil(s / span - 1e-9); j * span < s + 1 - 1e-9; j++) {
    const symbol = symbolAt(pattern, j);
    if (symbol !== ".") hits.push({ symbol, offset: j * span - s, index: j });
  }
  return hits;
}

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; again for the half-speed break in Shadowbox
const DRUM_CUTOFF = automation(
  [[0, 800], [8, 1100], [14, 3000], [15.75, 8000], [16, 18000], [88, 18000], [88, 900], [100, 1600], [103.75, 6000], [104, 18000], [168, 18000], [176, 2500]],
  { exponential: true },
);
// The reese's lowpass: it opens through each build and a little more each
// drop. The conductor also swings it up and down every two bars by REESE_SWING octaves.
const REESE_CUTOFF = automation(
  [[32, 260], [39.5, 1100], [40, 620], [56, 620], [56, 720], [72, 720], [104, 260], [111.5, 1100], [112, 680], [144, 680], [144, 800], [160, 800]],
  { exponential: true },
);
const REESE_SWING = automation([[0, 0.35], [56, 0.35], [56, 0.45], [72, 0.45], [112, 0.4], [144, 0.4], [144, 0.5]]);
// The strings: a bed in the intro, a shadow in the jungle, up front in
// Shadowbox, and all but gone for the breath on the last beat of each build
const PAD_LEVEL = automation([
  [0, 1], [8, 0.8], [16, 0.6], [32, 0.7], [39.6875, 0.8], [39.75, 0.03], [40, 0.45], [88, 0.45], [88, 1.1], [104, 0.8],
  [111.6875, 0.8], [111.75, 0.03], [112, 0.45], [160, 0.45], [172, 0.8],
]);
const PAD_CUTOFF = automation(
  [[0, 1200], [16, 2000], [39.75, 3200], [40, 2200], [88, 1500], [100, 2600], [111.75, 3200], [112, 2200], [176, 1400]],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation([[37, 20], [39.75, 260], [40, 20], [109, 20], [111.75, 260], [112, 20]], { exponential: true });
// The last boom fades under the lick's echoes (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [170, 1], [176, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "marimba", "vibraphone", "strings"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit, claps, toms ─→ drumBus (lowpass in the intro) ─┐
  //   sub, knock, reese ─→ bassBus (ducks under the jungle kick, snare) ┤
  //   marimba, vibraphone, strings ─→ musicBus (ducks a little) ───────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo, riser ───────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One room and one echo, fed by send gains. The room is a convolution
  // reverb (src/lib/room.js), the same room every time, ready at once.
  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(1.9, { bright: 6000, dark: 1300 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  // Shut for the breath before each drop (see build), so no repeat sounds in it
  const echoOut = add(new Tone.Gain(1));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 })), echoOut, out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckMusic = ducker(musicBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.025,
      octaves: 3,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  // The jungle kick: the recorded kick with a short sine under it, and the bass ducks
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("C#2", 0.14, time, velocity);
    duckBass(time, 0.35, 0.12);
    duckMusic(time, 0.7, 0.18);
  }
  // The footwork kick: the boom under it is its body, so the bass doesn't duck
  function footKick(time, velocity = 1) {
    kickKit.play("kick", time, velocity * 0.8);
    duckMusic(time, 0.75, 0.15);
  }

  // Snare: the recorded snare with a pitched body under it, below 6 kHz
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.14));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.015,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(snareTone),
  );
  function snare(time, velocity = 1, duck = true) {
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("G#3", 0.09, time, velocity);
    if (duck) duckBass(time, 0.6, 0.09);
  }
  // Footwork's claps: recorded, and very peaky, so kept well under the snare
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 }));
  clapKit.chain(add(new Tone.Filter(700, "highpass")), clapTone, drumBus);
  clapTone.connect(toRoom(0.18));
  const clap = (time, velocity) => clapKit.play("clap", time, velocity);

  // The rest of the kit sits a few milliseconds behind the beat in the jungle,
  // a different amount each hit, like a drummer; footwork stays on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.05));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Panner(0.2)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride }));
  rideKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(-0.22)), kitTone);
  // Toms: centred (they reach down into the bass) and cut below the booms
  const tomKit = add(kit("drums", { volume: VOLUME.toms }));
  tomKit.chain(add(new Tone.Filter(110, "highpass")), kitTone);
  // A tom from a triplet grid: h is the tom tuned up, m the tom, l the low tom
  function tom(time, bar, { symbol, offset, index }, velocity) {
    const hit = symbol === "l" ? "tomLow" : "tom";
    tomKit.play(hit, time + offset * step, velocity * (0.85 + 0.15 * hash(bar, index, 31)), { rate: symbol === "h" ? 1.26 : 1 });
  }
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });

  // Footwork: kicks in threes (the booms sit on them), claps, triplet hats, stuttering toms
  function footwork(time, bar, s, { kicks = true, claps = true, hats = 1, toms = null, level = 1 } = {}) {
    const k = velocityAt(FW_KICK[bar % 4], s);
    if (kicks && k) footKick(time, k * level);
    const c = velocityAt(FW_CLAP[bar % 2], s);
    if (claps && c) clap(time, c * level);
    if (hats > 0) {
      for (const { symbol, offset } of tripletsIn(TRIP_HATS, 12, s)) {
        hatKit.play("hat", time + offset * step, hats * level * HIT[symbol] * (0.85 + 0.15 * hash(bar, s, 21)));
      }
    }
    if (toms) for (const hit of tripletsIn(TOMS[toms][bar % 4], 24, s)) tom(time, bar, hit, 0.8 * level);
  }
  // A break's snare row: the snare, a ghost, or a 32nd-note double of either
  function breakSnare(time, bar, s, symbol, level) {
    if (symbol === "X" || symbol === "x") snare(time, HIT[symbol] * level);
    else if (symbol === "o") ghostKit.play("ghost", time + late(5, bar, s, 22), 0.45 * level * (0.85 + 0.3 * hash(bar, s, 23)));
    else if (symbol === "R") {
      // Louder through the beat, so a run of them is a roll that swells
      for (const k of [0, 1]) snare(time + (k * step) / 2, (0.55 + 0.1 * (s % 4) + 0.05 * k) * level, k === 0);
    } else if (symbol === "r") {
      for (const k of [0, 1]) ghostKit.play("ghost", time + (k * step) / 2, 0.4 * level);
    }
  }
  // Jungle: one bar of the break (see BREAKS)
  function jungle(time, bar, s, name, { level = 1, hats = 1, ride = false } = {}) {
    const b = BREAKS[name];
    const k = velocityAt(b.kick, s);
    if (k) kick(time, k * level);
    breakSnare(time, bar, s, symbolAt(b.snare, s), level);
    const h = velocityAt(b.hat, s);
    if (hats > 0 && h) hatKit.play("hat", time + late(4, bar, s, 24), hats * level * h * (0.75 + 0.25 * hash(bar, s, 25)));
    if (ride && velocityAt(RIDE, s)) rideKit.play("ride", time + late(5, bar, s, 26), level * (0.45 + 0.15 * hash(bar, s, 27)));
  }
  // The break at half speed: each of its 16ths lasts two, so a bar of it takes two
  function halfBreak(time, bar, sb, s, level) {
    if (s % 2) return;
    const b = BREAKS[JUNGLE.J1[Math.floor(sb / 2) % 4]];
    const from = (sb % 2) * 8 + s / 2;
    const k = velocityAt(b.kick, from);
    if (k) kick(time, k * level);
    const symbol = symbolAt(b.snare, from);
    breakSnare(time, bar, s, symbol === "R" ? "x" : symbol === "r" ? "o" : symbol, level);
    const h = velocityAt(b.hat, from);
    if (h) hatKit.play("hat", time + late(4, bar, s, 28), level * h * 0.8);
  }

  // ── The basses ──────────────────────────────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // The boom's knock: a triangle an octave over the sub, driven a little, then
  // darkened and cut below the sub, so the boom speaks on small speakers too.
  // The drive evens out whatever goes into it, so its level is set after it.
  const knock = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.004, decay: 0.3, sustain: 0.35, release: 0.08 },
      volume: -12, // how hard it hits the drive
    }),
  );
  knock.chain(
    add(new Tone.Distortion({ distortion: 0.3, oversample: "4x" })),
    add(new Tone.Filter({ type: "lowpass", frequency: 1400, rolloff: -24 })),
    add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })),
    add(new Tone.Volume(VOLUME.boomTop)),
    bassBus,
  );
  // The reese: warmer and slower than a techstep one, rolling under the break
  const reese = add(reeseBass({ volume: VOLUME.reese, cutoff: 620, q: 1, drive: 0.25, top: 2200, spread: 20 }));
  reese.out.connect(bassBus);
  const fold = (m) => foldInto(m, 30);
  const BOOMING = [{ synth: sub, pitch: fold }, { synth: knock, pitch: (m) => fold(m) + 12 }];
  const ROLLING = [{ synth: sub, pitch: fold }, { synth: reese, pitch: (m) => m + 12 }];

  // The footwork drop: the boom starts sharp and falls into its note. It moves
  // the voices' detune, so any slide (which moves their frequency) still works.
  function fall(voices, time, shape) {
    const cents = shape === "d" ? 1200 : shape === "s" ? 300 : 500;
    for (const { synth } of voices) {
      synth.detune.cancelScheduledValues(time);
      synth.detune.setValueAtTime(cents, time);
      synth.detune.setTargetAtTime(0, time + 0.002, shape === "d" ? 0.04 : 0.025);
    }
  }
  // A boom from a footwork line, if one starts on this 16th
  function boom(time, line, index, velocity = 1) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(BOOMING, event, time, step, { velocity, gap: 0.015 });
    fall(BOOMING, time, event.shape);
  }
  // A long boom on a chord's root (Shadowbox, the end)
  function boomHold(time, chord, bars, velocity, shape = "s") {
    playBass(BOOMING, { midi: chord.root, length: bars * 16, slides: [] }, time, step, { velocity, gap: 0.05 });
    fall(BOOMING, time, shape);
  }
  // A note of a jungle line, if one starts on this 16th (the sub's pitch is settled first)
  function roll(time, line, index, velocity = 1) {
    const event = bassAt(line, index);
    if (!event) return;
    sub.detune.cancelScheduledValues(time);
    sub.detune.setValueAtTime(0, time);
    playBass(ROLLING, event, time, step, { velocity });
  }

  // ── The lick: marimba, and the vibraphone's shadow ──────────
  // Short and damped, like a chopped sample, with a dotted-eighth echo. The
  // bars' bright overtone (four times the note, 2 to 3 kHz up here) is dipped,
  // so the lick stays woody rather than clacky.
  const marimbaTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12, Q: 0.5 }).connect(musicBus));
  marimbaTone.connect(toEcho(0.22));
  marimbaTone.connect(toRoom(0.15));
  const marimba = add(sampler("marimba", { release: 0.18, volume: VOLUME.marimba }));
  marimba.chain(add(new Tone.Filter({ type: "peaking", frequency: 2500, gain: -8, Q: 0.9 })), marimbaTone);
  const vibesTone = add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 }).connect(musicBus));
  vibesTone.connect(toEcho(0.3));
  vibesTone.connect(toRoom(0.3));
  const vibes = add(sampler("vibraphone", { release: 0.6, volume: VOLUME.vibes }).connect(vibesTone));
  // Plays the chop that starts on this 16th of a pattern, on the bar's chord
  function chop(time, bar, line, index, chord, { instrument = marimba, octave = 0, velocity = 0.7 } = {}) {
    const n = lineAt(line, index);
    if (!n) return;
    const slice = parseInt(n.note, 10);
    const note = hz(chord.lick[slice - 1] + octave);
    const v = velocity * (0.9 + 0.2 * hash(bar, index, 32));
    if (n.note.endsWith("*")) {
      instrument.triggerAttackRelease(note, steps(0.45), time, v);
      instrument.triggerAttackRelease(note, steps(0.45 + n.length - 1), time + steps(0.5), v * 0.85);
    } else {
      instrument.triggerAttackRelease(note, steps(n.length) * 0.9, time + late(2, bar, index, 33), v);
    }
  }

  // ── Strings ─────────────────────────────────────────────────
  // Bowed chords, slow to speak and slow to let go. Cut below 200 Hz: the bass has that.
  const padTone = add(new Tone.Filter({ type: "lowpass", frequency: 2000, rolloff: -12 }));
  const padLevel = add(new Tone.Gain(1));
  const strings = add(sampler("strings", { attack: 0.5, release: 1.5, volume: VOLUME.strings }));
  strings.chain(add(new Tone.Filter(200, "highpass")), padTone, padLevel, musicBus);
  padLevel.connect(toRoom(0.35));
  // Strikes the chord on the first bar it's heard (or the section's first bar).
  // `cut` 16ths come off a chord that runs to the end of the section (a build's breath).
  function bowed(time, type, sb, s, bars, { velocity = 0.55, cut = 0 } = {}) {
    if (s !== 0) return;
    if (sb > 0 && chordNameAt(type, sb - 1) === chordNameAt(type, sb)) return;
    const length = chordLength(type, sb, bars);
    const sixteenths = length * 16 - (sb + length === bars ? cut : 0);
    strings.triggerAttackRelease(chordAt(type, sb).pad.map(hz), steps(sixteenths) - 0.1, time, velocity);
  }

  // ── Riser: noise through a rising bandpass ──────────────────
  // It stops at 3.2 kHz, so it never hisses.
  const riserFilter = add(new Tone.Filter({ type: "bandpass", frequency: 300, Q: 1.2 }));
  const riserGain = add(new Tone.Gain(0).connect(out));
  riserGain.connect(toRoom(0.4));
  const riser = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.05, decay: 0.01, sustain: 1, release: 0.2 },
      volume: VOLUME.riser,
    }),
  );
  riser.chain(riserFilter, riserGain);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Laces: the lick over strings, then the footwork comes in under its lowpass
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt("intro", sb);
    bowed(time, "intro", sb, s, section.bars, { velocity: 0.65 });
    chop(time, bar, sb < 8 ? CHOP_B : CHOP_A, (sb % 4) * 16 + s, chord, { velocity: 0.75 });
    if (sb >= 4) footwork(time, bar, s, { kicks: sb >= 8, claps: sb >= 12, hats: 0.9, toms: sb >= 12 ? "A" : null, level: 0.75 });
    if (sb >= 8) boom(time, BOOM.A, (sb % 8) * 16 + s, 0.5);
  }

  // Pressure: the break, then a snare roll that doubles up; the reese opens on each chord
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const chord = chordAt("build", sb);

    // The breath before the drop: the last beat is silent but for the swell
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.6);
      if (s >= 12) {
        if (s === 12) {
          riser.triggerRelease(time);
          riserOn = false;
          // The lick's last repeats would land in the breath: shut the echo
          // until the drop's downbeat
          echoOut.gain.setValueAtTime(1, time);
          echoOut.gain.linearRampToValueAtTime(0, time + 0.03);
          echoOut.gain.setValueAtTime(1, time + steps(4));
        }
        return;
      }
    }
    if (!riserOn) {
      // From quiet, whatever the last build left the riser's level at
      riserGain.gain.setValueAtTime(0.06, time);
      riser.triggerAttack(time);
      riserOn = true;
    }
    riserGain.gain.rampTo(0.06 + 0.94 * progress ** 1.7, step, time);
    riserFilter.frequency.rampTo(280 * 2 ** (progress * 3.5), step, time);

    // (the last chord lets go for the breath)
    bowed(time, "build", sb, s, section.bars, { velocity: 0.5 + 0.2 * progress, cut: 4 });
    roll(time, BUILD, sb * 16 + s, 0.7 + 0.2 * progress);

    // The break for four bars; then the kick on the beat under the roll
    if (sb < 4) jungle(time, bar, s, JUNGLE.J1[sb], { level: 0.9 });
    else {
      if (s % 4 === 0) kick(time, 0.7 + 0.15 * progress);
      // The snare: eighths, sixteenths, then 32nds, louder all the way
      const v = 0.35 + 0.5 * progress;
      if (sb === 7) breakSnare(time, bar, s, "R", v);
      else if (sb === 6 || s % 2 === 0) snare(time, v);
      if (s % 2 === 0) hatKit.play("hat", time + late(4, bar, s, 29), 0.4 + 0.3 * progress);
    }
    // The lick: chopped, then stuttering its top note faster and faster
    if (sb < 4) chop(time, bar, CHOP_B, sb * 16 + s, chord, { velocity: 0.55 });
    else if (s % (sb < 6 ? 4 : 2) === 0) {
      marimba.triggerAttackRelease(hz(chord.lick[0]), steps(0.9), time, 0.45 + 0.3 * progress);
    }
  }

  // The Circle, Ankle Breaker, Cypher, Crossover and Last Circle (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const hb = sb % 8; // the bar within this turn of the chords
    const index = hb * 16 + s;
    const phrase = section.phrases[Math.floor(sb / 8) % section.phrases.length];
    const chord = chordAt("drop", sb);
    // Crossover: footwork for the first four bars of each eight, jungle for the next
    const mode = section.mode === "crossover" ? (hb < 4 ? "footwork" : "jungle") : section.mode;
    const nextType = info.sections[section.index + 1]?.type;
    // Into Shadowbox the drums and bass stop half a bar early
    const leaving = isLastBar(section) && nextType === "breakdown" && s >= 8;

    if (s === 0 && hb === 0) crash(time, sb === 0 ? 0.75 : 0.5);
    else if (s === 0 && hb === 4 && section.mode === "crossover") crash(time, 0.45);
    if (leaving) {
      if (s === 8) {
        // A note still sounding lets go here too
        sub.triggerRelease(time);
        knock.triggerRelease(time);
        reese.triggerRelease(time);
        swellInto(time + steps(8), steps(8), 0.5);
      }
      return;
    }
    if (mode === "footwork") {
      footwork(time, bar, s, { toms: phrase.toms, hats: 1.4 });
      boom(time, BOOM[phrase.boom], index);
    } else {
      jungle(time, bar, s, JUNGLE[phrase.breaks][hb % 4], { ride: phrase.ride });
      roll(time, REESE[phrase.reese], index);
      // Last Circle: footwork's toms stutter inside the break
      if (phrase.toms && section.mode === "jungle") {
        for (const hit of tripletsIn(TOMS[phrase.toms][hb % 4], 24, s)) tom(time, bar, hit, 0.7);
      }
      if (phrase.strings) bowed(time, "drop", sb, s, section.bars, { velocity: 0.45 });
    }
    const pattern = mode === "footwork" ? CHOP_A : CHOP_B;
    if (phrase.lick) chop(time, bar, pattern, (hb % 4) * 16 + s, chord, { velocity: mode === "footwork" ? 0.9 : 0.65 });
    if (phrase.vibes) chop(time, bar, pattern, (hb % 4) * 16 + s, chord, { instrument: vibes, octave: -12, velocity: 0.5 });
  }

  // Shadowbox: strings and the slow lick over soft booms; the break at half speed under a lowpass
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt("breakdown", sb);
    if (sb === 0 && s === 0) crash(time, 0.4);
    bowed(time, "breakdown", sb, s, section.bars, { velocity: 0.6 });
    chop(time, bar, VIB, (sb % 4) * 16 + s, chord, { instrument: vibes, octave: -12, velocity: 0.6 });
    // A soft boom on each chord's root, falling only a little
    if (s === 0 && (sb === 0 || chordNameAt("breakdown", sb - 1) !== chordNameAt("breakdown", sb))) {
      boomHold(time, chord, chordLength("breakdown", sb, section.bars), 0.55);
    }
    if (sb >= 4) footwork(time, bar, s, { kicks: false, claps: false, hats: 0.5 });
    if (sb >= 8) halfBreak(time, bar, sb - 8, s, 0.75);
    if (sb >= 12) chop(time, bar, CHOP_B, (sb % 4) * 16 + s, chord, { velocity: 0.45 });
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Cool-down: footwork and the lick, thinning out; the last boom, and the lick alone
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt("outro", sb);
    if (sb >= 12) {
      if (sb === 12 && s === 0) {
        // The last boom, on C♯, falling an octave, with the strings
        crash(time, 0.55);
        footKick(time, 0.9);
        boomHold(time, CHORDS["C#m"], 3, 0.75, "d");
        strings.triggerAttackRelease(CHORDS["C#m"].pad.map(hz), steps(16 * 3), time, 0.5);
      }
      // The lick once more, dying away in its echoes
      chop(time, bar, CHOP_B, (sb % 4) * 16 + s, CHORDS["C#m"], { velocity: 0.55 - 0.08 * (sb - 12) });
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 8) * 0.05;
    // Footwork for eight bars; then one kick and one boom a bar
    footwork(time, bar, s, { kicks: sb < 8, claps: sb < 10, toms: sb < 8 ? "A" : null, hats: sb < 8 ? 1 : 0.7, level });
    if (sb < 8) boom(time, BOOM.A, sb * 16 + s);
    else if (s === 0) {
      footKick(time, 0.8);
      boomHold(time, chord, 1, 0.65, null);
    }
    chop(time, bar, sb < 8 ? CHOP_A : CHOP_B, (sb % 4) * 16 + s, chord, { velocity: 0.65 });
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [PAD_LEVEL, padLevel.gain],
    [PAD_CUTOFF, padTone.frequency],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  // The reese's filter: its lane, swung up and down every two bars
  const reeseCutoff = (position) => REESE_CUTOFF(position) * 2 ** (REESE_SWING(position) * Math.sin((2 * Math.PI * position) / 2));
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step: s }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + s / 16;
      const progress = (section.bar * 16 + s) / (section.bars * 16);

      // Follow the automation lanes. A lane is only sent when it moves, which
      // keeps the number of scheduled automation events (and the CPU) down.
      for (const [lane, param] of LANES) {
        const value = lane(position);
        if (first) param.setValueAtTime(value, time);
        else if (value !== lane(position - 1 / 16)) param.rampTo(value, step, time);
      }
      if (first) reese.filter.frequency.setValueAtTime(reeseCutoff(position), time);
      else reese.filter.frequency.rampTo(reeseCutoff(position), step, time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
