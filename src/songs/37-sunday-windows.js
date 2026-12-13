import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

// Ab-major soul: a short organ call and an electric-piano answer. Borrowed
// minor iv (Dbm) supplies the ache before the final major-sixth resolution.
export const info = {
  title: "Sunday Windows", style: "Gospel soul", bpm: 76, swing: .28,
  description: "Warm Ab-major electric piano and organ trade a patient call-and-response, with a borrowed minor chord and a full-band final chorus.",
  tags: ["uplifting", "chill", "jazzy", "groovy", "astra-6-2-high"], length: 72,
  sections: [
    { name: "Morning Room", start: 0, groove: "hush", chords: .7, melody: "opening", bass: .4 },
    { name: "First Verse", start: 8, drums: .5, bass: .65, chords: .55, melody: "A", answer: "response", accent: .5, fill: true },
    { name: "Windows Open", start: 24, harmony: "B", drums: .7, bass: .75, chords: .65, melody: "B", pad: .5, double: .3, fill: true },
    { name: "Quiet Testimony", start: 40, groove: "hush", chords: .65, bass: .5, melody: "opening", arp: "walk", accent: .35 },
    { name: "All Together", start: 48, drums: .75, bass: .8, chords: .65, melody: "A", answer: "response", accent: .65, pad: .48, fill: true },
    { name: "Amen", start: 64, harmony: "end", groove: "hush", chords: .65, bass: .45, melody: "end", pad: .35 },
  ],
};
export const score = {
  sound: { chords: "electric", lead: "organ", accent: "electric", room: .6, echo: .08, leadVolume: 2, bass: "bassGuitar", bassVolume: -3, padVolume: -3.5, kit: true, kickVolume: -9 }, strum: .015,
  harmony: {
    A: ["Ab1 C3 Eb3 G3 Bb3", "Eb2 Bb3 Eb4 G4 Bb4", "F2 Ab3 C4 Eb4 G4", "C2 Bb3 E4 G4 Bb4", "Db2 Ab3 C4 F4 Ab4", "Db2 Ab3 B3 E4 Ab4", "Ab1 G3 Bb3 C4 Eb4", "Eb2 G3 Bb3 Db4 F4"],
    B: ["Db2 Ab3 C4 F4 Ab4", "Eb2 Bb3 Db4 G4 Bb4", "C2 Bb3 Eb4 G4 Bb4", "F2 A3 C4 Eb4 G4", "Bb1 Ab3 C4 Db4 F4", "Eb2 G3 Bb3 Db4 F4", "Ab1 G3 Bb3 C4 Eb4", "Ab1 Gb3 Bb3 C4 Eb4"],
    end: ["Db2 Ab3 C4 F4 Ab4", "Db2 Ab3 B3 E4 Ab4", "Ab1 Ab3 C4 Eb4 F4", "Ab1 Ab3 C4 Eb4 F4"],
  },
  melodies: {
    opening: ["Eb4 - - - | Ab4 - - - | C5 - - - | Bb4 - Ab4 -", "G4 - - - | Eb4 - - - | . . . . | . . . .", "C5 - - - | Eb5 - - - | C5 - Ab4 - | G4 - F4 -", "E4 - - - | G4 - - - | Bb4 - - - | . . . .", "Ab4 - - - | F5 - - - | Eb5 - Db5 - | C5 - Ab4 -", "Ab4 - - - | E5 - - - | Db5 - B4 - | Ab4 - - -", "G4 - Ab4 - | C5 - Eb5 - | F5 - Eb5 - | C5 - Bb4 -", "G4 - - - | F4 - - - | Eb4 - - - | . . . ."],
    A: [". . Eb4 - | Ab4 - C5 - | Bb4 - Ab4 - | Eb4 - . .", ". . G4 - | Bb4 - Eb5 - | Db5 - Bb4 - | G4 - . .", ". . Ab4 - | C5 - Eb5 - | G5 - F5 - | Eb5 - C5 -", "Bb4 - - - | G4 - E4 - | . . . . | . . . .", ". . Ab4 - | C5 - Db5 - | F5 - Eb5 - | Db5 - C5 -", "B4 - Ab4 - | E5 - Db5 - | . . . . | . . . .", "C5 - Eb5 - | F5 - Eb5 - | C5 - Bb4 - | Ab4 - G4 -", "G4 - Bb4 - | Db5 - F5 - | . . . . | . . . ."],
    B: ["F5 - - - | Eb5 - Db5 - | C5 - Ab4 - | F4 - - -", "G4 - - - | Bb4 - Db5 - | Eb5 - - - | F5 - G5 -", "G5 - - - | F5 - Eb5 - | D5 - C5 - | Bb4 - - -", "A4 - C5 - | Eb5 - G5 - | F5 - - - | Eb5 - C5 -", "Db5 - - - | F5 - Ab5 - | G5 - F5 - | Eb5 - Db5 -", "Bb4 - - - | G4 - Bb4 - | Db5 - - - | F5 - Eb5 -", "C5 - - - | Bb4 - Ab4 - | G4 - Ab4 - | C5 - Eb5 -", "Gb5 - - - | Eb5 - C5 - | Bb4 - Ab4 - | . . . ."],
    end: ["F5 - - - | Eb5 - Db5 - | C5 - - - | Ab4 - - -", "E5 - - - | Db5 - - - | B4 - - - | Ab4 - - -", "Ab4 - - - | C5 - - - | Eb5 - F5 - | Eb5 - C5 -", "Ab4 - - - | - - - - | . . . . | . . . ."],
  },
  answers: { response: [". . . . | . . . . | . . . . | G4 Bb4 C5 -", ". . . . | . . . . | . . . . | G4 Bb4 Eb5 -", ". . . . | . . . . | . . . . | Ab4 C5 Eb5 -", ". . . . | . . . . | E4 G4 Bb4 - | E5 - . .", ". . . . | . . . . | . . . . | Ab4 C5 Db5 -", ". . . . | . . . . | Ab4 B4 Db5 - | E5 - . .", ". . . . | . . . . | . . . . | Eb4 G4 Ab4 -", ". . . . | . . . . | G4 Bb4 Db5 - | F5 - . ."] },
  arps: { walk: [0, null, null, null, 1, null, 2, null, 3, null, null, null, 2, null, 1, null] },
  grooves: {
    main: { kick: "x.....o.x......o", snare: "....x.......x...", hat: "x.o.x.o.x.o.x.oo", bass: "r-----f-o---..c-", comp: "x.....o...x...o.", chordLength: 4.5, fill: { snare: "............x.oo", tom: ".............x.x" } },
    hush: { bass: "r-------f-------", comp: "x.......x.......", chordLength: 7 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
