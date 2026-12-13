import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Pawnshop Stereo",
  style: "Big beat",
  description: "A four-bar bass-guitar lick, a snare flam and a guitar that keeps cutting across the bar. The band slips into B minor, then gives the drummer eight bars.",
  bpm: 98, swing: 0.12, length: 92,
  tags: ["playful", "retro", "bass-heavy", "groovy", "astra-6-3-high"],
  sections: [
    { name: "Left channel", start: 0, chart: "E", beat: "loose", bass: "walk", cut: 1100 },
    { name: "Needle drop", start: 4, chart: "E", beat: "boom", bass: "riff", cut: 2100, tune: "scratch", crash: true, fill: "flam" },
    { name: "Overdraft", start: 20, chart: "B", beat: "drag", bass: "bend", cut: 1750, tune: "bend", fill: "bucket" },
    { name: "Drum room", start: 32, chart: "E", beat: "kit", bass: null, cut: 900, fill: "bucket" },
    { name: "Right channel", start: 40, chart: "E", beat: "loose", bass: "riff", cut: 1350, tune: "solo", rise: 1000, fill: "flam" },
    { name: "Both barrels", start: 56, chart: "B", beat: "boom", bass: "bend", cut: 2400, tune: "bend", crash: true, fill: "bucket" },
    { name: "Buy it back", start: 72, chart: "E", beat: "boom", bass: "riff", cut: 2600, tune: "scratch", crash: true, fill: "flam" },
    { name: "Loose change", start: 88, chart: "out", beat: "loose", bass: "walk", cut: 950 },
  ],
};

const sound = {
  keys: "piano", lead: "guitar-electric", reply: "trumpet", finger: true, hand: true,
  gain: .76, shell: "D3", room: .73, echo: .18, late: .014, tune: "B1", tail: .24, bite: 0, sub: -9,
  slide: -3, chordDb: 1, leadDb: 0, replyDb: -6, scoop: 110,
  coda({ step, drum, strike }) {
    if (step === 0) strike("lead", "E3", 6, .78, 0, [[.35, 0], [.78, -480]]);
    if (step === 6) drum("rim", .63);
  },
  drums: { kick: -6, snare: -3, tomLow: -4, bell: -17, hat: -12 }, rates: { kick: .93, snare: .84, ghost: .88 },
};

const charts = {
  E: [
    "E1 G3 B3 D4",
    "E1 G3 B3 E4",
    "A1 G3 C#4 E4",
    "G1 B3 D4 F4",
  ],
  B: [
    "B1 A3 D4 F#4",
    "D2 A3 C4 F#4",
    "G1 B3 D4 F#4",
    "F#1 A#3 C#4 E4",
  ],
  out: [
    "A1 C#4 E4 G4",
    "G1 B3 D4 F4",
    "E1 G3 B3 D4",
    "E1 G3 B3 E4",
  ],
};

const beats = {
  loose: {
    kick: "x.....x.x....o..",
    snare: "....x.......x...",
    hat: "x.oxx.o.x.xox.ox",
    rim: ".......o.......x",
  },
  boom: {
    kick: "x..o..x.x....x.. x..x...o..x...x.",
    snare: "....x.......x...",
    ghost: ".o.....o.o.....o",
    hat: "x.xox.x.x.xo..x.",
    hatOpen: "......x.......o.",
    claps: "............x...",
  },
  drag: {
    kick: "x.....o...x..x..",
    snare: "....x.......x...",
    ride: "x..xx.x.x..xx.x.",
    bell: "......o.......x.",
  },
  kit: {
    kick: "x..x....x.x....o x....oxx..x..o..",
    snare: "....x.......x... ...ox....o..x..x",
    ghost: ".oo....o.o.o..o.",
    hat: "x.x.x.x.x.x.x.x.",
    tomLow: "......x......x..",
  },
};

const fills = {
  flam: { from: 12, hits: { snare: "............x.xx", kick: ".............x.." } },
  bucket: { from: 8, hits: { tom: "........x.xo....", tomLow: "............x.ox", kick: "........x....x..", snare: ".........x.x...." } },
};

const bass = {
  riff: [
    "r-.r..o.s-.f.t-.",
    "r.r...t.f-..s.o.",
    "r--.o.r..s.f..t.",
    "r-.t..f-s-.f..c-",
  ],
  walk: [
    "r---..t.f--...o-",
    "r-.t..f.s-..o.c-",
  ],
  bend: [
    "r--..f-.s-.o.f..",
    "r-.o..s.f..t..c-",
    "r---.o..f-.t..r.",
    "r.f..o..s.f.t.c-",
  ],
};

const lines = {
  scratch: [
    "E3 . . G3 A3 Bb3 B3 .",
    ". D4 B3 . G3 E3 - .",
    "A3 . C#4 E4 . G4 E4 C#4",
    "D4 . Bb3 B3 . G3 . D3",
  ],
  bend: [
    "F#4 - . D4 B3 A3 B3 .",
    "A4 . F#4 D4 C4 A3 . .",
    "B3 D4 F#4 - G4 F#4 D4 B3",
    "C#4 . E4 C#4 A#3 . F#3 .",
  ],
  solo: [
    "E4 G4 A4 Bb4 B4 - D5 B4",
    "G4 . E4 D4 B3 Bb3 A3 G3",
    "A3 C#4 E4 G4 A4 - G4 E4",
    "D4 F4 G4 A4 - . Bb4 B4",
    "E5 - D5 B4 G4 A4 Bb4 B4",
    ". E4 - D4 B3 . G3 E3",
    "A3 . C#4 E4 A4 G4 E4 C#4",
    "D4 - B3 Bb3 G3 - . D3",
  ],
  stab: [
    ". . B4 . . . . D5",
    ". . . . . B4 . .",
    ". . E5 . . . C#5 .",
    ". D5 . . B4 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, inFill, drum, sing, comp, strike, chord }) => {
    if (s.beat === "kit") {
      // Leave four bars to the drummer, then answer with piano jabs.
      if (b >= 4 && step === 0) strike("keys", chord, 2, .82);
      if (step === 6 || step === 14) drum(b % 2 ? "bell" : "tom", .6, .45);
      if (b === 7) sing("lead", "scratch", .74);
      return;
    }
    if (inFill) return;
    // A flam: the quiet grace note lands about 25 ms ahead of the backbeat on 12.
    if (step === 11 && b % 2 === 1) drum("snare", .56, .75, 1.08);
    comp(b % 2 ? ".... ..x. ...o ..x." : "x-.. ...x ..o. .x..", .74);
    sing("lead", s.tune, .86);
    if (s.tune === "scratch" && (b >= 8 || s.name === "Buy it back")) sing("reply", "stab", .77);
    if (s.tune === "bend" && b >= 8) sing("reply", "bend", .59, 12, .08);
  });
}
