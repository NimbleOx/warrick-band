import { createArrangement, loadArrangement } from "../lib/arranged-song.js";

// E Dorian guitar conversation over a persistent, lightly shuffled pedal.
// The C# in the refrain distinguishes its lift from the darker C-major bridge.
export const info = {
  title: "Red Mesa Wire", style: "Desert blues", bpm: 112, swing: .16,
  description: "Interlocking electric-guitar figures over an E-Dorian pedal, dry hand-drum accents and a darker bridge that opens into a ringing final refrain.",
  tags: ["hypnotic", "global", "groovy", "astra-6-2-high"], length: 112,
  sections: [
    { name: "Wire in the Wind", start: 0, groove: "bare", chords: .65, arp: "wire", accent: .55, brightness: .8 },
    { name: "Footprints", start: 8, drums: .55, bass: .7, chords: .5, melody: "A", fill: true },
    { name: "Two Guitars", start: 24, drums: .7, bass: .75, chords: .5, melody: "call", answer: "wire", accent: .55, fill: true },
    { name: "Shadow of the Mesa", start: 40, harmony: "B", groove: "bare", drums: .5, bass: .6, chords: .65, melody: "B", pad: .25, fill: true },
    { name: "Heat Shimmer", start: 56, drums: .7, bass: .75, chords: .45, melody: "solo", arp: "wire", accent: .35, fill: true },
    { name: "Ridge Line", start: 72, drums: .8, bass: .8, chords: .55, melody: "A", answer: "wire", accent: .6, pad: .3, fill: true },
    { name: "Distant Lights", start: 96, groove: "bare", drums: .35, bass: .55, chords: .6, melody: "B", harmony: "B", brightness: .8 },
    { name: "Last Wire", start: 104, harmony: "end", groove: "bare", chords: .65, melody: "end", arp: "wire", accent: .35 },
  ],
};
export const score = {
  sound: { chords: "guitar", lead: "guitar", accent: "guitar", bass: "bassGuitar", accentVolume: -5.5, chordsVolume: 1, leadVolume: .5, room: .4, echo: .2, delay: "8n",
    kit: { rim: "hand-percussion/congaHigh", tom: "hand-percussion/congaLow", hat: "hand-percussion/shaker" },
    kickVolume: -9.5, rimVolume: -17, hatVolume: -22 }, strum: .015,
  harmony: {
    A: ["E2 G3 B3 D4 F#4", "E2 G3 B3 D4 F#4", "A1 G3 A3 C#4 E4", "E2 G3 B3 D4 F#4", "E2 G3 B3 D4 F#4", "D2 F#3 A3 C4 E4", "A1 G3 A3 C#4 E4", "E2 G3 B3 D4 E4"],
    B: ["C2 G3 C4 E4 G4", "D2 A3 D4 F#4 A4", "E2 G3 B3 D4 G4", "E2 G3 B3 D4 F#4", "C2 G3 C4 E4 G4", "A1 G3 A3 C#4 E4", "B1 F#3 A3 D#4 F#4", "B1 F#3 A3 D#4 F#4"],
    end: ["E2 G3 B3 D4 F#4", "A1 G3 A3 C#4 E4", "E2 G3 B3 D4 E4", "E2 G3 B3 D4 E4"],
  },
  melodies: {
    A: [
      "E4 - G4 A4 | B4 - . G4 | E4 - - - | . . D4 -",
      "E4 - G4 - | B4 - D5 - | B4 - A4 G4 | E4 - . .",
      "E4 - A4 - | C#5 - B4 A4 | G4 - E4 - | C#4 - . .",
      "D4 E4 G4 - | B4 - A4 G4 | E4 - - - | . . . .",
      "E4 - G4 A4 | B4 - . D5 | E5 - D5 B4 | G4 - E4 -",
      "F#4 - A4 - | D5 - E5 - | D5 - A4 F#4 | E4 - . .",
      "E4 - A4 - | C#5 - E5 - | D5 - C#5 A4 | G4 - E4 -",
      "G4 - F#4 E4 | D4 - E4 - | E4 - - - | . . . .",
    ],
    call: [
      "E4 - G4 A4 | B4 - - - | . . . . | . . . .",
      ". E4 G4 - | B4 - D5 - | B4 - . . | . . . .",
      "E4 - A4 - | C#5 - B4 A4 | . . . . | . . . .",
      "G4 - A4 G4 | E4 - - - | . . . . | . . . .",
      "E4 - G4 A4 | B4 - D5 - | E5 - . . | . . . .",
      "F#4 - A4 - | D5 - E5 - | . . . . | . . . .",
      "A4 - C#5 - | E5 - C#5 A4 | . . . . | . . . .",
      "G4 - F#4 E4 | D4 - E4 - | . . . . | . . . .",
    ],
    B: [
      "G4 - - - | E5 - - - | D5 - C5 - | G4 - - -",
      "A4 - - - | F#5 - - - | E5 - D5 - | A4 - - -",
      "B4 - - - | G5 - F#5 - | E5 - - - | D5 - B4 -",
      "G4 - - - | F#4 - - - | E4 - - - | . . . .",
      "G4 - C5 - | E5 - - - | G5 - E5 - | D5 - C5 -",
      "C#5 - - - | B4 - A4 - | G4 - - - | E4 - - -",
      "F#4 - A4 - | B4 - D#5 - | F#5 - - - | E5 - D#5 -",
      "B4 - - - | A4 - - - | F#4 - - - | . . . .",
    ],
    solo: [
      "E5 D5 B4 G4 | E4 - G4 A4 | B4 D5 E5 - | D5 B4 . .",
      "G4 A4 B4 D5 | E5 - G5 - | F#5 E5 D5 B4 | G4 - E4 -",
      "A4 C#5 E5 - | F#5 E5 C#5 B4 | A4 - G4 E4 | C#4 - E4 -",
      "G4 - B4 D5 | E5 G5 E5 D5 | B4 - A4 G4 | E4 - . .",
      "B4 D5 E5 G5 | B5 - G5 E5 | D5 - B4 G4 | E4 - G4 -",
      "F#4 A4 D5 E5 | F#5 - E5 D5 | A4 - F#4 E4 | D4 - . .",
      "A4 C#5 E5 F#5 | E5 - C#5 A4 | G4 A4 C#5 E5 | D5 C#5 . .",
      "B4 - A4 G4 | F#4 - E4 D4 | E4 - - - | . . . .",
    ],
    end: ["E4 - G4 - | B4 - - - | D5 - B4 - | G4 - E4 -", "C#4 - E4 - | A4 - - - | G4 - E4 - | . . . .", "E4 - - - | - - - - | . . . . | . . . .", ". . . . | . . . . | . . . . | . . . ."],
  },
  answers: { wire: [". . . . | . . . . | B3 - D4 - | E4 - G4 -", ". . . . | . . . . | . . G4 - | F#4 - E4 -", ". . . . | . . . . | A3 - C#4 - | E4 - G4 -", ". . . . | . . . . | B3 - D4 - | E4 - . .", ". . . . | . . . . | . . G4 - | B4 - D5 -", ". . . . | . . . . | A3 - D4 - | F#4 - E4 -", ". . . . | . . . . | A3 - C#4 - | E4 - G4 -", ". . . . | . . . . | B3 - D4 - | E4 - . ."] },
  arps: { wire: [0, null, 2, null, null, 1, null, 2, null, null, 3, null, 2, null, 1, null] },
  grooves: {
    main: { kick: "x.....o.x.......", rim: "....x.....o.x...", hat: "o.ox o.ox o.ox o.ox", tom: ".......o......x.", bass: "r---r-f-r---o-f-", comp: "..x...x...x..o..", chordLength: 2.3, fill: { tom: "............x.ox" } },
    bare: { kick: "x...............", rim: "....o.......o...", bass: "r-------f-------", comp: "x.....o...x.....", chordLength: 5 },
  },
};
export const load = () => loadArrangement(score);
export const createSong = () => createArrangement(info, score);
