import assert from "node:assert/strict";
import test from "node:test";
import { STILL, direct, storyboard } from "./director.js";

const info = {
  bpm: 170, length: 176,
  sections: [
    { start: 0, type: "intro" }, { start: 16, type: "build" }, { start: 24, type: "drop" }, { start: 56, type: "drop" },
    { start: 72, type: "breakdown" }, { start: 88, type: "build" }, { start: 96, type: "drop" }, { start: 128, type: "drop" },
    { start: 160, type: "outro" },
  ],
};
const shots = (board) => board.map((s) => `${s.start}:${s.shot}`).join(" ");

test("each section gets a shot by its type, and the last big entrance gets the pull-back", () => {
  assert.equal(shots(storyboard(info, 176)), "0:quay 16:roofs 24:wide 56:axis 72:water 88:roofs 96:wide 128:pull 160:stars");
});

test("an entrance too near the end to be looked at is passed over", () => {
  const late = { ...info, sections: [...info.sections.slice(0, 8), { start: 150, type: "drop" }, { start: 168, type: "outro" }] };
  const board = storyboard(late, 176);
  assert.equal(board.find((s) => s.shot === "pull").start, 128);
  assert.equal(board.find((s) => s.start === 150).shot, "aloft");
});

test("a song with no marked sections follows the same arc by proportion", () => {
  const board = storyboard({ bpm: 100, length: 100 }, 100);
  assert.equal(shots(board), "0:quay 12:river 30:roofs 44:bridge 65:pull 90:stars");
  assert.equal(shots(storyboard({ bpm: 100 }, 64)), "0:quay 8:river 19:roofs 28:bridge 42:pull");
});

test("the intro is down on the quay and the pull-back ends far up the river", () => {
  const shoot = direct(info, 176);
  const intro = shoot(4 * 16);
  assert.equal(intro.shot, "quay");
  assert.ok(intro.eye[1] < 6 && intro.eye[2] > 24);
  const build = shoot(22 * 16);
  assert.ok(build.eye[1] > intro.eye[1] + 8);
  const climax = shoot(159 * 16);
  assert.equal(climax.shot, "pull");
  // Far up the river, clear of the bridges and out over the water that mirrors the sky.
  assert.ok(climax.eye[0] < intro.eye[0] - 150 && climax.eye[1] > 12 && Math.abs(climax.eye[2]) < 24);
  for (const bar of [30, 60, 80, 100, 130]) assert.ok(shoot(bar * 16).eye[0] > climax.eye[0]);
});

test("the camera moves in bars: the same position always gives the same frame", () => {
  const shoot = direct(info, 176);
  const there = shoot(1234.5);
  shoot(40);
  shoot(2700);
  assert.deepEqual(shoot(1234.5), there);
});

test("a shot glides in from the one before instead of cutting", () => {
  const shoot = direct(info, 176);
  const before = shoot(16 * 16 - 0.01), just = shoot(16 * 16 + 0.01);
  for (let i = 0; i < 3; i++) assert.ok(Math.abs(before.eye[i] - just.eye[i]) < 0.01);
  const pulling = [128, 136, 144, 152, 159].map((bar) => shoot(bar * 16).eye[0]);
  for (let i = 1; i < pulling.length; i++) assert.ok(pulling[i] < pulling[i - 1]);
});

test("the outro lets go of the sky, and only the outro", () => {
  const shoot = direct(info, 176);
  assert.equal(shoot(159 * 16).outro, 0);
  assert.ok(shoot(168 * 16).outro > 0.3 && shoot(168 * 16).outro < 0.7);
  assert.ok(shoot(176 * 16).outro > 0.999);
  assert.equal(shoot(9999 * 16).outro, shoot(176 * 16).outro); // the transport parks on the last bar
});

test("a loop comes home to its first frame", () => {
  const shoot = direct({ bpm: 120 }, 64);
  const first = shoot(0), last = shoot(64 * 16 - 0.001), next = shoot(64 * 16 + 4);
  for (let i = 0; i < 3; i++) {
    assert.ok(Math.abs(first.eye[i] - last.eye[i]) < 0.01);
    assert.ok(Math.abs(first.aim[i] - last.aim[i]) < 0.01);
  }
  assert.deepEqual(next.eye, shoot(4).eye);
  assert.equal(shoot(50 * 16).outro, 0);
});

test("reduced motion holds one wide frame for the whole song", () => {
  const shoot = direct(info, 176);
  for (const bar of [0, 40, 140, 170]) {
    const still = shoot(bar * 16, true);
    assert.deepEqual(still.eye, STILL.eye);
    assert.deepEqual(still.aim, STILL.aim);
  }
  assert.ok(shoot(170 * 16, true).outro > 0); // the sky still drifts off at the end
});

test("every frame has a focus, and it racks smoothly from cut to cut", () => {
  const camera = direct(info, 176);
  let before = camera(0);
  for (let step = 0; step <= 176 * 16; step++) {
    const now = camera(step);
    assert.ok(now.focus > 3 && now.aperture >= 0 && now.aperture < 8, `bar ${step / 16}: focus ${now.focus}, aperture ${now.aperture}`);
    assert.ok(Math.abs(now.focus - before.focus) < 4, `focus jumps at bar ${step / 16}`);
    before = now;
  }
});
