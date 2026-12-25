import assert from "node:assert/strict";
import test from "node:test";
import { cast, familyOf, grounds } from "./brushes.js";

const note = (start, midi, length = 2, velocity = 0.8) => ({ start, midi, length, velocity });
const track = (name, sample, midis, kind = "notes") => ({ name, sample, kind, notes: midis.map((m, i) => note(i * 4, m)) });

test("the recorded instrument decides the brush before the song's name for it", () => {
  const family = (name, sample = null, kind = "notes", notes = []) => familyOf({ name, sample, kind, notes });
  assert.equal(family("lead", "vibraphone"), "mallets");
  assert.equal(family("pad", "strings"), "pads");
  assert.equal(family("accent", "strings"), "strings");
  assert.equal(family("bass", "contrabass"), "bass");
  assert.equal(family("bassSub"), "sub");
  assert.equal(family("lowVoice"), "sub");
  assert.equal(family("reese"), "bass");
  assert.equal(family("stabs", "trumpet"), "brass");
  assert.equal(family("skank", "guitar-acoustic"), "plucked");
  assert.equal(family("sho"), "winds");
  assert.equal(family("chords", "piano"), "keys");
  assert.equal(family("timpani", "timpani"), "tom");
  assert.equal(family("counter", null, "notes", [note(0, 72)]), "lead");
  assert.equal(family("counter", null, "notes", [note(0, 40)]), "bass");
});

test("every kind of hit has a mark of its own", () => {
  const family = (name) => familyOf({ name, kind: "hits" });
  assert.deepEqual(["kick", "cajonBass", "tomLow", "snareNoise", "clap", "hatOpen", "crash", "closedSynth", "shaker", "rim", "conga", "riser"].map(family),
    ["kick", "kick", "tom", "snare", "snare", "cymbal", "cymbal", "hats", "hats", "perc", "perc", "pads"]);
});

test("parts keep the recorder's order and count their family", () => {
  const parts = cast([
    track("kick", "drums", [null, null], "hits"), track("strings", "strings", [60, 64]),
    { name: "silent", kind: "notes", notes: [] }, track("violin", "violin", [72, 76]), track("sub", null, [30, 31]),
  ]);
  assert.deepEqual(parts.map((p) => [p.track, p.family, p.variant]), [[0, "kick", 0], [1, "strings", 0], [3, "strings", 1], [4, "sub", 0]]);
  assert.ok(parts.every((p) => p.brush && p.subject));
});

test("a lone piano is three brushes, split by register, with every note still played", () => {
  const midis = Array.from({ length: 90 }, (_, i) => 36 + (i * 7) % 48);
  const parts = cast([track("piano", "piano", midis)]);
  assert.deepEqual(parts.map((p) => p.family), ["bass", "keys", "strings"]);
  assert.equal(parts.reduce((sum, p) => sum + p.notes.length, 0), 90);
  assert.ok(Math.max(...parts[0].notes.map((n) => n.midi)) < Math.min(...parts[2].notes.map((n) => n.midi)));
});

test("a song with nothing low borrows the bottom of its lowest instrument for the ground", () => {
  const parts = cast([track("chords", "piano", [50, 52, 55, 57, 60, 62]), track("lead", "vibraphone", [72, 74, 76])]);
  assert.deepEqual(parts.map((p) => [p.track, p.family]), [[0, "bass"], [0, "keys"], [1, "mallets"]]);
  assert.equal(parts[0].notes.length + parts[1].notes.length, 6);
});

test("the land is always spoken for", () => {
  const land = (families) => grounds(families.map((family) => ({ family })));
  const all = (g) => [...g.sub, ...g.bass, ...g.kick].sort();
  const whole = ["bankL", "bankR", "far0", "far1", "isle", "mid0", "mid1"];
  assert.deepEqual(land(["sub", "bass", "kick"]), { sub: ["far0", "far1"], bass: ["mid0", "mid1"], kick: ["bankL", "bankR", "isle"] });
  for (const families of [["sub"], ["bass"], ["kick"], ["sub", "kick"], ["bass", "kick"], ["sub", "bass"]]) {
    assert.deepEqual(all(land(families)), whole, families.join("+"));
  }
  assert.deepEqual(land(["kick"]).kick.slice(0, 2), ["far0", "far1"]);
});
