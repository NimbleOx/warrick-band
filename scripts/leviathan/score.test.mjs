import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "../../src/leviathan/score.js";

const song = { info: { bpm: 120, length: 4 } };
const note = (start, midi, length = 1, velocity = 1) => ({ start, midi, length, velocity });
const part = (...notes) => ({ kind: "notes", notes });
const hits = (name, ...notes) => ({ kind: "hits", name, notes });

test("three separate contours glide to their notes and can be sampled out of order", () => {
  const sample = createScore(song, [
    part(note(0, 70), note(4, 80)),
    part(note(2, 68), note(6, 60)),
    part(note(6, 36, 8)),
    hits("hat", note(0, null)),
  ]);
  const start = sample(0);
  const later = sample(4);
  assert.equal(start.voices[0].pitch, -1);
  assert.equal(sample(2).voices[0].pitch, 0);
  assert.equal(later.voices[0].pitch, 1);
  assert.equal(later.voices[1].pitch, 0);
  assert.equal(later.voices[2].level, 0);
  assert.equal(sample(6).voices[2].attack, 1);
  assert.deepEqual(sample(0), start);
});

test("chords keep their low notes under later attacks and the drum envelopes are independent", () => {
  const sample = createScore(song, [
    part(note(0, 36, 16, 0.7), note(0, 72), note(2, 66)),
    hits("kick", note(24, null, 0, 0.8)),
    hits("snare", note(48, null)),
  ]);
  assert.equal(sample(0).bass, 0.7);
  assert.equal(sample(0).beat, 0);
  assert.ok(sample(15).bass > 0.3);
  assert.ok(sample(15).voices[0].attack < 0.01);
  assert.equal(sample(24).bass, 0.8);
  assert.equal(sample(24).beat, 0.8);
  assert.deepEqual(sample(24).parts.slice(1).map((p) => p.attack), [0.8, 0]);
  assert.equal(sample(48).bass, 0);
  assert.equal(sample(48).beat, 1);
  assert.deepEqual(sample(48).parts.map((p) => p.level), [0, 0, 1]);
  assert.equal(sample(64).energy, 0);
});

test("loop carries the last release and the next pitch across the seam", () => {
  const sample = createScore({ info: { bpm: 120 } }, [part(note(2, 64), note(15, 76))], 1);
  assert.deepEqual(sample(0), sample(16));
  assert.deepEqual(sample(-0.1), sample(15.9));
  assert.ok(sample(0).voices[0].level > 0);
  assert.deepEqual(sample(0).parts, [sample(16).voices[0]]);
  assert.ok(Math.abs(sample(15.999).voices[0].pitch - sample(16).voices[0].pitch) < 0.01);
});

test("an empty score stays quiet with all three schools available", () => {
  const empty = createScore(song, [])(0);
  assert.deepEqual(empty, {
    voices: Array(3).fill({ pitch: 0, attack: 0, level: 0 }),
    parts: [],
    bass: 0, beat: 0, energy: 0,
  });
});

test("octave doubles give way to an independent part", () => {
  const sample = createScore(song, [
    part(note(0, 72), note(4, 80)),
    part(note(0, 60), note(4, 68)),
    part(note(0, 48), note(4, 56)),
    part(note(6, 43)),
  ]);
  assert.ok(sample(6).voices.some((v) => v.attack === 1));
  assert.deepEqual(sample(0).parts.map((p) => p.level), [1, 1, 1, 0]);
});

test("parts keep the order of all recorded tracks, including silent and doubled tracks", () => {
  const sample = createScore(song, [
    hits("hat", note(0, null, 0, 0.6)),
    part(),
    part(note(0, 46, 4, 0.3), note(4, 54)),
    part(note(0, 70, 4, 0.9), note(4, 78)),
    hits("snare", note(32, null)),
  ]);
  const { parts } = sample(0);
  assert.deepEqual(parts.map((p) => p.attack), [0.6, 0, 0.3, 0.9, 0]);
  assert.deepEqual(parts[1], { pitch: 0, level: 0, attack: 0 });
  assert.deepEqual(parts.map((p) => p.pitch), [0, 0, -1, -1, 0]);
  assert.deepEqual(sample(32).parts.map((p) => p.level), [0, 0, 0, 0, 1]);
});

test("three piano registers still light just one part", () => {
  const piano = { ...part(note(0, 40, 10), note(4, 60, 2, 0.4), note(8, 72)), sample: "piano" };
  const sample = createScore(song, [piano]);
  assert.equal(sample(4).parts.length, 1);
  assert.ok(sample(4).parts[0].level > 0.5);
  assert.equal(sample(4).parts[0].attack, 0.4);
  assert.equal(sample(8).parts[0].attack, 1);
  assert.ok(sample(8).voices.every((v) => v.level > 0));
});

test("a reversed kit hit swells into the next bar without a drum strike", () => {
  const sample = createScore(song, [hits("gong", { ...note(8, null, 0, 0.6), reverse: true })]);
  assert.equal(sample(8).parts[0].level, 0);
  assert.equal(sample(12).parts[0].level, 0.3);
  assert.equal(sample(16).parts[0].level, 0.6);
  assert.equal(sample(16).parts[0].attack, 0);
  assert.equal(sample(16).beat, 0);
  assert.equal(sample(32).parts[0].level, 0);
});
