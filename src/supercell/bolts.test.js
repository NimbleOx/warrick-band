import assert from "node:assert/strict";
import test from "node:test";
import { BRANCH, BRANCHES, MAIN, fork, strike } from "./bolts.js";
import { macro, probe } from "./world.js";

test("the same strike always draws the same fork between its two ends", () => {
  const a = [1, 8, 2], b = [2, 5, 3];
  const first = fork(41, a, b);
  assert.deepEqual(fork(41, a, b), first);
  assert.notDeepEqual(fork(42, a, b)[0].points, first[0].points);
  const [main, ...branches] = first;
  assert.equal(main.points.length, MAIN);
  assert.deepEqual([main.points[0], main.points.at(-1)], [a, b]);
  assert.ok(branches.length >= 2 && branches.length <= BRANCHES);
  for (const branch of branches) {
    assert.equal(branch.points.length, BRANCH);
    assert.ok(branch.weight < main.weight);
    assert.ok(main.points.includes(branch.points[0]), "a branch leaves the main channel");
  }
});

test("a fork stays near the line between its ends", () => {
  const a = [0, 9, 0], b = [0, 6, 0];
  for (let seed = 0; seed < 30; seed++) {
    for (const [x, y, z] of fork(seed, a, b)[0].points) {
      assert.ok(Math.hypot(x, z) < 1.6 && y > 5 && y < 10);
    }
  }
});

test("lightning flickers; with reduced motion it only swells and fades", () => {
  assert.equal(strike(-0.1), 0);
  assert.ok(strike(0) > 0.99);
  // A return stroke: brighter at 100 ms than at 60 ms.
  assert.ok(strike(0.1) > strike(0.06) + 0.2);
  let peak = 0, turned = 0, last = 0, rising = true;
  for (let age = 0; age < 2; age += 0.005) {
    const level = strike(age, true);
    peak = Math.max(peak, level);
    if (rising && level < last) {
      rising = false;
      turned++;
    } else if (!rising && level > last) turned++;
    last = level;
  }
  assert.ok(peak < 0.31 && turned === 1, "one gentle swell");
});

test("the storm has an open eye, a solid tower and a canyon round it", () => {
  assert.equal(macro(0, 6, 0), 0);
  assert.ok(macro(3.6, 6, 0) > 0.9);
  assert.ok(macro(7.7, 4, 0.5) < 0.05);
  assert.ok(macro(7, 10, 0) > 0.9, "the anvil is overhead");
  assert.equal(macro(7, 13, 0), 0);
  assert.ok(macro(30, -1, 30) > 0.9, "the deck");
  // From the canyon, a ray towards the axis lands inside the tower wall.
  const hit = probe([7.7, 4, 0], [-1, 0, 0]);
  assert.ok(hit && Math.hypot(hit[0], hit[2]) < 6 && macro(...hit) > 0.5);
  assert.equal(probe([7, 13, 0], [0, 1, 0]), null);
});
