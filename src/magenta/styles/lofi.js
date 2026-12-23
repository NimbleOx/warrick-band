// Lo-fi hip-hop: a lazy, swung boom-bap at 78-90 bpm, dusty piano chords (real
// piano samples) changing every bar, a soft bass that follows them, and a
// vibraphone melody.
import { songForm } from "../arrange.js";
import { BACKBEATS, EIGHTHS, count } from "../rules.js";

export default {
  id: "lofi",
  name: "Lo-fi Hip-hop",
  blurb: "A lazy, swung boom-bap, dusty piano chords that change every bar, a soft bass and a vibraphone melody.",
  tempo: [78, 90],
  swing: 0.55,
  humanize: 0.15,
  // A drummer's timing (all of GrooVAE's) and dynamics (60% of its accents)
  groove: { timing: 1, dynamics: 0.6 },
  scales: ["major", "dorian", "minor", "major"],
  words: [
    ["Rainy", "Paper", "Sleepy", "Window", "Coffee", "Faded", "Polaroid", "Cloudy", "Quiet", "Tuesday",
      "Lazy", "Late", "Warm", "Borrowed", "Little", "Dusty", "Pastel", "Corner", "Morning", "Cozy"],
    ["Tapes", "Afternoon", "Notebook", "Daydream", "Streetlights", "Steam", "Pages", "Bedroom", "Bus Stop", "Rooftops",
      "Letters", "Puddles", "Sweater", "Static", "Laundromat", "Leaves", "Cassette", "Balcony", "Thoughts", "Slippers"],
  ],
  // Jazz-flavoured turnarounds: in major, [1, 4, 0, 5] is ii - V - I - vi
  progressions: [[1, 4, 0, 5], [3, 2, 1, 0], [0, 5, 1, 4], [3, 4, 2, 5], [5, 3, 0, 4]],
  // Ninth chords on the piano, a new one every bar, played on 1 and pushed
  chords: {
    voicing: [0, 2, 4, 6, 8],
    lowest: 53,
    bars: 1,
    play: "comp",
    rhythms: [
      [[0, 16, 0.6]],
      [[0, 10, 0.6], [10, 6, 0.45]],
      [[0, 6, 0.6], [6, 10, 0.5]],
      [[0, 14, 0.6], [14, 2, 0.4]],
    ],
  },
  registers: {
    bass: { lowest: 33, below: 5, above: 12, longest: 4 }, // root between A1 and G♯2
    hook: { lowest: 62, below: 7, above: 12, longest: 6 }, // root between D4 and C♯5
  },
  rows: [["kick", "Kick"], ["snare", "Snare"], ["rim", "Rim"], ["closed", "Hat"], ["open", "Open hat"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // Boom-bap: a kick on 1, Magenta's other kicks as it wrote them (unless
    // they'd land on the snare), and the snare on 2 and 4
    for (const step of [0, 16]) add(step, "kick", 0.95, source(["kick"], step));
    for (const h of of("kick")) {
      if (BACKBEATS.includes(h.step)) drop(h.step, "kick");
      else add(h.step, "kick", h.step % 4 ? 0.7 : 0.9, "magenta");
    }
    for (const step of BACKBEATS) add(step, "snare", 0.85, source(["snare"], step));
    // Magenta's other snares: soft rim clicks
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "rim", 0.4, "magenta");
    // Hats as written, the off-beats softer; eighths if there are hardly any
    const hats = of("closed");
    for (const h of hats) add(h.step, "closed", h.step % 4 ? 0.4 : 0.55, "magenta");
    if (hats.length < 6) for (const step of EIGHTHS) add(step, "closed", step % 4 ? 0.35 : 0.5, "rule");
    for (const h of of("open")) add(h.step, "open", 0.4, "magenta");
    for (const h of of("tomLow", "tomMid", "tomHigh", "ride", "crash")) drop(h.step, h.kind.startsWith("tom") ? "tom" : "ride");
  },
  lines: {
    bass: (notes) => notes.map((n) => ({ ...n, velocity: n.step % 4 === 0 ? 0.85 : 0.7 })),
    hook: (notes) => notes.map((n) => ({ ...n, velocity: 0.7 })),
  },
  scores: {
    // A kick on 1, snares near 2 and 4, steady hats, not too busy
    drums: (hits) =>
      2 * count(hits, ["kick"], [0, 16]) + 2 * count(hits, ["snare"], BACKBEATS) +
      Math.min(count(hits, ["closed"]), 12) - Math.max(0, hits.length - 30) / 2,
    bass: 7,
    hook: 7,
  },
  fills: ["space", "space", "snare"],

  // About 4 to 5 minutes at 84
  form(r) {
    const long = r.chance(0.5);
    return [
      { name: "Intro", type: "intro", bars: 8 },
      { name: "Verse", type: "verse", bars: 16, n: 1 },
      { name: "Chorus", type: "chorus", bars: long ? 16 : 8 },
      { name: "Verse 2", type: "verse", bars: 16, n: 2 },
      { name: "Chorus", type: "chorus", bars: long ? 16 : 8 },
      { name: "Bridge", type: "bridge", bars: 8 },
      { name: "Chorus", type: "chorus", bars: 16, last: true },
      { name: "Outro", type: "outro", bars: 8 },
    ];
  },
  arrange: songForm({
    intro: { drums: [[4, "closed"], [4, "rim"]], tone: [0.3, 0.6], chords: 0.85 },
    drumTone: 0.75,
    verse: { hook: 0.65, hookFrom: 8, chords: 0.75, bass: "follow" },
    chorus: { bass: "follow", chords: 0.85, impact: false, octave: 0 },
    bridge: { drums: { closed: 0.7, rim: 1, open: 0.5 } },
    outro: { drums: [["closed", 0.6], ["rim", 0.5], ["kick", 0]] },
  }),

  sound: {
    room: { size: 0.6, dampening: 2000, level: 0.2 },
    echo: { time: "8n.", feedback: 0.3 },
    master: { lowpass: 7500 }, // a little tape darkness over everything
    // The Korg KPR-77, its hats darkened like the rest, and a recorded rim, toms,
    // ride and clap
    kit: {
      samples: "kpr77-kit", kick: -8, snare: -11.5, closed: -36, open: -34, closedLength: 0.06,
      highpass: { closed: 300, open: 300 }, lowpass: { closed: 5500, open: 5500 },
      recorded: { rim: -17, tom: -10, ride: -36.5, clap: -17 },
    },
    bass: { samples: "contrabass-pizz", volume: 0, range: [180, 1200], duck: 0.75 }, // a plucked upright
    hook: { samples: "vibraphone", volume: -8, range: [700, 3200], echo: 0.6, room: 0.45 },
    chords: { samples: "piano", label: "Piano", volume: -1, range: [600, 4000], room: 0.35, strum: 0.018 },
  },
};
