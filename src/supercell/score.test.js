import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const sps = 0.125; // 120 BPM
const drum = (starts, kind = "fork", slot = 0) => ({ kind, slot, drum: true, notes: starts.map((start) => ({ start, velocity: 0.9, length: null, midi: null })) });
const line = (notes, kind = "kite") => ({ kind, slot: 0, drum: false, notes: notes.map(([start, midi, length = 2]) => ({ start, midi, length, velocity: 0.8 })) });

test("a strike is at full strength on its note and names the same hit after a seek", () => {
  const score = createScore([drum([4, 12, 20])], 2, sps, false);
  const [on] = score(12).parts;
  assert.ok(Math.abs(on.attack - 0.9) < 1e-9);
  assert.deepEqual([on.last.seed, on.last.age, on.before.seed], [1, 0, 0]);
  const [later] = score(13).parts;
  assert.equal(later.last.seed, 1);
  assert.ok(Math.abs(later.last.age - sps) < 1e-9);
  assert.ok(later.attack < on.attack * 0.4);
  assert.equal(score(3.9).parts[0].last, null);
  // Jumping back gives exactly what playing up to that point gave.
  assert.deepEqual(score(12).parts[0], on);
});

test("flams and layers of one drum are a single strike", () => {
  const [part] = createScore([drum([4, 4.05, 4.1, 12])], 1, sps, false)(12.5).parts;
  assert.equal(part.last.seed, 1);
});

test("pitch fills the part's own register and chords keep every note", () => {
  const score = createScore([line([[0, 48, 8], [0, 55, 8], [0, 60, 8], [16, 72, 4]], "lamps")], 2, sps, false);
  const { notes, level } = score(2).parts[0];
  assert.equal(notes.length, 3);
  const pitches = notes.map((n) => n.pitch).sort();
  assert.ok(pitches[0] < 0.1 && pitches[2] > 0.4 && pitches[2] < 0.6);
  assert.ok(level > 0.5);
  const top = score(16.5).parts[0].notes.find((n) => n.age < 0.1);
  assert.ok(top.pitch > 0.9);
});

test("held notes sound until they are released, then fade", () => {
  const score = createScore([line([[0, 60, 16]], "aurora")], 4, sps, false);
  assert.ok(score(15).parts[0].level > 0.4);
  assert.ok(score(20).parts[0].level < 0.1);
  assert.equal(score(40).parts[0].level, 0);
});

test("a line glides to its next note and can be traced back in time", () => {
  const score = createScore([line([[0, 60], [8, 72], [16, 60]])], 2, sps, false);
  const pitch = (step) => score.trace(0, step).pitch;
  assert.ok(pitch(7.99) > 0.9 && pitch(0) < 0.1);
  assert.ok(pitch(4) > pitch(1) && pitch(4) < pitch(7.9));
  assert.equal(score.trace(0, 9).level, score(9).parts[0].level);
});

test("a loop carries its tails and lead-ins across the seam", () => {
  const parts = [drum([0, 31.5]), line([[28, 64, 8]], "aurora")];
  const score = createScore(parts, 2, sps, true);
  assert.deepEqual(score(5), score(32 + 5));
  // The last hit of the bar is still ringing just after the loop restarts…
  assert.ok(score(32.2).parts[0].before.seed === 1);
  // …and the note held over the bar line is still sounding there.
  assert.ok(score(33).parts[1].level > 0.4);
});

test("the mix reports bass, beat and energy", () => {
  const score = createScore([drum([0], "deep"), line([[0, 36, 8]], "roll"), drum([4], "fire")], 1, sps, false);
  const quiet = score(15.9), loud = score(0.1);
  assert.ok(loud.bass > 0.6 && loud.beat > 0.6);
  assert.ok(loud.energy > quiet.energy);
  assert.deepEqual(createScore([], 1, sps, false)(3), { parts: [], bass: 0, beat: 0, energy: 0 });
});
