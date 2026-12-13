import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Palm Reader",
  style: "Amapiano",
  description: "A pitched log drum ducks in and out of an A-Dorian piano vamp. Shakers and congas keep counting while a marimba and flute play across them in threes.",
  bpm: 113, swing: 0.16, length: 112,
  tags: ["uplifting", "bass-heavy", "global", "groovy", "astra-6-3-high"],
  sections: [
    { name: "Fingers", start: 0, chart: "a", beat: "seed", bass: "root", cut: 620, tune: "seed", level: .77, weight: .76 },
    { name: "First line", start: 8, chart: "a", beat: "shuffle", bass: "log", cut: 920, tune: "cross", fill: "palms" },
    { name: "Crossings", start: 24, chart: "b", beat: "step", bass: "hop", cut: 1200, tune: "flute", crash: true },
    { name: "Turn over", start: 40, chart: "b", beat: "seed", bass: "root", cut: 310, tune: "flute", level: .75, weight: .64, lift: true, fill: "low" },
    { name: "Thumbprint", start: 48, chart: "a", beat: "step", bass: "log", cut: 1550, tune: "cross", crash: true, fill: "low" },
    { name: "Lifeline", start: 72, chart: "b", beat: "shuffle", bass: "hop", cut: 1080, tune: "flute", fill: "palms" },
    { name: "Both hands", start: 88, chart: "a", beat: "step", bass: "hop", cut: 1800, tune: "cross", crash: true, fill: "palms" },
    { name: "Fade in chalk", start: 104, chart: "end", beat: "seed", bass: "root", cut: 490, tune: "seed" },
  ],
};

const sound = {
  keys: "piano", lead: "marimba", reply: "flute",
  gain: .81, room: 1.35, echo: .17, late: .013, tune: "A1", tail: .2,
  wave: { type: "custom", partials: [1, .2, .65, .18, .14] },
  bite: -7, sub: -8.5, decay: .145, hold: .06, slide: 5, chordDb: 0, leadDb: -3, replyDb: -4,
  coda({ step, drum, strike }) {
    if (step === 3 || step === 6) drum("congaLow", .68, 0, step === 3 ? 1 : .75);
    if (step === 6) strike("lead", "A4", 4, .71);
  },
  hand: true, handLevel: -10.5, rates: { congaLow: .81, hatOpen: .9 },
};

const charts = {
  a: [
    "A1 G3 B3 C4 E4",
    "G1 G3 A3 B3 D4",
    "D2 F#3 A3 C4 E4",
    "A1 G3 B3 C4 E4",
    "A1 G3 B3 C4 E4",
    "C2 G3 B3 D4 E4",
    "D2 F#3 A3 C4 E4",
    "E1 G3 B3 D4 F#4",
  ],
  b: [
    "F#1 A3 C4 E4 F#4",
    "G1 G3 B3 D4 E4",
    "C2 G3 B3 D4 E4",
    "B1 A3 D4 F#4 A4",
    "A1 G3 B3 C4 E4",
    "G1 B3 D4 E4 G4",
    "D2 A3 C4 E4 F#4",
    "E1 G3 B3 D4 F#4",
  ],
  end: [
    "D2 A3 C4 E4 F#4",
    "G1 G3 B3 D4 E4",
    "A1 G3 B3 C4 E4",
    "A1 G3 A3 C4 E4",
  ],
};

const beats = {
  seed: {
    kick: "x.......o.......",
    shaker: "x.oxx.oxx.oxx.ox",
    congaHigh: "...o..x......x..",
  },
  shuffle: {
    kick: "x...x...x...x...",
    clap: "....x.......x...",
    shaker: "x.oxx.oxx.oxx.ox",
    conga: "...x..o....o..x.",
    congaLow: ".......x.....o..",
    hatOpen: "..x.......x.....",
  },
  step: {
    kick: "x...x...x...x...",
    claps: "....x.......x...",
    // Closed hats only on the beat, so the off-beat open hats ring until the
    // next one; the shaker keeps the sixteenths going between them.
    hat: "x...x...x...x...",
    hatOpen: "..x...x...x...x.",
    shaker: "...o...o...o...o",
    congaLow: "...x...o..x..o..",
    rim: "......x........o",
  },
};

const fills = {
  palms: { from: 12, hits: { claps: "............x..o", congaHigh: ".............xx.", conga: "...............x" } },
  low: { from: 8, hits: { kick: "........x...x...", conga: ".........ox.....", congaLow: "...........x..xx" } },
};

const bass = {
  log: [
    "r--...o..r.f..o.",
    "..r..o.r..f..rc.",
    "r---.o..r..f.o..",
    "..r.f..o..r-..c-",
  ],
  root: [
    "r---....f---....",
    "r---..o.....f-..",
  ],
  hop: [
    "..r..r.o..f.ro..",
    "r--...o..r.f..c.",
    "r-.o..r.f..r..o.",
    "..r..of..r..o.c.",
  ],
};

const lines = {
  seed: [
    "A4 . . E5 . . C5 .",
    "B4 . . D5 . . G4 .",
    "F#4 . . A4 . . E5 .",
    "C5 - B4 . A4 - . .",
  ],
  cross: [
    "A4 . C5 . . E5 G5 .",
    ". D5 B4 . G4 . . A4",
    "F#4 . A4 C5 . E5 . D5",
    ". C5 B4 . A4 . . E4",
    "A4 B4 C5 . E5 . G5 .",
    ". E5 D5 . B4 G4 . C5",
    "F#4 A4 . C5 D5 . F#5 .",
    "E5 - B4 . G4 . . E4",
  ],
  flute: [
    "E5 - - C5 A4 . C5 D5",
    "B4 - D5 E5 - - . .",
    "G5 - E5 D5 C5 - B4 G4",
    "A4 - - F#4 . . . .",
    "C5 - E5 G5 A5 - G5 E5",
    "D5 - B4 G4 . A4 B4 D5",
    "F#5 - E5 D5 A4 - C5 D5",
    "B4 - G4 F#4 E4 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ b, s, phase, chord, step, comp, drum, sing, strike, inFill }) => {
    comp(b % 2 ? "..x- ...o ..x- ..o." : "x--. ..x- .... .x-.", .67, .012);
    if (inFill) return;
    if (s.name === "Both hands" && b >= 8 && b % 4 === 3) sing("reply", "seed", .61, 12);
    if (s.tune === "flute") sing("reply", "flute", .76);
    else if (s.beat !== "step" || b % 8 >= 2) sing("lead", s.tune, .76);
    // From the fifth bar, claves every three sixteenths cross the four-four
    // and land on a downbeat again every third bar.
    if (phase % 3 === 0 && b >= 4) drum("claves", phase % 6 ? .3 : .47);
    if (s.beat === "step" && b >= 8 && step === 7 && b % 4 !== 3) strike("reply", chord[3], 6, .69);
    if (b % 4 === 3 && step === 15) drum("tomLow", .72, .32, .72);
  });
}
