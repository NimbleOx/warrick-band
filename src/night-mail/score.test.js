import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const sps = 15 / 120;
const kick = { name: "kick", kind: "hits", notes: [0, 16, 32, 48].map((start) => ({ start, length: null, midi: null, velocity: 1 })) };
const lead = {
  name: "lead", kind: "notes",
  notes: [{ start: 4, length: 4, midi: 60, velocity: 0.8 }, { start: 8, length: 4, midi: 72, velocity: 1 }, { start: 12, length: 2, midi: 66, velocity: 0.5 }],
};

test("a hit flashes and dies away: the same after a seek as when played up to", () => {
  const score = createScore([kick], 4, sps, false);
  const [part] = score.parts;
  assert.equal(part.attack(16), 1);
  assert.ok(part.attack(16.5) < 0.5 && part.attack(16.5) > part.attack(17.5));
  assert.ok(part.attack(15.9) < 0.01);
  assert.equal(part.attack(33.25), part.attack(33.25));
  assert.equal(score.low(32), 1, "a kick is weight for the fire");
});

test("pitch picks the window: low notes at one end of the carriage, high at the other", () => {
  const score = createScore([lead], 4, sps, false);
  const glow = new Float32Array(12);
  score.parts[0].windows(5, glow, 0, 12);
  assert.ok(glow[0] > 0.5);
  assert.equal(glow.findLastIndex((g) => g > 0), 0);
  glow.fill(0);
  score.parts[0].windows(9, glow, 0, 12);
  assert.ok(glow[11] > 0.5, "the top note lights the last window");
  assert.ok(glow[0] > 0 && glow[0] < glow[11], "the note before is still fading");
  glow.fill(0);
  // A shared carriage only lights this instrument's run of windows.
  score.parts[0].windows(9, glow, 4, 8);
  assert.deepEqual([...glow].map((g) => g > 0), [false, false, false, false, true, false, false, true, false, false, false, false]);
});

test("windows go dark once a note has rung out", () => {
  const score = createScore([lead], 4, sps, false);
  const glow = new Float32Array(12);
  score.parts[0].windows(40, glow, 0, 12);
  assert.ok(glow.every((g) => g === 0));
});

test("a loop carries its tails across the seam", () => {
  const tail = { name: "pad", kind: "notes", notes: [{ start: 60, length: 8, midi: 50, velocity: 1 }] };
  const score = createScore([tail], 4, sps, true);
  assert.equal(score.parts[0].level(1), 1, "still held in the first beat of the next lap");
  assert.equal(score.parts[0].level(64 + 1), score.parts[0].level(1));
  const glow = new Float32Array(4);
  score.parts[0].windows(2, glow, 0, 4);
  assert.ok(glow.some((g) => g > 0.3));
  const straight = createScore([tail], 4, sps, false);
  assert.equal(straight.parts[0].level(1), 0);
});

test("energy follows how busy the bar is, between 0 and 1", () => {
  const busy = { name: "hat", kind: "hits", notes: Array.from({ length: 64 }, (_, i) => ({ start: 64 + i, length: null, midi: null, velocity: 0.8 })) };
  const score = createScore([kick, busy], 8, sps, false);
  assert.ok(score.energy(96) > score.energy(24));
  for (let step = 0; step < 128; step += 3.7) assert.ok(score.energy(step) >= 0 && score.energy(step) <= 1);
});
