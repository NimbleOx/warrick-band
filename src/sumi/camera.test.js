import assert from "node:assert/strict";
import test from "node:test";
import { PAPER, WALL, WHOLE, direct, frame, plan } from "./camera.js";

const info = {
  length: 100,
  sections: [{ type: "intro", start: 0 }, { type: "build", start: 8 }, { type: "drop", start: 24 }, { type: "breakdown", start: 44 },
    { type: "chorus", start: 60 }, { type: "outro", start: 90 }, { type: "drop", start: 97 }],
};

test("the light waits for the last big entrance that leaves room for an ending", () => {
  const p = plan(info, 100);
  assert.equal(p.peak, 60);
  assert.equal(p.outro, 90);
  assert.deepEqual(p.cuts, [8, 24, 44, 60, 90]);
  assert.equal(plan({ length: 80 }, 80).peak, 52);
  assert.equal(plan({ length: 80 }, 80).outro, 74);
});

test("it opens on bare paper, goes in to the light, shows the whole picture, then the wall", () => {
  const shot = direct(info, 100), at = (bar) => shot(bar * 16);
  assert.deepEqual([at(0).x, at(0).y, at(0).half], [PAPER.x, PAPER.y, PAPER.half]);
  assert.equal(at(58).flood, 0);
  assert.equal(at(66).flood, 1);
  assert.ok(at(60).half < 3.6 && at(60).inside > 0.8);
  assert.ok(Math.abs(at(85).half - WHOLE.half) < 1e-9 && at(85).wall === 0);
  assert.equal(at(100).wall, 1);
  assert.equal(at(100).dry, 1);
});

test("the seal goes on once, at the very end", () => {
  const shot = direct(info, 100);
  assert.equal(shot(90 * 16).stamp, 0);
  assert.equal(shot(99 * 16).stamp, 1);
  const loop = direct({}, 64);
  assert.equal(loop(58 * 16).stamp, 0);
  assert.equal(loop(61.5 * 16).stamp, 1);
});

test("a view arrives on the downbeat of its section and the camera never jumps", () => {
  const shot = direct(info, 100);
  for (const aspect of [4 / 3, 912 / 630, 0.8, 2]) {
    let last = frame(shot(0), aspect, -1);
    for (let step = 1; step <= 1600; step++) {
      const now = frame(shot(step), aspect, -1);
      for (const key of ["x", "y", "half"]) assert.ok(Math.abs(now[key] - last[key]) < 0.24, `${key} at step ${step}, ${aspect}`);
      last = now;
    }
  }
});

test("a loop washes the page over its last two bars and begins again", () => {
  const shot = direct({}, 64);
  assert.equal(shot(60 * 16).wash, 0);
  assert.ok(shot(63 * 16).wash > 0.4 && shot(63.99 * 16).wash > 0.99);
  assert.equal(shot(0).damp, 1);
  assert.equal(shot(63 * 16).wall, 0);
  assert.deepEqual(shot(12 * 16), shot(76 * 16));
  const end = shot(63.99 * 16), start = shot(0);
  for (const key of ["x", "y", "half"]) assert.ok(Math.abs(end[key] - start[key]) < 0.01, key);
});

test("reduced motion holds one view of the whole picture while the light still follows the song", () => {
  const shot = direct(info, 100);
  const still = ({ x, y, half, inside, wall }) => [x, y, half, inside, wall];
  for (let bar = 0; bar <= 100; bar += 5) assert.deepEqual(still(shot(bar * 16, true)), still(shot(0, true)));
  assert.equal(shot(20 * 16, true).flood, 0);
  assert.equal(shot(80 * 16, true).flood, 1);
});

test("the edge of the sheet stays out of an inside view, and the mount fits any window", () => {
  for (const aspect of [0.7, 1, 4 / 3, 1.45, 2.2]) {
    for (const side of [-1, 1]) {
      const lens = frame({ x: 6, y: -5, half: 5.9, wall: 0 }, aspect, side);
      assert.ok(Math.abs(lens.x) + lens.wide <= 7.95 + 1e-9 && Math.abs(lens.y) + lens.half <= 5.95 + 1e-9);
    }
    const away = frame({ x: 0, y: 0, half: 5.75, wall: 1 }, aspect);
    assert.ok(away.half >= WALL.half && away.wide >= WALL.half * 4 / 3 - 1e-9);
  }
});
