import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const song = (length) => ({ info: { bpm: 120, ...(length ? { length } : {}) } });
const sps = 0.125;
const kick = { name: "kick", kind: "hits", sample: "drums", notes: [0, 16, 32, 48].map((start) => ({ start, length: 0, velocity: 0.9 })) };
const sub = { name: "sub", kind: "notes", sample: null, notes: [{ start: 8, length: 8, velocity: 0.8, midi: 36 }] };
const lead = { name: "lead", kind: "notes", sample: "trumpet", notes: [
  { start: 4, length: 4, velocity: 0.7, midi: 60 }, { start: 12, length: 4, velocity: 0.7, midi: 72 },
  { start: 12, length: 4, velocity: 0.5, midi: 67 }, { start: 40, length: 2, velocity: 1, midi: 64 },
] };

test("a hammer knows how long it has to fall and how long ago it landed", () => {
  const read = createScore(song(4), [kick, sub, lead]);
  const before = read(15, sps).parts[0];
  assert.ok(Math.abs(before.until - 0.125) < 1e-9);
  assert.ok(Math.abs(before.since - 15 * sps) < 1e-9);
  const on = read(16, sps);
  assert.equal(on.parts[0].since, 0);
  assert.ok(on.parts[0].attack > 0.89);
  assert.equal(on.thud, 0);
  assert.ok(on.beat > 0.89);
  assert.equal(on.parts[0].count, 2);
  assert.ok(Math.abs(read(17, sps).parts[0].prior - 17 * sps) < 1e-9);
});

test("sub bass swells the river while it sounds and lets go after", () => {
  const read = createScore(song(4), [kick, sub, lead]);
  assert.ok(read(7.9, sps).sub < 0.2);
  assert.ok(read(12, sps).sub > 0.45);
  assert.ok(read(24, sps).sub < 0.1);
  assert.equal(read(12, sps).churn, 0);
});

test("pitch glides to the next note and a chord follows its top note", () => {
  const read = createScore(song(4), [lead]);
  const low = read(5, sps).parts[0], high = read(12, sps).parts[0];
  assert.ok(low.pitch < high.pitch);
  assert.equal(high.pitch, 1);
  assert.equal(high.tone, 1);
  assert.ok(read(10, sps).parts[0].pitch > low.pitch);
  assert.ok(read(10, sps).parts[0].pitch < 1);
});

test("the work done only grows and ends at one", () => {
  const read = createScore(song(4), [kick, sub, lead]);
  let last = 0;
  for (let step = 0; step <= 64; step += 0.5) {
    const { work } = read(step, sps);
    assert.ok(work >= last && work <= 1);
    last = work;
  }
  assert.equal(last, 1);
  assert.equal(read.work(40), read(40, sps).work);
});

test("seeking gives the same reading, and every level stays in range", () => {
  const read = createScore(song(4), [kick, sub, lead]);
  const first = read(41.25, sps);
  read(3, sps);
  assert.deepEqual(read(41.25, sps), first);
  for (let step = 0; step < 70; step += 0.25) {
    const { parts, sub: low, churn, beat, energy } = read(step, sps);
    for (const value of [low, churn, beat, energy, ...parts.flatMap((p) => [p.level, p.attack])]) {
      assert.ok(value >= 0 && value <= 1);
    }
    for (const p of parts) assert.ok(p.pitch >= -1 && p.pitch <= 1 && p.since >= 0 && p.until >= 0 && p.spin >= 0);
  }
});

test("a loop carries tails and the lead-in over the seam and keeps counting", () => {
  const tail = { name: "pad", kind: "notes", sample: null, notes: [{ start: 60, length: 8, velocity: 0.8, midi: 60 }] };
  const read = createScore(song(), [kick, tail], 4);
  const { parts: a, ...levels } = read(2.5, sps);
  const { parts: b, ...again } = read(64 + 2.5, sps);
  assert.deepEqual(levels, again);
  assert.ok(a[1].level > 0.3, "the pad still rings after the seam");
  assert.ok(Math.abs(read(63, sps).parts[0].until - 0.125) < 1e-9, "the kick on the next downbeat is coming");
  assert.ok(b[0].count > a[0].count);
  assert.ok(b[0].spin > a[0].spin);
  assert.equal(a[0].level, b[0].level);
});

test("an empty song and an empty track read as silence", () => {
  const read = createScore(song(4), [{ name: "ghost", kind: "notes", notes: [] }]);
  const { parts, energy, work } = read(10, sps);
  assert.equal(parts.length, 1);
  assert.equal(parts[0].level, 0);
  assert.equal(energy, 0);
  assert.equal(work, 0);
  assert.equal(createScore(song(4), null)(3).parts.length, 0);
});
