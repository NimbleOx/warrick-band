// ─────────────────────────────────────────────────────────────
//  Halcyon Gate: uplifting trance in B flat minor, 138 bpm.
//
//  Sunrise at the end of an all-night festival, hands in the air.
//  A punchy four-to-the-floor kick, a rolling off-beat bass (three
//  16ths after every kick, ducked under it), supersaw chords chopped
//  into plucks by a gate made of gain ramps, big pads, and one main
//  theme that grows through the whole track: hinted at by a pluck,
//  sung by a piano and then strings in the breakdown, and finally
//  played on a soaring supersaw lead in the climax.
//
//  The theme is 16 bars long. Its first half is in B flat minor
//  (Bbm, Gb, Db, Ab). Its second half is the lift: the same notes heard
//  from D flat major, the relative major (Db, Ab/C, Bbm, Gb, Ab), so the
//  music opens up like the sky getting light.
//
//  Form (bar numbers count from 0, like info.sections; the player shows +1):
//     0  Intro      DJ-friendly beat: kick and hats, then claps and a muffled bass
//    16  Groove     the rolling bass opens up under dark pads; the gate at 24, rides at 32
//    48  Hints      a pluck hints at the theme, three notes at a time
//    64  Breakdown  no drums: the piano plays the theme over warm pads
//    80  Strings    the strings take the theme, the piano ripples underneath
//    96  Build      snare roll, noise and pitch risers, filters sweeping open
//   112  Climax     the theme on a supersaw lead, twice (the second time in thirds)
//   144  Groove 2   back to the groove; the pluck, then the piano, echo the theme
//   176  Outro      DJ-friendly again: layers peel away, a D flat major sunrise, one last kick
//
//  The breakdown's piano and strings, and the crash cymbal, are
//  recordings (see src/lib/samples.js); everything else is the
//  synthesizers trance is made of.
//
//  Like Gravity Well, one function (the conductor, at the bottom) runs
//  on every 16th note and works everything out from (bar, step,
//  section), so playback can start at any section. Slow changes are
//  automation lanes (see AUTOMATION).
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, noteAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Halcyon Gate",
  description:
    "Uplifting trance in B flat minor with a lift to D flat major, 138 bpm: rolling bass, gated supersaws, a piano-and-strings breakdown and a supersaw climax.",
  style: "Uplifting trance", // a short label for the song list
  bpm: 138,
  tags: ["uplifting", "epic", "dance", "opus-5-5-extra"],
  length: 208, // bars: 208 × 240 / 138 ≈ 6:02
  sections: [
    { name: "Intro", start: 0, type: "intro" },
    { name: "Groove", start: 16, type: "groove" },
    { name: "Hints", start: 48, type: "hints" },
    { name: "Breakdown", start: 64, type: "breakdown", voice: "piano" },
    { name: "Strings", start: 80, type: "breakdown", voice: "strings" },
    { name: "Build", start: 96, type: "build" },
    { name: "Climax", start: 112, type: "climax" },
    { name: "Groove 2", start: 144, type: "groove", second: true },
    { name: "Outro", start: 176, type: "outro" },
  ],
};

// ── Harmony ──────────────────────────────────────────────────
// root: the bass note. pad: a warm, low voicing for the pads.
// gate: a higher voicing for the gated supersaws and the arpeggios.
// left: the piano's left hand.
const CHORDS = {
  Bbm: { root: "Bb1", pad: ["F3", "Bb3", "Db4", "F4"], gate: ["Db4", "F4", "Bb4", "Db5"], left: ["Bb2", "F3"] },
  Gb: { root: "Gb1", pad: ["Gb3", "Bb3", "Db4", "F4"], gate: ["Db4", "Gb4", "Bb4", "Db5"], left: ["Gb2", "Db3"] }, // Gbmaj7
  Db: { root: "Db2", pad: ["F3", "Ab3", "Db4", "Eb4"], gate: ["Db4", "F4", "Ab4", "Db5"], left: ["Db3", "Ab3"] }, // Db add9
  Ab: { root: "Ab1", pad: ["Eb3", "Ab3", "C4", "Eb4"], gate: ["C4", "Eb4", "Ab4", "C5"], left: ["Ab2", "Eb3"] },
  AbC: { root: "C2", pad: ["Eb3", "Ab3", "C4", "Eb4"], gate: ["C4", "Eb4", "Ab4", "C5"], left: ["C3", "Ab3"] }, // Ab over C
};

// One chord per bar
const MINOR = ["Bbm", "Bbm", "Gb", "Gb", "Db", "Db", "Ab", "Ab"]; // i, VI, III, VII
const LIFT = ["Db", "Db", "AbC", "AbC", "Bbm", "Bbm", "Gb", "Ab"]; // I, V, vi, IV, V in D flat major
const THEME_CHORDS = [...MINOR, ...LIFT];
// The build: the minor half once, then it hangs on Gb and Ab to pile up tension
const BUILD_CHORDS = [...MINOR, "Gb", "Gb", "Gb", "Gb", "Ab", "Ab", "Ab", "Ab"];
// The outro: three times round the groove, then the sunrise (IV, V, I in D flat)
const OUTRO_CHORDS = [...MINOR, ...MINOR, ...MINOR, "Gb", "Gb", "Ab", "Ab", "Db", "Db", "Db", "Db"];

const PROGRESSIONS = {
  intro: MINOR,
  groove: MINOR,
  hints: MINOR,
  breakdown: THEME_CHORDS,
  build: BUILD_CHORDS,
  climax: THEME_CHORDS,
  outro: OUTRO_CHORDS,
};

// ── The theme ────────────────────────────────────────────────
// One token per 16th note: "-" holds, "." rests. Every odd bar opens
// with the same 3+3+2 hook (F, Db, F ...); every even bar answers with a
// long note and a three-note pickup into the next bar.
const THEME = [
  // B flat minor
  "F5  - - Db5 - - F5  - Ab5 - - F5  - - Eb5 -", // Bbm
  "Db5 - - -   - - -   - .   . C5  - Db5 - Eb5 -", // Bbm
  "F5  - - Db5 - - F5  - Bb5 - - Gb5 - - F5  -", // Gb
  "Bb4 - - -   - - -   - .   . Db5 - Eb5 - F5  -", // Gb
  "Ab5 - - F5  - - Ab5 - Db6 - - Ab5 - - F5  -", // Db
  "F5  - - -   - - -   - .   . Eb5 - Db5 - C5  -", // Db
  "Eb5 - - C5  - - Eb5 - Ab5 - - Gb5 - - F5  -", // Ab
  "Eb5 - - -   - - -   - .   . C5  - Db5 - Eb5 -", // Ab
  // The lift: D flat major, climbing to the top D flat
  "F5  - - Db5 - - F5  - Ab5 - - F5  - - Eb5 -", // Db
  "F5  - - -   - - -   - .   . Eb5 - F5  - Ab5 -", // Db
  "Ab5 - - Eb5 - - Ab5 - C6  - - Ab5 - - Bb5 -", // Ab/C
  "C6  - - -   - - -   - .   . Ab5 - Bb5 - C6  -", // Ab/C
  "Db6 - - Bb5 - - Db6 - Bb5 - - F5  - - Ab5 -", // Bbm
  "F5  - - -   - - -   - .   . F5  - Gb5 - Ab5 -", // Bbm
  "Bb5 - - Gb5 - - Bb5 - Db6 - - -   - - -   -", // Gb
  "C6  - - -   - - -   - .   . Bb5 - Ab5 - Gb5 -", // Ab
];

// The hints: only the first three notes of each hook, then whole hooks
const REST = ". . . . . . . . . . . . . . . .";
const PICKUP = ". . . . . . . . . . C5 - Db5 - Eb5 -";
const HINTS = [
  "F5  - - Db5 - - F5  - . . . . . . . .", // Bbm
  REST,
  "F5  - - Db5 - - F5  - . . . . . . . .", // Gb
  REST,
  "Ab5 - - F5  - - Ab5 - . . . . . . . .", // Db
  REST,
  "Eb5 - - C5  - - Eb5 - . . . . . . . .", // Ab
  PICKUP,
  THEME[0], REST, THEME[2], REST, THEME[4], REST, THEME[6], PICKUP,
];

// Which chord note the arpeggios play on each 8th note
const ARP = [0, 2, 1, 3, 2, 0, 3, 1];

// ── Rhythms (one character per 16th note) ────────────────────
// Rolling bass: r = root, o = an octave up, f = the fifth, "." = rest.
// It never plays on the beat: that's where the kick is.
const BASS = {
  roll: ".rrr .rrr .rrr .rrr",
  up: ".rrr .rrr .rrr .roo",
  climb: ".rrr .rro .rrr .rof",
  off: "..r. ..r. ..r. ..r.", // the plain off-beat bass, for the start of the build
};
const BASS_PHRASE = ["roll", "roll", "roll", "up", "roll", "roll", "roll", "climb"].map((k) => BASS[k]);
const BASS_PHRASE_2 = ["roll", "climb", "roll", "up", "roll", "climb", "roll", "up"].map((k) => BASS[k]);

// The trance gate: x = open, o = open but softer, "-" = stay open, "." = shut
const GATES = {
  a: "x.xx .xx. x.xx .xxx",
  b: "x-.x x-.x x-.x xx.x",
  c: "xoxx oxxo xoxx oxox",
  eighths: "x.x. x.x. x.x. x.x.",
  roll: "xoxx xoxx xoxx xxxx",
};

// Hats: x = hit, o = soft. The open hat always plays the off-beat 8ths.
const HATS = "oo.x oo.x oo.x oo.x";
const HATS_INTRO = "..x. ..x. ..x. ..x.";
const RIDE_QUARTERS = "x... x... x... x...";
const RIDE_8THS = "x.o. x.o. x.o. x.o.";

// Snare roll speed through the build: a hit every n 16ths (8 = on 2 and 4, 0.5 = 32nds)
const ROLL = [8, 8, 4, 4, 4, 4, 2, 2, 2, 2, 1, 1, 1, 1, 0.5, 0.5];

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Repeating a bar makes an instant jump.

// Pads: dark when they come in, opening through each section
const PAD_CUTOFF = automation(
  [
    [16, 300], [24, 700], [40, 1700], [48, 2000], [60, 2400], [63.9, 1000],
    [64, 700], [72, 1100], [80, 1400], [88, 2200], [96, 1000], [111.9, 4000],
    [112, 3800], [143.9, 3800], [144, 2800], [176, 2200], [184, 500],
    [200, 700], [204, 1500], [208, 900],
  ],
  { exponential: true },
);

// The gated supersaws: never brighter than about 4 kHz, so the top stays smooth
const GATE_CUTOFF = automation(
  [
    [24, 400], [32, 1200], [40, 2000], [48, 2600], [58, 3400], [63.9, 700],
    [96, 450], [111.9, 4200],
    [112, 4200], [143.9, 4200], [144, 3800], [160, 3200], [176, 2600], [184, 400],
  ],
  { exponential: true },
);

// The bass: muffled in the intro, sinking into the breakdown, creeping back
// through the build, sinking out in the outro
const BASS_CUTOFF = automation(
  [
    [8, 160], [15.9, 900], [16, 6000],
    [61, 6000], [63.5, 400],
    [96, 260], [104, 700], [111.9, 3000], [112, 6000],
    [184, 6000], [192, 1600], [200, 180],
  ],
  { exponential: true },
);

// The supersaw bus (pad, gate, lead, pluck, strings): darkest in the Build
// and Climax, where everything is loudest, so the top end stays smooth
const SAW_CUTOFF = automation(
  [[0, 3800], [47.9, 3800], [48, 3500], [95.9, 3500], [96, 3300], [143.9, 3300], [144, 3600]],
  { exponential: true },
);

// Hats open up over the first eight bars and close again at the very end
const HAT_CUTOFF = automation([[0, 3000], [8, 10000], [198, 10000], [206, 2500]], { exponential: true });

// Drums: muffled at the start of the build (the snare roll), opening as it goes
const DRUM_CUTOFF = automation(
  [[95.9, 18000], [96, 500], [104, 2500], [111.5, 16000], [112, 18000]],
  { exponential: true },
);

// Strings: warm at first, brighter for the lift
const STRINGS_CUTOFF = automation([[80, 1500], [88, 2200], [96, 2800]], { exponential: true });

// One noise source plays every whoosh, the dawn wind in the breakdown and the build riser.
// Its sweeps stop at 3.5 kHz: any higher and white noise turns to hiss.
const NOISE_LEVEL = automation([
  [12, 0], [15.8, 0.45], [16, 0], // into the groove
  [46, 0], [47.8, 0.4], [48, 0], // into the hints
  [60, 0], [63.8, 0.6], [64, 0.5], [66, 0.3], // into the breakdown, then the wind
  [92, 0.3], [96, 0.22], [111.75, 0.53], [111.8, 0], // the build
  [112, 0], [112.05, 0.5], [114, 0], // a downsweep after the climax lands
  [142, 0], [143.8, 0.45], [144, 0], // into groove 2
  [174, 0], [175.8, 0.4], [176, 0], // into the outro
]);
const NOISE_FREQ = automation(
  [
    [12, 500], [15.8, 3500],
    [46, 700], [47.8, 3500],
    [60, 600], [63.8, 3500], [64, 3000], [66, 1100], [80, 1500], [88, 1100],
    [96, 400], [111.75, 3500],
    [112.05, 3500], [114, 350],
    [142, 600], [143.8, 3500],
    [174, 600], [175.8, 3500],
  ],
  { exponential: true },
);

// The pitch riser: two detuned saws sliding up three octaves over the last eight bars of the build
const RISER_LEVEL = automation([[104, 0], [106, 0.15], [111.75, 0.6], [111.8, 0]]);
const RISER_PITCH = automation([[104, 116.5], [111.75, 932]], { exponential: true }); // Bb2 → Bb5

// Thins out the whole mix at the end of the build, so the climax lands harder
const MIX_HIGHPASS = automation([[104, 20], [111.9, 320], [112, 20]], { exponential: true });

// The breakdown's first half (piano alone) sits about 4 dB higher, then the
// lift and the strings take over
const PIANO_LEVEL = automation([[64, 1.6], [71, 1.6], [72, 1.3], [79.9, 1.3], [80, 1]]);
const PAD_LEVEL = automation([[64, 1.6], [71, 1.6], [72, 1.25], [79.9, 1.25], [80, 1]]);

// The whole mix sits about 1.3 dB down, for headroom
const MIX_TRIM = 0.86;

// The very end: the last kick lands at full level, then everything fades as it rings
const FADE = automation([[206.25, 1], [208, 0.02]], { exponential: true });

// ── Small helpers ────────────────────────────────────────────
const transpose = (note, semitones) => Tone.Frequency(note).transpose(semitones).toNote();

// Down a number of steps along the B flat minor scale (for harmony in thirds)
const SCALE = [10, 0, 1, 3, 5, 6, 8]; // Bb C Db Eb F Gb Ab, as pitch classes
function below(note, degrees) {
  let midi = Tone.Frequency(note).toMidi();
  for (let i = 0; i < degrees; i++) {
    do midi--;
    while (!SCALE.includes(midi % 12));
  }
  return Tone.Frequency(midi, "midi").toNote();
}

// A deterministic "random" number in [0, 1): the same bar always plays the same way.
function hash(a, b, salt = 0) {
  let h = Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663) ^ Math.imul(salt + 1, 83492791);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function chordAt(bar) {
  const section = sectionAt(info, Math.max(0, Math.min(bar, info.length - 1)));
  const progression = PROGRESSIONS[section.type];
  return progression[section.bar % progression.length];
}
const chordChanged = (bar) => chordAt(bar) !== chordAt(bar - 1);
// How many bars (up to max) the chord at this bar lasts
function chordLength(bar, max) {
  let n = 1;
  while (n < max && chordAt(bar + n) === chordAt(bar)) n++;
  return n;
}

// The recordings the song plays; the player loads them before it starts.
export const load = () => Promise.all(["piano", "strings", "drums"].map(loadSamples));

// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { piano: -6, strings: -1, crash: -35 };

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   kick, clap, snare, hats ─→ drumFilter ────────────────────┐
  //   bass + sub ─→ bassFilter ─→ bassDuck (ducks under the kick) ┤
  //   pad, gate, lead, pluck, strings ─→ synthBus ─→ sawTone     │
  //        (lowpass at 3.3-3.8 kHz) ─→ pump (the sidechain pump) ┤
  //   noise and pitch risers ─→ fxTone ─→ fxDuck (ducks too) ────┼→ out ─→ mixHighpass ─→ speakers
  //   piano, crash, reverb and delay returns ────────────────────┘
  // One reverb and one delay, fed by send gains through steep lowpasses.
  const mixHighpass = add(new Tone.Filter({ type: "highpass", frequency: 20, Q: 0.7 }).toDestination());
  const out = add(new Tone.Gain(MIX_TRIM).connect(mixHighpass));
  const reverbTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -24 }).connect(out));
  const reverb = add(new Tone.Reverb({ decay: 5, preDelay: 0.03 }).connect(reverbTone));
  const delay = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.35, wet: 1 }));
  const delayTone = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -24 }));
  delay.chain(delayTone, out);
  // Everything sent to the reverb and delay goes through a steep lowpass first,
  // so the echoes never add sizzle on top of the mix.
  const reverbIn = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -24 }).connect(reverb));
  const delayIn = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -24 }).connect(delay));
  const send = (from, to, amount) => from.connect(add(new Tone.Gain(amount)).connect(to));
  send(delayTone, reverbIn, 0.3);

  // A smooth gain dip that eases back: used for ducking and pumping
  function dip(param, time, depth, recover) {
    param.cancelAndHoldAtTime(Math.max(0, time - 0.01));
    param.linearRampToValueAtTime(depth, time);
    param.linearRampToValueAtTime(depth, time + 0.02);
    param.linearRampToValueAtTime(depth + (1 - depth) * 0.75, time + recover * 0.5);
    param.linearRampToValueAtTime(1, time + recover);
  }

  // Mono synths throw if they're started twice at the same moment, so
  // every one-voice instrument checks here first.
  const lastStart = new Map();
  function once(name, time) {
    if ((lastStart.get(name) ?? -1) > time - 0.001) return false;
    lastStart.set(name, time);
    return true;
  }

  const drumFilter = add(new Tone.Filter({ type: "lowpass", frequency: 18000 }).connect(out));
  const bassDuck = add(new Tone.Gain(1).connect(out));
  const bassFilter = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -24 }).connect(bassDuck));
  const pump = add(new Tone.Gain(1).connect(out));
  const sawTone = add(new Tone.Filter({ type: "lowpass", frequency: 3800, rolloff: -24 }).connect(pump)); // see SAW_CUTOFF
  const synthBus = add(new Tone.Gain(1).connect(sawTone));
  const fxDuck = add(new Tone.Gain(1).connect(out));
  const fxTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -24 }).connect(fxDuck));

  // ── Drums ───────────────────────────────────────────────────
  // Kick: a sine diving from about 350 Hz down to F1. (Tone's decays are
  // exponential and fall much faster than the number suggests: 0.6 s
  // sounds like a tight, punchy kick that leaves room for the bass.)
  const kickSynth = add(
    new Tone.MembraneSynth({
      pitchDecay: 0.04, octaves: 8, volume: -7.5,
      envelope: { attack: 0.001, decay: 0.6, sustain: 0, release: 0.05 },
    }).connect(drumFilter),
  );
  function kick(time, velocity = 1) {
    if (!once("kick", time)) return;
    kickSynth.triggerAttackRelease("F1", 0.2, time, velocity);
    dip(bassDuck.gain, time, 0.1, 0.13); // the bass gets out of the way...
    dip(pump.gain, time, 0.35, 0.32); // ...the synths pump...
    dip(fxDuck.gain, time, 0.4, 0.25); // ...and so do the risers
  }

  // Clap: three quick bursts of band-passed noise, the last one with a tail
  const clapTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 }).connect(drumFilter));
  const clapFilter = add(new Tone.Filter({ type: "bandpass", frequency: 1300, Q: 0.8 }).connect(clapTone));
  send(clapTone, reverbIn, 0.22);
  const clapSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" }, volume: -11,
      envelope: { attack: 0.001, decay: 0.25, sustain: 0, release: 0.02 },
    }).connect(clapFilter),
  );
  function clap(time, velocity = 1) {
    if (!once("clap", time)) return;
    [0, 0.011, 0.022].forEach((offset, i) => {
      const decay = i === 2 ? 0.25 : 0.009;
      clapSynth.envelope.decay = decay;
      clapSynth.triggerAttackRelease(decay, time + offset, velocity * (i === 2 ? 1 : 0.7));
    });
  }

  // Snare: for fills and the build's roll
  const snareTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -24 }).connect(drumFilter));
  send(snareTone, reverbIn, 0.25);
  const snareSynth = add(
    new Tone.NoiseSynth({
      noise: { type: "white" }, volume: -16,
      envelope: { attack: 0.001, decay: 0.18, sustain: 0, release: 0.02 },
    }),
  );
  snareSynth.chain(add(new Tone.Filter({ type: "highpass", frequency: 300 })), snareTone);
  function snare(time, velocity = 1) {
    if (once("snare", time)) snareSynth.triggerAttackRelease(0.12, time, velocity);
  }

  // Hats and ride: noise through a band of 7-10 kHz, kept modest.
  // hatFilter follows HAT_CUTOFF.
  const hatFilter = add(new Tone.Filter({ type: "lowpass", frequency: 3000 }).connect(drumFilter));
  const hatBus = add(new Tone.Gain(1).connect(hatFilter));
  function noiseHit(volume, decay, highpass, lowpass) {
    const synth = add(
      new Tone.NoiseSynth({
        noise: { type: "white" }, volume,
        envelope: { attack: 0.001, decay, sustain: 0, release: 0.03 },
      }),
    );
    synth.chain(
      add(new Tone.Filter({ type: "highpass", frequency: highpass })),
      add(new Tone.Filter({ type: "lowpass", frequency: lowpass })),
      hatBus,
    );
    return synth;
  }
  const closedSynth = noiseHit(-31, 0.07, 8000, 11000);
  const openSynth = noiseHit(-29, 0.35, 7000, 10000);
  const rideSynth = noiseHit(-40, 0.9, 5500, 9000);
  const closedHat = (time, v) => once("closed", time) && closedSynth.triggerAttackRelease(0.06, time, v);
  const openHat = (time, v) => once("open", time) && openSynth.triggerAttackRelease(0.25, time, v);
  const ride = (time, v) => once("ride", time) && rideSynth.triggerAttackRelease(0.6, time, v);

  // Crash: a recorded cymbal, kept soft and dark (it rings a long time)
  const crashTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -24 }).connect(out));
  send(crashTone, reverbIn, 0.3);
  const crashes = add(kit("drums", { volume: VOLUME.crash }));
  crashes.chain(add(new Tone.Filter({ type: "highpass", frequency: 400 })), crashTone);
  const crash = (time, v = 1) => once("crash", time) && crashes.play("crash", time, v);

  // The four-to-the-floor beat. fill: "small" (snare on the last beat) or
  // "big" (snare 16ths through the second half of the bar, no kick on beat 4).
  function beat(time, bar, step, { clap: clapOn = true, open = true, closed = HATS, ride: ridePattern = null, fill = null } = {}) {
    const from = fill === "big" ? 8 : fill === "small" ? 12 : 16;
    const filling = step >= from;
    if (step % 4 === 0 && !(fill === "big" && step === 12)) kick(time);
    if (clapOn && (step === 4 || step === 12) && !filling) clap(time, 0.9);
    if (open && step % 4 === 2) openHat(time, 0.6 + 0.2 * hash(bar, step, 1));
    const c = closed && hit(closed, step);
    if (c) closedHat(time, c * (0.5 + 0.2 * hash(bar, step, 2)));
    const r = ridePattern && hit(ridePattern, step);
    if (r) ride(time, r * 0.6);
    if (filling) {
      snare(time, 0.3 + (0.6 * (step - from + 1)) / (16 - from));
      if (fill === "big" && step === 15) snare(time + steps(0.5), 0.95);
    }
  }

  // ── Bass: a plucky saw (filter envelope) over a sine sub ────
  const bass = add(
    new Tone.MonoSynth({
      oscillator: { type: "sawtooth" }, volume: -12,
      filter: { type: "lowpass", rolloff: -24, Q: 2 },
      envelope: { attack: 0.003, decay: 0.08, sustain: 0.5, release: 0.035 },
      filterEnvelope: { attack: 0.002, decay: 0.07, sustain: 0.15, release: 0.04, baseFrequency: 110, octaves: 3.3 },
    }).connect(bassFilter),
  );
  const sub = add(
    new Tone.Synth({
      oscillator: { type: "sine" }, volume: -15,
      envelope: { attack: 0.004, decay: 0.05, sustain: 0.85, release: 0.035 },
    }).connect(bassFilter),
  );

  // The rolling bass: three short notes after every kick. The off-beat 8th leads.
  const BASS_VELOCITY = [0, 0.72, 1, 0.84];
  function rollingBass(time, bar, step, pattern, level = 1) {
    const n = noteAt(pattern, step);
    const v = level * BASS_VELOCITY[step % 4] * (0.94 + 0.06 * hash(bar, step, 3));
    if (!n || v <= 0) return;
    const root = CHORDS[chordAt(bar)].root;
    const shift = { o: 12, f: 7 }[n.symbol] ?? 0;
    const length = steps(0.6); // short, so each note has died away before the next
    sub.envelope.attack = 0.004;
    sub.envelope.release = 0.035;
    if (once("bass", time)) bass.triggerAttackRelease(transpose(root, 12 + shift), length, time, v);
    if (once("sub", time)) sub.triggerAttackRelease(root, length, time, v);
  }

  // In the breakdown the sub swells slowly under each chord instead
  function subSwell(time, bar, sb, from, until, velocity) {
    if (sb < from || sb >= until || (sb !== from && !chordChanged(bar))) return;
    const bars = Math.min(chordLength(bar, 4), until - sb);
    sub.envelope.attack = 0.6;
    sub.envelope.release = 0.8;
    if (once("sub", time)) sub.triggerAttackRelease(CHORDS[chordAt(bar)].root, steps(16 * bars) - 0.9, time, velocity);
  }

  // ── Supersaws: pad, gate, lead and pluck ────────────────────
  const supersaw = (count, spread) => ({ type: "fatsawtooth", count, spread });

  // Big pad: slow attack, long release, a lowpass that follows PAD_CUTOFF.
  // (Keep fatsawtooth count at 3, the default: any other count makes each new
  // PolySynth voice rebuild its oscillators without a scheduled time.)
  const padLevel = add(new Tone.Gain(1).connect(synthBus)); // see PAD_LEVEL
  const padFilter = add(new Tone.Filter({ type: "lowpass", frequency: 300, rolloff: -24 }).connect(padLevel));
  send(padLevel, reverbIn, 0.35);
  const pad = add(
    new Tone.PolySynth({
      voice: Tone.Synth, maxPolyphony: 16, volume: -20,
      options: { oscillator: supersaw(3, 40), envelope: { attack: 0.8, decay: 0.6, sustain: 0.8, release: 1.8 } },
    }).connect(padFilter),
  );

  // Gated supersaw: a held chord, chopped into plucks by gateGain (see gateStep)
  const gateGain = add(new Tone.Gain(0).connect(synthBus));
  const gateFilter = add(new Tone.Filter({ type: "lowpass", frequency: 400, rolloff: -24 }).connect(gateGain));
  send(gateGain, reverbIn, 0.15);
  send(gateGain, delayIn, 0.1);
  const gate = add(
    new Tone.PolySynth({
      voice: Tone.Synth, maxPolyphony: 12, volume: -13,
      options: { oscillator: supersaw(3, 30), envelope: { attack: 0.005, decay: 0.1, sustain: 1, release: 0.1 } },
    }).connect(gateFilter),
  );

  // Start a held chord on a pad-like synth at every chord change while the part
  // plays, when the part comes in (section bar `from`), and so also when playback
  // starts there. It lasts until the next change, or until the part stops at `until`.
  function holdChord(synth, voicing, time, bar, sb, from, until, velocity, octave = 0) {
    if (sb < from || sb >= until || (sb !== from && !chordChanged(bar))) return;
    const bars = Math.min(chordLength(bar, 4), until - sb);
    const notes = CHORDS[chordAt(bar)][voicing].map((n) => (octave ? transpose(n, octave) : n));
    synth.triggerAttackRelease(notes, steps(16 * bars) - 0.04, time, velocity);
  }

  // One step of the gate: snap open, fall away like a pluck, and shut before the
  // next step. Every move is a ramp of at least 5 ms, so there are no clicks.
  function gateStep(time, step, pattern, level) {
    const n = noteAt(pattern, step);
    if (!n) return; // shut: the last slice already closed the gate
    const v = level * (n.symbol === "o" ? 0.55 : 1);
    const length = steps(n.length);
    const g = gateGain.gain;
    g.cancelAndHoldAtTime(time);
    g.linearRampToValueAtTime(v, time + 0.005);
    g.linearRampToValueAtTime(v * 0.55, time + length * 0.45);
    g.linearRampToValueAtTime(v * 0.3, time + length * 0.75);
    g.linearRampToValueAtTime(0, time + length * 0.94);
  }

  // Lead: the theme on a wide supersaw, doubled an octave down
  const leadFilter = add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -24 }).connect(synthBus));
  send(leadFilter, reverbIn, 0.3);
  send(leadFilter, delayIn, 0.2);
  const lead = add(
    new Tone.PolySynth({
      voice: Tone.Synth, maxPolyphony: 12, volume: -11,
      options: { oscillator: supersaw(3, 25), envelope: { attack: 0.012, decay: 0.25, sustain: 0.75, release: 0.3 } },
    }).connect(leadFilter),
  );
  // harmony: add a line a third below (along the scale), for the second climax
  function leadLine(line, time, step, velocity, harmony = false) {
    const n = line && lineAt(line, step);
    if (!n) return;
    const notes = [n.note, transpose(n.note, -12)];
    if (harmony) notes.push(below(n.note, 2));
    lead.triggerAttackRelease(notes, steps(n.length) - 0.01, time, velocity);
  }

  // Pluck: a short supersaw blip with dotted-8th echoes, for the hints and arpeggios
  const pluckFilter = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -24 }).connect(synthBus));
  send(pluckFilter, delayIn, 0.35);
  send(pluckFilter, reverbIn, 0.25);
  const pluck = add(
    new Tone.Synth({
      oscillator: supersaw(3, 20), volume: -11,
      envelope: { attack: 0.003, decay: 1, sustain: 0, release: 0.15 },
    }).connect(pluckFilter),
  );
  function pluckLine(line, time, step, velocity) {
    const n = line && lineAt(line, step);
    if (n && once("pluck", time)) pluck.triggerAttackRelease(n.note, Math.min(steps(n.length), 0.3), time, velocity);
  }
  function pluckArp(time, bar, step, velocity) {
    if (step % 2) return;
    const note = transpose(CHORDS[chordAt(bar)].gate[ARP[step / 2]], 12);
    if (once("pluck", time)) pluck.triggerAttackRelease(note, steps(1.5), time, velocity * (0.85 + 0.15 * hash(bar, step, 4)));
  }

  // ── Piano and strings (the breakdown) ───────────────────────
  // Piano: played softly, a little darkened
  const piano = add(sampler("piano", { release: 0.8, volume: VOLUME.piano }));
  const pianoLevel = add(new Tone.Gain(1).connect(out)); // see PIANO_LEVEL
  const pianoTone = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }).connect(pianoLevel));
  piano.connect(pianoTone);
  send(pianoLevel, reverbIn, 0.5);
  send(pianoLevel, delayIn, 0.1);

  function pianoLine(line, time, step, octave, velocity) {
    const n = line && lineAt(line, step);
    if (n) piano.triggerAttackRelease(transpose(n.note, octave), Math.min(steps(n.length), 1.2), time, velocity);
  }
  // Left hand: root and fifth on the downbeat, a chord tone on beat 3
  function pianoLeft(time, bar, step, velocity) {
    const chord = CHORDS[chordAt(bar)];
    if (step === 0) piano.triggerAttackRelease(chord.left, 1.5, time, velocity);
    if (step === 8) piano.triggerAttackRelease(chord.pad[1], 0.8, time, velocity * 0.6);
  }
  // Broken chords in 8ths, rippling under the strings
  function pianoArp(time, bar, step, octave, velocity) {
    if (step % 2) return;
    const note = transpose(CHORDS[chordAt(bar)].gate[ARP[step / 2]], octave);
    piano.triggerAttackRelease(note, 0.4, time, velocity * (0.8 + 0.2 * hash(bar, step, 5)));
  }

  // Strings: a slow bow
  const stringsFilter = add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 }));
  stringsFilter.connect(synthBus);
  send(stringsFilter, reverbIn, 0.5);
  const strings = add(sampler("strings", { attack: 0.18, release: 0.9, volume: VOLUME.strings }).connect(stringsFilter));
  // The theme in two octaves, slightly overlapped so it's legato
  function stringsLine(line, time, step, velocity) {
    const n = line && lineAt(line, step);
    if (n) strings.triggerAttackRelease([n.note, transpose(n.note, -12)], steps(n.length) + 0.03, time, velocity);
  }

  // ── Risers ──────────────────────────────────────────────────
  // Both run all the time (started once, here) and are shaped by
  // automation lanes, so they're right wherever playback starts.
  // The noise: a band-pass sweep, plus a steep lowpass that follows it, because
  // white noise has a lot of energy far above the band.
  const noiseGain = add(new Tone.Gain(0).connect(fxTone));
  const noiseTone = add(new Tone.Filter({ type: "lowpass", frequency: 1000, rolloff: -24 }).connect(noiseGain));
  const noiseFilter = add(new Tone.Filter({ type: "bandpass", frequency: 500, Q: 1.1 }).connect(noiseTone));
  send(noiseGain, reverbIn, 0.35);
  add(new Tone.Noise({ type: "white", volume: -12 }).connect(noiseFilter)).start(0);

  const riserGain = add(new Tone.Gain(0).connect(fxTone));
  const riserTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -24 }).connect(riserGain));
  send(riserGain, reverbIn, 0.3);
  const riserOsc = add(new Tone.FatOscillator({ frequency: 116.5, type: "sawtooth", count: 3, spread: 25, volume: -24 }));
  riserOsc.chain(add(new Tone.Filter({ type: "highpass", frequency: 200 })), riserTone);
  riserOsc.start(0);

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section }; section.bar (sb) counts from
  // the start of the section.

  function intro({ time, bar, step, section }) {
    const sb = section.bar;
    const fill = sb === 15 ? "big" : sb === 7 ? "small" : null;
    // Kick from the very first beat; off-beat hats, then claps and the bass
    beat(time, bar, step, { clap: sb >= 8, open: sb >= 4, closed: sb < 4 ? HATS_INTRO : HATS, fill });
    if (sb >= 8 && !(sb === 15 && step >= 8)) rollingBass(time, bar, step, BASS.roll, 0.9);
  }

  function groove({ time, bar, step, section }) {
    const sb = section.bar;
    const second = section.second;
    const phrase = sb % 8;
    const last = sb === section.bars - 1;
    const stop = last && step >= 8; // the big fill at the end
    if (step === 0 && sb === 0) crash(time, second ? 1 : 0.8);
    if (step === 0 && sb === 16 && !second) crash(time, 0.55);

    let ridePattern = null;
    if (second) ridePattern = sb < 16 ? RIDE_8THS : sb < 24 ? RIDE_QUARTERS : null;
    else if (sb >= 16) ridePattern = RIDE_QUARTERS;
    beat(time, bar, step, { ride: ridePattern, fill: last ? "big" : phrase === 7 ? "small" : null });
    if (!stop) rollingBass(time, bar, step, (second ? BASS_PHRASE_2 : BASS_PHRASE)[phrase]);

    // Groove 1: a dark pad from the start, the gate from bar 8 (both open up
    // through PAD_CUTOFF and GATE_CUTOFF). Groove 2: both all along.
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, section.bars, 0.7);
      holdChord(gate, "gate", time, bar, sb, second ? 0 : 8, section.bars, 0.8);
    }
    if (!stop && (second || sb >= 8)) {
      const pattern = second ? (sb < 16 ? GATES.c : GATES.a) : sb < 24 ? GATES.a : GATES.b;
      gateStep(time, step, pattern, second ? 0.9 : 0.6 + (0.3 * (sb - 8)) / 24);
    }

    // Groove 1 ends with a quiet sparkle of arpeggios, the pluck's first appearance
    if (!second && sb >= 24 && !last) pluckArp(time, bar, step, 0.35);
    // Groove 2 remembers the theme: the pluck, then the piano over the beat,
    // then the pluck's three-note hints, like the first time round
    if (second && sb >= 8 && sb < 16) pluckLine(THEME[sb - 8], time, step, 0.7);
    if (second && sb >= 16 && sb < 24) pianoLine(THEME[sb - 16], time, step, 0, 0.75);
    if (second && sb >= 24 && !last) pluckLine(HINTS[sb - 24], time, step, 0.65);
  }

  function hints({ time, bar, step, section }) {
    const sb = section.bar;
    const last = sb === section.bars - 1;
    const stop = last && step >= 8;
    if (step === 0 && sb === 0) crash(time, 0.8);
    if (step === 0 && sb === 8) crash(time, 0.5);
    beat(time, bar, step, { ride: RIDE_QUARTERS, fill: last ? "big" : sb % 8 === 7 ? "small" : null });
    if (!stop) rollingBass(time, bar, step, BASS_PHRASE[sb % 8]);
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, section.bars, 0.7);
      holdChord(gate, "gate", time, bar, sb, 0, section.bars, 0.8);
    }
    // The gate thins to 8ths as its filter closes toward the breakdown
    if (!stop) gateStep(time, step, sb < 12 ? GATES.b : GATES.eighths, 0.72);
    // Three notes at a time, then whole hooks, then a pickup into the piano
    pluckLine(HINTS[sb], time, step, 0.75);
  }

  function breakdown({ time, bar, step, section }) {
    const sb = section.bar;
    const stringsLead = section.voice === "strings";
    const lift = sb >= 8; // the D flat major half of the theme
    if (step === 0 && sb === 0) crash(time, stringsLead ? 0.4 : 0.6);
    if (step === 0 && sb === 8 && stringsLead) crash(time, 0.45);
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, section.bars, stringsLead ? 0.65 : 0.55);
      subSwell(time, bar, sb, stringsLead ? 0 : 8, section.bars, stringsLead ? 0.6 : 0.5);
    }
    if (stringsLead) {
      // The strings carry the theme; the piano ripples underneath, rising for the lift
      stringsLine(THEME[sb], time, step, lift ? 0.85 : 0.7);
      pianoArp(time, bar, step, lift ? 0 : -12, lift ? 0.34 : 0.3);
    } else {
      // The piano alone: low and close at first, up an octave for the lift
      pianoLine(THEME[sb], time, step, lift ? 0 : -12, lift ? 0.62 : 0.55);
      pianoLeft(time, bar, step, 0.42);
    }
  }

  function build({ time, bar, step, section }) {
    const sb = section.bar;
    const progress = (sb * 16 + step) / (section.bars * 16);
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, section.bars, 0.6);
      holdChord(gate, "gate", time, bar, sb, 0, section.bars, 0.8);
    }
    // The last beat is a breath: everything stops but the reverb
    if (sb === section.bars - 1 && step >= 12) {
      if (step === 12) pad.releaseAll(time);
      return;
    }

    gateStep(time, step, sb < 8 ? GATES.eighths : GATES.roll, 0.5 + 0.2 * progress);
    // The pluck plays the whole minor half of the theme, then loops a hook
    pluckLine(sb < 8 ? THEME[sb] : sb < 12 ? THEME[2] : THEME[6], time, step, 0.5 + 0.25 * progress);
    // Bass: plain off-beats, then rolling, then out for the last two bars
    if (sb < 8) rollingBass(time, bar, step, BASS.off, 0.8);
    else if (sb < 14) rollingBass(time, bar, step, BASS.roll, 0.85);
    // The kick comes back halfway, then drops out with the bass
    if (sb >= 8 && sb < 14) {
      if (step % 4 === 0) kick(time, 0.6 + 0.25 * progress); // the gate and bass duck under it
      if (step % 4 === 2) openHat(time, 0.5);
    }
    // Snare roll: faster and louder, opening up through DRUM_CUTOFF
    const every = ROLL[sb];
    const velocity = 0.2 + 0.5 * progress;
    if (every < 1) {
      snare(time, velocity);
      snare(time + steps(0.5), velocity);
    } else if (every === 8 ? step === 4 || step === 12 : step % every === 0) {
      snare(time, velocity);
    }
  }

  function climax({ time, bar, step, section }) {
    const sb = section.bar;
    const second = sb >= 16; // the second time round: harmony and arpeggios
    const phrase = sb % 8;
    const last = sb === section.bars - 1;
    const stop = last && step >= 8;
    if (step === 0 && (sb === 0 || sb === 16)) crash(time, 1);
    if (step === 0 && (sb === 8 || sb === 24)) crash(time, 0.6);
    beat(time, bar, step, { ride: RIDE_8THS, fill: last || sb === 15 ? "big" : phrase === 7 ? "small" : null });
    if (!stop) rollingBass(time, bar, step, (phrase % 2 ? BASS.climb : BASS.roll));
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, section.bars, 0.8);
      holdChord(gate, "gate", time, bar, sb, 0, section.bars, 0.85);
    }
    if (!stop) gateStep(time, step, sb % 16 < 8 ? GATES.c : GATES.a, 0.75);
    leadLine(THEME[sb % 16], time, step, 0.85, second);
    if (second && !last) pluckArp(time, bar, step, 0.45);
  }

  function outro({ time, bar, step, section }) {
    const sb = section.bar;
    if (step === 0 && sb === 0) crash(time, 0.8);
    // The sunrise: a high, soft D flat major pad from bar 24
    if (step === 0) holdChord(pad, "pad", time, bar, sb, 24, section.bars, 0.5, 12);
    // One last kick and crash, then everything rings out
    if (sb >= 30) {
      if (sb === 30 && step === 0) {
        kick(time);
        crash(time, 0.9);
      }
      return;
    }
    beat(time, bar, step, {
      clap: sb < 28,
      ride: sb < 8 ? RIDE_QUARTERS : null,
      fill: sb % 8 === 7 ? "small" : null,
    });
    // Layers peel away: pad and gate fade over 8 bars, the bass sinks out by bar 24
    if (sb < 24) rollingBass(time, bar, step, BASS_PHRASE[sb % 8]);
    // A faint, far-off memory of the hints while the bass sinks
    if (sb >= 16 && sb < 23) pluckLine(HINTS[sb - 16], time, step, 0.4);
    if (step === 0) {
      holdChord(pad, "pad", time, bar, sb, 0, 8, 0.65);
      holdChord(gate, "gate", time, bar, sb, 0, 8, 0.8);
    }
    if (sb < 8) gateStep(time, step, GATES.a, 0.8 * (1 - sb / 8));
  }

  const PLAY = { intro, groove, hints, breakdown, build, climax, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let primed = false; // the first step snaps the lanes into place quickly
  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;

      // Follow the automation lanes.
      const glide = primed ? steps(1) : 0.005;
      primed = true;
      sawTone.frequency.rampTo(SAW_CUTOFF(position), glide, time);
      padFilter.frequency.rampTo(PAD_CUTOFF(position), glide, time);
      padLevel.gain.rampTo(PAD_LEVEL(position), glide, time);
      pianoLevel.gain.rampTo(PIANO_LEVEL(position), glide, time);
      gateFilter.frequency.rampTo(GATE_CUTOFF(position), glide, time);
      bassFilter.frequency.rampTo(BASS_CUTOFF(position), glide, time);
      hatFilter.frequency.rampTo(HAT_CUTOFF(position), glide, time);
      drumFilter.frequency.rampTo(DRUM_CUTOFF(position), glide, time);
      stringsFilter.frequency.rampTo(STRINGS_CUTOFF(position), glide, time);
      noiseFilter.frequency.rampTo(NOISE_FREQ(position), glide, time);
      noiseTone.frequency.rampTo(Math.min(4000, 2 * NOISE_FREQ(position)), glide, time);
      noiseGain.gain.rampTo(NOISE_LEVEL(position), glide, time);
      riserOsc.frequency.rampTo(RISER_PITCH(position), glide, time);
      riserGain.gain.rampTo(RISER_LEVEL(position), glide, time);
      mixHighpass.frequency.rampTo(MIX_HIGHPASS(position), glide, time);
      out.gain.rampTo(MIX_TRIM * FADE(position), glide, time);

      PLAY[section.type]({ time, bar, step, section });
    }),
  );

  return dispose;
}
