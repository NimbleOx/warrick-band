import assert from "node:assert/strict";
import test from "node:test";
import { curtain, fall, hang, heaviest, ringsAt, splashAfter } from "./calve.js";
import { SHELF } from "./shape.js";

const sps = 0.1;
const bassLine = Array.from({ length: 96 }, (_, bar) => ({
  start: bar * 16, end: bar * 16 + 8, velocity: bar % 8 === 0 ? 1 : 0.6, midi: bar % 8 === 0 ? 31 : 43, low: bar % 8 === 0 ? 31 : 43,
}));

test("the heaviest bass notes bring slabs down, spaced apart and clear of the climax", () => {
  const picked = heaviest([bassLine], [], { bars: 96, sps, peak: 64, outro: 88 });
  assert.ok(picked.length >= 4 && picked.length <= 14);
  for (const [i, c] of picked.entries()) {
    assert.equal(c.step % (8 * 16), 0, "only the low, loud downbeats");
    assert.ok(c.step >= 64 && c.step < 88 * 16);
    assert.ok(Math.abs(c.step - 64 * 16) >= 64);
    if (i) assert.ok(c.step - picked[i - 1].step >= 96);
  }
  // Ice comes down all the way through, not only where the bass is loudest.
  assert.ok(picked.some((c) => c.step < 32 * 16) && picked.some((c) => c.step > 70 * 16));
});

test("with no bass part the kick drum does the work, and silence calves nothing", () => {
  const kicks = Array.from({ length: 40 }, (_, i) => ({ start: i * 32, end: i * 32, velocity: 1 }));
  assert.ok(heaviest([], [kicks], { bars: 80, sps, peak: 52 }).length > 0);
  assert.deepEqual(heaviest([], [], { bars: 80, sps, peak: 52 }), []);
});

test("slabs hang where the camera is looking, clear of the bay and of each other", () => {
  const calvings = Array.from({ length: 10 }, (_, i) => ({ step: 200 + i * 100, weight: 0.8 }));
  const slabs = hang(calvings, (step) => ({ x: step % 300 < 150 ? 0 : 60, half: 80 }));
  assert.ok(slabs.length >= 8);
  for (const [i, s] of slabs.entries()) {
    assert.ok(Math.abs(s.x) - s.w / 2 > SHELF.bay, "clear of the bay");
    assert.ok(s.y > 4 && s.h > 8);
    for (const other of slabs.slice(0, i)) assert.ok(Math.abs(other.x - s.x) > (other.w + s.w) / 2);
  }
  assert.deepEqual(hang(calvings, () => ({ x: 0, half: 80 })), hang(calvings, () => ({ x: 0, half: 80 })));
});

test("the curtain seals the bay and comes down within two bars", () => {
  const slabs = curtain(1000, sps);
  const left = Math.min(...slabs.map((s) => s.x - s.w / 2));
  const right = Math.max(...slabs.map((s) => s.x + s.w / 2));
  assert.ok(left <= -SHELF.bay && right >= SHELF.bay);
  for (const s of slabs) assert.ok(s.step >= 1000 && s.step <= 1000 + 32 / (sps / 0.1) + 4);
  // Upper blocks go before the ones they stand on.
  for (let i = 0; i < slabs.length; i += 2) assert.ok(slabs[i].step < slabs[i + 1].step);
});

test("a slab holds, falls faster and faster, and is gone under the water", () => {
  const slab = { x: 40, w: 8, y: 20, h: 18, z: 0, d: 5, lean: 0.4, step: 100 };
  assert.deepEqual(fall(slab, -1), fall(slab, 0));
  assert.ok(fall(slab, 0).held);
  const hit = splashAfter(slab);
  assert.ok(hit > 2 && hit < 2.6);
  let last = 0;
  for (let age = 0.1; age < 8; age += 0.1) {
    const { drop, tip } = fall(slab, age);
    assert.ok(drop >= last && tip >= 0);
    last = drop;
  }
  assert.ok(Math.abs(fall(slab, hit).drop - slab.y) < 1);
  assert.ok(!fall(slab, hit).gone);
  assert.ok(fall(slab, 9).gone);
  const standing = { ...slab, y: -3, h: 20 };
  assert.ok(fall(standing, 1).tip > 0.5);
  assert.ok(fall(standing, 6).gone);
});

test("each splash sends one ring across the water", () => {
  const slab = { x: 40, w: 8, y: 20, h: 18, z: 0, d: 5, lean: 0, step: 100 };
  assert.deepEqual(ringsAt([slab], 100, sps), []);
  const [ring] = ringsAt([slab], 100 + 40, sps);
  assert.ok(ring.age > 1 && ring.age < 2 && ring.x === 40);
  assert.deepEqual(ringsAt([slab], 100 + 400, sps), []);
});
