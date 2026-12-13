import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Fault Block",
  style: "Cinematic bass rock",
  description: "An electric guitar climbs above a low D pedal. Floor toms answer in groups of three, the strings take over in F, and a final unison riff lands on D major.",
  bpm: 92, swing: 0.03, length: 100,
  tags: ["epic", "cinematic", "bass-heavy", "half-time", "astra-6-3-high"],
  sections: [
    { name: "Stone", start: 0, chart: "low", beat: "floor", bass: "pedal", cut: 410, rise: 610 },
    { name: "First fracture", start: 8, chart: "rift", beat: "back", bass: "riff", cut: 1500, tune: "wall", fill: "fall" },
    { name: "Upthrust", start: 24, chart: "high", beat: "drive", bass: "rise", cut: 2100, tune: "sky", crash: true, fill: "fall" },
    { name: "Suspended", start: 36, chart: "high", beat: "air", bass: "long", cut: 380, tune: "sky", level: .67, weight: .54 },
    { name: "Aftershock", start: 44, chart: "low", beat: "floor", bass: "pedal", cut: 600, rise: 1700, lift: true, fill: "roll" },
    { name: "Two plates", start: 52, chart: "rift", beat: "drive", bass: "tear", cut: 2300, tune: "solo", crash: true, fill: "roll" },
    { name: "Scarp", start: 68, chart: "high", beat: "back", bass: "rise", cut: 1300, tune: "sky", lift: true, fill: "fall" },
    { name: "Daybreak", start: 76, chart: "rift", beat: "back", bass: "riff", cut: 2350, tune: "wall", crash: true, fill: "roll" },
    { name: "New ground", start: 92, chart: "end", beat: "floor", bass: "long", cut: 820, tune: "end", rise: -500 },
  ],
};

const sound = {
  keys: "strings", lead: "guitar-electric", reply: "horn",
  gain: .77, room: 2.4, echo: .32, late: .012, tune: "G1", tail: .32, shell: "C3",
  wave: { type: "fatsawtooth", spread: 19 }, bite: -11, slide: -5,
  chordDb: -11, leadDb: -6, replyDb: -4, scoop: 85, release: .7,
  // The guitar plays through an amplifier, with a little vibrato on held notes
  amp: { drive: .4, top: 4000 }, vibrato: 16,
  coda({ step, strike, drum }) {
    if (step === 0) {
      drum("crash", .59);
      strike("lead", "D5", 12, .74, .07, [[0, -115], [.13, 0]]);
    }
  },
  drums: { kick: -12, tomLow: -6, hat: -13, crash: -12 }, rates: { snare: .86, tomLow: .84, tom: .9 },
};

const charts = {
  low: [
    "D2 A3 D4 F4",
    "D2 A3 C4 E4",
    "D2 Bb3 D4 F4",
    "D2 A3 D4 E4",
  ],
  rift: [
    "D2 F3 A3 D4",
    "Bb1 F3 Bb3 D4",
    "F1 F3 A3 C4",
    "C2 G3 C4 E4",
    "D2 A3 D4 F4",
    "G1 Bb3 D4 G4",
    "Bb1 F3 Bb3 D4",
    "A1 E3 A3 C#4",
  ],
  high: [
    "F1 A3 C4 F4",
    "C2 G3 C4 E4",
    "D2 A3 D4 F4",
    "Bb1 Bb3 D4 F4",
  ],
  end: [
    "Bb1 F3 Bb3 D4",
    "C2 G3 C4 E4",
    "D2 F3 A3 D4",
    "G1 G3 B3 D4",
    "Bb1 F3 Bb3 D4",
    "A1 E3 A3 C#4",
    "D2 F#3 A3 D4",
    "D2 F#3 A3 D4",
  ],
};

const beats = {
  floor: {
    kick: "x.....x.....x...",
    tomLow: "x..x..x..x..x.o.",
    tom: "...o...o..x....x",
    hatPedal: "..x...x...x...x.",
  },
  back: {
    kick: "x....ox...x..x.. x..x..o....x..x.",
    snare: "........x.......",
    ghost: "...o...o.....o..",
    hat: "x.xox.x.x.xox.x.",
    hatOpen: "......x.......x.",
  },
  drive: {
    kick: "x..x..x.x.x...x.",
    snare: "....x.......x...",
    ride: "x.x.x.x.x.x.x.x.",
    tomLow: "......o....o..x.",
  },
  air: {
    kick: "x...............",
    rim: "........x.......",
    ride: "....o.......o...",
  },
};

const fills = {
  fall: { from: 8, hits: { snare: "........x..x..o.", tom: ".........xx.x...", tomLow: "............ox.x" } },
  roll: { from: 8, hits: { snare: "........x.oxox..", kick: "........x..x..x.", tomLow: "..............xx" } },
};

const bass = {
  pedal: [
    "r--r--o--r--f-r-",
    "r--r--f--r--o-..",
  ],
  riff: [
    "r--..or-r-f-.s-.",
    "r--r..f-..o-f-r-",
    "r--..of-r-.f..o-",
    "r--r..o-f--.t-c-",
  ],
  rise: [
    "r-..f-..o-..f-s-",
    "r-.r..f-o---..c-",
  ],
  tear: [
    "r.r..o..f-r-.o..",
    "r--r-.o-r..f..c-",
    "r--.fo..r-r-.f..",
    "r--...f-o-..r-c-",
  ],
  long: [
    "r-----------..f-",
    "r-------------..",
  ],
};

const lines = {
  wall: [
    "D4 - A4 C5 D5 - - .",
    ". Bb4 A4 F4 D4 - . .",
    "C4 - A4 C5 F5 - E5 D5",
    "E5 - C5 G4 - . E4 G4",
    "A4 - C5 D5 F5 - D5 C5",
    "Bb4 - D5 F5 G5 - F5 D5",
    "Bb4 A4 F4 - D4 . F4 A4",
    "C#5 - E5 - A4 - . .",
  ],
  sky: [
    "A4 - C5 F5 - - E5 C5",
    "G4 - - . G4 A4 C5 E5",
    "D5 - F5 A5 - G5 F5 D5",
    "Bb4 - A4 F4 - - . .",
  ],
  solo: [
    "F4 A4 C5 D5 . F5 E5 D5",
    "Bb4 A4 F4 . D4 F4 A4 Bb4",
    "C5 F5 A5 - G5 F5 C5 A4",
    "G4 E4 G4 C5 - E5 G5 .",
    "A5 - F5 D5 C5 A4 F4 E4",
    "G4 Bb4 D5 G5 - F5 D5 G4",
    "Bb4 F5 - D5 Bb4 A4 G4 F4",
    "E4 A4 C#5 E5 A5 - . .",
  ],
  end: [
    "Bb4 - A4 F4 D4 - - .",
    "C4 E4 G4 - C5 - - .",
    "A4 - - F4 E4 D4 - .",
    "B3 D4 G4 - B4 - . .",
    "Bb4 - F4 - D4 - . .",
    "A3 - C#4 E4 A4 - . .",
    "F#4 - E4 D4 - - - .",
    "D4 - - - - - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ b, s, chord, step, root, strike, comp, sing, drum, transpose, inFill }) => {
    if (s.beat === "floor" && !s.tune) {
      if ([0, 3, 6, 9, 12].includes(step)) strike("lead", transpose(root, step === 6 ? 24 : 12), 2.2, .8);
      if (b >= 4) comp("x------- ----....", .62, .02);
      return;
    }
    comp("x------- ------..", s.beat === "air" ? .84 : .66, .016);
    if (inFill) return;
    const horn = s.beat === "air" || (s.tune === "sky" && b < 4);
    sing(horn ? "reply" : "lead", s.tune, .84, horn ? -12 : 0);
    if (s.tune === "wall" && (b >= 8 || s.crash)) sing("reply", "wall", .66, -12, .05);
    if (s.crash && step === 0 && b % 4 === 2) drum("crash", .61);
    if (s.tune === "solo" && b < 8 && step === 6) strike("reply", chord[1], 6, .63);
  });
}
