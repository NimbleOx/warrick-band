import assert from "node:assert/strict";
import test from "node:test";
import { direct } from "../../src/leviathan/dive.js";

test("the last major section with room for a departure gets the closest pass", () => {
  const info = {
    length: 100,
    sections: [{ type: "drop", start: 48 }, { type: "chorus", start: 58 }, { type: "drop", start: 96 }],
  };
  const dive = direct(info, info.length);
  const at = (bar) => dive(bar * 16);
  assert.equal(at(8).shadow, 1);
  assert.ok(at(48).close < 1);
  assert.equal(at(58).close, 1);
  assert.deepEqual(at(105), at(0));
  assert.equal(at(58).rise, 1);
});

test("looped dives wrap on the same bar as the recording", () => {
  const dive = direct({}, 64);
  assert.deepEqual(dive(0), dive(64 * 16));
  assert.deepEqual(dive(672.5), dive(64 * 16 + 672.5));
  assert.equal(dive(64 * 16 * 0.65).close, 1);
});

test("reduced motion holds one composition for the whole song", () => {
  const dive = direct({ length: 80 }, 80);
  for (let bar = 1; bar <= 80; bar++) assert.deepEqual(dive(bar * 16, true), dive(0, true));
});
