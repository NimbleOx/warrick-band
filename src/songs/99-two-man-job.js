// ─────────────────────────────────────────────────────────────
//  Two-Man Job: funk in E Dorian, 102 bpm, for a bass guitar and a drum
//  kit alone.
//
//  A duo with nobody to hide behind. The drummer plays tight funk:
//  sixteenths on the hats with open-hat barks, ghost notes on the snare
//  between the backbeats, kicks that dodge the beat. The bassist plays a
//  bright fingerstyle riff: low notes on the one, dead notes for rhythm,
//  slides and hammer-ons, and pops (louder, brighter notes an octave up)
//  answering the low ones. They stop together and start together. About
//  3:45 (bar numbers count from 0, like info.sections and the automation
//  lanes; the player shows +1):
//
//    0   Casing the Joint  hats, kick and a cross-stick, covered; the riff creeps in at 4
//    8   The Plan          the riff, the full kit; open-hat barks from 16
//    24  Lookout           a second riff on A and E, the ride's bell in place of the hats; a stop together
//    40  Break-In          the drum break: eight bars of drums alone, toms in the fills
//    48  Safecracker       the bass solo: alone with a hi-hat pedal, then a cross-stick groove under it; a stop
//    64  Hold Your Breath  half-time: the snare on three, long bass notes that slide
//    72  Getaway           the riff comes back harder, more pops and barks; a stop together every eight bars
//    88  Clean Away        the riff winds down; a last stop together and one hit
//
//  Harmony is the bass line's own: E Dorian, mostly on E, with bars on A
//  (its C♯ and G make A7) and B, and chromatic steps A–A♯–B and D–D♯–E on
//  the way back to the root.
//
//  Everything is a recording: a drum kit and a bass guitar. The bass here
//  is bright: a lowpass well above its fingers, a little drive on its
//  upper half only (its lows stay clean), and no sub under it, so the
//  low end is the bass guitar's own. Its pops and dead notes are further
//  copies of the same instrument with their own tone.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { bassAt, ducker, hash, hz, late, symbolAt, velocityAt } from "../lib/bass-music.js";

// The Plan, Lookout and Getaway share one function: `riff` names the bass
// line (see RIFFS) and `groove` the drum pattern (see GROOVES). `barks` is
// the bar of the section where the open hats come in.
export const info = {
  title: "Two-Man Job",
  description:
    "Funk in E Dorian for a bass guitar and a drum kit alone: sixteenth hats with open-hat barks, ghost notes and dodging kicks under a bright fingerstyle bass riff with octave pops, dead notes and slides, with a drum break, a bass solo and stops in unison.",
  style: "Funk", // a short label for the song list
  bpm: 102,
  swing: 0.1,
  tags: ["playful", "retro", "rhythm-section", "groovy", "fable-5-2"],
  length: 96, // bars: 96 × 240 / 102 ≈ 3:46
  sections: [
    { name: "Casing the Joint", start: 0, type: "intro" },
    { name: "The Plan", start: 8, type: "groove", riff: "A", groove: "A", barks: 8, quiet: true },
    { name: "Lookout", start: 24, type: "groove", riff: "B", groove: "B" },
    { name: "Break-In", start: 40, type: "drumBreak" },
    { name: "Safecracker", start: 48, type: "solo" },
    { name: "Hold Your Breath", start: 64, type: "halfTime" },
    { name: "Getaway", start: 72, type: "groove", riff: "C", groove: "C", barks: 0 },
    { name: "Clean Away", start: 88, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -1, snare: -8, ghost: -16, rim: -11, hats: -16, ride: -17, toms: -7, crash: -20, bass: -4, pop: -4, dead: -8 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">C2" slides the
// sounding note there. Written where the bass guitar plays them. A note's
// shape (after the colon) is how it is played:
//   p  a pop: louder, brighter and short (the octave notes)
//   x  a dead note: the string damped, more click than pitch
//   h  a hammer-on: struck a whole step below, the note itself hammered just after
//   s  a slide up into the note from a whole step below
const RIFFS = {
  // A: the riff. The low E on the one, its octave popped, a hammer-on up
  // to E, and a run back down; the fifth bar moves it to A
  A: `
  E1 -  .  E1:x   E2:p .  .  E1     .  E1:x D2 E2:h   .  .  G1 A1
  E1 -  .  E1:x   E2:p .  D2 .     C#2 - .  B1     .  A1 G1 F#1
  E1 -  .  E1:x   E2:p .  .  E1     .  E1:x D2 E2:h   .  E3:p .  D3:p
  E1 -  .  E1:x   G1:s - .  A1     .  .  A#1 B1     .  D2 .  E2:p
  A1 -  .  A1:x   A2:p .  .  A1     .  A1:x G2 A2:h   .  .  C#2 D2
  E2 -  .  D2     .  B1 .  A1     G1:s - .  E1     .  E1:x F#1 G1
  E1 -  .  E1:x   E2:p .  .  E1     .  E1:x D2 E2:h   .  E3:p .  D3:p
  E1 -  .  E1:x   B1 .  D2 .     E2:p .  .  .      .  .  .  .`,
  // B: Lookout. Two bars on A and two on E, each answered by a pair of
  // pops and a hammer-on; then B, and the stop together
  B: `
  A1 .  A1:x A1   .  G2:p .  A2:p   .  .  E2 .      F#2:h - E2 .
  A1 .  A1:x C#2  .  E2 .  F#2     G2:s - .  E2     .  D2 C#2 B1
  E1 .  E1:x E1   .  D2:p .  E2:p   .  .  B1 .      D2:h - B1 .
  E1 .  E1:x G1   .  A1 .  B1     D2:s - .  B1     .  A1 G1 F#1
  A1 .  A1:x A1   .  G2:p .  A2:p   .  .  E2 .      F#2:h - E2 .
  A1 .  A1:x C#2  .  E2 .  G2     A2:p .  G2 .      E2 .  D2 C#2
  B1 .  B1:x B1   .  A2:p .  B2:p   .  .  F#2 .     A2:h - F#2 .
  B1 .  .  B1     .  .  D2 .     D#2 . .  .      .  .  .  .`,
  // C: Getaway. The riff with more in it: doubled low notes, more pops, a
  // bar of pops and dead notes in threes, and the stop together
  C: `
  E1 -  .  E1:x   E2:p .  E1 E1:x   .  E1:x D2 E2:h   .  E3:p G1 A1
  E1 -  .  E1:x   E2:p .  D2 .     C#2 - .  B1     .  A1 G1 F#1
  E1 -  .  E1:x   E2:p .  E1 E1:x   .  E1:x D2 E2:h   .  E3:p .  D3:p
  E1 -  .  E1:x   G1:s - .  A1     .  .  A#1 B1     D2 .  E2:p D3:p
  A1 -  .  A1:x   A2:p .  A1 A1:x   .  A1:x G2 A2:h   .  A2:p C#2 D2
  E2 -  .  D2     .  B1 .  A1     G1:s - .  E1     .  E1:x F#1 G1
  E1 E1:x E2:p .   E1 E1:x D2:p E2:p  E1 E1:x E2:p .    G2:p . A2:p .
  B1 .  .  B1     .  .  D2 .     D#2 . .  .      .  .  .  .`,
  // The bass solo, first half: up in the singing register, phrases that
  // start low and finish high
  S1: `
  E2 .  G2 A2    B2:h - .  D3     .  E3 -  D3     B2 .  A2 .
  G2:s - -  .    E2 .  E2:x G2    A2 .  B2 .      D3:h - -  .
  E3 .  D3 B2    D3 .  B2 A2     B2 .  A2 G2     A2:h - E2 .
  .  .  E2:x E2   G2 .  A2 .     A#2 . B2 -      .  .  B1 D2
  E2 .  G2 A2    B2:h - .  D3     .  E3 -  F#3    G3:s - -  .
  F#3 . E3 .     D3 .  B2 .     C#3:h - -  .    A2 .  B2 .
  E3:p . E2 E3:p  .  D3:p E2 .     B2:p . E2 A2:p   .  G2 A2 B2
  E2 -  -  -     .  .  E2:x .     G2 .  A2 .      B2 .  D3 .`,
  // Second half: higher, to a top B, then down to A, a bar of pops, and the stop
  S2: `
  E3 -  .  E3    G3:h - E3 .     D3 .  E3 .      B2 .  D3 .
  A2 .  B2 D3    .  E3 .  D3     B2:s - -  .     .  .  A2 B2
  E3 -  .  E3    G3:h - A3 .     B3:s - -  .     A3 .  G3 .
  E3 .  D3 .     B2 .  A2 G2     A2 .  G2 E2     G2:h - E2 .
  A1 .  A2:p .    A1 .  G2:p A2:p   .  A1 .  C#2    E2 .  G2 .
  A2:s - .  G2    .  E2 .  C#2    D2 .  D#2 .     E2 -  .  .
  E1 E1:x E2:p .   E1 E1:x D2:p E2:p  E1 E1:x E2:p .    G2:p . A2:p .
  B1 .  .  B1     .  .  D2 .     D#2 . .  .      .  .  .  .`,
  // Hold Your Breath: half-time. Long notes, a slide up to each octave, and a climb at the end
  H: `
  E1 -  -  -     -  -  -  .     .  .  E2:s - -  -  D2 -
  C#2 - -  -     -  -  -  .     B1 -  -  -     A1 -  G1 -
  G1 -  -  -     -  -  -  .     .  .  G2:s - -  -  F#2 -
  A1 -  -  -     -  -  >B1 -     -  -  .  .     A1:x . B1 D2
  E1 -  -  -     -  -  -  .     .  .  E2:s - -  -  G2 -
  F#2 - -  -     E2 -  -  .     D2 -  -  -     B1 -  A1 -
  G1 -  -  -     -  -  A1 -     -  -  -  -     B1 -  -  -
  B1 -  >C#2 -    D2 -  >D#2 -    E2 -  .  .     .  .  .  .`,
};
// The last bar of riffs B and C and of the solo is the stop: three hits and
// a fourth together, then nothing until the next bar
const STOP = "X..X ..X. X... ....";

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. In the hat grids O is an
// open-hat bark (the next closed hat chokes it); in the bell grids B and b
// are the ride's bell, o its bow.
const SNARE = ".... X... .... X...";
const GROOVES = {
  // A: the kick on the one and the "a" of one, then dodging the third beat
  A: {
    kick: ["X..x .... ..x. ....", "X..x .... .xx. ...x"],
    ghost: [".... ..o. .o.g ...o", ".o.. ..o. ...g ..o."],
    hats: ["Xoxo Xoxo Xoxo Xoxo", "Xoxo Xoxo Xoxo Xoxo"],
    barks: ["Xoxo Xoxo Xoxo XoO.", "Xoxo XoO. Xoxo Xoxo"],
  },
  // B: the ride's bell on the beats and off-beats; the hat's pedal keeps two and four
  B: {
    kick: ["X... ..x. .x.. ..x.", "X..x ..x. .x.. ...x"],
    ghost: [".o.. ...o ...o .o..", ".o.. ...o .o.. ...o"],
    bell: ["B.bo B.b. B.bo B.bb", "B.bo B.b. B.bo B.b."],
  },
  // C: busier kicks, a bark in every half-bar
  C: {
    kick: ["X..x ..x. ..x. .x..", "X..x .... .xx. ...x"],
    ghost: [".o.. ..o. .o.g ...o", ".o.. ..o. ...g .oo."],
    hats: ["Xoxo XoO. Xoxo XoO.", "Xoxo XoO. Xoxo XoO."],
  },
};
// Half-time: the snare on three, the ride's bow in eighths
const HALF = {
  kick: ["X... ...x .... ..x.", "X... .... .x.. ...."],
  snare: ".... .... X... ....",
  ghost: [".... ..o. .... .o.o", ".... .o.. ...o .o.."],
  bell: ["o.o. o.ob o.o. o.o.", "o.o. o.o. o.ob o.o."],
};
// Toms: l the low tom on F♯2; t, h and H the high tom on A2, B2 and D3, so a
// run of them falls in steps
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOM_HITS = { l: ["tomLow", 92.5 / 89.6, 0.85], t: ["tom", 110 / 108, 0.8], h: ["tom", 123.47 / 108, 0.75], H: ["tom", 146.83 / 108, 0.75] };
// The fill in the second half of riff A's last bar, where the bass leaves room
const FILL = { snare: ".... X... xo.. ....", toms: ".... .... ..Hh t.tl" };
// The drum break, bar by bar: kicks, snare (X and x on the snare, o and g
// ghosts) and toms. The fourth bar has a small fill and the eighth a run
// down the toms.
const REST = "................";
const BREAK = {
  kick: [
    "X.x. ...x ..x. .x..", "X..x ..x. .x.x ....", "X.x. ...x ..x. .x..", "X..x ..x. x... x...",
    "X.x. ...x .xx. .x..", "X..x ..x. .x.x ...x", "X.x. .x.. x.x. .x..", "X..X ..X. .... ....",
  ],
  snare: [
    ".... X..o .o.. X..o", ".o.. X.o. .... X.oo", ".... X..o .o.. X..o", ".o.. X.o. .xx. .xx.",
    ".... X..o .o.. X.oo", ".o.. X.o. ..o. X.oX", "..o. X.o. .o.o X.o.", "...x ..x. .... ....",
  ],
  toms: [REST, REST, REST, ".... .... ...H ...t", REST, REST, REST, ".... .... HHhh ttll"],
};

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in covered and opens up
const DRUM_CUTOFF = automation([[0, 2500], [4, 4000], [7.75, 8000], [8, 16000]], { exponential: true });
// The lowpass on the bass guitar: closed while it creeps in, darker for
// the half-time bridge, wide open for the solo and the getaway
const BASS_CUTOFF = automation(
  [[0, 700], [4, 800], [7.75, 1500], [8, 2200], [48, 2200], [48, 2500], [64, 2500], [64, 1300], [70, 1500], [71.75, 2200], [72, 2500]],
  { exponential: true },
);
// The bass after its compressor: held back while it creeps in, and where
// it plays alone or in long notes, which would otherwise come out louder
// than the riff with the band
const BASS_LEVEL = automation([[0, 0.55], [7, 0.6], [7.75, 0.8], [8, 1], [48, 1], [48, 0.8], [64, 0.8], [64, 0.72], [71.75, 0.72], [72, 1]]);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1.5], [95.3, 1.5], [96, 0.45]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "bass-electric"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──────┐
  //   bass, pops, dead notes ─→ bassBus (dips under the kick) ─┼→ out ─→ speakers
  //   room ────────────────────────────────────────────────────┘
  //                                              out ─→ catcher ─→ speakers
  // A kit and a plucked bass with nothing held under them are nearly all
  // attack: a fast compressor at the end catches the loudest hits, so the
  // rest can sit as loud as the other songs. (A Web Audio compressor adds
  // makeup gain of its own, 0.6 of what it takes off at full level; the
  // trim after it removes that.)
  const CATCH = { threshold: -4, ratio: 12 };
  const catchTrim = add(new Tone.Gain(Tone.dbToGain(0.6 * CATCH.threshold * (1 - 1 / CATCH.ratio))).toDestination());
  const catcher = add(new Tone.Compressor({ ...CATCH, knee: 0, attack: 0.002, release: 0.12 }).connect(catchTrim));
  const out = add(new Tone.Gain(1).connect(catcher));

  // A small, tight room
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 250, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(0.9, { bright: 6000, dark: 1500 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // The kick is the recording alone: a funk kick is short. The bass dips
  // a little under it so the two low notes don't add up.
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    duckBass(time, 0.6, 0.12);
  }

  // Snare, ghost notes and the cross-stick share a tone and the room
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 }).connect(drumBus));
  snareTone.connect(toRoom(0.16));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 150, rolloff: -24 })), snareTone);
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }));
  ghostKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 200, rolloff: -24 })), snareTone);
  const rimKit = add(kit("drums", { volume: VOLUME.rim }));
  rimKit.chain(add(new Tone.Filter({ type: "highpass", frequency: 300, rolloff: -24 })), snareTone);
  const snare = (time, velocity = 1) => snareKit.play("snare", time, velocity);
  // A ghost note: soft, a few milliseconds late, never twice alike
  const ghost = (time, bar, s, velocity) => ghostKit.play("ghost", time + late(6, bar, s, 13), velocity * (0.8 + 0.4 * hash(bar, s, 12)));

  // Hats, ride and toms sit a few milliseconds behind the beat, a different
  // amount each hit; the kick and the backbeat stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.06));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (volume, highpass, pan) => {
    const k = add(kit("drums", { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), kitTone);
    return k;
  };
  // Open hats, closed hats and the pedal share a kit, so each closes the open hat
  const hatKit = part(VOLUME.hats, 450, 0.2);
  const rideKit = part(VOLUME.ride, 350, -0.25);
  const tomKit = part(VOLUME.toms, 220, 0.15);
  tomKit.connect(toRoom(0.1));
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.6) => crashKit.play("crash", time, velocity);
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(5, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };
  // One 16th of a hat grid: closed hats by their velocity, O an open bark
  function hats(pattern, time, bar, s, level) {
    if (symbolAt(pattern, s) === "O") return hatKit.play("hatOpen", time + late(3, bar, s, 14), level * 0.62);
    const v = velocityAt(pattern, s);
    if (v) hatKit.play("hat", time + late(4, bar, s, 14), level * v * (0.6 + 0.15 * hash(bar, s, 15)));
  }
  // One 16th of a bell grid: B and b the ride's bell, o its bow; the hat's pedal on two and four
  function bells(pattern, time, bar, s, level) {
    const symbol = symbolAt(pattern, s);
    const at = time + late(4, bar, s, 27);
    if (symbol === "B") rideKit.play("bell", at, level * (0.75 + 0.1 * hash(bar, s, 28)));
    if (symbol === "b") rideKit.play("bell", at, level * (0.5 + 0.1 * hash(bar, s, 28)));
    if (symbol === "o") rideKit.play("ride", at, level * (0.55 + 0.15 * hash(bar, s, 28)));
    if (s % 8 === 4) hatKit.play("hatPedal", time + late(3, bar, s, 16), level * 0.6);
  }

  // A bar of a groove (see GROOVES and HALF). `fill` plays FILL in the
  // second half of the bar; `barks` picks the hat pattern with open hats.
  function drums(time, bar, s, groove, { backbeat = SNARE, cross = false, ghosts = true, barks = false, fill = false, level = 1 } = {}) {
    const filling = fill && s >= 8;
    const k = velocityAt(groove.kick[bar % 2], s);
    if (k && !filling) kick(time, k * level);
    const sn = velocityAt(filling ? FILL.snare : backbeat, s);
    // The backbeat on the snare, or as a cross-stick on the rim
    if (sn >= 0.8) cross ? rimKit.play("rim", time, sn * level * 0.9) : snare(time, sn * level * (0.92 + 0.08 * hash(bar, s, 11)));
    else if (sn) ghost(time, bar, s, sn * level);
    const g = velocityAt(groove.ghost[bar % 2], s);
    if (ghosts && g && !filling) ghost(time, bar, s, g * level);
    const hatPattern = barks && groove.barks ? groove.barks : groove.hats;
    if (hatPattern && !filling) hats(hatPattern[bar % 2], time, bar, s, level);
    // The hats stop for a fill: the foot closes them, so a bark before it doesn't ring on
    if (hatPattern && fill && s === 8) hatKit.play("hatPedal", time, 0.4 * level);
    if (groove.bell) bells(groove.bell[bar % 2], time, bar, s, level);
    if (filling) tomHit(symbolAt(FILL.toms, s), time, bar, s, level);
  }
  // A bar of the stop: kick and snare on its hits, a crash on the last, then nothing
  function stop(time, s, level = 1) {
    // The foot closes the hats on the first hit, or a bark from the bar before rings through the gap
    if (s === 0) hatKit.play("hatPedal", time, 0.4 * level);
    const v = velocityAt(STOP, s);
    if (!v) return;
    kick(time, v * level);
    snare(time, v * level * 0.9);
    if (s === 8) crash(time, 0.5 * level);
  }

  // ── The bass guitar ─────────────────────────────────────────
  // Three copies of one instrument: the fingered notes, the pops (louder,
  // with more of the top) and the dead notes (short and dull). They share a
  // chain: a little lift at the bottom, a lowpass that BASS_CUTOFF moves,
  // and beside it a little drive on what is above 200 Hz, darkened again
  // afterwards. The lows go round the drive, so they stay clean. A
  // compressor after both evens the fingers out, as on any funk record.
  const bassIn = add(new Tone.Gain(1));
  const bassTone = add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -24, Q: 0 }));
  const bassLevel = add(new Tone.Gain(1).connect(bassBus));
  const bassSqueeze = add(new Tone.Compressor({ threshold: -24, ratio: 4, knee: 6, attack: 0.006, release: 0.14 }).connect(bassLevel));
  bassIn.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 36, rolloff: -24 })),
    add(new Tone.Filter({ type: "lowshelf", frequency: 90, gain: 4 })),
    bassTone,
    bassSqueeze,
  );
  const driveCurve = Float32Array.from({ length: 2049 }, (_, i) => Math.tanh(2.4 * (i / 1024 - 1)) / Math.tanh(2.4));
  const drive = add(new Tone.WaveShaper(driveCurve));
  drive.oversample = "4x";
  bassTone.chain(
    add(new Tone.Filter({ type: "highpass", frequency: 200, rolloff: -24 })),
    add(new Tone.Gain(3)),
    drive,
    add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -24, Q: 0 })),
    add(new Tone.Gain(0.16)),
    bassSqueeze,
  );
  const bass = add(sampler("bass-electric", { volume: VOLUME.bass, release: 0.09 }));
  bass.connect(bassIn);
  const pop = add(sampler("bass-electric", { volume: VOLUME.pop, release: 0.07 }));
  // A pop has less bottom and a push around 1.6 kHz, where the string snaps
  pop.chain(add(new Tone.Filter({ type: "highpass", frequency: 110, rolloff: -12 })), add(new Tone.Filter({ type: "peaking", frequency: 1600, Q: 1, gain: 5 })), bassIn);
  const dead = add(sampler("bass-electric", { volume: VOLUME.dead, release: 0.03 }));
  dead.chain(add(new Tone.Filter({ type: "lowpass", frequency: 900, rolloff: -12 })), bassIn);

  // A note of a line, by its shape. The player is a few milliseconds late,
  // leans on the beats, and never hits twice alike.
  function bassNote(time, line, index, bar, s, { velocity = 1 } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    const at = time + late(5, bar, s, 31);
    const v = velocity * (s % 4 === 0 ? 1 : 0.9) * (0.86 + 0.14 * hash(bar, s, 32));
    const { shape } = event;
    if (shape === "x") return dead.triggerAttackRelease(hz(event.midi), 0.035, at, v * 0.7);
    const length = Math.max(0.07, event.length * step - 0.025);
    // [seconds, cents] from the note's start: a slide or hammer-on into it, then its slides
    // Both come from the scale's note below: a semitone under G and D, a tone under the rest
    const below = event.midi % 12 === 7 || event.midi % 12 === 2 ? -100 : -200;
    const bend = shape === "s" ? [[0, below], [0.09, 0]] : shape === "h" ? [[0, below], [0.05, below], [0.064, 0]] : [[0, 0]];
    for (const slide of event.slides) {
      const t = slide.at * step;
      bend.push([t, bend.at(-1)[1]], [Math.min(t + 0.09, length), (slide.midi - event.midi) * 100]);
    }
    const options = bend.length > 1 ? { bend } : undefined;
    if (shape === "p") pop.triggerAttackRelease(hz(event.midi), Math.min(length, step * 1.5), at, Math.min(1, v * 1.08), options);
    else bass.triggerAttackRelease(hz(event.midi), length, at, v, options);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }: section.bar counts from the
  // start of the section.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Casing the Joint: hats, kick and a cross-stick behind a lowpass; the
  // riff creeps in at 4 with the ghost notes, and a fill leads to The Plan
  function intro({ time, bar, step: s, section }) {
    const sb = section.bar;
    drums(time, bar, s, GROOVES.A, { cross: true, ghosts: sb >= 4, fill: sb === 7, level: 0.8 });
    if (sb >= 4) bassNote(time, RIFFS.A, (sb - 4) * 16 + s, bar, s, { velocity: 0.75 });
  }

  // The Plan, Lookout and Getaway (see info.sections)
  function groove({ time, bar, step: s, section }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const riff = RIFFS[section.riff];
    const level = section.quiet ? 0.9 : 1;
    if (s === 0 && pb === 0) crash(time, section.quiet && sb === 0 ? 0.4 : 0.55);
    bassNote(time, riff, pb * 16 + s, bar, s, { velocity: level });
    // The last bar of riffs B and C is the stop; riff A leaves half a bar for a fill
    if (pb === 7 && section.riff !== "A") return stop(time, s, level);
    drums(time, bar, s, GROOVES[section.groove], { barks: section.barks !== undefined && sb >= section.barks, fill: pb === 7, level });
  }

  // Break-In: the drum break. Eight bars of drums alone
  function drumBreak({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (s === 0 && sb === 0) crash(time, 0.55);
    const k = velocityAt(BREAK.kick[sb], s);
    // With the bass out the drummer leans in
    if (k) kick(time, k * 1.2);
    const sn = velocityAt(BREAK.snare[sb], s);
    if (sn >= 0.8) snare(time, sn * 1.2 * (0.92 + 0.08 * hash(bar, s, 11)));
    else if (sn) ghost(time, bar, s, sn * 1.2);
    tomHit(symbolAt(BREAK.toms[sb], s), time, bar, s, 1.2);
    // The hats stop for the run down the toms, and the foot closes them
    if (!(isLastBar(section) && s >= 8)) hats(GROOVES.C.hats[sb % 2], time, bar, s, 1);
    else if (s === 8) hatKit.play("hatPedal", time, 0.5);
  }

  // Safecracker: the bass solo. Four bars with only the hat's pedal, four
  // with a kick and ghost notes, then a cross-stick groove; the last bar
  // is the stop
  function solo({ time, bar, step: s, section }) {
    const sb = section.bar;
    bassNote(time, sb < 8 ? RIFFS.S1 : RIFFS.S2, (sb % 8) * 16 + s, bar, s);
    if (isLastBar(section)) return stop(time, s);
    if (sb < 4) {
      if (s % 8 === 4) hatKit.play("hatPedal", time + late(3, bar, s, 16), 0.6);
    } else if (sb < 8) {
      if (s % 8 === 4) hatKit.play("hatPedal", time + late(3, bar, s, 16), 0.6);
      if (s === 0) kick(time, 0.8);
      const g = velocityAt(GROOVES.A.ghost[bar % 2], s);
      if (g) ghost(time, bar, s, g);
    } else {
      drums(time, bar, s, GROOVES.A, { cross: true, level: 0.85 });
    }
  }

  // Hold Your Breath: half-time. The snare on three, the ride in eighths,
  // long bass notes; the kit fills the last half-bar back up to speed
  function halfTime({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (s === 0 && sb === 0) crash(time, 0.5);
    drums(time, bar, s, HALF, { backbeat: HALF.snare, fill: isLastBar(section), level: 0.9 });
    bassNote(time, RIFFS.H, sb * 16 + s, bar, s, { velocity: 0.6 });
  }

  // Clean Away: the riff once more, thinning out; the stop, and one last hit together
  function outro({ time, bar, step: s, section }) {
    const sb = section.bar;
    if (sb === 7) {
      if (s !== 0) return;
      kick(time, 1);
      snare(time, 0.85);
      crash(time, 0.6);
      tomHit("l", time, bar, s, 1);
      bass.triggerAttackRelease(hz(28), steps(12), time, 1);
      return;
    }
    if (sb === 6) {
      bassNote(time, RIFFS.C, 7 * 16 + s, bar, s);
      return stop(time, s);
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    const level = 1 - sb * 0.03;
    drums(time, bar, s, sb < 4 ? GROOVES.C : GROOVES.A, { ghosts: sb < 4, level });
    bassNote(time, sb < 4 ? RIFFS.C : RIFFS.A, sb * 16 + s, bar, s, { velocity: level });
  }

  const PLAY = { intro, groove, drumBreak, solo, halfTime, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [DRUM_CUTOFF, drumTone.frequency],
    [BASS_CUTOFF, bassTone.frequency],
    [BASS_LEVEL, bassLevel.gain],
    [FADE_OUT, out.gain],
  ];
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step: s }) => {
      if (bar >= info.length) return;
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

      PLAY[section.type]({ time, bar, step: s, section });
    }),
  );

  return dispose;
}
