import assert from "node:assert/strict";
import test from "node:test";
import { createGait, footfalls, LEGS, STRIDE } from "./gait.js";

const sps = 15 / 120; // 0.125 s per sixteenth
const floor = (bars) => Array.from({ length: bars * 4 }, (_, i) => ({ start: i * 4, velocity: 0.9 }));

test("a foot lands on every kick; flams count once and ghost notes are left out", () => {
  const kicks = [...floor(4), { start: 4.5, velocity: 0.9 }, { start: 10, velocity: 0.2 }];
  const falls = footfalls(kicks, 4, sps);
  assert.equal(falls.length, 16);
  assert.deepEqual(falls.slice(0, 3).map((f) => f.step), [0, 4, 8]);
});

test("where the kick rests the city keeps a slow march, and a song with no kick walks on the beat", () => {
  const kicks = floor(8).filter((k) => k.start < 32 || k.start >= 96);
  const falls = footfalls(kicks, 8, sps);
  const marched = falls.filter((f) => f.soft);
  assert.deepEqual(marched.map((f) => f.step), [48, 64, 80]);
  assert.ok(marched.every((f) => f.weight < 0.5));
  const busy = Float32Array.from([1, 1, 0, 0]);
  const alone = footfalls([], 4, sps, busy);
  assert.deepEqual(alone.map((f) => f.step), [0, 8, 16, 24]);
  assert.equal(footfalls([], 4, 15 / 60, busy)[1].step, 4, "a slow song steps on every beat");
});

test("every landing is on a footfall and no leg is hurried", () => {
  const gait = createGait(footfalls(floor(16), 16, sps), 16, sps);
  const kicks = new Set(gait.falls.map((f) => f.step));
  for (const list of gait.plants) {
    const steps = list.map((p) => p.step).filter(Number.isFinite);
    assert.ok(steps.length > 3);
    assert.ok(steps.every((s) => kicks.has(s)));
    for (let i = 1; i < steps.length; i++) assert.ok((steps[i] - steps[i - 1]) * sps >= 0.85);
  }
  // Four on the floor at 120: two legs a beat, on opposite sides, three pairs apart.
  const [a, b] = gait.falls[8].legs;
  assert.equal(gait.falls[8].legs.length, 2);
  assert.notEqual(a & 1, b & 1);
  assert.equal(Math.abs((a >> 1) - (b >> 1)), 3);
  // A slow stomp brings down four, two a side, and leaves eight standing.
  const slow = createGait(footfalls(floor(16).filter((k) => k.start % 16 === 0), 16, sps), 16, sps);
  const four = slow.falls[5].legs;
  assert.equal(four.length, 4);
  assert.equal(four.filter((leg) => leg & 1).length, 2);
});

test("the foot is down on the beat, lifts between its steps and stays where it was planted", () => {
  const gait = createGait(footfalls(floor(16), 16, sps), 16, sps);
  const leg = gait.falls[12].legs[0];
  const at = (step) => ({ ...gait.pose(step)[leg], trail: [...gait.pose(step)[leg].trail] });
  const landed = at(48);
  assert.equal(landed.lift, 0);
  assert.equal(landed.age, 0);
  assert.ok(landed.x > 0, "it lands ahead of the hip");
  const standing = at(54);
  assert.equal(standing.lift, 0);
  assert.ok(Math.abs((landed.x - standing.x) - (gait.travel(54) - gait.travel(48))) < 1e-6, "the hull walks over it");
  const next = gait.plants[leg].find((p) => p.step > 48).step;
  assert.ok(at(next - 2).lift > 0.5);
  assert.ok(at(next - 0.05).lift < at(next - 2).lift);
  assert.equal(at(next).lift, 0);
  assert.ok(Math.abs(at(next).x) < STRIDE);
  const later = at(next + 1);
  assert.ok(later.beforeAt < later.x && later.trail[0] < later.beforeAt, "its older prints lie astern, in order");
});

test("the hull travels only while it walks, and the same distance wherever you seek", () => {
  const kicks = floor(16).filter((k) => k.start < 64);
  const gait = createGait(footfalls(kicks, 16, sps, new Float32Array(16)), 16, sps);
  assert.ok(gait.travel(64) > 8 * 1);
  assert.ok(gait.travel(250) - gait.travel(120) < 1e-3, "no kick, no bar playing: it stands");
  let last = -1;
  for (let step = 0; step < 256; step += 0.5) {
    const now = gait.travel(step);
    assert.ok(now >= last);
    last = now;
  }
  assert.equal(gait.travel(100), gait.travel(100));
  assert.ok(gait.pace(32) > 0.8 && gait.pace(32) < 2.5);
});

test("a loop walks on across the seam", () => {
  const gait = createGait(footfalls(floor(4), 4, sps), 4, sps, true);
  assert.ok(Math.abs(gait.travel(64 + 10) - gait.lap - gait.travel(10)) < 1e-4);
  const before = gait.pose(63.9).map((l) => l.x), after = gait.pose(64.1).map((l) => l.x);
  for (let leg = 0; leg < LEGS; leg++) assert.ok(Math.abs(before[leg] - after[leg]) < 0.5);
  const calls = [];
  gait.recent(64 + 1, 0.3, (age, fall) => calls.push([age, fall.step]));
  assert.deepEqual(calls, [[0.125, 0]]);
});

test("no foot is snatched up or thrown: a leg that size cannot move faster than it could fall", () => {
  for (const every of [4, 8, 16]) {
    const gait = createGait(footfalls(floor(16).filter((k) => k.start % every === 0), 16, sps), 16, sps);
    let before = null;
    for (let step = 40; step < 220; step += 1 / 60 / sps) {
      const now = gait.pose(step).map(({ x, lift }) => [x * 10, lift * 14]);
      // Metres in a sixtieth of a second.
      if (before) now.forEach(([x, y], leg) => assert.ok(Math.hypot(x - before[leg][0], y - before[leg][1]) * 60 < 62, `leg ${leg} at ${step}`));
      before = now;
    }
  }
});

test("a foot eases out of the sand and back into it, with no jump between frames", () => {
  for (const pattern of [[0, 4, 8, 12], [0, 10], [0, 3, 6, 8, 11, 14]]) {
    const kicks = Array.from({ length: 24 * pattern.length }, (_, i) => ({ start: Math.floor(i / pattern.length) * 16 + pattern[i % pattern.length], velocity: 0.9 }));
    const gait = createGait(footfalls(kicks, 24, sps), 24, sps);
    let was = null, rising = null;
    for (let step = 64; step < 320; step += 1 / 60 / sps) {
      const now = gait.pose(step).map(({ lift, press }) => 14 * lift - 2.4 * press);
      const rise = was && now.map((y, leg) => (y - was[leg]) * 60);
      // Leaving the ground it gathers speed a little at a time; only a landing is sudden.
      if (rising) rise.forEach((v, leg) => { if (v > 0) assert.ok(v - Math.max(0, rising[leg]) < 4.5, `leg ${leg} at ${step}: ${v}`); });
      was = now;
      rising = rise;
    }
  }
});
