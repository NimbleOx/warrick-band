import assert from "node:assert/strict";
import test from "node:test";
import { BAR, createRoute } from "./route.js";
import { RIGS, direct, storyboard } from "./shots.js";

const song = {
  bpm: 170, length: 176,
  sections: [
    { type: "intro", start: 0 }, { type: "build", start: 16 }, { type: "drop", start: 24 }, { type: "drop", start: 56 },
    { type: "breakdown", start: 72 }, { type: "build", start: 96 }, { type: "drop", start: 104 }, { type: "drop", start: 136 },
    { type: "outro", start: 160 },
  ],
};
const LENGTH = 150;

test("the cut list covers the song in whole bars, each shot in its own country", () => {
  const route = createRoute(song);
  const shots = storyboard(route, song.bpm);
  assert.equal(shots[0].start, 0);
  assert.equal(shots.at(-1).end, song.length);
  shots.forEach((shot, i) => {
    assert.ok(Number.isInteger(shot.start) && shot.end > shot.start);
    if (i) assert.equal(shot.start, shots[i - 1].end);
    assert.ok(RIGS[shot.rig], shot.rig);
    for (let bar = shot.start; bar < shot.end; bar++) assert.equal(route.kindAt(bar), shot.kind);
  });
});

test("the viaduct gets the burst from the tunnel and then the whole train in view", () => {
  const route = createRoute(song);
  const shots = storyboard(route, song.bpm);
  const at = (bar) => shots.find((s) => bar >= s.start && bar < s.end);
  assert.equal(at(135).rig, "footplate");
  assert.equal(at(136).rig, "burst");
  assert.equal(at(141).rig, "aerial");
  assert.equal(at(141).end - at(141).start, 8, "the wide shot is held");
  assert.equal(at(175).rig, "farewell");
  assert.equal(at(0).rig, "platform");
});

test("a seek lands in the same place as playing up to it", () => {
  const route = createRoute(song);
  const shoot = direct(route, song.bpm, LENGTH);
  const a = shoot(142.25 * 16, false);
  shoot(10 * 16, false);
  assert.deepEqual(shoot(142.25 * 16, false), a);
  assert.equal(a.rig, "aerial");
  assert.ok(a.t > 0 && a.t < 1);
});

test("a camera standing by the line stays put while the train goes by", () => {
  const route = createRoute(song);
  const shoot = direct(route, song.bpm, LENGTH);
  const early = shoot(24.5 * 16, false), late = shoot(27.5 * 16, false);
  assert.equal(early.rig, "passing");
  assert.equal(early.eye.s, late.eye.s);
  assert.ok(early.look.s < early.eye.s && late.look.s > late.eye.s, "it pans as the engine passes");
  // One that rides keeps its distance from the engine.
  const riding = shoot(9 * 16, false), later = shoot(11 * 16, false);
  assert.equal(riding.rig, "wheels");
  assert.ok(Math.abs((later.eye.s - riding.eye.s) - 2 * BAR) < 3);
});

test("reduced motion holds one steady shot for the whole song", () => {
  const route = createRoute(song);
  const shoot = direct(route, song.bpm, LENGTH);
  const still = shoot(0, true);
  for (let bar = 0; bar <= song.length; bar += 7) {
    const view = shoot(bar * 16, true);
    assert.equal(view.rig, "steady");
    assert.equal(view.fov, still.fov);
    assert.ok(Math.abs((view.eye.s - bar * BAR) - still.eye.s) < 1e-6, "the same distance ahead of the engine");
    assert.deepEqual([view.eye.side, view.eye.up], [still.eye.side, still.eye.up]);
  }
});

test("a loop comes back to its opening composition", () => {
  const loop = { bpm: 120 };
  const route = createRoute(loop, 64);
  const shoot = direct(route, loop.bpm, LENGTH);
  assert.deepEqual(shoot(64 * 16, false), shoot(0, false));
  assert.deepEqual(shoot(64 * 16 + 100.5, false), shoot(100.5, false));
  assert.equal(shoot(0, false).rig, "platform");
  assert.equal(storyboard(route, loop.bpm).at(-1).kind, "station");
});

test("slow songs cut sooner and fast ones hold longer", () => {
  const cuts = (bpm) => storyboard(createRoute({ ...song, bpm }), bpm).length;
  assert.ok(cuts(60) > cuts(120));
  assert.ok(cuts(120) > cuts(190));
});
