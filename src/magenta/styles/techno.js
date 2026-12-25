// Techno: four on the floor at 124-132 bpm, a rolling off-beat bass, a short
// saw hook through an echo, and dark pads at the peak.
import { club } from "../arrange.js";
import { STEPS } from "../models.js";
import { BACKBEATS, BEATS, OFFBEATS, TOM_PITCH, count, offbeatBass } from "../rules.js";

export default {
  id: "techno",
  name: "Techno",
  blurb: "Four on the floor, a rolling off-beat bass and a short saw hook through an echo; dark pads at the peak.",
  tempo: [124, 132],
  swing: 0,
  scales: ["minor", "minor", "phrygian", "dorian"],
  words: [
    ["Cobalt", "Sodium", "Hollow", "Static", "Iron", "Neon", "Concrete", "Mercury", "Phantom", "Carbon",
      "Magnetic", "Distant", "Silver", "Low", "Glass", "Basalt", "Infrared", "Quiet", "Night", "Copper"],
    ["Engine", "Corridor", "Pulse", "Circuit", "Tunnel", "Current", "Relay", "Furnace", "Signal", "Orbit",
      "Switchyard", "Turbine", "Lattice", "Cascade", "Transit", "Assembly", "Machine", "Underpass", "Reactor", "Drift"],
  ],
  // As scale degrees: in minor, [0, 5, 2, 6] is i - VI - III - VII
  progressions: [[0, 5, 2, 6], [0, 3, 5, 4], [0, 6, 5, 6], [0, 5, 3, 4], [0, 2, 6, 5]],
  chords: { voicing: [0, 2, 4, 6], lowest: 55, bars: 2, play: "pad" },
  registers: {
    bass: { lowest: 31, below: 5, above: 12, longest: 2 }, // root between G1 and F♯2
    hook: { lowest: 62, below: 7, above: 12, longest: 3 }, // root between D4 and C♯5
  },
  rows: [["kick", "Kick"], ["clap", "Clap"], ["rim", "Rim"], ["closed", "Hat"], ["open", "Open hat"], ["tom", "Toms"], ["ride", "Ride"]],
  backbeat: "clap",

  drums({ add, drop, of, source }) {
    // Four on the floor. Of Magenta's other kicks, the last one in the second bar
    // stays as a quiet skip into the next loop.
    for (const step of BEATS) add(step, "kick", 1, source(["kick"], step));
    const offKicks = of("kick").filter((h) => h.step % 4 !== 0);
    const skip = offKicks.filter((h) => h.step >= 24).at(-1);
    if (skip) add(skip.step, "kick", 0.55, "magenta");
    for (const h of offKicks) if (h !== skip) drop(h.step, "kick");
    // Claps on 2 and 4. Magenta's other snares are the drummer's ghost notes:
    // they become quiet rim shots.
    for (const step of BACKBEATS) add(step, "clap", 0.9, source(["snare"], step));
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) add(h.step, "rim", 0.55, "magenta");
    // An open hat between every beat
    for (const step of OFFBEATS) add(step, "open", 0.7, source(["open"], step));
    // Closed hats as Magenta wrote them (its open hats elsewhere close up). If it
    // wrote hardly any, the rules fill in 16ths around the open hats.
    const closed = of("closed", "open").filter((h) => h.step % 4 !== 2);
    for (const h of closed) add(h.step, "closed", h.step % 2 ? 0.45 : 0.6, "magenta");
    if (closed.length < 4) {
      for (let step = 0; step < STEPS; step++) if (step % 4 !== 2) add(step, "closed", step % 2 ? 0.4 : 0.55, "rule");
    }
    // Toms as written, a little quieter: tribal techno percussion
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.6, "magenta", { pitch: TOM_PITCH[h.kind] });
    // The ride as written; a crash on the downbeat becomes a ride, others go
    for (const h of of("ride", "crash")) {
      if (h.kind === "ride" || h.step === 0) add(h.step, "ride", 0.5, "magenta");
      else drop(h.step, "ride");
    }
  },
  lines: { bass: offbeatBass },
  scores: {
    // Plenty of hats, kicks on the beats, not too many toms
    drums: (hits) =>
      Math.min(count(hits, ["closed", "open"]), 16) + 2 * count(hits, ["kick"], BEATS) -
      Math.max(0, count(hits, ["tomLow", "tomMid", "tomHigh"]) - 4),
    bass: 10, // notes in an ideal 2-bar line
    hook: 9,
  },
  fills: ["toms", "snare", "claps", "space"],

  // About 4½ to 5½ minutes
  form(r) {
    return [
      { name: "Intro", type: "intro", bars: 16 },
      { name: "Groove", type: "groove", bars: 16 },
      ...(r.chance(0.5) ? [{ name: "Lift", type: "build", bars: 8, into: "A" }] : []),
      { name: "Drop", type: "drop", bars: 32, theme: "A" },
      { name: "Breakdown", type: "breakdown", bars: r.chance(0.5) ? 24 : 16 },
      { name: "Build", type: "build", bars: 8, into: "B" },
      { name: "Peak", type: "drop", bars: 32, theme: "B", peak: true },
      ...(r.chance(0.6)
        ? [{ name: "Break", type: "break", bars: 8 }, { name: "Final", type: "drop", bars: 16, theme: "AB", peak: true }]
        : []),
      { name: "Outro", type: "outro", bars: 16 },
    ];
  },
  arrange: club(),

  sound: {
    room: { size: 0.78, dampening: 2800, level: 0.24 },
    echo: { time: "8n.", feedback: 0.38 },
    // A techno drum machine's kick, snare, hats and toms (the hats high-passed to
    // clear a kick's bleed), and a recorded clap, rim and ride
    kit: {
      samples: "techno-kit", kick: -6, snare: -28, closed: -26, open: -24, tom: -9, room: 0.4, closedLength: 0.06,
      recorded: { clap: -17, rim: -16, ride: -34 },
      highpass: { closed: 400, open: 400 }, lowpass: { closed: 8000, open: 8000 },
    },
    bass: { type: "acid", range: [220, 2400] },
    hook: { type: "pluck", volume: -7, range: [380, 2000], echo: 1, room: 0.3 },
    chords: { type: "pad", volume: -24, range: [300, 2600], room: 0.9 },
  },
};
