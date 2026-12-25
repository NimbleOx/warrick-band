import assert from "node:assert/strict";
import test from "node:test";
import { CONSIST, MOST_CARS, carAt, castTrain, identify, parts, trainLength } from "./cast.js";

const hits = (name) => ({ name, kind: "hits", sample: null, notes: [{ start: 0, midi: null, velocity: 1 }] });
const notes = (name, sample = null, midi = 64) => ({ name, kind: "notes", sample, notes: [{ start: 0, length: 2, midi, velocity: 1 }] });
const everyone = (cast) => [...cast.cars.flatMap((car) => car.parts.map((p) => p.track)), ...cast.engine.map((e) => e.track)].sort((a, b) => a - b);

test("each kind of part finds its place on the train", () => {
  assert.equal(identify(hits("kick")).role, "kick");
  assert.equal(identify(hits("snareBody")).role, "snare");
  assert.equal(identify(hits("hatOpen")).role, "cymbal");
  assert.equal(identify(hits("hat")).role, "hat");
  assert.equal(identify(hits("congaLow")).role, "perc");
  assert.equal(identify(notes("sub", null, 36)).role, "bass");
  assert.equal(identify(notes("line", "contrabass", 40)).role, "bass");
  assert.equal(identify(notes("warmPad")).role, "pad");
  assert.deepEqual(identify(notes("tune", "violin")), { role: "melody", family: "strings" });
  assert.deepEqual(identify(notes("tune", "bassoon", 45)), { role: "melody", family: "wind" });
  assert.deepEqual(identify(notes("tune", "harpsichord")), { role: "melody", family: "keys" });
  assert.deepEqual(identify(notes("lead")), { role: "melody", family: "lead" });
});

test("every track has something of its own, exactly once", () => {
  const band = [
    hits("kick"), hits("kickBody"), hits("snare"), hits("clap"), hits("hat"), hits("crash"), hits("shaker"),
    notes("sub", null, 34), notes("reese", null, 46), notes("pad"), notes("choir"),
    notes("keys", "piano"), notes("lead"), notes("horns", "horn"), notes("strings", "violin"),
  ];
  const cast = castTrain(band);
  assert.deepEqual(everyone(cast), band.map((_, i) => i));
  const slots = cast.engine.map((e) => `${e.slot}${e.variant}`);
  assert.equal(new Set(slots).size, slots.length, "no two share a slot and a turn");
  assert.deepEqual(cast.engine.filter((e) => e.slot === "fire").map((e) => e.label), ["Sub"]);
  assert.deepEqual(cast.engine.filter((e) => e.slot === "plume").map((e) => e.label), ["Reese"]);
  assert.equal(cast.engine.filter((e) => e.slot === "sky").length, 2);
  assert.deepEqual(cast.cars.map((car) => car.kind), ["coach", "coach", "coach", "coach", "van", "brake"]);
  assert.deepEqual(cast.cars.slice(0, 4).map((car) => car.family), ["keys", "lead", "brass", "strings"]);
});

test("a big band shares carriages by family, each part keeping its own windows", () => {
  const band = Array.from({ length: 14 }, (_, i) => notes(`part${i}`, i < 8 ? "violin" : i < 11 ? "horn" : "piano"));
  const cast = castTrain(band);
  const coaches = cast.cars.filter((car) => car.kind === "coach");
  assert.ok(coaches.length <= MOST_CARS);
  assert.deepEqual(everyone(cast), band.map((_, i) => i));
  for (const car of coaches) {
    assert.equal(new Set(car.parts.map((p) => band[p.track].sample)).size, 1, "one family to a carriage");
    const taken = car.parts.flatMap((p) => Array.from({ length: p.to - p.from }, (_, k) => p.from + k));
    assert.deepEqual(taken, Array.from({ length: CONSIST.windows }, (_, k) => k), "the windows are shared out without gaps");
  }
});

test("a solo instrument's registers ride in three carriages", () => {
  const piano = { name: "piano", kind: "notes", sample: "piano", notes: Array.from({ length: 60 }, (_, i) => ({ start: i, length: 1, midi: 36 + i, velocity: 1 })) };
  const split = parts([piano]);
  assert.deepEqual(split.map((p) => p.register), ["high", "middle", "low"]);
  assert.equal(split.reduce((n, p) => n + p.notes.length, 0), 60);
  const cast = castTrain(split);
  assert.deepEqual(cast.cars.filter((car) => car.kind === "coach").map((car) => car.label), ["Piano, high", "Piano, middle", "Piano, low"]);
  assert.equal(parts([piano, hits("kick")]).length, 2, "a band is left as it is");
});

test("pads take the carriages when there is no tune, and drums alone still haul the mail", () => {
  const ambient = castTrain([notes("padLow"), notes("padHigh")]);
  assert.equal(ambient.cars.filter((car) => car.parts.length).length, 2);
  assert.equal(ambient.engine.length, 0);
  const drums = castTrain([hits("kick"), hits("snare")]);
  assert.deepEqual(drums.cars.map((car) => car.kind), ["van", "van", "van", "van", "van", "brake"]);
});

test("the train's length follows its carriages", () => {
  assert.equal(carAt(0), CONSIST.first);
  assert.ok(Math.abs(carAt(3) - carAt(2) - CONSIST.pitch) < 1e-9);
  assert.equal(trainLength(6), carAt(5) + CONSIST.car / 2);
});
