// ─────────────────────────────────────────────────────────────
//  Hundredweight: cinematic percussion and bass in D minor, 100 bpm. The
//  hundredth song, for drums and basses alone.
//
//  An orchestra's percussion section and its double basses, and under
//  them the kind of bass an orchestra doesn't have. A gong opens it, with
//  drums heard from far off. The ensemble gathers: frame drums and toms
//  played like taiko, timpani, the basses bowing long notes that swell.
//  Then the weight drops, at half speed: a reese bass and a sine sub under
//  unison accents from everything that can be hit or bowed. A drumline
//  break (snare cadences, the timpani answering), the basses alone, and a
//  last section at double time, to one hit together and the gong left to
//  ring. About 3:50 (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   The Gong        a gong, frame drums far off, the bowed basses swelling in on a low D
//    8   Muster          the ensemble gathers: frame drums, toms, timpani, long bowed notes; a snare roll and a breath
//    24  Hundredweight   the drop, at half time: sub and reese, unison accents, the snare on three
//    40  Drumline        the drums alone: snare cadences, the timpani answering; toms join the cadences at 48
//    56  Ballast         the bowed basses alone over the sub, a melody in long notes; timpani and a roll bring the rest back
//    64  Stampede        double time: the basses in short strokes, toms in sixteenths, the reese driving
//    80  Full Measure    all of it, the timpani in every bar, a snare roll to the end
//    88  The Hundredth   three bars of accents together, a roll, and one last hit with the gong
//
//  Harmony is the bass line's own: D minor, falling to B♭ and G, with A
//  (and its C♯) to turn round.
//
//  The percussion is recorded: an orchestra's bass drum, snare, clash
//  cymbals and gong, timpani (a drum, playing tuned figures), a kit's
//  toms and rim and a frame drum for the taiko-like ensemble, a shaker,
//  and an anvil in Full Measure. There are three
//  basses. The double basses are recordings of a bowed double bass, played
//  as a section: long notes that swell, hard accented strokes, short
//  repeated ones. The reese (detuned saws through a lowpass) and the sub
//  (a clean sine, folded into F1–E2) are synthesized, from
//  src/lib/bass-music.js. The bowed basses are cut under 110 Hz, where the
//  sub takes over, and every bass drum hit ducks all three.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, bassLine, ducker, foldInto, hash, hz, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// Stampede and Full Measure share one function; `full` adds the timpani in
// every bar, the anvil and the last roll.
export const info = {
  title: "Hundredweight",
  description:
    "Cinematic percussion and bass in D minor, for drums and basses alone: an orchestra's bass drum, snare, gong and timpani, toms and frame drums played like taiko, and bowed double basses over a reese and a clean sub, from a far-off gong to a half-time drop, a drumline break and a double-time finish.",
  style: "Cinematic percussion", // a short label for the song list
  bpm: 100,
  tags: ["epic", "bass-heavy", "cinematic", "rhythm-section", "half-time", "fable-5-2"],
  length: 96, // bars: 96 × 240 / 100 ≈ 3:50
  sections: [
    { name: "The Gong", start: 0, type: "intro" },
    { name: "Muster", start: 8, type: "muster" },
    { name: "Hundredweight", start: 24, type: "drop" },
    { name: "Drumline", start: 40, type: "drumline" },
    { name: "Ballast", start: 56, type: "ballast" },
    { name: "Stampede", start: 64, type: "double" },
    { name: "Full Measure", start: 80, type: "double", full: true },
    { name: "The Hundredth", start: 88, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { bassDrum: -3, snare: -3, cymbals: -4, gong: -6, timpani: -9, toms: -2, frame: -2, shaker: -13, anvil: -16, sub: -14, reese: -4, strings: -1 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there.
// The drop's and the double-time line are written in the sub's octave
// (F1–E2); the reese plays them an octave up. A note's shape (after the
// colon) is what the reese's filter does:
//   d  opens at once and falls       u  opens slowly across the note
//   w  wobbles in eighths            t  in triplets
//   (none) a pluck: opens and settles
const DROP = `
  D2:d - -  -   -  -  -  -    .  .  .  .    D2 -  C2 -
  Bb1:u - - -   -  -  -  -    -  -  >A1 -   -  -  .  .
  D2:d - -  -   -  -  -  -    .  .  .  .    D2 -  F1 -
  G1:w - -  -   -  -  -  -    A1:u - - -    >C2 - -  .
  D2:d - -  -   -  -  -  -    .  .  .  .    D2 -  C2 -
  Bb1:u - - -   -  -  -  -    -  -  >G1 -   -  -  .  .
  F1:d - -  -   -  -  -  -    G1:d - - -    -  -  -  -
  A1:w - -  -   -  -  -  -    -  -  -  -    A1:t - - -`;
const DOUBLE = `
  D2 .  D2 D2   .  D2 .  D2    D2 .  D2 D2   .  C2 .  D2
  D2 .  D2 D2   .  D2 .  D2    F1 .  F1 G1   .  A1 .  C2
  D2 .  D2 D2   .  D2 .  D2    D2 .  D2 D2   .  C2 .  D2
  Bb1 . Bb1 Bb1 .  Bb1 . Bb1   A1 .  A1 A1   .  A1 C2 >D2
  G1 .  G1 G1   .  G1 .  G1    G1 .  G1 G1   .  A1 .  Bb1
  Bb1 . Bb1 Bb1 .  Bb1 . Bb1   C2 .  C2 C2   .  C2 .  E2
  D2 .  D2 D2   .  D2 .  D2    F1 .  F1 F1   .  G1 .  G1
  A1 .  A1 A1   .  A1 .  A1    A1 A1 A1 A1   A1 A1 C2 C#2`;
// The bowed basses' long notes, written where they play. Muster: two bars
// to a note, falling from D; then the same notes with a rising answer
const GATHER = [
  `
  D2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  C2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  Bb1 - -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  A1 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    C#2 - -  -    -  -  -  -`,
  `
  D2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    F2 -  -  -    -  -  -  -
  G2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    A2 -  -  -    -  -  -  -
  Bb2 - -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    A2 -  -  -    -  -  -  -
  G2 -  -  -   -  -  -  -    E2 -  -  -    -  -  -  -
  A2 -  -  -   -  -  -  -    -  -  -  -    .  .  .  .`,
];
// Ballast: the bowed basses alone, a slow melody over the sub's pedal notes
const MELODY = `
  D2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  F2 -  -  -   -  -  -  -    E2 -  -  -    -  -  -  -
  D2 -  -  -   -  -  -  -    -  -  -  -    A2 -  -  -
  Bb2 - -  -   -  -  -  -    A2 -  -  -    -  -  -  -
  G2 -  -  -   -  -  -  -    -  -  -  -    Bb2 - -  -
  A2 -  -  -   -  -  -  -    D3 -  -  -    -  -  -  -
  Bb2 - -  -   -  -  -  -    G2 -  -  -    E2 -  -  -
  A2 -  -  -   -  -  -  -    -  -  -  -    C#3 - -  -`;
const PEDAL = `
  D2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  -  -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  D2 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  Bb1 - -  -   -  -  -  -    -  -  -  -    -  -  -  -
  G1 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -
  A1 -  -  -   -  -  -  -    D2 -  -  -    -  -  -  -
  Bb1 - -  -   -  -  -  -    G1 -  -  -    -  -  -  -
  A1 -  -  -   -  -  -  -    -  -  -  -    -  -  -  -`;

// ── Timpani ──────────────────────────────────────────────────
// A drum that plays notes (recorded F2–G3). One line a bar.
// Muster: a figure in every other bar, growing
const TIMP_MUSTER = [
  `D3 .  .  .    .  .  A2 .    D3 .  .  .    .  .  .  .`,
  `D3 .  .  A2   .  .  D3 .    F3 .  .  .    .  .  .  .`,
  `D3 .  .  .    .  .  A2 .    D3 .  A2 .    D3 .  .  .`,
  `D3 .  A2 .    D3 .  A2 A2   D3 .  F3 .    D3 A2 D3 .`,
];
// Drumline: the timpani's answers to the snare, in the odd bars
const TIMP_ANSWERS = [
  `D3 .  .  A2   .  .  D3 .    A2 .  D3 .    F3 -  .  .`,
  `D3 .  D3 A2   .  A2 F2 .    F2 .  G2 .    A2 -  .  .`,
  `F3 .  .  D3   .  .  A2 .    D3 D3 .  A2   D3 -  .  .`,
  `D3 D3 A2 A2   F2 .  A2 .    C3 .  D3 .    D3 -  .  .`,
  `D3 .  .  A2   .  .  D3 .    F3 .  E3 .    D3 -  .  .`,
  `G2 .  G2 Bb2  .  D3 .  G2   A2 .  A2 C#3  .  E3 -  .`,
  `D3 .  A2 .    D3 .  A2 .    F3 .  D3 .    A2 .  F2 .`,
];
// Double time: a figure at the end of every four bars
const TIMP_DOUBLE = [
  `D3 .  D3 A2   .  A2 D3 .    F3 .  D3 .    A2 A2 D3 .`,
  `D3 D3 A2 A2   F2 F2 A2 A2   D3 .  D3 .    D3 .  D3 D3`,
];

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost; in the snare grids r is a
// short roll.
// The taiko-like ensemble: D the frame drum, d the frame drum damped, L and
// l the low tom tuned down (the big drums), t and h the high tom, k a stick
// on the rim
const MUSTER = {
  frame: ["D... ..d. D.d. ..d.", "D... ..d. D.dd .d.d"],
  toms: ["l..l ..l. l.t. l.t.", "l..l ..l. t.tl .tll"],
  high: ["..k. k... ..k. ..hh", "..k. k..k ..k. h.h."],
};
// The drop, at half time: accents for everyone together, the snare on
// three, and a little between
const ACCENTS = ["X... .... .... X.X.", "X... .... ..X. X..."];
const HALF = {
  snare: ".... ..gr X... ....",
  frame: ["D... .... d... ....", "D... .... d... d..."],
  toms: ["..k. l.k. ..ll ....", "..k. l.k. .... ..tt"],
};
// Double time: the bass drum drives, the snare is on two and four
const FAST = {
  bassDrum: ["X..x ..x. X... ..x.", "X..x ..x. X..x ..x."],
  snare: [".... X... .... X...", ".... X..g .... X.gr"],
  frame: ["D... d... D... d...", "D... d... D... d.d."],
  toms: ["l.ll k.ll l.ll k.tt", "l.ll k.ll t.tl k.hh"],
};
// Drumline: the snare's cadences, in the even bars
const CADENCES = [
  "X.oo x.oo X.x. X...", "X..X ..X. ooxo X.X.", "ooxo ooxo X.oo x.X.", "X.X. ooXo oXoo X.rr",
  "X.oo X.oo X.oX .oX.", "XooX ooXo oXoo X.X.", "X.oo XoXo ooXo XoXX", "XoXo XoXo XXoo XXXX",
];
// A shaker keeps time above it all: eighths at half time, sixteenths at double
const SHAKER = { half: "x.o. x.o. x.o. x.o.", fast: "Xoxo Xoxo Xoxo Xoxo" };
// The Hundredth: three bars of accents together, fewer each time
const LAST = ["X... ..X. .... X...", "X... .... X... ....", "X... .... .... ...."];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums are far off at first (a low lowpass) and come nearer through Muster
const DRUM_CUTOFF = automation([[0, 450], [6, 700], [8, 1200], [16, 3500], [22, 9000], [23.75, 14000], [24, 16000]], { exponential: true });
// Where the reese's filter rests; its notes' shapes move around it
const REESE_CUTOFF = automation([[24, 380], [32, 460], [40, 460], [64, 520], [80, 640], [88, 700]], { exponential: true });
// Thins the whole mix out before the drop and before the double time, so each lands harder
const MIX_HIGHPASS = automation([[21, 20], [23.75, 220], [24, 20], [62, 20], [63.75, 200], [64, 20]], { exponential: true });
// The song's overall level: a step up for the double time (its short notes
// measure quieter than the drop's long ones), and the gong fading at the very end
const FADE_OUT = automation([[0, 1], [63.9, 1], [64, 1.12], [94.5, 1.12], [96, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["orchestral-percussion", "timpani", "drums", "hand-percussion", "contrabass"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   percussion ─→ drumBus (a lowpass while it is far off) ────────┐
  //   sub, reese, bowed basses ─→ bassBus (ducks under the bass drum)┼→ out ─→ mixHighpass ─→ catcher ─→ speakers
  //   hall ─────────────────────────────────────────────────────────┘
  // Everything hitting at once makes a peak far above the rest: a fast
  // compressor at the end catches those hits. (A Web Audio compressor adds
  // makeup gain of its own, 0.6 of what it takes off at full level; the
  // trim after it removes that.)
  const CATCH = { threshold: -4, ratio: 12 };
  const catchTrim = add(new Tone.Gain(Tone.dbToGain(0.6 * CATCH.threshold * (1 - 1 / CATCH.ratio))).toDestination());
  const catcher = add(new Tone.Compressor({ ...CATCH, knee: 0, attack: 0.002, release: 0.15 }).connect(catchTrim));
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).connect(catcher));
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A hall
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 320, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(3, { preDelay: 0.025, bright: 5000, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  drumTone.connect(toRoom(0.12));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Percussion ──────────────────────────────────────────────
  // The orchestral bass drum rings for four seconds. A gate after it opens
  // for each hit and closes again (a hand on the skin), so its boom doesn't
  // pile up under the sub; `hold` is how long it rings.
  const boomGate = add(new Tone.Gain(0).connect(drumBus));
  const boomKit = add(kit("orchestral-percussion", { volume: VOLUME.bassDrum }));
  boomKit.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 38, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })),
    boomGate,
  );
  function boom(time, velocity = 1, hold = 0.35) {
    boomKit.play("bassDrum", time, velocity);
    const g = boomGate.gain;
    g.cancelAndHoldAtTime(Math.max(0, time - 0.004));
    g.linearRampToValueAtTime(1, time);
    g.setTargetAtTime(0, time + hold, 0.14);
    duckBass(time, 0.45, 0.28);
  }

  // The orchestral snare, a few milliseconds late when it isn't on an accent
  const snareKit = add(kit("orchestral-percussion", { volume: VOLUME.snare }));
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 }).connect(drumBus));
  snareKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 150, rolloff: -24 })), snareTone);
  snareTone.connect(toRoom(0.12));
  const snare = (time, velocity = 1) => snareKit.play("snare", time, velocity);
  // A roll across one 16th: `strokes` soft hits, none quite alike
  function roll(time, bar, s, velocity, strokes = 3) {
    for (let i = 0; i < strokes; i++) {
      snareKit.play("snare", time + (i * step) / strokes + late(3, bar, s * 4 + i, 51), velocity * (0.8 + 0.3 * hash(bar, s * 4 + i, 52)));
    }
  }
  // One 16th of a snare grid: X x o g by their velocity, r a short roll
  function snareAt(pattern, time, bar, s, level = 1) {
    if (symbolAt(pattern, s) === "r") return roll(time, bar, s, level * 0.4);
    const v = velocityAt(pattern, s);
    if (v) snare(time + (v < 0.8 ? late(5, bar, s, 53) : 0), level * v * (0.9 + 0.1 * hash(bar, s, 54)));
  }

  // Clash cymbals and the gong, both kept dark
  const metalTone = add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 }).connect(drumBus));
  metalTone.connect(toRoom(0.2));
  const cymbalKit = add(kit("orchestral-percussion", { volume: VOLUME.cymbals }));
  cymbalKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 })), metalTone);
  const clash = (time, velocity = 0.7) => cymbalKit.play("cymbals", time, velocity);
  // Reversed cymbals that swell up into `time`
  const swellInto = (time, length, velocity = 0.55) => cymbalKit.play("cymbals", Math.max(0, time - length), velocity, { reverse: length });
  // The gong is not behind the drums' lowpass: it is in the room from the first bar
  const gongKit = add(kit("orchestral-percussion", { volume: VOLUME.gong }));
  gongKit.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 70, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })),
    out,
  );
  gongKit.connect(toRoom(0.25));
  const gong = (time, velocity = 0.8) => gongKit.play("gong", time, velocity);
  const anvilKit = add(kit("hand-percussion", { volume: VOLUME.anvil }));
  anvilKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 })), add(new Tone.Panner(0.3)), metalTone);

  // Timpani
  const timpani = add(sampler("timpani", { volume: VOLUME.timpani, release: 0.5 }));
  timpani.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 70, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12 })),
    drumBus,
  );
  // The timpani's note for a root: folded into its range, F2–E3
  const timpFor = (midi) => foldInto(midi, 41);
  const timpHit = (time, midi, velocity, length = 1.2) => timpani.triggerAttackRelease(hz(midi), length, time, velocity);
  // One 16th of a timpani line (a bar of notes)
  // Its figures keep to D, A and F. Given the note the basses are on
  // (`under`), a drum that would land a semitone from it plays their note
  // instead.
  function timpAt(line, time, bar, s, level = 1, under = null) {
    const event = bassAt(line, s);
    if (!event) return;
    const apart = under === null ? 0 : (((event.midi - under) % 12) + 12) % 12;
    const midi = apart === 1 || apart === 11 ? timpFor(under) : event.midi;
    timpHit(time + late(5, bar, s, 61), midi, level * (0.8 + 0.2 * hash(bar, s, 62)), Math.max(0.5, event.length * step));
  }
  // A timpani roll across one 16th
  function timpRoll(time, bar, s, midi, velocity) {
    for (let i = 0; i < 2; i++) timpHit(time + (i * step) / 2 + late(3, bar, s * 2 + i, 63), midi, velocity * (0.85 + 0.2 * hash(bar, s * 2 + i, 64)), 0.6);
  }

  // The taiko-like ensemble. The big drums stay in the middle; the high
  // tom, the rim and the damped frame drum are placed left and right.
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), drumBus);
    return k;
  };
  const lowToms = part("drums", VOLUME.toms, 50, 0);
  const highToms = part("drums", VOLUME.toms, 300, 0.22);
  const frameKit = part("hand-percussion", VOLUME.frame, 55, 0);
  const mutedKit = part("hand-percussion", VOLUME.frame, 300, -0.22);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.25);
  const shaker = (pattern, time, bar, s, level = 1) => {
    const v = velocityAt(pattern, s);
    if (v) shakerKit.play("shaker", time + late(5, bar, s, 17), level * v * (0.7 + 0.25 * hash(bar, s, 18)));
  };
  // Each symbol: [kit, hit, rate, velocity]. The drums are tuned down onto
  // the key's chord from what they ring at (the low tom about 89.6 Hz, the
  // high tom 108): A1 and D2, F2 and A2
  const TAIKO = {
    L: [lowToms, "tomLow", 55 / 89.6, 0.95],
    l: [lowToms, "tomLow", 73.42 / 89.6, 0.85],
    t: [highToms, "tom", 87.31 / 108, 0.8],
    h: [highToms, "tom", 110 / 108, 0.75],
    k: [highToms, "rim", 1, 0.5],
    D: [frameKit, "frameDrum", 1, 0.9],
    d: [mutedKit, "frameDrumMuted", 1, 0.7],
  };
  // One stroke of the ensemble: played by people, so a little late and never twice alike
  function taiko(symbol, time, bar, s, level = 1) {
    const hit = TAIKO[symbol];
    if (hit) hit[0].play(hit[1], time + late(6, bar, s, 23), level * hit[3] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[2] });
  }

  // ── The basses: a sine sub, a reese, and bowed double basses ─
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.09 }));
  sub.connect(bassBus);
  const reese = add(reeseBass({ volume: VOLUME.reese, cutoff: 460, q: 2, drive: 0.3, top: 2000, spread: 22 }));
  reese.out.connect(bassBus);
  const SUB_LOW = 29; // the sub plays every note in F1–E2 (44–82 Hz)
  const VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, SUB_LOW) },
    { synth: reese, pitch: (m) => m + 12 },
  ];
  // What the reese's filter does across one note (see the shapes above DROP)
  function shapeReese(shape, time, length, base) {
    const param = reese.filter.frequency;
    // Never past 2.2 kHz: the resonance sweeping higher sounds like clicks
    const open = Math.min(base * 4.5, 2200);
    const shut = base * 0.6;
    param.cancelAndHoldAtTime(time);
    if (shape === "d") {
      param.linearRampToValueAtTime(open, time + 0.02);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "u") {
      param.linearRampToValueAtTime(shut, time + 0.01);
      param.exponentialRampToValueAtTime(open * 0.8, time + length);
    } else if (shape === "w" || shape === "t") {
      const period = { w: 2, t: 4 / 3 }[shape] * step;
      param.linearRampToValueAtTime(shut, time + 0.01);
      for (let t = 0; t + period / 2 <= length + 1e-6; t += period) {
        param.exponentialRampToValueAtTime(open * 0.8, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 2.6, time + 0.008);
      param.setTargetAtTime(base, time + 0.012, 0.05);
    }
  }
  // The note of a line that starts on this 16th, on the sub and the reese
  function bassNote(time, line, index, { base, velocity = 1 } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(VOICES, event, time, step, { velocity });
    shapeReese(event.shape, time, event.length * step, base);
  }
  // A note on the sub alone, from a line
  function subNote(time, line, index, velocity = 0.8) {
    const event = bassAt(line, index);
    if (event) sub.triggerAttackRelease(hz(foldInto(event.midi, SUB_LOW)), event.length * step - 0.06, time, velocity);
  }
  const subHold = (time, midi, length, velocity) => sub.triggerAttackRelease(hz(foldInto(midi, SUB_LOW)), length, time, velocity);

  // The double basses, bowed. Two copies of the recording: one for long
  // notes (a slow bow, and a gain that swells across the note) and one for
  // strokes. They are cut steeply under 110 Hz, where the sub is (the two
  // would beat against each other on the same note), and kept dark.
  const stringsTone = add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -24, Q: 0 }).connect(bassBus));
  stringsTone.connect(toRoom(0.2));
  const stringsIn = add(new Tone.Filter({ type: "highpass", frequency: 110, rolloff: -48, Q: 0 }).connect(stringsTone));
  const swell = add(new Tone.Gain(0.4).connect(stringsIn));
  const bowed = add(sampler("contrabass", { volume: VOLUME.strings, attack: 0.25, release: 0.6 }));
  bowed.connect(swell);
  const strokes = add(sampler("contrabass", { volume: VOLUME.strings, attack: 0.008, release: 0.14 }));
  strokes.connect(stringsIn);
  // A long note of a line: it starts soft, swells to `velocity` two thirds
  // of the way through and eases off. Each player's bow is a little late.
  function longNote(time, line, index, bar, s, velocity = 0.8) {
    const event = bassAt(line, index);
    if (!event) return;
    const at = time + late(14, bar, s, 71);
    const length = event.length * step;
    // Two desks: the note, and the same note a little later and softer an octave up
    bowed.triggerAttackRelease(hz(event.midi), length - 0.1, at, velocity);
    bowed.triggerAttackRelease(hz(event.midi + 12), length - 0.15, at + 0.02, velocity * 0.5);
    const g = swell.gain;
    g.cancelAndHoldAtTime(at);
    g.linearRampToValueAtTime(0.4, at + 0.05);
    g.linearRampToValueAtTime(1, at + length * 0.65);
    g.linearRampToValueAtTime(0.6, at + length);
  }
  // A hard accented stroke, in octaves
  function accent(time, midi, velocity = 1, length = 0.4) {
    const low = foldInto(midi, 31);
    strokes.triggerAttackRelease(hz(low), length, time, velocity);
    strokes.triggerAttackRelease(hz(low + 12), length, time + 0.006, velocity * 0.8);
  }
  // A short repeated stroke: down-bows on the beats are the stronger ones
  function shortStroke(time, midi, bar, s, velocity = 1) {
    strokes.triggerAttackRelease(hz(midi), 0.14, time + late(5, bar, s, 73), 1.8 * velocity * (s % 4 === 0 ? 1 : 0.8) * (0.85 + 0.15 * hash(bar, s, 74)));
  }

  // Everyone on one hit: bass drum, the big drums, timpani and the bowed
  // basses on `root`. `big` adds the clash cymbals and lets the bass drum ring.
  function together(time, root, velocity = 1, big = false) {
    boom(time, velocity, big ? 1 : 0.35);
    lowToms.play("tomLow", time, velocity * 0.9, { rate: TAIKO.L[2] });
    frameKit.play("frameDrum", time, velocity * 0.85);
    timpHit(time, timpFor(root), velocity);
    accent(time, root, velocity);
    if (big) clash(time, 0.75 * velocity);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the reese's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  const D = 38; // D2
  // The note a line is on at a 16th: the last one it played or slid to,
  // rests and all (the harmony just there). Null before its first note.
  function noteAt(line, index) {
    const events = bassLine(line);
    for (let i = index; i >= 0; i--) {
      const event = events[i];
      if (!event) continue;
      let midi = event.midi;
      for (const slide of event.slides) if (i + slide.at <= index) midi = slide.midi;
      return midi;
    }
    return null;
  }

  // The Gong: a gong, frame drums far off, a slow bass drum; from 4 the
  // bowed basses swell in on D over the sub, and a timpani roll grows at the end
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) gong(time, 0.85);
    if (sb >= 1) taiko(symbolAt(MUSTER.frame[bar % 2], s), time, bar, s, 0.9);
    if (sb >= 2 && sb % 2 === 0 && s === 0) boom(time, 0.7, 0.6);
    if (sb >= 4) {
      longNote(time, GATHER[0], ((sb - 4) % 2) * 16 + s, bar, s, 0.5);
      if (s === 0 && sb % 2 === 0) subHold(time, D, steps(32) - 0.1, 0.55);
    }
    if (sb === 7 && s >= 8) timpRoll(time, bar, s, 45, 0.25 + 0.4 * ((s - 8) / 8));
  }

  // Muster: the ensemble gathers. Frame drums, then the low toms, then the
  // high tom and rims; the timpani in every other bar; the bowed basses in
  // long notes over the sub. A snare roll grows through the last four
  // bars, the toms climb, and the last beat is a breath
  function muster({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    if (last && s === 12) {
      sub.triggerRelease(time);
      bowed.releaseAll(time);
    }
    if (last && s >= 12) return;
    const level = 0.8 + 0.2 * progress;
    if (s === 0 && sb % 8 === 0) clash(time, 0.45);
    if (s === 0 || (sb >= 8 && s === 10)) boom(time, s === 0 ? 0.9 * level : 0.6);
    taiko(symbolAt(MUSTER.frame[bar % 2], s), time, bar, s, level);
    if (sb >= 4) taiko(symbolAt(MUSTER.toms[bar % 2], s), time, bar, s, level);
    if (sb >= 8) taiko(symbolAt(MUSTER.high[bar % 2], s), time, bar, s, level);
    if (sb >= 8) shaker(SHAKER.half, time, bar, s, level * 0.8);
    const index = (sb % 8) * 16 + s;
    if (sb >= 2 && sb % 2 === 1) timpAt(TIMP_MUSTER[Math.min(3, Math.floor(sb / 4))], time, bar, s, level, noteAt(GATHER[sb < 8 ? 0 : 1], index));
    longNote(time, GATHER[sb < 8 ? 0 : 1], index, bar, s, sb < 8 ? 0.7 : 0.9);
    subNote(time, GATHER[sb < 8 ? 0 : 1], index, 0.75);
    // The roll: every 16th from bar 12, louder all the way; the toms climb under it for the last two bars
    if (sb >= 12) roll(time, bar, s, 0.15 + 0.5 * ((sb - 12) * 16 + s) / 64);
    if (sb >= 14 && s % 2 === 0) taiko(["l", "l", "t", "t", "t", "h", "h", "h"][(sb - 14) * 4 + Math.floor(s / 4)], time, bar, s + 1, 1);
  }

  // Hundredweight: the drop, at half time. Sub and reese on the line;
  // accents together on the note the line is on; the snare on three with a
  // drag before it; a long bowed note over every other bar. It stops half
  // a bar early for the drumline
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8;
    const last = isLastBar(section);
    if (last && s >= 8) {
      if (s === 8) {
        sub.triggerRelease(time);
        reese.triggerRelease(time);
        snare(time, 1);
      }
      return;
    }
    if (s === 0 && pb === 0) {
      clash(time, sb === 0 ? 0.8 : 0.6);
      if (sb === 0) gong(time, 0.55);
    }
    if (velocityAt(ACCENTS[bar % 2], s)) together(time, noteAt(DROP, pb * 16 + s) ?? D, s === 0 ? 1 : 0.85);
    else taiko(symbolAt(HALF.toms[bar % 2], s), time, bar, s);
    taiko(symbolAt(HALF.frame[bar % 2], s), time, bar, s, 0.8);
    snareAt(HALF.snare, time, bar, s);
    shaker(SHAKER.half, time, bar, s);
    bassNote(time, DROP, pb * 16 + s, { base });
    // A long bowed note above the line from the second beat of every other
    // bar: the key note, D, which sits with every note the line moves
    // through there, and A over the last bar's A. In the drop's last bar
    // it is one beat long, and ends at the stop.
    if (pb % 2 === 1 && s === 4) longNote(time, `${pb === 7 ? "A2" : "D3"}${" -".repeat(last ? 3 : 11)}`, 0, bar, s, 0.9);
  }

  // Drumline: the drums alone. The snare plays a cadence, the timpani
  // answers it, bar about; from 8 the big drums double the snare's accents
  // and the bass drum the timpani's. The last bar is one long roll
  function drumline({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.55);
      roll(time, bar, s, 0.2 + 0.6 * (s / 16));
      timpRoll(time, bar, s, 45, 0.3 + 0.55 * (s / 16));
      return;
    }
    if (sb % 2 === 0) {
      const cadence = CADENCES[sb / 2];
      snareAt(cadence, time, bar, s, 1.4);
      if (sb >= 8 && velocityAt(cadence, s) === 1) taiko(s % 8 === 0 ? "L" : "l", time, bar, s, 0.9);
      if (sb >= 8 && s === 0) frameKit.play("frameDrum", time, 0.8);
    } else {
      const answer = TIMP_ANSWERS[(sb - 1) / 2];
      timpAt(answer, time, bar, s, 1.2);
      if (sb >= 8 && bassAt(answer, s) && s % 4 === 0) boom(time, 0.75);
      // The snare keeps a quiet pulse under the answer
      if (s % 4 === 2) snare(time + late(5, bar, s, 53), 0.22);
    }
  }

  // Ballast: the bowed basses alone, a slow melody over the sub's pedal
  // notes. From 4 the timpani marks the beats, and in the last two bars
  // timpani (on the pedal's notes) and snare roll up into the double time
  function ballast({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) gong(time, 0.45);
    longNote(time, MELODY, sb * 16 + s, bar, s, 0.95);
    subNote(time, PEDAL, sb * 16 + s, 0.8);
    if (sb >= 4 && sb < 6 && s % 8 === 0) timpHit(time + late(5, bar, s, 61), s === 0 ? 50 : 45, 0.45);
    if (sb >= 6) {
      const grow = ((sb - 6) * 16 + s) / 32;
      timpRoll(time, bar, s, timpFor(noteAt(PEDAL, sb * 16 + s) ?? 45), 0.2 + 0.6 * grow);
      roll(time, bar, s, 0.1 + 0.55 * grow);
      if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    }
  }

  // Stampede and Full Measure: double time. The bass drum drives, the snare
  // is on two and four, the toms run in sixteenths; sub and reese play the
  // line, and the bowed basses play it too in short strokes
  function double({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8;
    const index = pb * 16 + s;
    const full = Boolean(section.full);
    if (s === 0 && pb === 0) {
      clash(time, full || sb === 0 ? 0.8 : 0.55);
      if (sb === 0 && !full) gong(time, 0.5);
    }
    const b = velocityAt(FAST.bassDrum[bar % 2], s);
    if (b) boom(time, b, 0.22);
    // The last two bars of Full Measure: the snare rolls all the way
    if (full && sb >= 6) roll(time, bar, s, 0.35 + 0.5 * (((sb - 6) * 16 + s) / 32));
    else snareAt(FAST.snare[bar % 2], time, bar, s);
    taiko(symbolAt(FAST.frame[bar % 2], s), time, bar, s, 0.85);
    shaker(SHAKER.fast, time, bar, s);
    if (sb >= 4 || full) taiko(symbolAt(FAST.toms[bar % 2], s), time, bar, s, 0.9);
    if (full && s % 8 === 4) anvilKit.play("anvil", time + late(4, bar, s, 81), 0.6);
    // Timpani: a figure in every fourth bar; in Full Measure the root on every bar's first beat too
    if (pb % 4 === 3) timpAt(TIMP_DOUBLE[pb === 3 ? 0 : 1], time, bar, s, 1, noteAt(DOUBLE, index));
    else if (full && s === 0) timpHit(time, timpFor(bassAt(DOUBLE, index)?.midi ?? D), 0.9);
    const event = bassAt(DOUBLE, index);
    bassNote(time, DOUBLE, index, { base });
    if (event) shortStroke(time, event.midi + 12, bar, s);
  }

  // The Hundredth: three bars of accents together, fewer each time, a roll
  // through the third and fourth, then the last hit with the gong
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 4) {
      if (sb > 4 || s !== 0) return;
      together(time, D, 1, true);
      gong(time, 1);
      snare(time, 0.9);
      subHold(time, D, steps(24), 0.8);
      return;
    }
    if (sb < 3 && velocityAt(LAST[sb], s)) {
      together(time, s === 0 ? D : 45, 0.95, s === 0);
      subHold(time, s === 0 ? D : 45, steps(sb === 2 ? 14 : s === 12 ? 4 : 5) - 0.06, 0.8);
    }
    if (sb >= 2) {
      const grow = ((sb - 2) * 16 + s) / 32;
      roll(time, bar, s, 0.15 + 0.65 * grow);
      timpRoll(time, bar, s, 45, 0.25 + 0.6 * grow);
      if (sb === 3 && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    }
  }

  const PLAY = { intro, muster, drop, drumline, ballast, double, outro };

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
      if (first) reese.filter.frequency.setValueAtTime(REESE_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: REESE_CUTOFF(position) });
    }),
  );

  return dispose;
}
