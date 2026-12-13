// ─────────────────────────────────────────────────────────────
//  Ladeira: baile funk in A minor, 130 bpm, for drums and bass alone.
//
//  A ladeira is a steep street: the party is at the top and you hear
//  it from the bottom. The beat is the tamborzão, a low drum in the
//  shape of the son clave (16ths 0, 3, 6, 10 and 12) with conga slaps,
//  a cajón, toms and a bell answering in the gaps. The toms and the
//  bell are tuned, so the drums have a tune of their own. The bass is two
//  synths: under the low drum, short hard 808-style booms (a sine that
//  drops onto its note) tuned to the bass line, and over them a gritty
//  square-wave bass playing the riff. Twice in every eight bars the
//  street goes quiet for a beat: once the drums alone (the bass runs on),
//  once everybody, and then it all slams back. About 3:50 (bar numbers
//  count from 0, like info.sections and the automation lanes; the player
//  shows +1):
//
//    0   Foot of the Hill  the low drum through a lowpass, shaker; slaps at 4, bell and the riff (muffled) at 8, sub hits at 12
//    16  Stairway          the build: the riff opens, toms climb the steps, claps roll, the bass slides up an octave on E
//    24  Rooftop           the drop: the tamborzão, riff A, claps
//    40  Alley             a second groove with the low drum's third hit late, the toms carrying the tune, riff B
//    56  Hands Only        drums alone for eight bars (low drum, toms, congas, hand claps), then the bass alone, wobbling
//    72  Stairway Again    the build again
//    80  Block Party       the busiest low drum, riff C with its octave leaps
//    96  Whole Hill        riffs A and C, eight bars each, everything playing
//    112 Downhill          the kit thins out, the riff closes, one last hit
//
//  Harmony is the bass line's own: A minor throughout. Riff A sits on A
//  and visits F and G; riff B starts on D; riff C climbs A, C, D and ends
//  on E, which the builds also hold before each drop.
//
//  The drums are recordings (a kit and hand percussion), with a short
//  synth body under the recorded kick. The basses are synths, from
//  src/lib/bass-music.js: a sine sub folded into E1–E♭2, each hit starting
//  a fourth high and falling onto its note like an 808's boom, and a
//  square wave driven hard before a resonant lowpass, then darkened. The
//  low drum ducks both a little: its body is the sub hit itself.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, talkingBass, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `groove` names the drum patterns (see
// GROOVES), `riffs` the bass line for each 8 bars (see RIFFS), and the rest
// switch parts of the kit on.
export const info = {
  title: "Ladeira",
  description:
    "Baile funk in A minor with nothing but drums and basses: the tamborzão on a low drum with conga slaps, tuned toms and a bell answering in the gaps, short 808-style sub booms locked to it, a gritty square-wave synth bass riff, and breaks where the whole street stops for a beat.",
  style: "Baile funk", // a short label for the song list
  bpm: 130,
  tags: ["playful", "bass-heavy", "global", "rhythm-section", "dance", "fable-5-2"],
  length: 124, // bars: 124 × 240 / 130 ≈ 3:49
  sections: [
    { name: "Foot of the Hill", start: 0, type: "intro" },
    { name: "Stairway", start: 16, type: "build" },
    { name: "Rooftop", start: 24, type: "drop", groove: "one", riffs: ["A"], cajon: true },
    { name: "Alley", start: 40, type: "drop", groove: "two", riffs: ["B"], toms: true, cajon: true, bell: true, quiet: true },
    { name: "Hands Only", start: 56, type: "breakdown" },
    { name: "Stairway Again", start: 72, type: "build" },
    { name: "Block Party", start: 80, type: "drop", groove: "three", riffs: ["C"], toms: true, bell: true },
    { name: "Whole Hill", start: 96, type: "drop", groove: "three", riffs: ["A", "C"], toms: true, cajon: true, bell: true },
    { name: "Downhill", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -11, clap: -17.5, snare: -11.5, hands: -11, shaker: -13, congas: -2.5, toms: -3, cajon: -6, bell: -14, crash: -19, sub: -11, grit: -10.5 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Each riff is two lines. `sub` is the sine's hits, on
// the low drum's 16ths and written in the sub's own octave (E1–E♭2). `grit`
// is the square bass: the same hits as short plucks, and a tune in the gaps;
// it plays an octave above what is written.
// A note's shape (after the colon) is what the grit's filter does:
//   y  "wow": closed, opens, closes again     d  opens at once and falls
//   u  opens slowly across the note           w  wobbles in eighths
//   t  in triplets   x  in sixteenths         (none) a pluck: opens and settles
// The last beat of every eighth bar is empty: the whole band stops there.
const RIFFS = {
  // A: the hill's tune. A, A, C in the clave's shape, a step down to G, and
  // a run of slides up the scale in the fourth bar while the drums are out
  A: {
    sub: `
    A1 -  .  A1 -  .  C2 -  .  .  A1 -  G1 -  .  .
    A1 -  .  A1 -  .  C2 -  .  .  D2 -  C2 -  .  .
    A1 -  .  A1 -  .  C2 -  .  .  A1 -  G1 -  .  .
    A1 -  .  A1 -  .  E1 -  .  .  G1 -  >A1 - -  .
    F1 -  .  F1 -  .  A1 -  .  .  F1 -  E1 -  .  .
    G1 -  .  G1 -  .  B1 -  .  .  G1 -  D2 -  .  .
    A1 -  .  A1 -  .  C2 -  .  .  A1 -  G1 -  .  .
    A1 -  .  A1 -  .  E1 -  .  .  G1 -  .  .  .  .`,
    grit: `
    A1 .  .  A1 .  .  C2 .  E2:d - A1 .  G1 .  A1 C2
    A1 .  .  A1 .  .  C2 .  E2:d - D2 .  C2 .  A1:y -
    A1 .  .  A1 .  .  C2 .  E2:d - A1 .  G1 .  A1 C2
    A1 .  .  A1 .  .  E1 .  G1:u - >A1 - >C2 - >E2 -
    F1 .  .  F1 .  .  A1 .  C2:d - F1 .  E1 .  F1 A1
    G1 .  .  G1 .  .  B1 .  D2:d - G1 .  D2 .  B1:y -
    A1 .  .  A1 .  .  C2 .  E2:d - A1 .  G1 .  A1 C2
    A1 .  .  A1 .  .  E1 .  G1:u - >A1 - .  .  .  .`,
  },
  // B: Alley. It starts on D, its third hit comes a 16th late with the low
  // drum, and each bar ends on a long note that the filter bends
  B: {
    sub: `
    D2 -  -  D2 -  .  .  C2 -  .  A1 -  -  -  .  .
    D2 -  -  D2 -  .  .  C2 -  .  E1 -  >G1 - .  .
    D2 -  -  D2 -  .  .  C2 -  .  A1 -  -  -  .  .
    C2 -  -  C2 -  .  .  B1 -  .  G1 -  >E1 - -  .
    D2 -  -  D2 -  .  .  C2 -  .  A1 -  -  -  .  .
    F1 -  -  F1 -  .  .  G1 -  .  A1 -  >C2 - .  .
    D2 -  -  D2 -  .  .  C2 -  .  A1 -  -  -  .  .
    E1 -  -  E1 -  .  .  G1 -  .  A1 -  .  .  .  .`,
    grit: `
    D2 -  .  D2 .  .  .  C2 .  C2 A1:y - -  -  .  E2
    D2 -  .  D2 .  .  .  C2 .  C2 E2:d - >G2 - .  .
    D2 -  .  D2 .  .  .  C2 .  C2 A1:y - -  -  .  E2
    C2 -  .  C2 .  .  .  B1 .  B1 G1:u - >E1 - >D2 -
    D2 -  .  D2 .  .  .  C2 .  C2 A1:y - -  -  .  E2
    F1 -  .  F1 .  .  .  G1 .  G1 A1:d - >C2 - .  D2
    D2 -  .  D2 .  .  .  C2 .  C2 A1:y - -  -  .  E2
    E1 -  .  E1 .  .  .  G1 B1 G1 A1:d - .  .  .  .`,
  },
  // C: Block Party. The grit leaps an octave between the hits, the line
  // climbs A, C, D and the last bar slides E up a whole octave into the break
  C: {
    sub: `
    A1 -  .  A1 -  .  A1 -  .  .  C2 -  D2 -  .  .
    A1 -  .  A1 -  .  A1 -  .  .  G1 -  E1 -  .  .
    C2 -  .  C2 -  .  C2 -  .  .  D2 -  E1 -  .  .
    D2 -  .  D2 -  .  D2 -  .  .  C2 -  B1 -  >A1 -
    A1 -  .  A1 -  .  A1 -  .  .  C2 -  D2 -  .  .
    A1 -  .  A1 -  .  A1 -  .  .  G1 -  E1 -  .  .
    F1 -  .  F1 -  .  F1 -  .  .  G1 -  G1 -  .  .
    E1 -  .  E1 -  .  E1 -  -  >E2 - -  .  .  .  .`,
    grit: `
    A1 .  A2 A1 .  A2 A1 .  G2:d - C2 .  D2 .  E2 G2
    A1 .  A2 A1 .  A2 A1 .  E2:y - G1 .  E1 .  G1 .
    C2 .  C3 C2 .  C3 C2 .  G2:d - D2 .  E2 .  G2 E2
    D2 .  D3 D2 .  D3 D2 .  A2:y - C2 .  B1 -  >A1 -
    A1 .  A2 A1 .  A2 A1 .  G2:d - C2 .  D2 .  E2 G2
    A1 .  A2 A1 .  A2 A1 .  E2:y - G1 .  E1 .  G1 .
    F1 .  F2 F1 .  F2 F1 .  C2:d - G1 .  G2 .  B1 D2
    E1 .  E2 E1 .  E2 E1:u - -  >E2 - -  .  .  .  .`,
  },
};
// Hands Only's second half: the bass alone, long notes for the filter to
// wobble and slides between them (sub and grit play this one together)
const ALONE = `
  A1:w - -  -  -  -  -  -  -  -  -  -  >C2 - -  -
  A1:x - -  -  -  -  -  -  G1:y - - -  E1:u - - -
  F1:w - -  -  -  -  -  -  -  -  -  -  >A1 - -  -
  G1:t - -  -  -  -  -  -  B1:y - - -  D2:u - - -
  A1:w - -  -  -  -  -  -  -  -  -  -  >E1 - -  -
  F1:x - -  -  -  -  -  -  G1:y - - -  B1:u - - -
  A1:w - -  -  -  -  -  -  C2:t - - -  -  -  -  -
  E1:u - -  -  -  -  -  -  -  -  -  -  .  .  .  .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each where there
// are two. Congas: o an open tone, S a slap (the high conga), l the low conga.
// Toms: l the low tom, m the low tom tuned up a minor third, t the high tom,
// h and H the high tom tuned up a minor third and a fourth. Bell: H as
// recorded, L a fourth lower.
const GROOVES = {
  // The tamborzão: the low drum in the clave's shape, everything else in its gaps
  one: {
    low: ["X..x ..x. ..x. x...", "X..x ..x. ..x. x.x."],
    congas: [".... S..o .S.. ..So", ".o.. S..o .S.o ..S."],
    clap: ".... X... .... X...",
    toms: [".l.. .... .... .t..", ".l.. .... ...h .t.."],
    cajon: ["..o. .x.. x... .o..", "..o. .x.. x..o .o.."],
    bell: ["H.L. .H.. L.H. .L..", "H.L. .H.. L.HH .L.H"],
  },
  // Alley: the third low hit a 16th late, and the toms carry a tune over it
  two: {
    low: ["X..x ...x ..x. x...", "X..x ...x ..x. x..x"],
    congas: [".S.. .o.. .S.. ..o.", ".S.. .o.. .S.o ..oS"],
    clap: ".... X... .... X...",
    toms: ["..l. ..t. l..h ..t.", "..l. ..t. m..h .Ht."],
    cajon: ["..x. .... x..o ....", "..x. .... x..o ..x."],
    bell: ["L... H..L .... H...", "L... H..L ..H. H.L."],
  },
  // Block Party: an extra low hit on the third beat and a clap before the fourth
  three: {
    low: ["X..x ..x. x.x. x...", "X..x ..x. x.x. x.xx"],
    congas: [".... S..o .S.. ..So", ".o.. S..o .S.o ..S."],
    clap: ".... X... .x.. X...",
    toms: [".l.. .t.. ...h .t..", ".l.. .t.. ...H .h.t"],
    cajon: ["..o. .x.. .... .o..", "..o. .x.. ...o .o.."],
    bell: ["H.LH .L.H .LH. L.H.", "H.LH .L.H .LH. L.HH"],
  },
};
// Congas and toms are tuned to the key from what the recordings ring at (congas about
// 137.5, 163 and 215 Hz; the low tom 89.6, the high tom 108): congas on C3, E3 and A3
const CONGA_HITS = { o: ["conga", 0.65, 164.81 / 163], S: ["congaHigh", 0.7, 220 / 215], l: ["congaLow", 0.75, 130.81 / 137.5] };
// Toms: l and m the low tom on E2 and G2; t, h and H the high tom on A2, C3 and D3
const TOM_HITS = { l: ["tomLow", 82.41 / 89.6, 0.8], m: ["tomLow", 98 / 89.6, 0.75], t: ["tom", 110 / 108, 0.75], h: ["tom", 130.81 / 108, 0.7], H: ["tom", 146.83 / 108, 0.7] };
const BELL_RATES = { H: 1, L: 2 ** (-5 / 12) };
const SHAKER = "xogo xogX xogo xoXo";
// Hand claps (several people) for the passage with drums alone
const HANDS = ["..x. ..x. .x.. x...", "..x. ..x. .x.x x.x."];
// The last bar of every eight: the low drum plays its groove's first two
// beats (so it stays with the bass) and leaves the third to the toms, which
// run down the steps; the claps double up, and the fourth beat is left empty
const FILL = { toms: ".... H.h. t.ml ....", clap: ".... x.o. x.ox ...." };
// The builds' stairs: the toms climb a step at a time, every half bar and then every beat
const STAIRS = ["l", "l", "m", "m", "t", "t", "h", "h"];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit is heard from the bottom of the hill at first, and opens up as it climbs
const DRUM_CUTOFF = automation(
  [[0, 600], [8, 1100], [14, 3000], [15.75, 7000], [16, 16000]],
  { exponential: true },
);
// Where the grit's filter rests; its notes' shapes move around it
const BASS_CUTOFF = automation(
  [
    [0, 170], [8, 180], [16, 260], [23.75, 900], [24, 480], [40, 480], [40, 420], [56, 420], [64, 260], [72, 280],
    [79.75, 950], [80, 520], [112, 520], [120, 190],
  ],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[21, 20], [23.75, 240], [24, 20], [77, 20], [79.75, 240], [80, 20]],
  { exponential: true },
);
// The drums are turned up where they play alone: hand drums are all attack
// and would sound small. That is the first eight bars, easing back as the
// riff comes in, and the passage for drums alone after the drops (its
// jumps fall in the silent beats around it)
const DRUM_LEVEL = automation([[0, 1.35], [8, 1.35], [12, 1], [55.75, 1], [56, 1.4], [63.75, 1.4], [64, 1]]);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.04], [122.5, 1.04], [124, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   low drum, clap, kit ─→ drumBus (lowpass in the intro) ──┐
  //   sub, grit ─→ bassBus (dips under every low drum hit) ───┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ─────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A short hard room (a street between walls), and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 280, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.0, { bright: 5000, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2600, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // The low drum: the recorded kick with a short sine under it that falls to
  // E2, the key's fifth. It is short because the sub hit that lands with it
  // is its real body; the basses dip only for the kick's attack.
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.13, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("E2", 0.11, time, velocity);
    duckBass(time, 0.32, 0.12);
  }

  // Clap: the recorded clap with a soft snare under it for body, kept under
  // 5.5 kHz and well below the low drum (a recorded clap is all peak)
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  clapTone.connect(toRoom(0.22));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), clapTone);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(180, "highpass")), clapTone);
  function clap(time, velocity = 1) {
    clapKit.play("clap", time + 0.003, velocity);
    snareKit.play("snare", time, velocity * 0.6);
    // The basses dip a little under it too: a clap on top of a held note is the mix's highest peak
    duckBass(time, 0.7, 0.08);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the low drum and the clap stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.2);
  congaKit.connect(toRoom(0.08));
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  tomKit.connect(toRoom(0.1));
  const cajonKit = part("hand-percussion", VOLUME.cajon, 260, 0.25);
  cajonKit.connect(toEcho(0.1));
  const handsKit = part("hand-percussion", VOLUME.hands, 500, -0.15);
  handsKit.connect(toRoom(0.2));
  // The bell is the kit's ride bell, kept dark; its echo is the only long tail
  const bellKit = part("drums", VOLUME.bell, 700, 0.35);
  bellKit.connect(toEcho(0.12));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };

  // The beat. `groove` picks the patterns, `level` scales everything, and the
  // options switch parts on and off. `fill` plays the last-bar fill from the
  // second beat on.
  function drums(time, bar, s, { groove = "one", low = true, claps = true, shaker = 1, congas = false, toms = false, cajon = false, bell = false, hands = false, fill = false, level = 1 } = {}) {
    const g = GROOVES[groove];
    const filling = fill && s >= 4;
    const k = fill && s >= 8 ? 0 : velocityAt(g.low[bar % 2], s);
    if (low && k) kick(time, k * level);
    const c = velocityAt(filling ? FILL.clap : g.clap, s);
    if (claps && c) clap(time, c * level);
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const conga = CONGA_HITS[symbolAt(g.congas[bar % 2], s)];
    if (congas && conga && !filling) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
    const cj = velocityAt(g.cajon[bar % 2], s);
    if (cajon && cj && !filling) cajonKit.play("cajonSlap", time + late(4, bar, s, 25), level * cj * (0.7 + 0.2 * hash(bar, s, 26)));
    const rate = BELL_RATES[symbolAt(g.bell[bar % 2], s)];
    if (bell && rate) bellKit.play("bell", time + late(4, bar, s, 27), level * (0.5 + 0.15 * hash(bar, s, 28)), { rate });
    const h = velocityAt(HANDS[bar % 2], s);
    if (hands && h) handsKit.play("claps", time + late(6, bar, s, 29), level * h * (0.7 + 0.2 * hash(bar, s, 30)));
    if (filling) {
      // The fill's toms are the loudest thing the kit plays, so the basses make room for each
      if (TOM_HITS[symbolAt(FILL.toms, s)]) duckBass(time, 0.5, 0.09);
      tomHit(symbolAt(FILL.toms, s), time, bar, s, level * 0.9);
    } else if (toms) tomHit(symbolAt(g.toms[bar % 2], s), time, bar, s, level * 0.85);
  }

  // ── The basses: a sine sub and the grit ─────────────────────
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.07 }));
  sub.connect(bassBus);
  // A square wave (a pulse of width 0) driven hard, then a resonant lowpass that its notes move
  const grit = add(talkingBass({ volume: VOLUME.grit, input: -11, cutoff: 480, q: 3.5, drive: 0.6, top: 2200, width: 0 }));
  grit.out.connect(bassBus);
  grit.out.connect(toEcho(0.1));
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 28) }];
  const GRIT_VOICE = [{ synth: grit, pitch: (m) => m + 12 }];

  // What the grit's filter does across one note (see the shapes above RIFFS)
  function shapeTalk(shape, time, length, base) {
    const param = grit.filter.frequency;
    // Never past 1.9 kHz: the resonance sweeping higher sounds like clicks
    const open = Math.min(base * 4.5, 1900);
    const shut = base * 0.55;
    param.cancelAndHoldAtTime(time);
    if (shape === "y") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open, time + length * 0.4);
      param.exponentialRampToValueAtTime(shut * 1.2, time + length);
    } else if (shape === "d") {
      param.linearRampToValueAtTime(open, time + 0.02);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "u") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open * 0.8, time + length);
    } else if (shape === "w" || shape === "t" || shape === "x") {
      const period = { w: 2, t: 4 / 3, x: 1 }[shape] * step;
      param.linearRampToValueAtTime(shut, time + 0.006);
      for (let t = 0; t + period / 2 <= length + 1e-6; t += period) {
        param.exponentialRampToValueAtTime(open * 0.8, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 2.8, time + 0.006);
      param.setTargetAtTime(base, time + 0.01, 0.045);
    }
  }
  // The sub hit of a line that starts on this 16th: a boom, so each hit
  // starts a fourth above its note and drops onto it in a few hundredths
  // of a second (too fast to hear as a pitch, it reads as the drum's skin)
  function subNote(time, line, index, velocity = 1) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(SUB_VOICE, event, time, step, { velocity, gap: 0.02, glide: 0.09 });
    const note = hz(foldInto(event.midi, 28));
    sub.frequency.setValueAtTime(note * 2 ** (5 / 12), time);
    sub.frequency.exponentialRampToValueAtTime(note, time + 0.035);
  }
  // The grit's note of a line that starts on this 16th, and its filter shape
  function gritNote(time, line, index, { base, velocity = 1 } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    playBass(GRIT_VOICE, event, time, step, { velocity, glide: 0.09 });
    shapeTalk(event.shape, time, event.length * step, base);
  }
  // Both basses on one riff
  function riffNote(time, riff, index, { base, velocity = 1, withSub = true } = {}) {
    if (withSub) subNote(time, riff.sub, index, velocity);
    gritNote(time, riff.grit, index, { base, velocity });
  }
  // Lets go of whatever the basses are holding (into a break)
  function hush(time) {
    sub.triggerRelease(time);
    grit.triggerRelease(time);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the grit's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Foot of the Hill: the low drum muffled, shaker; slaps at 4, the bell and
  // the riff behind a closed filter at 8, the sub hits and a tom at 12
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.45);
    // The first break: the fourth beat of the last bar is empty
    if (last && s >= 12) return s === 12 ? hush(time) : undefined;
    drums(time, bar, s, { claps: false, shaker: 0.9, congas: sb >= 4, bell: sb >= 8, toms: sb >= 12, fill: last, level: 0.8 });
    if (sb >= 8) riffNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.75, withSub: sb >= 12 });
  }

  // Stairway: the grit's filter opens, the toms climb, the claps roll, and
  // for the last two bars the low drum stops and the bass slides up an
  // octave on E into a breath
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 6) {
      riffNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.85 + 0.15 * progress });
    } else if (sb === 6 && s === 0) {
      // One long E that climbs an octave (41 to 82 Hz on the sub), the filter opening as it goes
      const event = { midi: 28, length: 28, slides: [{ at: 4, midi: 40 }], shape: "u" };
      playBass([...SUB_VOICE, ...GRIT_VOICE], event, time, step, { velocity: 0.95, gap: 0.03, glide: steps(22) });
      shapeTalk("u", time, steps(28), base);
    }
    drums(time, bar, s, { low: sb < 6, claps: sb < 4, congas: sb < 6, cajon: sb < 4, level: 0.9 });
    // The clap: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) clap(time, 0.35 + 0.55 * progress);
    // The toms climb the steps: a step every half bar from the third bar, every beat for the last two
    if (sb >= 2 && sb < 6 && s % 8 === 4) tomHit(STAIRS[(sb - 2) * 2 + (s > 8 ? 1 : 0)], time, bar, s, 0.6 + 0.3 * progress);
    if (sb >= 6 && s % 2 === 0) tomHit(STAIRS[Math.min(7, (sb - 6) * 4 + Math.floor(s / 4))], time, bar, s, 0.7 + 0.3 * progress);
  }

  // Rooftop, Alley, Block Party and Whole Hill (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const riff = RIFFS[section.riffs[Math.floor(sb / 8) % section.riffs.length]];
    // Twice in every eight bars the street stops for a beat: in the fourth
    // bar the drums alone (the bass runs on), in the eighth everybody
    const drumBreak = pb === 3 && s >= 12;
    const fullBreak = pb === 7 && s >= 12;

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.55);
    if (fullBreak) {
      if (s === 12) hush(time);
      // Leaving for Hands Only, a swell fills the empty beat
      if (s === 12 && isLastBar(section) && info.sections[section.index + 1]?.type === "breakdown") swellInto(time + steps(4), steps(4), 0.45);
      return;
    }
    if (!drumBreak) {
      drums(time, bar, s, {
        groove: section.groove,
        congas: sb >= 2,
        toms: section.toms,
        cajon: section.cajon,
        bell: section.bell && sb >= 4,
        fill: pb === 7,
        level: section.quiet ? 0.92 : 1,
      });
    }
    riffNote(time, riff, index, { base });
  }

  // Hands Only: drums alone for eight bars (the low drum, toms and congas,
  // then hand claps, the cajón and the bell), then the bass alone with a
  // shaker, wobbling, the low drum feeling its way back
  function breakdown({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb < 8) {
      if (sb === 0 && s === 0) crash(time, 0.45);
      // The eighth bar's break, as everywhere
      if (sb === 7 && s >= 12) return;
      drums(time, bar, s, { groove: "two", claps: false, congas: true, toms: true, cajon: sb >= 4, bell: sb >= 4, hands: sb >= 2, fill: sb === 7 });
    } else {
      const last = isLastBar(section);
      if (sb === 8 && s === 0) kick(time, 0.9);
      if (last && s === 0) swellInto(time + steps(16), steps(16), 0.5);
      if (last && s >= 12) return;
      drums(time, bar, s, { low: sb >= 12 && s === 0, claps: false, shaker: 0.8, bell: sb >= 12, level: 0.85 });
      const event = bassAt(ALONE, (sb - 8) * 16 + s);
      if (event) {
        playBass([...SUB_VOICE, ...GRIT_VOICE], event, time, step, { velocity: 0.62, gap: 0.03, glide: 0.2 });
        shapeTalk(event.shape, time, event.length * step, base);
      }
    }
  }

  // Downhill: the riff closing, the kit thinning, one last hit
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 10) {
      if (sb > 10 || s !== 0) return;
      // The last hit: low drum, crash, a low tom and the sub on A, left to ring
      crash(time, 0.55);
      kick(time, 0.9);
      tomHit("l", time, bar, s, 0.9);
      playBass(SUB_VOICE, { midi: 33, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    const pb = sb % 8;
    if (pb === 7 && s >= 12) return s === 12 ? hush(time) : undefined;
    const level = 1 - Math.max(0, sb - 4) * 0.04;
    drums(time, bar, s, { claps: sb < 8, congas: sb < 8, cajon: sb < 4, bell: sb < 6, toms: sb >= 8, fill: pb === 7, level });
    riffNote(time, RIFFS.A, pb * 16 + s, { base, velocity: 0.95, withSub: sb < 8 });
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [DRUM_LEVEL, drumBus.gain],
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
      if (first) grit.filter.frequency.setValueAtTime(BASS_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: BASS_CUTOFF(position) });
    }),
  );

  return dispose;
}
