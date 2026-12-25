import assert from "node:assert/strict";
import test from "node:test";
import { direct, locate } from "./route.js";

const full = {
  length: 176,
  sections: [
    { start: 0, type: "intro" }, { start: 16, type: "build" }, { start: 24, type: "drop" },
    { start: 56, type: "drop" }, { start: 72, type: "breakdown" }, { start: 96, type: "build" },
    { start: 104, type: "drop" }, { start: 136, type: "drop" }, { start: 160, type: "outro" },
  ],
};
const songs = [
  [full, 176],
  [{ length: 40, sections: [{ start: 0, type: "theme" }, { start: 24, type: "final" }] }, 40],
  [{ length: 90 }, 90],
  [{ length: 24, sections: [{ start: 0, type: "intro" }, { start: 12, type: "chorus" }, { start: 20, type: "outro" }] }, 24],
  [{}, 64],
  [{ sections: [{ start: 0, type: "groove" }] }, 64],
];

test("the mould breaks on the last big entrance", () => {
  const shot = direct(full, 176);
  assert.equal(shot.peak, 136);
  assert.equal(direct({ length: 100 }, 100).peak, 65);
  assert.equal(direct({ length: 100, sections: [{ start: 0, type: "intro" }, { start: 50, type: "verse" }, { start: 60, type: "hook" }] }, 100).peak, 60);
  assert.equal(shot(135 * 16).reveal, 0);
  assert.ok(shot(135.5 * 16).strain > 0.3);
  assert.equal(shot(136 * 16).flash, 1);
  assert.equal(shot(136 * 16).strain, 1);
  assert.equal(shot(141 * 16).strain, 0);
  assert.equal(shot((136 + shot.lift) * 16).reveal, 1);
  assert.ok(shot(150 * 16).flash < 0.01);
});

test("sections with names but no types are read from how busy the recording is", () => {
  const info = { length: 96, sections: [{ name: "Amber", start: 0 }, { name: "Warm Light", start: 8 },
    { name: "Lift", start: 40 }, { name: "Glow", start: 56 }, { name: "Ember", start: 80 }] };
  // Thin at both ends and in the lift, full in between.
  const busy = { 0: 0.3, 8: 1.3, 40: 0.5, 56: 1.4, 80: 0.4 };
  const shot = direct(info, 96, (from) => busy[from]);
  assert.equal(shot.peak, 56);
  const names = shot.keys.map(({ name }) => name);
  assert.equal(names[0], "gate");
  assert.ok(names.includes("farewell"));
  assert.ok(shot.keys.some(({ bar, name }) => bar === 40 && ["over", "high", "crane"].includes(name)), "the lift is a quiet shot");
  assert.ok(shot(95 * 16).heat < 0.2);
  // Without a recording yet, every untyped section counts as a big one.
  assert.equal(direct(info, 96).peak, 56);
});

test("the bell cools from the reveal to the last bar", () => {
  const shot = direct(full, 176);
  let last = 1;
  for (let bar = 136; bar <= 176; bar += 0.5) {
    const { heat } = shot(bar * 16);
    assert.ok(heat <= last + 1e-9 && heat >= 0);
    last = heat;
  }
  assert.ok(shot(159 * 16).heat > 0.5);
  assert.ok(last < 0.12);
});

test("the camera stays in the nave, clear of the bell, and never jumps", () => {
  for (const [info, bars] of songs) {
    const shot = direct(info, bars);
    let before;
    for (let step = 0; step <= bars * 16; step += 1) {
      const { pose } = shot(step);
      assert.ok(pose.every(Number.isFinite));
      const eye = locate(pose);
      // In front of the bell, on the ring round the moat, or up above the machines.
      const reach = Math.hypot(eye.x, eye.z), turn = Math.abs(Math.atan2(eye.x, eye.z));
      assert.ok(reach >= 14.49, "outside the moat");
      assert.ok(reach <= 16.51 || turn < 0.6 || eye.y > 19, `clear of the tiers at bar ${step / 16}`);
      assert.ok(reach <= 66.01 && eye.y >= 1.8 && eye.y <= 34);
      assert.ok(reach <= 30.6 || turn < 0.6, "never out over the top tier");
      assert.ok(pose[6] > 24 && pose[6] < 75, "a sane lens");
      if (before) assert.ok(Math.hypot(eye.x - before.x, eye.y - before.y, eye.z - before.z) < 2.2, `bar ${step / 16}`);
      before = eye;
    }
  }
});

test("a song opens and closes on the long view down the hall", () => {
  const shot = direct(full, 176);
  const first = locate(shot(0).pose), last = locate(shot(176 * 16).pose);
  assert.ok(first.z > 60 && Math.abs(first.x) < 0.01);
  assert.ok(last.z > 55);
  const close = locate(shot(136 * 16).pose);
  assert.ok(Math.hypot(close.x, close.z) < 20, "at the foot of the mould when it breaks");
});

test("a loop returns to its opening shot with the mould closed again", () => {
  const shot = direct({}, 64);
  assert.deepEqual(shot(64 * 16).pose, shot(0).pose);
  const a = locate(shot(63.99 * 16).pose), b = locate(shot(0).pose);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.2);
  assert.equal(shot(50 * 16).reveal, 1);
  assert.ok(shot(63.5 * 16).reveal < 0.01);
  assert.equal(shot(3 * 64 * 16 + 50 * 16).reveal, 1);
});

test("seeking is repeatable and reduced motion holds one framing", () => {
  const shot = direct(full, 176);
  const there = shot(1234.5);
  shot(40);
  assert.deepEqual(shot(1234.5), there);
  assert.deepEqual(shot(100, true).pose, shot(2000, true).pose);
  assert.equal(shot(140 * 16, true).reveal, 1);
});
