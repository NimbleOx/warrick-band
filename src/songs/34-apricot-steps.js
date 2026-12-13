import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

// A small electric band: the clav-like guitar comps in the gaps of a reed hook.
// The bridge follows a ii–V into G flat before the B flat dominant takes us home.
export const info = {
  title: "Apricot Steps",
  description: "Eb-major jazz-funk: a syncopated electric-piano pocket, a reed hook, brass replies and a playful solo through a Gb-major detour.",
  style: "Jazz-funk", bpm: 102, swing: .22,
  tags: ["playful", "jazzy", "groovy", "astra-6-2-high"], length: 96,
  sections: [
    { name: "Count In", start: 0, groove: "light", chords: .65, bass: .65, drums: .4, answer: "reply", accent: .45 },
    { name: "The Walk", start: 8, drums: .75, bass: .8, chords: .6, melody: "A", fill: true },
    { name: "Across the Square", start: 24, harmony: "B", drums: .65, bass: .75, chords: .6, melody: "B", pad: .25, fill: true },
    { name: "Keys Take a Turn", start: 40, drums: .75, bass: .8, chords: .32, melody: "solo", melodyPart: "chords", lead: .88, fill: true },
    { name: "Pocket", start: 56, groove: "light", drums: .45, bass: .8, chords: .7, arp: "pocket", brightness: .75, fill: true },
    { name: "Everybody In", start: 64, drums: .85, bass: .8, chords: .65, melody: "A", answer: "reply", accent: .55, double: .2, fill: true },
    { name: "One More Corner", start: 80, harmony: "B", drums: .75, bass: .8, chords: .6, melody: "B", fill: true },
    { name: "Home", start: 88, harmony: "end", groove: "light", drums: .35, bass: .5, chords: .65, melody: "end" },
  ],
};
export const score = {
  sound: { chords: "electric", lead: "clarinet", accent: "trumpet", bass: "bassGuitar", kit: true, kickVolume: -8.5, room: .45, echo: .08 },
  harmony: {
    A: ["Eb2 G3 Bb3 D4 F4", "Ab1 G3 Bb3 C4 Eb4", "G2 F3 Bb3 D4 F4", "C2 E3 Bb3 D4 A4", "F2 Ab3 C4 Eb4 G4", "Bb1 Ab3 C4 D4 G4", "Eb2 G3 Bb3 D4 F4", "Bb1 Ab3 B3 D4 G4"],
    B: ["Ab1 Gb3 B3 Eb4 Ab4", "Db2 F3 B3 Eb4 Ab4", "Gb2 F3 Ab3 Bb3 Db4", "Gb2 F3 Ab3 Bb3 Db4", "F2 Eb3 Ab3 C4 Eb4", "Bb1 Ab3 C4 D4 G4", "G2 F3 Bb3 D4 F4", "C2 E3 Bb3 Db4 G4"],
    end: ["F2 Ab3 C4 Eb4 G4", "Bb1 Ab3 C4 D4 G4", "Eb2 G3 Bb3 C4 F4", "Eb2 G3 Bb3 C4 F4"],
  },
  melodies: {
    A: [
      ". . Bb4 - | G4 - . Bb4 | D5 - F5 - | . D5 Bb4 -",
      "C5 - - . | Eb5 - C5 - | Bb4 - - - | . . . .",
      ". . Bb4 - | D5 - . F5 | A5 - G5 - | . F5 D5 -",
      "E5 - - . | D5 - Bb4 - | A4 - - - | . . . .",
      "Ab4 - C5 - | . Eb5 - G5 | F5 - Eb5 - | C5 - . .",
      "D5 - F5 - | . G5 - F5 | Eb5 - D5 - | C5 - . .",
      "Bb4 - G4 - | . F4 - G4 | Bb4 - D5 - | F5 - Eb5 -",
      "D5 - - - | B4 - D5 - | G4 - - - | . . . .",
    ],
    B: [
      "B4 - - - | Eb5 - - - | Gb5 - Ab5 - | Gb5 - Eb5 -",
      "F5 - - - | Eb5 - Db5 - | B4 - - - | . . . .",
      "Bb4 - Db5 - | F5 - Ab5 - | Gb5 - F5 - | Db5 - Bb4 -",
      "Ab4 - - - | Bb4 - Db5 - | F5 - - - | . . . .",
      "Ab4 - C5 - | Eb5 - G5 - | F5 - Eb5 - | C5 - Ab4 -",
      "G4 - Bb4 - | D5 - F5 - | G5 - F5 - | D5 - Bb4 -",
      "A4 - Bb4 - | D5 - F5 - | A5 - - - | G5 - F5 -",
      "E5 - Db5 - | Bb4 - G4 - | E4 - - - | . . . .",
    ],
    solo: [
      "G4 Bb4 D5 . | F5 - D5 Bb4 | G4 . F4 G4 | Bb4 - D5 -",
      "Eb5 C5 Bb4 . | G4 - - - | . . . . | . Bb4 C5 Eb5",
      "Bb4 D5 F5 A5 | . G5 F5 D5 | Bb4 - A4 Bb4 | D5 F5 . .",
      "E5 - - - | . . Bb4 D5 | E5 - G5 - | . . . .",
      "G5 Eb5 C5 Ab4 | . C5 Eb5 F5 | G5 - F5 Eb5 | C5 - Ab4 -",
      "D5 F5 G5 Ab5 | . G5 F5 D5 | C5 - Bb4 Ab4 | G4 - F4 -",
      "G4 Bb4 D5 F5 | . Eb5 D5 Bb4 | G4 - Bb4 D5 | F5 - D5 -",
      "B4 D5 F5 Ab5 | G5 - F5 D5 | B4 - G4 - | . . . .",
    ],
    end: ["C5 - - - | Ab4 - - - | G4 - - - | F4 - - -", "F4 - - - | D4 - - - | . . . . | . . . .", "G4 - Bb4 - | C5 - - - | Eb5 - - - | - - . .", ". . . . | . . . . | . . . . | . . . ."],
  },
  answers: { reply: [". . . . | . . . . | . . . . | G4 - Bb4 -", ". . . . | . . . . | C5 - Eb5 - | G5 - . .", ". . . . | . . . . | . . . . | F4 - Bb4 -", ". . . . | . . E5 - | D5 - Bb4 - | A4 - . .", ". . . . | . . . . | . . . . | Ab4 - C5 -", ". . . . | . . . . | D5 - G5 - | F5 - . .", ". . . . | . . . . | . . . . | G4 - Bb4 -", ". . . . | . . . . | . . . . | G4 - . ."] },
  arps: { pocket: [0, null, null, 2, null, 1, null, null, 3, null, 2, null, null, null, 1, null] },
  grooves: {
    main: { kick: "x.....o...x..o..", snare: "....x.......x..o", hat: "x.oxx.oxx.oxx.ox", rim: ".......o......o.", bass: "r-.of-..r-..f-c- r-..o-.fr-..n-..", comp: "..x..o.x..x...o.", chordLength: 1.8, fill: { snare: "............x.ox", tom: ".............x.x" } },
    light: { kick: "x.......o.......", rim: "....x.......x...", hat: "..o...o...o...o.", bass: "r---..f-r---..c-", comp: "x.....x...x.....", chordLength: 3.5 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
