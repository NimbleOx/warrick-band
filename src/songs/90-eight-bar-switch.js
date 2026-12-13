// ─────────────────────────────────────────────────────────────
//  Eight Bar Switch: grime (the cold "eski" kind) in B minor, 140 bpm,
//  for drums and bass alone.
//
//  Two grooves that don't like each other take turns, eight bars each.
//  The cold side: a clap on the third beat, a kick that skips the next
//  downbeat, rimshots and woodblock ticks through an echo, and the eski
//  bass, a narrow hollow pulse wave with no drive that glides from note to
//  note in angular riffs. The heavy side: a snare on two and four, off-beat
//  hats, ghost notes, a low tom, and a growl in the eski bass's register.
//  A clean sine sub sits under whichever is playing. As the song goes on
//  the turns get shorter (eight bars, four, two) until both sides play
//  at once. About four minutes (bar numbers count from 0, like
//  info.sections and the automation lanes; the player shows +1):
//
//    0   Cold Start       rims, hats and woodblock; the eski riff far away, the kick at 8, the sub at 12
//    16  First Eight      the cold side for eight bars, then the heavy side for eight
//    32  Reload           the build: the riff's first note stutters, the snare rolls, the bass slides up from F♯
//    40  Switch           cold, heavy, cold, heavy: eight bars each, with more of the kit the second time
//    72  Stand-Off        drums alone, the sides trading two bars each; then the basses alone, trading two bars each
//    88  Reload Again     the build again
//    96  Four Bar Switch  two new riffs, and the switch comes every four bars
//    112 Both Corners     every two bars, and for the last eight both kits at once
//    128 Lights Up        the cold side thins out, one last hit
//
//  Harmony is the bass lines' own, in B minor: the riffs sit on B, fall to
//  G and climb back through A (the heavy side also leans on E and F♯).
//
//  The drums are recordings (a kit and hand percussion), with a synth
//  body under the recorded kick. The basses are synths. The eski bass is
//  built here: a pulse wave a fifth of a cycle wide, its width drifting
//  slowly, through a plain lowpass, with portamento so joined notes glide.
//  The growl is the detuned-saw reese from src/lib/bass-music.js, kept
//  low and closed, and the sub is a sine, in E1–E2. The kick ducks all
//  three.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, hash, late, playBass, reeseBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The clashes share one function. `riffs` names the cold side's and the
// heavy side's bass line (see RIFFS) and `every` is how many bars each side
// gets before the switch. `more` brings in the woodblock and the tom, and
// `both` plays both kits at once for the second half of the section.
export const info = {
  title: "Eight Bar Switch",
  description:
    "Grime for drums and basses only, in B minor: a cold groove with a hollow, gliding pulse-wave eski bass and a heavy one with a low growl swap places every eight bars, then every four, then every two, over a clean sub.",
  style: "Grime", // a short label for the song list
  bpm: 140,
  tags: ["dark", "bass-heavy", "rhythm-section", "dance", "half-time", "fable-5-2"],
  length: 138, // bars: 138 × 240 / 140 ≈ 3:57
  sections: [
    { name: "Cold Start", start: 0, type: "intro" },
    { name: "First Eight", start: 16, type: "clash", riffs: ["A", "B"], every: 8, quiet: true },
    { name: "Reload", start: 32, type: "build" },
    { name: "Switch", start: 40, type: "clash", riffs: ["A", "B"], every: 8, more: 16 },
    { name: "Stand-Off", start: 72, type: "breakdown" },
    { name: "Reload Again", start: 88, type: "build" },
    { name: "Four Bar Switch", start: 96, type: "clash", riffs: ["C", "D"], every: 4, more: 0 },
    { name: "Both Corners", start: 112, type: "clash", riffs: ["A", "B"], every: 2, more: 0, both: 8 },
    { name: "Lights Up", start: 128, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3, kickBody: -9.5, clap: -15, snare: -8, rim: -8.5, hats: -8.5, ghost: -10, wood: -8.5, toms: -2, crash: -19, sub: -12, eski: -6.5, growl: -3.5 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Each riff is two lines: `mid` is the eski bass or
// the growl, written where it sounds; `sub` is the sine under it, written in
// its own octave (E1–E2), holding still under most of the slides.
// The cold side's riffs (A and C) are for the eski bass: short notes, wide
// leaps, a glide down from the top of each phrase, and whole beats of air.
// The heavy side's (B and D) are for the growl, and a note's shape (after
// the colon) is what its filter does:
//   y  "wow": closed, opens, closes again     d  opens at once and falls
//   u  opens slowly across the note           w  wobbles in eighths
//   t  in triplets   x  in sixteenths         (none) a pluck: opens and settles
const RIFFS = {
  // A: the cold riff. B, a leap to the fifth that slides back to the third,
  // a two-note pickup; every second bar is mostly air
  A: {
    voice: "eski",
    mid: `
    B2 -  .  .  .  .  F#3 - >D3 - .  .  .  .  A2 B2
    .  .  .  B2 .  .  .  .  D3 -  >C#3 - . .  .  .
    B2 -  .  .  .  .  F#3 - >D3 - .  .  .  .  A2 B2
    .  .  .  G2 .  .  .  .  F#2 - >A2 - -  .  .  .
    B2 -  .  .  .  .  F#3 - >D3 - .  .  .  .  A2 B2
    .  .  .  B2 .  .  .  .  D3 -  >E3 - .  .  .  .
    G2 -  .  .  .  .  D3 -  >B2 - .  .  .  .  F#2 G2
    .  .  .  A2 .  .  .  .  C#3 - >A2 - >F#2 - . .`,
    sub: `
    B1 -  -  .  .  .  F#1 - -  -  .  .  .  .  A1 B1
    .  .  .  B1 -  .  .  .  D2 -  >C#2 - . .  .  .
    B1 -  -  .  .  .  F#1 - -  -  .  .  .  .  A1 B1
    .  .  .  G1 -  .  .  .  F#1 - >A1 - -  .  .  .
    B1 -  -  .  .  .  F#1 - -  -  .  .  .  .  A1 B1
    .  .  .  B1 -  .  .  .  D2 -  >E2 - .  .  .  .
    G1 -  -  .  .  .  D2 -  -  -  .  .  .  .  F#1 G1
    .  .  .  A1 -  .  .  .  C#2 - >A1 - >F#1 - . .`,
  },
  // B: the heavy riff. Long low notes that land with the kick, a "wow"
  // after each snare, and a wobble across the fourth and eighth bars
  B: {
    voice: "growl",
    mid: `
    B2:d - -  .  .  .  B2 .  D3:y - - -  .  .  A2 .
    B2:d - -  .  .  .  B2 .  F#2:u - - - >A2 - .  .
    B2:d - -  .  .  .  B2 .  D3:y - - -  .  .  E3 D3
    G2:w - -  -  -  -  -  -  F#2:w - - - -  -  .  .
    E2:d - -  .  .  .  E2 .  G2:y - - -  .  .  D2 .
    E2:d - -  .  .  .  E2 .  B2:u - - -  >D3 - .  .
    G2:d - -  .  .  .  G2 .  A2:y - - -  .  .  B2 A2
    F#2:w - - -  -  -  -  -  >F#3 - - -  .  .  .  .`,
    sub: `
    B1 -  -  .  .  .  B1 .  D2 -  -  -  .  .  A1 .
    B1 -  -  .  .  .  B1 .  F#1 - -  -  >A1 - .  .
    B1 -  -  .  .  .  B1 .  D2 -  -  -  .  .  E1 D2
    G1 -  -  -  -  -  -  -  F#1 - -  -  -  -  .  .
    E1 -  -  .  .  .  E1 .  G1 -  -  -  .  .  D2 .
    E1 -  -  .  .  .  E1 .  B1 -  -  -  >D2 - .  .
    G1 -  -  .  .  .  G1 .  A1 -  -  -  .  .  B1 A1
    F#1 - -  -  -  -  -  -  -  -  -  -  .  .  .  .`,
  },
  // C: the cold side again, busier: octave leaps and a slide off the
  // seventh in every other bar (played a little softer: it has twice the notes)
  C: {
    voice: "eski",
    level: 0.85,
    mid: `
    B2 .  B3 .  .  B2 .  A3 >F#3 - . .  D3 .  E3 F#3
    .  .  B2 .  .  .  G3 -  >F#3 - - .  .  .  C#3 .
    B2 .  B3 .  .  B2 .  A3 >F#3 - . .  D3 .  E3 F#3
    .  .  E3 -  >D3 - .  .  C#3 - >B2 - -  .  .  .
    G2 .  G3 .  .  G2 .  F#3 >D3 - . .  B2 .  D3 E3
    .  .  G2 .  .  .  E3 -  >D3 - -  .  .  .  A2 .
    A2 .  A3 .  .  A2 .  G3 >E3 -  . .  C#3 . E3 A3
    .  .  F#3 - >E3 - .  .  C#3 - >F#3 - - .  .  .`,
    sub: `
    B1 -  .  .  .  B1 -  .  F#1 - .  .  D2 .  E1 F#1
    .  .  B1 -  .  .  G1 -  >F#1 - - .  .  .  C#2 .
    B1 -  .  .  .  B1 -  .  F#1 - .  .  D2 .  E1 F#1
    .  .  E1 -  -  -  .  .  C#2 - >B1 - -  .  .  .
    G1 -  .  .  .  G1 -  .  D2 -  .  .  B1 .  D2 E2
    .  .  G1 -  .  .  E1 -  -  -  -  .  .  .  A1 .
    A1 -  .  .  .  A1 -  .  E1 -  .  .  C#2 . E1 A1
    .  .  F#1 - -  -  .  .  C#2 - -  -  -  .  .  .`,
  },
  // D: the heavy side again: a wobbling note for most of each bar, a stab,
  // and a "wow" to end it; the last bar slides up an octave
  D: {
    voice: "growl",
    mid: `
    B2:w - -  -  -  -  .  B2 D3:d - .  .  F#2:y - - -
    B2:w - -  -  -  -  .  B2 A2:d - .  .  E2:u - >F#2 -
    G2:t - -  -  -  -  .  G2 B2:d - .  .  D3:y - - -
    F#2:x - - -  -  -  -  -  >A2 - - -  >C#3 - . .
    E2:w - -  -  -  -  .  E2 G2:d - .  .  B2:y - - -
    E2:w - -  -  -  -  .  E2 D3:d - .  .  A2:u - >B2 -
    G2:t - -  -  -  -  .  G2 A2:d - .  .  F#2:y - - -
    F#2:x - - -  -  -  -  -  >F#3 - - -  .  .  .  .`,
    sub: `
    B1 -  -  -  -  -  .  B1 D2 -  .  .  F#1 - -  -
    B1 -  -  -  -  -  .  B1 A1 -  .  .  E1 -  >F#1 -
    G1 -  -  -  -  -  .  G1 B1 -  .  .  D2 -  -  -
    F#1 - -  -  -  -  -  -  >A1 - -  -  >C#2 - . .
    E1 -  -  -  -  -  .  E1 G1 -  .  .  B1 -  -  -
    E1 -  -  -  -  -  .  E1 D2 -  .  .  A1 -  >B1 -
    G1 -  -  -  -  -  .  G1 A1 -  .  .  F#1 - -  -
    F#1 - -  -  -  -  -  -  -  -  -  -  .  .  .  .`,
  },
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost; two bars each.
// The cold side: the clap is alone on the third beat, the second bar has no
// kick on its downbeat (a rimshot stands there instead)
const COLD = {
  kick: ["X... .... ..x. ....", "...x .... ..x. ..x."],
  clap: ".... .... X... ....",
  rim: ["..x. ..o. .... .x..", "x... ..x. .... .o.x"],
  hat: [".... x... .... x.o.", ".... x... ...x ...."],
  // Woodblock ticks: l as recorded, m a minor third up, h a fifth up
  wood: ["h... .... .... ..l.", ".... ..m. .... ...."],
};
// The heavy side: snare on two and four, hats on the off-beats
const HEAVY = {
  kick: ["X... ..x. .... ....", "X... ..x. ..x. ...x"],
  snare: ".... X... .... X...",
  ghost: ["..o. .... .o.. ....", "..o. .... .g.. .o.."],
  hat: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. ..x."],
  // The low tom, l, and m a minor third up
  toms: [".... .... .... .l..", ".... .... .... .lm."],
};
const WOOD_RATES = { l: 1, m: 2 ** (3 / 12), h: 2 ** (7 / 12) };
// Toms: l and m the low tom on F♯2 and A2; t, h and H the high tom on B2, C♯3 and D3
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOM_HITS = { l: ["tomLow", 92.5 / 89.6, 0.8], m: ["tomLow", 110 / 89.6, 0.75], t: ["tom", 123.47 / 108, 0.75], h: ["tom", 138.59 / 108, 0.7], H: ["tom", 146.83 / 108, 0.7] };
// The switch: on the last beat of every eighth bar the kit drops out but for
// three rimshots and a tom
const SWITCH = { rim: ".... .... .... x.xx", toms: ".... .... .... ..l." };
// The builds' last two bars: the toms climb, a step a beat (the last beat is the breath)
const CLIMB = ["l", "l", "m", "m", "t", "h", "H"];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit starts muffled and opens up
const DRUM_CUTOFF = automation(
  [[0, 1400], [8, 2400], [14, 5000], [15.75, 9000], [16, 16000]],
  { exponential: true },
);
// The eski bass's lowpass: far away in the intro, open (but dark) in the clashes
const ESKI_CUTOFF = automation(
  [[0, 380], [8, 520], [16, 1300], [32, 1300], [39.75, 1900], [40, 1500], [128, 1500], [136, 500]],
  { exponential: true },
);
// Where the growl's filter rests; its notes' shapes move around it
const GROWL_CUTOFF = automation(
  [[0, 260], [40, 260], [40, 300], [72, 300], [80, 230], [96, 320], [128, 320], [136, 200]],
  { exponential: true },
);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 240], [40, 20], [93, 20], [95.75, 240], [96, 20]],
  { exponential: true },
);
// The passage for drums alone is turned up: a kit this sparse would sound
// small after the clashes (the jumps fall in the gaps around it)
const DRUM_LEVEL = automation([[0, 1], [71.75, 1], [72, 1.2], [79.75, 1.2], [80, 1]]);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.06], [136.5, 1.06], [138, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, snare, kit ─→ drumBus (lowpass in the intro) ─┐
  //   sub, eski, growl ─→ bassBus (ducks under every kick) ─────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ───────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A big dark room (a cold warehouse), and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(2.2, { bright: 4500, dark: 1000 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 450, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.42, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a sine under it that falls to F♯2, the
  // key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0, release: 0.05 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("F#2", 0.17, time, velocity);
    duckBass(time, 0.3, 0.16);
  }

  // The cold side's clap: the recorded clap with a soft snare under it, in
  // the big room. The heavy side's snare: the recorded snare and a rimshot
  // together, drier. Both stay under 5 kHz.
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  clapTone.connect(toRoom(0.4));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), clapTone);
  const clapSnare = add(kit("drums", { volume: VOLUME.clap + 5 }));
  clapSnare.chain(add(new Tone.Filter(200, "highpass")), clapTone);
  function clap(time, velocity = 1) {
    clapKit.play("clap", time + 0.003, velocity);
    clapSnare.play("snare", time, velocity * 0.55);
    // The basses dip a little under it: a clap on top of a held note is the mix's highest peak
    duckBass(time, 0.7, 0.08);
  }
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.14));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(150, "highpass")), snareTone);
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    snareKit.play("rim", time + 0.002, velocity * 0.5);
    duckBass(time, 0.7, 0.08);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick, clap and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 8000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 500, 0.2);
  const rimKit = part("drums", VOLUME.rim, 300, -0.25);
  rimKit.connect(toEcho(0.3));
  rimKit.connect(toRoom(0.15));
  const ghostKit = part("drums", VOLUME.ghost, 180, 0.1);
  const woodKit = part("hand-percussion", VOLUME.wood, 500, 0.35);
  woodKit.connect(toEcho(0.45));
  const tomKit = part("drums", VOLUME.toms, 220, -0.15);
  tomKit.connect(toRoom(0.15));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.35));
  const crash = (time, velocity = 0.6) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.5) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };
  const rimHit = (time, bar, s, velocity) => rimKit.play("rim", time + late(4, bar, s, 19), velocity * (0.75 + 0.25 * hash(bar, s, 20)));

  // One side's kit (0 the cold side, 1 the heavy side), or both at once: then
  // the kick follows `side` and everything else of both plays. `cut` is the
  // switch: the last beat with only the rimshots and a tom.
  function drums(time, bar, s, { side = 0, both = false, kicks = true, backbeat = true, hats = 1, rims = true, wood = false, toms = false, level = 1, cut = false } = {}) {
    if (cut) {
      const r = velocityAt(SWITCH.rim, s);
      if (r) rimHit(time, bar, s, r * level);
      tomHit(symbolAt(SWITCH.toms, s), time, bar, s, level);
      return;
    }
    const b = bar % 2;
    const k = velocityAt((side === 0 ? COLD : HEAVY).kick[b], s);
    if (kicks && k) kick(time, k * level);
    if (side === 0 || both) {
      const c = velocityAt(COLD.clap, s);
      if (backbeat && c) clap(time, c * level);
      const r = velocityAt(COLD.rim[b], s);
      if (rims && r) rimHit(time, bar, s, r * level);
      const h = velocityAt(COLD.hat[b], s);
      // With both kits playing, the heavy side's hat stands where the two would land together
      if (hats > 0 && h && !(both && velocityAt(HEAVY.hat[b], s))) hatKit.play("hat", time + late(3, bar, s, 14), hats * level * h * (0.6 + 0.2 * hash(bar, s, 15)));
      const rate = WOOD_RATES[symbolAt(COLD.wood[b], s)];
      if (wood && rate) woodKit.play("woodblock", time + late(4, bar, s, 25), level * (0.6 + 0.2 * hash(bar, s, 26)), { rate });
    }
    if (side === 1 || both) {
      const sn = velocityAt(HEAVY.snare, s);
      if (backbeat && sn) snare(time, sn * level);
      const g = velocityAt(HEAVY.ghost[b], s);
      if (g) ghostKit.play("ghost", time + late(6, bar, s, 21), level * g * (0.8 + 0.3 * hash(bar, s, 22)));
      const h = velocityAt(HEAVY.hat[b], s);
      // The last off-beat of the second bar is an open hat; the pedal closes it on the next downbeat
      if (hats > 0 && h) hatKit.play(b === 1 && s === 14 ? "hatOpen" : "hat", time + late(3, bar, s, 16), hats * level * h * (0.55 + 0.2 * hash(bar, s, 17)));
      if (hats > 0 && b === 0 && s === 0) hatKit.play("hatPedal", time, hats * level * 0.4);
      if (toms) tomHit(symbolAt(HEAVY.toms[b], s), time, bar, s, level * 0.9);
    }
  }

  // ── The basses: a sine sub, the eski bass and the growl ─────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // The eski bass: a narrow pulse (about a fifth of the cycle), no drive, a
  // plain lowpass. Its width drifts slowly so held notes aren't static, and
  // portamento makes notes that touch glide into each other.
  const eski = add(
    new Tone.Synth({
      oscillator: { type: "pulse", width: 0.6 },
      portamento: 0.05,
      envelope: { attack: 0.015, decay: 0.2, sustain: 0.7, release: 0.06 },
      volume: -8,
    }),
  );
  const eskiTone = add(new Tone.Filter({ type: "lowpass", frequency: 1500, rolloff: -24, Q: 1 }));
  const eskiOut = add(new Tone.Volume(VOLUME.eski));
  // A second, fixed lowpass keeps the pulse's edges out of the top however far the first one opens
  const eskiDark = add(new Tone.Filter({ type: "lowpass", frequency: 2300, rolloff: -24 }));
  // A narrow pulse is lopsided: all its peaks point one way, 5 dB above what
  // its loudness needs. Two allpass filters turn the harmonics against each
  // other and even the wave out; the ear hears no difference.
  const evenOut = [250, 600].map((frequency) => add(new Tone.Filter({ type: "allpass", frequency, Q: 0.7 })));
  eski.chain(eskiTone, eskiDark, ...evenOut, add(new Tone.Filter({ type: "highpass", frequency: BASS_SPLIT, rolloff: -24 })), eskiOut, bassBus);
  eskiOut.connect(toRoom(0.12));
  eskiOut.connect(toEcho(0.14));
  const drift = add(new Tone.LFO({ frequency: 0.19, min: 0.5, max: 0.7 }).start());
  drift.connect(eski.oscillator.width);
  // The growl: detuned saws kept low and closed, driven, then darkened
  const growl = add(reeseBass({ volume: VOLUME.growl, cutoff: 300, q: 3, drive: 0.45, top: 1700, spread: 30 }));
  growl.out.connect(bassBus);
  const MID = {
    eski: { voice: [{ synth: eski }], glide: 0.11 },
    growl: { voice: [{ synth: growl }], glide: 0.09 },
  };
  const SUB_VOICE = [{ synth: sub }];

  // What the growl's filter does across one note (see the shapes above
  // RIFFS). It never opens past 1.5 kHz: a resonance sweeping higher sounds
  // like clicks. (The eski bass's lowpass is left alone: it only follows its lane.)
  function shapeGrowl(shape, time, length, base) {
    const param = growl.filter.frequency;
    const open = Math.min(base * 4.5, 1500);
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
      // A pluck: a little brighter at the start of the note
      param.linearRampToValueAtTime(Math.min(base * 1.6, 1500), time + 0.01);
      param.setTargetAtTime(base, time + 0.01, 0.06);
    }
  }
  // The notes of a riff that start on this 16th: its eski or growl line, and the sub's
  function riffNote(time, riff, index, { base, velocity = 1, withSub = true } = {}) {
    const mid = MID[riff.voice];
    const event = bassAt(riff.mid, index);
    if (event) {
      playBass(mid.voice, event, time, step, { velocity: velocity * (riff.level ?? 1), glide: mid.glide });
      if (riff.voice === "growl") shapeGrowl(event.shape, time, event.length * step, base);
    }
    const low = withSub && bassAt(riff.sub, index);
    if (low) playBass(SUB_VOICE, low, time, step, { velocity, gap: 0.02, glide: 0.09 });
  }
  // Lets go of whatever the basses are holding (into a breath)
  function hush(time) {
    sub.triggerRelease(time);
    eski.triggerRelease(time);
    growl.triggerRelease(time);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the growl's filter rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Cold Start: rims, hats and woodblock; the eski riff far away behind its
  // lowpass; the cold kick at 8 (no clap yet), the sub at 12
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.4);
    drums(time, bar, s, { kicks: sb >= 8, backbeat: sb >= 12, hats: sb >= 4 ? 0.9 : 0, wood: true, level: 0.8, cut: last && s >= 12 });
    riffNote(time, RIFFS.A, (sb % 8) * 16 + s, { base, velocity: 0.75, withSub: sb >= 12 });
  }

  // Reload: four bars of the cold riff, then its first note stutters (every
  // beat, then every half beat) under a snare roll, and for the last two
  // bars the kick stops and the bass slides up from F♯ into a breath
  function build({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.55);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 4) {
      riffNote(time, RIFFS.A, sb * 16 + s, { base, velocity: 0.9 });
      drums(time, bar, s, { wood: true, level: 0.9 });
    } else if (sb < 6) {
      const every = sb === 4 ? 4 : 2;
      if (s % every === 0) {
        playBass(MID.eski.voice, { midi: 47, length: 1, slides: [] }, time, step, { velocity: 0.9 });
      }
      if (s % 4 === 0) {
        playBass(SUB_VOICE, { midi: 35, length: 2, slides: [] }, time, step, { velocity: 0.9 });
        kick(time, 0.85);
      }
      if (s % 4 === 2) rimHit(time, bar, s, 0.7);
    } else if (sb === 6 && s === 0) {
      // The eski bass climbs an octave from F♯; the sub climbs the fourth from F♯1 to the B the drop starts on
      playBass(MID.eski.voice, { midi: 42, length: 28, slides: [{ at: 4, midi: 54 }] }, time, step, { velocity: 0.9, gap: 0.03, glide: steps(22) });
      playBass(SUB_VOICE, { midi: 30, length: 28, slides: [{ at: 4, midi: 35 }] }, time, step, { velocity: 0.95, gap: 0.03, glide: steps(22) });
    }
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.3 + 0.55 * progress);
    // The toms climb under it for the last two bars
    if (sb >= 6 && s % 2 === 0) tomHit(CLIMB[(sb - 6) * 4 + Math.floor(s / 4)], time, bar, s, 0.7 + 0.3 * progress);
  }

  // First Eight, Switch, Four Bar Switch and Both Corners (see info.sections)
  function clash({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const side = Math.floor(sb / section.every) % 2;
    // Which bar of the riff: its own place in the eight, except with a
    // four-bar switch, where each side plays its first four bars, then its last four
    const row = section.every === 4 ? (Math.floor(sb / 8) % 2) * 4 + (sb % 4) : pb;
    const riff = RIFFS[section.riffs[side]];
    const both = section.both !== undefined && sb >= section.both;
    const more = section.more !== undefined && sb >= section.more;
    const cut = pb === 7 && s >= 12;

    // A crash marks each switch, quieter when they come quickly
    if (s === 0 && sb % section.every === 0) crash(time, section.quiet ? 0.35 : section.every < 8 ? (pb === 0 ? 0.55 : 0.3) : 0.6);
    if (cut && s === 12) swellInto(time + steps(4), steps(4), 0.35);
    drums(time, bar, s, { side, both, wood: more || both, toms: more || both, level: section.quiet ? 0.92 : 1, cut });
    riffNote(time, riff, row * 16 + s, { base });
  }

  // Stand-Off: drums alone, the sides trading two bars each; then the basses
  // alone (the eski bass's riff, the growl's answer, two bars each) with
  // only rimshots and woodblock around them
  function breakdown({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const side = Math.floor(sb / 2) % 2;
    if (sb < 8) {
      if (sb === 0 && s === 0) crash(time, 0.45);
      drums(time, bar, s, { side, wood: true, toms: true, cut: sb === 7 && s >= 12 });
    } else {
      const last = isLastBar(section);
      if (last && s === 0) swellInto(time + steps(16), steps(16), 0.45);
      if (last && s >= 12) return s === 12 ? hush(time) : undefined;
      riffNote(time, side === 0 ? RIFFS.A : RIFFS.D, (sb % 8) * 16 + s, { base, velocity: 0.8 });
      drums(time, bar, s, { side: 0, kicks: false, backbeat: false, hats: 0, wood: true, level: 0.85 });
    }
  }

  // Lights Up: the cold side once more, thinning; one last hit
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 8) {
      if (sb > 8 || s !== 0) return;
      // The last hit: kick, clap, a low tom and B on the sub and the eski bass, left to ring
      crash(time, 0.5);
      kick(time, 0.9);
      clap(time, 0.8);
      tomHit("l", time, bar, s, 0.9);
      playBass(SUB_VOICE, { midi: 35, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      playBass(MID.eski.voice, { midi: 47, length: 6, slides: [] }, time, step, { velocity: 0.8 });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    const level = 1 - sb * 0.035;
    drums(time, bar, s, { backbeat: sb < 6, hats: sb < 4 ? 1 : 0, wood: true, level, cut: sb === 7 && s >= 12 });
    riffNote(time, RIFFS.A, sb * 16 + s, { base, velocity: 0.95, withSub: sb < 6 });
  }

  const PLAY = { intro, build, clash, breakdown, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [DRUM_LEVEL, drumBus.gain],
    [ESKI_CUTOFF, eskiTone.frequency],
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
      // The growl's filter rests where its lane says; its notes move it from there
      const base = GROWL_CUTOFF(position);
      if (first) growl.filter.frequency.setValueAtTime(base, time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base });
    }),
  );

  return dispose;
}
