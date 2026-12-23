// Drum & bass: breakbeats at 170-176 bpm (Magenta's drum patterns, with the
// kick and snare of a two-step under them), a deep reese bass, bells, and wide pads.
import { club } from "../arrange.js";
import { BACKBEATS, EIGHTHS, TOM_PITCH, count } from "../rules.js";

const KICKS = [0, 10, 16, 26]; // the two-step: 1 and the "and" of 3, in each bar

export default {
  id: "dnb",
  name: "Drum & Bass",
  blurb: "Breakbeats at 174 over a two-step kick and snare, a deep reese bass, bells in the echo and wide pads.",
  tempo: [170, 176],
  swing: 0,
  humanize: 0.06,
  scales: ["minor", "minor", "dorian", "phrygian"],
  words: [
    ["Liquid", "Shadow", "Northern", "Broken", "Hidden", "Rapid", "Electric", "Lunar", "Deep", "Falling",
      "Parallel", "Arctic", "Velocity", "Spiral", "Endless", "Restless", "Crystal", "Dark", "Silent", "Vapour"],
    ["Pressure", "Horizon", "Rain", "Science", "Dimension", "Tides", "Frequency", "Lights", "Chase", "Station",
      "Escape", "Theory", "Network", "Skyline", "Rush", "Memory", "Gravity", "Run", "Flight", "Echo"],
  ],
  progressions: [[0, 5, 3, 4], [0, 5, 2, 6], [0, 3, 5, 6], [0, 6, 5, 3], [0, 0, 5, 5]],
  chords: { voicing: [0, 2, 4, 6, 8], lowest: 52, bars: 2, play: "pad" },
  registers: {
    bass: { lowest: 28, below: 3, above: 12, longest: 8 }, // root between E1 and D♯2
    hook: { lowest: 67, below: 5, above: 12, longest: 6 }, // root between G4 and F♯5
  },
  rows: [["kick", "Kick"], ["snare", "Snare"], ["closed", "Hat"], ["open", "Open hat"], ["ride", "Ride"], ["tom", "Toms"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // The two-step under the break: kicks on 1 and the "and" of 3, snares on
    // 2 and 4. Magenta's other kicks stay for the broken feel, unless they'd
    // crowd a snare.
    for (const step of KICKS) add(step, "kick", 1, source(["kick"], step));
    for (const step of BACKBEATS) add(step, "snare", 1, source(["snare"], step));
    for (const h of of("kick")) {
      if (KICKS.includes(h.step)) continue;
      if (BACKBEATS.some((s) => Math.abs(s - h.step) <= 1)) drop(h.step, "kick");
      else add(h.step, "kick", 0.75, "magenta");
    }
    // Magenta's other snares: ghost notes
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "snare", 0.3, "magenta");
    // The break's hats and ride as written; eighths if there are hardly any
    const hats = of("closed");
    for (const h of hats) add(h.step, "closed", h.step % 2 ? 0.35 : 0.55, "magenta");
    if (hats.length < 6) for (const step of EIGHTHS) add(step, "closed", step % 4 ? 0.4 : 0.55, "rule");
    for (const h of of("open")) add(h.step, "open", 0.5, "magenta");
    for (const h of of("ride", "crash")) {
      if (h.kind === "ride" || h.step === 0) add(h.step, "ride", 0.5, "magenta");
      else drop(h.step, "ride");
    }
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.5, "magenta", { pitch: TOM_PITCH[h.kind] });
  },
  lines: {
    // Long, rolling bass notes, a little stronger on the downbeats
    bass: (notes) => notes.map((n) => ({ ...n, velocity: n.step % 8 === 0 ? 0.9 : 0.8 })),
  },
  scores: {
    // A busy break: plenty of hats, some syncopated kicks, snares near 2 and 4
    drums: (hits) =>
      Math.min(count(hits, ["closed", "ride"]), 14) + count(hits, ["kick"], [0, 16]) * 2 +
      count(hits, ["snare"], BACKBEATS) * 2 + Math.min(3, count(hits, ["kick"]) - count(hits, ["kick"], [0, 16])),
    bass: 6,
    hook: 7,
  },
  fills: ["snare", "toms", "space", "snare"],

  // About 4 to 4¾ minutes at 174
  form(r) {
    const final = r.chance(0.5);
    return [
      { name: "Intro", type: "intro", bars: 32 },
      { name: "Build", type: "build", bars: 8, into: "A" },
      { name: "Drop", type: "drop", bars: 32, theme: "A" },
      { name: "Breakdown", type: "breakdown", bars: r.chance(0.5) ? 16 : 32 },
      { name: "Build", type: "build", bars: 8, into: "B" },
      { name: "Drop 2", type: "drop", bars: 32, theme: "B", peak: true },
      ...(final ? [{ name: "Break", type: "break", bars: 8 }, { name: "Final", type: "drop", bars: 16, theme: "AB", peak: true }] : []),
      { name: "Outro", type: "outro", bars: 32 },
    ];
  },
  arrange: club({
    // The whole break, filtered, over the pads, opening up; the toms join later
    intro: [[0, "kick"], [0, "snare"], [0, "closed"], [0, "ride"], [0, "open"], [16, "tom"]],
    introTone: [0.35, 0.85],
    introChords: { from: 0, level: 0.65 },
    introHook: { from: 16, level: 0.5 },
    bass: "line",
    chords: { groove: 0.5, drop: 0.35, peak: 0.5 },
    chordTone: 0.5,
    outroChords: 0.6,
  }),

  sound: {
    room: { size: 0.82, dampening: 2600, level: 0.24 },
    echo: { time: "4n", feedback: 0.35 },
    // Drums cut from a breakbeat (the hats and snare high-passed to clear the
    // kick's bleed), and a recorded ride, rim and clap
    kit: {
      samples: "break8-kit", kick: -6, snare: -10, closed: -29, open: -25, tom: -12, room: 0.3, closedLength: 0.08,
      highpass: { closed: 400, open: 400, snare: 120 }, lowpass: { closed: 8000, open: 8000 },
      recorded: { ride: -33.5, rim: -16, clap: -17 },
    },
    bass: { type: "reese", volume: -1, range: [150, 1600] },
    hook: { type: "bell", volume: -6, range: [800, 3800], echo: 1.2, room: 0.5 },
    chords: { type: "pad", volume: -25, range: [300, 2400], room: 0.9 },
  },
};
