import assert from "node:assert/strict";
import test from "node:test";
import { createScore } from "./score.js";

const tracks = [
  { name: "kick", kind: "hits", notes: [{ start: 8, length: 0, velocity: 0.9 }, { start: 24, length: 0, velocity: 0.5 }] },
  { name: "lead", kind: "notes", notes: [
    { start: 16, length: 4, velocity: 0.8, midi: 60 }, { start: 20, length: 4, velocity: 0.8, midi: 72 },
    { start: 40, length: 8, velocity: 0.6, midi: 66 }] },
  { name: "crash", kind: "hits", notes: [{ start: 48, length: 0, velocity: 1, reverse: true }] },
];
const sps = 0.125;

test("a hit flashes on its sixteenth and is gone a beat later", () => {
  const { parts: [kick] } = createScore(tracks, 4, sps, false);
  assert.equal(kick.attack(7.8), 0);
  assert.ok(kick.attack(8) > 0.89);
  assert.ok(kick.attack(12) < 0.02);
  assert.ok(kick.drum);
});

test("a held note keeps its level, then lets go", () => {
  const { parts: [, lead] } = createScore(tracks, 4, sps, false);
  assert.equal(lead.level(15), 0);
  assert.ok(lead.level(18) > 0.79);
  assert.ok(lead.attack(18) < lead.attack(16));
  assert.ok(lead.level(26) < lead.level(23.5));
  assert.ok(lead.level(36) < 0.01);
});

test("pitch follows the newest note within the part's own register", () => {
  const { parts: [, lead] } = createScore(tracks, 4, sps, false);
  const low = lead.pitch(19.5), high = lead.pitch(23.5), middle = lead.pitch(47);
  assert.ok(low < 0.35 && high > 0.65, `${low} ${high}`);
  assert.ok(middle > low && middle < high);
  // A glide, not a jump, between neighbouring notes.
  assert.ok(lead.pitch(20.2) > low && lead.pitch(20.2) < high);
});

test("recent attacks come back newest first, with their age in seconds", () => {
  const { parts: [kick] } = createScore(tracks, 4, sps, false);
  const out = new Float32Array(6);
  kick.recent(26, out);
  assert.deepEqual([...out.slice(0, 4)].map((x) => +x.toFixed(3)), [0.25, 0.5, 2.25, 0.9]);
  assert.equal(out[4], Infinity);
  kick.recent(4, out);
  assert.equal(out[0], Infinity);
});

test("a reversed cymbal swells into the next bar without an attack", () => {
  const { parts: [, , crash] } = createScore(tracks, 4, sps, false);
  assert.equal(crash.attack(48), 0);
  assert.ok(crash.level(56) > crash.level(52));
  assert.ok(crash.level(63.5) > 0.9);
});

test("a repeating song carries tails and attacks across the seam", () => {
  const loop = [{ name: "pad", kind: "notes", notes: [{ start: 60, length: 4, velocity: 1, midi: 60 }] },
    { name: "kick", kind: "hits", notes: [{ start: 62, length: 0, velocity: 1 }] }];
  const { parts: [pad, kick], intensity } = createScore(loop, 4, sps, true);
  assert.ok(pad.level(0.5) > 0.5);
  assert.equal(pad.level(64 + 20), pad.level(20));
  const out = new Float32Array(2);
  kick.recent(64 + 2, out);
  assert.equal(out[0], 0.5);
  assert.equal(intensity(64 * 3 + 9), intensity(9));
});

test("intensity follows how full the arrangement is", () => {
  const busy = { name: "hat", kind: "hits", notes: Array.from({ length: 64 }, (_, i) => ({ start: 64 + i, length: 0, velocity: 0.8 })) };
  const { intensity } = createScore([busy], 8, sps, false);
  assert.ok(intensity(8) < 0.05);
  assert.ok(intensity(96) > 0.8);
});
