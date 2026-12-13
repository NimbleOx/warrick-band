import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

export const info = {
  title: "Pocket Dial", style: "Bassline garage", bpm: 132, swing: .24, length: 112,
  description: "A rubbery B-flat bass jumps the backbeat beneath clipped electric keys. A two-note ring keeps interrupting until the bass picks up the call.",
  tags: ["playful", "bass-heavy", "groovy", "dance", "astra-6-2-high"],
  sections: [
    { name: "Missed Call", start: 0, groove: "ring", chords: .7, melody: "ring", bass: .7 },
    { name: "On the One", start: 8, drums: .83, bass: .95, chords: .55, fill: true },
    { name: "Wrong Number", start: 24, drums: .9, bass: 1, chords: .63, melody: "ring" },
    { name: "Hold Music", start: 40, harmony: "hold", groove: "ring", chords: .68, bass: .74, pad: .3, melody: "hold" },
    { name: "Call Waiting", start: 56, harmony: "hold", groove: "shuffle", drums: .85, bass: .94, chords: .56, melody: "hold", fill: true },
    { name: "Pick Up", start: 72, groove: "answer", drums: .95, bass: 1, chords: .53, answer: "busy", accent: .58, fill: true },
    { name: "Both Talking", start: 88, drums: .92, bass: .97, chords: .65, melody: "ring", answer: "busy", accent: .5 },
    { name: "Click", start: 104, harmony: "home", groove: "ring", bass: .7, chords: .54, melody: "hangup" },
  ],
};

export const score = {
  sound: { chords: "wurli", lead: "mallet", accent: "organ", bassWave: "triangle", bassVolume: -8,
    kickVolume: -14, room: .4, echo: .13, bassFilterEnvelope: { baseFrequency: 210, decay: .19, octaves: 2.5 } },
  harmony: {
    A: ["Bb1 Ab3 C4 Db4 F4", "Db2 Ab3 C4 Eb4 F4", "Eb2 G3 Bb3 Db4 F4", "F1 A3 C4 Eb4 G4"],
    hold: ["Gb1 Bb3 Db4 F4 Ab4", "Ab1 C4 Eb4 G4 Bb4", "Db2 Ab3 C4 Db4 F4", "F1 A3 Db4 Eb4 G4"],
    home: ["Bb1 Ab3 C4 Db4 F4"],
  },
  melodies: {
    ring: [". . F5 Ab5 | - . . . | . . F5 Ab5 | - . . .", ". . . . | . . . . | . Db5 - . | C5 - . .",
      ". . F5 G5 | - . . . | . . . . | Db5 - . .", ". . . . | . . . . | C5 - A4 - | . . . ."],
    hold: ["Bb4 - - - | . Db5 - . | F5 - - Eb5 | - Db5 - .", "C5 - Eb5 - | G5 - - - | . . Bb4 - | - - . .",
      "Ab4 - C5 - | F5 - - - | Eb5 - Db5 - | . . . .", "A4 - - C5 | - Eb5 - . | G5 - F5 - | . . . ."],
    hangup: ["F5 Ab5 - . | . . . . | . . . . | . . . .", ". . . . | . . . . | Bb4 - - - | . . . ."],
  },
  answers: { busy: [". . . . | . Db4 F4 . | . . . . | . Ab4 - .", ". Ab4 - . | . . . . | . . . . | . F4 Eb4 ."] },
  grooves: {
    main: { kick: "x......x..x..... ..x...o.x.....x.", snare: "....x.......x...", hat: "..x..ox...x..oxo",
      bassLine: ["Bb1 - . . | . F2 . Ab2 | - . Db2 - | . Bb1 . .", ". . Db2 - | Ab1 . C2 . | F2 - . . | . Ab1 - .",
        "Eb2 - . Bb1 | . . G2 . | Db2 - . . | . Bb1 . .", "F1 - . . | . C2 . Eb2 | - . A1 - | . . A1 ."],
      comp: "..x...o..x....o.", chordLength: 1.8, fill: { snare: "............x.ox" } },
    shuffle: { kick: "x.....o...x.....", snare: "....x.......x...", hat: ".ox...x..ox...xo",
      bass: "r--...f-o-..r-c-", comp: "..x....x......x.", chordLength: 2, fill: { rim: "............o.xx" } },
    answer: { kick: "x......x..x.....", snare: "....x.......x...", hat: "..x...xo..x.o.x.",
      bassLine: ["Bb1 - F2 Ab2 | - . . . | . . F2 Ab2 | - Db2 . .", "Db2 - . . | . Ab1 C2 . | Db2 - . . | . F2 . .",
        "Eb2 . F2 G2 | - . . . | . . Db2 F2 | - Bb1 . .", "F1 - . C2 | . . Eb2 - | A1 - C2 . | . . F1 ."],
      comp: "..o...x......x..", chordLength: 1.5, fill: { snare: "............x.xo" } },
    ring: { bass: "r------...f--...", comp: "x.....o.......x.", chordLength: 3.5 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
