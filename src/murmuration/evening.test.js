import assert from "node:assert/strict";
import test from "node:test";
import { direct, moodOf, plan } from "./evening.js";
import { heightAt } from "./ground.js";
import { palette, shoot, sunDirection, wheel } from "./wheel.js";

const info = {
  length: 176, bpm: 170,
  sections: [
    { type: "intro", start: 0 }, { type: "build", start: 16 }, { type: "drop", start: 24 }, { type: "drop", start: 56 },
    { type: "breakdown", start: 72 }, { type: "build", start: 96 }, { type: "drop", start: 104 }, { type: "drop", start: 136 },
    { type: "outro", start: 160 },
  ],
};

test("section names are read for their mood, whatever the song calls them", () => {
  assert.equal(moodOf("intro"), "arrive");
  assert.equal(moodOf("build"), "build");
  assert.equal(moodOf("drop2"), "peak");
  assert.equal(moodOf("chorus"), "peak");
  assert.equal(moodOf("breakdown"), "loose");
  assert.equal(moodOf("bridge"), "loose");
  assert.equal(moodOf("crevasse"), "loose");
  assert.equal(moodOf("outro"), "roost");
  assert.equal(moodOf("coda"), "roost");
  assert.equal(moodOf("verse"), "cruise");
  assert.equal(moodOf(undefined), "cruise");
});

test("the falcon strikes on the last big entrance that leaves room to re-form", () => {
  const shape = plan(info, 176);
  assert.equal(shape.introEnd, 16);
  assert.equal(shape.climax, 136);
  assert.equal(shape.outro, 160);
  // A drop in the last fifth of the song is too late; the one before it is used.
  const late = plan({ length: 100, sections: [{ type: "intro", start: 0 }, { type: "drop", start: 48 }, { type: "chorus", start: 58 }, { type: "drop", start: 96 }] }, 100);
  assert.equal(late.climax, 58);
  // A long first section that isn't an introduction doesn't hold the wide shot.
  const head = plan({ length: 162, sections: [{ type: "head", start: 0 }, { type: "hornSolo", start: 32 }, { type: "tag", start: 150 }] }, 162);
  assert.equal(head.introEnd, 8);
  assert.deepEqual(head.cuts.slice(0, 2), [{ bar: 0, shot: "wide" }, { bar: 8, shot: "low" }]);
  // Unmarked songs peak at about 65%, on a four-bar line.
  assert.equal(plan({ length: 80 }, 80).climax, 52);
  assert.equal(plan({}, 64).climax, 40);
});

test("the camera goes wide, low over the water, up inside the flock for the dive, and back for dusk", () => {
  const { cuts, climax, climb } = plan(info, 176);
  const shots = cuts.map((c) => c.shot);
  assert.equal(shots[0], "wide");
  assert.ok(shots.includes("low"));
  assert.equal(shots.at(-1), "dusk");
  const inside = cuts.find((c) => c.shot === "inside");
  assert.equal(inside.bar, climb);
  assert.ok(climb < climax && climax - climb <= 8);
  for (let i = 1; i < cuts.length; i++) assert.ok(cuts[i].bar > cuts[i - 1].bar);

  const evening = direct(info, 176);
  const at = (bar) => evening(bar * 16);
  assert.equal(at(4).weights.wide, 1);
  assert.ok(at(40).weights.low > 0.99);
  assert.ok(at(climax).weights.inside > 0.99);
  assert.ok(at(climax + 0.5).weights.inside > 0.99);
  assert.ok(at(170).weights.dusk > 0.99);
  // Weights always describe one camera.
  for (let bar = 0; bar <= 176; bar += 0.5) {
    const total = Object.values(at(bar).weights).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 1) < 1e-9, `bar ${bar}`);
  }
});

test("builds draw the flock in, breakdowns let it go, and it balls up for the falcon", () => {
  const evening = direct(info, 176);
  const gather = (bar) => evening(bar * 16).gather;
  assert.ok(gather(23.5) > gather(17) + 0.3);
  assert.ok(gather(84) < 0.15);
  assert.ok(gather(40) > 0.6);
  assert.ok(gather(135.9) > 0.9);
  assert.ok(evening(135 * 16).dive < 0 && evening(137 * 16).dive === 1);
});

test("the sun goes down with the song and the birds go down to roost in the outro", () => {
  const evening = direct(info, 176);
  const at = (bar) => evening(bar * 16);
  assert.ok(at(0).sun > 6 && at(0).dusk === 0 && at(0).roost === 0);
  assert.ok(at(100).sun > 2 && at(100).sun < 5 && at(100).roost === 0);
  for (let bar = 1; bar <= 176; bar++) assert.ok(at(bar).sun <= at(bar - 1).sun + 1e-9);
  assert.ok(at(159).roost === 0 && at(168).roost > 0.4 && at(176).roost === 1);
  assert.ok(at(176).sun < 0 && at(176).dusk > 0.5);
  assert.equal(at(0).arrive, 0);
  assert.equal(at(16).arrive, 1);
  // Past the end holds the last frame.
  assert.deepEqual(at(190), at(176));
});

test("a looping song never lands and returns to its opening composition", () => {
  const evening = direct({ bpm: 120 }, 64);
  assert.equal(evening.plan.outro, Infinity);
  const a = evening(0), b = evening(64 * 16), c = evening(64 * 16 + 300);
  assert.equal(b.lap, 1);
  for (const key of ["bar", "sun", "dusk", "roost", "gather", "dive"]) assert.equal(a[key], b[key], key);
  assert.equal(a.weights.wide, 1);
  assert.ok(evening(63.9 * 16).weights.wide > 0.99);
  assert.equal(c.roost, 0);
  assert.deepEqual(evening(300).weights, c.weights);
  assert.ok(Math.abs(Math.sin(a.drift) - Math.sin(evening(64 * 16 - 1e-6).drift)) < 1e-4);
  // The dive comes round every lap.
  assert.equal(evening(40 * 16).dive, 0);
  assert.equal(evening((64 + 40) * 16).dive, 0);
});

test("reduced motion holds one composition for the whole song", () => {
  const evening = direct(info, 176);
  const flock = wheel(10, 1, 0.4);
  const still = shoot(evening(0, true), flock);
  for (let bar = 8; bar <= 176; bar += 8) {
    const e = evening(bar * 16, true);
    assert.deepEqual(e.weights, { ...Object.fromEntries(Object.keys(e.weights).map((k) => [k, 0])), wide: 1 });
    const shot = shoot({ ...e, drift: 0, arrive: 0 }, flock);
    assert.deepEqual(shot.fov, still.fov);
  }
});

test("ground cameras stand over open water and the flock stays above the reeds", () => {
  const evening = direct(info, 176);
  for (let bar = 0; bar <= 176; bar += 1) {
    const e = evening(bar * 16);
    const flock = wheel(bar * 1.4, bar * 0.2, e.gather);
    const shot = shoot(e, flock);
    assert.ok(shot.eye[1] > 0.4, `bar ${bar} under water`);
    if (shot.eye[1] < 4) assert.ok(heightAt(shot.eye[0], shot.eye[2]) < 0.05, `bar ${bar} in the reeds at ${shot.eye}`);
    assert.ok(shot.fov > 30 && shot.fov < 70);
    assert.ok(flock.core[1] > 25, `bar ${bar} flock at ${flock.core[1]}`);
  }
});

test("the light follows the sun down", () => {
  const high = palette(9), low = palette(1), gone = palette(-4);
  const luma = ([r, g, b]) => 0.2 * r + 0.7 * g + 0.1 * b;
  assert.ok(luma(high.light) > luma(low.light) && luma(low.light) > luma(gone.light));
  assert.equal(gone.disc, 0);
  assert.equal(high.disc, 1);
  // Lower is redder.
  assert.ok(low.light[0] / low.light[2] > high.light[0] / high.light[2]);
  assert.deepEqual(palette(40), palette(9));
  const [x, y, z] = sunDirection(5);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9 && y > 0 && z < 0 && x < 0);
});
