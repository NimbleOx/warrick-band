// ─────────────────────────────────────────────────────────────
//  Spring Loaded: jump-up drum & bass in G minor, 175 bpm.
//
//  Two basses bicker. A talking wub calls for a bar ("yoi", a couple of
//  plucks, a fall), and a bouncy, knocking boing answers it the next,
//  every now and then going off like a doorstop spring. Punchy drums,
//  claps on the snare, a woodblock, and brass that grows into a tune.
//  About three minutes fifty (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Wind-Up        woodblock and claps, the boing tries its answers, a brass hit
//    16  Coil           the build: the wub wobbles faster and faster on D
//    24  Spring Loaded  the drop: call and answer, brass on the turnaround later
//    56  Recoil         half-time: the trumpets' tune over held trombones
//    72  Coil Again     the build again
//    80  Bounce         a busier call that slides, and every eight bars the band stops for the spring
//    112 Tangle         the wub wobbles alone under the drums and the brass hits
//    120 Sprung         the trumpets' tune over the first call, then the busier one
//    152 Unwind         the wub closes up, the drums thin out, one last spring
//
//  Harmony: Gm for four bars, E♭ for two, F, then D pulling back to G
//  minor, eight bars a turn.
//
//  The drums, claps, woodblock, trumpets and trombones are recordings;
//  a short synth kick and snare body sit under the recorded kick and
//  snare. The sub, the wub and the boing are synths: a clean sine sub
//  under both (src/lib/bass-music.js), the wub a pulse driven before a
//  resonant lowpass that does the talking, the boing a triangle whose
//  pitch knocks down into each note.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, lineAt, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, talkingBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `riff` names the call and answer for each
// 16 bars (see RIFFS), `hook` plays the trumpets' tune in those 16 bars,
// `stabs` the brass hits on the turnaround, and `stops` cuts the band for
// the spring at the end of every eight.
export const info = {
  title: "Spring Loaded",
  description:
    "Jump-up drum & bass in G minor: a talking wub calls, a knocking boing answers, punchy claps and a woodblock keep them bouncing, and the brass grows into a tune.",
  style: "Jump-up drum & bass", // a short label for the song list
  bpm: 175,
  tags: ["playful", "bass-heavy", "dance", "groovy", "opus-5-5"],
  length: 168, // bars: 168 × 240 / 175 ≈ 3:50
  sections: [
    { name: "Wind-Up", start: 0, type: "intro" },
    { name: "Coil", start: 16, type: "build" },
    { name: "Spring Loaded", start: 24, type: "drop", halves: [{ riff: "A" }, { riff: "A", stabs: true }] },
    { name: "Recoil", start: 56, type: "breakdown" },
    { name: "Coil Again", start: 72, type: "build" },
    { name: "Bounce", start: 80, type: "drop", stops: true, halves: [{ riff: "B" }, { riff: "B", stabs: true }] },
    { name: "Tangle", start: 112, type: "bridge" },
    { name: "Sprung", start: 120, type: "drop", halves: [{ riff: "A", hook: true }, { riff: "B", stabs: true }] },
    { name: "Unwind", start: 152, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -11, snare: -7, clap: -19, snareBody: -16, snap: -27, ghost: -10, hats: -20, ride: -22, wood: -19, crash: -21, sub: -14, wub: -14, boing: -12, trumpet: -9, trombone: -12, riser: -31 };

// ── Harmony ──────────────────────────────────────────────────
// root: the sub's note (MIDI, G1 to F♯2); low: the trombones; high: the trumpets.
const CHORDS = {
  Gm: { root: 31, low: [43, 50], high: [62, 67, 70] }, // G minor: G D | D G B♭
  Eb: { root: 39, low: [46, 51], high: [63, 67, 70] }, // E♭: B♭ E♭ | E♭ G B♭
  F: { root: 41, low: [48, 53], high: [65, 69, 72] }, // F: C F | F A C
  D: { root: 38, low: [45, 50], high: [62, 66, 69] }, // D: A D | D F♯ A, which leans back to G minor
};
// One chord per bar, eight bars a turn, everywhere
const TURN = ["Gm", "Gm", "Gm", "Gm", "Eb", "Eb", "F", "D"];
// The bars of the turn where a chord starts, and how many bars it lasts
const HOLDS = { 0: 4, 4: 2, 6: 1, 7: 1 };
const chordAt = (bar) => CHORDS[TURN[bar % 8]];

// ── The basses ───────────────────────────────────────────────
// One note per 16th: "-" holds, "." rests, ">Bb1" slides the sounding note
// there. Written in the sub's octave; the wub and the boing play an octave
// up, and the sub folds every note into G1–F♯2 and plays under both.
// A wub note's shape (after the colon) is what its filter does:
//   y  "yoi": closed, opens, closes again     d  opens at once and falls
//   w  wobbles in eighths   t  in triplets    x  in sixteenths
//   (none) a pluck: opens at once and settles
// A boing note knocks down into its pitch; with :s it goes off like a spring.
const RIFFS = {
  // A: the call on the odd bars, the answer on the even ones
  A: {
    wub: `
  G1:y - -  -  -  -  .  .  G1 -  .  .  Bb1 - G1:d -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G1:y - -  -  -  -  .  .  G1 -  .  .  D2 -  C2:d -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  Eb2:y - - -  -  -  .  .  Eb2 - .  .  G1 -  Bb1:d -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  F1:y - -  -  -  -  .  .  F1 -  .  .  A1 -  C2:d -
  D2:w - -  -  -  -  -  -  D2:t - -  -  -  -  -  .`,
    boing: `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G2 -  .  G1 -  .  Bb1 - .  .  G1 -  .  D2 -  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G2 -  .  F2 -  .  D2 -  .  C2 -  .  Bb1 - A1 -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  Eb2 - .  Bb1 - .  G1 -  .  .  Bb1 - .  Eb2 - .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .`,
  },
  // B: a busier call that slides, an answer that climbs, and the spring in the stop
  B: {
    wub: `
  G1:y - -  >Bb1 - - .  .  G1 -  G1 -  .  .  Bb1:d -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G1:y - -  >D2 -  -  .  .  C2 -  Bb1 - .  .  G1:d -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  Eb2:w - - -  -  -  -  -  .  .  Eb2 - D2 -  Bb1 -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  F1:y - -  >A1 -  -  .  .  C2 -  A1 -  F1 -  A1 -
  D2:t - -  -  -  -  -  .  .  .  .  .  .  .  .  .`,
    boing: `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  G2 -  G2 -  .  .  Bb1 - .  C2 -  .  Db2 - D2 -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  D2 -  .  C2 -  .  Bb1 - .  A1 -  G1 -  G2:s - -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  Eb2 - Eb2 - .  G2 -  .  F2 -  .  Eb2 - .  D2 -
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  G2:s - -  -  -  -  .  .`,
  },
};
// Coil: the wub holds D and winds up, one note a bar, wobbling faster
const COIL = `
  D2:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:t - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:t - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:x - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:x - -  -  -  -  -  -  -  -  -  -  .  .  .  .`;
// Tangle: long wobbles, two bars a note, and a slide home
const TANGLE = `
  G1:w - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  G1:t - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  >Bb1 - - -
  Eb2:w - - -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -  -
  D2:x - -  -  -  -  -  -  -  -  -  -  -  -  -  -
  -  -  -  -  -  -  -  -  -  -  -  -  .  .  .  .`;

// ── The trumpets' tune ───────────────────────────────────────
// Eight bars over the turn, bouncing a dotted eighth at a time
const HOOK = `
  D5 -  -  Bb4 - -  G4 -  -  -  A4 -  Bb4 - C5 -
  D5 -  -  -  -  -  C5 -  Bb4 - -  -  A4 -  -  -
  D5 -  -  Bb4 - -  G4 -  -  -  A4 -  Bb4 - D5 -
  G5 -  -  -  -  -  F5 -  D5 -  -  -  .  .  .  .
  Eb5 - -  D5 -  -  Bb4 - -  -  G4 -  -  -  Bb4 -
  C5 -  -  -  -  -  Bb4 - G4 -  -  -  .  .  .  .
  A4 -  -  C5 -  -  F5 -  -  -  Eb5 - D5 -  C5 -
  D5 -  -  -  -  -  F#4 - -  -  A4 -  C5 -  -  -`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two-step, with the hats
// on the off-beats for the bounce.
const KICK = ["X... .... ..X. ....", "X... .... ..X. ....", "X... .... ..X. ....", "X... ..x. ..X. ...."];
const SNARE = ".... X... .... X...";
const GHOSTS = [".... .... .... ....", ".... ...o .... ..o.", ".... .... .... ....", ".... ...o .o.. ..o."];
const HATS = ["o.x. o.x. o.x. o.x.", "o.x. o.x. o.x. o.xo"];
const RIDE = "x... x... x... x...";
const WOOD = ["x..x ..x. ..x. x...", "x..x ..x. ..xx .x.."]; // the woodblock, high and low by turns (see wood())
const STABS = "x..x ..x. .... ....";
// The last bar of every eight: a snare and clap run into the next phrase
const FILL = { kick: "X... .... x... ....", snare: ".... X... .oxo xoxX" };
// Half-time, for Recoil
const HALF = { kick: "X... .... .... ..x.", snare: ".... .... X... ...." };

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The drums come in muffled and open up
const DRUM_CUTOFF = automation(
  [[0, 900], [8, 1100], [14, 2500], [15.75, 6000], [16, 18000], [56, 18000], [56, 1400], [64, 1400], [71.75, 5000], [72, 18000]],
  { exponential: true },
);
// Where the wub's filter rests; its notes' shapes move around it
const WUB_CUTOFF = automation(
  [[8, 260], [16, 260], [23.75, 900], [24, 520], [56, 520], [72, 300], [79.75, 900], [80, 560], [112, 560], [120, 540], [152, 540], [160, 260]],
  { exponential: true },
);
// The brass sits back a little in Recoil, where it holds the chords
const BRASS_LEVEL = automation([[0, 1], [56, 1], [56, 0.8], [72, 0.8], [72, 1]]);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[21, 20], [23.75, 280], [24, 20], [77, 20], [79.75, 280], [80, 20], [117, 20], [119.75, 220], [120, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.3], [164, 1.3], [168, 0.26]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "trumpet", "trombone"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──┐
  //   sub, wub, boing ─→ bassBus (ducks under kick, snare) ┤
  //   trumpets, trombones ─→ brassBus (a little) ──────────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo, riser ───────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  const roomIn = add(new Tone.Filter(250, "highpass"));
  const room = add(new Tone.Convolver(roomImpulse(1.8, { bright: 6000, dark: 1300 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter(400, "highpass"));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n", feedback: 0.25, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const brassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);
  const duckBrass = ducker(brassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that drops to G1, the key's root
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 7000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.028,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.19, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("G1", 0.17, time, velocity);
    duckBass(time, 0.32, 0.12);
    duckBrass(time, 0.75, 0.18);
  }

  // Snare: the recorded snare and a clap together, a pitched body under them
  // and a short crack of noise, all kept below 6 kHz
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.16));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(snareTone));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(700, "highpass")), snareTone);
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.015,
      octaves: 1.5,
      envelope: { attack: 0.001, decay: 0.11, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(snareTone),
  );
  const snap = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.001, decay: 0.1, sustain: 0, release: 0.03 },
      volume: VOLUME.snap,
    }),
  );
  snap.chain(add(new Tone.Filter(1500, "highpass")), snareTone);
  function snare(time, velocity = 1, withClap = true) {
    snareKit.play("snare", time, velocity);
    // The clap a hair late, the way two players never quite meet
    if (withClap) clapKit.play("clap", time + 0.004, velocity * 0.9);
    snareBody.triggerAttackRelease("Bb3", 0.1, time, velocity);
    snap.triggerAttackRelease(0.07, time, velocity);
    duckBass(time, 0.62, 0.09);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.05));
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }).connect(kitTone));
  const hatKit = add(kit("drums", { volume: VOLUME.hats }));
  hatKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Panner(0.2)), kitTone);
  const rideKit = add(kit("drums", { volume: VOLUME.ride }));
  rideKit.chain(add(new Tone.Filter(300, "highpass")), add(new Tone.Panner(-0.22)), kitTone);
  const woodKit = add(kit("hand-percussion", { volume: VOLUME.wood }));
  const woodPan = add(new Tone.Panner(-0.3));
  woodKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000 })), woodPan, kitTone);
  woodPan.connect(toEcho(0.15));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", time - length, velocity, { reverse: length });
  // The woodblock, high and low by turns (rate retunes the recording)
  const wood = (time, bar, s, velocity) =>
    woodKit.play("woodblock", time + late(4, bar, s, 41), velocity * (0.8 + 0.2 * hash(bar, s, 42)), { rate: s % 8 < 4 ? 1.12 : 0.94 });

  // The beat. `level` scales everything; options switch parts on and off.
  function drums(time, bar, s, { kicks = true, snares = true, ghosts = true, hats = 1, ride = false, woodblock = false, fill = false, half = false, level = 1 } = {}) {
    const kickGrid = half ? HALF.kick : fill && s >= 8 ? FILL.kick : KICK[bar % 4];
    const snareGrid = half ? HALF.snare : fill && s >= 8 ? FILL.snare : SNARE;
    const k = velocityAt(kickGrid, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(snareGrid, s);
    if (snares && sn) {
      // A roll's soft strokes are the recorded ghost note; its loud ones skip the clap until the last
      if (sn < 0.5) ghostKit.play("ghost", time + late(5, bar, s, 11), sn * level * 1.3);
      else snare(time, sn * level, !(fill && s >= 8) || s === 15);
    }
    if (ghosts && !(fill && s >= 8)) {
      const g = velocityAt(GHOSTS[bar % 4], s);
      if (g) ghostKit.play("ghost", time + late(6, bar, s, 12), g * level * (0.85 + 0.3 * hash(bar, s, 13)));
    }
    const h = velocityAt(HATS[bar % 2], s);
    if (hats > 0 && h) hatKit.play("hat", time + late(4, bar, s, 14), hats * level * h * (0.75 + 0.25 * hash(bar, s, 15)));
    if (ride && velocityAt(RIDE, s)) rideKit.play("ride", time + late(5, bar, s, 16), level * (0.5 + 0.15 * hash(bar, s, 17)));
    const w = velocityAt(WOOD[bar % 2], s);
    if (woodblock && w) wood(time, bar, s, w * level * 0.8);
  }

  // ── The basses ──────────────────────────────────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);

  // The wub: a pulse, driven, then a resonant lowpass that its notes move
  const wub = add(talkingBass({ volume: VOLUME.wub, input: -15, cutoff: 500, q: 5, drive: 0.3, top: 2600, width: 0.3 }));
  wub.out.connect(bassBus);

  // The boing: a triangle with a little drive, whose pitch knocks down into
  // each note. Cut below the sub like the wub. The drive evens out whatever
  // goes into it, so the boing's level is set after it.
  const boing = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.003, decay: 0.22, sustain: 0.45, release: 0.08 },
      volume: -14, // how hard it hits the drive
    }),
  );
  boing.chain(
    add(new Tone.Distortion({ distortion: 0.35, oversample: "4x" })),
    add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -24 })),
    add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })),
    add(new Tone.Volume(VOLUME.boing)),
    bassBus,
  );

  // Who plays a call and who plays an answer: the sub under each, folded into G1–F♯2
  const CALL = [{ synth: sub, pitch: (m) => foldInto(m, 31) }, { synth: wub, pitch: (m) => m + 12 }];
  const ANSWER = [{ synth: sub, pitch: (m) => foldInto(m, 31) }, { synth: boing, pitch: (m) => m + 12 }];
  const voices = (list, withSub) => (withSub ? list : list.slice(1));

  // What the wub's filter does across one note (see the shapes above RIFFS)
  function shapeWub(shape, time, length, base) {
    const param = wub.filter.frequency;
    const open = base * 4;
    const shut = base * 0.6;
    param.cancelAndHoldAtTime(time);
    if (shape === "y") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open, time + length * 0.35);
      param.exponentialRampToValueAtTime(shut * 1.1, time + length);
    } else if (shape === "d") {
      param.linearRampToValueAtTime(open, time + 0.006);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "w" || shape === "t" || shape === "x") {
      const period = { w: 2, t: 4 / 3, x: 1 }[shape] * step;
      param.linearRampToValueAtTime(shut, time + 0.006);
      for (let t = 0; t + period / 2 <= length + 1e-6; t += period) {
        param.exponentialRampToValueAtTime(open, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 2.6, time + 0.006);
      param.setTargetAtTime(base, time + 0.01, 0.05);
    }
  }

  // A boing's pitch: a quick knock down from an octave up, or a spring that
  // overshoots and wobbles back to the note
  function knock(time, spring) {
    const param = boing.detune;
    param.cancelScheduledValues(time);
    if (!spring) {
      param.setValueAtTime(1200, time);
      param.setTargetAtTime(0, time, 0.022);
      return;
    }
    const dt = 0.012;
    param.setValueAtTime(1900, time);
    for (let t = dt; t <= 0.6; t += dt) {
      param.linearRampToValueAtTime(1900 * Math.exp(-t / 0.14) * Math.cos(2 * Math.PI * 11 * t), time + t);
    }
    param.linearRampToValueAtTime(0, time + 0.62);
  }

  // The call and the answer on this 16th of an eight-bar riff
  function riff(time, name, index, { velocity = 1, withSub = true, base } = {}) {
    const lines = RIFFS[name];
    const call = bassAt(lines.wub, index);
    if (call) {
      playBass(voices(CALL, withSub), call, time, step, { velocity });
      shapeWub(call.shape, time, call.length * step, base);
    }
    const answer = bassAt(lines.boing, index);
    if (answer) {
      playBass(voices(ANSWER, withSub), answer, time, step, { velocity, gap: 0.02 });
      knock(time, answer.shape === "s");
    }
  }
  // A line for the wub alone (Coil, Tangle), with the sub under it
  function wubLine(time, line, index, base, velocity = 1) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(CALL, event, time, step, { velocity });
    shapeWub(event.shape, time, event.length * step, base);
  }
  // A single boing (with the sub, unless told otherwise)
  function boingNote(time, midi, length, { spring = false, velocity = 1, withSub = true } = {}) {
    playBass(voices(ANSWER, withSub), { midi, length, slides: [] }, time, step, { velocity, gap: 0.02 });
    knock(time, spring);
  }

  // ── Brass ───────────────────────────────────────────────────
  const brassTone = add(new Tone.Filter({ type: "lowpass", frequency: 4200, rolloff: -12 }));
  const brassLevel = add(new Tone.Gain(1));
  brassTone.chain(brassLevel, brassBus);
  brassLevel.connect(toRoom(0.3));
  brassLevel.connect(toEcho(0.08));
  const trumpet = add(sampler("trumpet", { attack: 0.005, release: 0.2, volume: VOLUME.trumpet }).connect(brassTone));
  const trombone = add(sampler("trombone", { attack: 0.02, release: 0.3, volume: VOLUME.trombone }).connect(brassTone));
  // A short hit: trombones low, trumpets on the chord above
  function stab(time, bar, s, chord, velocity = 0.75) {
    const at = time + late(6, bar, s, 43);
    trombone.triggerAttackRelease(chord.low.map(hz), steps(1.6), at, velocity);
    trumpet.triggerAttackRelease(chord.high.map(hz), steps(1.4), at + 0.003, velocity * 0.8);
  }
  // A held chord on the trombones (Recoil, the last hit)
  function brassHold(time, chord, bars, velocity = 0.55) {
    const notes = [...chord.low, chord.high[0]];
    trombone.triggerAttackRelease(notes.map(hz), steps(bars * 16) - 0.08, time + late(8, chord.root, bars, 44), velocity);
  }
  // The tune, on trumpets (doubled an octave down by the trombones in Sprung)
  function hook(time, index, { velocity = 0.75, double = false } = {}) {
    const n = lineAt(HOOK, index);
    if (!n) return;
    const m = Tone.Frequency(n.note).toMidi();
    const v = velocity * (0.92 + 0.16 * hash(index, m, 45));
    const at = time + late(9, index, m, 46);
    trumpet.triggerAttackRelease(hz(m), steps(n.length) * 0.92, at, v);
    if (double) trombone.triggerAttackRelease(hz(m - 12), steps(n.length) * 0.92, at + 0.004, v * 0.75);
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
  // Each gets { time, bar, step, section, progress, base }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it, and base
  // is where the wub's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // a build's riser is sounding (reset whenever the song is rebuilt)

  // Wind-Up: woodblock and claps, the boing's answers alone, then the beat and the call
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) stab(time, bar, s, chordAt(sb), 0.7);
    if (sb < 8) {
      drums(time, bar, s, { kicks: false, ghosts: false, hats: 0.7, woodblock: true, level: 0.85 });
      // The answers, without the sub yet
      const answer = bassAt(RIFFS.A.boing, (sb % 8) * 16 + s);
      if (sb >= 1 && answer) boingNote(time, answer.midi, answer.length, { velocity: 0.75, withSub: false });
    } else {
      drums(time, bar, s, { woodblock: sb < 12, fill: sb === 15, level: 0.95 });
      riff(time, "A", (sb % 8) * 16 + s, { velocity: 0.85, base });
    }
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Coil: the wub winds up on D under a snare roll
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    // The breath before the drop: the last beat is silent but for the swell
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.6);
      if (s >= 12) {
        if (s === 12) {
          riser.triggerRelease(time);
          riserOn = false;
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

    wubLine(time, COIL, sb * 16 + s, base, 0.8 + 0.2 * progress);
    if (s === 0 && sb % 2 === 0) brassHold(time, CHORDS.D, sb === 6 ? 1.75 : 2, 0.4 + 0.3 * progress);

    // The beat for four bars; then the kick on the beat under the roll
    if (sb < 4) drums(time, bar, s, { ghosts: false, level: 0.9 });
    else if (s % 4 === 0) kick(time, 0.75 + 0.15 * progress);
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.35 + 0.5 * progress, every > 1);
    if (sb >= 4 && s % 2 === 0) hatKit.play("hat", time + late(4, bar, s, 14), 0.4 + 0.3 * progress);
  }

  // Spring Loaded, Bounce and Sprung (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const hb = sb % 8;
    const index = hb * 16 + s;
    const part = section.halves[Math.floor(sb / 16) % section.halves.length];
    const nextType = info.sections[section.index + 1]?.type;
    // Into Recoil and Tangle the drums and bass stop half a bar early
    const leaving = isLastBar(section) && (nextType === "breakdown" || nextType === "bridge") && s >= 8;
    // Bounce stops at the end of every eight for the spring (not where it leaves)
    const stopped = section.stops && hb === 7 && s >= 8 && !isLastBar(section);

    if (s === 0 && sb === 0) {
      crash(time, 0.75);
      // The drop lands on a spring
      boingNote(time, 31, 4, { spring: true, withSub: false });
    } else if (s === 0 && hb === 0) crash(time, 0.5);

    if (leaving) {
      if (s === 8) swellInto(time + steps(8), steps(8), 0.5);
      return;
    }
    if (stopped) {
      // Just the spring (it's in the riff) and a snare and clap to come back in
      riff(time, part.riff, index, { base });
      if (s === 14) snare(time, 0.6, false);
      if (s === 15) snare(time, 0.9);
      return;
    }
    drums(time, bar, s, { fill: hb === 7 && !section.stops, ghosts: true });
    riff(time, part.riff, index, { base });
    if (part.hook) hook(time, index, { double: true });
    if (part.stabs && hb === 7 && velocityAt(STABS, s)) stab(time, bar, s, chordAt(hb), 0.7);
  }

  // Recoil: half-time. The trumpets' tune over held trombones, the boing soft below.
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    const chord = chordAt(sb);
    if (sb === 0 && s === 0) crash(time, 0.45);
    // Each chord held on the trombones and the sub, with a soft boing on its root
    const held = HOLDS[sb % 8];
    if (s === 0 && held) {
      brassHold(time, chord, held, 0.5);
      playBass(voices(ANSWER, true).slice(0, 1), { midi: chord.root, length: held * 16, slides: [] }, time, step, { velocity: 0.65, gap: 0.05 });
      boingNote(time, chord.root, 2, { velocity: 0.55, withSub: false });
    }
    hook(time, (sb % 8) * 16 + s, { velocity: sb < 8 ? 0.68 : 0.76 });
    if (sb < 8) drums(time, bar, s, { kicks: false, snares: false, ghosts: false, hats: 0.6, woodblock: true, level: 0.8 });
    else drums(time, bar, s, { half: true, hats: 0.8, woodblock: sb < 12, level: 0.9 });
    if (isLastBar(section) && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Tangle: the wub wobbles alone under the drums and the brass hits
  function bridge({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    // The breath before the last drop
    if (isLastBar(section)) {
      if (s === 0) swellInto(time + steps(16), steps(16), 0.55);
      if (s >= 12) return;
    }
    if (sb === 0 && s === 0) crash(time, 0.5);
    wubLine(time, TANGLE, sb * 16 + s, base);
    drums(time, bar, s, { ride: true, ghosts: true, fill: sb === 6, level: 0.95 });
    if (s === 0 && sb % 2 === 0) stab(time, bar, s, CHORDS[["Gm", "Gm", "Eb", "D"][sb >> 1]], 0.7);
    if (sb === 6 && s > 0 && velocityAt(STABS, s)) stab(time, bar, s, CHORDS.D, 0.72);
  }

  // Unwind: the call closes up, the drums thin out, one last spring
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 12) {
      if (sb > 12 || s !== 0) return;
      // The last hit: a spring, the brass on G minor, left to ring
      crash(time, 0.55);
      kick(time, 0.85);
      boingNote(time, 31, 32, { spring: true, velocity: 0.9 });
      brassHold(time, CHORDS.Gm, 3, 0.55);
      trumpet.triggerAttackRelease(CHORDS.Gm.high.map(hz), steps(30), time + 0.004, 0.55);
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    drums(time, bar, s, { woodblock: sb >= 8, ghosts: sb < 8, fill: sb === 7, level: 1 - Math.max(0, sb - 8) * 0.04 });
    if (sb < 8) riff(time, "A", sb * 16 + s, { base, velocity: 0.95 });
  }

  const PLAY = { intro, build, drop, breakdown, bridge, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [BRASS_LEVEL, brassLevel.gain],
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
      if (first) wub.filter.frequency.setValueAtTime(WUB_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: WUB_CUTOFF(position) });
    }),
  );

  return dispose;
}
