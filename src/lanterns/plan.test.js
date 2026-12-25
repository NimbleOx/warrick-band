import assert from "node:assert/strict";
import test from "node:test";
import { BRIDGES, MAIN, QUAY, RIVER, SITES, burst, deck, ground, release, seat, spark, string } from "./plan.js";

test("a bridge rises from the quays to its crown", () => {
  assert.equal(deck(MAIN, 0), MAIN.crown);
  assert.equal(deck(MAIN, RIVER + 7), QUAY);
  assert.ok(deck(MAIN, 10) < deck(MAIN, 4));
  assert.equal(deck(MAIN, -12), deck(MAIN, 12));
});

test("the ground is water in the river, flat on the quays and a hill behind the far bank", () => {
  assert.equal(ground(0, 0), 0);
  assert.equal(ground(0, 30), QUAY);
  assert.equal(ground(0, -30), QUAY);
  assert.ok(ground(170, -260) > 50);
  assert.ok(ground(170, -260) > ground(-300, -260));
});

test("every part gets a place of its own, with the basses on the barges", () => {
  const families = ["keys", "bass", null, "bowed", "bass", "brass", null];
  const seats = seat(families);
  assert.equal(seats[2], undefined);
  assert.equal(seats[6], undefined);
  assert.equal(seats[1].kind, "barge");
  assert.equal(seats[4].kind, "barge");
  const used = seats.filter(Boolean).map((s) => `${s.x},${s.z}`);
  assert.equal(new Set(used).size, 5);
});

test("a band larger than the plan spreads upstream instead of doubling up", () => {
  const seats = seat(Array.from({ length: SITES.length + 6 }, () => "keys"));
  assert.equal(new Set(seats.map((s) => `${s.x},${s.z}`)).size, seats.length);
});

test("lanterns leave from within their part's spot, fanned across the wind", () => {
  const site = SITES[0];
  const places = Array.from({ length: 40 }, (unused, k) => release(site, 3, k));
  for (const p of places) {
    assert.ok(Math.abs(p.x - site.x) <= 0.75);
    assert.ok(Math.abs(p.z - site.z) <= site.across);
    assert.ok(p.y >= site.y && p.y <= site.y + 0.5);
  }
  assert.deepEqual(release(site, 3, 7), places[7]);
  // Neighbouring notes are well apart, so a fast run does not stack up.
  assert.ok(Math.abs(places[1].z - places[0].z) > site.across * 0.5);
});

test("firecrackers run along a bridge parapet, just above its roadway", () => {
  const line = string(0);
  assert.ok(BRIDGES.includes(line.bridge));
  const a = spark(line, 0), b = spark(line, 1);
  assert.ok(Math.abs(a.x - line.bridge.x) <= line.bridge.width / 2);
  assert.ok(Math.abs(a.y - deck(line.bridge, a.z) - 1.6) < 1e-9);
  assert.ok(line.x < line.bridge.x); // the busiest part gets the side the camera sees
  assert.ok(Math.abs(b.z - a.z) > 1 && Math.abs(b.z - a.z) < 2);
  assert.notEqual(string(1).x, line.x);
});

test("shells break over the water, each drum in its own patch of sky", () => {
  const first = Array.from({ length: 30 }, (unused, k) => burst("shell", 0, k));
  const second = Array.from({ length: 30 }, (unused, k) => burst("shell", 1, k));
  for (const b of first.concat(second)) assert.ok(Math.abs(b.z) < RIVER && b.y > 25 && b.radius > 8);
  const mean = (list) => list.reduce((sum, b) => sum + b.x, 0) / list.length;
  assert.ok(mean(first) - mean(second) > 100);
  assert.deepEqual(burst("crackle", 2, 5), burst("crackle", 2, 5));
});
