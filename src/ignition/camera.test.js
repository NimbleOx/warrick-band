import assert from "node:assert/strict";
import test from "node:test";
import { createCamera, cutList } from "./camera.js";
import { createFlight } from "./flight.js";

const info = {
  bpm: 140, length: 176,
  sections: [["intro", 0], ["build", 16], ["drop", 24], ["drop", 40], ["breakdown", 56], ["build", 72], ["drop", 80],
    ["drop", 96], ["bridge", 112], ["build", 128], ["drop", 136], ["outro", 160]].map(([type, start]) => ({ type, start })),
};

test("the shots cover the song without gaps, slivers or overlaps", () => {
  for (const song of [info, { bpm: 128 }, { bpm: 84, length: 65 }, { bpm: 92, length: 104, sections: [{ type: "prologue", start: 0 }, { type: "storm", start: 36 }, { type: "triumph", start: 60 }, { type: "coda", start: 88 }] }]) {
    const plan = createFlight(song);
    const shots = cutList(plan);
    assert.equal(shots[0].start, 0);
    assert.equal(shots.at(-1).end, plan.bars);
    shots.forEach((shot, i) => {
      assert.ok(shot.end - shot.start >= 1, `${shot.name} is ${shot.end - shot.start} bars`);
      if (i) assert.equal(shot.start, shots[i - 1].end);
    });
  }
});

test("each event of the flight has its own shot, cut on the bar", () => {
  const plan = createFlight(info);
  const shot = createCamera(plan);
  assert.equal(shot(24).name, "ignition");
  assert.equal(shot(24).start, 24);
  assert.equal(shot(23.5).name, "engines");
  assert.equal(shot(22).name, "arms");
  assert.equal(shot(plan.cloud).name, "cloudBreak");
  assert.equal(shot(plan.boosters + 0.5).name, "boosterSep");
  assert.equal(shot(plan.fairing + 1).name, "fairing");
  assert.equal(shot(plan.core + 0.2).name, "coreSep");
  assert.equal(shot(plan.final).name, "sunrise");
  assert.equal(shot(plan.final).start, plan.final);
  assert.equal(shot(plan.outro).name, "deploy");
  assert.equal(shot(175).name.startsWith("payload"), true);
  assert.equal(shot(0).name, "padWide");
});

test("progress runs from 0 to 1 through a shot, and takes alternate", () => {
  const shot = createCamera(createFlight(info));
  const first = shot(0), half = shot(2), next = shot(4);
  assert.equal(first.u, 0);
  assert.equal(half.u, 0.5);
  assert.equal(half.name, first.name);
  assert.notEqual(next.name, first.name);
  const chases = [34, 50, 58].map((bar) => shot(bar)).filter((s) => s.name === "chase").map((s) => s.take);
  assert.equal(new Set(chases).size, chases.length);
});

test("a seek opens on the shot that was running there", () => {
  const plan = createFlight(info);
  const a = createCamera(plan), b = createCamera(plan);
  for (let bar = 0; bar < 100; bar += 3.5) a(bar);
  assert.deepEqual(a(101.25), b(101.25));
});

test("reduced motion holds one composition for each part of the flight", () => {
  const plan = createFlight(info);
  const shot = createCamera(plan);
  const names = new Set();
  for (let bar = 0; bar <= 176; bar += 0.5) {
    const held = shot(bar, true);
    assert.equal(held.u, 0.5);
    assert.equal(held.calm, true);
    names.add(held.name);
  }
  assert.deepEqual([...names], ["padWide", "chase", "payloadWide"]);
});

test("a repeating song returns to its opening shot", () => {
  const plan = createFlight({ bpm: 128 });
  const shot = createCamera(plan);
  assert.deepEqual(shot(64 * 2 + 1), shot(1));
  assert.equal(shot(64 * 5).name, "padWide");
});
