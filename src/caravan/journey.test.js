import assert from "node:assert/strict";
import test from "node:test";
import { plan, roles } from "./journey.js";

const hull = { length: 176, sections: [
  { start: 0, type: "intro" }, { start: 16, type: "build" }, { start: 24, type: "drop" }, { start: 56, type: "drop" },
  { start: 72, type: "breakdown" }, { start: 96, type: "build" }, { start: 104, type: "drop" }, { start: 136, type: "drop" },
  { start: 160, type: "outro" }] };

test("the song's sections give the shots: horizon, legs and climb, vigil, storm, recede", () => {
  const journey = plan(hull, 176);
  const at = (bar) => journey(bar * 16);
  assert.equal(at(2).shot, "horizon");
  assert.equal(at(17).shot, "legs");
  assert.equal(at(22).shot, "climb");
  assert.equal(at(74).shot, "vigil");
  assert.equal(at(90).shot, "lamps");
  assert.equal(at(103).shot, "swallowed");
  assert.equal(at(104).shot, "emerge");
  assert.equal(at(170).shot, "recede");
  assert.ok(at(30).shot !== at(40).shot, "a long section cuts every eight bars");
  assert.equal(at(104).u, 0);
  assert.ok(at(107).u > 0.3 && at(107).u < 0.4);
});

test("the last big entrance with room to leave is the storm, and the wall passes over the city just before it", () => {
  const journey = plan(hull, 176);
  const at = (bar) => journey(bar * 16);
  assert.equal(at(0).climax, 104);
  assert.equal(at(40).storm, 0);
  assert.ok(at(40).wall < -1000);
  assert.ok(at(80).wall < -200 && at(80).storm === 1 && at(80).dust > 0.5);
  assert.ok(at(100).wall > at(80).wall);
  assert.ok(at(103.4).wall > 20, "the city is inside");
  assert.ok(at(104).wall > -12 && at(104).wall < 12, "its bow breaks out on the downbeat");
  assert.ok(at(106).wall < -20, "and it has walked out");
  assert.equal(at(104.5).blaze, 1);
  assert.equal(at(165).storm, 0);
  assert.ok(at(170).stars > 0.5 && at(60).stars === 0);
  assert.ok(at(175).dusk > at(104).dusk && at(104).dusk > at(10).dusk);
});

test("untyped sections are read from how busy they are", () => {
  const info = { length: 80, sections: [{ name: "Signal", start: 0 }, { name: "Relay", start: 8 }, { name: "Open Water", start: 40 },
    { name: "High Tide", start: 48 }, { name: "Shore", start: 72 }] };
  const busy = Float32Array.from({ length: 80 }, (_, bar) => bar < 8 ? 0.3 : bar < 40 ? 0.9 : bar < 48 ? 0.25 : bar < 72 ? 1 : 0.3);
  assert.deepEqual(roles(info, 80, busy).map((s) => s.role), ["intro", "big", "still", "big", "outro"]);
  const journey = plan(info, 80, busy);
  assert.equal(journey(48 * 16).climax, 48);
  assert.equal(journey(42 * 16).shot, "vigil");
});

test("with no drop or chorus the storm breaks where the groove returns", () => {
  const info = { length: 128, sections: [{ start: 0, type: "intro" }, { start: 8, type: "groove" }, { start: 48, type: "breakdown" },
    { start: 64, type: "half" }, { start: 80, type: "drums" }, { start: 96, type: "groove" }, { start: 120, type: "outro" }] };
  const busy = Float32Array.from({ length: 128 }, (_, bar) => bar >= 80 && bar < 96 ? 0.5 : bar >= 96 && bar < 120 ? 1 : 0.7);
  assert.equal(plan(info, 128, busy)(0).climax, 96);
  assert.equal(plan(info, 128)(0).climax, 80, "before the recording arrives: the first return after the lull");
  assert.equal(plan({ length: 128, sections: info.sections.filter((s) => s.type !== "half" && s.type !== "breakdown") }, 128)(0).climax, 83);
});

test("a song with no sections still opens on the horizon, storms at 65% and ends walking away", () => {
  const journey = plan({ length: 100 }, 100);
  assert.equal(journey(0).shot, "horizon");
  assert.equal(journey(65 * 16).shot, "emerge");
  assert.equal(journey(63 * 16).shot, "swallowed");
  assert.equal(journey(99 * 16).shot, "recede");
  assert.deepEqual(journey(120 * 16), journey(100 * 16), "held past the end");
});

test("seeking is repeatable, a loop returns to its opening and reduced motion holds one shot", () => {
  const journey = plan({}, 64);
  assert.deepEqual(journey(700.5), journey(700.5));
  assert.deepEqual(journey(64 * 16 + 12), journey(12));
  assert.equal(journey(0).shot, "horizon");
  assert.equal(journey(0).storm, 0);
  assert.ok(Math.abs(journey(64 * 16 - 0.01).storm) < 0.01, "no storm left at the seam");
  assert.ok(Math.abs(journey(64 * 16 - 0.01).dusk - journey(0).dusk) < 0.01);
  const still = plan(hull, 176);
  for (const bar of [3, 50, 104, 170]) assert.deepEqual(still(bar * 16, true), still(0, true));
  assert.equal(still(0, true).shot, "still");
});
