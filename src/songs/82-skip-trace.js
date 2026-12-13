import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Skip Trace",
  style: "Footwork",
  description: "Three kicks crowd one beat, then leave the next one empty. Marimba stutters answer a chopped clarinet hook over a shifting C-sharp-minor sub.",
  bpm: 160, swing: 0, length: 136,
  tags: ["playful", "bass-heavy", "dance", "half-time", "astra-6-3-high"],
  sections: [
    { name: "Heel", start: 0, chart: "a", beat: "heel", bass: "space", cut: 370, tune: "cut", fill: "roll" },
    { name: "Toe", start: 8, chart: "a", beat: "foot", bass: "sprint", cut: 820, tune: "cut", crash: true, fill: "cut" },
    { name: "Switch", start: 28, chart: "turn", beat: "back", bass: "switch", cut: 1500, tune: "yell", fill: "roll" },
    { name: "Freeze", start: 40, chart: "turn", beat: "heel", bass: "space", cut: 320, tune: "long", weight: .57, level: .71 },
    { name: "Circle", start: 48, chart: "a", beat: "back", bass: "switch", cut: 920, tune: "cut", fill: "roll" },
    { name: "Break ranks", start: 72, chart: "turn", beat: "foot", bass: "sprint", cut: 1270, tune: "yell", crash: true, fill: "cut" },
    { name: "Floor", start: 88, chart: "a", beat: "heel", bass: "space", cut: 350, weight: .61, rise: 1800, lift: true, fill: "roll" },
    { name: "Six feet", start: 96, chart: "a", beat: "foot", bass: "switch", cut: 1500, tune: "cut", crash: true, fill: "roll" },
    { name: "Dust", start: 128, chart: "end", beat: "heel", bass: "space", cut: 420, tune: "dust" },
  ],
};

const sound = {
  keys: "harp", lead: "clarinet", reply: "marimba",
  gain: .75, room: .74, echo: .14, late: .002, tune: "B1", tail: .145, sweep: 5, shell: "F#3", drums: { snare: -7.5 },
  wave: { type: "custom", partials: [1, .64, .16, .3, .13, .18] },
  bite: -12, slide: -7, chordDb: -3, leadDb: -3, replyDb: -1,
  coda({ step, drum }) {
    if (step === 0) {
      drum("kick", .66, 4 / 3);
      drum("kick", .83, 8 / 3);
    }
    if (step === 4) drum("clap", .63);
  },
  hand: true, handLevel: -11, rates: { snare: 1.15, kick: 1.08 },
};

const charts = {
  a: [
    "C#2 E3 G#3 B3",
    "C#2 G#3 B3 E4",
    "A1 E3 G#3 C#4",
    "G#1 D#3 F#3 C4",
  ],
  turn: [
    "E1 G#3 B3 D#4",
    "F#1 A3 C#4 E4",
    "A1 G#3 C#4 E4",
    "G#1 C4 D#4 F#4",
  ],
  end: [
    "A1 E3 G#3 C#4",
    "G#1 D#3 F#3 C4",
    "C#2 E3 G#3 B3",
    "C#2 G#3 C#4 E4",
  ],
};

const beats = {
  heel: {
    kick: "x..........x....",
    clap: "........x.......",
    hat: "x..x..x...x..x..",
  },
  foot: {
    kick: "x..x..x......... x.....x..x......",
    snare: "........x....... ....x...x.......",
    claps: "........x.......",
    hat: "x.xox.x.x.xox.x.",
    woodblock: "...o..x......x..",
  },
  back: {
    kick: "x....x....x..... ..x..x..x.......",
    snare: "....x.......x... ........x.......",
    clap: "......x......x..",
    // The last beat is left to the triplet hats in play().
    hat: "xx..x.xx..x.....",
    rim: "...o.....o....o.",
  },
};

const fills = {
  roll: { from: 12, hits: { snare: "............xoxo", claps: "..............x." } },
  cut: { from: 8, hits: { kick: "........x.......", clap: "........x......." } },
};

const bass = {
  space: [
    "r------....o--..",
    "..r---..f--...c-",
  ],
  sprint: [
    "r-..o.r-..f-r-..",
    "r-r..o..s--...c-",
    "r--..f..o.r-..f-",
    "..r--..or--..c..",
  ],
  switch: [
    "..r--.o..r.f..o.",
    "r--...f.r-..o-c-",
    "r--.o..r.f..o-r-",
    ".r-.f.o..r--..c-",
  ],
};

const lines = {
  cut: [
    "C#5 . . G#4 C#5 . . .",
    "E5 . E5 D#5 . B4 . G#4",
    "A4 . . E5 C#5 . B4 .",
    "C5 D#5 . . G#4 . . .",
  ],
  yell: [
    "B4 B4 . G#4 . B4 D#5 E5",
    "C#5 . A4 . C#5 E5 . .",
    "E5 E5 . C#5 . A4 G#4 A4",
    "C5 . G#4 D#5 . C5 . .",
  ],
  long: [
    "E5 - D#5 B4 G#4 - . .",
    "C#5 - - . A4 - G#4 .",
    "A4 B4 C#5 - E5 - . .",
    "D#5 - C5 - G#4 - . .",
  ],
  // The long line again, bent to the closing chart: A, G#7, C#m.
  dust: [
    "E5 - C#5 B4 G#4 - . .",
    "D#5 - - . C5 - G#4 .",
    "G#4 B4 C#5 - E5 - . .",
    "E5 - C#5 - G#4 - . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ b, step, s, chord, drum, sing, comp, strike, inFill }) => {
    if (inFill) return;
    // The last beat toggles between straight eighths and a three-kick turn.
    if (s.beat === "foot" && step === 12 && b % 4 !== 2) {
      for (let i = 0; i < 3; i++) drum("kick", [.93, .63, .82][i], i * 4 / 3);
    }
    if (s.beat === "back" && step === 12) {
      for (let i = 0; i < 6; i++) drum("hat", i % 2 ? .45 : .72, i * 2 / 3, 1 + i * .05);
    }
    if (s.beat === "heel") comp("x--- --.. ..o- ....", .64);
    else if (b % 4 < 2) comp("...x ..x. ...o ..x.", .71);
    if (s.name === "Six feet" && b % 16 === 15) return;
    const trade = b % 8 >= 4;
    sing(trade ? "reply" : "lead", s.tune, .85, trade ? -12 : 0);
    if (!trade && step >= 12 && b % 2 === 0) strike("reply", chord[step % 3], .74, .76);
    if (b >= 16 && step === 8) strike("keys", chord, 6, .75);
  });
}
