// ─────────────────────────────────────────────────────────────
//  Kintsugi: cinematic ambient in D, 70 bpm.
//
//  Kintsugi is the Japanese art of mending broken pottery with gold,
//  so the cracks become the most beautiful part of the bowl. Here the
//  bowl is a melody. A singing bowl rings, then breaks: one taiko hit
//  and a spill of koto notes. For a while only pieces of the theme are
//  heard, out of order, scattered across the stereo field and between
//  instruments, with silence around them. Then the pieces find their
//  neighbours, the drums wake up, and at the climax the whole theme
//  plays in one line, with gold (bells and a shō-like shimmer) ringing
//  at every seam.
//
//  Everything uses one five-note Japanese scale, the "in" scale on D:
//  D Eb G A Bb. Its two half steps (D-Eb and A-Bb) give it its
//  bittersweet sigh.
//
//  The instruments (the koto, shakuhachi, shō and bowl are synthesized:
//  there are no free recordings of them; the rest are recordings, see
//  src/lib/samples.js):
//    koto        FM plucks that land a touch sharp and settle. A "^"
//                after a note in a melody means the player presses the
//                string to bend up into it from a half step below.
//    shakuhachi  a triangle wave with a breathy noise attack; it bends
//                into "^" notes, swells on long notes, grows a vibrato
//                as a note is held and sags as a phrase runs out of breath
//    taiko       a big drum (odaiko: a concert bass drum), a middle drum
//                (a floor tom) and rim clicks (a woodblock), in a room
//    bowl        inharmonic FM
//    gong        a recorded gong; the same gong played backwards swells into arrivals
//    strings     a string section, slowly bowed, with double basses underneath
//    shō         a high reed cluster: the gold
//
//  The theme is four two-bar pieces (THEME.a to THEME.d below).
//
//  Form (bars):
//     0  Shards     the bowl rings, and breaks at bar 2; pieces of the
//                   theme on koto and a distant shakuhachi, out of order,
//                   over a soft heartbeat
//    16  Gathering  a koto ostinato assembles itself note by note; the
//                   pieces join in pairs (a+b at 18, c+d at 24); the drums
//                   wake up and roll into...
//    32  Gold       the whole theme with driving taiko and the shō, gold
//                   bells at every seam; the second time (bar 40) the koto
//                   doubles it and it climbs to the high D
//    48  Mended     one last drum hit and gong, then calm: the koto plays
//                   the theme gently and the shakuhachi walks slowly home
//    60  Outro      the bowl rings again, whole; the motif once more on
//                   each instrument, and a last strike that rings out
//
//  Like Gravity Well, one conductor function (at the bottom) runs on
//  every 16th note and works everything out from (bar, step, section),
//  so you can start at any section. Slow changes are automation lanes.
// ─────────────────────────────────────────────────────────────
import * as Tone from "tone";
import { automation, collector, everyStep, hit, lineAt, sectionAt, steps } from "../lib/music.js";
import { kit, loadSamples, sampler } from "../lib/samples.js";

export const info = {
  title: "Kintsugi",
  description:
    "Cinematic ambient in the D \"in\" scale (D Eb G A Bb), 70 bpm: koto, shakuhachi and taiko, broken fragments slowly mended into one golden theme.",
  style: "Cinematic ambient", // a short label for the song list
  bpm: 70,
  tags: ["melancholy", "acoustic", "cinematic", "global", "opus-5-5-extra"],
  length: 70, // bars, 4:00
  // chords: one chord per `every` bars (names from CHORDS below)
  sections: [
    { name: "Shards", start: 0, type: "shards", every: 4, chords: ["D", "Eb/D", "Gm/D", "Asus"] },
    { name: "Gathering", start: 16, type: "gathering", every: 2, chords: ["D", "D", "Gm", "Bb", "Eb", "Gm", "D", "Asus"] },
    { name: "Gold", start: 32, type: "gold", every: 1, chords: ["D", "D", "Gm", "Bb", "Eb", "Bb", "Gm", "D"] },
    {
      name: "Mended",
      start: 48,
      type: "mended",
      every: 1,
      chords: ["D", "D", "Gm", "Bb", "Eb", "Bb", "Gm", "D", "Eb/D", "Eb/D", "D", "D"],
    },
    { name: "Outro", start: 60, type: "outro", every: 2, chords: ["D", "D", "Eb/D", "D", "D"] },
  ],
};

// The recordings the song plays; the player loads them before it starts.
export const load = () =>
  Promise.all(["strings", "contrabass", "orchestral-percussion", "drums", "hand-percussion"].map(loadSamples));

// ── Harmony ──────────────────────────────────────────────────
// Every chord is built only from the scale (D Eb G A Bb).
//   strings: the pad voicing        bass: the low strings
//   sho:     the high reed cluster  koto: six tones, low to high, for the ostinato
const CHORDS = {
  // Open fifths on D: home
  D: { strings: ["D3", "A3", "D4", "A4"], bass: "D2", sho: ["A4", "D5", "G5", "A5"], koto: ["D4", "A4", "Bb4", "D5", "Eb5", "A5"] },
  // Ebmaj7 over a held D: the crack (the half step D-Eb right in the middle)
  "Eb/D": { strings: ["G3", "Bb3", "D4", "Eb4"], bass: "D2", sho: ["G4", "Bb4", "D5", "Eb5"], koto: ["D4", "G4", "Bb4", "D5", "Eb5", "G5"] },
  "Gm/D": { strings: ["G3", "Bb3", "D4", "G4"], bass: "D2", sho: ["G4", "Bb4", "D5", "A5"], koto: ["D4", "G4", "Bb4", "D5", "G5", "A5"] },
  // A with D and G above it: hangs, waiting for D
  Asus: { strings: ["G3", "A3", "D4", "A4"], bass: "A1", sho: ["A4", "D5", "G5", "A5"], koto: ["A3", "D4", "G4", "A4", "D5", "G5"] },
  Gm: { strings: ["G3", "D4", "G4", "Bb4"], bass: "G1", sho: ["G4", "Bb4", "D5", "A5"], koto: ["G3", "D4", "G4", "Bb4", "D5", "G5"] },
  Bb: { strings: ["D3", "Bb3", "D4", "A4"], bass: "Bb1", sho: ["A4", "Bb4", "D5", "A5"], koto: ["Bb3", "D4", "A4", "Bb4", "D5", "A5"] },
  // Ebmaj7: the lift under the top of the theme
  Eb: { strings: ["Eb3", "Bb3", "D4", "G4"], bass: "Eb2", sho: ["G4", "Bb4", "D5", "Eb5"], koto: ["Eb4", "G4", "Bb4", "D5", "Eb5", "G5"] },
};

// ── The theme: four pieces of one bowl ───────────────────────
// One note per 16th: "-" holds, "." is silence, "^" bends up into the
// note from a half step below. Each piece is two bars.
const THEME = {
  // the motif: up a fourth, a sigh (D-Eb-D), back down
  a: "A4 - - - D5 - - - - - Eb5^ - D5 - - - | - - - - A4 - - - - - - - - - . .",
  // the answer, climbing back to D
  b: "Bb4 - - - A4 - G4 - - - - - A4 - - - | D5 - - - - - - - - - - - . . . .",
  // the top: up the scale to Bb, sighing down to A and G
  c: "D5 - - G5 - - - - A5 - - - Bb5^ - - - | - - A5 - - - - - G5 - - - - - . .",
  // home: down the whole scale, Bb A G Eb, to D
  d: "D5 - - - Bb4 - A4 - G4 - - - Eb4^ - - - | D4 - - - - - - - - - - - - - . .",
  // the climax version of c: on up to the high D, then cascading down
  c2: "D5 - - G5 - - - - A5 - - - Bb5^ - - - | D6 - - - - - - - Bb5 - A5 - G5 - . .",
};
const join = (...lines) => lines.join(" | ");
const WHOLE = join(THEME.a, THEME.b, THEME.c, THEME.d);
const GOLDEN = join(THEME.a, THEME.b, THEME.c2, THEME.d);
// The last piece at half speed, for the walk home in Mended
const HOMEWARD = `D5 - - - - - - - Bb4 - - - A4 - - - | G4 - - - - - - - Eb4^ - - - - - - -
                  D4 - - - - - - - - - - - - - - - | - - - - - - - - - - - - . . . .`;

// Where the melody plays. who: "flute" (shakuhachi) or "koto".
// pan: where it sits; tremolo: the koto re-plucks long notes;
// yuri: the koto wobbles long notes by pressing the string.
const CUES = [
  // Shards: pieces lying where they fell, each somewhere different
  { bar: 4, who: "koto", line: "A4 - - - D5 - - - - - Eb5^ - D5 - - -", velocity: 0.6, pan: -0.45 },
  { bar: 6, who: "flute", line: ". . . . A5 - - - Bb5^ - - - - - - - | A5 - - - - - - - - - . . . . . .", velocity: 0.5, pan: 0.3 },
  { bar: 8, who: "koto", line: "D6 - Bb5 - A5 - - - G5 - - - - - - -", velocity: 0.45, pan: 0.55 },
  { bar: 10, who: "flute", line: THEME.b, velocity: 0.65, pan: -0.25 },
  { bar: 11, who: "koto", line: ". . . . . . . . G4 - - - Eb4^ - - - | D4 - - - - - - - - - - - - - - -", velocity: 0.55, pan: 0.3 },
  { bar: 13, who: "flute", line: THEME.a, velocity: 0.75, pan: 0 },
  { bar: 15, who: "koto", line: "D5 - - G5 - - - - A5 - - - . . . .", velocity: 0.5, pan: -0.25 },
  // Gathering: the pieces find their neighbours
  { bar: 18, who: "flute", line: join(THEME.a, THEME.b), velocity: 0.8 },
  { bar: 22, who: "koto", line: "A5 - - - Bb5^ - - - A5 - - - G5 - - - | D5 - - - - - - - - - - - . . . .", velocity: 0.6, pan: 0.35, yuri: true },
  { bar: 24, who: "flute", line: join(THEME.c, THEME.d), velocity: 0.85 },
  { bar: 28, who: "koto", line: THEME.a, velocity: 0.65, pan: -0.2, yuri: true },
  { bar: 30, who: "flute", line: "G5 - - - - - - - A5 - - - - - - - | - - - - - - - - - - - - . . . .", velocity: 0.9 },
  // Gold: the whole theme in one line, twice; the koto joins the second time
  { bar: 32, who: "flute", line: WHOLE, velocity: 1 },
  { bar: 40, who: "flute", line: GOLDEN, velocity: 1 },
  { bar: 40, who: "koto", line: GOLDEN, velocity: 0.9, pan: 0.15, tremolo: true },
  // Mended: the koto sings the mended theme; the shakuhachi walks home
  { bar: 48, who: "koto", line: WHOLE, velocity: 0.72, pan: 0, yuri: true },
  { bar: 56, who: "flute", line: HOMEWARD, velocity: 0.7 },
  // Outro: the motif one last time on each
  { bar: 62, who: "flute", line: THEME.a, velocity: 0.6 },
  { bar: 64, who: "koto", line: THEME.a, velocity: 0.6, pan: 0.1, yuri: true },
];
for (const cue of CUES) cue.tokens = cue.line.trim().split(/[\s|]+/);

// ── Koto ostinato (Gathering and Gold) ───────────────────────
// Which of the chord's six koto tones plays on each 16th (null = rest),
// and how hard.
const OSTINATO = [0, null, 2, 3, 4, null, 3, 2, 1, null, 3, 4, 5, 4, 3, null];
const OSTINATO_ACCENT = [1, 0, 0.7, 0.6, 0.85, 0, 0.6, 0.7, 0.95, 0, 0.7, 0.6, 0.85, 0.7, 0.6, 0];
// In Gathering the ostinato puts itself together: the bar (counted from
// the start of Gathering) where each of its notes joins in.
const JOINS = [0, null, 6, 10, 2, null, 12, 8, 0, null, 4, 10, 2, 14, 8, null];

// Koto glissandi: the shards falling (bar 2), the gold sweep (bars 32, 65)
const FALL = ["Bb5", "A5", "G5", "Eb5", "D5", "Bb4", "A4", "G4", "Eb4", "D4"];
const SWEEP = ["D4", "Eb4", "G4", "A4", "Bb4", "D5", "Eb5", "G5", "A5", "Bb5", "D6"];

// ── Taiko ────────────────────────────────────────────────────
// x = hit, o = soft hit. Each list alternates bar by bar.
const DRUMS = {
  // Gathering, bars 24-27: the big drum wakes under a quiet middle drum
  stir: {
    odaiko: ["x... .... .... ....", "x... .... x... ...."],
    nagado: [".... o... .... o...", ".... o... .... o.o."],
  },
  // Gathering, bars 28-29: more urgent; rim clicks join
  rise: {
    odaiko: ["x... ..o. x... ....", "x... ..o. x... o..."],
    nagado: ["..o. x... ..o. x...", "..o. x... ..o. x.oo"],
    ka: ["..o. ..o. ..o. ..o."],
  },
  // Gathering, bars 30-31: the roll into Gold (the last beat is silence)
  roll: {
    odaiko: ["x... x... x... x...", "x... x... x.x. ...."],
    nagado: ["o.o. o.o. o.o. o.oo", "oooo xxxx xxxx ...."],
  },
  // Gold, first time through
  gold: {
    odaiko: ["x... .... x..x ....", "x... ..x. x... ...."],
    nagado: ["..x. x.o. ..x. x.oo", "..x. x.o. ..x. x.o."],
    ka: ["o.x. o.x. o.x. o.x."],
  },
  // Gold, second time: busier
  gold2: {
    odaiko: ["x... ..x. x... ..x.", "x..x ..x. x... x.x."],
    nagado: ["x.xo x.x. x.xo x.x.", "x.xo x.x. x.xo x.xo"],
    ka: ["o.x. o.x. o.x. o.xx"],
  },
  // The fill at the end of the first Gold, and the final roll into Mended
  fill: { odaiko: ["x... .... x... x.x."], nagado: ["x.x. x.x. xxxx xxxx"] },
  finale: { odaiko: ["x..x ..x. x.x. xxxx"], nagado: ["xxxx xxxx xxxx xxxx"] },
};

// ── Envelope shapes ──────────────────────────────────────────
// Tone's "exponential" decay and release are much quicker than their
// times suggest: a "release: 7" is mostly gone within two seconds. For
// sounds that should ring (bowl, gong, pads), RING is a true exponential
// fade over the whole release time, down to -60 dB.
const RING = [...Array(32)].map((_, i) => (i === 31 ? 0 : Math.exp((-6.9 * i) / 31)));

// ── Automation ───────────────────────────────────────────────
// [bar, value] points; the conductor reads these on every 16th note.
// Levels in dB of the recorded instruments: the first place to look when balancing.
const VOLUME = { strings: -11.5, bass: -5, odaiko: -1, nagado: -7, ka: -32, gong: -13.5, swell: -16 };

// Strings: they swell up after the bowl breaks (bar 2) to hold the
// silence, and carry the weight in Gold
const STRINGS_LEVEL = automation([
  [0, 1.2], [2, 1.2], [3, 1.8], [4.5, 1.35], [14, 1.45], [16, 1.1], [28, 1.3], [31.9, 1.3],
  [32, 1.5], [47, 1.5], [48, 1.2], [60, 1.15], [66, 1.1], [70, 0.6],
]);
const STRINGS_CUTOFF = automation(
  [[0, 2000], [2, 2000], [3, 2800], [5, 2200], [12, 2400], [16, 2300], [30, 3200], [32, 5000], [47, 5500], [48, 3000], [60, 2400], [70, 1200]],
  { exponential: true },
);
const BASS_LEVEL = automation([[0, 0.8], [31.9, 0.8], [32, 1.15], [47.9, 1.15], [48, 0.85], [64, 0.8], [70, 0.4]]);

// The shakuhachi steps forward in Gold
const FLUTE_LEVEL = automation([[0, 1], [31.9, 1], [32, 1.3], [47.9, 1.3], [48, 1]]);

// The gold shimmer arrives with Gold and lingers, fading, to the end
const SHO_LEVEL = automation([[0, 0], [31.5, 0], [32, 1.2], [40, 1.45], [47.5, 1.45], [48, 0.8], [56, 0.6], [60, 0.45], [66, 0.25], [69, 0]]);

// Wind: a bed under the silences, swelling into each arrival
const AIR_LEVEL = automation([
  [0, 0.6], [2, 0.6], [2.2, 1], [3, 0.55], [14.5, 0.5], [15.9, 0.85], [16.3, 0.45],
  [29, 0.4], [31.8, 1], [32.2, 0.25], [47, 0.25], [48, 0.5], [58, 0.4], [60, 0.55], [70, 0.3],
]);
const AIR_FREQ = automation(
  [[0, 500], [2.2, 1600], [3, 600], [14.5, 600], [15.9, 1800], [16.3, 700], [29, 700], [31.8, 3000], [32.2, 900], [48, 600], [70, 350]],
  { exponential: true },
);

// Taiko: muffled and far away for the heartbeat, wide open in Gold
// (held back in Gold, where they sit on top of everything else; the
// last hit at bar 48 gets full strength)
const TAIKO_LEVEL = automation([
  [0, 0.9], [16, 0.7], [24, 0.8], [30, 0.95], [31.9, 0.95], [32, 0.76], [40, 0.84], [47.9, 0.84],
  [48, 1], [49, 1], [50, 0.7], [70, 0.7],
]);
const TAIKO_TONE = automation(
  [[0, 2200], [3, 2200], [4.5, 320], [16, 340], [24, 800], [28, 1800], [31.75, 4500], [32, 6000], [48.5, 6000], [50, 600], [52, 330], [70, 300]],
  { exponential: true },
);

// The heartbeat (a soft, muffled lub-dub on the big drum)
const HEART = automation([
  [0, 0], [5.9, 0], [6, 0.45], [16, 0.55], [23.9, 0.75], [24, 0],
  [51.9, 0], [52, 0.45], [58, 0.3], [59, 0], [59.9, 0], [60, 0.35], [63, 0.25], [64, 0],
]);

// How far away the shakuhachi sounds (1 = far: quieter, darker, more reverb)
const FAR = automation([[0, 1], [9, 0.7], [13, 0.45], [16, 0.35], [30, 0.1], [32, 0], [48, 0.15], [56, 0.25], [60, 0.5], [62, 0.6], [70, 0.9]]);

// Glints: stray high koto notes (shards in the light, later gold dust)
const DUST = automation([[0, 0], [3, 0], [3.1, 0.06], [12, 0.09], [15, 0.05], [16, 0], [55.9, 0], [56, 0.22], [60, 0.15], [64, 0.06], [66, 0]]);

const ECHO = automation([[0, 0.45], [16, 0.35], [32, 0.22], [48, 0.35], [60, 0.45]]);
// Section loudness on the whole mix (Gold gets its weight from the
// instruments instead, so its drum hits don't get louder), then the final fade
const LEVEL = automation([
  [0, 1.12], [15.75, 1.12], [16, 1.06], [31.75, 1.06], [32, 0.85], [47.9, 0.85], [48, 1], [49, 1.15],
  [59.75, 1.15], [60, 1.18], [66, 1.18], [68, 0.75], [70, 0.15],
]);

// ── Helpers ──────────────────────────────────────────────────
// A deterministic stand-in for Math.random(): the same (bar, step, salt)
// always gives the same number between 0 and 1.
function hash(bar, step, salt = 0) {
  let h = Math.imul(bar + 1, 0x9e3779b1) ^ Math.imul(step + 17, 0x85ebca77) ^ Math.imul(salt + 101, 0xc2b2ae3d);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

// Note names (flats or sharps) → MIDI numbers → Hz
const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function midiOf(note) {
  const [, letter, accidental, octave] = note.match(/^([A-G])(#|b)?(-?\d)$/);
  return LETTERS[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0) + (Number(octave) + 1) * 12;
}
const hz = (note, semitones = 0) => 440 * 2 ** ((midiOf(note) + semitones - 69) / 12);
const HIGHEST = midiOf("D6"); // the koto gets thin and piercing above this

// "Eb5^" → { name: "Eb5", rise: true }
const parse = (token) => (token.endsWith("^") ? { name: token.slice(0, -1), rise: true } : { name: token, rise: false });

// The chord at any bar, and how many bars it lasts from there
function chordName(bar) {
  const s = sectionAt(info, Math.min(Math.max(bar, 0), info.length - 1));
  return s.chords[Math.floor(s.bar / s.every) % s.chords.length];
}
function chordSpan(bar) {
  let bars = 1;
  while (bar + bars < info.length && chordName(bar + bars) === chordName(bar)) bars++;
  return bars;
}

export function createSong() {
  const { add, dispose } = collector();

  // ── Mixing ──────────────────────────────────────────────────
  //   every instrument ─→ out ─→ rumble filter ─→ gentle lowpass ─→ speakers
  //   toHall(x) ─→ a big hall reverb      room ─→ a small room (taiko)
  //   toEcho(x) ─→ a dark dotted-8th echo (koto and shakuhachi)
  const master = add(new Tone.Filter({ type: "lowpass", frequency: 9000, rolloff: -12 }).toDestination());
  const rumble = add(new Tone.Filter(28, "highpass").connect(master));
  const out = add(new Tone.Gain(1).connect(rumble));

  const hall = add(new Tone.Reverb({ decay: 7.5, preDelay: 0.06 }));
  hall.chain(add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 })), add(new Tone.Gain(0.9)), out);
  const toHall = (amount) => add(new Tone.Gain(amount).connect(hall));

  const room = add(new Tone.Reverb({ decay: 1.8, preDelay: 0.012 }));
  room.chain(add(new Tone.Gain(0.6)), out);

  const echo = add(new Tone.FeedbackDelay({ delayTime: "8n.", feedback: 0.4, wet: 1 }));
  const echoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2800, rolloff: -12 }));
  echo.chain(add(new Tone.Filter(300, "highpass")), echoTone, add(new Tone.Gain(0.55)), out);
  echoTone.connect(toHall(0.4));
  const toEcho = (amount) => add(new Tone.Gain(amount).connect(echo));

  // A slow chorus that spreads the strings and the shō across the stereo field
  const chorus = add(new Tone.Chorus({ frequency: 0.3, delayTime: 4, depth: 0.5, spread: 180, wet: 0.45 }).start());
  chorus.connect(out);

  // ── Strings: a slow pad, and double basses on the root. The pad bows
  //    in slowly, except in Gold, where it comes in more quickly. ────
  const stringsFilter = add(new Tone.Filter({ type: "lowpass", frequency: 2000, rolloff: -12 }));
  const stringsGain = add(new Tone.Gain(0));
  const slowStrings = add(sampler("strings", { attack: 1.6, release: 3, volume: VOLUME.strings }));
  const quickStrings = add(sampler("strings", { attack: 0.45, release: 3, volume: VOLUME.strings }));
  slowStrings.connect(stringsFilter);
  quickStrings.connect(stringsFilter);
  stringsFilter.chain(stringsGain, chorus);
  stringsGain.connect(toHall(0.55));

  const bassGain = add(new Tone.Gain(0));
  const bass = add(sampler("contrabass", { attack: 0.8, release: 2.5, volume: VOLUME.bass }));
  bass.chain(add(new Tone.Filter({ type: "lowpass", frequency: 1200, rolloff: -12 })), bassGain, out);
  bassGain.connect(toHall(0.15));

  // ── Shō: a high cluster of reedy tones (bright partials, filtered) ─
  const shoGain = add(new Tone.Gain(0));
  const sho = add(
    new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: "custom", partials: [1, 0.5, 0.42, 0.25, 0.2, 0.12, 0.08] },
      envelope: { attack: 2.2, decay: 1, sustain: 0.9, release: 3, releaseCurve: RING },
      volume: -24,
    }),
  );
  sho.maxPolyphony = 16;
  sho.chain(add(new Tone.Filter(320, "highpass")), add(new Tone.Filter({ type: "lowpass", frequency: 3200, rolloff: -12 })), shoGain, chorus);
  shoGain.connect(toHall(0.7));

  // ── Koto: FM plucks. Four voices take turns (for the ostinato and
  //    the glissandi), each with its own place in the stereo field;
  //    one more voice plays the melody cues. ─────────────────────
  const KOTO = {
    harmonicity: 3, // the modulator at 3x the pitch: a bright, nasal twang
    modulationIndex: 7,
    oscillator: { type: "sine" },
    modulation: { type: "sine" },
    envelope: { attack: 0.003, decay: 4, sustain: 0, release: 1.2 }, // rings for a second or two
    modulationEnvelope: { attack: 0.003, decay: 0.35, sustain: 0.1, release: 0.6 }, // bright only at the pluck
  };
  const kotoTone = add(new Tone.Filter({ type: "lowpass", frequency: 4500, rolloff: -12 }));
  const kotoBus = add(new Tone.Gain(1));
  kotoBus.chain(add(new Tone.Filter(110, "highpass")), kotoTone, out);
  kotoTone.connect(toHall(0.45));
  kotoTone.connect(toEcho(0.25));
  const kotoVoice = (volume) => {
    const pan = add(new Tone.Panner(0).connect(kotoBus));
    const synth = add(new Tone.FMSynth({ ...KOTO, volume }).connect(pan));
    return { synth, pan };
  };
  const pool = [kotoVoice(-14), kotoVoice(-14), kotoVoice(-14), kotoVoice(-14)];
  const kotoLead = kotoVoice(-12);

  // ── Shakuhachi: a triangle wave, plus breath noise through a band-
  //    pass that follows the pitch ─────────────────────────────────
  const fluteSwell = add(new Tone.Gain(0.8)); // each long note swells and eases
  const vibrato = add(new Tone.Vibrato({ frequency: 4.8, depth: 0 }));
  const fluteTone = add(new Tone.Filter({ type: "lowpass", frequency: 3000, rolloff: -12 }));
  const flutePan = add(new Tone.Panner(0));
  const fluteDry = add(new Tone.Gain(1));
  const flute = add(
    new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.07, decay: 0.3, sustain: 0.85, release: 0.3 },
      volume: -11,
    }),
  );
  flute.chain(fluteSwell, vibrato, fluteTone, flutePan, fluteDry, out);
  const fluteHall = toHall(0.4);
  flutePan.connect(fluteHall);
  flutePan.connect(toEcho(0.2));

  const breathFilter = add(new Tone.Filter({ type: "bandpass", frequency: 1200, Q: 1.4 }));
  const breath = add(
    new Tone.NoiseSynth({
      noise: { type: "pink" },
      envelope: { attack: 0.012, decay: 0.22, sustain: 0.25, release: 0.3 }, // a puff, then a little air
      volume: -20,
    }),
  );
  breath.chain(breathFilter, add(new Tone.Filter({ type: "lowpass", frequency: 5000, rolloff: -12 })), fluteSwell);

  // ── Taiko: big drum, middle drum and rim clicks, in a small room ─
  const taikoTone = add(new Tone.Filter({ type: "lowpass", frequency: 2200, rolloff: -24 }));
  const taikoGain = add(new Tone.Gain(0.9));
  taikoTone.chain(taikoGain, out);
  taikoGain.connect(add(new Tone.Gain(0.5).connect(room)));
  taikoGain.connect(toHall(0.12));

  const odaiko = add(kit("orchestral-percussion", { levels: { bassDrum: VOLUME.odaiko } }).connect(taikoTone));
  const nagado = add(kit("drums", { levels: { tomLow: VOLUME.nagado } }).connect(taikoTone));
  const ka = add(kit("hand-percussion", { levels: { woodblock: VOLUME.ka } }).connect(taikoTone));

  // ── Bowl and gong: inharmonic FM (the partials don't line up the
  //    way a string's do, which is what makes them sound like metal) ─
  const bowl = add(
    new Tone.PolySynth(Tone.FMSynth, {
      harmonicity: 2.76,
      modulationIndex: 1.4,
      oscillator: { type: "sine" },
      modulation: { type: "sine" },
      // a quick drop from the strike, then a long ring (RING) once it's let go
      envelope: { attack: 0.004, decay: 1, sustain: 0.45, release: 16, releaseCurve: RING },
      modulationEnvelope: { attack: 0.003, decay: 0.7, sustain: 0.3, release: 16, releaseCurve: RING },
      volume: -16,
    }),
  );
  bowl.maxPolyphony = 12; // each strike rings for ~17 s
  const bowlTone = add(new Tone.Filter({ type: "lowpass", frequency: 6000, rolloff: -12 }));
  bowl.chain(bowlTone, out);
  bowlTone.connect(toHall(0.6));

  const gong = add(kit("orchestral-percussion", { levels: { gong: VOLUME.gong } }));
  const gongTone = add(new Tone.Filter({ type: "lowpass", frequency: 4000, rolloff: -12 }));
  gong.chain(add(new Tone.Filter(50, "highpass")), gongTone, out);
  gongTone.connect(toHall(0.5));

  // The swell: the gong's recording played backwards, so its long ring
  // rises from nothing towards the stroke, through a filter that opens
  const swellTone = add(new Tone.Filter({ type: "lowpass", frequency: 400, rolloff: -12 }));
  const swellGong = add(kit("orchestral-percussion", { levels: { gong: VOLUME.swell } }));
  swellGong.chain(add(new Tone.Filter(60, "highpass")), swellTone, out);
  swellTone.connect(toHall(0.5));

  // ── Air: pink noise through a moving bandpass, like wind ──────
  const airFilter = add(new Tone.Filter({ type: "bandpass", frequency: 500, Q: 0.8 }));
  const airGain = add(new Tone.Gain(0));
  const air = add(new Tone.Noise({ type: "pink", volume: -7 }));
  air.chain(airFilter, add(new Tone.Filter({ type: "lowpass", frequency: 3500, rolloff: -12 })), airGain, out);
  airGain.connect(toHall(0.5));
  air.start(0); // always running; AIR_LEVEL decides how loud

  // ── Playing things ──────────────────────────────────────────
  // A mono synth throws if two notes start at the same moment (or out of
  // order), so every trigger asks free() first, which skips a note that
  // would start at or before the last one on that synth.
  const lastStart = new Map();
  const lastOf = (synth) => lastStart.get(synth) ?? -1;
  function free(synth, time) {
    if (time <= lastOf(synth) + 0.001) return false;
    lastStart.set(synth, time);
    return true;
  }

  // One koto pluck. hold: how long before the string is damped.
  function pluck(voice, token, time, velocity, pan, { octave = 0, hold = 1.4, yuri = false } = {}) {
    if (!free(voice.synth, time)) return;
    const { name, rise } = parse(token);
    const d = voice.synth.detune;
    d.cancelAndHoldAtTime(time);
    if (rise) {
      // oshide: pluck a half step low, then press the string up to pitch
      d.linearRampToValueAtTime(-100, time + 0.005);
      d.linearRampToValueAtTime(-100, time + 0.08);
      d.linearRampToValueAtTime(0, time + 0.24);
    } else {
      // a plucked string starts a touch sharp and settles
      d.linearRampToValueAtTime(12, time + 0.005);
      d.linearRampToValueAtTime(0, time + 0.14);
    }
    if (yuri) {
      // yuri: a slow wobble, pressing and easing the string
      for (let t = time + 0.45; t + 0.3 < time + Math.min(hold, 1.9); t += 0.3) {
        d.linearRampToValueAtTime(18, t + 0.15);
        d.linearRampToValueAtTime(0, t + 0.3);
      }
    }
    voice.pan.pan.rampTo(pan, 0.01, time);
    voice.synth.triggerAttackRelease(hz(name, octave), hold, time, velocity);
  }

  // A pluck on whichever of the four pool voices has been quiet longest
  function poolPluck(token, time, velocity, pan, options) {
    let voice = null;
    for (const v of pool) {
      if (lastOf(v.synth) < time - 0.001 && (!voice || lastOf(v.synth) < lastOf(voice.synth))) voice = v;
    }
    if (voice) pluck(voice, token, time, velocity, pan, options);
  }

  // One shakuhachi note. first: the start of a phrase (a stronger breath);
  // ending: the last note before a rest (the pitch sags as it fades).
  function blow(token, time, length, velocity, { first, ending }) {
    if (!free(flute, time)) return;
    const { name, rise } = parse(token);
    const frequency = hz(name);

    const d = flute.detune;
    d.cancelAndHoldAtTime(time);
    if (rise) {
      // meri: start flat and lift into the note
      d.linearRampToValueAtTime(-90, time + 0.01);
      d.linearRampToValueAtTime(-70, time + 0.07);
      d.linearRampToValueAtTime(0, time + Math.min(0.32, length * 0.6));
    } else {
      d.linearRampToValueAtTime(0, time + 0.01);
    }
    if (ending && length > 0.6) {
      d.linearRampToValueAtTime(0, time + length - 0.15);
      d.linearRampToValueAtTime(-55, time + length + 0.25);
    }

    // Vibrato: none at first, growing as the note is held
    const v = vibrato.depth;
    v.cancelAndHoldAtTime(time);
    v.linearRampToValueAtTime(0, time + 0.04);
    if (length > 0.8) {
      v.linearRampToValueAtTime(0, time + Math.min(0.55, length * 0.35));
      v.linearRampToValueAtTime(0.18, time + length);
    }

    // Long notes swell and ease off
    const g = fluteSwell.gain;
    g.cancelAndHoldAtTime(time);
    g.linearRampToValueAtTime(0.78, time + 0.03);
    if (length > 0.8) {
      g.linearRampToValueAtTime(1, time + length * 0.6);
      g.linearRampToValueAtTime(0.85, time + length);
    }

    const bf = breathFilter.frequency;
    bf.cancelAndHoldAtTime(time);
    bf.linearRampToValueAtTime(Math.min(frequency * 2.5, 3500), time + 0.01);
    if (free(breath, time)) breath.triggerAttackRelease(length * 0.9, time, first ? 0.9 : 0.5);
    flute.triggerAttackRelease(frequency, length * 0.97, time, velocity);
  }

  // The melody cues that cover this step
  function melody(time, bar, step) {
    for (const cue of CUES) {
      const pos = (bar - cue.bar) * 16 + step;
      if (pos < 0 || pos >= cue.tokens.length) continue;
      const n = lineAt(cue.line, pos);
      if (!n) continue;
      const length = steps(n.length);
      const first = pos === 0 || cue.tokens[pos - 1] === ".";
      const ending = !lineAt(cue.line, pos + n.length);
      if (cue.who === "flute") {
        flutePan.pan.rampTo(cue.pan ?? 0, 0.05, time);
        blow(n.note, time, length, cue.velocity, { first, ending });
        continue;
      }
      const pan = cue.pan ?? 0;
      pluck(kotoLead, n.note, time, cue.velocity * (first ? 1 : 0.88), pan, {
        hold: Math.max(length, 1.2),
        yuri: cue.yuri && n.length >= 6,
      });
      if (cue.tremolo && n.length >= 6) {
        // re-pluck long notes every 8th so they keep ringing
        const { name } = parse(n.note);
        for (let k = 2; k < n.length - 1; k += 2) {
          pluck(kotoLead, name, time + steps(k), cue.velocity * (0.55 - 0.02 * k), pan, { hold: 0.6 });
        }
      }
    }
  }

  // The ostinato note for this step, if it's playing
  function ostinato(time, bar, step, chord, velocity, playing = () => true) {
    const i = OSTINATO[step];
    if (i === null || !playing(step)) return;
    const human = 0.88 + 0.12 * hash(bar, step, 3);
    poolPluck(chord.koto[i], time, velocity * OSTINATO_ACCENT[step] * human, -0.55 + 0.22 * i);
  }

  // A koto glissando through a list of notes. gap: 16ths between notes.
  function glissando(time, notes, velocity, gap) {
    notes.forEach((note, i) => {
      const t = time + steps(i * gap);
      poolPluck(note, t, velocity * (0.6 + (0.4 * i) / (notes.length - 1)), -0.6 + (1.2 * i) / (notes.length - 1));
    });
  }

  // Stray high koto notes from the current chord, now and then
  function dust(time, bar, step, position, chord) {
    const density = DUST(position);
    if (density < 0.01 || step % 2 || hash(bar, step, 20) >= density) return;
    const note = chord.koto[Math.floor(hash(bar, step, 21) * chord.koto.length)];
    const octave = midiOf(note) + 12 <= HIGHEST ? 12 : 0;
    const t = time + steps(0.6 * hash(bar, step, 22));
    poolPluck(note, t, 0.2 + 0.2 * hash(bar, step, 23), -0.7 + 1.4 * hash(bar, step, 24), { octave });
  }

  // Bowl: two tones a hair apart, so it beats slowly like a real one.
  // After the strike it holds briefly, then rings away (see RING).
  function bowlStrike(time, note, velocity) {
    const f = hz(note);
    bowl.triggerAttackRelease([f, f * 1.006], 0.8, time, velocity);
  }
  // Rin: a small, high temple bell (the same bowl, higher)
  const rin = (time, note, velocity) => bowl.triggerAttackRelease(hz(note), 0.3, time, velocity);
  const gongStrike = (time, velocity) => gong.play("gong", time, velocity);

  // The backwards gong rises to its peak a 16th before the downbeat and
  // stops, so it doesn't pile up on the drum and gong that land there.
  function gongSwell(time, length, velocity) {
    if (!free(swellGong, time)) return;
    const rise = length - steps(1);
    const f = swellTone.frequency;
    f.cancelAndHoldAtTime(time);
    f.linearRampToValueAtTime(400, time + 0.01);
    f.exponentialRampToValueAtTime(3500, time + rise);
    swellGong.play("gong", time, velocity, { reverse: rise });
  }

  // The string recordings last 8 s (the double bass's 6 s), and a chord
  // can last four bars (nearly 14 s), so a long chord is bowed again every
  // two bars (the basses every bar and a half), each bow fading out as the
  // next one comes in.
  function bow(section, notes, length, time, velocity, every = steps(32)) {
    for (let at = 0; at < length - 0.5; at += every) {
      const last = at + every >= length - 0.5;
      section.triggerAttackRelease(notes, last ? length - at : every + 0.5, time + at, velocity);
    }
  }

  // A new chord on the strings, low strings and (when it's up) the shō.
  // bars: how long it lasts, so a chord started mid-way still ends on time.
  function changeChord(time, bar, step, position, chord, section) {
    const bars = chordSpan(bar);
    const length = steps(bars * 16 - step) - 0.05;
    const strings = section.type === "gold" ? quickStrings : slowStrings;
    bow(strings, chord.strings.map((n) => hz(n)), length, time, 0.7);
    if (free(bass, time)) bow(bass, hz(chord.bass), length, time, 0.8, steps(24));
    if (SHO_LEVEL(position) > 0 || SHO_LEVEL(position + bars) > 0) {
      sho.triggerAttackRelease(chord.sho.map((n) => hz(n)), length, time, 0.6);
    }
  }

  // Drums: section functions say what to hit on this step (hits), then
  // drums() plays each drum at most once.
  function pattern(hits, groove, bar, step, level) {
    const at = (list) => (list ? hit(list[bar % list.length], step) * level : 0);
    hits.odaiko = Math.max(hits.odaiko, at(groove.odaiko));
    hits.nagado = Math.max(hits.nagado, at(groove.nagado));
    hits.ka = Math.max(hits.ka, at(groove.ka));
  }
  function heartbeat(hits, step, level, beats) {
    if (level < 0.02 || !beats.includes(step)) return;
    hits.odaiko = Math.max(hits.odaiko, level);
    hits.dub = level * 0.6;
  }
  function drums(time, bar, step, hits) {
    const human = (salt) => 0.9 + 0.1 * hash(bar, step, salt);
    if (hits.odaiko > 0 && free(odaiko, time)) odaiko.play("bassDrum", time, Math.min(1, hits.odaiko * human(41)));
    if (hits.dub > 0) {
      const t = time + steps(1.5);
      if (free(odaiko, t)) odaiko.play("bassDrum", t, hits.dub);
    }
    if (hits.nagado > 0 && free(nagado, time)) nagado.play("tomLow", time, Math.min(1, hits.nagado * human(42)), { rate: 0.8 });
    if (hits.ka > 0 && free(ka, time)) ka.play("woodblock", time, Math.min(1, hits.ka * human(43)), { rate: 0.85 });
  }

  // ── Sections ────────────────────────────────────────────────
  // Each gets { time, bar, step, section, position, progress, chord, hits }.
  // section.bar counts from the start of the section.

  function shards({ time, bar, step, section, position, chord, hits }) {
    const b = section.bar;
    if (step === 0) {
      if (b === 0) bowlStrike(time, "D4", 0.8); // the bowl, whole
      if (b === 2) {
        // ...and broken: one drum hit, the gong, a crack of a high bell,
        // and the pieces falling
        hits.odaiko = 1;
        gongStrike(time, 0.55);
        rin(time + steps(0.25), "Eb6", 0.3);
        let offset = 0.5;
        FALL.forEach((note, i) => {
          offset += 0.3 + 0.6 * hash(2, i, 30);
          poolPluck(note, time + steps(offset), 0.7 - i * 0.04, -0.8 + 1.6 * hash(2, i, 31));
        });
      }
      if (b === 8) bowlStrike(time, "A4", 0.4);
      if (b === 15) gongSwell(time, steps(16), 0.4);
    }
    heartbeat(hits, step, HEART(position), b >= 12 ? [0, 8] : [0]);
    dust(time, bar, step, position, chord);
  }

  function gathering({ time, bar, step, section, position, progress, chord, hits }) {
    const b = section.bar;
    if (step === 0) {
      if (b === 0) {
        bowlStrike(time, "D4", 0.55);
        glissando(time, chord.koto, 0.5, 0.5);
      }
      if (b === 14) gongSwell(time, steps(32), 0.7);
    }
    // The ostinato assembles itself (and stops for the breath before Gold)
    const breathing = b === 15 && step >= 12;
    if (!(b === 0 && step < 4) && !breathing) {
      ostinato(time, bar, step, chord, 0.5 + 0.3 * progress, (s) => JOINS[s] !== null && b >= JOINS[s]);
    }
    // Drums: a heartbeat, then the drums wake up and roll
    if (b < 8) heartbeat(hits, step, HEART(position), [0, 8]);
    else if (b < 12) pattern(hits, DRUMS.stir, b, step, 0.5 + 0.05 * (b - 8));
    else if (b < 14) pattern(hits, DRUMS.rise, b, step, 0.75);
    else if (!breathing) pattern(hits, DRUMS.roll, b, step, 0.5 + (0.5 * ((b - 14) * 16 + step)) / 32);
  }

  function gold({ time, bar, step, section, chord, hits }) {
    const b = section.bar;
    const second = b >= 8;
    if (step === 0) {
      if (b === 0) {
        // the arrival: drum, gong and a golden sweep up the koto
        hits.odaiko = 0.85;
        gongStrike(time, 0.55);
        glissando(time, SWEEP, 0.65, 0.5);
      }
      if (b === 8) {
        hits.odaiko = 0.85;
        gongStrike(time, 0.5);
      }
      // Gold at the seams: a bell, and the koto an octave above the
      // shakuhachi as each new piece begins
      if (b % 2 === 0 && b % 8 !== 0) {
        rin(time + steps(1), b % 4 === 0 ? "D6" : "A5", 0.35); // just after the drum
        const n = lineAt(second ? GOLDEN : WHOLE, (b % 8) * 16);
        if (n) {
          const { name } = parse(n.note);
          poolPluck(name, time, 0.6, 0.4, { octave: midiOf(name) + 12 <= HIGHEST ? 12 : 0 });
        }
      }
      if (b === 7) gongSwell(time, steps(16), 0.45);
    }
    if (!(b === 0 && step < 6)) ostinato(time, bar, step, chord, second ? 0.9 : 0.8);

    const groove = b === 7 ? DRUMS.fill : b === 15 ? DRUMS.finale : second ? DRUMS.gold2 : DRUMS.gold;
    const build = b === 15 ? 0.55 + (0.45 * step) / 15 : 1;
    pattern(hits, groove, b, step, (second ? 1 : 0.85) * build);
  }

  function mended({ time, bar, step, section, position, chord, hits }) {
    const b = section.bar;
    if (step === 0) {
      if (b === 0) {
        // the last hit: the bowl is whole again (it rings out just after)
        hits.odaiko = 0.9;
        gongStrike(time, 0.55);
        bowlStrike(time + steps(2), "D4", 0.6);
      }
      if (b === 2 || b === 4 || b === 6) rin(time, b === 4 ? "D6" : "A5", 0.22); // the seams, softly
      if (b === 11) gongSwell(time, steps(16), 0.3);
    }
    // Just the low notes of the ostinato under the koto's theme
    if (b < 8 && (step === 0 || step === 8)) ostinato(time, bar, step, chord, 0.4);
    heartbeat(hits, step, HEART(position), [0]);
    dust(time, bar, step, position, chord);
  }

  function outro({ time, bar, step, section, position, chord, hits }) {
    const b = section.bar;
    if (step === 0) {
      if (b === 0) bowlStrike(time, "D4", 0.7);
      if (b === 6) {
        // the last strike, left to ring out
        bowlStrike(time, "D4", 0.75);
        rin(time + steps(3), "A5", 0.3);
        gongStrike(time, 0.35);
        hits.odaiko = 0.45;
      }
    }
    if (b === 3 && step === 8) rin(time, "A5", 0.25); // a glint as the shakuhachi fades
    // The pieces rise into place one last time
    if (b === 5 && step === 8) glissando(time, SWEEP, 0.55, 0.75);
    heartbeat(hits, step, HEART(position), [0]);
    dust(time, bar, step, position, chord);
  }

  const PLAY = { shards, gathering, gold, mended, outro };

  // ── The conductor: runs on every 16th note ──────────────────
  let started = false; // chords start on the first step played, wherever that is

  add(
    everyStep(({ time, bar, step }) => {
      if (bar >= info.length) return;
      const section = sectionAt(info, bar);
      const position = bar + step / 16;
      const progress = (section.bar * 16 + step) / (section.bars * 16);
      const name = chordName(bar);
      const chord = CHORDS[name];
      const first = !started;
      started = true;

      // Follow the automation lanes. breathe() adds a slow wave on top,
      // so the held sounds never sit perfectly still.
      const glide = steps(1);
      const breathe = (bars, depth) => 1 + depth * Math.sin((2 * Math.PI * position) / bars);
      stringsFilter.frequency.rampTo(STRINGS_CUTOFF(position) * breathe(4, 0.12), glide, time);
      stringsGain.gain.rampTo(STRINGS_LEVEL(position), glide, time);
      bassGain.gain.rampTo(BASS_LEVEL(position), glide, time);
      shoGain.gain.rampTo(SHO_LEVEL(position) * breathe(3, 0.15), glide, time);
      airGain.gain.rampTo(AIR_LEVEL(position) * breathe(2.5, 0.2), glide, time);
      airFilter.frequency.rampTo(AIR_FREQ(position) * breathe(1.75, 0.3), glide, time);
      taikoGain.gain.rampTo(TAIKO_LEVEL(position), glide, time);
      taikoTone.frequency.rampTo(TAIKO_TONE(position), glide, time);
      const far = FAR(position);
      fluteDry.gain.rampTo((1 - 0.5 * far) * FLUTE_LEVEL(position), glide, time);
      fluteHall.gain.rampTo(0.35 + 0.55 * far, glide, time);
      fluteTone.frequency.rampTo(3200 - 1500 * far, glide, time);
      echo.feedback.rampTo(ECHO(position), glide, time);
      out.gain.rampTo(LEVEL(position), glide, time);

      // A new chord when it changes (or straight away if we start mid-chord)
      if (first || (step === 0 && name !== chordName(bar - 1))) {
        changeChord(time, bar, step, position, chord, section);
      }

      melody(time, bar, step);

      const hits = { odaiko: 0, nagado: 0, ka: 0, dub: 0 };
      PLAY[section.type]({ time, bar, step, section, position, progress, chord, hits });
      drums(time, bar, step, hits);
    }),
  );

  return dispose;
}
