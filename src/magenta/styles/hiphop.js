// Hip-hop: a hard boom-bap at 86-96 bpm on drums cut from a breakbeat, trumpet
// stabs, a dark piano melody and an electric bass that follows the chords.
// Harder, darker and less swung than lo-fi.
import { songForm } from "../arrange.js";
import { BACKBEATS, EIGHTHS, count } from "../rules.js";

export default {
  id: "hiphop",
  name: "Hip-hop",
  blurb: "A hard boom-bap on drums cut from a breakbeat, trumpet stabs, a dark piano melody and a bass that follows the chords.",
  tempo: [86, 96],
  swing: 0.3,
  humanize: 0.1,
  // A drummer's timing (all of GrooVAE's) and dynamics (60% of its accents)
  groove: { timing: 1, dynamics: 0.6 },
  scales: ["minor", "minor", "dorian", "phrygian"],
  words: [
    ["Concrete", "Golden", "Midnight", "Uptown", "Cold", "Brick", "Smoke", "Iron", "Late", "Crooked",
      "Heavy", "Royal", "Velvet", "Hard", "Corner", "Basement", "Dusty", "Street", "Silver", "Low"],
    ["Rhymes", "Kingdom", "Chronicles", "Fables", "Ciphers", "Blocks", "Crowns", "Testament", "Hustle", "Theory",
      "Avenue", "Gospel", "Seasons", "Verses", "Tapes", "Skyline", "Science", "Legends", "Breaks", "Sessions"],
  ],
  // Minor loops: in minor, [0, 5, 0, 6] is i - VI - i - VII
  progressions: [[0, 0, 5, 4], [0, 5, 0, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 0, 3, 3]],
  // Triads on trumpets, as short stabs, in a rhythm every bar
  chords: {
    voicing: [0, 2, 4],
    lowest: 57,
    bars: 2,
    play: "comp",
    rhythms: [
      [[0, 2, 0.9], [3, 1, 0.65]],
      [[0, 1, 0.9], [6, 2, 0.8]],
      [[0, 2, 0.9], [10, 2, 0.75]],
      [[0, 1, 0.9], [2, 1, 0.6], [8, 2, 0.8]],
    ],
  },
  registers: {
    bass: { lowest: 28, below: 2, above: 12, longest: 6 }, // root between E1 and D♯2
    hook: { lowest: 60, below: 5, above: 12, longest: 6 }, // root between C4 and B4
  },
  rows: [["kick", "Kick"], ["snare", "Snare"], ["closed", "Hat"], ["open", "Open hat"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // Boom-bap: the kick on 1, Magenta's other kicks as it wrote them (off the
    // snare), and a hard snare on 2 and 4; its other snares are ghost notes
    for (const step of [0, 16]) add(step, "kick", 1, source(["kick"], step));
    for (const h of of("kick")) {
      if (BACKBEATS.includes(h.step)) drop(h.step, "kick");
      else add(h.step, "kick", h.step % 4 ? 0.75 : 0.9, "magenta");
    }
    for (const step of BACKBEATS) add(step, "snare", 1, source(["snare"], step));
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "snare", 0.25, "magenta");
    // Hats as written, the off-beats softer; eighths if there are hardly any
    const hats = of("closed");
    for (const h of hats) add(h.step, "closed", h.step % 4 ? 0.45 : 0.65, "magenta");
    if (hats.length < 6) for (const step of EIGHTHS) add(step, "closed", step % 4 ? 0.45 : 0.6, "rule");
    for (const h of of("open")) add(h.step, "open", 0.4, "magenta");
    for (const h of of("tomLow", "tomMid", "tomHigh", "ride", "crash")) drop(h.step, h.kind.startsWith("tom") ? "tom" : "ride");
  },
  lines: {
    bass: (notes) => notes.map((n) => ({ ...n, velocity: n.step % 4 === 0 ? 0.9 : 0.75 })),
    hook: (notes) => notes.map((n) => ({ ...n, velocity: 0.75 })),
  },
  scores: {
    // A kick on 1, snares near 2 and 4, steady hats, room to breathe
    drums: (hits) =>
      2 * count(hits, ["kick"], [0, 16]) + 2 * count(hits, ["snare"], BACKBEATS) +
      Math.min(count(hits, ["closed"]), 12) - Math.max(0, hits.length - 30) / 2,
    bass: 7,
    hook: 6,
  },
  fills: ["space", "snare", "space", "space"],

  // About 4 to 4½ minutes at 90: three verses
  form() {
    return [
      { name: "Intro", type: "intro", bars: 8 },
      { name: "Verse", type: "verse", bars: 16, n: 1 },
      { name: "Chorus", type: "chorus", bars: 8 },
      { name: "Verse 2", type: "verse", bars: 16, n: 2 },
      { name: "Chorus", type: "chorus", bars: 8 },
      { name: "Bridge", type: "bridge", bars: 8 },
      { name: "Verse 3", type: "verse", bars: 16, n: 3 },
      { name: "Chorus", type: "chorus", bars: 8, last: true },
      { name: "Outro", type: "outro", bars: 8 },
    ];
  },
  arrange: songForm({
    intro: { drums: [[0, "kick"], [0, "closed"]], tone: [0.4, 0.8], chords: 0.7, bass: { from: 4, mode: "follow" } },
    verse: { hook: 0.55, hookFrom: 8, chords: 0.45, bass: "follow" },
    chorus: { bass: "follow", chords: 0.72, impact: false, octave: 0 },
    bridge: { drums: { kick: 1, closed: 0.8, open: 0.5 } },
    outro: { drums: [["closed", 0.8], ["kick", 0.5], ["snare", 0]] },
  }),

  sound: {
    room: { size: 0.5, dampening: 2400, level: 0.18 },
    echo: { time: "8n.", feedback: 0.3 },
    master: { lowpass: 9000, trim: 0.74 }, // room for GrooVAE's accents
    // Drums cut from a breakbeat, and a recorded open hat, rim, toms, ride and clap
    kit: {
      samples: "break-kit", kick: -5, snare: -7, closed: -18, room: 0.2,
      recorded: { open: -31.5, rim: -18, tom: -10, ride: -37, clap: -17 },
    },
    bass: { samples: "bass", volume: -2, range: [200, 2000], duck: 0.7 },
    hook: { samples: "piano", volume: 3, range: [600, 4000], echo: 0.5, room: 0.35 },
    chords: { samples: "trumpet", label: "Horns", volume: -13, range: [800, 4000], room: 0.3 },
  },
};
