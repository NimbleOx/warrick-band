import assert from "node:assert/strict";
import test from "node:test";
import { castParts } from "./parts.js";

const hit = (name, start) => ({ name, kind: "hits", notes: [{ start, velocity: .8, length: 0, midi: null }] });
const tone = (name, sample, start, midi = 62) => ({
  name, sample, kind: "notes", notes: [{ start, velocity: .7, length: 6, midi }],
});

test("First Light keeps six independent ships even when the melody changes", () => {
  const tracks = [
    hit("kick", 0), hit("snare", 4), hit("hat", 2),
    tone("bass", "contrabass-pizz", 0, 36), tone("pad", null, 0), tone("lead", "vibraphone", 8),
  ];
  for (let i = 0; i < 2; i++) {
    const before = structuredClone(tracks);
    const parts = castParts(tracks, 1, .125, false);
    assert.deepEqual(tracks, before);
    assert.deepEqual(parts.map(p => p.label), ["Double bass", "Synth pad", "Vibraphone", "Kick", "Snare", "Hi-hat"]);
    assert.equal(parts[0].role, "bass");
    assert.ok(parts[3].sample(0).attack > .79);
    assert.equal(parts[4].sample(0).attack, 0);
    assert.equal(parts[5].sample(0).attack, 0);
    tracks.at(-1).notes.push({ start: 12, velocity: .6, length: 1, midi: 72 });
  }
});

test("flashes decay before held notes release, register glides and lift lags", () => {
  const track = tone("lead", null, 2, 50);
  track.notes.push({ start: 12, velocity: .4, length: 6, midi: 74 });
  const [{ sample }] = castParts([track], 3, .125, false);
  assert.deepEqual(sample(0), { level: 0, attack: 0, lift: 0, pitch: .5 });
  assert.ok(Math.abs(sample(2).attack - .7) < .001);
  assert.ok(sample(6).attack < .01 && sample(6).level > .69);
  assert.ok(sample(6).lift > sample(2).lift);
  assert.ok(sample(6).pitch < .2 && sample(16).pitch > .8);
  assert.ok(Math.abs(sample(16).level - .4) < .001);
  assert.ok(sample(30).level < .01 && Math.abs(sample(30).pitch - .5) < .001);
});

test("seeks and loop boundaries preserve tails and keep all signals bounded", () => {
  const [{ sample }] = castParts([hit("kick", 15.75)], 1, .125, true);
  const first = sample(0);
  assert.ok(first.level > .5);
  for (let step = 0; step < 16; step += .0625) {
    assert.ok(Object.values(sample(step)).every(v => v >= 0 && v <= 1));
    assert.deepEqual(sample(step), sample(step + 16 * 123));
  }
  assert.deepEqual(sample(0), first);
});

test("a full orchestra keeps every attack even with only seven slots", () => {
  const tracks = [
    tone("bass", "contrabass", 0), tone("sub", null, 2), tone("horn", "horn", 4),
    tone("pad", null, 6), tone("lead", "flute", 8), tone("keys", "piano", 10),
    tone("strings", "strings", 12), hit("kick", 14), hit("snare", 16), hit("hat", 18),
  ];
  const parts = castParts(tracks, 2, .125, false);
  assert.equal(parts.length, 7);
  for (const { notes: [note] } of tracks) {
    assert.equal(parts.filter(p => p.sample(note.start).attack > .65).length, 1);
  }
});

test("solo piano divides by register and an empty recording has no parts", () => {
  const track = tone("piano", "piano", 1, 38);
  track.notes.push({ start: 4, length: 1, velocity: .7, midi: 70 });
  const [bass, treble] = castParts([track], 1, .125, false);
  assert.equal(bass.role, "bass");
  assert.equal(treble.role, "keys");
  assert.equal(treble.sample(1).level, 0);
  assert.ok(treble.sample(4).attack > .69);
  assert.deepEqual(castParts([], 1, .125, false), []);
});
