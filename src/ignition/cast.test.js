import assert from "node:assert/strict";
import test from "node:test";
import { CAPACITY, castTracks, familyOf } from "./cast.js";

const notes = (...midis) => midis.map((midi, i) => ({ start: i * 4, length: 2, velocity: 0.8, midi }));
const hits = { kind: "hits", notes: [{ start: 0, length: 0, velocity: 1 }] };
const track = (name, sample, ...midis) => ({ name, sample: sample ?? null, kind: "notes", notes: notes(...midis) });

test("drums go to the engines, the thrusters and the lights", () => {
  const family = (name) => familyOf({ ...hits, name })[0];
  assert.equal(family("kickBody"), "kick");
  assert.equal(family("bassDrum"), "kick");
  assert.equal(family("cajonBass"), "kick");
  assert.equal(family("snareNoise"), "snare");
  assert.equal(family("claps"), "snare");
  assert.equal(family("hatOpen"), "hat");
  assert.equal(family("ride"), "hat");
  assert.equal(family("shaker"), "hat");
  assert.equal(family("congaLow"), "skin");
  assert.equal(family("tomSynth"), "skin");
  assert.equal(family("crash"), "wash");
  assert.equal(family("downlifter"), "wash");
});

test("the recorded instrument decides before the part's name", () => {
  assert.deepEqual(familyOf(track("lead", "vibraphone", 72)), ["band", "mallet"]);
  assert.deepEqual(familyOf(track("stabs", "trumpet", 70)), ["trail", "brass"]);
  assert.deepEqual(familyOf(track("chords", "piano", 60)), ["band", "keys"]);
  assert.deepEqual(familyOf(track("pad", "strings", 60)), ["sky", "pad"]);
  assert.deepEqual(familyOf(track("hornPad", "horn", 60)), ["sky", "pad"]);
  assert.deepEqual(familyOf(track("spiccato", "strings-spiccato", 60)), ["band", "pluck"]);
  assert.deepEqual(familyOf(track("cellos", "strings", 48)), ["trail", "strings"]);
  assert.deepEqual(familyOf(track("flute", "flute", 80)), ["trail", "wind"]);
  assert.deepEqual(familyOf(track("timpani", "timpani", 45)), ["skin", "timpani"]);
});

test("basses split into the sub that drives the engines and the mid-range that shapes the flame", () => {
  assert.equal(familyOf(track("sub", null, 30))[0], "sub");
  assert.equal(familyOf(track("basses", "contrabass", 34))[0], "sub");
  assert.equal(familyOf(track("bass", "bass-electric", 40))[0], "sub");
  assert.equal(familyOf(track("reese", null, 45))[0], "mid");
  assert.equal(familyOf(track("growlLayer", null, 50))[0], "mid");
  assert.equal(familyOf(track("bass", null, 48, 50, 52))[0], "mid");
  assert.equal(familyOf(track("arpSynth", null, 70))[0], "band");
  assert.equal(familyOf(track("lead", null, 70))[0], "trail");
  assert.equal(familyOf(track("voices", null, 66))[0], "sky");
});

test("every track gets a place, and the lowest bass takes the engines when there is no sub", () => {
  const cast = castTracks([
    { ...hits, name: "kick" }, { ...hits, name: "snare" }, track("bass", null, 46, 48, 50), track("wobble", null, 50),
    track("pad", null, 60), track("lead", null, 72),
  ]);
  assert.equal(cast.length, 6);
  assert.deepEqual(cast.map((part) => part.family), ["kick", "snare", "sub", "mid", "sky", "trail"]);
  for (const part of cast) {
    assert.equal(part.slot, 0);
    assert.equal(part.shared, false);
    assert.equal(part.color.length, 3);
    assert.ok(part.label);
  }
});

test("rings of lights are ordered by register, and extra parts share once a family is full", () => {
  const cast = castTracks([track("celesta", "glockenspiel", 90), track("piano", "piano", 60), track("harp", "harp", 75)]);
  assert.deepEqual(cast.map((part) => part.slot), [2, 0, 1]);
  const many = castTracks(Array.from({ length: CAPACITY.trail + 2 }, (_, i) => track("lead" + i, null, 60 + i)));
  assert.equal(many.filter((part) => part.shared).length, 2);
  assert.ok(many.every((part) => part.slot < CAPACITY.trail));
  assert.equal(new Set(many.filter((part) => !part.shared).map((part) => part.slot)).size, CAPACITY.trail);
});

test("instruments of one kind are told apart by colour", () => {
  const cast = castTracks([track("violins", "strings", 76), track("cellos", "strings", 48), track("horns", "horn", 60)]);
  const colors = new Set(cast.map((part) => part.color.map((c) => c.toFixed(2)).join()));
  assert.equal(colors.size, 3);
});

test("a solo piano is split so its left hand still drives the engines", () => {
  const solo = { name: "piano", sample: "piano", kind: "notes", notes: notes(36, 48, 60, 64, 76, 88) };
  const cast = castTracks([solo]);
  assert.deepEqual(cast.map((part) => part.family), ["sub", "band", "trail"]);
  assert.deepEqual(cast.map((part) => part.source.notes.length), [2, 2, 2]);
  assert.ok(cast.every((part) => part.track === 0));
});
