import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, LIMITS, cast, familyOf, roleOf } from "./cast.js";

const note = (midi) => ({ start: 0, length: 4, velocity: 1, midi });
const hit = { start: 0, length: 0, velocity: 1 };

test("percussion is sorted by what it does to the ice", () => {
  assert.equal(roleOf({ kind: "hits", name: "kick" }), "thud");
  assert.equal(roleOf({ kind: "hits", name: "tomLow" }), "thud");
  assert.equal(roleOf({ kind: "hits", name: "snare" }), "fracture");
  assert.equal(roleOf({ kind: "hits", name: "clap" }), "fracture");
  assert.equal(roleOf({ kind: "hits", name: "hat" }), "glitter");
  assert.equal(roleOf({ kind: "hits", name: "shaker" }), "glitter");
  assert.equal(roleOf({ kind: "notes", name: "timp", sample: "timpani" }), "thud");
});

test("a bass is recognised by its recording, its name or its register", () => {
  assert.equal(roleOf({ kind: "notes", name: "upright", sample: "contrabass", notes: [note(40)] }), "bass");
  assert.equal(roleOf({ kind: "notes", name: "sub", notes: [note(70)] }), "bass");
  assert.equal(roleOf({ kind: "notes", name: "drone", notes: [note(36), note(38), note(60)] }), "bass");
  assert.equal(roleOf({ kind: "notes", name: "bassoon", sample: "bassoon", notes: [note(45)] }), "ribbon");
  assert.equal(roleOf({ kind: "notes", name: "lead", notes: [note(72)] }), "ribbon");
});

test("each family has its own colour", () => {
  assert.equal(familyOf({ sample: "violin", name: "lead" }), "strings");
  assert.equal(familyOf({ sample: "trumpet-harmon", name: "x" }), "brass");
  assert.equal(familyOf({ sample: "sax-tenor", name: "x" }), "winds");
  assert.equal(familyOf({ sample: "vibraphone", name: "lead" }), "mallets");
  assert.equal(familyOf({ sample: "guitar-nylon", name: "x" }), "plucked");
  assert.equal(familyOf({ sample: "rhodes", name: "x" }), "keys");
  assert.equal(familyOf({ sample: null, name: "pad" }), "voices");
  assert.equal(familyOf({ sample: null, name: "lead" }), "lead");
  const feet = Object.values(FAMILIES).map((f) => f.foot.join());
  assert.equal(new Set(feet).size, feet.length);
});

test("every track gets a place, and none is dropped", () => {
  const tracks = [
    { kind: "hits", name: "kick", notes: [hit] },
    { kind: "hits", name: "snare", notes: [hit] },
    { kind: "hits", name: "clap", notes: [hit] },
    { kind: "hits", name: "hat", notes: [hit] },
    { kind: "notes", name: "sub", notes: [note(36)] },
    { kind: "notes", name: "lead", notes: [note(84)] },
    { kind: "notes", name: "pad", notes: [note(60)] },
    { kind: "notes", name: "keys", sample: "piano", notes: [note(48)] },
    { kind: "notes", name: "silent", notes: [] },
  ];
  const c = cast(tracks);
  const placed = [...c.ribbons, ...c.fractures, ...c.glitters, ...c.thuds, ...c.basses].map((t) => t.track);
  assert.deepEqual(placed.sort(), [0, 1, 2, 3, 4, 5, 6, 7]);
  // Low instruments near the horizon, high ones overhead, alternating flow.
  assert.deepEqual(c.ribbons.map((r) => r.name), ["keys", "pad", "lead"]);
  assert.deepEqual(c.ribbons.map((r) => r.lane), [0, 0.5, 1]);
  assert.deepEqual(c.ribbons.map((r) => r.flow), [1, -1, 1]);
  // The two fracture tracks work different stretches of the wall.
  assert.ok(c.fractures[0].across < 0 && c.fractures[1].across > 0);
});

test("a crowd of instruments shares the last ribbon rather than losing one", () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ kind: "notes", name: `lead${i}`, notes: [note(60 + i)] }));
  const { ribbons } = cast(many);
  assert.equal(ribbons.length, 15);
  assert.equal(Math.max(...ribbons.map((r) => r.slot)), LIMITS.ribbons - 1);
  assert.ok(ribbons.every((r) => r.lane >= 0 && r.lane <= 1));
});

test("a solo piano splits into weight and two ribbons", () => {
  const notes = [note(36), note(60), note(84)];
  const c = cast([{ kind: "notes", name: "piano", sample: "piano", notes }]);
  assert.equal(c.basses.length, 1);
  assert.equal(c.ribbons.length, 2);
  assert.ok(c.ribbons.every((r) => r.family === "keys" && r.track === 0));
});
