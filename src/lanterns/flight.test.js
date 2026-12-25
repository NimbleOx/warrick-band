import assert from "node:assert/strict";
import test from "node:test";
import { AWAY, CEILING, CLIMB, DIM, EMBER, FLOOR, GLSL, LOFT, SPREAD, WIND, ceilingOf, lanternAt } from "./flight.js";

const lantern = { start: 10, x: -14, y: 4, z: 28, ceiling: 40, seed: 0.75 };
const SPAN = 240;

test("a lantern does not exist before its note", () => {
  assert.equal(lanternAt(lantern, 9.99, SPAN), null);
  assert.deepEqual(lanternAt(lantern, 10, SPAN), { x: -14, y: 4, z: 28, glow: 1 });
});

test("it leaves at the climb speed and eases off at the height of its pitch", () => {
  const early = lanternAt(lantern, 10.5, SPAN);
  assert.ok(Math.abs((early.y - 4) / 0.5 - CLIMB) < 0.2);
  let last = 4;
  for (let t = 11; t < 240; t += 3) {
    const { y } = lanternAt(lantern, t, SPAN);
    assert.ok(y > last);
    last = y;
  }
  const late = lanternAt(lantern, 70, SPAN);
  assert.ok(Math.abs(late.y - (4 + 40 + LOFT * (60 / SPAN))) < 0.01);
  const higher = lanternAt({ ...lantern, ceiling: 60 }, 70, SPAN);
  assert.ok(higher.y - late.y > 19);
});

test("the breeze carries it up the river in proportion to the song, spreading as it goes", () => {
  const half = lanternAt(lantern, 10 + SPAN / 2, SPAN);
  assert.ok(Math.abs(half.x - (-14 + WIND / 2)) < 1e-9);
  assert.ok(WIND < 0);
  assert.ok(Math.abs(half.z - (28 + SPREAD * 0.5 * 0.5)) < 1e-9);
  const other = lanternAt({ ...lantern, seed: 0.25 }, 10 + SPAN / 2, SPAN);
  assert.ok(other.z < 28);
});

test("the newest lantern is the brightest and an old one settles to an ember", () => {
  assert.equal(lanternAt(lantern, 10, SPAN).glow, 1);
  const soon = lanternAt(lantern, 10 + DIM, SPAN).glow;
  assert.ok(soon < 0.6 && soon > EMBER);
  assert.ok(Math.abs(lanternAt(lantern, 200, SPAN).glow - EMBER) < 1e-6);
});

test("the place depends only on the note and the position, so a seek lands on the same sky", () => {
  const there = lanternAt(lantern, 133.7, SPAN);
  lanternAt(lantern, 20, SPAN);
  lanternAt(lantern, 239, SPAN);
  assert.deepEqual(lanternAt(lantern, 133.7, SPAN), there);
});

test("the outro lifts every lantern and dims it toward the stars", () => {
  const held = lanternAt(lantern, 200, SPAN, 0);
  const gone = lanternAt(lantern, 200, SPAN, 1);
  assert.ok(gone.y - held.y > AWAY * 0.55);
  assert.ok(gone.glow < held.glow);
});

test("a pitch maps into the song's own range", () => {
  assert.equal(ceilingOf(36, 36, 84), FLOOR);
  assert.equal(ceilingOf(84, 36, 84), CEILING);
  assert.equal(ceilingOf(100, 36, 84), CEILING);
  assert.equal(ceilingOf(60, 60, 60), (FLOOR + CEILING) / 2);
});

test("the shader is written from the same numbers", () => {
  for (const n of [CLIMB, WIND, LOFT, SPREAD, DIM, EMBER, AWAY]) assert.ok(GLSL.includes(n.toFixed(4)), `${n} is missing`);
});
