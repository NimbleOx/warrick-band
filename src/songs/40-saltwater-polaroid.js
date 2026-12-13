import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

// D-major Balearic afternoon. A guitar figure anticipates the backbeat;
// the middle visits B minor, then the original melody returns an octave higher.
export const info = {
  title: "Saltwater Polaroid", style: "Balearic", bpm: 110, swing: .08,
  description: "Sunlit guitar, soft mallets and a lazy D-major dance groove; a B-minor postcard in the middle gives the returning melody a little ache.",
  tags: ["chill", "uplifting", "dance", "groovy", "astra-6-2-high"], length: 112,
  sections: [
    { name: "Sand in the Case", start: 0, groove: "beach", chords: .6, arp: "guitar", accent: .5, drums: .25 },
    { name: "Shore Road", start: 8, drums: .65, bass: .65, chords: .55, melody: "A", fill: true },
    { name: "Blue Umbrellas", start: 24, drums: .75, bass: .75, chords: .6, melody: "A", answer: "guitar", accent: .5, pad: .3, fill: true },
    { name: "On the Back", start: 48, harmony: "B", groove: "beach", drums: .35, bass: .5, chords: .6, melody: "B", pad: .45 },
    { name: "Afternoon Current", start: 64, harmony: "B", drums: .65, bass: .7, chords: .55, melody: "B", arp: "guitar", accent: .4, fill: true },
    { name: "Still Warm", start: 80, drums: .8, bass: .75, chords: .6, melody: "A", answer: "guitar", accent: .48 },
    { name: "Sun on the Lens", start: 96, drums: .8, bass: .75, chords: .55, melody: "A", octave: 1, pad: .4, answer: "guitar", accent: .5, fill: true },
    { name: "Pack Up Slowly", start: 104, harmony: "end", groove: "beach", chords: .6, melody: "end", arp: "guitar", accent: .35, brightness: .85 },
  ],
};
export const score = {
  sound: { chords: "nylon", lead: "marimba", accent: "nylon", room: .65, echo: .3, bass: "bassGuitar", bassVolume: -3,
    kit: { rim: "hand-percussion/conga" }, kickVolume: -7, rimVolume: -17.5 }, strum: .014,
  harmony: {
    A: ["D2 F#3 A3 C#4 E4", "A1 E3 A3 B3 C#4", "B1 F#3 A3 D4 E4", "G1 F#3 A3 B3 D4", "D2 F#3 A3 C#4 E4", "E2 G3 B3 D4 F#4", "G1 F#3 A3 B3 D4", "A1 G3 B3 C#4 E4"],
    B: ["B1 F#3 A3 C#4 D4", "F#1 E3 A3 C#4 F#4", "G1 F#3 A3 B3 D4", "D2 F#3 A3 C#4 E4", "E2 G3 B3 D4 F#4", "G1 F#3 A3 B3 D4", "A1 G3 B3 D4 E4", "A1 G3 B3 C#4 E4"],
    end: ["G1 F#3 A3 B3 D4", "A1 G3 B3 C#4 E4", "D2 F#3 A3 D4 E4", "D2 F#3 A3 D4 E4"],
  },
  melodies: {
    A: ["F#4 - - E4 | D4 - . A4 | B4 - A4 - | F#4 - . .", "E4 - - C#4 | B3 - . E4 | A4 - B4 - | C#5 - . .", "D5 - - C#5 | B4 - . A4 | F#4 - A4 - | B4 - . .", "D5 - B4 - | A4 - F#4 - | G4 - - - | . . . .", "F#4 - - E4 | D4 - . A4 | C#5 - B4 - | A4 - F#4 -", "G4 - - F#4 | E4 - . B4 | D5 - B4 - | G4 - F#4 -", "G4 - B4 - | D5 - E5 - | D5 - B4 - | A4 - G4 -", "G4 - E4 - | C#4 - E4 - | A4 - - - | . . . ."],
    B: ["F#5 - - - | E5 - D5 - | C#5 - - - | B4 - - -", "A4 - - - | C#5 - - - | F#5 - E5 - | C#5 - A4 -", "B4 - - - | D5 - F#5 - | E5 - D5 - | B4 - A4 -", "F#4 - - - | A4 - - - | C#5 - - - | . . . .", "G4 - - - | B4 - D5 - | F#5 - E5 - | D5 - B4 -", "A4 - - - | B4 - D5 - | F#5 - - - | E5 - D5 -", "D5 - - - | E5 - - - | G5 - - - | E5 - D5 -", "C#5 - - - | B4 - A4 - | G4 - E4 - | . . . ."],
    end: ["B4 - - - | A4 - - - | G4 - - - | F#4 - - -", "E4 - - - | C#4 - - - | A3 - - - | . . . .", "F#4 - - - | E4 - - - | D4 - - - | - - - -", ". . . . | . . . . | . . . . | . . . ."],
  },
  answers: { guitar: [". . . . | . . . . | . . . . | F#4 A4 C#5 -", ". . . . | . . . . | . . . . | E4 A4 B4 -", ". . . . | . . . . | . . . . | F#4 A4 D5 -", ". . . . | . . . . | D5 - B4 - | A4 - F#4 -", ". . . . | . . . . | . . . . | F#4 A4 C#5 -", ". . . . | . . . . | . . . . | G4 B4 D5 -", ". . . . | . . . . | . . . . | F#4 B4 D5 -", ". . . . | . . . . | G4 - E4 - | C#4 - . ."] },
  arps: { guitar: [0, null, 2, null, null, null, 1, null, 3, null, 2, null, null, null, 1, null] },
  grooves: {
    main: { kick: "x...x...x...x...", snare: "....x.......x...", hat: "..x...x...x...xo", rim: "...o......o.....", bass: "r---..f-o---..c-", comp: "..x...x..o..x...", chordLength: 2.8, fill: { rim: "............x.ox", tom: ".............x.x" } },
    beach: { hat: "..o...o...o...o.", rim: "....o.......o...", bass: "r-------f-------", comp: "x.....x...x.....", chordLength: 4.5 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
