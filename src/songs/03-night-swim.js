// ─────────────────────────────────────────────────────────────
//  Night Swim: deep house in F minor, 122 bpm.
//
//  A warm, hypnotic late-night swim under pool lights. Just under
//  five minutes, laid out like a DJ track (bar numbers count from 0,
//  like info.sections and the automation lanes; the player shows +1):
//
//    0   Intro      drums only, muffled at first and opening up (easy to mix in)
//    16  Groove     the bass arrives with the clap, then dark chord stabs
//    32  Main       the hook (a glassy pluck) and the breathy pad come in
//    48  Deep End   busier bass, congas, the hook answers itself, a bell doubles it
//    64  Breakdown  no kick: the chords bloom in reverb, the hook slows down on a bell
//    80  Build      noise riser, clap roll, the chord filter sweeps open
//    88  Main 2     everything back, with a new counter-melody
//    104 Peak       the hook returns an octave up on the bell, over the counter-melody
//    120 Drift      winding down: the pad and counter-melody leave, the hook echoes
//    136 Outro      beat-led, stripping back to the kick; one last chord rings out
//
//  Harmony: Fm9 → Dbmaj9 → Bbm9 → Eb9, two bars each (the breakdown
//  moves to Dbmaj9 → Eb9 → Cm11 → Fm9). The stabs play rootless
//  voicings and leave the roots to the bass.
//
//  The shaker, congas, rim clicks and crash cymbal are recordings (see
//  src/lib/samples.js); the kick, hats and claps are drum-machine
//  sounds, as in the style.
//
//  One conductor function runs on every 16th note (at the bottom) and
//  works everything out from the bar and step, so you can jump to any
//  section and it plays right. Slow changes (the stab filter opening
//  over the whole song, levels, sends) are automation lanes.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, noteAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples } from "../lib/samples.js";

// The main sections share one function; `halves` says what plays in each
// 8-bar half: bass and stabs patterns (see BASS and STABS), percussion
// (rims or congas, see PERC), how the hook appears (see hook() in
// createSong) and whether the counter-melody plays.
export const info = {
  title: "Night Swim",
  description:
    "Deep house in F minor: warm FM chord stabs, a round bass and a glassy hook, hypnotic and late-night.",
  style: "Deep house", // a short label for the song list
  bpm: 122,
  tags: ["night", "dance", "hypnotic", "opus-5-5-extra"],
  swing: 0.12,
  length: 152, // bars: 152 × 240 / 122 ≈ 4:59
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Groove", start: 16, type: "groove" },
    { name: "Main", start: 32, type: "main", halves: [
      { bass: "A", stabs: "A", perc: "ghost", hook: "pluck" },
      { bass: "A", stabs: "A", perc: "ghost", hook: "answer" },
    ] },
    { name: "Deep End", start: 48, type: "main", halves: [
      { bass: "B", stabs: "B", perc: "conga", hook: "answer" },
      { bass: "B", stabs: "B", perc: "conga", hook: "double" },
    ] },
    { name: "Breakdown", start: 64, type: "breakdown" },
    { name: "Build", start: 80, type: "build" },
    { name: "Main 2", start: 88, type: "main", halves: [
      { bass: "A", stabs: "A", perc: "ghost", counter: true },
      { bass: "A", stabs: "B", perc: "conga", counter: true },
    ] },
    // gap: the kick drops out for the second half of this bar (a breath)
    { name: "Peak", start: 104, type: "main", gap: 7, halves: [
      { bass: "B", stabs: "B", perc: "conga", hook: "bell", counter: true },
      { bass: "B", stabs: "B", perc: "congaB", hook: "bell", counter: true },
    ] },
    { name: "Drift", start: 120, type: "main", halves: [
      { bass: "B", stabs: "A", perc: "conga", hook: "pluck" },
      { bass: "A", stabs: "A", perc: "ghost", hook: "echo" },
    ] },
    { name: "Outro", start: 136, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// stab:   the chord as the stabs play it, rootless and close around middle C
// pad:    a wide voicing with the root at the bottom (root, 5th, 9th, 3rd)
// degree: the root's step in the F minor scale (F = 0, G = 1, Ab = 2 ...)
const CHORDS = {
  Fm9: { degree: 0, stab: ["Ab3", "C4", "Eb4", "G4"], pad: ["F3", "C4", "G4", "Ab4"] },
  Dbmaj9: { degree: 5, stab: ["Ab3", "C4", "Eb4", "F4"], pad: ["Db3", "Ab3", "Eb4", "F4"] },
  Bbm9: { degree: 3, stab: ["Ab3", "C4", "Db4", "F4"], pad: ["Bb2", "F3", "C4", "Db4"] },
  Eb9: { degree: 6, stab: ["G3", "Bb3", "Db4", "F4"], pad: ["Eb3", "Bb3", "F4", "G4"] },
  Cm11: { degree: 4, stab: ["G3", "Bb3", "Eb4", "F4"], pad: ["C3", "G3", "Eb4", "F4"] },
};
const PROGRESSION = ["Fm9", "Dbmaj9", "Bbm9", "Eb9"]; // two bars each
const BREAKDOWN_PROGRESSION = ["Dbmaj9", "Eb9", "Cm11", "Fm9"];
const chordAt = (bar, section) =>
  CHORDS[(section.type === "breakdown" ? BREAKDOWN_PROGRESSION : PROGRESSION)[Math.floor(bar / 2) % 4]];

// F natural minor, in semitones above F. The bass line is written in scale
// steps above the chord root, so one pattern fits every chord and stays in key.
const SCALE = [0, 2, 3, 5, 7, 8, 10];
const F1 = 29; // MIDI note number
const degreeToMidi = (d) => F1 + 12 * Math.floor(d / 7) + SCALE[((d % 7) + 7) % 7];
// The chord root in the bass register (Bb1 to A2)
const rootDegree = (chord) => (degreeToMidi(chord.degree) >= 34 ? chord.degree : chord.degree + 7);

// ── Bass ─────────────────────────────────────────────────────
// One character per 16th: digits are scale steps above the root
// (1 = root, 3 = third, 5 = fifth, 7 = seventh, 8 = octave),
// b = one step below the root, "-" holds, "." is silence.
// Two-bar patterns: the first bar of each chord, then the second.
const BASS_STEPS = { 1: 0, 3: 2, 5: 4, 7: 6, 8: 7, b: -1 };
const BASS = {
  // The main line: long notes on the off-beat, a skip at the end of the bar
  A: ["..1- -.1. ..3- .15.", "..1- ..8- .1.. 5-3."],
  // Busier: octave jumps, a walk down and a pickup into the next chord
  B: ["..1- .18- ..3- .15.", "..1- ..8- .75. 1.3b"],
  // The build: plain off-beat pulses
  pulse: ["..1. ..1. ..1. ..1."],
};
const bassMidi = (chord, symbol) => degreeToMidi(rootDegree(chord) + BASS_STEPS[symbol]);
// The sub copies the bass in one fixed octave (E1 to Eb2): always deep, never too deep
const subMidi = (midi) => 28 + ((((midi - 28) % 12) + 12) % 12);

// ── Chord stabs ──────────────────────────────────────────────
// x = stab, o = soft stab, "-" holds a little longer.
// Stabs are spaced so no more than two chords ring at once (8 voices).
const STABS = {
  A: ["..x- ...x -... ....", "..x- ...x -.x- ...."],
  B: ["..x- ...x -.x- ..x.", "..x- ...x -... x-.o"],
  pulse: ["..x. ..x. ..x. ..x."],
  eighths: ["x.x. x.x. x.x. x.x."], // the end of the build
};

// ── Drums ────────────────────────────────────────────────────
const KICK = "x... x... x... x...";
const HATS = "..x. ..x. ..x. ..x."; // open hat on every off-beat
const CLAP = ".... x... .... x...";
const SHAKER = [0.45, 0.2, 0.85, 0.3]; // 16th shaker: how hard each 16th of a beat is

// Percussion (one synth): r = rim click, h = high conga, l = low conga
const PERC = {
  rim: ["....r... ....r..."], // rim on 2 and 4 (intro)
  ghost: ["...r ..r. ...r .r.."], // rim ghost notes around the clap
  conga: ["..h. .l.. h..l ..h.", "..h. .l.. h.lh .lh."],
  congaB: ["..hh .l.. h.hl ..h.", "r.h. .lh. h.lh .lhh"], // busier, for the peak
};

// ── The hook ─────────────────────────────────────────────────
// Two bars, one note per 16th ("-" holds, "." is silence). It only uses
// C, Eb, F and G, which sit well over all four chords, so the same notes
// change colour as the harmony moves underneath.
const HOOK = `
  C5 -  .  Eb5 .  .  F5 -  -  .  Eb5 .  C5 -  .  .
  .  .  Eb5 .  .  F5 .  .  G5 -  -  -  F5 .  Eb5 .`;
// The answer: same first bar, but the second reaches up to Ab
const ANSWER = `
  C5 -  .  Eb5 .  .  F5 -  -  .  Eb5 .  C5 -  .  .
  .  .  Eb5 .  .  F5 .  .  Ab5 -  -  .  G5 -  Eb5 -`;

// ── The counter-melody (Main 2 and Peak) ─────────────────────
// Eight bars of long, singing notes over one turn of the chords.
const COUNTER = `
  .   .   .   .   C5  -   -   Eb5 -   -   -   -   C5  -   Ab4 -
  -   -   -   -   -   -   -   -   .   .   G4  -   Ab4 -   C5  -
  -   -   -   -   -   -   -   -   -   -   .   .   Eb5 -   F5  -
  -   -   -   -   -   -   Eb5 -   C5  -   -   -   -   -   .   .
  Db5 -   -   -   -   -   -   -   .   .   C5  -   Db5 -   F5  -
  -   -   -   -   Eb5 -   -   -   Db5 -   -   -   -   -   .   .
  Bb4 -   -   -   -   -   -   -   .   .   G4  -   Bb4 -   Db5 -
  -   -   -   -   C5  -   -   -   -   -   -   -   .   .   .   .`;

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// Drum lowpass: the intro opens up from a muffled thump, the breakdown is
// underwater, and the last bars sink again.
const BEAT_CUTOFF = automation(
  [
    [0, 900], [8, 2500], [14, 9000], [16, 18000],
    [64, 18000], [64, 2000], [72, 2500], [80, 9000], [86, 18000],
    [146, 18000], [151, 1500],
  ],
  { exponential: true },
);

// The chord stabs' filter: opens slowly across the whole song, blooms in the
// breakdown, sweeps up through the build and closes again at the end.
const STAB_CUTOFF = automation(
  [
    [16, 300], [24, 380], [32, 700], [48, 1100], [64, 1500], [76, 4500],
    [80, 500], [87.75, 5000], [88, 2400], [104, 3200], [120, 3800],
    [136, 1400], [144, 450],
  ],
  { exponential: true },
);

// How much of the stabs goes to the reverb (the bloom) and the echo
const STAB_REVERB = automation([
  [0, 0.12], [63, 0.15], [64, 0.65], [76, 0.7], [80, 0.25], [88, 0.15],
  [120, 0.18], [136, 0.35], [152, 0.45],
]);
const STAB_ECHO = automation([
  [56, 0], [64, 0.3], [80, 0.1], [88, 0], [120, 0], [128, 0.25],
]);

// Stab level: the breakdown chords fill the space the kick and bass leave,
// and the stabs carry the last two bars of the build
const STAB_LEVEL = automation([
  [64, 1], [64, 2.3], [70, 2.3], [74, 1.6], [79, 1.4], [80, 1],
  [85.5, 1], [87.75, 2.2], [88, 1],
]);

// The hook's echo: longer throws as the song drifts off
const HOOK_ECHO = automation([[0, 0.22], [120, 0.22], [128, 0.5]]);

// Pad level (it only plays while this is above zero). Up high in the breakdown,
// where it's one of the few things playing.
const PAD_LEVEL = automation([
  [32, 0], [32, 0.4], [48, 0.55], [64, 0.8], [64.5, 2.4], [70, 2.4], [74, 1.6],
  [78, 1.4], [80, 0.6], [87, 0.2], [88, 0.5], [104, 0.65], [120, 0.5], [130, 0],
  [150, 0], [150, 0.7],
]);

// The breath: filtered noise that drifts like water under the music,
// rising to a wash in the breakdown
const BREATH_LEVEL = automation([
  [8, 0], [16, 0.5], [32, 0.3], [64, 0.3], [65, 2.4], [70, 2.4], [74, 1.8],
  [78, 1.4], [80, 1], [88, 0.3], [120, 0.3], [136, 0.8], [152, 0.6],
]);

// Thins the whole mix out at the top of the build, so the return hits harder
const MIX_HIGHPASS = automation([[85.5, 20], [87.75, 280], [88, 20]], { exponential: true });

// A gentle fade under the last chord
const FADE_OUT = automation([[150, 1], [152, 0.3]], { exponential: true });

// ── Little helpers ───────────────────────────────────────────
const pick = (patterns, bar) => patterns[bar % patterns.length];
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const up = (note, semitones) => Tone.Frequency(note).transpose(semitones).toFrequency();

// A small deterministic "random" number from 0 to 1 for (bar, step, salt), so
// the same bar always plays the same way. Used to humanize velocities.
function hash(bar, step, salt = 0) {
  let h = Math.imul(bar + 1, 73856093) ^ Math.imul(step + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h = Math.imul(h ^ (h >>> 13), 3266489917);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["drums", "hand-percussion"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
// rim and toms are set against the congas.
const VOLUME = { shaker: -27, congas: -9, rim: 0, toms: 0, crash: -26 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   drums ─→ drumFilter ──────────────┐
  //   bass ─→ bassBus (ducks hard) ─────┤
  //   stabs, pad, breath ─→ musicBus ───┼→ out ─→ mixHighpass ─→ speakers
  //   hook, bell, counter, effects ─────┘
  // Both buses duck on every kick: the bass so the kick punches through,
  // the music a little, for that gentle deep house pump.
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, rolloff: -12 }).toDestination());
  const out = add(new Tone.Gain(1).connect(mixHighpass));

  // One shared reverb and one shared ping-pong echo, fed by send gains.
  const reverbIn = add(new Tone.Filter(180, "highpass"));
  const reverb = add(new Tone.Reverb({ decay: 4.5, preDelay: 0.025, wet: 1 }));
  reverbIn.chain(reverb, out);
  const verbSend = (amount) => add(new Tone.Gain(amount).connect(reverbIn));

  const delayIn = add(new Tone.Filter(250, "highpass"));
  const delay = add(new Tone.PingPongDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }));
  const delayTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12 }));
  delayIn.chain(delay, delayTone, out);
  delayTone.connect(verbSend(0.2));
  const delaySend = (amount) => add(new Tone.Gain(amount).connect(delayIn));

  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000, rolloff: -24 }).connect(out));
  const bassBus = add(new Tone.Gain(1).connect(out));
  const musicBus = add(new Tone.Gain(1).connect(out));

  // Smooth sidechain: dips just before the kick and eases back.
  function duck(gain, time, depth, recover) {
    gain.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    gain.linearRampToValueAtTime(depth, time);
    gain.linearRampToValueAtTime(depth, time + 0.04);
    gain.linearRampToValueAtTime(1, time + recover);
  }

  // ── Drums ───────────────────────────────────────────────────
  // Kick: a sine that drops fast in pitch, tuned to Ab
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.045,
      octaves: 5,
      envelope: { attack: 0.001, decay: 0.34, sustain: 0, release: 0.06 },
      volume: -7,
    }).connect(drumFilter),
  );
  function kick(time, velocity = 1) {
    kickSynth.triggerAttackRelease("Ab1", 0.28, time, velocity);
    duck(bassBus.gain, time, 0.3, 0.16);
    duck(musicBus.gain, time, 0.7, 0.3);
  }

  // Open hat: bright noise, short, a touch to the right
  const hatSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.002, decay: 0.15, sustain: 0, release: 0.03 },
      volume: -27,
    }),
  );
  hatSynth.chain(add(new Tone.Filter(8000, "highpass")), add(new Tone.Panner(0.18)), drumFilter);
  const hat = (time, velocity = 1) => hatSynth.triggerAttack(time, velocity);

  // Shaker: on every 16th (the swing shuffles them), a touch to the left
  const shaker = add(kit("hand-percussion", { volume: VOLUME.shaker }));
  shaker.chain(
    add(new Tone.Filter(500, "highpass")),
    add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 })),
    add(new Tone.Panner(-0.22)),
    drumFilter,
  );
  const shake = (time, velocity) => shaker.play("shaker", time, velocity);

  // Clap: three quick bursts of noise and a softer tail, through a bandpass
  const clapTone = add(new Tone.Filter({ type: "bandpass", frequency: 1300, Q: 0.9 }));
  clapTone.connect(drumFilter);
  clapTone.connect(verbSend(0.22));
  const clapBurst = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.001, decay: 0.012, sustain: 0, release: 0.02 },
      volume: -19,
    }).connect(clapTone),
  );
  const clapTail = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.002, decay: 0.17, sustain: 0, release: 0.03 },
      volume: -17,
    }).connect(clapTone),
  );
  function clap(time, velocity = 1) {
    for (let i = 0; i < 3; i++) clapBurst.triggerAttack(time + i * 0.011, velocity * (0.6 + i * 0.15));
    clapTail.triggerAttack(time + 0.022, velocity);
  }

  // Percussion: congas, and rim clicks and toms from the drum kit
  const percPan = add(new Tone.Panner(-0.12).connect(drumFilter));
  const congas = add(kit("hand-percussion", { volume: VOLUME.congas }).connect(percPan));
  const shells = add(kit("drums", { volume: VOLUME.congas, levels: { rim: VOLUME.rim, tom: VOLUME.toms, tomLow: VOLUME.toms } }));
  shells.connect(percPan);
  const PERC_SOUND = {
    r: { drums: shells, hit: "rim", velocity: 0.45 },
    h: { drums: congas, hit: "congaHigh", velocity: 0.7 },
    l: { drums: congas, hit: "congaLow", velocity: 0.85 },
  };
  function percussion(time, bar, step, name, level = 1) {
    const p = noteAt(pick(PERC[name], bar), step);
    if (!p) return;
    const sound = PERC_SOUND[p.symbol];
    const velocity = sound.velocity * level * (0.85 + 0.15 * hash(bar, step, 6));
    sound.drums.play(sound.hit, time, velocity);
  }
  const rimClick = (time, velocity) => shells.play("rim", time, velocity);
  // A tom tuned to a MIDI note: the floor tom up to B flat, the rack tom above
  function tom(midi, time, velocity) {
    const [drum, base] = midi < 59 ? ["tomLow", 53] : ["tom", 60];
    shells.play(drum, time, velocity, { rate: 2 ** ((midi - base) / 12) });
  }

  // The standard kit; options switch parts on and off.
  function beat(time, bar, step, { kick: kicks = true, hats = true, shaker = 1, clap: claps = true, perc = null } = {}) {
    if (kicks && hit(KICK, step)) kick(time);
    if (hats && hit(HATS, step)) hat(time, 0.75 + 0.25 * hash(bar, step, 1));
    if (shaker > 0) shake(time, shaker * SHAKER[step % 4] * (0.85 + 0.3 * hash(bar, step, 2)));
    if (claps && hit(CLAP, step)) clap(time);
    if (perc) percussion(time, bar, step, perc);
  }

  // ── Bass: a round, filtered square for the low mids, plus a sine sub ──
  const bassMid = add(
    new Tone.MonoSynth({
      oscillator: { type: "square" },
      filter: { type: "lowpass", Q: 2, rolloff: -24 },
      envelope: { attack: 0.004, decay: 0.25, sustain: 0.6, release: 0.06 },
      filterEnvelope: {
        attack: 0.004, decay: 0.2, sustain: 0.3, release: 0.08,
        baseFrequency: 200, octaves: 2.4, exponent: 2,
      },
      volume: -15,
    }),
  );
  bassMid.chain(
    add(new Tone.Filter({ type: "lowpass", frequency: 1200, rolloff: -12 })),
    add(new Tone.Filter(55, "highpass")), // the sub takes care of the very bottom
    bassBus,
  );
  const bassSub = add(
    new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.006, decay: 0.1, sustain: 0.9, release: 0.07 },
      volume: -13,
    }).connect(bassBus),
  );

  function bassNote(midi, time, length, velocity = 1) {
    const duration = Math.max(0.06, steps(length) - 0.02);
    bassMid.triggerAttackRelease(hz(midi), duration, time, velocity);
    bassSub.triggerAttackRelease(hz(subMidi(midi)), duration, time, velocity);
  }
  function bassline(time, bar, step, name, chord, velocity = 1) {
    const b = noteAt(pick(BASS[name], bar), step);
    if (b) bassNote(bassMidi(chord, b.symbol), time, b.length, velocity * (0.85 + 0.15 * hash(bar, step, 4)));
  }
  // A long, plain sub note on the chord root (breakdown and ending)
  function subNote(chord, time, length, velocity = 0.75) {
    bassSub.triggerAttackRelease(hz(subMidi(bassMidi(chord, "1"))), length, time, velocity);
  }

  // A chorus shared by the stabs and the pad, for width and warmth
  const chorus = add(new Tone.Chorus({ frequency: 0.5, delayTime: 3.5, depth: 0.6, wet: 0.4 }).start());
  chorus.connect(musicBus);

  // ── Chord stabs: an FM electric piano through a slowly opening filter ──
  // (12 voices: two or three chords can ring at once, with room to spare)
  const stabFilter = add(new Tone.Filter({ type: "lowpass", frequency: 300, rolloff: -24, Q: 2.5 }));
  const stabOut = add(new Tone.Gain(1).connect(chorus)); // level follows STAB_LEVEL
  const stabVerb = verbSend(0.12);
  const stabEcho = delaySend(0);
  stabOut.connect(stabVerb);
  stabOut.connect(stabEcho);
  const stab = add(
    new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 1,
      modulationIndex: 3.5,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      envelope: { attack: 0.004, decay: 0.9, sustain: 0.35, release: 0.2 },
      modulationEnvelope: { attack: 0.004, decay: 0.3, sustain: 0.2, release: 0.2 },
      volume: -19,
    }),
  );
  stab.maxPolyphony = 12;
  stab.chain(stabFilter, stabOut);

  function stabs(time, bar, step, name, chord, level = 1) {
    const s = noteAt(pick(STABS[name], bar), step);
    if (!s) return;
    const velocity = level * (s.symbol === "o" ? 0.45 : 0.8) * (0.9 + 0.2 * hash(bar, step, 3));
    stab.triggerAttackRelease(chord.stab, steps(s.length) * 0.6, time, velocity);
  }
  // A long chord, rolled like a pianist's hand (for the breakdown and the ending)
  function bloom(time, chord, length, velocity = 0.75) {
    chord.stab.forEach((note, i) => stab.triggerAttackRelease(note, length - i * 0.03, time + i * 0.03, velocity));
  }

  // ── Pad: soft triangles with a slow attack, widened by the chorus ──
  // (one oscillator per voice keeps it light on the CPU; 12 voices of headroom)
  const padGain = add(new Tone.Gain(0).connect(chorus));
  padGain.connect(verbSend(0.5));
  const pad = add(
    new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "triangle" },
      envelope: { attack: 1.4, decay: 1, sustain: 0.8, release: 1.8 },
      volume: -29,
    }),
  );
  pad.maxPolyphony = 12;
  pad.chain(
    add(new Tone.Filter({ type: "lowpass", frequency: 1600, rolloff: -12 })),
    add(new Tone.Filter(90, "highpass")),
    padGain,
  );
  // A new chord every two bars, while the pad lane is up
  function padChord(time, bar, chord) {
    if (bar % 2 === 0 && (PAD_LEVEL(bar) > 0.01 || PAD_LEVEL(bar + 1.9) > 0.01)) {
      pad.triggerAttackRelease(chord.pad, steps(28), time, 0.6);
    }
  }

  // The breath: pink noise through a slowly wandering bandpass. It runs all
  // the time; BREATH_LEVEL decides how much you hear.
  const breathGain = add(new Tone.Gain(0).connect(musicBus));
  breathGain.connect(verbSend(0.6));
  const breathFilter = add(
    new Tone.AutoFilter({
      frequency: 0.09,
      depth: 1,
      baseFrequency: 500,
      octaves: 2.5,
      filter: { type: "bandpass", rolloff: -12, Q: 1.2 },
      wet: 1,
    }).start(),
  );
  const breath = add(new Tone.Noise({ type: "pink", volume: -24 }));
  breath.chain(breathFilter, breathGain);
  breath.start();

  // ── The hook: a glassy FM pluck, and a bell for its other forms ──
  const pluckTone = add(new Tone.Filter({ type: "lowpass", frequency: 3800, rolloff: -12 }).connect(out));
  const pluckEcho = delaySend(0.22);
  pluckTone.connect(pluckEcho);
  pluckTone.connect(verbSend(0.25));
  const pluck = add(
    new Tone.FMSynth({
      harmonicity: 2,
      modulationIndex: 6,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      envelope: { attack: 0.003, decay: 0.35, sustain: 0.05, release: 0.25 },
      modulationEnvelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 },
      volume: -17,
    }).connect(pluckTone),
  );

  const bellTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(out));
  bellTone.connect(verbSend(0.5));
  bellTone.connect(delaySend(0.2));
  const bell = add(
    new Tone.FMSynth({
      harmonicity: 3,
      modulationIndex: 7,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      envelope: { attack: 0.003, decay: 2.2, sustain: 0, release: 1.5 },
      modulationEnvelope: { attack: 0.002, decay: 0.6, sustain: 0.05, release: 0.6 },
      volume: -23,
    }).connect(bellTone),
  );

  // The hook's forms:
  //   pluck     as written
  //   answer    every other phrase ends with the answer (reaching up to Ab)
  //   double    the answer, with the bell an octave above, quietly
  //   bell      the answer on the bell, an octave up (the peak)
  //   slow      half speed on the bell: two bars stretched over four (breakdown)
  //   fragment  just the first bar, over and over (build)
  //   echo      just the first bar, every other bar, into a long echo (drift)
  function hook(time, bar, step, form, level = 1) {
    let line = HOOK;
    let index = (bar % 2) * 16 + step;
    let stretch = 1;
    if (form === "slow") {
      const half = (bar % 4) * 16 + step;
      if (half % 2) return;
      index = half / 2;
      stretch = 2;
    } else if (form === "fragment" || form === "echo") {
      if (form === "echo" && bar % 2) return;
      index = step;
    } else if (form !== "pluck" && Math.floor(bar / 2) % 2 === 1) {
      line = ANSWER;
    }
    const n = lineAt(line, index);
    if (!n) return;
    const length = steps(n.length * stretch);
    const velocity = level * (0.8 + 0.2 * hash(bar, step, 5));
    if (form === "slow") bell.triggerAttackRelease(n.note, length, time, velocity * 0.8);
    else if (form === "bell") bell.triggerAttackRelease(up(n.note, 12), length, time, velocity * 0.75);
    else pluck.triggerAttackRelease(n.note, length * 0.85, time, velocity);
    if (form === "double") bell.triggerAttackRelease(up(n.note, 12), length, time, velocity * 0.35);
  }

  // ── Counter-melody: a soft square lead with a little vibrato and glide ──
  const counterTone = add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -24, Q: 1 }).connect(out));
  counterTone.connect(verbSend(0.3));
  counterTone.connect(delaySend(0.15));
  const counter = add(
    new Tone.Synth({
      oscillator: { type: "square" },
      envelope: { attack: 0.05, decay: 0.3, sustain: 0.75, release: 0.35 },
      portamento: 0.035,
      volume: -22,
    }).connect(counterTone),
  );
  add(new Tone.LFO({ frequency: 4.8, min: -14, max: 14 }).start()).connect(counter.detune);

  function counterLine(time, bar, step, level = 0.9) {
    const n = lineAt(COUNTER, (bar % 8) * 16 + step);
    if (n) counter.triggerAttackRelease(n.note, steps(n.length) - 0.02, time, level);
  }

  // ── Transition effects ──────────────────────────────────────
  // Whoosh: noise through a bandpass. Swells into new sections, and is the
  // long riser in the build.
  const whooshFilter = add(new Tone.Filter({ type: "bandpass", frequency: 400, Q: 1.5 }));
  const whoosh = add(
    new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.4, decay: 0.01, sustain: 1, release: 0.06 },
      volume: -40,
    }),
  );
  whoosh.chain(whooshFilter, out);
  whooshFilter.connect(verbSend(0.45));

  function swell(time, length) {
    const v = whoosh.volume;
    v.cancelAndHoldAtTime(time);
    v.linearRampToValueAtTime(-44, time + 0.01);
    v.linearRampToValueAtTime(-24, time + length);
    const f = whooshFilter.frequency;
    f.cancelAndHoldAtTime(time);
    f.exponentialRampToValueAtTime(500, time + 0.01);
    f.exponentialRampToValueAtTime(7000, time + length);
    whoosh.triggerAttackRelease(length, time);
  }

  // Crash: a soft cymbal wash at the start of sections
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  const crashTone = add(new Tone.Filter(9000, "lowpass"));
  crashes.chain(add(new Tone.Filter(400, "highpass")), crashTone, out);
  crashTone.connect(verbSend(0.5));
  const crash = (time, velocity = 1) => crashes.play("crash", time, velocity);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, progress }: section.bar counts
  // from the start of the section, progress goes 0 → 1 across it.
  const isLastBar = (section) => section.bar === section.bars - 1;
  let riserOn = false; // the build's riser is sounding (reset whenever the song is rebuilt)

  // Last bar of a section: a swell rises into the next one and the clap flams on beat four.
  function fill(time, step) {
    if (step === 0) swell(time, steps(16));
    if (step === 12 || step === 14 || step === 15) clap(time, 0.6 + (step - 12) * 0.13);
  }

  function intro({ time, bar, step, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    // Kick and hats from the start (muffled, see BEAT_CUTOFF), the shaker
    // creeps in at bar 4, rims on 2 and 4 from bar 8.
    beat(time, bar, step, {
      clap: false,
      shaker: sb < 4 ? 0 : Math.min(1, 0.5 + (sb - 4) / 16),
      perc: sb >= 8 && !(last && step >= 12) ? "rim" : null,
    });
    if (last) {
      if (step === 0) swell(time, steps(16));
      if (step >= 12) rimClick(time, 0.25 + (step - 12) * 0.1); // rim roll
    }
  }

  function groove({ time, bar, step, section }) {
    const sb = section.bar;
    const last = isLastBar(section);
    const chord = chordAt(bar, section);
    if (sb === 0 && step === 0) crash(time, 0.5);
    // The clap takes over from the rim; rim ghost notes join halfway.
    beat(time, bar, step, { clap: !(last && step >= 12), perc: sb >= 8 ? "ghost" : null });
    if (last) fill(time, step);
    bassline(time, bar, step, "A", chord);
    // The stabs arrive halfway, still very dark (see STAB_CUTOFF)
    if (sb >= 8) stabs(time, bar, step, "A", chord, 0.75);
  }

  // Main, Deep End, Main 2, Peak and Drift (see `halves` in info.sections)
  function main({ time, bar, step, section }) {
    const sb = section.bar;
    const part = section.halves[sb < 8 ? 0 : 1];
    const chord = chordAt(bar, section);
    const last = isLastBar(section);
    const intoBreakdown = last && info.sections[section.index + 1].type === "breakdown";
    const gap = sb === section.gap && step >= 8; // the Peak's half-bar breath
    const cut = gap || (intoBreakdown && step >= 8);

    if (step === 0 && (sb === 0 || (section.gap !== undefined && sb === section.gap + 1))) crash(time, 0.75);

    // Drums: into the breakdown, the beat stops halfway through the last bar.
    beat(time, bar, step, { kick: !cut, clap: !cut && !(last && step >= 12), perc: part.perc });
    if (gap && step === 8) swell(time, steps(8));
    if (intoBreakdown) {
      if (step === 0) swell(time, steps(16));
    } else if (last) {
      fill(time, step);
    }

    if (!(intoBreakdown && step >= 8)) {
      bassline(time, bar, step, part.bass, chord);
      stabs(time, bar, step, part.stabs, chord);
    }
    if (step === 0) padChord(time, bar, chord);
    if (part.hook) hook(time, bar, step, part.hook);
    if (part.counter) counterLine(time, bar, step);
  }

  function breakdown({ time, bar, step, section }) {
    const sb = section.bar;
    const chord = chordAt(bar, section);
    // A long rolled chord every two bars, blooming into the reverb, with the pad
    // and the water noise up high (see STAB_LEVEL, PAD_LEVEL, BREATH_LEVEL).
    // A soft sub holds the floor, and grows in the second half.
    if (step === 0 && bar % 2 === 0) {
      if (sb === 0) crash(time, 0.45);
      bloom(time, chord, steps(24), 0.85);
      padChord(time, bar, chord);
      subNote(chord, time, steps(30), sb < 8 ? 0.4 : 0.65);
    }
    // The hook at half speed on the bell; the pluck hints at the build in the last bars.
    hook(time, bar, step, "slow", 1.15);
    if (sb >= 12) hook(time, bar, step, "fragment", 0.35 + (sb - 12) * 0.1);
    // The beat surfaces from underwater: shaker and hats, no kick.
    if (sb >= 8) {
      shake(time, SHAKER[step % 4] * 0.6 * (0.85 + 0.3 * hash(bar, step, 2)));
      if (hit(HATS, step)) hat(time, 0.5);
    }
  }

  function build({ time, bar, step, section, progress }) {
    const sb = section.bar;
    const chord = chordAt(bar, section);

    // The breath before the return: the last beat is silent.
    if (isLastBar(section) && step >= 12) {
      if (step === 12) {
        whoosh.triggerRelease(time);
        riserOn = false;
      }
      return;
    }

    // Noise riser: louder and brighter all the way up, climbing hardest at the top.
    if (!riserOn) {
      whoosh.triggerAttack(time);
      riserOn = true;
    }
    whoosh.volume.rampTo(-38 + 28 * progress ** 1.6, steps(1), time);
    whooshFilter.frequency.rampTo(300 * 2 ** (progress * 4.5), steps(1), time);

    // Kick and bass pulse for six bars, then out for the last two.
    if (sb < 6) {
      if (hit(KICK, step)) kick(time, 0.75 + progress * 0.25);
      if (hit(HATS, step)) hat(time, 0.8);
      bassline(time, bar, step, "pulse", chord, 0.7 + progress * 0.3);
    }
    shake(time, SHAKER[step % 4] * (0.6 + progress * 0.4));

    // Clap roll that doubles in speed every two bars.
    const every = [8, 8, 4, 4, 2, 2, 1, 1][sb];
    if ((step - (every === 8 ? 4 : 0)) % every === 0) clap(time, Math.min(1, 0.35 + progress * 0.7));

    // With the kick gone, a tom roll climbs an octave under the claps
    // (8ths, then 16ths) to keep the tension up.
    if (sb >= 6) {
      const k = (sb - 6) * 16 + step;
      if (sb === 7 || step % 2 === 0) {
        tom(53 + Math.round((k * 12) / 28), time, 0.45 + (0.45 * k) / 28);
      }
    }

    // Stabs on the off-beats as the filter sweeps open (STAB_CUTOFF), doubling
    // to 8ths for the last two bars, and the hook's first bar circling round.
    stabs(time, bar, step, sb < 6 ? "pulse" : "eighths", chord, 0.6 + progress * 0.4);
    if (step === 0) padChord(time, bar, chord);
    if (sb >= 4) hook(time, bar, step, "fragment", 0.5 + progress * 0.5);
  }

  function outro({ time, bar, step, section }) {
    const sb = section.bar;
    const chord = chordAt(bar, section);
    if (sb === 0 && step === 0) crash(time, 0.6);

    if (sb < 14) {
      // Strip it back: stabs go after 4 bars, bass and clap after 8,
      // shaker and rims after 12, leaving the kick and hats.
      beat(time, bar, step, {
        clap: sb < 8,
        shaker: sb < 12 ? 1 : 0,
        perc: sb < 8 ? "ghost" : sb < 12 ? "rim" : null,
      });
      if (sb < 8) bassline(time, bar, step, "A", chord);
      if (sb < 4) stabs(time, bar, step, "A", chord, 0.8 - sb * 0.15);
    } else if (sb === 14 && step === 0) {
      // The last hit: one more kick, a crash, and F minor ringing out.
      kick(time);
      crash(time, 0.6);
      bloom(time, CHORDS.Fm9, steps(28), 0.7);
      padChord(time, bar, CHORDS.Fm9);
      subNote(CHORDS.Fm9, time, steps(24), 0.8);
    }

    // ...and the hook's first bar one last time, at half speed on the bell.
    if (sb >= 14 && step % 2 === 0) {
      const n = lineAt(HOOK, ((sb - 14) * 16 + step) / 2);
      if (n) bell.triggerAttackRelease(n.note, steps(n.length * 2), time, 0.6);
    }
  }

  const PLAY = { intro, groove, main, breakdown, build, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  // Each automation lane and the parameter it drives.
  const LANES = [
    [BEAT_CUTOFF, drumFilter.frequency],
    [STAB_CUTOFF, stabFilter.frequency],
    [STAB_LEVEL, stabOut.gain],
    [STAB_REVERB, stabVerb.gain],
    [STAB_ECHO, stabEcho.gain],
    [HOOK_ECHO, pluckEcho.gain],
    [PAD_LEVEL, padGain.gain],
    [BREATH_LEVEL, breathGain.gain],
    [MIX_HIGHPASS, mixHighpass.frequency],
    [FADE_OUT, out.gain],
  ];
  let first = true; // the first step after (re)building: set the lanes, don't glide
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const progress = (section.bar * 16 + step) / (section.bars * 16);

      // Follow the automation lanes. A lane is only sent when it moves, which
      // keeps the number of scheduled automation events (and the CPU) down.
      for (const [lane, param] of LANES) {
        const value = lane(position);
        if (first) param.setValueAtTime(value, time);
        else if (value !== lane(position - 1 / 16)) param.rampTo(value, steps(1), time);
      }
      first = false;

      PLAY[section.type]({ time, bar, step, section, progress });
    }),
  );

  return dispose;
}
