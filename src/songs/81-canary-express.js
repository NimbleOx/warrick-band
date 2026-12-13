import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Canary Express",
  style: "Samba jungle",
  description: "Nylon guitar pushes ahead of a chopped break. A flute and a bright trumpet chase each other through G major before the percussion takes a whole chorus.",
  bpm: 168, swing: 0.04, length: 160,
  tags: ["uplifting", "global", "bass-heavy", "dance", "astra-6-3-high"],
  sections: [
    { name: "Platform", start: 0, chart: "sun", beat: "samba", bass: "two", cut: 860, tune: "bird" },
    { name: "Departure", start: 8, chart: "sun", beat: "fast", bass: "run", cut: 1300, tune: "bird", fill: "whip" },
    { name: "Green flash", start: 24, chart: "rail", beat: "cut", bass: "push", cut: 1580, tune: "horn", crash: true, fill: "cross" },
    { name: "Sea wall", start: 48, chart: "sea", beat: "samba", bass: "two", cut: 610, tune: "sea", weight: .68, level: .78 },
    { name: "Bateria", start: 64, chart: "sun", beat: "street", bass: null, cut: 1200, lift: true, fill: "cross" },
    { name: "Passing lanes", start: 80, chart: "sun", beat: "cut", bass: "run", cut: 2100, tune: "bird", crash: true, fill: "whip" },
    { name: "Signal", start: 112, chart: "sea", beat: "fast", bass: "two", cut: 900, tune: "sea", rise: 750, fill: "cross" },
    { name: "Terminus", start: 128, chart: "rail", beat: "fast", bass: "push", cut: 1800, tune: "horn", crash: true, fill: "whip" },
    { name: "Feathers", start: 152, chart: "tail", beat: "samba", bass: "two", cut: 770 },
  ],
};

const sound = {
  keys: "guitar-nylon", lead: "flute", reply: "trumpet",
  gain: .76, room: 1.1, echo: .18, late: .006, tune: "A1", tail: .19,
  finger: true, bite: -1, sub: -11, slide: -2, chordDb: -5, leadDb: -2, replyDb: -6,
  coda({ step, strike }) {
    if (step % 2 === 0 && step < 8) strike("lead", ["B4", "D5", "E5", "G5"][step / 2], 2.6, .65);
  },
  hand: true, handLevel: -10, rates: { snare: 1.12, tomLow: .84 },
};

const charts = {
  sun: [
    "G1 B3 D4 E4 A4",
    "E1 G#3 D4 F4 B4",
    "A1 G3 B3 C4 E4",
    "D2 F#3 C4 E4 B4",
    "B1 A3 D4 F#4",
    "E1 G#3 D4 F4",
    "A1 G3 C4 E4",
    "D2 F#3 C4 E4",
  ],
  rail: [
    "G1 B3 D4 F#4 A4",
    "G1 B3 D4 F4 A4",
    "C2 E3 B3 D4 G4",
    "C2 Eb3 A3 C4 G4",
    "B1 A3 D4 F#4",
    "E1 G#3 D4 F4",
    "A1 G3 C4 E4",
    "D2 F#3 C4 Eb4",
  ],
  sea: [
    "C2 E3 G3 B3 D4",
    "B1 D3 F#3 A3 D4",
    "Bb1 D3 F3 A3 C4",
    "A1 G3 C4 E4 G4",
    "G1 B3 D4 E4 A4",
    "E1 G#3 D4 F4 B4",
    "A1 G3 B3 C4 E4",
    "D2 A3 C4 E4 F#4",
  ],
  tail: [
    "A1 G3 C4 E4",
    "D2 A3 C4 F#4",
    "G1 B3 D4 F#4",
    "G1 B3 D4 E4",
  ],
};

const beats = {
  samba: {
    kick: "x.....o.x.....x.",
    rim: "...x..x....x..x.",
    shaker: "xooxxooxxooxxoox",
    congaLow: "........x......o",
  },
  fast: {
    kick: "x......o..x..... x.....x...x..o..",
    snare: "....x.......x...",
    hat: "x.xox.xox.xox.xo",
    shaker: "..x...x...x...x.",
    ghost: ".o....o..o.o..o.",
  },
  cut: {
    kick: "x..o..x...x..... x....o..x..o..x.",
    snare: "....x..o....x... ....x.....x..x..",
    ride: "x.x.x.x.x.x.x.x.",
    conga: "...x..o....x..o.",
    ghost: "......o..o.....o",
  },
  street: {
    kick: "x.....x.x.....x.",
    snare: "..oox..o..oox.oo",
    tomLow: "........x.......",
    shaker: "xoxoxoxoxoxoxoxo",
    congaHigh: "...x..x....x..x.",
  },
};

const fills = {
  whip: { from: 12, hits: { snare: "............x.ox", congaHigh: ".............x.x" } },
  cross: { from: 8, hits: { tom: "........x.ox....", snare: ".........x..o.ox", tomLow: "............xx.." } },
};

const bass = {
  two: [
    "r-----f-r-----f-",
    "r-----f-r---..n-",
  ],
  run: [
    "r----.f-.or-..f-",
    "r-.r..o..rf-..c-",
    "r--.f-o-..r.f-..",
    "..r-..f.r-..o.c-",
  ],
  push: [
    "r-.o..f.r-..f-n-",
    "..r.f--.or....c-",
    "r---.o..f-.r..f-",
    "r--.f..or---..c-",
  ],
};

const lines = {
  bird: [
    "B4 . D5 E5 . B4 A4 G4",
    "G#4 B4 D5 F5 E5 - . .",
    ". E5 C5 B4 A4 . G4 E4",
    "F#4 - A4 . C5 D5 E5 .",
    "F#5 . D5 B4 A4 B4 D5 .",
    ". F5 E5 D5 B4 G#4 B4 .",
    "C5 E5 A5 - G5 E5 C5 B4",
    "A4 - F#4 . . D4 G4 A4",
  ],
  horn: [
    "G4 B4 . D5 - E5 D5 .",
    "F5 E5 D5 . B4 A4 G4 .",
    "E4 G4 . B4 D5 . E5 G5",
    "Eb5 - C5 A4 G4 - . .",
    "D5 . F#5 - A5 F#5 D5 B4",
    "G#4 . B4 D5 F5 E5 D5 .",
    "C5 A4 . E5 - C5 B4 A4",
    "F#4 A4 C5 Eb5 D5 - . .",
  ],
  sea: [
    "E5 - - D5 C5 - B4 G4",
    "F#4 A4 B4 - . D5 - .",
    "F5 - - D5 C5 - A4 F4",
    "E4 G4 A4 C5 - - . .",
    "B4 D5 E5 - G5 E5 D5 B4",
    "G#4 B4 D5 F5 - E5 D5 B4",
    "C5 - A4 G4 E4 - A4 C5",
    "D5 - E5 F#5 A5 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, comp, sing, drum, low, root, inFill }) => {
    if (inFill) return;
    if (s.beat === "street") {
      if (b >= 8 && (step === 0 || step === 10)) low(root, 4, .88);
      if (step === 3 || step === 11) drum("claves", .62);
      if (b % 4 === 3 && step >= 12) drum("tom", .69, .34, 1.5 - (step - 12) * .19);
      return;
    }
    comp(b % 2 ? "..x- x.o. ..x- ..o." : "x--. ..x- ...x ..o.", .68, .006);
    // Four bars of guitar and drums before the last answering phrase.
    if (s.name === "Passing lanes" && b >= 16 && b < 20) return;
    const answer = s.tune === "horn" || (s.beat === "cut" && b % 8 >= 4);
    sing(answer ? "reply" : "lead", s.tune, .82);
    // The trumpet doubles an octave under the flute; the flute doubles an octave
    // over the trumpet, since it has no recordings below C4.
    if (b >= 16 && s.crash && b % 2) sing(answer ? "lead" : "reply", s.tune, .48, answer ? 12 : -12, .1);
    if (s.beat === "samba" && step === 14 && b % 2) drum("hatOpen", .58);
  });
}
