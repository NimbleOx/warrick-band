// Synthwave: an eighties drive at 100-118 bpm, a big gated snare, an eighth-note
// bass pulsing on the chord roots, lush chorused pads and a vibrato saw lead.
import { songForm } from "../arrange.js";
import { BACKBEATS, EIGHTHS, TOM_PITCH, count } from "../rules.js";

export default {
  id: "synthwave",
  name: "Synthwave",
  blurb: "An eighties night drive: a big gated snare, an eighth-note bass pulse, lush chorused pads and a vibrato saw lead.",
  tempo: [100, 118],
  swing: 0,
  scales: ["minor", "minor", "dorian", "major"],
  words: [
    ["Neon", "Chrome", "Midnight", "Electric", "Sunset", "Laser", "Pacific", "Turbo", "Crimson", "Starlight",
      "Magnetic", "Violet", "Endless", "Analog", "Cyber", "Lost", "Velvet", "Arcade", "Palm", "Future"],
    ["Highway", "Drive", "Boulevard", "Skyline", "Coast", "Horizon", "Dreams", "Runner", "Heart", "Nights",
      "Overdrive", "Paradise", "Cruise", "Motel", "Memories", "City", "Pursuit", "Tapes", "Rain", "Romance"],
  ],
  // In minor, [0, 5, 2, 6] is i - VI - III - VII
  progressions: [[0, 5, 2, 6], [0, 5, 3, 4], [0, 6, 5, 6], [5, 3, 0, 4], [0, 3, 5, 6]],
  // Triads with the root doubled an octave up, held for two bars
  chords: { voicing: [0, 2, 4, 7], lowest: 55, bars: 2, play: "pad" },
  registers: {
    bass: { lowest: 33, below: 3, above: 12, longest: 2 }, // root between A1 and G♯2
    hook: { lowest: 62, below: 7, above: 12, longest: 4 }, // root between D4 and C♯5
  },
  rows: [["kick", "Kick"], ["snare", "Snare"], ["closed", "Hat"], ["open", "Open hat"], ["tom", "Toms"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // Kicks on 1 and 3, and Magenta's kicks on other eighths (not on the snare)
    for (const step of [0, 8, 16, 24]) add(step, "kick", 1, source(["kick"], step));
    for (const h of of("kick")) {
      if (h.step % 2 || BACKBEATS.includes(h.step)) drop(h.step, "kick");
      else add(h.step, "kick", 0.8, "magenta");
    }
    // The big snare on 2 and 4; Magenta's other snares go
    for (const step of BACKBEATS) add(step, "snare", 1, source(["snare"], step));
    for (const h of of("snare")) if (!BACKBEATS.includes(h.step)) drop(h.step, "snare");
    // Straight eighths on the hat, Magenta's sixteenths softly between
    for (const step of EIGHTHS) add(step, "closed", step % 4 ? 0.45 : 0.6, source(["closed"], step));
    for (const h of of("closed")) if (h.step % 2) add(h.step, "closed", 0.25, "magenta");
    for (const h of of("open")) add(h.step, "open", 0.45, "magenta");
    // Toms as written: they're half the fun
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.7, "magenta", { pitch: TOM_PITCH[h.kind] });
    for (const h of of("ride", "crash")) drop(h.step, "ride");
  },
  scores: {
    drums: (hits) =>
      2 * count(hits, ["kick"], [0, 8, 16, 24]) + 2 * count(hits, ["snare"], BACKBEATS) +
      Math.min(count(hits, ["closed"]), 16) / 2 + Math.min(4, count(hits, ["tomLow", "tomMid", "tomHigh"])),
    bass: 8,
    hook: 8,
  },
  fills: ["toms", "snare", "toms"],

  // About 4 to 4½ minutes at 108
  form(r) {
    const bridge = r.chance(0.5) ? 16 : 8;
    return [
      { name: "Intro", type: "intro", bars: 8 },
      { name: "Verse", type: "verse", bars: 16, n: 1 },
      { name: "Chorus", type: "chorus", bars: 16 },
      { name: "Verse 2", type: "verse", bars: 16, n: 2 },
      { name: "Chorus", type: "chorus", bars: 16 },
      { name: "Bridge", type: "bridge", bars: bridge },
      { name: "Chorus", type: "chorus", bars: 16, last: true },
      { name: "Outro", type: "outro", bars: 8 },
    ];
  },
  arrange: songForm({
    intro: { drums: [[4, "kick"], [4, "closed"]], tone: [0.25, 0.7], chords: 0.85, bass: { from: 0, mode: "pulse" } },
    drumTone: 1,
    verse: { hook: 0.75, hookFrom: 4, chords: 0.65, bass: "follow" },
    chorus: { bass: "pulse", chords: 0.95, impact: true, octave: 0.45 },
    bridge: { drums: { kick: 1, tom: 1, closed: 0.6 } },
    outro: { drums: [["kick", 0.6], ["closed", 1], ["snare", 0]] },
    lastFill: "bigToms", // a big tom fill into every new section
  }),

  sound: {
    room: { size: 0.85, dampening: 2600, level: 0.26 },
    echo: { time: "8n.", feedback: 0.4 },
    // The LinnDrum, its snare through the gated reverb, and a recorded rim, clap and ride
    kit: {
      samples: "linn-kit", kick: -8.5, snare: -14.5, closed: -27, open: -26, tom: -5, room: 0.6, closedLength: 0.06,
      lowpass: { closed: 7000, open: 7000 }, gate: true,
      recorded: { rim: -16, clap: -17, ride: -38 },
    },
    bass: { type: "pulse", range: [200, 2200] },
    hook: { type: "lead", volume: -13, range: [500, 2800], echo: 0.9, room: 0.35 },
    chords: { type: "lush", volume: -23, range: [400, 3200], room: 0.7 },
  },
};
