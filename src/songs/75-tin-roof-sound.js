import { perform, preload } from "../lib/backline.js";

export const info = {
  title: "Tin Roof Sound",
  style: "Steppers dub",
  description: "A round electric bass drags against four kicks to the bar. Harmonica and trombone trade the tune until the desk cuts the band down to rimshots and echoes.",
  bpm: 78, swing: 0.18, length: 80,
  tags: ["night", "bass-heavy", "global", "groovy", "astra-6-3-high"],
  sections: [
    { name: "Line check", start: 0, chart: "A", beat: "rim", bass: "bounce", cut: 450 },
    { name: "Tin roof", start: 4, chart: "A", beat: "step", bass: "bounce", cut: 940, tune: "roof", fill: "pots" },
    { name: "Yard horns", start: 16, chart: "B", beat: "one", bass: "reply", cut: 1200, tune: "yard", crash: true },
    { name: "Mute buttons", start: 28, chart: "dub", beat: "rim", bass: "holes", cut: 510, tune: "roof", weight: .64, level: .78, fill: "rim" },
    { name: "Steppers", start: 36, chart: "A", beat: "step", bass: "reply", cut: 1350, tune: "roof", crash: true, fill: "pots" },
    { name: "Brass cut", start: 52, chart: "B", beat: "one", bass: "bounce", cut: 820, tune: "yard", lift: true },
    { name: "Version", start: 64, chart: "A", beat: "step", bass: "holes", cut: 980, tune: "roof", fill: "rim" },
    { name: "Power off", start: 76, chart: "dub", beat: "rim", bass: "bounce", cut: 450 },
  ],
};

const sound = {
  keys: "guitar-electric", lead: "harmonica", reply: "trombone", finger: true,
  gain: .85, sub: -9, room: 1.9, echo: .57, delay: "4n.", hand: true, late: .016,
  tune: "G1", tail: .37, pitchDecay: .035, bite: -2, slide: -2,
  chordDb: -8, leadDb: -4, replyDb: -4, scoop: 100,
  coda({ step, strike }) {
    if (step === 2) strike("lead", "C4", 1.8, .82);
  },
  drums: { hat: -13, rim: -7, snare: -4 }, rates: { snare: .88, rim: .83, hat: .91 },
};

const charts = {
  A: [
    "C2 Eb3 G3 Bb3",
    "Bb1 D3 F3 Bb3",
    "F1 Eb3 Ab3 C4",
    "C2 Eb3 G3 C4",
  ],
  B: [
    "Ab1 Eb3 G3 C4",
    "G1 D3 G3 Bb3",
    "F1 C3 Eb3 Ab3",
    "G1 D3 F3 B3",
  ],
  dub: [
    "C2 G3 Bb3 Eb4",
    "C2 G3 Bb3 D4",
    "G1 F3 B3 D4",
    "C2 G3 C4 Eb4",
  ],
};

const beats = {
  rim: {
    kick: "x.......o.......",
    rim: "........x.......",
    hatPedal: "..x...x...x...x.",
  },
  step: {
    kick: "x...x...x...x...",
    snare: "........x.......",
    hat: "x.ox..x.x.ox..x.",
    conga: "...o..x......o..",
    congaLow: "..........x....o",
  },
  one: {
    kick: "........x.....o.",
    rim: "........x.......",
    hat: "x.xox.x.x.xox.x.",
    shaker: "..x...x...x...x.",
  },
};

const fills = {
  pots: { from: 8, hits: { snare: "........x....o..", tom: "..........xx....", tomLow: "............x.x." } },
  rim: { from: 12, hits: { rim: "............x..x", congaHigh: "..............x." } },
};

const bass = {
  bounce: [
    "r--.f-.o--..f-..",
    "..r---..f-.o.r..",
    "r---..t.f-..o-f-",
    "r--.f-r---....c-",
  ],
  holes: [
    "r------.....o...",
    "..r-.f..r---....",
    "r--.....f-..o-..",
    "r-----....f...c-",
  ],
  reply: [
    "r-.r..f-o--.s-f-",
    "..r---f..o..f-r-",
    "r-.t..f-o-..f.t.",
    "r---..f.r---..c-",
  ],
};

const lines = {
  roof: [
    "G4 - . Eb4 C4 . . .",
    ". D4 F4 G4 - . Bb4 .",
    "Ab4 - G4 F4 Eb4 - C4 .",
    ". . G3 Bb3 C4 - - .",
  ],
  yard: [
    "C4 . Eb4 . G4 - Eb4 D4",
    "Bb3 - . G3 . . D4 .",
    "C4 - Eb4 F4 Ab4 G4 F4 .",
    "D4 - B3 . G3 - . .",
  ],
  brass: [
    ". . . . G3 - Bb3 C4",
    "D4 - . . F3 Bb3 - .",
    ". . . . C4 Ab3 - F3",
    "G3 - . . . . . .",
  ],
};

export const load = () => preload(sound);

export function createSong() {
  return perform(info, { sound, charts, beats, lines, bass, fills }, ({ s, b, step, comp, sing, strike, chord, drum }) => {
    const mute = s.beat === "rim";
    const throwBar = s.name === "Version" && b % 4 >= 2;
    if (!throwBar) comp(mute ? "..x. .... .... ..o." : "..x. ..xo ..x. ..xo", .72, .004);
    if (s.tune === "yard") {
      sing("reply", "yard", .84);
      if (b >= 4 && step === 14) strike("lead", chord[2], 2, .51);
    } else if (s.name === "Steppers" && b >= 8 && b < 12) {
      sing("reply", "brass", .84);
    } else if (!throwBar && (!mute || b % 4 === 0)) {
      sing("lead", s.tune, .78);
      if (b >= 4 && !mute) sing("reply", "brass", .55);
    }
    if (throwBar && step === 2) strike("lead", chord[2], 3, .88);
    if (!mute && step === 6 && b % 2) drum("hatOpen", .51);
    if (b % 4 === 3 && step === 11) drum("rim", .52, .5);
  });
}
