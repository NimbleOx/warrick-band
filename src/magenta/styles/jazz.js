// Jazz: a swing tune at 118-140 bpm. A saxophone plays Magenta's melody as the
// head, the rules write a walking bass on an upright and comp the chords on the
// piano, and the drummer keeps time on the ride. The solo is Magenta's morph
// from theme A to theme B.
import { songForm } from "../arrange.js";
import { BACKBEATS, TOM_PITCH, count } from "../rules.js";

// The ride's pattern: every beat, and the swung "and" of 2 and 4
const RIDE = [0, 4, 6, 8, 12, 14].flatMap((s) => [s, s + 16]);

export default {
  id: "jazz",
  name: "Jazz",
  blurb: "Swung eighths, a walking upright bass, piano comping, a saxophone on the melody and the ride cymbal keeping time.",
  tempo: [118, 140],
  swing: 0.5, // a triplet feel
  swingOn: "8n", // on the eighth notes
  humanize: 0.12,
  // A drummer's timing (all of GrooVAE's) and dynamics (60% of its accents)
  groove: { timing: 1, dynamics: 0.6 },
  scales: ["major", "major", "dorian", "minor"],
  words: [
    ["Blue", "Late", "Autumn", "Smoky", "Velvet", "Lonely", "Midnight", "Sweet", "Little", "Easy",
      "Harlem", "Moonlit", "Quiet", "Crescent", "Indigo", "Gentle", "Uptown", "Old", "Bright", "Last"],
    ["Serenade", "Waltz", "Ballad", "Avenue", "Hours", "Lament", "Groove", "Rendezvous", "Strut", "Reverie",
      "Steps", "Promenade", "Corner", "Blues", "Dream", "Shuffle", "Lounge", "Affair", "Sketch", "Interlude"],
  ],
  // Turnarounds: in major, [1, 4, 0, 0] is ii - V - I, and [0, 5, 1, 4] is I - vi - ii - V
  progressions: [[1, 4, 0, 0], [0, 5, 1, 4], [2, 5, 1, 4], [0, 3, 1, 4], [1, 4, 0, 5]],
  // Rootless voicings on the piano (third, fifth, seventh, ninth: the bass has
  // the root), comped in a swing rhythm every bar
  chords: {
    voicing: [2, 4, 6, 8],
    lowest: 52,
    bars: 2,
    play: "comp",
    rhythms: [
      [[0, 3, 0.65], [6, 2, 0.55]], // the Charleston
      [[2, 2, 0.55], [10, 3, 0.6]],
      [[0, 2, 0.6], [6, 2, 0.5], [12, 2, 0.5]],
      [[6, 4, 0.6], [14, 2, 0.5]],
    ],
  },
  registers: {
    bass: { lowest: 31, below: 5, above: 14, longest: 4 }, // root between G1 and F♯2
    hook: { lowest: 58, below: 5, above: 12, longest: 6 }, // root between B♭3 and A4
  },
  rows: [["ride", "Ride"], ["closed", "Hi-hat"], ["snare", "Snare"], ["kick", "Kick"], ["tom", "Toms"]],
  backbeat: "snare",

  drums({ add, drop, of, source }) {
    // The ride keeps time; the hi-hat closes with the foot on 2 and 4
    for (const step of RIDE) add(step, "ride", step % 4 ? 0.55 : 0.8, source(["ride"], step));
    for (const step of BACKBEATS) add(step, "closed", 0.6, "rule");
    // Magenta's kicks, feathered, and its snares, comping, on the eighths
    for (const h of of("kick")) h.step % 2 ? drop(h.step, "kick") : add(h.step, "kick", 0.4, "magenta");
    for (const h of of("snare")) h.step % 2 ? drop(h.step, "snare") : add(h.step, "snare", 0.32, "magenta");
    for (const h of of("tomLow", "tomMid", "tomHigh")) add(h.step, "tom", 0.35, "magenta", { pitch: TOM_PITCH[h.kind] });
    // Its own hats and cymbals give way to the ride
    for (const h of of("closed", "open")) if (!BACKBEATS.includes(h.step)) drop(h.step, h.kind);
    for (const h of of("ride", "crash")) if (!RIDE.includes(h.step)) drop(h.step, "ride");
  },
  lines: {
    // Swing eighths: a note on a 16th moves back onto the eighth before it, or
    // goes, if a note already starts there (a line plays one note at a time)
    hook: (notes, { dropped }) => {
      const starts = new Set(notes.filter((n) => n.step % 2 === 0).map((n) => n.step));
      return notes.flatMap((n) => {
        if (n.step % 2 === 0) return [n];
        if (starts.has(n.step - 1)) {
          dropped.push({ step: n.step, length: n.length, pitch: n.pitch });
          return [];
        }
        return [{ ...n, step: n.step - 1, length: n.length + 1, source: "rule" }];
      }).map((n) => ({ ...n, velocity: n.step % 4 ? 0.7 : 0.8 }));
    },
  },
  scores: {
    // Some snare and kick for comping, not too busy
    drums: (hits) =>
      Math.min(count(hits, ["snare"]), 6) + Math.min(count(hits, ["kick"]), 4) +
      Math.min(count(hits, ["closed", "ride"]), 8) - Math.max(0, hits.length - 24) / 2,
    bass: 8,
    hook: 7,
  },
  fills: ["space", "snare", "space", "space"],

  // A head, a solo, and the head again: about 3 to 4 minutes at 130
  form(r) {
    const solo = r.chance(0.5) ? 32 : 16;
    return [
      { name: "Intro", type: "intro", bars: 8 },
      { name: "Head", type: "verse", bars: 16, n: 1 },
      { name: "Bridge", type: "chorus", bars: 8 },
      { name: "Head", type: "verse", bars: 8, n: 2 },
      { name: "Solo", type: "bridge", bars: solo, harmony: "main" }, // over the head's changes
      { name: "Head", type: "verse", bars: 16, n: 3 },
      { name: "Bridge", type: "chorus", bars: 8, last: true },
      { name: "Outro", type: "outro", bars: 8 },
    ];
  },
  arrange: songForm({
    intro: { drums: [[0, "ride"], [0, "closed"], [4, "kick"], [4, "snare"]], tone: [0.8, 1], chords: 0.8, bass: { from: 0, mode: "walk" } },
    kit: { ride: 1, closed: 1, snare: 1, kick: 1, tom: 1 },
    verse: { hook: 0.85, hookFrom: 0, chords: 0.7, bass: "walk" },
    chorus: { bass: "walk", chords: 0.8, impact: false, octave: 0 },
    bridge: { drums: { ride: 1, closed: 1, snare: 1, kick: 1, tom: 1 }, tone: [0.85, 1], bass: "walk" },
    outro: { drums: [["ride", 0.7], ["closed", 1], ["kick", 0.5]] },
  }),

  sound: {
    master: { trim: 1 }, // a quiet, open style: a little more overall
    room: { size: 0.7, dampening: 2600, level: 0.22 },
    echo: { time: "4n", feedback: 0.15 },
    // A drum kit, and a recorded ride (the drummer keeps time on it), open hat, rim and clap
    kit: {
      samples: "acoustic-kit", kick: -14, snare: -10, closed: -22, tom: -16, room: 0.4,
      recorded: { ride: -19, open: -32, rim: -16, clap: -17 },
    },
    bass: { samples: "contrabass-pizz", volume: -2, range: [220, 2000], duck: 0.9 },
    hook: { samples: "sax", volume: -9, range: [900, 4200], echo: 0.15, room: 0.4 },
    chords: { samples: "piano", label: "Piano", volume: -6, range: [700, 4000], room: 0.35, strum: 0.012 },
  },
};
