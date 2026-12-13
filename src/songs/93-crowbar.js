// ─────────────────────────────────────────────────────────────
//  Crowbar: dance-punk in G minor (with the blues flat fifth), 122 bpm,
//  for drums and bass alone.
//
//  A disco-punk beat and one overdriven bass guitar. The kick is on every
//  beat, the snare on two and four, the open hat barks on the off-beats
//  and a cowbell plays across them. The bass guitar's riff is the hook:
//  it jumps between octaves in eighths and sixteenths, through drive and
//  then a lowpass that opens and closes on every note like a wah pedal,
//  over a clean sine sub. The same bass guitar answers itself two octaves
//  up, through an echo. Every sixteen bars the whole band cuts out for
//  half a bar or more and slams back. About four minutes (bar numbers count from
//  0, like info.sections and the automation lanes; the player shows +1):
//
//    0   Cold Steel   kick, hats and cowbell behind a lowpass; the riff at 4, muffled, no sub
//    8   Pry          the riff and the disco beat, plainly
//    24  Splinter     cowbell and drums alone: sixteenths on the hat, congas, tuned toms
//    32  Crowbar      the drop: the wah wide, sixteenths on the hat; shaker, claps, cowbell and the answers at 40
//    48  Leverage     a second riff pumping octaves in eighths, climbing B♭, C, D♭, D; congas
//    64  Bare Hands   the bass guitar alone, with stops; then the kit creeps back and builds
//    80  Door Off     the busiest riff, all sixteenths; the hats bark, toms under it
//    96  Full Swing   the hook and the busy riff, eight bars each, everything on
//    112 Drop It      the kit thins, two more stops, one last hit
//
//  Harmony is the riff's own: G minor pentatonic with the flat fifth
//  (G B♭ C D♭ D F), on G with two bars of C in the middle of each eight.
//
//  The drums are recordings (a kit and hand percussion) with synth bodies
//  under the kick and snare, pushed a little through drive as one bus.
//  The cowbell is the recorded hand bell slowed down two octaves and gated
//  short. The bass instrument is a recorded bass guitar ("bass-electric"),
//  played an octave above the sub; the sub is a sine folded into F1–E2.
//  Every kick ducks the basses.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, sectionAt, steps } from "../lib/music.js";
import { roomImpulse } from "../lib/room.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";
import { BASS_SPLIT, bassAt, ducker, foldInto, hash, hz, late, playBass, subBass, symbolAt, velocityAt } from "../lib/bass-music.js";

// The drops share one function: `riffs` names the bass line for each 8 bars
// (see RIFFS), `groove` the beat (see GROOVES), `bell` the bar the cowbell
// comes in, and `stop` the 16th where the band cuts out in the eighth bar.
// Shaker, claps, toms and the answers come in for a drop's second eight bars.
export const info = {
  title: "Crowbar",
  description:
    "Dance-punk in G minor for drums and bass alone: a disco beat with barking hats and a cowbell, and an overdriven bass guitar whose octave-jumping riff opens and closes like a wah pedal over a clean sub.",
  style: "Dance-punk", // a short label for the song list
  bpm: 122,
  tags: ["playful", "bass-heavy", "rhythm-section", "dance", "groovy", "fable-5-2"],
  length: 120, // bars: 120 × 240 / 122 ≈ 3:56
  sections: [
    { name: "Cold Steel", start: 0, type: "intro" },
    { name: "Pry", start: 8, type: "drop", riffs: ["A"], groove: "A", stop: 8, quiet: true },
    { name: "Splinter", start: 24, type: "drums" },
    { name: "Crowbar", start: 32, type: "drop", riffs: ["A"], groove: "B", stop: 8, bell: 8, shaker: true, claps: true, answer: true },
    { name: "Leverage", start: 48, type: "drop", riffs: ["B"], groove: "A", stop: 4, bell: 0, congas: true, claps: true, answer: true },
    { name: "Bare Hands", start: 64, type: "breakdown" },
    { name: "Door Off", start: 80, type: "drop", riffs: ["C"], groove: "C", stop: 8, bell: 0, toms: true, claps: true },
    { name: "Full Swing", start: 96, type: "drop", riffs: ["A", "C"], groove: "C", stop: 4, bell: 0, shaker: true, congas: true, toms: true, claps: true, answer: true },
    { name: "Drop It", start: 112, type: "outro" },
  ],
};

// Levels in dB, all on one line: the first place to look when balancing.
// (The measuring harness solos and mutes parts by rewriting this line.)
// `drums` is the whole kit's level after its drive; the others are how hard each part hits it.
const VOLUME = { kick: -2, kickBody: -8, snare: -5, snareBody: -12, clap: -15, ghost: -12, hats: -13, shaker: -16, congas: -9, toms: -7, bell: -9, crash: -19, drums: 6, sub: -12, bass: -9.5, answer: -10 };

// ── The bass lines ───────────────────────────────────────────
// One note per 16th, eight bars: "-" holds, "." rests, ">D2" slides the
// sounding note there. Written in the sub's octave; the bass guitar plays
// it an octave up, and the sub folds every note into F1–E2 (so an octave
// jump on the guitar is the same note struck again on the sub).
// A note's shape (after the colon) is what the wah does:
//   y  "wow": closed, opens, closes again     d  opens at once and falls
//   u  opens slowly across the note           w  rocks in eighths
//   (none) a quack: opens with the pluck and settles
const RIFFS = {
  // A: the hook. The root bouncing to its octave, a gap on each backbeat for
  // the snare; every other bar the second half climbs to the flat fifth and
  // slides into the fifth, or holds a long "wow" and runs down
  A: `
  G1 G1 G2 G1  .  G1 G2 .    G1 G1 G2 G1   .  F2 G2 .
  G1 G1 G2 G1  .  G1 G2 .    Bb1 Bb1 Bb2 C2 . C3 Db2 >D2
  G1 G1 G2 G1  .  G1 G2 .    G1 G1 G2 G1   .  F2 G2 .
  G1 G1 G2 G1  .  G1 G2 .    D2:y - -  -   F2 D2 C2 Bb1
  C2 C2 C3 C2  .  C2 C3 .    C2 C2 C3 C2   .  Bb1 C2 .
  C2 C2 C3 C2  .  C2 C3 .    Db2 Db2 Db3 D2 . D3 F2 >G2
  G1 G1 G2 G1  .  G1 G2 .    G1 G1 G2 G1   .  F2 G2 .
  G1 G1 G2 G1  .  G1 G2 .    Bb1 Bb1 Bb2 C2 . Db2 >D2 F2`,
  // B: Leverage. Octaves pumping in eighths with a sixteenth pushed in before
  // each third beat, a long sliding note in bars 2 and 4; then the line
  // climbs B♭, C, D♭, D
  B: `
  G1 .  G2 .   G1 .  G2 G2   G1 .  G2 .    F1 .  F2 G2
  G1 .  G2 .   G1 .  G2 G2   Bb1:y - - >C2 -  .  D2 F2
  G1 .  G2 .   G1 .  G2 G2   G1 .  G2 .    F1 .  F2 G2
  G1 .  G2 .   G1 .  G2 G2   Db2:y - - >D2 -  .  F2:d -
  Bb1 . Bb2 .  Bb1 . Bb2 Bb2 Bb1 . Bb2 .   Bb1 . C2 D2
  C2 .  C3 .   C2 .  C3 C3   C2 .  C3 .    C2 .  D2 F2
  Db2 . Db3 .  Db2 . Db3 Db3 D2 .  D3 .    D2 .  D3 D3
  F2:u - - -   -  -  >G2 -   G1 .  G2 .    G1 G2 G1 G2`,
  // C: Door Off. All sixteenths: the root and its octave as a pedal, and one
  // note in four climbing B♭, C, D♭ and sliding into D
  C: `
  G1 G1 G2 G1  Bb1 G1 G2 G1  C2 G1 G2 G1   Db2 >D2 F2 G2
  G1 G1 G2 G1  F2 G1 G2 G1   D2 G1 G2 G1   Db2 >C2 Bb1 .
  G1 G1 G2 G1  Bb1 G1 G2 G1  C2 G1 G2 G1   Db2 >D2 F2 G2
  G1 G1 G2 G1  Bb1 G1 G2 G1  D2:y - -  -   F2 D2 C2 Bb1
  C2 C2 C3 C2  F2 C2 C3 C2   G2 C2 C3 C2   Bb1 >C2 F2 G2
  C2 C2 C3 C2  F2 C2 C3 C2   Bb1 C2 C3 C2  Db2 >D2 F2 .
  G1 G1 G2 G1  Bb1 G1 G2 G1  C2 G1 G2 G1   Db2 >D2 F2 G2
  D2 D2 D3 D2  .  D2 D3 .    Db2 Db2 Db3 Db2 C2 C3 Bb1 >G1`,
};
// Bare Hands: the hook taken apart, with whole half-bars of silence in it
const SOLO = `
  G1 G1 G2 G1  .  G1 G2 .    G1 G1 G2 G1   .  F2 G2 .
  G1 G1 G2 G1  .  G1 G2 .    .  .  .  .    .  .  .  .
  G1 G1 G2 G1  .  G1 G2 .    Bb1 Bb1 Bb2 C2 . C3 Db2 >D2
  .  .  .  .   .  .  .  .    D2:y - -  -   F2 D2 C2 Bb1
  G1:w - - -   -  -  -  -    G2:d - F2 D2  .  Db2 >C2 Bb1
  G1 G1 G2 G1  .  G1 G2 .    .  .  .  .    F1 .  G1 .
  Bb1 . Bb2 .  C2 .  C3 .    Db2 . Db3 .   D2 .  D3 .
  G1:w - - -   -  -  -  -    D2:u - -  -   -  -  .  .`;
// The bass guitar's answers, two octaves above the sub (so nothing here is
// written above G2): single plucks in the riffs' gaps, into the echo.
const ANSWERS = {
  A: `
  .  .  .  .   .  .  .  D2    .  .  .  .   .  .  .  F2
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  D2    .  .  .  .   .  .  .  G2
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  F2    .  .  .  .   .  .  .  G2
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  D2    .  .  .  .   F2 .  .  G2
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .`,
  B: `
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  F2  .  G2 .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  F2  .  G2 .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .     .  .  .  D2  .  F2 .  .
  .  .  .  .   .  .  .  .     .  .  .  F2  .  G2 .  .
  .  .  .  .   .  .  .  .     .  .  .  .   .  .  .  .
  .  .  .  .   .  .  .  .     .  D2 .  F2  .  .  .  .`,
};

// ── Drums ────────────────────────────────────────────────────
// X accent, x hit, o ghost, g the softest ghost. Each beat is two bars
// long, the kick on every beat and the snare on two and four. `open` is the
// open hat, which the next closed hat chokes: the sooner, the shorter the bark.
const GROOVES = {
  // A: disco. Open hats on the off-beats, closed on the beat
  A: {
    kick: ["X... x... x... x...", "X... x... x... x..."],
    snare: [".... X... .... X...", ".... X... .... X..."],
    ghost: [".... ...g .... ..o.", ".... ...g .o.. ...."],
    hats: ["o... o... o... o...", "o... o... o... o..."],
    open: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. ..x."],
  },
  // B: sixteenths on the closed hat, a bark before the bar line, one pushed kick
  B: {
    kick: ["X... x... x... x...", "X... x... x... x.x."],
    snare: [".... X... .... X...", ".... X... .... X..o"],
    ghost: [".... ..o. .... ...g", ".... ..g. .o.. ...."],
    hats: ["Xoxo Xoxo Xoxo Xo.o", "Xoxo Xo.o Xoxo Xo.o"],
    open: [".... .... .... ..x.", ".... ..x. .... ..x."],
  },
  // C: Door Off. The open hat choked a 16th later every time, more ghosts
  C: {
    kick: ["X... x... x... x...", "X... x... x..x x..."],
    snare: [".... X... .... X...", ".... X... .... X..."],
    ghost: [".... ...o .o.. ...o", ".... ...o .o.. .o.."],
    hats: ["x..o x..o x..o x..o", "x..o x..o x..o x..o"],
    open: ["..x. ..x. ..x. ..x.", "..x. ..x. ..x. ..x."],
  },
};
const SHAKER = "goxo goxo goxo goXo";
// The cowbell: three, three and two across the beat, on two pitches (X and x
// the low bell, h the high one)
const BELL = ["X..h ..x. X..h ..x.", "X..h ..x. X.h. x.h."];
// The hand bell (the first of its three recordings: the others are other
// bells) rings F♯7 and C♯8 with a C♯6 under them; 23 semitones
// down that is G5 and D6, the key's root and fifth, about where a cowbell
// sits. The high bell is a minor third above: B♭ and F.
const BELL_LOW = 2 ** (-23 / 12);
const BELL_HITS = { X: [BELL_LOW, 1], x: [BELL_LOW, 0.75], h: [BELL_LOW * 2 ** (3 / 12), 0.8] };
// Congas: o an open tone (F3), S a slap on the high conga (B♭3), l the low conga (D3)
// (each tuned to a note of the key from what it rings at: about 137.5, 163 and 215 Hz)
const CONGAS = [".... ..o. ...S .l..", "..o. ...S ..o. l.l."];
const CONGA_HITS = { o: ["conga", 0.65, 174.61 / 163], S: ["congaHigh", 0.7, 233.08 / 215], l: ["congaLow", 0.75, 146.83 / 137.5] };
// Toms: l the low tom on F2; t, h and H the high tom on A2, C3 and D3, so a
// run of them has a tune
// (tuned to the key from what the recordings ring at: the low tom about 89.6 Hz, the high tom 108)
const TOMS = [".... .... .... ..tl", "...l .... ..h. .t.l"];
const TOM_HITS = { l: ["tomLow", 87.31 / 89.6, 0.8], t: ["tom", 110 / 108, 0.75], h: ["tom", 130.81 / 108, 0.7], H: ["tom", 146.83 / 108, 0.7] };
// Tight fills for the second half of a phrase's last bar (only steps 8–15
// are read); the kick keeps its beats under them
const FILLS = [
  { kick: ".... .... x... x...", snare: ".... .... .... ....", toms: ".... .... HHhh ttll" },
  { kick: ".... .... x... x...", snare: ".... .... x.xx ....", toms: ".... .... .... Hhtl" },
  { kick: ".... .... x... x...", snare: ".... .... x.xx x.xX", toms: ".... .... .l.. .l.." },
];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// The kit comes in muffled and opens up. It never goes above 7.5 kHz: the
// drive in front of this filter makes highs of its own.
const DRUM_CUTOFF = automation([[0, 700], [4, 1100], [7, 3000], [7.75, 5500], [8, 7500]], { exponential: true });
// Where the wah rests; the notes' shapes move around it
const BASS_CUTOFF = automation(
  [
    [0, 150], [4, 170], [8, 330], [24, 330], [32, 420], [48, 450], [64, 360], [72, 260], [79.75, 850],
    [80, 470], [96, 500], [112, 460], [118, 200],
  ],
  { exponential: true },
);
// Thins the whole mix out just before the two big drops, so they land harder
const MIX_HIGHPASS = automation(
  [[30.5, 20], [31.75, 200], [32, 20], [77, 20], [79.75, 240], [80, 20]],
  { exponential: true },
);
// The last hit fades under its own ring (the level before the fade is the song's overall trim)
const FADE_OUT = automation([[0, 0.9], [118.5, 0.9], [120, 0.18]], { exponential: true });

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion", "bass-electric"].map(loadSamples));

export function createSong() {
  const { add, dispose } = collector();
  const step = steps(1);

  // ── Mixing ──────────────────────────────────────────────────
  //   the kit ─→ drumBus ─→ drive ─→ lowpass ─→ level ─────────┐
  //   crash (clean) ───────────────────────────────────────────┤
  //   sub, bass guitar, answer ─→ bassBus (ducks under kicks) ─┼→ out ─→ mixHighpass ─→ speakers
  //   room, echo ──────────────────────────────────────────────┘
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // A small hard room, and an echo, fed by send gains
  const roomIn = add(new Tone.Filter({ type: "highpass", frequency: 280, rolloff: -24 }));
  const room = add(new Tone.Convolver(roomImpulse(1.1, { bright: 5000, dark: 1200 })));
  roomIn.chain(room, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), out);
  const toRoom = (amount) => add(new Tone.Gain(amount).connect(roomIn));

  const echoIn = add(new Tone.Filter({ type: "highpass", frequency: 420, rolloff: -24 }));
  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.3, wet: 1 }));
  echoIn.chain(echo, add(new Tone.Filter({ type: "lowpass", frequency: 2400, rolloff: -12 })), out);
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echoIn));

  // The whole kit goes through one soft drive, like a live kit through a desk
  // turned up too far: it rounds the kick's and snare's peaks and brings the
  // ghosts and hats up between them. The drive sets its own output level, so
  // the kit's level is set after it; the lowpass after it keeps the tops dark.
  const drumBus = add(new Tone.Gain(1));
  const drumDrive = add(new Tone.Distortion({ distortion: 0.07, oversample: "4x" }));
  const drumTone = add(new Tone.Filter({ type: "lowpass", frequency: 7500, rolloff: -12, Q: 0.5 }));
  const drumLevel = add(new Tone.Volume(VOLUME.drums));
  drumBus.chain(drumDrive, drumTone, drumLevel, out);
  drumLevel.connect(toRoom(0.06));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const duckBass = ducker(bassBus.gain);

  // ── Drums ───────────────────────────────────────────────────
  // Kick: the recorded kick with a short sine under it that falls to D2, the
  // key's fifth (on the root it would sum with the sub into peaks)
  const kickKit = add(kit("drums", { volume: VOLUME.kick }).connect(drumBus));
  const kickBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.03,
      octaves: 3.5,
      envelope: { attack: 0.001, decay: 0.16, sustain: 0, release: 0.04 },
      volume: VOLUME.kickBody,
    }).connect(drumBus),
  );
  function kick(time, velocity = 1) {
    kickKit.play("kick", time, velocity);
    kickBody.triggerAttackRelease("D2", 0.14, time, velocity);
    duckBass(time, 0.35, 0.16);
  }

  // Snare: the recorded snare with a pitched body under it to fatten it, and
  // in the drops a recorded clap on top (a clap is all peak, so it stays low)
  const snareKit = add(kit("drums", { volume: VOLUME.snare }).connect(drumBus));
  const snareBody = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.012,
      octaves: 1.4,
      envelope: { attack: 0.001, decay: 0.12, sustain: 0, release: 0.04 },
      volume: VOLUME.snareBody,
    }).connect(drumBus),
  );
  const clapKit = add(kit("hand-percussion", { volume: VOLUME.clap }));
  clapKit.chain(add(new Tone.Filter(600, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), drumBus);
  function snare(time, velocity = 1, withClap = false) {
    snareKit.play("snare", time, velocity);
    snareBody.triggerAttackRelease("D3", 0.1, time, velocity);
    if (withClap && velocity > 0.6) clapKit.play("clap", time + 0.004, velocity);
  }

  // The rest of the kit sits a few milliseconds behind the beat, a different
  // amount each hit, like a drummer; the kick and snare stay on the grid.
  // Each part: its own copy, a highpass, and its place left to right.
  const part = (name, volume, highpass, pan, into = drumBus) => {
    const k = add(kit(name, { volume }));
    k.chain(add(new Tone.Filter({ type: "highpass", frequency: highpass, rolloff: -24 })), add(new Tone.Panner(pan)), into);
    return k;
  };
  const ghostKit = part("drums", VOLUME.ghost, 200, 0);
  // Closed, open and pedal hats share a kit, so a closed hat chokes the open one
  const hatKit = part("drums", VOLUME.hats, 450, 0.15);
  const shakerKit = part("hand-percussion", VOLUME.shaker, 600, -0.3);
  const congaKit = part("hand-percussion", VOLUME.congas, 220, -0.2);
  const tomKit = part("drums", VOLUME.toms, 220, 0.2);
  // The cowbell: the hand bell slowed down rings for seconds, so a gate opens
  // on each hit and shuts within a quarter of a second
  // (one kit and gate for each of its two pitches: a hit would otherwise
  // open the gate onto the other pitch, still ringing behind it)
  const bellGates = [0, 1].map(() => add(new Tone.Gain(0).connect(drumBus)));
  const bellKits = bellGates.map((gate) => part("hand-percussion", VOLUME.bell, 220, 0.25, gate));
  function cowbell(time, bar, s, level = 1) {
    const hit = BELL_HITS[symbolAt(BELL[bar % 2], s)];
    if (!hit) return;
    const at = time + late(3, bar, s, 19);
    const which = hit[0] === BELL_LOW ? 0 : 1;
    bellKits[which].play("handBell", at, level * hit[1] * (0.85 + 0.15 * hash(bar, s, 20)), { rate: hit[0], take: 0 });
    const gate = bellGates[which].gain;
    gate.cancelAndHoldAtTime(at);
    gate.linearRampToValueAtTime(1, at + 0.003);
    gate.setTargetAtTime(0, at + 0.03, 0.05);
  }
  // The crash stays out of the drive (it would smear under every kick)
  const crashKit = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }).connect(out));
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
  // `fill` replaces the snare, hats, congas and toms in the second half of the bar.
  function beat(time, bar, s, { groove = "A", kicks = true, snares = true, ghosts = true, hats = 1, shaker = 0, congas = false, bell = false, toms = false, claps = false, fill = null, level = 1 } = {}) {
    const g = GROOVES[groove];
    const b = bar % 2;
    if (fill && s >= 8) {
      const k = velocityAt(fill.kick, s);
      if (kicks && k) kick(time, k * level);
      const sn = velocityAt(fill.snare, s);
      if (sn) snare(time, sn * level * 0.9);
      tomHit(symbolAt(fill.toms, s), time, bar, s, level);
      // The pedal closes an open hat left ringing from the first half
      if (s === 8 && hats > 0) hatKit.play("hatPedal", time, 0.4 * level);
    } else {
      const k = velocityAt(g.kick[b], s);
      if (kicks && k) kick(time, k * level);
      const sn = velocityAt(g.snare[b], s);
      if (snares && sn) {
        // The backbeat is a full hit; a soft one in the grid is a ghost
        if (sn > 0.6) snare(time, sn * level, claps);
        else ghostKit.play("ghost", time + late(4, bar, s, 11), sn * level);
      }
      const gh = velocityAt(g.ghost[b], s);
      if (ghosts && gh) ghostKit.play("ghost", time + late(6, bar, s, 12), gh * level * (0.85 + 0.3 * hash(bar, s, 13)));
      const open = velocityAt(g.open[b], s);
      const h = velocityAt(g.hats[b], s);
      if (hats > 0 && open) hatKit.play("hatOpen", time + late(3, bar, s, 14), hats * level * (0.55 + 0.1 * hash(bar, s, 15)));
      else if (hats > 0 && h) hatKit.play("hat", time + late(3, bar, s, 15), hats * level * h * (0.6 + 0.2 * hash(bar, s, 16)));
      const conga = CONGA_HITS[symbolAt(CONGAS[b], s)];
      if (congas && conga) congaKit.play(conga[0], time + late(5, bar, s, 21), level * conga[1] * (0.85 + 0.2 * hash(bar, s, 22)), { rate: conga[2] });
      if (toms) tomHit(symbolAt(TOMS[b], s), time, bar, s, level * 0.85);
    }
    const sh = velocityAt(SHAKER, s);
    if (shaker && sh) shakerKit.play("shaker", time + late(4, bar, s, 17), shaker * level * sh * (0.75 + 0.25 * hash(bar, s, 18)));
    if (bell) cowbell(time, bar, s, level);
  }

  // ── The basses: a sine sub and the bass guitar ──────────────
  const sub = add(subBass({ volume: VOLUME.sub }));
  sub.connect(bassBus);
  const SUB_VOICE = [{ synth: sub, pitch: (m) => foldInto(m, 29) }];

  // A recorded bass guitar through drive, then the wah (a resonant lowpass the
  // notes move), a darkening lowpass, and a highpass that leaves the bottom to
  // the sub. The drive evens out whatever goes in, so `input` only says how
  // hard the bass hits it and the level is set after it all.
  function driven({ volume, input, drive, cutoff, q, top, low = BASS_SPLIT }) {
    const guitar = add(sampler("bass-electric", { release: 0.07, volume: input }));
    const wah = add(new Tone.Filter({ type: "lowpass", frequency: cutoff, rolloff: -24, Q: q }));
    const level = add(new Tone.Volume(volume));
    guitar.chain(
      add(new Tone.Distortion({ distortion: drive, oversample: "4x" })),
      wah,
      add(new Tone.Filter({ type: "lowpass", frequency: top, rolloff: -24 })),
      add(new Tone.Filter({ type: "highpass", frequency: low, rolloff: -24 })),
      level,
    );
    return { guitar, wah, out: level };
  }
  const bass = driven({ volume: VOLUME.bass, input: 0, drive: 0.6, cutoff: 420, q: 2.5, top: 2200 });
  bass.out.connect(bassBus);
  // The same bass guitar two octaves above the sub, with less drive, into the echo
  const answer = driven({ volume: VOLUME.answer, input: -8, drive: 0.2, cutoff: 700, q: 3, top: 2300, low: 180 });
  answer.out.connect(bassBus);
  answer.out.connect(toEcho(0.45));

  // A line's note on a bass guitar, `up` semitones above where it is written.
  // A recording can't glide like a synth, so a slide bends the string instead.
  function pluck(guitar, event, time, up, velocity, glide = 0.07) {
    const length = Math.max(0.06, event.length * step - 0.015);
    let bend;
    if (event.slides.length) {
      bend = [[0, 0]];
      let from = 0;
      for (const slide of event.slides) {
        const start = slide.at * step;
        const cents = (slide.midi - event.midi) * 100;
        bend.push([start, from], [Math.max(start + 0.005, Math.min(start + glide, length)), cents]);
        from = cents;
      }
    }
    guitar.triggerAttackRelease(hz(event.midi + up), length, time, velocity, { bend });
  }

  // What the wah does across one note (see the shapes above RIFFS)
  function shapeWah(shape, time, length, base) {
    const param = bass.wah.frequency;
    // Never past 2.2 kHz: the resonance sweeping higher sounds like clicks
    const open = Math.min(base * 4.5, 2200);
    const shut = base * 0.55;
    param.cancelAndHoldAtTime(time);
    if (shape === "y") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open, time + length * 0.4);
      param.exponentialRampToValueAtTime(shut * 1.2, time + length);
    } else if (shape === "d") {
      param.linearRampToValueAtTime(open, time + 0.014);
      param.exponentialRampToValueAtTime(shut, time + length);
    } else if (shape === "u") {
      param.linearRampToValueAtTime(shut, time + 0.006);
      param.exponentialRampToValueAtTime(open * 0.8, time + length);
    } else if (shape === "w") {
      const period = 2 * step;
      param.linearRampToValueAtTime(shut, time + 0.006);
      for (let t = 0; t + period / 2 <= length + 1e-6; t += period) {
        param.exponentialRampToValueAtTime(open * 0.8, time + t + period / 2);
        param.exponentialRampToValueAtTime(shut, time + Math.min(length, t + period));
      }
    } else {
      param.linearRampToValueAtTime(base * 3, time + 0.006);
      param.setTargetAtTime(base, time + 0.01, 0.05);
    }
  }
  // The note of a line that starts on this 16th, on the bass guitar and the sub (or the guitar alone)
  function bassNote(time, line, index, { base, velocity = 1, withSub = true } = {}) {
    const event = bassAt(line, index);
    if (!event) return;
    pluck(bass.guitar, event, time, 12, velocity);
    if (withSub) playBass(SUB_VOICE, event, time, step, { velocity });
    shapeWah(event.shape, time, event.length * step, base);
  }
  // An answer: its own filter opens with the pluck and falls
  function answerNote(time, line, index, velocity = 0.9) {
    const event = line && bassAt(line, index);
    if (!event) return;
    pluck(answer.guitar, event, time, 24, velocity);
    const param = answer.wah.frequency;
    param.cancelAndHoldAtTime(time);
    param.linearRampToValueAtTime(1700, time + 0.008);
    param.exponentialRampToValueAtTime(550, time + Math.max(0.12, event.length * step));
  }
  // The band cuts out: whatever is sounding lets go, and the pedal closes the open hat
  function cut(time) {
    bass.guitar.releaseAll(time);
    answer.guitar.releaseAll(time);
    sub.triggerRelease(time);
    hatKit.play("hatPedal", time, 0.3);
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress, base }: section.bar
  // counts from the start of the section, progress goes 0 → 1 across it,
  // and base is where the wah rests just now.
  const isLastBar = (section) => section.bar === section.bars - 1;

  // Cold Steel: kick and hats muffled, the cowbell at 2; the riff at 4 behind a closed wah, no sub
  function intro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    beat(time, bar, s, { snares: sb >= 6, ghosts: sb >= 4, bell: sb >= 2, hats: 0.8, fill: sb === 7 ? FILLS[1] : null, level: 0.8 });
    if (sb >= 4) bassNote(time, RIFFS.A, (sb - 4) * 16 + s, { base, velocity: 0.75, withSub: false });
    if (sb === 7 && s === 0) swellInto(time + steps(16), steps(16), 0.4);
  }

  // Pry, Crowbar, Leverage, Door Off and Full Swing (see info.sections)
  function drop({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    const pb = sb % 8; // the bar within this eight-bar phrase
    const index = pb * 16 + s;
    const phrase = Math.floor(sb / 8);
    const riff = section.riffs[phrase % section.riffs.length];
    const second = sb >= 8;
    const bell = section.bell !== undefined && sb >= section.bell;

    if (s === 0 && pb === 0) crash(time, section.quiet ? 0.4 : sb === 0 ? 0.75 : 0.6);
    // The stop: at the end of the first eight bars the whole band cuts out
    // (the cowbell, if it is playing, carries on alone) and slams back on the one
    if (pb === 7 && phrase % 2 === 0 && s >= section.stop) {
      if (s === section.stop) cut(time);
      if (bell) cowbell(time, bar, s);
      return;
    }
    if (isLastBar(section) && s === 0 && info.sections[section.index + 1]?.type !== "outro") swellInto(time + steps(16), steps(16), 0.45);
    beat(time, bar, s, {
      groove: section.groove,
      shaker: section.shaker && second ? 1 : 0,
      congas: section.congas && sb >= 4,
      bell,
      toms: section.toms && second,
      claps: section.claps && second,
      fill: pb === 7 ? FILLS[(phrase + section.index) % FILLS.length] : null,
      level: section.quiet ? 0.85 : 1,
    });
    bassNote(time, RIFFS[riff], index, { base, velocity: section.quiet ? 0.85 : 1 });
    // The answers come in for a section's second eight bars; where it changes riff (Full Swing), over the hook
    if (section.answer && ANSWERS[riff] && (second || section.riffs.length > 1)) answerNote(time, ANSWERS[riff], index);
  }

  // Splinter: cowbell and drums alone. Sixteenths on the hat, congas at 2, toms at 4, a fill every four bars
  function drums({ time, bar, step: s, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    if (s === 0 && sb === 0) crash(time, 0.5);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    // The breath before the drop: the last beat is silent but for the swell
    if (last && s >= 12) return;
    beat(time, bar, s, { groove: "B", congas: sb >= 2, bell: true, toms: sb >= 4, shaker: 0.8, fill: sb % 4 === 3 ? FILLS[sb === 3 ? 1 : 0] : null });
  }

  // Bare Hands: the bass guitar alone with its stops, a pedal hat counting
  // from bar 4; then the hook again, the kit creeping back under a snare roll
  function breakdown({ time, bar, step: s, section, progress, base }) {
    const sb = section.bar;
    if (sb === 0 && s === 0) crash(time, 0.45);
    if (sb < 8) {
      bassNote(time, SOLO, sb * 16 + s, { base, velocity: 0.85 });
      if (sb >= 4 && s % 8 === 4) hatKit.play("hatPedal", time + late(3, bar, s, 30), 0.5);
      return;
    }
    const last = isLastBar(section);
    if (last && s === 0) swellInto(time + steps(16), steps(16), 0.6);
    if (last && s >= 12) {
      // The foot closes the hats for the breath (an open one would ring through it)
      if (s === 12) hatKit.play("hatPedal", time, 0.3);
      return;
    }
    if (sb < 14) {
      bassNote(time, RIFFS.A, (sb - 8) * 16 + s, { base, velocity: 0.9 + 0.1 * progress });
    } else if (sb === 14 && s === 0) {
      // One long G: the string bends up an octave as the wah opens; the sub
      // holds the root. It is the G above's recording, started an octave
      // down and let up to pitch: bent upward, the lower one would run out
      // of recording (4 s) before the breath.
      bass.guitar.triggerAttackRelease(hz(55), steps(28) - 0.015, time, 0.8, { bend: [[0, -1200], [steps(4), -1200], [steps(26), 0]] });
      playBass(SUB_VOICE, { midi: 31, length: 28, slides: [] }, time, step, { velocity: 0.7, gap: 0.03 });
      shapeWah("u", time, steps(28), base);
    }
    beat(time, bar, s, { kicks: sb >= 10 && sb < 14, snares: false, ghosts: sb >= 10, bell: sb < 14, hats: 0.6 + 0.4 * progress, shaker: 0.8, level: 0.9 });
    // The snare: backbeats, then quarters, eighths and sixteenths, louder all the way
    const every = sb < 12 ? 0 : sb < 14 ? 4 : sb < 15 ? 2 : 1;
    if (sb < 12 ? sb >= 10 && s % 8 === 4 : s % every === 0) snare(time, 0.3 + 0.5 * progress);
    // The toms climb under it for the last two bars
    if (sb >= 14 && s % 2 === 0) tomHit(["l", "l", "t", "t", "h", "h", "H", "H"][(sb - 14) * 4 + Math.floor(s / 4)], time, bar, s, 0.7 + 0.3 * progress);
  }

  // Drop It: the hook with the kit thinning, two stops, one last hit
  function outro({ time, bar, step: s, section, base }) {
    const sb = section.bar;
    if (sb >= 6) {
      if (sb > 6 || s !== 0) return;
      // The last hit: kick, snare, crash, and the bass guitar and sub on G, left to ring
      crash(time, 0.6);
      kick(time, 0.95);
      snare(time, 0.9, true);
      pluck(bass.guitar, { midi: 31, length: 20, slides: [] }, time, 12, 1);
      playBass(SUB_VOICE, { midi: 31, length: 20, slides: [] }, time, step, { velocity: 0.8, gap: 0.05 });
      shapeWah("d", time, steps(20), base * 1.6);
      return;
    }
    if (s === 0 && sb === 0) crash(time, 0.5);
    // Bars 4 and 5 stop half-way: the cowbell fills the first gap, nothing the second
    if (sb >= 4 && s >= 8) {
      if (s === 8) cut(time);
      if (sb === 4) cowbell(time, bar, s);
      return;
    }
    beat(time, bar, s, { groove: sb < 2 ? "C" : "A", bell: sb < 5, shaker: sb < 2 ? 1 : 0, claps: sb >= 4, fill: sb === 3 ? FILLS[0] : null, level: 1 - sb * 0.02 });
    bassNote(time, RIFFS.A, (sb % 4) * 16 + s, { base, velocity: 0.95 });
  }

  const PLAY = { intro, drop, drums, breakdown, outro };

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
      if (first) bass.wah.frequency.setValueAtTime(BASS_CUTOFF(position), time);
      first = false;

      PLAY[section.type]({ time, bar, step: s, section, progress, base: BASS_CUTOFF(position) });
    }),
  );

  return dispose;
}
