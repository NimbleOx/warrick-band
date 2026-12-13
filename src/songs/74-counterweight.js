import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Counterweight",
  style: "Rolling drum & bass",
  description: "A clipped string riff snaps back against a sliding F-minor reese. Muted brass takes the long way round it, then the drums turn half-time.",
  bpm: 174, swing: 0, length: 160,
  tags: ["dark", "bass-heavy", "dance", "cinematic", "astra-6-3-high"],
  sections: [
    { name: "Ratchet", start: 0, chart: "pit", beat: "tick", bass: "tread", cut: 260, weight: .62, level: .79, rise: 300, fill: "tight" },
    { name: "Wind up", start: 8, chart: "pit", beat: "march", bass: "push", cut: 480, rise: 1100, lift: true, fill: "climb" },
    { name: "Release", start: 16, chart: "coil", beat: "run", bass: "spring", cut: 1150, tune: "snap", crash: true, fill: "tight" },
    { name: "Slip", start: 40, chart: "coil", beat: "chop", bass: "push", cut: 850, tune: "brass", fill: "climb" },
    { name: "Suspension", start: 56, chart: "air", beat: "slow", bass: "tread", cut: 320, tune: "arch", weight: .57, level: .72 },
    { name: "Double wind", start: 72, chart: "pit", beat: "march", bass: "push", cut: 420, rise: 1600, fill: "climb", lift: true },
    { name: "Overtravel", start: 80, chart: "coil", beat: "chop", bass: "twist", cut: 1550, tune: "snap", crash: true, fill: "tight" },
    { name: "Hang time", start: 112, chart: "air", beat: "slow", bass: "push", cut: 640, tune: "arch", rise: 880, lift: true, fill: "climb" },
    { name: "Last lap", start: 128, chart: "coil", beat: "run", bass: "spring", cut: 1750, tune: "brass", crash: true, fill: "tight" },
    { name: "Coast", start: 152, chart: "home", beat: "tick", bass: "tread", cut: 510, rise: -300, tune: "coda" },
  ],
};

const sound = {
  keys: "strings-spiccato", lead: "trumpet-harmon", reply: "violin",
  gain: .92, sub: -12, shell: "F3", room: 1.3, echo: .21, late: .003, tune: "A1", tail: .21,
  chordDb: -4, leadDb: -1, replyDb: -5, scoop: 64,
  wave: { type: "fatsawtooth", spread: 34 }, bite: -10, slide: -5,
  pulse: (phase) => .68 + .31 * Math.cos(phase * Math.PI / 2),
};

const charts = {
  coil: [
    "F1 Ab3 C4 G4",
    "F1 Ab3 C4 F4",
    "Db2 Ab3 C4 F4",
    "Eb2 G3 Bb3 F4",
    "F1 Ab3 C4 Eb4",
    "Ab1 C4 Eb4 G4",
    "Bb1 Ab3 Db4 F4",
    "C2 G3 Bb3 E4",
  ],
  pit: [
    "F1 Ab3 C4 F4",
    "F1 G3 C4 Eb4",
    "Db2 Ab3 C4 F4",
    "C2 G3 Bb3 E4",
  ],
  air: [
    "Db2 Ab3 C4 Eb4",
    "Eb2 G3 Bb3 Eb4",
    "Ab1 G3 C4 Eb4",
    "F1 Ab3 C4 G4",
    "Bb1 Ab3 Db4 F4",
    "Ab1 G3 C4 Eb4",
    "G1 Bb3 Db4 F4",
    "C2 Bb3 E4 G4",
  ],
  home: [
    "Db2 Ab3 C4 F4",
    "C2 G3 Bb3 E4",
    "F1 Ab3 C4 G4",
    "F1 Ab3 C4 F4",
  ],
};

const beats = {
  tick: {
    kick: "x.......o.......",
    rim: "....x.......x...",
    hat: "..x...x...x...xo",
  },
  march: {
    kick: "x...x...x...x...",
    snare: "....x...o...x.oo",
    hat: "x.xox.xox.xoxoxo",
  },
  run: {
    kick: "x.........x..... x......o..x...o.",
    snare: "....x.......x...",
    ghost: ".......o.o.....o",
    hat: "x.xox.x.xox.x.xo",
    hatOpen: "......o.......x.",
  },
  chop: {
    kick: "x.....x...x..... x..o.....xx.....",
    snare: "....x.......x... ....x......x..x.",
    ghost: "..o....o.....o..",
    ride: "x.x.x.x.x.x.x.x.",
    hat: "...o...x...o...x",
  },
  slow: {
    kick: "x.....o......x..",
    snare: "........x.......",
    hat: "..x...x...x...x.",
  },
};

const fills = {
  tight: { from: 12, hits: { snare: "............x.ox", tom: ".............x.." } },
  climb: { from: 8, hits: { snare: "........x.oxxx..", tomLow: "..........x...x." } },
};

const bass = {
  tread: [
    "r---------..f-..",
    "r-------..o--.c-",
  ],
  spring: [
    "r---..o.r-..s-f-",
    "r--..r-.f--...c-",
    "r----.o...r-.f..",
    "..r-f--.o-..r-c-",
  ],
  push: [
    "r-..r-..o-..f-r-",
    "r--r..o.r-..f-c-",
  ],
  twist: [
    "r--o..r--.f-..s-",
    "..r-f-r-..o-r-c-",
    "r----.r.f-.o..r-",
    "r-.r.o..r-..f-c-",
  ],
};

const lines = {
  coda: [
    "F4 . C5 Ab4 - F4 Eb4 .",
    "G4 - E4 . C4 - . .",
    "F4 . C5 G4 - . F4 .",
    "C4 - . . . . . .",
  ],
  snap: [
    "F4 . C5 Eb5 - . G4 Ab4",
    ". F4 - . . C4 Eb4 E4",
    "F4 . C5 Ab4 - F4 Eb4 .",
    "G4 - Bb4 . . G4 Eb4 C4",
    "F4 . C5 Eb5 - . F5 G5",
    "Ab5 - G5 Eb5 C5 . . .",
    "Db5 . F5 C5 - Bb4 Ab4 .",
    "G4 - E4 . C4 - . .",
  ],
  brass: [
    "C5 - - . Ab4 G4 F4 .",
    ". . G4 Ab4 C5 - Eb5 -",
    "F5 - - Eb5 C5 Ab4 - .",
    "G4 - Eb4 - . . C4 Eb4",
    "F4 - . C5 - Ab4 G4 .",
    ". G4 Bb4 C5 Eb5 - C5 .",
    "Db5 - C5 Bb4 Ab4 . F4 .",
    "E4 G4 Bb4 C5 - - . .",
  ],
  arch: [
    "Ab4 - - - G4 F4 Eb4 -",
    "G4 - Bb4 - - - . .",
    "Eb5 - - C5 Bb4 Ab4 G4 -",
    "F4 - - - . . G4 Ab4",
    "Bb4 - Db5 - C5 Bb4 F4 -",
    "G4 - Ab4 C5 - - . .",
    "Db5 - Bb4 - G4 - F4 -",
    "E4 - G4 Bb4 C5 - - .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, chord, inFill, comp, strike, sing, drum }) => {
    // The low strings play the missing kick accents. On the second pass
    // the violin sustains the top notes across the snare.
    if (s.beat === "slow") comp("x--- .... ..x- ....", .61);
    else comp(b % 2 ? "x.ox ..x. ...x ..o." : "x..x ..x. .o.. x.x.", .72);
    if (inFill) return;
    if (s.name === "Release" && b >= 12 && b < 16) return;
    const swap = s.beat === "chop" && b >= 16;
    sing(swap ? "reply" : "lead", s.tune, .8);
    if (s.crash && b >= 8 && !swap && step === 6) strike("reply", chord[2], 8, .59);
    if (s.beat === "march" && b >= 4 && step % 2) drum("ghost", .3 + b * .06);
    if (b % 8 === 7 && step === 15) drum("tomLow", .81);
  });
}
