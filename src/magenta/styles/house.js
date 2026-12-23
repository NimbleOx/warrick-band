// Deep house: a swung four on the floor at 118-124 bpm, ninth-chord stabs in a
// rhythm of their own, a rounded bass that follows the chords, and a piano hook.
import { club } from "../arrange.js";
import { STEPS } from "../models.js";
import { BACKBEATS, BEATS, OFFBEATS, TOM_PITCH, count, offbeatBass } from "../rules.js";

export default {
  id: "house",
  name: "House",
  blurb: "A swung four on the floor, deep ninth-chord stabs, a round bass that follows the chords, and a piano hook.",
  tempo: [118, 124],
  swing: 0.22,
  humanize: 0.08,
  scales: ["dorian", "dorian", "minor", "major"],
  words: [
    ["Velvet", "Sunday", "Golden", "Warm", "Late", "Soft", "Amber", "Open", "Slow", "Honey",
      "Rooftop", "Second", "Midnight", "Easy", "Deep", "Blue", "Summer", "Kind", "Sweet", "Low"],
    ["Hours", "Motion", "Groove", "Light", "Room", "Feeling", "Glow", "Stairs", "Garden", "Weekend",
      "Love", "Heat", "Avenue", "Dancer", "Signal", "Shelter", "Sunrise", "Rhythm", "Lounge", "Affair"],
  ],
  // Vamps and turnarounds: in dorian, [0, 3, 0, 3] is i - IV - i - IV
  progressions: [[0, 3, 0, 3], [0, 3, 6, 4], [0, 5, 3, 4], [0, 6, 3, 4], [5, 3, 0, 4]],
  // Rootless ninth chords (third, fifth, seventh, ninth): the deep house sound
  chords: {
    voicing: [2, 4, 6, 8],
    lowest: 56,
    bars: 2,
    play: "comp",
    // Stab rhythms, one bar each: [step, length in 16ths, velocity]
    rhythms: [
      [[2, 2, 0.8], [6, 2, 0.7], [10, 2, 0.8], [14, 2, 0.7]],
      [[0, 3, 0.8], [3, 2, 0.6], [6, 2, 0.7], [10, 3, 0.8]],
      [[3, 2, 0.8], [6, 2, 0.65], [11, 2, 0.8], [14, 1, 0.6]],
      [[0, 2, 0.8], [6, 2, 0.75], [12, 3, 0.8]],
    ],
  },
  registers: {
    bass: { lowest: 33, below: 5, above: 12, longest: 3 }, // root between A1 and G♯2
    hook: { lowest: 60, below: 5, above: 14, longest: 4 }, // root between C4 and B4
  },
  rows: [["kick", "Kick"], ["clap", "Clap"], ["rim", "Rim"], ["closed", "Shaker"], ["open", "Open hat"], ["tom", "Congas"]],
  backbeat: "clap",

  drums({ add, drop, of, source }) {
    // A strict four on the floor: Magenta's other kicks go
    for (const step of BEATS) add(step, "kick", 1, source(["kick"], step));
    for (const h of of("kick")) if (h.step % 4 !== 0) drop(h.step, "kick");
    // Claps on 2 and 4; Magenta's other snares become rim shots
    for (const step of BACKBEATS) add(step, "clap", 0.85, source(["snare"], step));
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "rim", 0.5, "magenta");
    // The open hat between the beats
    for (const step of OFFBEATS) add(step, "open", 0.65, source(["open"], step));
    // Magenta's closed hats as a shaker; 16ths if it wrote hardly any
    const closed = of("closed", "open").filter((h) => h.step % 4 !== 2);
    for (const h of closed) add(h.step, "closed", h.step % 2 ? 0.45 : 0.6, "magenta");
    if (closed.length < 4) {
      for (let step = 0; step < STEPS; step++) if (step % 4 !== 2) add(step, "closed", step % 2 ? 0.4 : 0.55, "rule");
    }
    // Magenta's toms as congas
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.55, "magenta", { pitch: TOM_PITCH[h.kind] });
    for (const h of of("ride", "crash")) drop(h.step, "ride");
  },
  lines: { bass: offbeatBass },
  scores: {
    drums: (hits) =>
      Math.min(count(hits, ["closed", "open"]), 16) + 2 * count(hits, ["kick"], BEATS) + count(hits, ["tomLow", "tomMid", "tomHigh"]) / 2,
    bass: 9,
    hook: 8,
  },
  fills: ["claps", "space", "toms", "space"],

  // About 4½ to 5 minutes
  form(r) {
    return [
      { name: "Intro", type: "intro", bars: 16 },
      { name: "Groove", type: "groove", bars: 16 },
      { name: "Drop", type: "drop", bars: 32, theme: "A" },
      { name: "Breakdown", type: "breakdown", bars: r.chance(0.5) ? 16 : 24 },
      { name: "Build", type: "build", bars: 8, into: "B" },
      { name: "Peak", type: "drop", bars: 32, theme: "B", peak: true },
      ...(r.chance(0.5) ? [{ name: "Reprise", type: "drop", bars: 16, theme: "AB" }] : []),
      { name: "Outro", type: "outro", bars: 16 },
    ];
  },
  arrange: club({
    intro: [[0, "kick"], [0, "closed"], [4, "open"], [8, "clap"], [12, "tom"]],
    introTone: [0.45, 1],
    introChords: { from: 8, level: 0.55 },
    bass: "follow",
    chords: { groove: 0.75, drop: 0.85, peak: 0.9 },
    chordTone: 0.6,
    rollVoice: "clap",
  }),

  sound: {
    room: { size: 0.7, dampening: 2600, level: 0.22 },
    echo: { time: "8n.", feedback: 0.3 },
    // The Roland R-8's kick, snare and open hat, and a recorded clap, rim, shaker,
    // congas and ride
    kit: {
      samples: "r8-kit", kick: -6, snare: -26, open: -31, room: 0.4, lowpass: { open: 8000 },
      recorded: { clap: -17, rim: -16, closed: ["shaker", -33], tom: ["congas", -11], ride: -38 },
    },
    bass: { type: "round", volume: -2, range: [200, 2000] },
    hook: { samples: "piano", volume: 2, range: [600, 5000], echo: 0.5, room: 0.35 },
    chords: { type: "stab", volume: -10, range: [350, 3000], room: 0.45 },
  },
};
