import assert from "node:assert/strict";
import test from "node:test";
import { SHOTS } from "./shots.js";
import { lines, SPOTS, TOWER, towerRadius } from "./spots.js";

// A stand-in for the stage: flat sand, a level hull, and a note of who was
// put where.
function stage(u, seconds, take = 0, act = "aboard") {
  const placed = { her: null, beasts: 0 };
  return {
    placed, act, take, u, seconds, time: 3, under: () => 0, ground: (x) => x - 14 * seconds, hull: (p) => ({ ...p }),
    her: (pose) => { placed.her = pose; }, beast: () => { placed.beasts++; }, led: () => {}, basket: () => {}, train: () => {}, wreck: () => {}, others: () => { placed.others = true; }, track: () => {},
  };
}
const every = (visit) => {
  for (const [name, shot] of Object.entries(SHOTS)) for (const take of [0, 1, 2]) for (const act of ["aboard", "alight"]) for (const u of [0, 0.5, 1]) visit(name, shot(stage(u, u * 9, take, act)), shot);
};

test("every shot gives the lens somewhere to stand, something to look at and its own ground", () => {
  every((name, view, shot) => {
    assert.equal(shot.ground.length, 2, name);
    for (const n of [...view.eye, ...view.look, view.fov, view.focus, view.blur, view.bite]) assert.ok(Number.isFinite(n), name);
    assert.ok(view.fov > 8 && view.fov < 75 && view.focus > 0.5, name);
    assert.ok(Math.hypot(...view.eye.map((v, i) => v - view.look[i])) > 0.5, name);
  });
});

test("where she is in the picture, she is in the frame", () => {
  for (const name of ["lamplighter", "crest", "feet", "hoist", "stair", "shelter", "answer", "still"]) {
    for (const u of [0, 0.5, 1]) {
      const on = stage(u, u * 9), view = SHOTS[name](on), { at } = on.placed.her;
      const eye = [view.eye[0], view.over ?? view.eye[1], view.eye[2]];
      const to = [at[0] - eye[0], at[1] + 1.4 - eye[1], at[2] - eye[2]], ahead = view.look.map((v, i) => v - eye[i]);
      const cosine = to.reduce((s, v, i) => s + v * ahead[i], 0) / Math.hypot(...to) / Math.hypot(...ahead);
      // Within the corner of a four by three frame.
      const corner = Math.atan(Math.tan(view.fov * Math.PI / 360) * 5 / 3);
      assert.ok(Math.acos(Math.min(1, cosine)) < corner, `${name} at ${u}`);
    }
  }
});

test("she climbs on the stair, stands on the gallery and is hauled up clear of the hull", () => {
  for (let u = 0; u <= 1; u += 0.05) {
    const p = SPOTS.stair(u), r = Math.hypot(p.x - TOWER.x, p.z);
    assert.ok(r > towerRadius(p.y) + 0.5 && r < towerRadius(p.y) + 1.9);
    const h = SPOTS.hoist(u);
    assert.ok(-h.z > lines(h.x).beam + 8);
  }
  assert.ok(SPOTS.stair(1).y > SPOTS.stair(0).y + 90);
  const g = SPOTS.gallery(0.1, 6.9);
  assert.ok(Math.hypot(g.x - TOWER.x, g.z) < 7.8);
});

test("coming back to a place shows another side of it", () => {
  for (const name of ["flank", "prow", "gallery", "quarter", "street"]) {
    const eye = (take) => SHOTS[name](stage(0, 0, take)).eye;
    assert.ok(Math.hypot(...eye(0).map((v, i) => v - eye(1)[i])) > 15, name);
  }
});
