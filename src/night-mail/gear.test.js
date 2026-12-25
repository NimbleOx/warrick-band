import assert from "node:assert/strict";
import test from "node:test";
import { AXLES, CIRCUMFERENCE, CRANK, ECCENTRIC_ROD, LINK, MAIN_ROD, METRES_PER_STEP, chuff, crank, distance, linkage, tau } from "./gear.js";

const near = (a, b, slack = 1e-9) => assert.ok(Math.abs(a - b) < slack, `${a} is not ${b}`);
const apart = (p, q) => Math.hypot(p.a - q.a, p.y - q.y);

test("the drivers turn once a beat without slipping", () => {
  near(distance(4), CIRCUMFERENCE);
  near(crank(4) - crank(0), -tau);
  near(distance(16 * 8), 32 * CIRCUMFERENCE);
  assert.equal(METRES_PER_STEP * 4, CIRCUMFERENCE);
});

test("each beat finds the right piston at the front of its stroke, the left a quarter turn on", () => {
  for (const beat of [0, 1, 7, 40]) {
    const right = linkage(crank(beat * 4, 1)), left = linkage(crank(beat * 4, -1));
    near(right.crosshead.a, MAIN_ROD + CRANK);
    near(right.pin.y, 0);
    near(Math.abs(left.pin.y), CRANK);
  }
  near(linkage(crank(2, 1)).crosshead.a, MAIN_ROD - CRANK);
});

test("rods keep their length and the crosshead its stroke through a whole turn", () => {
  let low = Infinity, high = -Infinity;
  for (let step = 0; step < 4; step += 0.05) {
    const m = linkage(crank(step));
    near(apart(m.pin, m.crosshead), MAIN_ROD);
    near(apart(m.eccentric, m.foot), ECCENTRIC_ROD, 1e-6);
    near(apart(m.pivot, m.foot), LINK.tail, 1e-6);
    near(apart(m.pivot, m.block), LINK.reach);
    assert.ok(m.foot.y < m.pivot.y && m.block.y > m.pivot.y, "the link hangs from its pivot");
    near(m.pins[0].a - m.pins[2].a, AXLES[0] - AXLES[2]);
    assert.equal(m.crosshead.y, 0);
    low = Math.min(low, m.crosshead.a);
    high = Math.max(high, m.crosshead.a);
  }
  near(high - low, 2 * CRANK, 1e-3);
});

test("the exhaust beats four times a turn, on the sixteenths", () => {
  for (const step of [0, 1, 2, 3, 64]) assert.equal(chuff(step), 1);
  assert.ok(chuff(0.5) < 0.1 && chuff(0.9) < chuff(0.5));
});
