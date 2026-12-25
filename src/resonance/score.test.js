import assert from "node:assert/strict";
import test from "node:test";
import { createScore, density } from "./score.js";
import { peaks } from "./plate.js";

const song = (length) => ({ info: { bpm: 120, length } });
const tracks = [
  { name: "kick", kind: "hits", notes: [{ start: 0, length: 0, velocity: 1 }, { start: 8, length: 0, velocity: 0.7 }] },
  { name: "snare", kind: "hits", notes: [{ start: 4, length: 0, velocity: 0.9 }] },
  { name: "hat", kind: "hits", notes: [{ start: 2, length: 0, velocity: 0.5 }, { start: 6, length: 0, velocity: 0.5 }] },
  { name: "sub", kind: "notes", notes: [{ start: 16, length: 8, velocity: 0.9, midi: 36 }, { start: 24, length: 8, velocity: 0.9, midi: 43 }] },
  { name: "lead", kind: "notes", sample: "flute", notes: [{ start: 40, length: 2, velocity: 0.8, midi: 72 }, { start: 44, length: 2, velocity: 0.8, midi: 79 }] },
];
const sps = 0.125;

test("each stone follows its own track note by note", () => {
  const score = createScore(song(4), tracks, 4);
  assert.deepEqual(score.parts.map((p) => p.family), ["bass", "winds"]);
  const rest = score(8, sps).parts;
  assert.equal(rest[0].level, 0);
  assert.ok(rest[0].aloft < 0.01); // a second before its first note
  const struck = score(16.2, sps).parts;
  assert.ok(struck[0].attack > 0.7 && struck[0].level > 0.7);
  assert.ok(Math.abs(struck[0].hits[0] - 0.2 * sps) < 1e-9);
  assert.equal(struck[0].hits[1], 0.9);
  assert.equal(struck[1].level, 0);
  const held = score(22, sps).parts[0];
  assert.ok(held.attack < 0.01 && held.level > 0.4 && held.aloft === 1);
  // The second note is higher, so the stone rides higher.
  assert.ok(score(30, sps).parts[0].pitch > score(20, sps).parts[0].pitch);
  // It sinks back once the part rests.
  assert.ok(score(48, sps).parts[0].aloft < score(34, sps).parts[0].aloft);
  assert.ok(score(60, sps).parts[0].aloft < 0.01);
});

test("the kit is read as jolts, rings and tremors with the age of each strike", () => {
  const score = createScore(song(4), tracks, 4);
  const onKick = score(0.1, sps);
  assert.ok(onKick.jolt.level > 0.8);
  assert.equal(onKick.ring.level, 0);
  const onSnare = score(4.4, sps);
  assert.ok(onSnare.ring.level > 0.5);
  assert.ok(Math.abs(onSnare.ring.hits[0] - 0.05) < 1e-9);
  // The strike before the last one is still known, for dust already in the air.
  const second = score(8.5, sps).jolt.hits;
  assert.ok(Math.abs(second[0] - 0.0625) < 1e-9 && second[1] === 0.7);
  assert.ok(Math.abs(second[2] - 8.5 * sps) < 1e-9 && second[3] === 1);
  assert.ok(score(2.05, sps).tremor.level > 0.3);
});

test("timpani land on the floor as well as lighting their stone", () => {
  const score = createScore(song(2), [{ name: "timps", kind: "notes", sample: "timpani", notes: [{ start: 4, length: 1, velocity: 1, midi: 43 }] }], 2);
  assert.equal(score.parts.length, 1);
  assert.ok(score(4.1, sps).jolt.level > 0.3);
});

test("a seek gives the same answer as playing up to it", () => {
  const score = createScore(song(4), tracks, 4);
  const copy = (s) => JSON.parse(JSON.stringify(s));
  const direct = copy(score(26.5, sps));
  for (let step = 0; step < 26.5; step += 0.37) score(step, sps);
  score(60, sps);
  assert.deepEqual(copy(score(26.5, sps)), direct);
});

test("a looping song carries on across the seam", () => {
  const loop = { info: { bpm: 120 } };
  const score = createScore(loop, tracks, 4);
  assert.equal(score.loop, true);
  const copy = (s) => JSON.parse(JSON.stringify(s));
  const once = copy(score(20, sps)), again = copy(score(64 + 20, sps));
  assert.deepEqual(again, once);
  // The lead's last note rings on into the first bar, and the first kick of
  // the next pass is already on its way.
  const late = { info: { bpm: 120 } };
  const tail = createScore(late, [{ name: "pad", kind: "notes", notes: [{ start: 60, length: 8, velocity: 1, midi: 60 }] }], 4);
  assert.ok(tail(1, sps).parts[0].level > 0.4);
  assert.ok(score(64.1, sps).jolt.level > 0.8);
});

test("with no audio the notes at that position make the spectrum", () => {
  const score = createScore(song(4), tracks, 4);
  const hzPerBin = 24000 / 2048;
  const bins = new Float32Array(512);
  score.spectrum(18, sps, bins, hzPerBin);
  const [bass] = peaks(bins, hzPerBin);
  assert.ok(Math.abs(bass.hz - 65.41) < 1.5 && bass.level > 0.5); // C2
  score.spectrum(26, sps, bins, hzPerBin);
  assert.ok(Math.abs(peaks(bins, hzPerBin)[0].hz - 98) < 1.5); // G2
  score.spectrum(41, sps, bins, hzPerBin);
  assert.ok(Math.abs(peaks(bins, hzPerBin)[1].hz - 523.25) < 3); // C5
  score.spectrum(10, sps, bins, hzPerBin);
  assert.ok(peaks(bins, hzPerBin).every(({ level }) => level === 0));
});

test("an empty recording still samples, and density counts by bar", () => {
  for (const given of [[], null]) {
    const score = createScore(song(4), given, 4);
    const s = score(10, sps);
    assert.deepEqual(s.parts, []);
    assert.equal(s.jolt.level + s.ring.level + s.tremor.level + s.energy, 0);
  }
  assert.deepEqual([...density(tracks, 4)].map((x) => +x.toFixed(2)), [3.6, 1.8, 1.6, 0]);
  assert.equal(density(null, 2).length, 2);
});
