import assert from "node:assert/strict";
import test from "node:test";
import { chart, placeOf, route, shot } from "./flight.js";
import { macro } from "./world.js";

const hull = {
  bpm: 170, length: 176,
  sections: [["intro", 0], ["build", 16], ["drop", 24], ["drop", 56], ["breakdown", 72], ["build", 96], ["drop", 104], ["drop", 136], ["outro", 160]]
    .map(([type, start]) => ({ type, start })),
};

test("sections become the legs of the flight", () => {
  const at = chart(hull);
  const place = (bar) => at(bar * 16).place;
  assert.deepEqual([0, 15, 17, 60, 80, 100, 130, 137, 159, 161, 176].map(place),
    ["approach", "approach", "climb", "climb", "eye", "climb", "climb", "above", "above", "drift", "drift"]);
  assert.equal(placeOf("bridge"), "eye");
  assert.equal(placeOf("verse"), "climb");
});

test("the breakout is the last big entrance that leaves time to fly away", () => {
  const at = chart(hull);
  // Bar 136 is at 77% of the song; the drop at 104 is earlier, so it loses.
  assert.equal(at(135.9 * 16).place, "climb");
  assert.equal(at(136 * 16).place, "above");
  assert.ok(at(135 * 16).rising > 0.4 && at(135 * 16).veil > 0.4);
  assert.equal(at(120 * 16).rising, 0);
  // Out of the cloud within half a bar, and all the way up after three.
  assert.equal(at(136.5 * 16).veil, 0);
  assert.equal(at(139 * 16).emerged, 1);
  assert.ok(at(136.2 * 16).emerged < 0.1);
});

test("a section that a build lets go into counts as a big entrance", () => {
  const info = { length: 144, sections: [["intro", 0], ["groove", 16], ["breakdown", 64], ["build", 80], ["main", 88], ["outro", 120]].map(([type, start]) => ({ type, start })) };
  const at = chart(info);
  assert.equal(at(87 * 16).place, "climb");
  assert.equal(at(88 * 16).place, "above");
});

test("the veil closes on every change of place and nowhere else", () => {
  const at = chart(hull);
  for (const bar of [16, 72, 96, 136, 160]) assert.ok(at(bar * 16).veil > 0.999, `bar ${bar}`);
  for (const bar of [0, 8, 40, 56, 84, 104, 120, 150, 176]) assert.equal(at(bar * 16).veil, 0, `bar ${bar}`);
});

test("the climb gains height only on climbing legs, and tops out at the breakout", () => {
  const at = chart(hull);
  let last = 0;
  for (let bar = 0; bar <= 136; bar++) {
    const { climb, place } = at(bar * 16);
    assert.ok(climb >= last - 1e-9);
    if (place === "eye") assert.equal(climb, at(72 * 16).climb);
    last = climb;
  }
  assert.ok(Math.abs(at(135.99 * 16).climb - 1) < 0.01);
});

test("an unmarked song still approaches, breaks out at 65% and drifts away", () => {
  const at = chart({ length: 100 });
  assert.equal(at(0).place, "approach");
  assert.equal(at(5 * 16).place, "climb");
  assert.equal(at(64 * 16).place, "climb");
  assert.equal(at(65 * 16).place, "above");
  assert.equal(at(99 * 16).place, "drift");
});

test("a looping song returns to its opening composition", () => {
  const at = chart({ sections: [{ type: "groove", start: 0 }, { type: "break", start: 32 }, { type: "groove", start: 40 }] }, 64);
  assert.deepEqual(at(0), at(64 * 16));
  assert.deepEqual(at(700.5), at(64 * 16 + 700.5));
  assert.equal(at(0).place, "approach");
  assert.equal(at(36 * 16).place, "eye");
  // The storm wall is already in clear view on the first bar: the veil
  // closes and opens again in the two bars before it.
  assert.equal(at(0).veil, 0);
  assert.ok(at(63 * 16).veil > 0.999);
  assert.equal(at(63.5 * 16).place, "approach");
  assert.ok(Math.abs(at(63.99 * 16).bar - at(0).bar) < 0.02);
});

test("reduced motion holds one shot per place", () => {
  const at = chart(hull);
  for (let bar = 25; bar < 70; bar++) {
    const { bar: into, u } = at(bar * 16, true);
    assert.deepEqual([into, u], [0, 0.5]);
  }
});

test("the ship flies in clear air whenever the veil is open", () => {
  const at = chart(hull);
  for (let step = 0; step <= 176 * 16; step += 24) {
    const leg = at(step);
    if (leg.veil > 0.02) continue;
    const { pos } = route(leg, step * 15 / 170);
    assert.ok(pos.every(Number.isFinite));
    assert.ok(macro(...pos) < 0.25, `in cloud at bar ${step / 16} (${leg.place})`);
  }
});

test("camera moves are continuous through each cycle and across its end", () => {
  for (const place of ["approach", "climb", "eye", "above", "drift"]) {
    let last = shot(place, -0.01);
    for (let bar = 0; bar < 60; bar += 0.01) {
      const next = shot(place, bar);
      assert.ok(Math.abs(next.az - last.az) < 0.5 && Math.abs(next.dist - last.dist) < 0.01, `${place} at bar ${bar.toFixed(2)}`);
      last = next;
    }
  }
});
