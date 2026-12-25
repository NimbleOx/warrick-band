import assert from "node:assert/strict";
import test from "node:test";
import { contours, energyOf, eventsOf, upTo, wearOf } from "./score.js";

const lead = [
  { start: 16, length: 4, velocity: 0.9, midi: 60 },
  { start: 16, length: 4, velocity: 0.7, midi: 67 },
  { start: 24, length: 8, velocity: 0.8, midi: 79 },
];

test("a chord is one event that keeps its top and bottom notes", () => {
  const events = eventsOf(lead);
  assert.equal(events.length, 2);
  assert.deepEqual([events[0].midi, events[0].low, events[0].velocity], [67, 60, 0.9]);
  assert.equal(upTo(events, 15.9), 0);
  assert.equal(upTo(events, 16), 1);
  assert.equal(upTo(events, 400), 2);
});

test("a note flashes, holds for its length and leaves its pitch behind", () => {
  const line = contours(lead, 4, 0.125, false);
  assert.equal(line.attack(15), 0);
  assert.ok(line.attack(16) > 0.89);
  assert.ok(line.attack(19) < 0.1);
  assert.ok(line.level(19) > 0.89);
  assert.ok(line.level(23.5) < line.level(19));
  assert.ok(line.pitch(30) > line.pitch(18));
  // The ribbon stays at the last pitch through the rest that follows.
  assert.ok(Math.abs(line.pitch(60) - line.pitch(31.5)) < 0.02);
  assert.equal(line.level(200), 0);
});

test("a looping part carries its tail across the seam and repeats exactly", () => {
  const pad = [{ start: 60, length: 4, velocity: 1, midi: 50 }];
  const line = contours(pad, 4, 0.125, true);
  assert.ok(line.level(0.5) > 0.5);
  assert.equal(line.level(61.25), line.level(64 + 61.25));
  assert.equal(contours(pad, 4, 0.125, false).level(0.5), 0);
});

test("a reversed cymbal swells into the next bar with no attack", () => {
  const line = contours([{ start: 8, length: 0, velocity: 1, reverse: true }], 2, 0.125, false, true);
  assert.equal(line.attack(8), 0);
  assert.ok(line.level(10) < line.level(15));
  assert.ok(line.level(15.5) > 0.9);
});

test("energy is bounded and follows the busy bars", () => {
  const busy = Array.from({ length: 64 }, (_, i) => ({ start: 64 + i, length: 1, velocity: 1, midi: 60 }));
  const energy = energyOf([{ kind: "notes", notes: busy }], 8, false);
  assert.ok(energy(96) > energy(16));
  for (let step = 0; step < 128; step += 3) assert.ok(energy(step) >= 0 && energy(step) <= 1);
});

test("the ice wears with the blows that land before the great calving", () => {
  const hits = [8, 16, 24, 32, 200].map((start) => ({ start }));
  const wear = wearOf([hits], 100);
  assert.equal(wear(0), 0);
  assert.equal(wear(16), 0.5);
  assert.equal(wear(50), 1);
  assert.equal(wear(500), 1);
  assert.equal(wearOf([], 100)(50), 0.5);
});

test("a part mixed quietly reads as clearly as a loud one", () => {
  const quiet = lead.map((n) => ({ ...n, velocity: n.velocity * 0.35 }));
  const soft = contours(quiet, 4, 0.125, false), loud = contours(lead, 4, 0.125, false);
  assert.ok(soft.level(19) > 0.7 && loud.level(19) > 0.85);
  assert.ok(soft.level(19) <= 1 && loud.level(19) <= 1);
});
