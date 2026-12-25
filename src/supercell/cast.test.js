import assert from "node:assert/strict";
import test from "node:test";
import { SLOTS, castStorm, kindOf } from "./cast.js";

const hit = (name, start = 0) => ({ name, kind: "hits", sample: "drums", notes: [{ start, velocity: 0.8, length: null, midi: null }] });
const tone = (name, sample, midi = 62, length = 2) => ({ name, sample, kind: "notes", notes: [{ start: 0, velocity: 0.7, length, midi }] });

test("each instrument family has its own element of the storm", () => {
  const kinds = (tracks) => tracks.map(kindOf);
  assert.deepEqual(kinds([hit("kick"), hit("tomLow"), hit("snare"), hit("clap"), hit("hat"), hit("openHat"), hit("crash"), hit("shaker"), hit("conga")]),
    ["deep", "deep", "fork", "fork", "fire", "fire", "gust", "gust", "hail"]);
  assert.deepEqual(kinds([tone("sub", null, 36), tone("reese", null, 40), tone("bass", "contrabass-pizz", 38), tone("line", "bass-electric", 40)]),
    ["roll", "churn", "roll", "churn"]);
  assert.deepEqual(kinds([tone("keys", "piano"), tone("lead", "vibraphone"), tone("comp", "guitar-nylon"), tone("ost", "strings-spiccato")]),
    ["lamps", "signals", "sails", "sails"]);
  assert.deepEqual(kinds([tone("section", "trombone"), tone("tune", "flute"), tone("choir", null), tone("high", "strings"), tone("pad", null)]),
    ["beam", "kite", "aurora", "aurora", "curtain"]);
  assert.equal(kindOf(tone("rolls", "timpani", 43)), "deep");
  assert.deepEqual(kinds([tone("continuo", "harpsichord"), tone("arp", null), tone("glass", "harp")]), ["lamps", "sails", "sails"]);
});

test("an untagged synth is cast by what it plays", () => {
  const notes = (...midis) => midis.map((midi, i) => ({ start: i * 4, velocity: 0.7, length: 2, midi }));
  assert.equal(kindOf({ name: "wavy", kind: "notes", sample: null, notes: notes(36, 38, 41, 60) }), "roll");
  assert.equal(kindOf({ name: "wavy", kind: "notes", sample: null, notes: notes(60, 64, 67, 72) }), "kite");
  const chord = [60, 64, 67, 60, 65, 69].map((midi, i) => ({ start: i < 3 ? 0 : 8, velocity: 0.7, length: 4, midi }));
  assert.equal(kindOf({ name: "wavy", kind: "notes", sample: null, notes: chord }), "lamps");
});

test("layers of one drum are one part and no track is dropped", () => {
  const tracks = [hit("kick"), hit("kickBody", 0.05), hit("snare", 4), hit("snareNoise", 4), hit("hat", 2), tone("sub", null, 36)];
  const before = structuredClone(tracks);
  const parts = castStorm(tracks);
  assert.deepEqual(tracks, before);
  assert.deepEqual(parts.map((p) => [p.label, p.kind, p.slot, p.notes.length]),
    [["Kick", "deep", 0, 2], ["Snare", "fork", 0, 2], ["Hi-hat", "fire", 0, 1], ["Sub", "roll", 0, 1]]);
  assert.equal(parts.reduce((sum, p) => sum + p.notes.length, 0), 6);
});

test("parts of one family take separate slots, then share the last", () => {
  const strings = ["violin", "viola", "cello", "choir", "organ"].map((name) => tone(name, name === "choir" ? null : name));
  const parts = castStorm(strings);
  assert.deepEqual(parts.map((p) => p.slot), [0, 1, 2, 2, 2]);
  assert.ok(parts.every((p) => p.kind === "aurora" && p.slot < SLOTS.aurora));
});

test("a solo piano gives each hand its own row of lights", () => {
  const piano = { name: "piano", sample: "piano", kind: "notes", notes: [40, 52, 60, 76].map((midi, i) => ({ start: i, velocity: 0.6, length: 1, midi })) };
  assert.deepEqual(castStorm([piano]).map((p) => [p.label, p.kind, p.slot, p.notes.length]),
    [["Piano treble", "lamps", 0, 2], ["Piano bass", "lamps", 1, 2]]);
});
