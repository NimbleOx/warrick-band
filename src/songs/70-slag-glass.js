import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Slag Glass",
  style: "Industrial techno",
  description: "A low E pulse and an anvil strike pull against each other. A bassoon threads a crooked Phrygian melody through the gaps before a wall of low brass.",
  bpm: 138, swing: 0, length: 152,
  tags: ["dark", "dance", "bass-heavy", "hypnotic", "astra-6-3-high"],
  sections: [
    { name: "Sand", start: 0, chart: "press", beat: "bare", bass: "thud", cut: 260, weight: .63, rise: 450 },
    { name: "Heat", start: 12, chart: "press", beat: "grind", bass: "motor", cut: 420, rise: 1250, tune: "reed", fill: "brake" },
    { name: "Casting", start: 32, chart: "pour", beat: "iron", bass: "tilt", cut: 1550, tune: "brass", crash: true, fill: "chain" },
    { name: "Fault", start: 56, chart: "fault", beat: "ghost", bass: "thud", cut: 400, weight: .54, level: .71, tune: "fault" },
    { name: "Reheat", start: 68, chart: "press", beat: "grind", bass: "motor", cut: 300, rise: 2600, lift: true, fill: "chain" },
    { name: "Glass teeth", start: 80, chart: "pour", beat: "iron", bass: "motor", cut: 2100, tune: "brass", crash: true, fill: "brake" },
    { name: "Quench", start: 112, chart: "fault", beat: "ghost", bass: "tilt", cut: 1100, tune: "fault", rise: -500 },
    { name: "Cold press", start: 128, chart: "press", beat: "grind", bass: "tilt", cut: 1250, tune: "reed", fill: "chain" },
    { name: "Shards", start: 144, chart: "end", beat: "bare", bass: "thud", cut: 580, weight: .73, rise: -290 },
  ],
};

const sound = {
  keys: "strings-spiccato", lead: "bassoon", reply: "trombone",
  gain: .84, sub: -11.5, room: 1.83, echo: .26, late: .003, tune: "F#1", tail: .39, sweep: 3,
  wave: { type: "fatsquare", spread: 18 }, bite: -10, drums: { hat: -12, hatOpen: -13, ride: -14 }, slide: -1,
  chordDb: -3, leadDb: 0, replyDb: -3, hand: true, handLevel: -11,
  coda({ step, drum }) {
    if (step === 0 || step === 5 || step === 10) drum("anvil", .87 - step * .06, 0, 1 - step * .035);
  },
  rates: { snare: .72, anvil: .57, tomLow: .78, kick: .82 },
  pulse: phase => .56 - .44 * Math.cos(phase * Math.PI / 3),
};

const charts = {
  press: [
    "E1 E3 B3 E4",
    "E1 F3 B3 E4",
    "F1 F3 A3 C4",
    "E1 E3 G3 B3",
  ],
  pour: [
    "E1 E3 G3 B3",
    "F1 F3 A3 C4",
    "E1 E3 G3 B3",
    "G1 G3 B3 D4",
    "A1 A3 C4 E4",
    "G1 G3 B3 D4",
    "F1 F3 A3 C4",
    "E1 E3 B3 E4",
  ],
  fault: [
    "C2 E3 G3 B3",
    "B1 F3 A3 D4",
    "F1 A3 C4 E4",
    "E1 G3 B3 D4",
  ],
  end: [
    "E1 E3 B3 E4",
    "F1 F3 C4 F4",
    "E1 E3 G3 B3",
    "E1 E3 B3 E4",
  ],
};

const beats = {
  bare: {
    kick: "x...x...x...x...",
    rim: "......o........o",
    anvil: "...x........x...",
  },
  grind: {
    kick: "x...x...x...x...",
    snare: "....x.......x...",
    hat: "..x...x...x...x.",
    tomLow: "...x...o...x..x.",
    anvil: "...x........x...",
  },
  iron: {
    kick: "x...x...x...x...",
    snare: "....x.......x...",
    hatOpen: "..x...x...x...x.",
    hat: "x..ox..ox..ox..o",
    ride: "x.x.x.x.x.x.x.x.",
    anvil: "...x..o..x.....x",
  },
  ghost: {
    kick: "x.....o...x.....",
    tomLow: "....x......o.x..",
    rim: "........x.......",
    hat: "..o..o..o..o..o.",
  },
};

const fills = {
  brake: { from: 8, hits: { kick: "........x.......", anvil: "........x....o.." } },
  chain: { from: 8, hits: { kick: "........x...x...", snare: "........x.oxxoxx", tomLow: "..........x..x.." } },
};

const bass = {
  thud: [
    "r---..r---..r---",
    "r-----..r-..o-..",
  ],
  motor: [
    ".rrf.rrr.oro.rrf",
    ".rrr.rof.rrr.rof",
  ],
  tilt: [
    "..r-..o-..r-.fr-",
    ".r-f..r-.ro..rf-",
    "r--...r-.rf-..o-",
    "..r-..f-..o-..c-",
  ],
};

const lines = {
  reed: [
    "E3 - F3 . . B3 . E3",
    ". . F3 E3 - . . .",
    "C4 . A3 - F3 . . A3",
    "G3 - . E3 - . . .",
  ],
  brass: [
    "E3 . . B3 E4 - . .",
    "F4 . E4 C4 A3 - . .",
    "B3 . E4 . . G4 F4 E4",
    "D4 . . B3 G3 - . .",
    "A3 . . E4 C4 - E4 G4",
    "D4 . B3 . . . G3 B3",
    "C4 . A3 F3 C4 . A3 F3",
    "E3 - B3 - E4 - . .",
  ],
  fault: [
    "G3 - - - B3 C4 E4 -",
    "D4 - F4 - . D4 B3 A3",
    "A3 C4 - - E4 - F4 E4",
    "B3 - G3 - E3 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, phase, inFill, comp, sing, drum }) => {
    if (inFill) return;
    if (s.beat !== "ghost") comp(b % 2 ? "..x. .x.. x..x ..x." : "x..x ..x. .x.. x..x", .59);
    if (s.name === "Glass teeth" && b >= 24 && step % 4 === 2) drum("hat", .83, .5, .83);
    if (s.tune === "brass") {
      if (b % 8 < 4 || b >= 16) sing("reply", "brass", .83);
      if (b % 8 >= 4) sing("lead", "brass", .72, -12);
    } else if (s.beat === "ghost" || b % 8 >= 4) sing("lead", s.tune, .83);
    if (phase % 5 === 2) drum("tom", .53, 0, b % 2 ? .88 : 1.18);
    if (s.lift && b >= 8 && step % 2) drum("ghost", .21 + (b - 8) * .15);
  });
}
