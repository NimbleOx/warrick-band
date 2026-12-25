import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const sps = 15 / 120;
const note = (start, midi, length = 0, velocity = 1) => ({ start, midi, length, velocity });

test("hits strike and fall away while a held bass stays under them", () => {
  const sample = createScore([
    { name: "kick", kind: "hits", notes: [note(0, null), note(16, null)] },
    { name: "sub", kind: "notes", notes: [note(32, 30, 16)] },
  ], 4, sps, false);
  assert.equal(sample(0).hit, 1);
  assert.ok(sample(2).hit < 0.2 && sample(8).hit < 0.01);
  assert.equal(sample(16).hit, 1);
  assert.ok(sample(40).low > 0.6 && sample(40).hit < 0.01);
  assert.ok(sample(40).held > sample(20).held);
  assert.deepEqual(sample(40), sample(40));
});

test("energy follows the arrangement and never leaves zero to one", () => {
  const busy = Array.from({ length: 64 }, (_, i) => note(64 + i, 60, 1));
  const sample = createScore([{ name: "lead", kind: "notes", notes: [note(0, 60, 1), ...busy] }], 8, sps, false);
  assert.ok(sample(96).energy > sample(8).energy * 2);
  for (let step = 0; step <= 128; step += 3) {
    const { energy, held, low, hit } = sample(step);
    for (const value of [energy, held, low, hit]) assert.ok(value >= 0 && value <= 1);
  }
});

test("a loop carries its tails across the seam", () => {
  const tracks = [{ name: "kick", kind: "hits", notes: [note(63.75, null)] }];
  const loop = createScore(tracks, 4, sps, true), once = createScore(tracks, 4, sps, false);
  assert.ok(loop(0).hit > 0.5);
  assert.equal(once(0).hit, 0);
  assert.deepEqual(loop(3), loop(67));
  assert.deepEqual(createScore(null, 4, sps, false)(10), { low: 0, hit: 0, held: 0, energy: 0 });
});
