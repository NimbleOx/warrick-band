import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "House of Cards",
  style: "Jazz trap",
  description: "Muted trumpet floats over an 808 in B-flat minor. A falling piano line steals the melody, and triplet hats double into a bowed-string refrain.",
  bpm: 144, swing: 0, length: 128,
  tags: ["night", "jazzy", "bass-heavy", "half-time", "astra-6-3-high"],
  sections: [
    { name: "Deal", start: 0, chart: "a", beat: "dry", bass: "long", cut: 240, weight: .62, level: .7, tune: "low" },
    { name: "Bluff", start: 8, chart: "a", beat: "trap", bass: "drop", cut: 470, tune: "call", fill: "roll" },
    { name: "The tell", start: 32, chart: "b", beat: "brush", bass: "skip", cut: 810, tune: "piano", crash: true },
    { name: "Count", start: 48, chart: "a", beat: "dry", bass: "long", cut: 330, weight: .62, level: .68, fill: "run", lift: true },
    { name: "Raise", start: 56, chart: "a", beat: "burst", bass: "skip", cut: 1250, tune: "high", crash: true, fill: "roll" },
    { name: "Queen", start: 80, chart: "b", beat: "trap", bass: "long", cut: 400, tune: "piano", fill: "run" },
    { name: "Showdown", start: 96, chart: "a", beat: "burst", bass: "drop", cut: 910, tune: "call", crash: true, fill: "roll" },
    { name: "Fold", start: 120, chart: "out", beat: "dry", bass: "long", cut: 300, weight: .7, tune: "fold" },
  ],
};

const sound = {
  keys: "piano", lead: "trumpet-harmon", reply: "strings",
  gain: .73, shell: "F3", room: 2, echo: .32, late: .012, tune: "C2", tail: .17,
  wave: { type: "custom", partials: [1, .46, .18, .21, .12] },
  sub: -10.5, bite: -14.5, slide: 12, chordDb: 2, leadDb: 0, replyDb: -7, scoop: 160,
  hand: true, drums: { hat: -14, snare: -8 }, rates: { snare: 1.21, clap: .88 },
};

const charts = {
  a: [
    "Bb1 Ab3 C4 Db4 F4",
    "F1 Ab3 C4 Eb4 G4",
    "Gb1 Bb3 Db4 F4 Ab4",
    "F1 A3 C4 Eb4 Gb4",
    "Bb1 Ab3 C4 Db4 F4",
    "Db2 Ab3 C4 Eb4 F4",
    "C2 Bb3 Db4 Eb4 Gb4",
    "F1 A3 C4 Eb4 G4",
  ],
  b: [
    "Eb2 G3 Bb3 Db4 F4",
    "Ab1 Gb3 Bb3 C4 F4",
    "Db2 F3 Ab3 C4 Eb4",
    "Gb1 F3 Ab3 Bb3 Db4",
    "Eb2 Gb3 Bb3 Db4 F4",
    "Bb1 Ab3 C4 Db4 F4",
    "C2 Gb3 Bb3 C4 Eb4",
    "F1 A3 C4 Eb4 Gb4",
  ],
  out: [
    "Gb1 Bb3 Db4 F4",
    "F1 A3 C4 Eb4",
    "Bb1 Ab3 C4 Db4",
    "Bb1 F3 Bb3 Db4",
  ],
};

const beats = {
  dry: {
    kick: "x...............",
    rim: "........x.......",
    hat: "..o...x.......o.",
  },
  trap: {
    kick: "x.....x....x.... x..x......x...o.",
    snare: "........x.......",
    clap: "........x.......",
    hat: "x.x.x.x.x.x.x.x.",
  },
  brush: {
    kick: "x.......o.x.....",
    rim: "....x.......x...",
    ride: "x..ox.x.x..ox.x.",
  },
  burst: {
    kick: "x..x..x......x.. x....x....xx....",
    snare: "........x.......",
    claps: "........x.......",
    hat: "x.x.x.x.x.x.....",
    hatOpen: "......o...x.....",
  },
};

const fills = {
  roll: { from: 12, hits: { kick: "............x...", snare: "............o.ox" } },
  run: { from: 8, hits: { snare: "........x..o..x.", tom: "..........x.xx..", tomLow: "...............x" } },
};

const bass = {
  long: [
    "r----------...c-",
    "r--------..f--..",
  ],
  drop: [
    "r----.o--..r---.",
    "r--r------f-..c-",
    "r-------..f--.o-",
    "r-.o--..r-----c-",
  ],
  skip: [
    "r--o-.r--...f-s-",
    "r----o----rf..c-",
    "r----.r----..o--",
    "r-------..f-r-c-",
  ],
};

const lines = {
  call: [
    ". . F4 - Ab4 C5 Db5 -",
    "C5 - - . Ab4 G4 . .",
    ". Bb4 Db5 - F5 Eb5 Db5 C5",
    "A4 - - - . . Gb4 A4",
    "Bb4 - . F4 Ab4 C5 Db5 F5",
    "Eb5 - C5 Ab4 - . . .",
    "Gb4 Bb4 C5 - Eb5 - Db5 C5",
    "A4 - G4 F4 - . . .",
  ],
  piano: [
    "G5 F5 Db5 Bb4 . G4 Bb4 Db5",
    "C5 - Bb4 Gb4 F4 . C5 Bb4",
    "Ab4 F4 . Eb4 F4 Ab4 C5 Eb5",
    "Db5 - Bb4 Ab4 . F4 . .",
    "Gb4 Bb4 Db5 F5 Eb5 Db5 Bb4 Gb4",
    "F4 - Db4 . Ab4 Bb4 C5 Db5",
    "Eb5 - C5 Bb4 Gb4 - Eb4 .",
    "C4 F4 A4 C5 Gb5 - F5 .",
  ],
  low: [
    "F4 - - - . . Db4 C4",
    ". . C4 Eb4 - . . .",
    "Bb3 - Db4 F4 - - . .",
    "A3 - - . . . . .",
  ],
  // The low line over the closing chart, whose last bars are Bb minor, not F7.
  fold: [
    "F4 - - - . . Db4 C4",
    ". . C4 Eb4 - . . .",
    "Bb3 - Db4 F4 - - . .",
    "Bb3 - - . . . . .",
  ],
  high: [
    "Db5 - C5 Bb4 F4 - - .",
    "Ab4 - C5 Eb5 G5 - - .",
    "F5 - - Db5 Bb4 Ab4 Gb4 .",
    "A4 - C5 Gb5 F5 - . .",
    "F5 Ab5 F5 . Db5 C5 Bb4 F4",
    "Ab4 - C5 . F5 - Eb5 C5",
    "Bb4 - C5 Eb5 Gb5 F5 Eb5 C5",
    "A4 - - C5 F4 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, inFill, comp, sing, chord, strike, drum }) => {
    comp(s.tune === "piano" ? "x--- .... ..o- ...." : "x--- --.. ...o --..", .63, .013);
    if (inFill) return;
    if (s.beat === "burst" && step === 12) {
      const count = b % 4 === 3 ? 6 : 3;
      for (let i = 0; i < count; i++) drum("hat", .56 + .3 * i / count, 4 * i / count, 1.24 - .09 * i);
    }
    if (s.name === "Bluff" && b >= 8 && b < 16) {
      if (b % 2 === 0) sing("reply", "low", .62);
      else sing("lead", "call", .83);
      return;
    }
    sing(s.tune === "piano" ? "keys" : "lead", s.tune, .83);
    if (s.beat === "burst" && b >= 8 && step === 4) strike("reply", chord.slice(1, 3), 10, .55);
    if (s.name === "Bluff" && b >= 16) sing("reply", "call", .58, -12);
  });
}
