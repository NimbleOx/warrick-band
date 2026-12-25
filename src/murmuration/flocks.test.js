import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, arrivals, assign, castFlocks, familyOf, readParts } from "./flocks.js";

const note = (start, midi, length = 2, velocity = 0.8) => ({ start, length, midi, velocity });
const run = (count, midi, every = 4) => Array.from({ length: count }, (_, i) => note(i * every, typeof midi === "function" ? midi(i) : midi));
const hits = (count, every = 4) => Array.from({ length: count }, (_, i) => ({ start: i * every, length: 0, midi: null, velocity: 0.9 }));

test("instruments are sorted into families by what was recorded, then by the song's name", () => {
  const family = (kind, name, sample = null, notes = []) => familyOf({ kind, name, sample, notes });
  assert.equal(family("hits", "kick"), "thunder");
  assert.equal(family("hits", "tomLow"), "thunder");
  assert.equal(family("hits", "snareBody"), "crack");
  assert.equal(family("hits", "clap"), "crack");
  assert.equal(family("hits", "hatOpen"), "tick");
  assert.equal(family("hits", "shaker"), "tick");
  assert.equal(family("notes", "sub"), "bass");
  assert.equal(family("notes", "bassoon", "bassoon"), "winds");
  assert.equal(family("notes", "ost", "contrabass"), "bass");
  assert.equal(family("notes", "lead", "vibraphone"), "mallets");
  assert.equal(family("notes", "bones", "trombone"), "brass");
  assert.equal(family("notes", "spiccato", "violin"), "strings");
  assert.equal(family("notes", "pad"), "voices");
  assert.equal(family("notes", "keys", "piano"), "keys");
  assert.equal(family("notes", "harp", "harpsichord"), "keys");
  assert.equal(family("notes", "lead"), "lead");
  // An unnamed synth that lives below the staff is a bass.
  assert.equal(family("notes", "growler", null, run(8, 36)), "bass");
  for (const name of new Set(["thunder", "crack", "tick", "bass", "winds", "mallets", "brass", "strings", "voices", "keys", "lead"])) {
    assert.ok(FAMILIES[name], name);
  }
});

test("every recorded track gets a sub-flock of its own, and none is too small to see", () => {
  const tracks = [
    { name: "kick", kind: "hits", notes: hits(64) },
    { name: "hat", kind: "hits", notes: hits(128, 2) },
    { name: "sub", kind: "notes", notes: run(32, 36, 8) },
    { name: "lead", kind: "notes", notes: run(96, (i) => 72 + (i * 5) % 12, 2) },
    { name: "pad", kind: "notes", notes: run(8, 60, 32) },
    { name: "silent", kind: "notes", notes: [] },
  ];
  const parts = readParts(tracks);
  assert.deepEqual(parts.map((p) => p.track), [0, 1, 2, 3, 4]);
  const flocks = castFlocks(parts);
  assert.equal(flocks.length, 5);
  assert.ok(Math.abs(flocks.reduce((sum, f) => sum + f.share, 0) - 1) < 1e-9);
  assert.ok(flocks.every((f) => f.share >= 0.02));
  // The moving line leads; it and the bass are the two largest strands.
  assert.deepEqual(flocks.filter((f) => f.lead).map((f) => f.label), ["Lead"]);
  const largest = [...flocks].sort((a, b) => b.share - a.share).slice(0, 2).map((f) => f.family).sort();
  assert.deepEqual(largest, ["bass", "lead"]);
  // The melody flies above and outside the body, the bass beneath it, and drums stay in it.
  const by = Object.fromEntries(flocks.map((f) => [f.family, f]));
  assert.ok(by.lead.high > by.bass.high && by.lead.reach > 30 && by.bass.reach === 0);
  assert.ok(by.lead.strung > 0 && by.bass.strung > 0 && by.thunder.strung === 0 && by.tick.strung === 0);
});

test("two instruments of one family keep the family's colour but can be told apart", () => {
  const flocks = castFlocks(readParts([
    { name: "guitarA", kind: "notes", sample: "guitar-acoustic", notes: run(40, 64) },
    { name: "guitarB", kind: "notes", sample: "guitar-acoustic", notes: run(40, 57) },
  ]));
  assert.equal(flocks[0].family, "strings");
  assert.equal(flocks[1].family, "strings");
  assert.notDeepEqual(flocks[0].tint, flocks[1].tint);
});

test("a solo piano is split by register so its hands can part", () => {
  const notes = [...run(20, 40), ...run(20, 60), ...run(20, 76)];
  const parts = readParts([{ name: "piano", kind: "notes", sample: "piano", notes }]);
  assert.deepEqual(parts.map((p) => p.family), ["lead", "keys", "bass"]);
  assert.ok(parts.every((p) => p.track === 0 && p.notes.length === 20));
});

test("any prefix of the birds is shared out like the whole flock", () => {
  const shares = [0.5, 0.3, 0.15, 0.05];
  const owners = assign(40000, shares);
  for (const count of [2000, 12000, 40000]) {
    const tally = [0, 0, 0, 0];
    for (let i = 0; i < count; i++) tally[owners[i]]++;
    tally.forEach((n, k) => assert.ok(Math.abs(n / count - shares[k]) < 0.01, `${count}: ${k}`));
  }
  assert.equal(assign(10, []).length, 10);
});

test("parts that open the song are in the sky; the rest arrive before their first note and by the end of the intro", () => {
  const windows = arrivals([0, 0.5, 4, 8, 40], 8);
  assert.ok(windows[0][1] < 0 && windows[1][1] < 0);
  assert.ok(windows[2][1] <= 4 && windows[3][1] <= 8);
  // A part that enters late in the song doesn't keep its birds away until then.
  assert.ok(windows[4][1] <= 10);
  for (const [from, to] of windows) assert.ok(to > from);
  assert.ok(windows[2][1] <= windows[3][1] && windows[3][1] <= windows[4][1]);
});
