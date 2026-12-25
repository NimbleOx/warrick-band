import assert from "node:assert/strict";
import test from "node:test";
import { FLAT, direct, frame, plan } from "./camera.js";

const info = {
  length: 100,
  sections: [{ type: "intro", start: 0 }, { type: "build", start: 8 }, { type: "drop", start: 24 }, { type: "breakdown", start: 44 },
    { type: "chorus", start: 60 }, { type: "outro", start: 90 }, { type: "drop", start: 97 }],
};

test("colour waits for the last big entrance that leaves room for an ending", () => {
  const p = plan(info, 100);
  assert.equal(p.peak, 60);
  assert.equal(p.flood, 60 * 16);
  assert.equal(p.outro, 90);
  assert.deepEqual(p.cuts, [8, 24, 44, 60, 90]);
  assert.equal(plan({ length: 80 }, 80).peak, 52);
  assert.equal(plan({ length: 80 }, 80).outro, 74);
});

test("the camera starts on the flat sheet, goes inside, pushes in for the flood and comes back out", () => {
  const shot = direct(info, 100);
  const at = (bar) => shot(bar * 16);
  assert.deepEqual([at(0).x, at(0).y, at(0).z, at(0).half], [FLAT.x, FLAT.y, FLAT.z, FLAT.half]);
  assert.equal(at(0).page, 1);
  assert.equal(at(8).page, 0);
  assert.ok(at(8).z < 25 && at(30).z < 20);
  assert.equal(at(59).flood, 0);
  assert.equal(at(70).flood, 1);
  assert.ok(at(70).push > 0.95 && at(70).z < at(40).z && at(70).half < at(40).half);
  assert.equal(at(100).page, 1);
  assert.equal(at(100).dry, 1);
  assert.ok(Math.abs(at(100).z - FLAT.z) < 1e-9);
  assert.equal(at(50).dry, 0);
});

test("a view arrives on the downbeat of its section and never jumps", () => {
  const shot = direct(info, 100);
  for (const bar of [24, 44]) {
    const before = shot(bar * 16 - 0.01), on = shot(bar * 16);
    assert.ok(Math.abs(before.x - on.x) < 0.01 && Math.abs(before.z - on.z) < 0.05);
  }
  let last = shot(0);
  for (let step = 1; step <= 1600; step++) {
    const now = shot(step);
    assert.ok(Math.abs(now.x - last.x) < 0.2 && Math.abs(Math.log(now.z / last.z)) < 0.08, `step ${step}`);
    last = now;
  }
});

test("a loop washes the page at its last two bars and begins again", () => {
  const shot = direct({}, 64);
  assert.equal(shot(60 * 16).wash, 0);
  assert.ok(shot(63 * 16).wash > 0.4 && shot(63.99 * 16).wash > 0.99);
  assert.equal(shot(63 * 16).page, 1);
  assert.equal(shot(0).damp, 1);
  assert.equal(shot(8 * 16).damp, 0);
  assert.deepEqual(shot(12 * 16), shot(76 * 16));
  assert.equal(shot(50 * 16).flood, 1);
  assert.equal(shot(30 * 16).dry, 0);
});

test("reduced motion holds one view of the whole sheet while the colour still follows the song", () => {
  const shot = direct(info, 100);
  const still = ({ x, y, z, half, page }) => [x, y, z, half, page];
  for (let bar = 0; bar <= 100; bar += 5) assert.deepEqual(still(shot(bar * 16, true)), still(shot(0, true)));
  assert.equal(shot(20 * 16, true).flood, 0);
  assert.equal(shot(80 * 16, true).flood, 1);
});

test("an inside view never shows the edge of the sheet, and a narrow frame still sees the width", () => {
  const lens = frame({ x: 6, y: -5, z: 12, half: 3.3 }, 4 / 3);
  assert.ok(lens.x + lens.wide <= 7.9 + 1e-9 && lens.y - lens.half >= -5.9 - 1e-9);
  const tall = frame({ x: 0, y: 0, z: 80, half: 6.75 }, 3 / 4);
  assert.ok(tall.wide >= 6.75 * 4 / 3 - 1e-9);
  assert.equal(frame(FLAT, 4 / 3).x, 0);
});
