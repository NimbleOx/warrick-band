import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Cloakroom Ticket",
  style: "Speed garage",
  description: "A two-note piano pickup keeps returning a beat early. A rubbery bass slides under swung hats, chopped guitar and a sudden straight four-on-the-floor chorus.",
  bpm: 134, swing: 0.32, length: 128,
  tags: ["night", "dance", "bass-heavy", "groovy", "astra-6-3-high"],
  sections: [
    { name: "Stub", start: 0, chart: "hall", beat: "skip", bass: "peek", cut: 500, rise: 550, fill: "flick" },
    { name: "Two steps", start: 8, chart: "room", beat: "skip", bass: "organ", cut: 1100, tune: "ask", fill: "tuck" },
    { name: "The other side", start: 24, chart: "hall", beat: "four", bass: "reach", cut: 1650, tune: "tell", crash: true },
    { name: "Lost number", start: 40, chart: "blue", beat: "rim", bass: "peek", cut: 400, weight: .6, level: .78, tune: "blue", rise: 450 },
    { name: "Queue", start: 52, chart: "hall", beat: "build", bass: "reach", cut: 550, rise: 1800, lift: true, fill: "tuck" },
    { name: "Double stamp", start: 56, chart: "room", beat: "flip", bass: "organ", cut: 1700, tune: "ask", crash: true, fill: "flick" },
    { name: "Balcony", start: 80, chart: "blue", beat: "skip", bass: "peek", cut: 760, tune: "blue", fill: "tuck" },
    { name: "Lights up", start: 96, chart: "room", beat: "four", bass: "reach", cut: 1900, tune: "ask", crash: true, fill: "flick" },
    { name: "Ticket home", start: 120, chart: "hall", beat: "rim", bass: "peek", cut: 680, rise: -320 },
  ],
};

const sound = {
  keys: "piano", lead: "vibraphone", reply: "guitar-electric",
  gain: .85, room: .95, echo: .24, late: .009, tune: "Bb1", tail: .23,
  wave: { type: "custom", partials: [1, .3, .8, .3, .52, .16, .21] },
  bite: -12, slide: 7, chordDb: 0, leadDb: -2, replyDb: -3,
  drums: { snare: -4, hat: -12, hatOpen: -14 }, hand: true, handLevel: -10, rates: { snare: 1.18, hat: 1.13 },
  pulse: (phase) => [1, .55, .23, .45, .9, .7, .27, .18][phase % 8],
};

const charts = {
  room: [
    "G1 Bb3 D4 F4 A4",
    "Bb1 A3 C4 D4 F4",
    "C2 G3 Bb3 D4 Eb4",
    "D2 A3 C4 F#4",
    "G1 Bb3 D4 F4 A4",
    "F1 A3 C4 E4 G4",
    "Eb2 G3 Bb3 D4 F4",
    "D2 A3 C4 F#4",
  ],
  hall: [
    "G1 Bb3 D4 F4",
    "Eb2 Bb3 D4 G4",
    "D2 A3 C4 F#4",
    "G1 Bb3 D4 G4",
  ],
  blue: [
    "Eb2 G3 Bb3 D4",
    "F1 A3 C4 G4",
    "D2 A3 C4 F4",
    "G1 Bb3 D4 F4",
  ],
};

const beats = {
  skip: {
    kick: "x......x..x..... x..o..x......x..",
    snare: "....x.......x...",
    hat: "..x..ox...x..ox.",
    clap: "....o.......x...",
  },
  four: {
    kick: "x...x...x...x...",
    snare: "....x.......x...",
    hatOpen: "..x...x...x...x.",
    // No closed hat right after an open one, which would choke it.
    hat: "x....x..x....x..",
  },
  rim: {
    rim: "....x.......x...",
    kick: "x........o......",
    hatPedal: "..x...x...x...x.",
  },
  build: {
    kick: "x...x...x...x...",
    claps: "..o.x..o..o.x.o.",
  },
  flip: {
    kick: "x..x......x..o.. ..x...ox..x.....",
    snare: "....x.......x...",
    hat: "x.ox..x.x.ox..x.",
    rim: ".......o...x...o",
    clap: "............x...",
  },
};

const fills = {
  flick: { from: 12, hits: { snare: "............x.oo", clap: ".............x.." } },
  tuck: { from: 8, hits: { kick: "........x..x....", snare: ".........oo.x...", rim: ".............ox." } },
};

const bass = {
  peek: [
    "r---..f-..o-....",
    "..r---..f--...c-",
  ],
  organ: [
    "..r--.o...f--.s.",
    "r--..f..or...c-.",
    "r----..o..r.f-..",
    "..r.r-...o..f-c-",
  ],
  reach: [
    "..o-.r--..f-..r-",
    "..r-..f-..o-.fc-",
    "r--...o--.f-..r-",
    "..r---f...o-..c-",
  ],
};

const lines = {
  solo: [
    "Bb4 D5 G5 A5 Bb5 - A5 G5",
    "F5 D5 C5 Bb4 - A4 C5 D5",
    "Eb5 . G5 F5 Eb5 D5 C5 Bb4",
    "A4 F#4 A4 C5 D5 - . .",
    "D5 G5 . Bb5 A5 G5 F5 D5",
    "E5 C5 A4 - . G4 A4 C5",
    "D5 Bb4 G4 F4 G4 Bb4 D5 F5",
    "F#5 - E5 D5 A4 . A4 C5",
  ],
  ask: [
    ". D5 Bb4 . . A4 G4 .",
    "F4 . D5 - . C5 Bb4 .",
    ". D5 Eb5 . G5 - Eb5 D5",
    ". C5 - . F#4 A4 C5 .",
    ". D5 Bb4 . . A4 G4 .",
    "A4 C5 E5 - . G5 E5 C5",
    "Bb4 - G4 . . F4 G4 Bb4",
    "A4 - F#4 . D4 . A4 C5",
  ],
  tell: [
    "Bb4 D5 . F5 - . D5 Bb4",
    "G4 . Bb4 . D5 - Eb5 .",
    "F#5 - D5 C5 A4 . F#4 A4",
    "G4 - . D4 G4 . A4 .",
  ],
  blue: [
    "G4 - - Bb4 D5 - - .",
    "C5 - A4 G4 - - F4 .",
    "F4 A4 C5 - D5 - C5 A4",
    "G4 - - . . D4 F4 A4",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, inFill, comp, sing, chord, strike, drum }) => {
    if (inFill) return;
    comp(s.beat === "rim" ? "x----... ..x-...." : b % 2 ? "..x..o.. .x....x." : "x..x..o. ...x..o.", .68);
    if (s.name === "Lights up" && b >= 8 && b < 16) {
      // The piano pickup stretches into an eight-bar solo.
      sing("keys", "solo", .78);
      return;
    }
    const guitar = s.beat === "flip" && b % 8 < 4;
    sing(guitar ? "reply" : "lead", s.tune, .76, guitar ? -12 : 0);
    if (b % 2 && step >= 12 && step % 2 === 0) {
      strike("keys", [chord[1], chord[2]], 1.4, step === 12 ? .7 : .56);
    }
    if (s.beat === "four" && b >= 8 && step % 4 === 3) strike("reply", chord[step >> 2] ?? chord[0], .75, .56);
    if (s.beat === "skip" && b % 4 === 3 && step === 9) drum("hatOpen", .6);
    if (s.beat === "build" && step % 2 === 0) drum("snare", .24 + .17 * b);
  });
}
