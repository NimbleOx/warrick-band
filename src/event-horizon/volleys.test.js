import assert from "node:assert/strict";
import test from "node:test";
import { castParts } from "./parts.js";
import { planVolleys } from "./volleys.js";

const note = (start, velocity, length = 0) => ({ start, velocity, length, midi: 64 });
const plan = (notes, bars = 4, loop = false) => {
  const parts = castParts([{ name: "lead", kind: "notes", notes }], bars, .125, loop);
  return planVolleys(parts, bars, .125, loop);
};

test("a held accent fires once at its onset, never on silence, a reverse or a ghost", () => {
  assert.deepEqual(planVolleys([], 4, .125, false), []);
  const shots = plan([note(1, .12), { ...note(5, .9), reverse: true }, note(17.375, .7, 24)]);
  assert.deepEqual(shots.map(s => s.step), [17.375]);
});

test("the strongest attack wins and sustained notes break a tie", () => {
  assert.equal(plan([note(1, .55), note(6, .95)])[0].step, 6);
  assert.equal(plan([note(1, .6), note(6, .6, 4)])[0].step, 6);
  assert.equal(plan([note(1, .46)])[0].step, 1); // a softer solo
  assert.equal(plan([note(1, .46), note(36, 1)])[0].step, 36);
});

test("a quiet line gets a turn against a repeating bass drum", () => {
  const bars = 16;
  const attacks = v => Array.from({ length: bars }, (_, i) => note(i * 16, v));
  const parts = castParts([
    { name: "kick", kind: "hits", notes: attacks(1) },
    { name: "lead", kind: "notes", notes: attacks(.44) },
  ], bars, .125, false);
  const shots = planVolleys(parts, bars, .125, false);
  assert.equal(parts[shots[0].ship].label, "Kick");
  assert.ok(shots.some(s => s.ship !== shots[0].ship));
});

test("a nearby snare accent can take precedence across a half-bar boundary", () => {
  const parts = castParts([
    { name: "kick", kind: "hits", notes: [note(6,.74), note(38,.79)] },
    { name: "snare", kind: "hits", notes: [note(8,.97)] },
  ], 4, .125, false);
  const shots = planVolleys(parts, 4, .125, false);
  assert.deepEqual(shots.map(s => [s.step, parts[s.ship].label]), [[8, "Snare"], [38, "Kick"]]);
});

test("busy parts take turns, leave space and only occasionally fire together", () => {
  const bars = 20, sps = .09;
  const tracks = ["kick", "snare", "hat", "shaker", "clap"].map(name => ({
    name, kind: "hits", notes: Array.from({ length: bars * 8 }, (_, i) => note(i * 2, 1)),
  }));
  const parts = castParts(tracks, bars, sps, true);
  const shots = planVolleys(parts, bars, sps, true);
  assert.deepEqual(planVolleys(parts, bars, sps, true), shots);
  assert.equal(new Set(shots.map(s => s.ship)).size, parts.length);
  assert.ok(shots.length >= bars && shots.length <= 2 * bars);
  const duets = shots.filter((s, i) => s.step === shots[i - 1]?.step);
  assert.ok(duets.length > 0 && duets.length <= bars / 4);
  const counts = new Array(bars).fill(0);
  const last = parts.map(() => -Infinity);
  const repeated = shots.concat(shots.map(s => ({ ...s, step: s.step + bars * 16 })));
  for (const [i, { step, ship, strength }] of repeated.entries()) {
    if (i < shots.length) assert.ok(++counts[Math.floor(step / 16)] <= 2);
    assert.ok(strength > 0 && strength <= 1);
    assert.ok(step - last[ship] >= 12);
    last[ship] = step;
    if (i) assert.ok(step >= repeated[i - 1].step);
    if (i >= 2) assert.ok((step - repeated[i - 2].step) * sps >= .7);
  }
});

test("the next lap's opening shot takes priority at the seam", () => {
  const notes = [note(.25, 1), note(30.75, 1)];
  assert.equal(plan(notes, 2).length, 2);
  assert.deepEqual(plan(notes, 2, true).map(s => s.step), [.25]);
});
