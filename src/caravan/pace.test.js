import assert from "node:assert/strict";
import test from "node:test";
import { createPace, LEVELS } from "./pace.js";

const run = (pace, frames, dt, playing = true) => {
  let level;
  for (let i = 0; i < frames; i++) level = pace(dt, playing);
  return level;
};

test("a fast card, a hidden tab and a stopped song keep the full picture", () => {
  assert.equal(run(createPace(), 400, 1 / 60), 1);
  assert.equal(run(createPace(), 400, 0.1), 1);
  assert.equal(run(createPace(), 400, 1 / 20, false), 1);
});

test("a slow card is given less to draw while that helps", () => {
  const pace = createPace();
  assert.equal(run(pace, 50, 1 / 18), LEVELS[1]);
  assert.equal(run(pace, 50, 1 / 24), LEVELS[2]);
  assert.equal(run(pace, 200, 1 / 50), LEVELS[2]);
});

test("a step that doesn't help is taken back for good, as on a 30 Hz screen", () => {
  assert.equal(run(createPace(), 600, 1 / 30), 1);
});
