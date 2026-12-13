import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

// Warm neo-soul in Eb major. Rolled ninth chords, a soulful reed melody and a
// laid-back swung groove glow like late-afternoon light; the middle lifts into
// a brighter turn before the warmth settles back in.
export const info = {
  title: "Amber", style: "Neo-soul", bpm: 84, swing: .16,
  description: "Warm Eb-major neo-soul: rolled ninth chords, a soulful reed melody and a laid-back swung groove that glows like late-afternoon light, lifting once before it settles.",
  tags: ["chill", "night", "jazzy", "groovy", "qwen-4-35b"], length: 96,
  sections: [
    { name: "Amber", start: 0, groove: "air", chords: .5, pad: .5, brightness: .5 },
    { name: "Warm Light", start: 8, groove: "main", drums: .75, bass: .75, chords: .5, melody: "A", fill: true },
    { name: "Lift", start: 40, harmony: "B", groove: "lift", drums: .6, bass: .6, chords: .55, melody: "B", pad: .42, fill: true },
    { name: "Glow", start: 56, groove: "main", drums: .82, bass: .8, chords: .52, melody: "A", fill: true },
    { name: "Ember", start: 80, harmony: "end", groove: "air", chords: .5, melody: "end", pad: .45, brightness: .7 },
  ],
};
export const score = {
  sound: { kit: true, chords: "electric", lead: "clarinet", accent: "mallet", pad: "strings", bass: "bassGuitar", room: .55, echo: .35, chordEcho: .25, leadVolume: 2.9, delay: "8n." },
  harmony: {
    // Eb major: I – vi – ii – V – I – IV – ii – V, ninth chords that keep it warm
    A: ["Eb2 G3 Bb3 D4 F4", "C2 Eb3 G3 Bb3 D4", "F2 Ab3 C4 Eb4 G4", "Bb1 Db3 F3 Ab3 C4",
        "Eb2 G3 Bb3 D4 F4", "Ab2 C4 Eb4 G4 Bb4", "F2 Ab3 C4 Eb4 G4", "Bb1 Db3 F3 Ab3 C4"],
    // The lift brightens through the subdominant and turns home again
    B: ["Ab2 C4 Eb4 G4 Bb4", "Eb2 G3 Bb3 D4 F4", "F2 Ab3 C4 Eb4 G4", "Bb1 Db3 F3 Ab3 C4"],
    end: ["Eb2 G3 Bb3 D4 F4", "Ab2 C4 Eb4 G4 Bb4", "F2 Ab3 C4 Eb4 G4", "Eb2 G3 Bb3 D4 F4"],
  },
  melodies: {
    // A soulful line that leans on the chord tones, climbing to a peak then sighing down
    A: [
      "G4 - - Bb4 - - D5 - - F5 - - - - - -",
      "D5 - - C5 - - Bb4 - - - G4 - - - - -",
      "Ab4 - - C5 - - Eb5 - - - F5 - - - - -",
      "F5 - - Db5 - - C5 - - - Bb4 - - - - -",
      "Bb4 - - D5 - - F5 - - - G5 - - - - -",
      "Ab5 - - G5 - - Eb5 - - - C5 - - - - -",
      "Eb5 - - F5 - - Ab5 - - - G5 - - - - -",
      "F5 - - Db5 - - C5 - - - Bb4 - - - - -",
    ],
    // The lift's brighter answer, reaching higher before it turns
    B: [
      "C5 - - Eb5 - - G5 - - - Eb5 - - - - -",
      "Bb4 - - D5 - - F5 - - - Eb5 - - - - -",
      "C5 - - F5 - - Eb5 - - - C5 - - - - -",
      "Db5 - - C5 - - Bb4 - - - Ab4 - - - - -",
      "C5 - - Eb5 - - G5 - - - Ab5 - - - - -",
      "Bb5 - - G5 - - Eb5 - - - D5 - - - - -",
      "C5 - - Eb5 - - F5 - - - Ab5 - - - - -",
      "Ab5 - - F5 - - Db5 - - - C5 - - - - -",
    ],
    end: [
      "F5 - - D5 - - Bb4 - - - G4 - - - - -",
      "Ab4 - - C5 - - Eb5 - - - G5 - - - - -",
      "F5 - - Eb5 - - C5 - - - Ab4 - - - - -",
      "G4 - - Bb4 - - D5 - - - F5 - - - - -",
      "Eb5 - - D5 - - Bb4 - - - G4 - - - - -",
      "C5 - - Eb5 - - G5 - - - Bb5 - - - - -",
      "Ab5 - - F5 - - Eb5 - - - C5 - - - - -",
      "Bb4 - - - - - - - - - - - - - . .",
    ],
  },
  grooves: {
    main: {
      kick: "x.....x...x.....", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.x.",
      bass: "r---o---r-f---o-", comp: "..x...o...x...o.", chordLength: 2.5,
      fill: { snare: "............x.ox", hat: "..............xx" },
    },
    lift: {
      kick: "x.....x...x.....", snare: "....o.......o...", hat: "x.x.x.x.x.x.x.x.",
      bass: "r-------o-------", comp: "x.......x.......", chordLength: 3.5,
    },
    air: { bass: "r---------------", comp: "x...............", chordLength: 13 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
