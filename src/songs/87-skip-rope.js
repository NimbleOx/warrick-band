// ─────────────────────────────────────────────────────────────
//  Skip Rope: UK funky in D minor, 130 bpm, for drums and a bass guitar.
//
//  A playground game with a beat under it. The kick skips in threes and a
//  two (the tresillo: 16ths 0, 3, 6, then 8, 11, 14), a rim clicks on the
//  off-beats, congas roll all the way through, a woodblock and a shaker
//  keep count, and the toms are tuned so the fills have a tune. The bass
//  is a bass guitar played with the fingers: a rubbery line of short
//  notes, hammer-ons, slides and popped octaves. A second bass guitar
//  answers it higher up with the strings muted. Nothing else plays.
//  About 3:42 (bar numbers count from 0, like info.sections and the
//  automation lanes; the player shows +1):
//
//    0   Chalk Lines      shaker and woodblock, rim and a bare kick; congas and the muted bass trying the tune from 8
//    16  Jump In          the kit opens, the first bass line; claps at 24
//    32  Count Off        the build: snare and toms roll up, the bass hammers its low A and slides up
//    40  Double Dutch     the drop: the first line, then a bouncier second one with the muted bass answering
//    56  Just the Rope    the drums alone: congas, woodblock and the toms' tune
//    64  One Foot         the bass alone, a third line full of slides, the muted bass in its gaps
//    72  Count Again      the build again
//    80  Criss-Cross      the second line, then the third, the toms' tune under it
//    96  All In Together  the first two lines with everything on
//    112 Last Skip        the kit thins out, one last note
//
//  Harmony is the bass line's own: D minor for four bars, two of B♭ (or
//  G minor), one of C and one of A with its C♯ leading home.
//
//  All of it is recorded but two sines: a drum kit, hand percussion and
//  an electric bass guitar. One sine is the body under the recorded kick.
//  The other doubles the bass guitar's low notes, quietly, below 85 Hz,
//  where the recording is cut, so every note weighs the same down there.
//  The bass guitar goes through a little amp drive and a tone knob. Its
//  bends are the recording's pitch bent: a hammer-on starts a tone low
//  and snaps up, a slide glides between two written notes.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The four drops share one function: `riffs` names the bass line for each
// 8 bars (see RIFFS), `kicks` the kick pattern for each bar of four (see
// KICK), and the rest switch parts of the kit on. `claps` is the bar of the
// section where the claps come in.
export const info = {
  title: "Skip Rope",
  description:
    "UK funky in D minor for drums and a bass guitar alone: a kick skipping in threes, rims on the off-beats, rolling congas, woodblock and tuned toms, under a rubbery fingerstyle bass line of hammer-ons, slides and popped octaves, with a second, muted bass guitar answering it.",
  style: "UK funky", // a short label for the song list
  bpm: 130,
  swing: 0.1,
  tags: ["playful", "global", "rhythm-section", "dance", "groovy", "fable-5-2"],
  length: 120, // bars: 120 × 240 / 130 ≈ 3:42
  sections: [
    { name: "Chalk Lines", start: 0, type: "intro" },
    { name: "Jump In", start: 16, type: "drop", riffs: ["A"], kicks: "aaab", claps: 8, quiet: true },
    { name: "Count Off", start: 32, type: "build" },
    { name: "Double Dutch", start: 40, type: "drop", riffs: ["A", "B"], kicks: "aaab", claps: 0, wood: true, answer: true },
    { name: "Just the Rope", start: 56, type: "drums" },
    { name: "One Foot", start: 64, type: "alone" },
    { name: "Count Again", start: 72, type: "build" },
    { name: "Criss-Cross", start: 80, type: "drop", riffs: ["B", "C"], kicks: "abac", claps: 0, answer: true, toms: true },
    { name: "All In Together", start: 96, type: "drop", riffs: ["A", "B"], kicks: "abab", claps: 0, wood: true, answer: true, toms: true, open: true },
    { name: "Last Skip", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -3.5, kickBody: -9, clap: -18, snare: -11, rim: -14, hats: -13, shaker: -14, congas: -5, wood: -13, toms: -8, crash: -19, sub: -13, bass: -1.5, answer: 1 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">G2" slides the
// sounding note there. Written where the bass guitar plays them. A note's
// shape (after the colon) is how the finger plays it:
//   p  popped: louder and short (the octave pops)
//   h  hammered on from a tone below
//   s  slid into from a minor third below
//   m  muted: a dead, very short note
//   (none) a plain short fingered note
const RIFFS = {
  // A: the root on the kick's threes with its octave popped between them,
  // then a climb in the second half of the bar
  A: `
  D2 .  .  D2 .  D3:p . D2 .  .  F2:h . G2 .  A2 .
  D2 .  .  D2 .  D3:p . D2 .  C3 .  A2 .  G2:m F2 >E2
  D2 .  .  D2 .  D3:p . D2 .  .  F2:h . G2 .  A2 .
  C3:s - .  A2 .  G2 .  F2 .  D2 .  F2:h G2 .  A2:p .
  Bb1 . .  Bb1 . Bb2:p . Bb1 . .  D2:h . F2 .  G2 .
  Bb1 . .  Bb1 . Bb2:p . Bb1 . A2 .  F2 .  D2:m C2 >Bb1
  C2 .  .  C2 .  C3:p . C2 .  .  E2:h . G2 .  Bb2 .
  A1 .  .  A1 .  A2:p . A1 .  C#2 . E2 .  G2:s A2:p .`,
  // B: bouncier. The octave pops straight after the root, a slide up in
  // every bar, and every other bar stops early to leave the answer room
  B: `
  D2 D3:p . D2 .  .  F2 >G2 .  D3:p . D2 .  C2 .  .
  D2 D3:p . D2 .  .  A2 >G2 .  F2 .  D2:m . .  .  .
  D2 D3:p . D2 .  .  F2 >G2 .  D3:p . D2 .  C2 .  .
  F2 F3:p . F2 .  .  E2 >F2 .  G2 .  A2:m . .  .  .
  G1 G2:p . G1 .  .  Bb1 >C2 . G2:p . G1 .  F2 .  .
  G1 G2:p . G1 .  .  D2 >C2 .  Bb1 . G1:m . .  .  .
  A1 A2:p . A1 .  .  C#2 >E2 . A2:p . A1 .  G2 .  .
  A1 A2:p . A1 .  .  E2 >G2 .  A2:s - -  .  C#3:p . .`,
  // C: longer notes slid into, hammer-ons up the chord, a run back down
  C: `
  D2:s - -  .  A2:h - .  D3:p . C3 .  A2 .  F2:h G2 .
  D2:s - -  .  A2:h - .  D3:p . F3:p . E3 >D3 - .  .
  D2:s - -  .  A2:h - .  D3:p . C3 .  A2 .  F2:h G2 .
  Bb2:s - - .  A2 .  G2 .  F2:h - E2 .  D2 .  C2 >D2
  Bb1:s - - .  F2:h - .  Bb2:p . A2 .  F2 .  D2:h F2 .
  Bb1:s - - .  F2:h - .  Bb2:p . D3:p . C3 >Bb2 - .  .
  C2:s - -  .  G2:h - .  C3:p . Bb2 . G2 .  E2:h G2 .
  A1:s - -  .  E2:h - .  A2:p . G2 .  E2 .  C#2 E2 A2:p`,
};
// The muted bass's answers to each line, in the gaps it leaves
const ANSWERS = {
  A: `
  .  .  .  .  .  .  .  .  A3 D4 .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  A3 D4 .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  D4
  .  .  .  .  .  .  .  .  F3 Bb3 . .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  G3 C4 .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .`,
  B: `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  A3 D4 .  A3
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  C4 A3 .  F3
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  G3 Bb3 . D4
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .`,
  C: `
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  A3 F3
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  Bb3 F3
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .`,
};
// Chalk Lines: the muted bass sketches the first line's rhythm before the bass itself comes in
const SKETCH = `
  D3 .  .  D3 .  D4 .  D3 .  .  .  .  .  .  .  .
  D3 .  .  D3 .  D4 .  D3 .  C4 .  A3 .  .  .  .
  D3 .  .  D3 .  D4 .  D3 .  .  .  .  .  .  .  .
  D3 .  .  D3 .  D4 .  D3 .  .  F3 .  G3 .  A3 .
  Bb2 . .  Bb2 . Bb3 . Bb2 . .  .  .  .  .  .  .
  Bb2 . .  Bb2 . Bb3 . Bb2 . A3 .  F3 .  .  .  .
  C3 .  .  C3 .  C4 .  C3 .  .  .  .  .  .  .  .
  A2 .  .  A2 .  A3 .  A2 .  C#3 . E3 .  G3 A3 .`;

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost.
// The kick skips: three, three and two, twice a bar. b pushes into the
// next bar, c leaves the middle of the bar open, d is the bare bones
const KICK = { a: "X..x ..x. X..x ..x.", b: "X..x ..x. X..x .xx.", c: "X..x ..x. x... ..x.", d: "X... ..x. x... ..x." };
const CLAP = ".... X... .... X...";
// The rim on the off-beats
const RIM = ["..x. ..o. ..x. ..o.", "..x. ..o. ..x. .ox."];
// Hats in eighths, leaning on the off-beat
const HATS = "o.x. o.x. o.x. o.x.";
const SHAKER = "goXo goXo goXo goXo";
// Congas: o an open tone (F3), S a slap on the high conga (A3), l the low conga (D3)
// (each tuned to a note of the key from what it rings at: about 137.5, 163 and 215 Hz)
const CONGAS = ["o.oS .ol. o.oS .oll", "o.oS .ol. .oSo l.ll"];
const CONGA_HITS = { o: ["conga", 0.65, 174.61 / 163], S: ["congaHigh", 0.7, 220 / 215], l: ["congaLow", 0.75, 146.83 / 137.5] };
// The woodblock, two notes: h a minor third above l
const WOOD = ["h..l ..h. .l.. h.l.", "h..l ..h. .l.h ..l."];
const WOOD_RATES = { h: 2 ** (3 / 12), l: 1 };
// The toms' tune: one tom tuned to the notes of D minor around its own
// pitch (a): d f g below it, c and D above
const TOM_TUNE = { d: -7, f: -4, g: -2, a: 0, c: 3, D: 5 };
const TOMS = ["..a. .... .f.. d...", "..a. ..g. .f.. d.d."];
// The last bar of every eight: the toms run down the tune and the snare skips
const FILLS = [".... .... D.ca .gfd", ".... a.cD .c.a g.fd"];
const FILL_SNARE = ".... X... ..x. .x.x";

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it is closed a little for One Foot
const DRUM_CUTOFF = automation(
  [[0, 3000], [8, 4000], [14, 6000], [15.75, 9000], [16, 16000], [64, 16000], [64, 4000], [71.75, 6000], [72, 16000]],
  { exponential: true },
);
// The bass guitar's tone knob
const BASS_TONE = automation(
  [[0, 1600], [16, 1900], [32, 2100], [40, 2600], [64, 2600], [64, 2200], [72, 2200], [80, 2600], [112, 2600], [118, 1300]],
  { exponential: true },
);
// Thins the whole mix out at the end of a build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[37, 20], [39.75, 200], [40, 20], [77, 20], [79.75, 200], [80, 20]],
  { exponential: true },
);
// The last note fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.24], [118.5, 1.24], [120, 0.15]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "bass-electric"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, kit ─→ drumBus (lowpass in the intro) ───────┐
  //   bass guitar, its sub, muted bass ─→ bassBus (dips under the kick) ┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small bright-ish room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.0, { bright: 6000, dark: 1500 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 400, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.28, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to A1,
  // the key's fifth (on the root it would sum with the bass's D into peaks)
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
  // A bass guitar isn't pumped like a synth: the kick only nudges it aside
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("A1", 0.14, time, velocity);
    duckBass(time, 0.6, 0.12);
  }

  // Clap: the recorded clap with a soft snare under it for body, kept under
  // 5.5 kHz and well below the kick (a recorded clap is all peak)
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  clapTone.connect(toRoom(0.2));
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), clapTone);
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(180, "highpass")), clapTone);
  function clap(time, velocity = 1) {
    clapKit.play("clap", time + 0.003, velocity);
    snareKit.play("snare", time, velocity * 0.6);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and clap stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.08));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  rimKit.connect(toEcho(0.1));
  // Closed and open hats share a kit, so the next closed hat chokes the open one
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.12);
  const woodKit = part("hand-percussion", VOLUME.wood, 500, 0.4);
  woodKit.connect(toEcho(0.1));
  const tomKit = part("drums", VOLUME.toms, 220, 0.1);
  tomKit.connect(toRoom(0.12));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const semitones = TOM_TUNE[symbol];
    if (semitones !== undefined) tomKit.play("tom", time + late(5, bar, s, 23), level * 0.8 * (0.85 + 0.2 * hash(bar, s, 24)), { rate: 2 ** (semitones / 12) });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  // `kicks` is a pattern's letter (see KICK) or false; `fill` the fill to
  // play in the second half of the bar (0 or 1), or false.
  function drums(time, bar, s, { kicks = "a", claps = false, rim = true, hats = 1, open = false, shaker = 1, congas = false, wood = false, tune = false, fill = false, level = 1 } = {}) {
    const filling = fill !== false && s >= (fill === 1 ? 4 : 8);
    const k = kicks ? velocityAt(KICK[kicks], s) : 0;
    if (k) kick(time, k * level);
    const c = velocityAt(filling ? FILL_SNARE : CLAP, s);
    if (claps && c) clap(time, c * level);
    const r = velocityAt(RIM[bar % 2], s);
    if (rim && r) rimKit.play("rim", time + late(5, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const h = velocityAt(HATS, s);
    // An open hat on the last off-beat of every other bar; the next bar's first hat closes it
    if (hats > 0 && h) hatKit.play(open && bar % 2 === 1 && s === 14 ? "hatOpen" : "hat", time + late(3, bar, s, 14), hats * level * h * (0.6 + 0.15 * hash(bar, s, 15)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const conga = CONGA_HITS[symbolAt(CONGAS[bar % 2], s)];
    if (congas && conga && !filling) congaKit.play(conga[0], time + late(6, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
    const w = WOOD_RATES[symbolAt(WOOD[bar % 2], s)];
    if (wood && w && !filling) woodKit.play("woodblock", time + late(4, bar, s, 25), level * (0.6 + 0.2 * hash(bar, s, 26)), { rate: w });
    if (filling) tomHit(symbolAt(FILLS[fill], s), time, bar, s, level);
    else if (tune) tomHit(symbolAt(TOMS[bar % 2], s), time, bar, s, level * 0.8);
  }

  // ── The basses: a bass guitar, and a second one muted ───────
  // The bass guitar → a highpass (the sine below takes over under 85 Hz) → a
  // warm amp (a little drive, which also evens out the plucks: a recorded
  // pluck is mostly peak) → its tone knob, a flat lowpass → its level. Dry
  // and in the middle. (The drive sets its own level whatever goes in, so
  // the level is set after it.)
  const flat = (type, frequency) => add(new Tone.BiquadFilter({ type, frequency, Q: -3.01 }));
  const bass = add(sampler("bass-electric", { release: 0.07, volume: 12 }));
  const bassTone = [flat("lowpass", 2400), flat("lowpass", 2400), flat("lowpass", 2400)];
  const bassOut = add(new Tone.Volume(VOLUME.bass).connect(bassBus));
  bass.chain(flat("highpass", 85), flat("highpass", 85), add(new Tone.Distortion({ distortion: 0.06, oversample: "4x" })), ...bassTone, flat("highpass", 50), bassOut);
  bassOut.connect(toRoom(0.03));
  // Under it, quietly, a sine on the same notes (folded into E♭1–D2): the
  // bass guitar is cut below 85 Hz and this gives every note the same weight down there
  const sub = add(subBass({ volume: VOLUME.sub, release: 0.05 }));
  sub.connect(bassBus);
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 27) }];
  // The answering bass: the same instrument higher up, the strings damped
  // with the palm, so its notes are short and dark. A little echo.
  const muted = add(sampler("bass-electric", { release: 0.05 }));
  const mutedOut = add(new Tone.Volume(VOLUME.answer).connect(bassBus));
  muted.chain(flat("highpass", 110), flat("lowpass", 1100), flat("lowpass", 1100), mutedOut);
  mutedOut.connect(toEcho(0.22));
  mutedOut.connect(toRoom(0.06));

  // The note of a line that starts on this 16th, on the bass guitar: a few
  // milliseconds late, no two notes quite as loud as each other.
  function bassNote(time, line, bar, index, { velocity = 1 } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    const { shape } = event;
    const at = time + late(9, bar, index, 41);
    // Short notes: a single 16th sounds for most of it, a pop for less, a muted one hardly at all
    const length = shape === "m" ? 0.045 : shape === "p" ? Math.min(event.length, 1) * step * 0.75 : Math.max(0.07, (event.length - 0.2) * step);
    // Bends, in cents from the written note: a hammer-on, a slide in, slides on
    const bend = [];
    if (shape === "h") bend.push([0, -200], [0.04, -200], [0.055, 0]);
    if (shape === "s") bend.push([0, -300], [0.09, 0]);
    let from = 0;
    for (const slide of event.slides) {
      const start = slide.at * step;
      const cents = (slide.midi - event.midi) * 100;
      bend.push([start, from], [Math.min(start + 0.06, length), cents]);
      from = cents;
    }
    // The downbeat a little harder, the pops hardest
    const strike = (shape === "p" ? 0.88 : shape === "m" ? 0.6 : index % 16 === 0 ? 0.84 : 0.75) * (0.9 + 0.14 * hash(bar, index, 42));
    bass.triggerAttackRelease(hz(event.midi), length, at, Math.min(1, strike * velocity), bend.length ? { bend } : {});
    // (not under the muted notes, nor anything from C3 up, where most of the pops are: those should stay light)
    if (shape !== "m" && event.midi < 48) playBass(SUB_VOICE, event, at, step, { velocity, gap: event.length * step - length, glide: 0.06 });
  }
  // The muted bass's note: always short
  function mutedNote(time, line, bar, index, velocity = 1) {
    const event = bassAt(line, index);
    if (!event) return;
    muted.triggerAttackRelease(hz(event.midi), 0.06, time + late(8, bar, index, 43), velocity * (0.75 + 0.2 * hash(bar, index, 44)));
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Chalk Lines: shaker and woodblock; the rim at 2 and the kick's bare bones at 4;
  // congas and the muted bass's sketch of the tune at 8
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    drums(time, bar, s, { kicks: sb >= 4 && "d", rim: sb >= 2, hats: 0, congas: sb >= 8, wood: true, fill: sb === 15 ? 0 : false, level: 0.85 });
    if (sb >= 8) mutedNote(time, SKETCH, bar, (sb - 8) * 16 + s, 0.9);
    if (sb === 15 && s === 0) swellInto(time + steps(16), steps(16), 0.45);
  }

  // Count Off: the first line's last four bars, then the bass hammers its
  // low A, in eighths, then sixteenths, and slides up the octave; the snare
  // and the toms roll up under it, the kick stops, and a breath
  function build({ time, bar, step: s, section, progress }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (sb < 4) bassNote(time, RIFFS.A, bar, (4 + sb) * 16 + s);
    else if (sb < 6) {
      if (s % 2 === 0) bass.triggerAttackRelease(hz(33), step * 1.2, time + late(6, bar, s, 41), 0.6 + 0.25 * progress);
    } else if (sb === 6 || s < 8) {
      bass.triggerAttackRelease(hz(33), step * 0.7, time + late(6, bar, s, 41), (s % 4 === 0 ? 0.75 : 0.6) + 0.2 * progress);
    } else if (s === 8) {
      // The slide: A up to the A above, as far as the beat before the drop
      bass.triggerAttackRelease(hz(33), steps(4), time, 0.85, { bend: [[0, 0], [steps(3.6), 1200]] });
    }
    drums(time, bar, s, { kicks: sb < 6 && (sb % 2 ? "b" : "a"), claps: sb < 4, hats: 0.8 + 0.2 * progress, congas: sb < 4, level: 0.9 });
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = sb < 4 ? 0 : sb < 6 ? 4 : sb < 7 ? 2 : 1;
    if (every && s % every === 0) snareKit.play("snare", time, 0.25 + 0.4 * progress);
    // The toms climb the tune under it for the last two bars
    if (sb >= 6 && s % 2 === 0) tomHit(["d", "d", "f", "g", "a", "a", "c", "D"][(sb - 6) * 4 + Math.floor(s / 4)], time, bar, s, 0.6 + 0.25 * progress);
  }

  // Jump In, Double Dutch, Criss-Cross and All In Together (see info.sections)
  function drop({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const phrase = Math.floor(sb / 8);
    const index = pb * 16 + s;
    const riff = section.riffs[phrase % section.riffs.length];

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.7 : 0.5);
    drums(time, bar, s, {
      kicks: section.kicks[pb % 4],
      claps: sb >= section.claps,
      open: section.open,
      congas: !section.quiet || sb >= 4,
      wood: section.wood && phrase % 2 === 1,
      tune: section.toms && phrase % 2 === 1,
      fill: pb === 7 ? phrase % 2 : false,
      level: section.quiet ? 0.92 : 1,
    });
    // (the third line's long notes carry further, so it is played a little softer)
    bassNote(time, RIFFS[riff], bar, index, { velocity: riff === "C" ? 0.85 : 1 });
    if (section.answer) mutedNote(time, ANSWERS[riff], bar, index);
  }

  // Just the Rope: the drums alone. Congas, woodblock and the toms' tune
  // over the skipping kick; the claps come in for the last four bars
  function drumsAlone({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.5);
    drums(time, bar, s, { kicks: sb % 2 ? "b" : "c", claps: sb >= 4, congas: true, wood: true, tune: true, open: sb < 7, fill: sb === 3 ? 0 : sb === 7 ? 1 : false });
  }

  // One Foot: the bass guitar alone with the third line, the muted bass in
  // its gaps; the shaker joins at 4, and the rim and the kick's bare bones at 6
  function alone({ time, bar, step: s, section }) {
    const sb = section.bar;
    const index = sb * 16 + s;
    bassNote(time, RIFFS.C, bar, index, { velocity: 0.65 });
    mutedNote(time, ANSWERS.C, bar, index);
    if (sb >= 4) drums(time, bar, s, { kicks: sb >= 6 && "d", rim: sb >= 6, hats: 0, shaker: 0.8, level: 0.85 });
  }

  // Last Skip: the first line as the kit thins out, then one last note
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      // The last note: kick, crash, a low tom and the bass's D (the sub under it once it has slid up to pitch), left to ring
      crash(time, 0.5);
      kick(time, 0.9);
      tomHit("d", time, bar, s, 0.9);
      bass.triggerAttackRelease(hz(38), steps(22), time, 0.95, { bend: [[0, -300], [0.12, 0]] });
      playBass(SUB_VOICE, { midi: 38, length: 22, slides: [] }, time + 0.12, step, { velocity: 0.8, gap: 0.12 });
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    // The line stops a beat before the last note
    if (sb < 5 || s < 12) bassNote(time, RIFFS.A, bar, (sb < 4 ? sb : sb + 2) * 16 + s);
    drums(time, bar, s, { kicks: sb < 4 ? "a" : "d", claps: sb < 4, hats: sb < 5 ? 1 : 0, congas: sb < 3, wood: sb < 2, fill: sb === 5 ? 0 : false, level: 1 - sb * 0.04 });
  }

  const PLAY = { intro, build, drop, drums: drumsAlone, alone, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    ...bassTone.map((filter) => [BASS_TONE, filter.frequency]),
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
