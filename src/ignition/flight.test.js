import assert from "node:assert/strict";
import test from "node:test";
import { ALTITUDE, createFlight, schedule } from "./flight.js";

// Gravity Well's sections.
const info = {
  bpm: 140, length: 176,
  sections: [["intro", 0], ["build", 16], ["drop", 24], ["drop", 40], ["breakdown", 56], ["build", 72], ["drop", 80],
    ["drop", 96], ["bridge", 112], ["build", 128], ["drop", 136], ["outro", 160]].map(([type, start]) => ({ type, start })),
};

test("the first drop lights the engines and the last big entrance is the burn into orbit", () => {
  const plan = schedule(info, 176);
  assert.equal(plan.ignite, 24);
  assert.equal(plan.final, 136);
  assert.equal(plan.outro, 160);
  assert.deepEqual([plan.cloud, plan.boosters, plan.fairing], [40, 80, 112]);
  assert.ok(plan.core > plan.fairing && plan.core < plan.final);
  // The breakdown and the build after it, then the bridge and its build.
  assert.deepEqual(plan.coasts, [[56, 80], [112, 136]]);
});

test("songs with other section names still find their liftoff and climax", () => {
  const overture = { bpm: 92, length: 104, sections: [["prologue", 0], ["rising", 16], ["storm", 36], ["triumph", 60], ["coda", 88]].map(([type, start]) => ({ type, start })) };
  const plan = schedule(overture, 104);
  assert.equal(plan.ignite, 36);
  assert.equal(plan.final, 60);
  assert.equal(plan.outro, 88);
  assert.ok(plan.ignite < plan.cloud && plan.cloud < plan.boosters && plan.boosters < plan.fairing && plan.fairing < plan.core);
});

test("a song without sections flies the same sequence over its length", () => {
  for (const [length, bars] of [[undefined, 64], [65, 65], [148, 148]]) {
    const plan = schedule({ bpm: 100, length }, bars);
    const order = [0, plan.ignite, plan.cloud, plan.boosters, plan.fairing, plan.core, plan.final, plan.outro, plan.deploy, bars];
    assert.deepEqual(order, order.slice().sort((a, b) => a - b));
    assert.equal(plan.loop, !length);
  }
});

test("height only ever increases, from the pad to a level orbit", () => {
  const flight = createFlight(info);
  assert.equal(flight.at(10).alt, 0);
  assert.equal(flight.at(24).alt, 0);
  let last = 0;
  for (let bar = 24; bar <= 176; bar += 0.25) {
    const { alt } = flight.at(bar);
    assert.ok(alt >= last - 1e-9, `falls at bar ${bar}`);
    last = alt;
  }
  assert.ok(Math.abs(flight.at(40).alt - ALTITUDE.cloud) < 1e-6);
  assert.ok(Math.abs(flight.at(80).alt - ALTITUDE.boosters) < 1e-6);
  assert.equal(flight.at(160).alt, ALTITUDE.orbit);
  assert.equal(flight.at(176).alt, ALTITUDE.orbit);
  // A heavy vehicle: still below the top of its tower two seconds after ignition.
  assert.ok(flight.at(24 + 2 / flight.spb).alt * 1000 < 20);
});

test("the vehicle leaves vertically and ends level, heading downrange", () => {
  const flight = createFlight(info);
  assert.equal(flight.at(25).pitch, 0);
  assert.ok(flight.at(80).pitch > 0.5 && flight.at(80).pitch < 1.3);
  assert.ok(Math.abs(flight.at(165).pitch - Math.PI / 2) < 1e-9);
  assert.ok(flight.at(170).down > flight.at(160).down);
  assert.equal(flight.at(20).down, 0);
});

test("engines burn between events and are off on a coast", () => {
  const flight = createFlight(info);
  assert.deepEqual(flight.at(20).thrust, { boosters: 0, core: 0, upper: 0 });
  assert.equal(flight.at(30).thrust.core, 1);
  assert.equal(flight.at(30).thrust.boosters, 1);
  assert.equal(flight.at(64).thrust.core, 0);
  assert.equal(flight.at(64).coast, true);
  assert.equal(flight.at(90).thrust.core, 1);
  assert.equal(flight.at(90).thrust.boosters, 0);
  assert.equal(flight.at(135.5).thrust.core, 0);
  assert.equal(flight.at(140).thrust.upper, 1);
  assert.equal(flight.at(165).thrust.upper, 0);
});

test("stages, arms and the sun follow the song", () => {
  const flight = createFlight(info);
  assert.deepEqual([10, 60, 100, 150, 170].map((bar) => flight.at(bar).stage), [0, 0, 1, 2, 3]);
  assert.equal(flight.at(10).arms, 0);
  assert.equal(flight.at(23.5).arms, 1);
  assert.ok(flight.at(30).sun < flight.at(130).sun);
  assert.ok(flight.at(135).sun < 0, "still night before the last entrance");
  assert.ok(flight.at(150).sun > 0, "the sun is up during the final burn");
  assert.ok(flight.at(24.5).since.ignite > 0 && flight.at(23).since.ignite < 0);
});

test("a seek gives the state that playing up to it would", () => {
  const flight = createFlight(info);
  const played = [];
  for (let bar = 0; bar <= 150; bar += 0.5) played.push(flight.at(bar));
  assert.deepEqual(flight.at(97.5), played[195]);
  assert.deepEqual(createFlight(info).at(97.5), played[195]);
});

test("a repeating song flies once per pass and dips to black over the seam", () => {
  const flight = createFlight({ bpm: 128 });
  assert.equal(flight.bars, 64);
  assert.deepEqual(flight.at(64 * 3 + 20), flight.at(20));
  assert.equal(flight.at(0).fade, 1);
  assert.equal(flight.at(30).fade, 0);
  assert.ok(flight.at(63.9).fade > 0.95);
  assert.equal(flight.at(1).alt, 0);
  assert.equal(flight.at(60).stage, 3);
});

test("the exhaust trail knows when the vehicle passed each height", () => {
  const flight = createFlight(info);
  const bar = flight.passed(3);
  assert.ok(Math.abs(flight.altitude(bar) - 3) < 1e-4);
  assert.ok(bar > 24 && bar < 40);
});

test("below the clouds the vehicle moves the way it points, so its exhaust stands in line behind it", () => {
  const flight = createFlight(info);
  for (const bar of [30, 34, 38]) {
    const a = flight.at(bar - 0.1), b = flight.at(bar + 0.1);
    const moving = Math.atan2(b.down - a.down, b.alt - a.alt);
    assert.ok(Math.abs(moving - flight.at(bar).pitch) < 0.03, `bar ${bar}: moving at ${moving}, pointing at ${flight.at(bar).pitch}`);
  }
});
