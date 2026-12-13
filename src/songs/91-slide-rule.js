// ─────────────────────────────────────────────────────────────
//  Slide Rule: UK drill in C♯ minor, 142 bpm, for drums and bass alone.
//
//  A slide rule works by sliding one scale against another, and so does
//  this: the bass is a long 808 that seldom stays on the note it starts
//  on. It slides up a fifth, falls a fourth, drops an octave, some of the
//  slides quick and some taking a whole beat or half a bar. Around it are
//  drill's drums at half speed: a snare on the third beat with a late
//  clap answering in every second bar, hats grouped 3+3+2 that stutter
//  into rolls, kicks landing with the 808's notes, and rims, congas and
//  claves crossing the beat. About 3:50 (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Cursor           hats, rim and congas, muffled, and the 808's upper layer alone; the kick at 8, snare and sub at 12
//    16  First Slide      the first line: C♯, a slide up to E, a fall to G♯, the slow slide up a fifth
//    32  Carry the One    the build: the 808 takes three bars to slide up a fifth while the hats and snare roll
//    40  Root and Fifth   the first line again with congas and claves
//    56  Log Scale        a lower line from E with a second groove; a fifth up that takes half a bar
//    72  Hairline         drums alone for eight bars; then the 808 alone, one slow slide after another
//    88  Carry Again      the build again
//    96  Octave           a third line and groove: E slides up a whole octave, and down again
//    112 Full Scale       the first and third lines, eight bars each, everything playing
//    128 Remainder        the kit thins out; one last hit, and the 808 slides down a fifth as it fades
//
//  Harmony is the 808's own, in C♯ minor: the lines sit on C♯ and reach
//  E, F♯, G♯, A and B; the slides join roots to fifths (C♯–G♯, F♯–C♯,
//  E–B, A–E, G♯–D♯) and E to its octave.
//
//  The drums are recordings (a kit and hand percussion), with a synth
//  body under the recorded kick. The 808 is a synth built here, in two
//  layers that slide together: a clean sine sub (E1–E2) held at one
//  level, and an octave above it a driven triangle wave, thinned below
//  170 Hz, that fades as the note goes on: the part of the 808 that small
//  speakers can play.
//  The kick ducks both.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { bassAt, ducker, hash, hz, late, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `riffs` names the 808's line for each 8 bars
// (see RIFFS; each line brings its own groove), and the rest switch parts
// of the kit on.
export const info = {
  title: "Slide Rule",
  description:
    "UK drill in C♯ minor for drums and one bass: a long 808 that slides up fifths and down octaves, some slides taking half a bar, under a half-time snare, hats that stutter into rolls, and rims, congas and claves across the beat.",
  style: "UK drill", // a short label for the song list
  bpm: 142,
  tags: ["dark", "night", "bass-heavy", "rhythm-section", "half-time", "fable-5-2"],
  length: 138, // bars: 138 × 240 / 142 ≈ 3:53
  sections: [
    { name: "Cursor", start: 0, type: "intro" },
    { name: "First Slide", start: 16, type: "drop", riffs: ["A"], quiet: true },
    { name: "Carry the One", start: 32, type: "build" },
    { name: "Root and Fifth", start: 40, type: "drop", riffs: ["A"], perc: true, claves: true },
    { name: "Log Scale", start: 56, type: "drop", riffs: ["B"], perc: true },
    { name: "Hairline", start: 72, type: "breakdown" },
    { name: "Carry Again", start: 88, type: "build" },
    { name: "Octave", start: 96, type: "drop", riffs: ["C"], perc: true },
    { name: "Full Scale", start: 112, type: "drop", riffs: ["A", "C"], perc: true, claves: true },
    { name: "Remainder", start: 128, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -1.5, kickBody: -9, snare: -5.5, clap: -15, hats: -8.5, rim: -7, perc: 0, claves: -9.5, toms: -2, crash: -19, sub: -12.5, knock: -4 };

// ── The 808's lines ──────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">E2" slides the
// sounding note there. Written where the sub sounds (it must stay between
// E1 and E2, 41 to 82 Hz); the upper layer plays an octave above.
// A letter after a note's colon says how long its slides take:
//   (none) quick, under a 16th     m  two 16ths
//   s  a beat                      l  half a bar
// Each line has a groove of its own (see GROOVES): the kicks land where the
// notes start.
const RIFFS = {
  // A: the rule. C♯ held, struck again and slid up to E; a fall of a fourth
  // to G♯; in the fourth bar A slides slowly up a fifth and drops an octave
  A: {
    groove: "one",
    line: `
    C#2 -  -  -  -  -  .  C#2 -  -  >E2 -  .  .  .  .
    C#2 -  -  C#2 - -  -  -  -  -  >G#1 - -  -  .  .
    C#2 -  -  -  -  -  .  C#2 -  -  >E2 -  .  .  .  .
    A1:s - -  -  >E2 - -  -  -  -  >E1 -  -  -  -  .
    C#2 -  -  -  -  -  .  C#2 -  -  >E2 -  .  .  .  .
    C#2 -  -  C#2 - -  -  -  -  -  >G#1 - -  -  .  .
    F#1:s - - -  -  -  >C#2 - - -  -  -  .  .  B1 -
    G#1 -  -  -  -  -  .  G#1 -  -  >D#2 - -  .  .  .`,
  },
  // B: Log Scale. Lower, from E: a fifth up to B in every other bar, A up
  // to E and back through C♯, and a G♯ that takes half a bar to reach D♯
  B: {
    groove: "two",
    line: `
    E1:m -  -  -  -  -  -  -  >B1 - -  -  .  .  E1 -
    A1 -  -  -  .  .  A1 -  -  -  >E2 - >C#2 - .  .
    E1:m -  -  -  -  -  -  -  >B1 - -  -  .  .  E1 -
    F#1:s - - -  -  -  >C#2 - - -  -  -  >F#1 - - .
    E1:m -  -  -  -  -  -  -  >B1 - -  -  .  .  E1 -
    A1 -  -  -  .  .  A1 -  -  -  >E2 - >C#2 - .  .
    G#1:l - - -  >D#2 - - -  -  -  -  -  -  -  .  .
    G#1 -  -  -  .  .  G#1 -  >D#2 - >G#1 - - .  .  .`,
  },
  // C: Octave. Two short C♯s, then E slides up a whole octave; B falls a
  // fifth; in the fourth bar the high E comes all the way back down
  C: {
    groove: "three",
    line: `
    C#2 -  -  .  C#2 -  .  E1:m - -  >E2 - -  -  .  .
    C#2 -  -  .  C#2 -  .  B1 -  -  >E1 -  -  .  G#1 -
    C#2 -  -  .  C#2 -  .  E1:m - -  >E2 - -  -  .  .
    E2:s -  -  -  >E1 - -  -  -  .  A1 -  >B1 - .  .
    C#2 -  -  .  C#2 -  .  E1:m - -  >E2 - -  -  .  .
    C#2 -  -  .  C#2 -  .  B1 -  -  >E1 -  -  .  G#1 -
    A1:m -  -  -  >E2 - -  .  F#1:m - - - >C#2 - - .
    G#1 -  -  .  G#1 -  .  G#1:m - - >D#2 - - .  .  .`,
  },
};
// Hairline's second half: the 808 alone. Every note is a slide, most of
// them slow; the last climbs into a breath
const ALONE = `
  C#2:l - - -  -  -  -  -  >F#1 - - -  -  -  -  -
  -  -  -  -  -  -  -  -  >C#2 - - -  -  -  .  .
  E1:l - -  -  -  -  -  -  >E2 - -  -  -  -  -  -
  -  -  -  -  >B1 - -  -  -  -  -  -  .  .  .  .
  A1:s - -  -  >E2 - -  -  -  -  -  -  >C#2 - - -
  G#1:s - - -  >D#2 - - -  -  -  -  -  >G#1 - - -
  F#1:l - - -  -  -  -  -  >C#2 - - -  -  -  -  -
  -  -  -  -  >E2 - -  -  -  -  -  -  .  .  .  .`;
// How long a note's slides take, in 16ths (see above); without a letter, 0.09 s
const SLIDE_STEPS = { m: 2, s: 4, l: 8 };
// Where the 808's upper layer is thinned out, in Hz
const KNOCK_SPLIT = 170;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each.
// Hats: the hits fall 3+3+2 across each half bar; r is a stutter of two
// 32nds, R a roll of three in the space of one 16th.
// The snare is on the third beat of every bar (SNARE); `answer` is the late
// clap in the second bar.
// Congas: o an open tone, u the same tuned up a minor third, S a slap (the
// high conga).
const SNARE = ".... .... X... ....";
const GROOVES = {
  one: {
    kick: ["X... ...x ..x. ....", "X..x .... ..x. .x.."],
    hats: ["x..x ..x. x..x ..r.", "x..x ..x. x..R ..x."],
    answer: [".... .... .... ....", ".... .... .... ..x."],
    rim: [".x.. .... .... .x..", ".... .x.. .... ...."],
    perc: ["..o. .S.. ...o ..S.", "..o. .S.. .u.o ...."],
    claves: [".... .... ..x. ....", "...x .... .... .x.."],
  },
  two: {
    kick: ["X... .... ..x. ..x.", "X... ..x. ...x ...."],
    hats: ["x..x ..x. x..x ..x.", "x.rx ..x. x..x .Rx."],
    answer: [".... .... .... ....", ".... .... .... x..."],
    rim: ["...x .... .x.. ....", "...x .... .... .x.x"],
    perc: [".... S..o .... .S..", ".o.. S... ..o. .S.."],
    claves: ["..x. .... .... x...", "..x. .... ..x. ...."],
  },
  three: {
    kick: ["X... x..x .... ....", "X... x..x ..x. ..x."],
    hats: ["x..x ..r. x..x ..x.", "x..x ..x. R..x ..rr"],
    answer: [".... .... .... ....", ".... .... .... .x.."],
    rim: [".x.. .... ...x ....", ".x.. .... .... x..."],
    perc: ["..o. ..S. .o.. ..S.", "..o. ..S. .u.o .S.."],
    claves: [".... ..x. .... ..x.", ".... ..x. ...x ...."],
  },
};
const PERC_HITS = { o: ["conga", 164.81 / 163, 0.65], u: ["conga", 207.65 / 163, 0.6], S: ["congaHigh", 220 / 215, 0.7] };
// Toms: l and m the low tom on F♯2 and A2; t, h and H the high tom on A2, C♯3 and E3
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOM_HITS = { l: ["tomLow", 92.5 / 89.6, 0.8], m: ["tomLow", 110 / 89.6, 0.75], t: ["tom", 110 / 108, 0.75], h: ["tom", 138.59 / 108, 0.7], H: ["tom", 164.81 / 108, 0.7] };
// The last bar of every eight: the hats roll through the second half, the
// snare gets two late answers and the toms come down
const FILL = { hats: "x..x ..r. x.rR .rRr", snare: ".... .... X... ..xx", toms: ".... .... ..H. t.l." };
// The builds' last bar: the toms climb
const CLIMB = ["l", "m", "t", "t", "h", "H"];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit starts muffled and opens up
const DRUM_CUTOFF = automation(
  [[0, 2200], [8, 3200], [14, 6000], [15.75, 9000], [16, 16000]],
  { exponential: true },
);
// The lowpass on the 808's upper layer: nearly shut in the intro, opening
// through each build, darker for Hairline
const KNOCK_CUTOFF = automation(
  [
    [0, 380], [8, 450], [16, 1300], [32, 1300], [39.75, 2200], [40, 1800], [72, 1800], [80, 900], [88, 1300],
    [95.75, 2200], [96, 1900], [128, 1900], [136, 450],
  ],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 220], [40, 20], [93, 20], [95.75, 220], [96, 20]],
  { exponential: true },
);
// The passage for drums alone is turned up: a kit without its bass would
// sound small after a drop (it moves over the last beat of the fills either side)
const DRUM_LEVEL = automation([[0, 1], [71.75, 1], [72, 1.15], [79.75, 1.15], [80, 1]]);
// The last note fades as it slides (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.08], [136.5, 1.08], [138, 0.15]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ─────────┐
  //   the 808 (sub and knock) ─→ bassBus (ducks under every kick) ┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ─────────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A dark room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.8, { bright: 4500, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.36, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2500, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to G♯2:
  // the key's fifth, and above everything the sub plays, so the two don't
  // add up into a peak
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3,
      envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("G#2", 0.13, time, velocity);
    duckBass(time, 0.4, 0.14);
  }

  // Snare: the recorded snare with a clap on top, in the dark room. The
  // answer is the clap and a rimshot without the snare. All under 5 kHz.
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.3));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(160, "highpass")), snareTone);
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), snareTone);
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    clapKit.play("clap", time + 0.004, velocity * 0.8);
    // The 808 dips a little under it: a snare on top of a held note is the mix's highest peak
    duckBass(time, 0.7, 0.08);
  }
  function answer(time, velocity = 1) {
    clapKit.play("clap", time, velocity);
    snareKit.play("rim", time + 0.003, velocity * 0.6);
  }

  // The rest of the kit. The hats are sequenced, rolls and all, and stay on
  // the grid; the rim, congas, claves and toms are a few milliseconds late,
  // a different amount each hit
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 500, 0.15);
  const rimKit = part("drums", VOLUME.rim, 300, -0.3);
  rimKit.connect(toEcho(0.25));
  const percKit = part("hand-percussion", VOLUME.perc, 220, 0.2);
  percKit.connect(toRoom(0.1));
  const clavesKit = part("hand-percussion", VOLUME.claves, 600, -0.4);
  clavesKit.connect(toEcho(0.3));
  const tomKit = part("drums", VOLUME.toms, 220, -0.15);
  tomKit.connect(toRoom(0.12));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.35));
  const crash = (time, velocity = 0.6) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.5) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  // A tom; the loud ones in fills make the 808 dip a little
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (!hit) return;
    tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
    duckBass(time, 0.65, 0.09);
  };
  // One 16th of the hat line: a hit, a stutter of two 32nds, or a roll of
  // three that gets louder
  function hat(symbol, time, bar, s, level) {
    const v = level * (0.6 + 0.2 * hash(bar, s, 15));
    if (symbol === "r") {
      hatKit.play("hat", time, v * 0.8);
      hatKit.play("hat", time + step / 2, v * 0.5);
    } else if (symbol === "R") {
      [0.45, 0.6, 0.8].forEach((accent, i) => hatKit.play("hat", time + (i * step) / 3, v * accent));
    } else {
      const velocity = velocityAt(symbol, 0);
      if (velocity) hatKit.play("hat", time, v * velocity);
    }
  }

  // The beat. `groove` picks the patterns, `level` scales everything, and the
  // options switch parts on and off. `fill` plays the last-bar fill.
  function drums(time, bar, s, { groove = "one", kicks = true, snares = true, hats = 1, rim = true, perc = false, claves = false, fill = false, level = 1 } = {}) {
    const g = GROOVES[groove];
    const b = bar % 2;
    const k = velocityAt(g.kick[b], s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(fill ? FILL.snare : SNARE, s);
    if (snares && sn) snare(time, sn * level);
    if (snares && !fill && velocityAt(g.answer[b], s)) answer(time, 0.85 * level);
    if (hats > 0) hat(symbolAt(fill ? FILL.hats : g.hats[b], s), time, bar, s, hats * level);
    const r = velocityAt(g.rim[b], s);
    if (rim && r && !fill) rimKit.play("rim", time + late(4, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const p = PERC_HITS[symbolAt(g.perc[b], s)];
    if (perc && p && !fill) percKit.play(p[0], time + late(5, bar, s, 21), level * p[2] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: p[1] });
    if (claves && velocityAt(g.claves[b], s)) clavesKit.play("claves", time + late(4, bar, s, 25), level * (0.6 + 0.15 * hash(bar, s, 26)));
    if (fill) tomHit(symbolAt(FILL.toms, s), time, bar, s, level * 0.9);
  }

  // ── The 808: a sine sub and its upper layer ─────────────────
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.09 }));
  sub.connect(bassBus);
  // The upper layer ("knock"): a triangle an octave above the sub, driven
  // for an 808's warmth, darkened, and thinned below 170 Hz so that what it
  // adds is the overtones a small speaker can play, not more bottom. It
  // fades over the note where the sub holds.
  const knock = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.004, decay: 0.9, sustain: 0.4, release: 0.09 },
      volume: -9,
    }),
  );
  const knockTone = add(new Tone.Filter({ type: "lowpass", frequency: 1000, rolloff: -24 }));
  knock.chain(
    add(new Tone.Distortion({ distortion: 0.8, oversample: "4x" })),
    knockTone,
    add(new Tone.Filter({ type: "highpass", frequency: KNOCK_SPLIT, rolloff: -12, Q: 0 })),
    add(new Tone.Volume(VOLUME.knock)),
    bassBus,
  );
  const LAYERS = [
    { synth: sub, up: 0 },
    { synth: knock, up: 12 },
  ];

  // Plays one note of a line on both layers (or the upper one alone), with
  // its slides. Each slide holds the pitch until it starts, then glides
  // (exponentially, so it sounds even) for as long as the note's letter
  // says, or `glide` seconds if given, but never past the next slide or the
  // end of the note.
  function play808(event, time, { velocity = 1, withSub = true, glide } = {}) {
    const length = Math.max(0.05, event.length * step - 0.02);
    const slideTime = glide ?? (SLIDE_STEPS[event.shape] ? SLIDE_STEPS[event.shape] * step : 0.09);
    for (const { synth, up } of withSub ? LAYERS : LAYERS.slice(1)) {
      synth.triggerAttackRelease(hz(event.midi + up), length, time, velocity);
      let from = event.midi;
      event.slides.forEach((slide, i) => {
        const start = time + slide.at * step;
        const until = Math.min(time + length, time + (event.slides[i + 1]?.at ?? event.length) * step);
        const end = Math.max(start + 0.005, Math.min(start + slideTime, until));
        synth.frequency.setValueAtTime(hz(from + up), start);
        synth.frequency.exponentialRampToValueAtTime(hz(slide.midi + up), end);
        from = slide.midi;
      });
    }
  }
  // The note of a line that starts on this 16th
  function note808(time, line, index, options) {
    const event = bassAt(line, index);
    if (event) play808(event, time, options);
  }
  // Lets go of a note still sounding (into a breath)
  function hush(time) {
    sub.triggerRelease(time);
    knock.triggerRelease(time);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Cursor: hats, rim and congas, muffled, and the first line on the 808's
  // upper layer alone, behind its lowpass; the kick at 8; the snare and the
  // sub at 12
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.4);
    drums(time, bar, s, { kicks: sb >= 8, snares: sb >= 12, perc: true, claves: sb >= 4, fill: last, level: 0.8 });
    note808(time, RIFFS.A.line, (sb % 8) * 16 + s, { velocity: 0.6, withSub: sb >= 12 });
  }

  // Carry the One: four bars of the first line, then one note that takes
  // three bars to slide from F♯ up a fifth to C♯ while the kick thins out,
  // the hats and snare roll and the toms climb; then a breath
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.55);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 4) {
      note808(time, RIFFS.A.line, sb * 16 + s, { velocity: 0.9 + 0.1 * progress });
      drums(time, bar, s, { perc: true, level: 0.9 });
      return;
    }
    // F♯1 (46 Hz) for a bar, then 44 sixteenths of slide up to C♯2 (69 Hz)
    if (sb === 4 && s === 0) play808({ midi: 30, length: 60, slides: [{ at: 16, midi: 37 }], shape: null }, time, { velocity: 0.95, glide: steps(44) });
    if (s === 0 && sb < 6) kick(time, 0.9);
    // Hats: the 3+3+2, then every 16th, then stutters
    if (sb === 4) hat(symbolAt(GROOVES.one.hats[0], s), time, bar, s, 0.9);
    else hat(sb === 5 ? "x" : s % 2 === 0 ? "r" : "x", time, bar, s, 0.6 + 0.4 * progress);
    // The snare: on the third beat, then quarters, eighths and sixteenths, louder all the way
    const every = sb < 6 ? 0 : sb < 7 ? 4 : s < 8 ? 2 : 1;
    if (every ? s % every === 0 : s === 8) snare(time, 0.35 + 0.5 * progress);
    // The toms climb through the last bar
    if (last && s % 2 === 0) tomHit(CLIMB[s / 2], time, bar, s, 0.7 + 0.3 * progress);
  }

  // First Slide, Root and Fifth, Log Scale, Octave and Full Scale (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const riff = RIFFS[section.riffs[Math.floor(sb / 8) % section.riffs.length]];
    // In the fourth bar the drums leave the last beat to the 808's slide
    const drumBreak = pb === 3 && s >= 12;

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.35 : sb === 0 ? 0.65 : 0.5);
    // Leaving for Hairline, a swell under the fill
    if (pb === 7 && s === 8 && isLastBar(section) && info.sections[section.index + 1]?.type === "breakdown") swellInto(time + steps(8), steps(8), 0.4);
    if (!drumBreak) {
      drums(time, bar, s, {
        groove: riff.groove,
        perc: section.perc && sb >= 2,
        claves: section.claves && sb >= 4,
        fill: pb === 7,
        level: section.quiet ? 0.92 : 1,
      });
    }
    note808(time, riff.line, pb * 16 + s);
  }

  // Hairline: drums alone for eight bars (the second groove, then the
  // third); then the 808 alone, one slow slide after another, with the rim
  // and claves and, for the last four bars, the hats
  function breakdown({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb < 8) {
      if (sb === 0 && s === 0) crash(time, 0.45);
      drums(time, bar, s, { groove: sb < 4 ? "two" : "three", perc: true, claves: true, fill: sb === 7 });
    } else {
      const last = isLastBar(section);
      if (last && s === 0) swellInto(time + steps(16), steps(16), 0.45);
      if (last && s >= 12) return s === 12 ? hush(time) : undefined;
      drums(time, bar, s, { kicks: false, snares: false, hats: sb >= 12 ? 0.8 : 0, claves: true, level: 0.85 });
      note808(time, ALONE, (sb - 8) * 16 + s, { velocity: 0.8 });
    }
  }

  // Remainder: the first line once more as the kit thins out; then one last
  // hit, and a C♯ that slides down a fifth while it fades
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 8) {
      if (sb > 8 || s !== 0) return;
      crash(time, 0.5);
      kick(time, 0.9);
      play808({ midi: 37, length: 30, slides: [{ at: 4, midi: 30 }], shape: null }, time, { velocity: 0.85, glide: steps(20) });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    const level = 1 - sb * 0.035;
    drums(time, bar, s, { kicks: sb < 6, snares: sb < 7, rim: sb < 4, perc: sb < 2, level, fill: sb === 7 });
    note808(time, RIFFS.A.line, sb * 16 + s, { velocity: 0.95 });
  }

  const PLAY = { intro, build, drop, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [DRUM_LEVEL, drumBus.gain],
    [KNOCK_CUTOFF, knockTone.frequency],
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
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress });
    }),
  );

  return dispose;
}
