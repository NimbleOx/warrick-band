import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, familyOf, paperOf } from "./families.js";

const of = (name, sample = null, kind = "notes") => familyOf({ name, sample, kind });

test("drums are sorted into shells, crackles, willows and sparklers", () => {
  assert.equal(of("kick", null, "hits"), "shell");
  assert.equal(of("tomLow", null, "hits"), "shell");
  assert.equal(of("snareBody", null, "hits"), "crackle");
  assert.equal(of("clap", null, "hits"), "crackle");
  assert.equal(of("crash", null, "hits"), "willow");
  assert.equal(of("hatOpen", null, "hits"), "sparkler");
  assert.equal(of("congaHigh", null, "hits"), "sparkler");
});

test("the recorded instrument decides before the name the song gave it", () => {
  assert.equal(of("lead", "vibraphone"), "mallets");
  assert.equal(of("pad", "violin"), "bowed");
  assert.equal(of("chords", "piano"), "keys");
  assert.equal(of("hornPad", "french-horn"), "brass");
  assert.equal(of("bassoon", "bassoon"), "winds");
  assert.equal(of("contrabass", "contrabass"), "bowed");
});

test("a synthesizer goes by its name", () => {
  assert.equal(of("sub"), "bass");
  assert.equal(of("reese"), "bass");
  assert.equal(of("pad"), "voices");
  assert.equal(of("pluck"), "plucked");
  assert.equal(of("lead"), "lead");
  assert.equal(of("arp"), "lead");
});

test("two parts of one family fly the same shape in different shades", () => {
  const a = paperOf("plucked", 0), b = paperOf("plucked", 1);
  assert.equal(a.shape, b.shape);
  assert.notDeepEqual(a.color, b.color);
  assert.deepEqual(a.color.map((c) => +c.toFixed(3)), FAMILIES.plucked.color);
  for (const c of b.color) assert.ok(c >= 0 && c <= 1);
  assert.equal(new Set(Object.values(FAMILIES).map((f) => f.shape)).size, Object.keys(FAMILIES).length);
});
