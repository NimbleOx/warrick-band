// Rock: a recorded drum kit, overdriven power chords double-tracked left and
// right, a lead guitar playing Magenta's melody, and an electric bass that
// follows the riff in the verses and drives eighths in the choruses.
import { songForm } from "../arrange.js";
import { BACKBEATS, EIGHTHS, TOM_PITCH, count } from "../rules.js";

const KICKS = [0, 8, 16, 24]; // 1 and 3

export default {
  id: "rock",
  name: "Rock",
  blurb: "A live drum kit, overdriven power chords left and right, a lead guitar on the melody and a bass driving eighths.",
  tempo: [112, 136],
  swing: 0,
  humanize: 0.08,
  // A drummer's timing (all of GrooVAE's) and dynamics (60% of its accents)
  groove: { timing: 1, dynamics: 0.6 },
  scales: ["minor", "major", "minor", "dorian"],
  words: [
    ["Broken", "Highway", "Electric", "Burning", "Restless", "Midnight", "Static", "Wild", "Loaded", "Rusted",
      "Neon", "Gasoline", "Thunder", "Fading", "Northbound", "Paper", "Iron", "Reckless", "Hollow", "Golden"],
    ["Radio", "Hearts", "Engine", "Summer", "Wires", "Avenue", "Kings", "Lights", "Machine", "Signal",
      "Motel", "River", "Fever", "Sirens", "Horizon", "Ghosts", "Getaway", "Tide", "Garage", "Skyline"],
  ],
  // In major, [0, 4, 5, 3] is I - V - vi - IV; in minor, [0, 5, 2, 6] is i - VI - III - VII
  progressions: [[0, 4, 5, 3], [0, 3, 4, 3], [5, 3, 0, 4], [0, 5, 2, 6], [0, 6, 3, 0]],
  // Power chords (root, fifth, octave, from E2 up), in a strummed rhythm every bar
  chords: {
    voicing: [0, 4, 7],
    stacked: true,
    lowest: 40,
    bars: 2,
    play: "comp",
    rhythms: [
      [[0, 2, 0.95], [2, 2, 0.7], [4, 2, 0.85], [6, 2, 0.7], [8, 2, 0.9], [10, 2, 0.7], [12, 2, 0.85], [14, 2, 0.7]],
      [[0, 3, 0.95], [3, 3, 0.8], [6, 2, 0.85], [8, 6, 0.9], [14, 2, 0.75]],
      [[0, 6, 0.95], [6, 10, 0.9]],
      [[0, 4, 0.95], [4, 4, 0.8], [8, 4, 0.9], [12, 2, 0.75], [14, 2, 0.8]],
    ],
  },
  registers: {
    bass: { lowest: 28, below: 2, above: 12, longest: 4 }, // root between E1 and D♯2
    hook: { lowest: 59, below: 5, above: 12, longest: 8 }, // root between B3 and A♯4
  },
  rows: [["kick", "Kick"], ["snare", "Snare"], ["closed", "Hat"], ["open", "Open hat"], ["tom", "Toms"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // The rock beat: kick on 1 and 3, the snare on 2 and 4, eighths on the hat.
    // Magenta's other kicks stay where they fall on an eighth, off the snare.
    for (const step of KICKS) add(step, "kick", 1, source(["kick"], step));
    for (const h of of("kick")) {
      if (KICKS.includes(h.step)) continue;
      if (h.step % 2 || BACKBEATS.includes(h.step)) drop(h.step, "kick");
      else add(h.step, "kick", 0.8, "magenta");
    }
    for (const step of BACKBEATS) add(step, "snare", 1, source(["snare"], step));
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "snare", 0.3, "magenta");
    // Magenta's open hats on the eighths; closed eighths everywhere else
    const opens = of("open").filter((h) => h.step % 2 === 0).map((h) => h.step);
    for (const h of of("open")) if (h.step % 2) drop(h.step, "open");
    for (const step of opens) add(step, "open", 0.55, "magenta");
    for (const step of EIGHTHS) if (!opens.includes(step)) add(step, "closed", step % 4 ? 0.55 : 0.75, source(["closed"], step));
    for (const h of of("closed")) if (h.step % 2) drop(h.step, "closed");
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.6, "magenta", { pitch: TOM_PITCH[h.kind] });
    for (const h of of("ride", "crash")) drop(h.step, "ride");
  },
  lines: {
    bass: (notes) => notes.map((n) => ({ ...n, velocity: n.step % 4 === 0 ? 0.9 : 0.75 })),
    hook: (notes) => notes.map((n) => ({ ...n, velocity: 0.8 })),
  },
  scores: {
    // Kicks on 1, snares near 2 and 4, steady hats, a tom or two
    drums: (hits) =>
      2 * count(hits, ["kick"], [0, 16]) + 2 * count(hits, ["snare"], BACKBEATS) +
      Math.min(count(hits, ["closed", "open"]), 10) + Math.min(2, count(hits, ["tomLow", "tomMid", "tomHigh"])),
    bass: 8,
    hook: 7,
  },
  fills: ["toms", "snare", "bigToms", "toms"],

  // About 3½ to 4 minutes at 124
  form(r) {
    const longSolo = r.chance(0.4);
    return [
      { name: "Intro", type: "intro", bars: 8 },
      { name: "Verse", type: "verse", bars: 16, n: 1 },
      { name: "Chorus", type: "chorus", bars: 16 },
      { name: "Verse 2", type: "verse", bars: 16, n: 2 },
      { name: "Chorus", type: "chorus", bars: 16 },
      { name: "Solo", type: "bridge", bars: longSolo ? 24 : 16 },
      { name: "Chorus", type: "chorus", bars: 16, last: true },
      { name: "Outro", type: "outro", bars: 8 },
    ];
  },
  arrange: songForm({
    intro: { drums: [[0, "kick"], [0, "closed"], [4, "snare"], [4, "open"]], tone: [0.55, 1], chords: 0.8, bass: { from: 4, mode: "eighths" } },
    kit: { kick: 1, snare: 1, closed: 1, open: 1, tom: 1 },
    verse: { hook: 0.6, hookFrom: 8, chords: 0.6, bass: "follow" },
    chorus: { bass: "eighths", chords: 0.9, impact: true, octave: 0.35 },
    bridge: { drums: { kick: 1, snare: 1, closed: 1, open: 1, tom: 1 }, tone: [0.8, 1], bass: "eighths" },
    outro: { drums: [["kick", 0.6], ["closed", 1], ["snare", 0.5]] },
    lastFill: "bigToms", // into every new section
  }),

  sound: {
    master: { trim: 0.68 }, // a loud style: a little less overall
    room: { size: 0.6, dampening: 3000, level: 0.2 },
    echo: { time: "8n.", feedback: 0.25 },
    // A drum kit, and a recorded open hat, rim, ride and clap
    kit: {
      samples: "acoustic-kit", kick: -6, snare: -6, closed: -22, tom: -12, room: 0.35,
      recorded: { open: -29.5, rim: -16, ride: -38, clap: -17 },
    },
    impact: { recorded: "crash", volume: -22, lowpass: 9000, room: 0.3 }, // a crash into the choruses
    bass: { samples: "bass", volume: -4, range: [250, 2500], duck: 0.7 },
    hook: { samples: "guitar", volume: -12, drive: 0.45, cabinet: 4000, range: [1200, 4500], echo: 0.5, room: 0.35 },
    chords: { samples: "guitar", label: "Guitars", volume: -16, drive: 0.75, cabinet: 3800, double: true, range: [1500, 5000], room: 0.15 },
  },
};
