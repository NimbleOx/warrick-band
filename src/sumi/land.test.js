import assert from "node:assert/strict";
import test from "node:test";
import { FIELD, HORIZON, dice, lightOf, onLake, onPage, survey } from "./land.js";

test("a song always finds the same country, and another song a different one", () => {
  const a = survey({ title: "Roll Call", tags: ["playful"] });
  assert.deepEqual(survey({ title: "Roll Call", tags: ["playful"] }), a);
  assert.notDeepEqual(survey({ title: "Night Swim", tags: ["playful"] }).peaks, a.peaks);
});

test("the light follows the mood", () => {
  const seen = (tags) => new Set(Array.from({ length: 60 }, (_, i) => lightOf(tags, i)));
  assert.deepEqual([...seen(["night"])].sort(), ["autumn", "moonlit"]);
  assert.deepEqual([...seen(["epic"])].sort(), ["autumn", "blossom"]);
  assert.deepEqual([...seen(["dreamy"])].sort(), ["blossom", "jade"]);
  assert.deepEqual([...seen([])].sort(), ["autumn", "blossom", "jade"]);
});

test("the great peak rises opposite the light, inside the picture", () => {
  for (let i = 0; i < 40; i++) {
    const land = survey({ title: `Song ${i}`, tags: i % 2 ? ["night"] : [] });
    const great = land.peaks[land.fall.tower], [x, y] = onPage(great.x, great.h, great.z);
    assert.equal(Math.sign(x), land.side);
    assert.equal(Math.sign(land.sun.x), -land.side);
    assert.ok(y > 4 && y < FIELD.y && Math.abs(x) < 4);
    assert.ok(land.sun.y > HORIZON + 3 && land.sun.y + land.sun.r < 6);
    for (const colour of Object.values(land.palette).flat(2)) assert.ok(colour >= 0 && colour <= 1);
  }
});

test("the page and the world agree", () => {
  const [x, z] = onLake(1.5, -4);
  const [px, py] = onPage(x, 0, z);
  assert.ok(Math.abs(px - 1.5) < 1e-9 && Math.abs(py + 4) < 1e-9);
  const a = dice(5), b = dice(5);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});
