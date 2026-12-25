import assert from "node:assert/strict";
import test from "node:test";
import { crackPath, strike, surfaceAt } from "./fracture.js";
import { crest, faceZ } from "./shape.js";

test("a crack is the same every time and stays on the wall", () => {
  const a = crackPath(77, 60, 25, 22);
  assert.deepEqual(a, crackPath(77, 60, 25, 22));
  assert.notDeepEqual(a, crackPath(78, 60, 25, 22));
  assert.ok(a.length > 6);
  for (const [ax, ay, bx, by, from, to, width] of a) {
    assert.ok(ay > 0.5 && by > 0.5 && by < crest(bx));
    assert.ok(to > from && width > 0 && width <= 1);
    assert.ok(Math.hypot(bx - ax, by - ay) < 6);
  }
  // Light reaches a branch after the point it forks from.
  assert.equal(a[0][4], 0);
  assert.ok(Math.max(...a.map((s) => s[5])) > 8);
});

test("a blow lands in its track's own stretch of the picture", () => {
  const focus = { x: 50, half: 60 };
  for (let i = 0; i < 40; i++) {
    const left = strike(i, focus, -0.6, 0.5, 0.15), right = strike(i + 500, focus, 0.6, 0.5, 0.15);
    assert.ok(left.x < 50 && right.x > 50);
    assert.ok(left.y > 1 && left.y < crest(left.x));
  }
});

test("a crack lies on a hanging slab until it falls, and never in the open bay", () => {
  const slab = { x: 60, w: 8, y: 10, h: 20, z: 0, d: 5, step: 500 };
  assert.deepEqual(surfaceAt(60, 20, 100, [slab], 2000), { z: 5, until: 500 });
  assert.deepEqual(surfaceAt(60, 20, 600, [slab], 2000), { z: faceZ(60, 20), until: Infinity });
  assert.deepEqual(surfaceAt(90, 20, 100, [slab], 2000), { z: faceZ(90, 20), until: Infinity });
  assert.equal(surfaceAt(0, 20, 2100, [slab], 2000), null);
  assert.ok(surfaceAt(0, 20, 100, [slab], 2000));
});
