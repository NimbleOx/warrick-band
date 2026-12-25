import assert from "node:assert/strict";
import test from "node:test";
import { createScore, SLOTS } from "./score.js";

const tracks = [
  { name: "snare", kind: "hits", notes: [{ start: 4, length: null, velocity: 0.9 }, { start: 12, length: null, velocity: 0.6 }] },
  { name: "lead", kind: "notes", notes: [
    { start: 16, length: 8, velocity: 0.8, midi: 60 }, { start: 24, length: 2, velocity: 0.8, midi: 67 },
    { start: 24, length: 2, velocity: 0.5, midi: 64 }] },
  { name: "crash", kind: "hits", notes: [{ start: 40, length: null, velocity: 1, reverse: true }] },
];

test("a hit flashes at once, fades, and remembers how long ago it struck", () => {
  const { sample } = createScore(tracks, 4, 0.125, false);
  assert.equal(sample(3.9)[0].attack, 0);
  assert.ok(sample(4)[0].attack > 0.89);
  const later = sample(8)[0];
  assert.ok(later.attack < 0.01);
  assert.equal(later.age, 0.5);
  assert.equal(later.count, 1);
  assert.equal(sample(12)[0].count, 2);
});

test("each note lights its own slot, a chord lights several, and pitch sets which", () => {
  const { sample } = createScore(tracks, 4, 0.125, false);
  const held = sample(20)[1];
  const lit = [...held.slots].map((v, i) => v > 0 ? i : -1).filter((i) => i >= 0);
  assert.equal(lit.length, 1);
  assert.ok(held.slots[lit[0]] > 0.4, "a held note stays lit");
  const chord = sample(24.5)[1];
  const on = [...chord.slots].map((v, i) => v > 0.2 ? i : -1).filter((i) => i >= 0);
  assert.equal(on.length, 3, "the releasing note and the two new ones");
  assert.equal(on[2] - on[0], 7, "a fifth apart is seven lamps apart");
  assert.ok(chord.slots[on[2]] > chord.slots[on[1]], "the louder note is brighter");
  assert.ok(sample(40)[1].level < 0.01);
});

test("a reversed cymbal swells to the bar line instead of striking", () => {
  const { sample } = createScore(tracks, 4, 0.125, false);
  assert.equal(sample(40)[2].attack, 0);
  assert.ok(sample(44)[2].swell > 0 && sample(47.9)[2].swell > sample(44)[2].swell);
  assert.equal(sample(44)[2].age, Infinity);
});

test("a wide part uses every slot and a narrow one sits mid-row", () => {
  const piano = { name: "piano", kind: "notes", sample: "piano", notes: [
    { start: 0, length: 1, velocity: 1, midi: 33 }, { start: 1, length: 1, velocity: 1, midi: 100 }] };
  const wide = createScore([piano], 1, 0.125, false, [0]).sample(1.2)[0];
  assert.equal(wide.size, SLOTS);
  assert.ok(wide.slots[0] > 0 && wide.slots[SLOTS - 1] > 0);
  const drone = { name: "drone", kind: "notes", notes: [{ start: 0, length: 4, velocity: 1, midi: 50 }] };
  const narrow = createScore([drone], 1, 0.125, false).sample(1)[0];
  assert.equal(narrow.size, 5);
  assert.ok(narrow.slots[2] > 0);
});

test("seeking gives the same lights and a loop carries its tails over the seam", () => {
  const read = createScore(tracks, 4, 0.125, true);
  const copy = (parts) => parts.map((p) => ({ ...p, slots: [...p.slots] }));
  const first = copy(read.sample(24.5));
  read.sample(3);
  const again = copy(read.sample(24.5));
  assert.deepEqual(again, first);
  const lap = copy(read.sample(64 + 24.5));
  assert.deepEqual(lap.map((p) => p.slots), first.map((p) => p.slots));
  assert.ok(lap[0].count > first[0].count, "wheels keep turning the same way");
  const tail = { name: "pad", kind: "notes", notes: [{ start: 60, length: 8, velocity: 1, midi: 60 }] };
  assert.ok(createScore([tail], 4, 0.125, true).sample(2)[0].level > 0.4);
  assert.equal(createScore([tail], 4, 0.125, false).sample(2)[0].level, 0);
});

test("bar levels rank the busy bars for the journey", () => {
  const { busy, busyAt } = createScore(tracks, 4, 0.125, false);
  assert.equal(busy.length, 4);
  assert.ok(busy[1] > busy[0] && busy[3] === 0);
  assert.ok(busyAt(24) > busyAt(60));
});
