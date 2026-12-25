import assert from "node:assert/strict";
import test from "node:test";
import { readParts } from "./flocks.js";
import { DRUM_SPAN, PITCH_SPAN, PULSE_SPAN, createScore } from "./score.js";

const sps = 0.125; // 120 BPM
const tracks = [
  { name: "kick", kind: "hits", notes: [0, 16, 32, 48].map((start) => ({ start, length: 0, midi: null, velocity: 1 })) },
  { name: "snare", kind: "hits", notes: [{ start: 8, length: 0, midi: null, velocity: 0.8 }] },
  { name: "hat", kind: "hits", notes: [{ start: 4, length: 0, midi: null, velocity: 0.5 }] },
  { name: "sub", kind: "notes", notes: [{ start: 16, length: 8, midi: 36, velocity: 0.9 }] },
  {
    name: "lead", kind: "notes",
    notes: [{ start: 32, length: 4, midi: 60, velocity: 0.7 }, { start: 36, length: 4, midi: 72, velocity: 0.7 }, { start: 40, length: 4, midi: 84, velocity: 0.7 }],
  },
];
const parts = readParts(tracks);
const score = createScore(parts, 4, sps, false);

test("drums swell within a few frames of the hit and die away", () => {
  // A sixteenth at this tempo is 125 ms.
  assert.ok(score.sample(0).kick < 0.4);
  assert.ok(score.sample(1).kick > 0.5);
  assert.ok(score.sample(4).kick < score.sample(1).kick);
  assert.ok(score.sample(8.8).snare > 0.5 && score.sample(7.5).snare < 0.01);
  assert.ok(score.sample(4.5).hat > 0.25 && score.sample(8).hat < 0.01);
  assert.equal(score.sample(10).kick < 0.1, true);
  // No more than a third of the way in any 16 ms.
  for (let step = 0; step < 4; step += 0.125) assert.ok(Math.abs(score.sample(step + 0.125).kick - score.sample(step).kick) < 0.35, `step ${step}`);
});

test("the bass leans on the cloud for as long as it sounds", () => {
  assert.ok(score.sample(15).bass < 0.01);
  assert.ok(score.sample(20).bass > 0.8);
  assert.ok(score.sample(40).bass < 0.05);
});

test("a part's attack, level and pitch follow its notes", () => {
  const lead = parts.findIndex((p) => p.name === "lead");
  assert.ok(score.part(lead, 32).attack > 0.65);
  assert.ok(score.part(lead, 35).attack < 0.2 && score.part(lead, 35).level > 0.6);
  // Pitch runs from the bottom of the part's own range to the top.
  assert.ok(score.part(lead, 35.5).pitch < -0.6);
  assert.ok(Math.abs(score.part(lead, 39.5).pitch) < 0.25);
  assert.ok(score.part(lead, 43.5).pitch > 0.3);
  // A strand can't leap: an octave in a sixteenth is still a climb.
  assert.ok(Math.abs(score.part(lead, 40.5).pitch - score.part(lead, 40).pitch) < 0.15);
  // The strand starts to gather before its first note and lets go after its last.
  assert.ok(score.part(lead, 2).active < 0.02);
  assert.ok(score.part(lead, 29).active > 0.05);
  assert.ok(score.part(lead, 38).active > 0.3 && score.part(lead, 38).active > score.part(lead, 29).active);
  assert.equal(score.firsts[lead], 2);
});

test("sampling is a function of position alone, so a seek matches playing up to it", () => {
  const played = createScore(parts, 4, sps, false);
  let last;
  for (let step = 0; step <= 44; step += 0.25) last = played.sample(step);
  const sought = createScore(parts, 4, sps, false);
  sought.sample(60);
  sought.sample(3);
  assert.deepEqual(sought.sample(44), last);
  assert.deepEqual(sought.part(4, 41), played.part(4, 41));
  assert.ok(score.sample(40).clock > score.sample(20).clock);
  assert.ok(score.sample(40).turn > score.sample(20).turn);
});

test("the recent past is laid along the strand: newest at the head", () => {
  const width = 32;
  const data = new Uint8Array(width * 4 * (parts.length + 1));
  const lead = parts.findIndex((p) => p.name === "lead");
  const step = 43.5; // near the end of the third note
  score.history(data, width, step);
  const row = 4 * width * (lead + 1);
  const texel = (seconds, span) => row + 4 * Math.round(seconds / span * (width - 1));
  // Pitch now is high, a second ago (two notes back) it was low.
  assert.ok(data[texel(0, PITCH_SPAN)] > 170);
  assert.ok(data[texel(1, PITCH_SPAN)] < 90);
  // The flash of this note's attack is 0.4 s down the strand by now.
  assert.ok(data[texel(0.4, PULSE_SPAN) + 1] > 100);
  assert.ok(data[texel(0, PULSE_SPAN) + 1] < 40);
  // Nothing sounded before the part's first note.
  assert.equal(data[texel(2.5, PITCH_SPAN) + 3], 0);
  // Row 0 carries the drums: the kick on step 32 swelled a second and a bit ago.
  const kickThen = data[4 * Math.round((10.7 * sps) / DRUM_SPAN * (width - 1))];
  assert.ok(kickThen > 120, `kick ${kickThen}`);
});

test("a looping song carries tails and history across the seam", () => {
  const loop = createScore(readParts([
    { name: "kick", kind: "hits", notes: [{ start: 63.5, length: 0, midi: null, velocity: 1 }] },
    { name: "pad", kind: "notes", notes: [{ start: 56, length: 8, midi: 60, velocity: 0.8 }] },
  ]), 4, sps, true);
  assert.ok(loop.sample(0.5).kick > 0.25);
  assert.deepEqual({ ...loop.sample(10), clock: 0, turn: 0 }, { ...loop.sample(74), clock: 0, turn: 0 });
  assert.ok(loop.sample(74).clock > loop.sample(10).clock);
  const data = new Uint8Array(16 * 4 * 3);
  loop.history(data, 16, 1);
  // The pad that ended on the bar line is still in the strand's recent past.
  assert.ok(data[4 * 16 * 2 + 4 * 2 + 3] > 100);
  assert.ok(loop.part(1, 64 + 60).level > 0.7);
});

test("a tight flock wheels faster", () => {
  const loose = createScore(parts, 4, sps, false, () => 0);
  const tight = createScore(parts, 4, sps, false, () => 1);
  assert.ok(tight.sample(60).turn > 1.5 * loose.sample(60).turn);
});
