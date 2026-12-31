import assert from "node:assert/strict";
import test from "node:test";
import { LEVELS, createPace } from "./pace.js";

// A card that takes `cost` seconds at full quality, less as levels drop, on a
// screen that can't show frames faster than `screen`.
function run(cost, screen, frames = 1500) {
  const pace = createPace();
  let level = LEVELS[0];
  for (let i = 0; i < frames; i++) level = pace(Math.max(screen, cost * level.pixels ** 2), true);
  return LEVELS.indexOf(level);
}

test("a quick card keeps everything", () => {
  assert.equal(run(0.01, 1 / 60), 0);
  assert.equal(run(0.02, 1 / 60), 0);
});

test("a slow card steps down until frames are quick enough, and no further", () => {
  const level = run(0.045, 1 / 60);
  assert.ok(level > 0 && level < LEVELS.length - 1, `level ${level}`);
  assert.ok(0.045 * LEVELS[level].pixels ** 2 <= 1 / 44);
  assert.equal(run(0.2, 1 / 60, 1500) >= 0, true);
});

test("a 30 Hz screen is not a slow card", () => {
  assert.equal(run(0.008, 1 / 30), 0);
});

test("stalls, background tabs and a stopped song change nothing", () => {
  const pace = createPace();
  for (let i = 0; i < 500; i++) assert.equal(pace(0.1, true), LEVELS[0]);
  for (let i = 0; i < 500; i++) assert.equal(pace(0.05, false), LEVELS[0]);
  for (let i = 0; i < 500; i++) assert.equal(pace(i % 40 ? 1 / 60 : 0.3, true), LEVELS[0]);
});
