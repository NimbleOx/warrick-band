import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const parts = [
  { name: "kick", kind: "hits", notes: [{ start: 8, length: 0, velocity: .9 }] },
  { name: "pad", kind: "notes", notes: [{ start: 32, length: 12, velocity: .8, midi: 65 }] },
];

test("attacks drive the plume before the ship accelerates", () => {
  const read = createScore(parts, 4, .125, false);
  assert.equal(read(7).bass, 0);
  assert.ok(read(8).bass > .89);
  assert.ok(read(12).bass < .1);
  assert.ok(read(12).thrust > read(8).thrust);
  assert.equal(read(12).sustain, 0);
});

test("a change in density leads the attack and sustained light lingers after release", () => {
  const read = createScore(parts, 4, .125, false);
  assert.ok(read(27).lift > 0);
  assert.equal(read(31).sustain, 0);
  assert.ok(read(32).pulse > .7);
  assert.ok(read(42).sustain > .8);
  assert.ok(read(46).sustain > read(59).sustain);
  assert.equal(read(64).seconds, read(65).seconds);
});

test("seeking keeps the same pose and looping continues flight time", () => {
  const read = createScore(parts, 4, .125, true);
  const first = read(8.25);
  const { seconds, ...notes } = first;
  const { seconds: next, ...again } = read(64 + 8.25);
  assert.deepEqual(notes, again);
  assert.ok(next > seconds);
  assert.ok(read(64.01).seconds > read(63.99).seconds);
  assert.deepEqual(read(8.25), first);
});

test("even a sparse recording advances, with bounded envelopes", () => {
  for (const tracks of [[], parts]) {
    const read = createScore(tracks, 4, .125, true);
    let last = -1;
    for (let step = 0; step < 130; step += .25) {
      const { seconds, ...levels } = read(step);
      assert.ok(seconds > last);
      assert.ok(Object.values(levels).every(v => v >= 0 && v <= 1));
      last = seconds;
    }
  }
});
