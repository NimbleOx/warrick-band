// ─────────────────────────────────────────────────────────────
//  Candongueiro: kuduro in G♯ minor, 138 bpm, for drums and bass alone.
//
//  Named for Luanda's blue-and-white minibus taxis: packed, fast, and
//  never quite stopping. The kick is on every beat and the snare cuts
//  across it in threes and a two (sixteenths 3, 6, 11 and 14), with
//  congas, toms, shaker, a cowbell and a woodblock crowding in around
//  them and a fill every four bars. The bass instrument is an FM bass:
//  a sine whose pitch is shaken by a second sine for the first few
//  hundredths of a second of each note, so every note starts with a hard,
//  hollow "donk" and settles to a round tone. It plays short stabs locked
//  to the snare, with slides, over a clean sine sub; a second, grittier FM
//  voice answers it two octaves above the sub. About 3:43 (bar numbers
//  count from 0, like info.sections and the automation lanes; the player
//  shows +1):
//
//    0   Hail the Van    shaker, rim, cowbell and woodblock; the kick at 4, muffled, the bass with no sub
//    8   Fare Collector  the beat and the first riff, plainly; claps at 16
//    24  Squeeze In      the build: the bass gets harder, snare and toms roll, the kick stops
//    32  Candongueiro    the drop: congas, hats, the second voice answering at 40
//    48  Roundabout      percussion alone, no kick: congas, toms, cowbell, woodblock, the snare's pattern
//    56  Back Seat       the bass alone, the two voices trading bars; then the build again
//    72  Short Cut       a busier riff with octave jumps and slides, the tom groove
//    88  Full Van        both riffs, eight bars at a time, everything on
//    112 Last Stop       the kit thins out, the bass rounds off, one last hit
//
//  Harmony is the riff's own: G♯ for four bars, E for one, F♯ for one,
//  back to G♯.
//
//  The drums are recordings (a kit and hand percussion), with a synth
//  body under the recorded kick; the cowbell is the recorded hand bell
//  slowed down to G♯ and gated short. The basses are synthesized here:
//  two FM voices (Tone.FMSynth, sine on sine), each through a little drive,
//  a darkening lowpass and a highpass that leaves the bottom to the sub,
//  a sine folded into F♯1–F2. Every kick ducks all three.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `riffs` names the bass line for each 8 bars
// (see RIFFS), and the rest switch parts of the kit on (a number is the bar
// of the section where that part comes in). `kit` turns the whole kit down a
// little where everything plays at once.
export const info = {
  title: "Candongueiro",
  description:
    "Kuduro in G-sharp minor for drums and bass alone: a kick on every beat, the snare cutting across it in threes, congas, toms and cowbell crowding in, and a stabbing FM bass locked to the snare over a clean sub.",
  style: "Kuduro", // a short label for the song list
  bpm: 138,
  tags: ["playful", "bass-heavy", "global", "rhythm-section", "dance", "fable-5-2"],
  length: 128, // bars: 128 × 240 / 138 ≈ 3:43
  sections: [
    { name: "Hail the Van", start: 0, type: "intro" },
    { name: "Fare Collector", start: 8, type: "drop", riffs: ["A"], claps: 8, rim: 0, quiet: true },
    { name: "Squeeze In", start: 24, type: "build" },
    { name: "Candongueiro", start: 32, type: "drop", riffs: ["A"], claps: 0, congas: 0, hats: 0, bell: 8, answer: 8 },
    { name: "Roundabout", start: 48, type: "percussion" },
    { name: "Back Seat", start: 56, type: "breakdown" },
    { name: "Short Cut", start: 72, type: "drop", riffs: ["B"], claps: 0, toms: 0, hats: 0, rim: 0, block: 8 },
    { name: "Full Van", start: 88, type: "drop", riffs: ["B", "A", "B"], claps: 0, congas: 0, hats: 0, bell: 0, block: 8, toms: 16, answer: 8, kit: 0.84 },
    { name: "Last Stop", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
const VOLUME = { kick: -2, kickBody: -8.5, snare: -5.5, ghost: -11, clap: -15, backbeat: 2, hats: -11.5, shaker: -14, rim: -12, congas: -4.5, toms: -6, bell: -10, block: -13, crash: -19, sub: -11, donk: -3.5, growl: -8 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">A#1" slides the
// sounding note there. Written in the sub's octave; the FM bass plays it an
// octave up, and the sub folds every note into F♯1–F2.
// A note's shape (after the colon) is what the FM does:
//   h  a harder donk (more modulation)
//   o  the note opens: the modulation swells across it, a growl
//   (none) the plain donk
// The kick is on every beat, so the line starts its notes off the beats and
// lands with the snare, on sixteenths 3, 6, 11 and 14; those notes hold for
// two sixteenths, and where that runs into a kick the kick ducks them.
const RIFFS = {
  // A: a pickup into each of the snare's first two hits, then an answer
  // around its third and fourth
  A: `
  .     .     G#1   G#1:h  -     .     G#1:h -      .     .     B1    G#1:h  -     .     G#1:h -
  .     .     G#1   G#1:h  -     .     G#1:h -      .     D#2   >C#2  B1:h   -     .     A#1:h -
  .     .     G#1   G#1:h  -     .     G#1:h -      .     .     B1    G#1:h  -     .     G#1:h -
  .     .     G#1   G#1:h  -     .     G#1:h -      .     F#1   G#1   B1:h   -     C#2   D#2:o -
  .     .     E2    E2:h   -     .     E2:h  -      .     .     G#2   E2:h   -     .     E2:h  -
  .     .     F#1   F#1:h  -     .     F#1:h -      .     C#2   >D#2  F#2:h  -     .     D#2:h -
  .     .     G#1   G#1:h  -     .     G#1:h -      .     .     B1    G#1:h  -     .     G#1:h -
  .     .     G#1   G#1:h  -     .     B1:h  -      .     C#2   .     D#2:h  -     F#2   >G#2  -`,
  // B: Short Cut. The root and its octave either side of the beat, a slide
  // at the end of every bar, a long growl in the fourth
  B: `
  .     G#1   .     G#2:h  -     .     G#1:h B1     .     G#1   .     G#2:h  -     .     F#2:h >G#2
  .     G#1   .     G#2:h  -     .     G#1:h B1     .     C#2   .     D#2:h  -     .     B1:h  >A#1
  .     G#1   .     G#2:h  -     .     G#1:h B1     .     G#1   .     G#2:h  -     .     F#2:h >G#2
  .     G#1   .     G#2:h  -     .     D#2:o -      -     -     >C#2  B1:h   -     A#1   G#1:h -
  .     E2    .     E3:h   -     .     E2:h  G#2    .     E2    .     E3:h   -     .     D#2:h >E2
  .     F#1   .     F#2:h  -     .     F#1:h A#1    .     C#2   .     D#2:h  -     .     F#2:h >G#2
  .     G#1   .     G#2:h  -     .     G#1:h B1     .     G#1   .     G#2:h  -     .     F#2:h >G#2
  .     G#1   .     G#2:h  -     .     B1:h  C#2    .     D#2   .     F#2:h  G#2:o -     -     -`,
};
// Back Seat: the bass alone. A bar of stabs on the beat (there is no kick
// to stay clear of), then a bar left to the second voice
const SOLO = `
  G#1:h . .  G#1  .  .  G#1:h .   B1 .  .  G#1:h   .  .  .  .
  .  .  .  .     .  .  .  .      .  .  .  .       .  .  F#1 >G#1
  G#1:h . .  G#1  .  .  G#1:h .   C#2 . .  B1:h    .  .  .  .
  .  .  .  .     .  .  .  .      D#2:o - - -      >C#2 - B1 .
  E2:h .  .  E2   .  .  E2:h .    G#2 . .  E2:h    .  .  .  .
  .  .  .  .     .  .  .  .      .  .  .  .       .  .  D#2 >E2
  F#1:h . .  F#1  .  .  F#1:h .   A#1 . .  C#2:h   .  .  .  .
  D#2:o - -  -    -  -  -  -     >C#2 - - -       .  .  .  .`;
// The second voice, two octaves above the sub (so nothing here is written
// above F♯2). In the drops it fills the beats the riff leaves; in Back
// Seat it has every other bar to itself.
const ANSWERS = {
  A: `
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   F#2 D#2 . .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   B1 C#2 . .    .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   F#2 E2 .  .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   D#2 F#2 . .   .  .  .  .   .  .  .  .`,
  SOLO: `
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  D#2 . C#2 B1 .  .  G#1 .   .  B1 .  C#2 .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  F#2 . D#2 C#2 . .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  E2 .  D#2 B1 .  .  G#1 .   .  B1 .  E2  .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .    .  .  .  .   C#2 D#2 F#2 .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Two bars each.
const KICK = "X... x... x... x...";
// The snare: three, three and two across the kick, twice a bar; the second
// bar pushes a ghost in before the third hit and after the fourth
const SNARE = ["...X ..X. ...X ..X.", "...X ..X. ..oX ..Xo"];
// Claps double the snare's second and fourth hits
const CLAP = ".... ..X. .... ..X.";
const HATS = "..x. ..x. ..x. ..x.";
const SHAKER = "xoXo xoXo xoXo xoXo";
const RIM = [".x.. .... .x.. x...", ".x.. x... .x.. ...."];
// Congas: o an open tone (E3), S a slap on the high conga (G♯3), l the low conga (C♯3)
// (each tuned to a note of the key from what it rings at: about 137.5, 163 and 215 Hz)
const CONGAS = ["o.lS .o.l o.lS .oS.", "o.lS .o.l oSl. S.ll"];
const CONGA_HITS = { o: ["conga", 0.65, 164.81 / 163], S: ["congaHigh", 0.7, 207.65 / 215], l: ["congaLow", 0.75, 138.59 / 137.5] };
// Toms: l the low tom on F♯2; t, h and H the high tom on G♯2, B2 and D♯3, so
// a run of them has a tune
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOMS = [".l.. t..l .l.. t.h.", ".l.. t..l .lt. hHh."];
const TOM_HITS = { l: ["tomLow", 92.5 / 89.6, 0.8], t: ["tom", 103.83 / 108, 0.75], h: ["tom", 123.47 / 108, 0.7], H: ["tom", 155.56 / 108, 0.7] };
// The cowbell: X and x the low bell, h the high one. The hand bell rings
// F♯7 and C♯8; 22 semitones down that is G♯5 and D♯6, the key's root and
// fifth. The high bell is a minor third above.
const BELL = ["X.x. h.x. .h.x h...", "X.x. h.x. .h.x h.h."];
const BELL_LOW = 2 ** (-22 / 12);
const BELL_HITS = { X: [BELL_LOW, 1], x: [BELL_LOW, 0.75], h: [BELL_LOW * 2 ** (3 / 12), 0.8] };
const BLOCK = [".... x... .x.. ..x.", "..x. x... .x.. x.x."];
// Fills: from step `from` they replace the snare, toms and congas (the kick
// keeps going), and from step `roll` the snare doubles up to 32nds.
// One of BIG ends every eight bars, one of SMALL every other four.
const BIG = [
  { from: 8, snare: ".... .... x.xx xxxX", toms: ".... .... .... ....", roll: 12 },
  { from: 8, snare: ".... .... .... ..xX", toms: ".... .... HHhh ttll", roll: 16 },
  { from: 8, snare: ".... .... X.xX .xX.", toms: ".... .... .l.. l..l", roll: 14 },
];
const SMALL = [
  { from: 12, snare: ".... .... .... xxxX", toms: ".... .... .... ....", roll: 16 },
  { from: 12, snare: ".... .... .... ...X", toms: ".... .... .... Hht.", roll: 16 },
];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up; it closes a little for Back Seat
const DRUM_CUTOFF = automation(
  [[0, 5000], [4, 4000], [7, 6000], [7.75, 9000], [8, 16000], [56, 16000], [56, 4000], [64, 5000], [71.75, 9000], [72, 16000]],
  { exponential: true },
);
// How hard the donk is: the FM's modulation index at each note's start
// (it falls to a small fraction of this within a few hundredths of a second)
const FM_INDEX = automation([
  [0, 3], [8, 5], [24, 5], [31.75, 11], [32, 7], [48, 7], [56, 6], [64, 5], [71.75, 11], [72, 7.5], [88, 8], [112, 8], [120, 4], [126, 2.5],
]);
// Thins the whole mix out at the end of each build, so the drop lands harder
const MIX_HIGHPASS = automation(
  [[29, 20], [31.75, 240], [32, 20], [69, 20], [71.75, 240], [72, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 1], [126.5, 1], [128, 0.2]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, snare, kit ─→ drumBus (lowpass in the intro) ──────┐
  //   sub, donk, growl ─→ bassBus (ducks under every kick) ────┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small hard room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 280, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.0, { bright: 5500, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5500, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 420, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2500, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 16000, rolloff: -12, Q: 0.5 }).connect(out));
  const drumBus = add(new Tone.Gain(1).connect(drumTone));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick, with a short sine under it that falls to D♯2,
  // the key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }));
  kickKit.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), drumBus);
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 4,
      envelope: { attack: 0.001, decay: 0.15, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("D#2", 0.13, time, velocity);
    duckBass(time, 0.3, 0.17);
  }

  // Snare: the recorded snare, with a recorded clap on some hits (a clap is
  // all peak, so it stays well below the snare). The snare is the loudest
  // thing in a kuduro beat, so the three of them share a soft drive that
  // rounds their peaks, a lowpass at 6.5 kHz after it, and then their level
  // (`backbeat`): the hits can be loud without being spikes.
  const snareTone = add(new Tone.Gain(1));
  const backbeat = add(new Tone.Volume(VOLUME.backbeat).connect(drumBus));
  snareTone.chain(add(new Tone.Distortion({ distortion: 0.08, oversample: "4x" })), add(new Tone.Filter({ type: "lowpass", frequency: 6500, rolloff: -12 })), backbeat);
  backbeat.connect(toRoom(0.14));
  const snareKit = add(kit("drums", { volume: VOLUME.snare }));
  snareKit.chain(add(new Tone.Filter(160, "highpass")), snareTone);
  const ghostKit = add(kit("drums", { volume: VOLUME.ghost }));
  ghostKit.chain(add(new Tone.Filter(200, "highpass")), snareTone);
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(500, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), snareTone);
  // The bass lands its accents on the snare's hits, so each hit leans on the
  // bass a little, for a moment, and the two don't add up to a spike
  function snare(time, velocity = 1) {
    snareKit.play("snare", time, velocity);
    if (velocity > 0.6) duckBass(time, 0.85, 0.07);
  }
  const clap = (time, velocity = 1) => clapKit.play("clap", time + 0.003, velocity);

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit; the kick and snare stay on the grid
  const kitTone = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).connect(drumBus));
  kitTone.connect(toRoom(0.07));
  // Each part of the kit: its own copy, a highpass, and its place left to right
  const part = (name, volume, highpass, pan, into = kitTone) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), into);
    return k;
  };
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const rimKit = part("drums", VOLUME.rim, 300, 0.3);
  rimKit.connect(toEcho(0.1));
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.2);
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  tomKit.connect(toRoom(0.1));
  const blockKit = part("hand-percussion", VOLUME.block, 500, -0.4);
  blockKit.connect(toEcho(0.08));
  // The cowbell: the hand bell slowed down rings for seconds, so a gate
  // opens on each hit and shuts within a quarter of a second
  // (one kit and gate for each of its two pitches: a hit would otherwise
  // open the gate onto the other pitch, still ringing behind it)
  const bellGates = [0, 1].map(() => add(new Tone.Gain(0).connect(kitTone)));
  const bellKits = bellGates.map((gate) => part("hand-percussion", VOLUME.bell, 220, 0.35, gate));
  function cowbell(time, bar, s, level = 1) {
    const hit = BELL_HITS[symbolAt(BELL[bar % 2], s)];
    if (!hit) return;
    const at = time + late(3, bar, s, 31);
    const which = hit[0] === BELL_LOW ? 0 : 1;
    bellKits[which].play("handBell", at, level * hit[1] * (0.85 + 0.15 * hash(bar, s, 32)), { rate: hit[0], take: 0 }); // one bell of the three recorded, so its pitch holds
    const gate = bellGates[which].gain;
    gate.cancelAndHoldAtTime(at);
    gate.linearRampToValueAtTime(1, at + 0.003);
    gate.setTargetAtTime(0, at + 0.03, 0.045);
  }
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(drumBus));
  crashKit.connect(crashTone);
  crashTone.connect(toRoom(0.3));
  const crash = (time, velocity = 0.7) => crashKit.play("crash", time, velocity);
  // A reversed crash that swells up into `time`
  const swellInto = (time, length, velocity = 0.55) => crashKit.play("crash", Math.max(0, time - length), velocity, { reverse: length });
  const tomHit = (symbol, time, bar, s, level = 1) => {
    const hit = TOM_HITS[symbol];
    if (hit) tomKit.play(hit[0], time + late(4, bar, s, 23), level * hit[2] * (0.85 + 0.2 * hash(bar, s, 24)), { rate: hit[1] });
  };

  // The beat. `level` scales everything; options switch parts on and off.
  function beat(time, bar, s, { kicks = true, snares = true, claps = false, hats = false, shaker = 1, rim = false, congas = false, bell = false, block = false, toms = false, fill = null, level = 1 } = {}) {
    const b = bar % 2;
    const filling = fill && s >= fill.from;
    const k = velocityAt(KICK, s);
    if (kicks && k) kick(time, k * level);
    const sn = velocityAt(filling ? fill.snare : SNARE[b], s);
    if (snares && sn) {
      // A soft hit in the grid is a ghost note
      if (sn > 0.6) snare(time, sn * level * (filling ? 0.85 : 1));
      else ghostKit.play("ghost", time + late(4, bar, s, 11), sn * level);
    }
    // The roll: a second, softer hit half-way to the next 16th
    if (snares && filling && s >= fill.roll) snare(time + step / 2, level * (0.4 + 0.04 * (s - fill.roll)));
    if (claps && !filling && velocityAt(CLAP, s)) clap(time, level);
    if (hats && velocityAt(HATS, s)) hatKit.play("hat", time + late(3, bar, s, 14), level * (0.6 + 0.15 * hash(bar, s, 15)));
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    const r = velocityAt(RIM[b], s);
    if (rim && r) rimKit.play("rim", time + late(5, bar, s, 19), level * r * (0.7 + 0.25 * hash(bar, s, 20)));
    const conga = CONGA_HITS[symbolAt(CONGAS[b], s)];
    if (congas && conga && !filling) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
    if (bell) cowbell(time, bar, s, level);
    if (block && velocityAt(BLOCK[b], s)) blockKit.play("woodblock", time + late(4, bar, s, 25), level * (0.6 + 0.15 * hash(bar, s, 26)));
    if (filling) tomHit(symbolAt(fill.toms, s), time, bar, s, level);
    else if (toms) tomHit(symbolAt(TOMS[b], s), time, bar, s, level * 0.85);
  }
  // The fill that ends this bar of an eight-bar phrase, if any
  const fillAt = (pb, n) => (pb === 7 ? BIG[n % BIG.length] : pb === 3 ? SMALL[n % SMALL.length] : null);

  // ── The basses: a sine sub and two FM voices ────────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  // An FM bass: a sine carrier, and a sine modulator whose own envelope is
  // very short, so the modulation (the "donk") is over almost at once and
  // the note settles to a nearly pure tone. `harmonicity` is the modulator's
  // pitch against the carrier's: 2 gives hollow, odd harmonics, 1 a fuller buzz.
  // Then a little drive, a darkening lowpass, and a highpass that leaves the
  // bottom to the sub. The level is set after it all.
  function fmBass({ volume, input, harmonicity, hold, snap, drive, top, low = BASS_SPLIT }) {
    const synth = add(
      new Tone.FMSynth({
        harmonicity,
        modulationIndex: 6,
        oscillator: { type: "sine" },
        modulation: { type: "sine" },
        envelope: { attack: 0.006, decay: 0.14, sustain: 0.75, release: 0.05 },
        modulationEnvelope: { attack: 0.002, decay: snap, sustain: hold, release: 0.05 },
        volume: input,
      }),
    );
    const level = add(new Tone.Volume(volume));
    synth.chain(
      add(new Tone.Distortion({ distortion: drive, oversample: "4x" })),
      add(new Tone.Filter({ type: "lowpass", frequency: top, rolloff: -24 })),
      add(new Tone.Filter({ type: "highpass", frequency: low, rolloff: -24 })),
      level,
    );
    synth.out = level;
    return synth;
  }
  // The donk: hollow, an octave above the sub
  const donk = fmBass({ volume: VOLUME.donk, input: -6, harmonicity: 2, hold: 0.18, snap: 0.07, drive: 0.25, top: 2200 });
  donk.out.connect(bassBus);
  // The growl: fuller and grittier, two octaves above the sub, into the echo
  const growl = fmBass({ volume: VOLUME.growl, input: -6, harmonicity: 1, hold: 0.3, snap: 0.1, drive: 0.4, top: 2000, low: 200 });
  growl.out.connect(bassBus);
  growl.out.connect(toEcho(0.4));
  const VOICES = [
    { synth: sub, pitch: (m) => foldInto(m, 30) },
    { synth: donk, pitch: (m) => m + 12 },
  ];
  const GROWL_VOICE = [{ synth: growl, pitch: (m) => m + 24 }];

  // What the FM does across one note (see the shapes above RIFFS). `index`
  // is the modulation index a plain note starts with.
  function shapeDonk(shape, time, length, index) {
    const param = donk.modulationIndex.factor;
    param.cancelAndHoldAtTime(time);
    if (shape === "o") {
      // The modulator's envelope has fallen to a tenth by now, so the index
      // climbs a long way to be heard: the tone opens into a growl and closes
      param.linearRampToValueAtTime(index, time + 0.005);
      param.linearRampToValueAtTime(index * 4.5, time + length * 0.6);
      param.linearRampToValueAtTime(index * 2, time + length);
    } else {
      param.linearRampToValueAtTime(index * (shape === "h" ? 1.5 : 1), time + 0.005);
    }
  }
  // The note of a line that starts on this 16th, on the sub and the donk (or that alone)
  function bassNote(time, line, index, { fm, velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    // A note that opens gets louder as it does, so it starts a little softer
    playBass(withSub ? VOICES : VOICES.slice(1), event, time, step, { velocity: velocity * (event.shape === "o" ? 0.8 : 1), gap: 0.02 });
    shapeDonk(event.shape, time, event.length * step, fm);
  }
  // A long note on the sub alone
  function subHold(time, midi, sixteenths, velocity) {
    playBass(VOICES.slice(0, 1), { midi, length: sixteenths, slides: [] }, time, step, { velocity, gap: 0.05 });
  }
  function answerNote(time, line, index, velocity = 0.9) {
    const event = line && bassAt(line, index);
    if (event) playBass(GROWL_VOICE, event, time, step, { velocity, gap: 0.025 });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, fm }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it, and fm is
  // how hard the donk is just now.
  const isLastBar = (section) => section.bar === section.bars - 1;
  const from = (bar, sb) => bar !== undefined && sb >= bar;

  // Hail the Van: shaker, rim, cowbell, then woodblock; at 4 the kick, muffled, the
  // snare's pattern as ghosts, and the riff with no sub
  function intro({ time, bar, step: s, section, fm }) {
    const sb = section.bar;
    beat(time, bar, s, { kicks: sb >= 4, snares: sb === 7, rim: true, bell: true, block: sb >= 2, fill: sb === 7 ? BIG[0] : null, level: 0.85 });
    if (sb >= 4 && sb < 7 && velocityAt(SNARE[bar % 2], s)) ghostKit.play("ghost", time + late(4, bar, s, 12), 0.5);
    if (sb >= 4) bassNote(time, RIFFS.A, (sb - 4) * 16 + s, { fm, velocity: 0.8, withSub: false });
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // The eight bars of a build (Squeeze In, and the second half of Back
  // Seat): the riff, harder and harder; snare and toms roll; for the last two
  // bars the kick stops and one long note bends up an octave into a breath
  function buildBars({ time, bar, step: s, fm }, b, progress) {
    const last = b === 7;
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    if (b < 6) {
      bassNote(time, RIFFS.A, b * 16 + s, { fm, velocity: 0.85 + 0.15 * progress });
    } else if (b === 6 && s === 0) {
      // The donk climbs an octave, opening as it goes; the sub holds the root
      playBass(VOICES.slice(1), { midi: 32, length: 28, slides: [{ at: 4, midi: 44 }] }, time, step, { velocity: 0.95, gap: 0.03, glide: steps(22) });
      subHold(time, 32, 28, 0.8);
      shapeDonk("o", time, steps(28), fm * 0.6);
    }
    beat(time, bar, s, { kicks: b >= 1 && b < 6, snares: b < 4, rim: true, hats: b >= 2, bell: b < 6, level: 0.9 });
    // The snare: quarters, eighths, then sixteenths, louder all the way
    const every = b < 4 ? 0 : b < 6 ? 4 : b < 7 ? 2 : 1;
    if (every && s % every === 0) snare(time, 0.35 + 0.5 * progress);
    // The toms climb under it for the last two bars
    if (b >= 6 && s % 2 === 0) tomHit(["l", "l", "t", "t", "h", "h", "H", "H"][(b - 6) * 4 + Math.floor(s / 4)], time, bar, s, 0.7 + 0.3 * progress);
  }
  function build(ctx) {
    buildBars(ctx, ctx.section.bar, ctx.progress);
  }

  // Fare Collector, Candongueiro, Short Cut and Full Van (see info.sections)
  function drop({ time, bar, step: s, section, fm }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const phrase = Math.floor(sb / 8);
    const riff = section.riffs[phrase % section.riffs.length];
    const next = info.sections[section.index + 1]?.type;
    // Into Roundabout the band stops half a bar early, but for a tom run
    const leaving = isLastBar(section) && next === "percussion";

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.5);
    if (leaving && s >= 8) {
      if (s === 8) {
        sub.triggerRelease(time);
        donk.triggerRelease(time);
        swellInto(time + steps(8), steps(8), 0.5);
      }
      tomHit(symbolAt(".... .... H.h. t.ll", s), time, bar, s, 0.9);
      return;
    }
    beat(time, bar, s, {
      claps: from(section.claps, sb),
      hats: from(section.hats, sb),
      rim: from(section.rim, sb),
      congas: from(section.congas, sb),
      bell: from(section.bell, sb),
      block: from(section.block, sb),
      toms: from(section.toms, sb),
      fill: fillAt(pb, phrase + section.index),
      level: section.quiet ? 0.9 : (section.kit ?? 1),
    });
    bassNote(time, RIFFS[riff], index, { fm, velocity: section.quiet ? 0.9 : 1 });
    if (from(section.answer, sb)) answerNote(time, ANSWERS[riff], index);
  }

  // Roundabout: percussion alone, no kick and no bass. Congas and the snare's
  // pattern, toms at 2, cowbell and woodblock at 4
  function percussion({ time, bar, step: s, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (s === 0 && sb === 0) crash(time, 0.5);
    beat(time, bar, s, { kicks: false, congas: true, rim: true, toms: sb >= 2, bell: sb >= 4, block: sb >= 4, fill: last ? BIG[1] : sb === 3 ? SMALL[0] : null, level: 1.3 });
    // A low tom on the one where the kick was
    if (s === 0) tomHit("l", time, bar, s, 1);
  }

  // Back Seat: the bass alone, the donk and the growl trading bars; from bar 4
  // a shaker, and the rim counting the snare's pattern; then the build again
  function breakdown(ctx) {
    const { time, bar, step: s, section, fm } = ctx;
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (sb >= 8) return buildBars(ctx, sb - 8, (sb - 8 + s / 16) / 8);
    bassNote(time, SOLO, sb * 16 + s, { fm, velocity: 0.95 });
    answerNote(time, ANSWERS.SOLO, sb * 16 + s);
    if (sb < 4) return;
    const sh = velocityAt(SHAKER, s);
    if (sh) shakerKit.play("shaker", time + late(4, bar, s, 17), 0.6 * sh);
    if (velocityAt(SNARE[bar % 2], s) > 0.6) rimKit.play("rim", time + late(4, bar, s, 19), 0.8);
  }

  // Last Stop: the first riff with the kit thinning and the donk rounding off, then one last hit
  function outro({ time, bar, step: s, section, fm }) {
    const sb = section.bar;
    if (sb >= 14) {
      if (sb > 14 || s !== 0) return;
      // The last hit: kick, snare, crash, a low tom, and the bass on G♯, left to ring
      crash(time, 0.55);
      kick(time, 0.9);
      snare(time, 0.8);
      tomHit("l", time, bar, s, 0.9);
      playBass(VOICES, { midi: 32, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      shapeDonk("h", time, steps(20), 5);
      return;
    }
    if (s === 0 && sb % 8 === 0) crash(time, 0.5);
    const level = 1 - Math.max(0, sb - 8) * 0.04;
    beat(time, bar, s, { claps: sb < 4, hats: sb < 8, congas: sb < 8, bell: sb < 4, rim: sb >= 8, snares: sb < 12, shaker: sb < 12 ? 1 : 0.6, fill: sb === 13 ? BIG[2] : fillAt(sb % 8, 1), level });
    bassNote(time, RIFFS.A, (sb % 8) * 16 + s, { fm, velocity: 0.95, withSub: sb < 12 });
  }

  const PLAY = { intro, build, drop, percussion, breakdown, outro };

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
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, fm: FM_INDEX(position) });
    }),
  );

  return dispose;
}
