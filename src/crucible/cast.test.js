import assert from "node:assert/strict";
import test from "node:test";
import { assign, familyOf, isDrum, label, parts, FAMILIES, HALL } from "./cast.js";

const track = (name, sample = null, kind = sample === "drums" ? "hits" : "notes", notes = []) => ({ name, sample, kind, notes });

test("the recorded instrument decides the family before the song's name for it", () => {
  const expected = [
    ["kick", "drums", "hammer"], ["floorTom", "drums", "hammer"], ["timpani", "timpani", "hammer"],
    ["snare", "drums", "anvil"], ["clap", "drums", "anvil"], ["rim", "drums", "anvil"],
    ["hat", "drums", "chain"], ["openHat", "drums", "chain"],
    ["crash", "drums", "valve"], ["shaker", "drums", "valve"], ["ride", "drums", "valve"],
    ["conga", "drums", "rivet"], ["perc", "drums", "rivet"],
    ["sub", null, "fall"], ["bass", "bass-electric", "wheel"], ["reese", null, "wheel"],
    ["lead", "trumpet", "ladle"], ["bones", "trombone", "ladle"], ["hornPad", "horn", "furnace"],
    ["ost", "strings-spiccato", "wire"], ["low", "contrabass", "wire"], ["comp", "guitar-nylon", "wire"],
    ["lead", "vibraphone", "ingots"], ["keys", "piano", "ingots"], ["rhodes", "rhodes", "ingots"],
    ["pad", null, "furnace"], ["organ", "organ", "furnace"], ["choir", null, "flue"], ["flute", "flute", "flue"],
    ["lead", null, "tap"], ["arp", null, "tap"],
  ];
  for (const [name, sample, family] of expected) {
    assert.equal(familyOf(track(name, sample)), family, name + " / " + sample);
    assert.ok(FAMILIES[family]);
  }
});

test("an unnamed synth in the bass register joins the river", () => {
  const notes = [30, 33, 36, 60].map((midi) => ({ midi }));
  assert.equal(familyOf(track("thing", null, "notes", notes)), "fall");
  assert.equal(familyOf(track("thing", null, "notes", notes.map(({ midi }) => ({ midi: midi + 30 })))), "tap");
});

test("every track gets its own place, and the same cast twice gives the same hall", () => {
  const names = ["kick", "snare", "hat", "openHat", "clap", "crash", "shaker", "conga", "tom", "rim"];
  const band = [
    ...names.map((name) => track(name, "drums")),
    track("sub"), track("reese"), track("wobble"), track("pad"), track("choir"),
    track("lead", "trumpet"), track("ost", "strings"), track("vibes", "vibraphone"), track("lead"), track("arp"),
    track("horn", "horn"), track("keys", "piano"), track("cello", "cello"), track("flute", "flute"),
  ];
  const places = assign(band);
  assert.equal(places.length, band.length);
  assert.deepEqual(places, assign(band));
  places.forEach((place, i) => {
    assert.equal(place.index, i);
    assert.equal(place.family, familyOf(band[i]));
    assert.ok([place.x, place.y, place.z].every(Number.isFinite));
  });
  // No two machines share a spot.
  const spots = new Set(places.map(({ x, y, z }) => [x, y, z].join()));
  assert.equal(spots.size, places.length);
  // Tier machines stand outside the ring the camera circles the bell on.
  for (const { family, x, z } of places) {
    if (!["fall", "wheel", "rivet", "chain", "valve"].includes(family)) assert.ok(Math.hypot(x, z) >= HALL.tiers[0].r - 1e-6, family);
  }
  // Slots count each family from zero.
  const hammers = places.filter(({ family }) => family === "hammer").map(({ slot }) => slot);
  assert.deepEqual(hammers, [0, 1]);
});

test("the first kick flanks the bell and a trio surrounds it", () => {
  const trio = assign([track("keys", "piano"), track("bass", "contrabass"), track("kick", "drums")]);
  const bearing = ({ x, z }) => Math.round(Math.abs(Math.atan2(x, z)) * 180 / Math.PI);
  assert.equal(bearing(trio[2]), 78);
  assert.deepEqual(trio.slice(0, 2).map(bearing), [104, 104]);
  assert.notEqual(trio[0].side, trio[1].side);
  assert.ok(trio.every(({ tier }) => tier === 0));
  // Each one faces the bell: its working side points at the origin.
  for (const { x, z, yaw } of trio) {
    const reach = Math.hypot(x, z);
    assert.ok(Math.abs(Math.cos(yaw) + x / reach) < 1e-9 && Math.abs(Math.sin(yaw) - z / reach) < 1e-9);
  }
});

test("forty melodic parts overflow to the gallery without colliding", () => {
  const many = Array.from({ length: 40 }, (_, i) => track("lead" + i));
  const places = assign(many);
  assert.equal(new Set(places.map(({ x, y, z }) => [x, y, z].join())).size, 40);
  assert.ok(places.some(({ tier }) => tier === 3));
  assert.ok(places.every(({ family }) => !isDrum(family)));
});

test("a solo piano is shared between three racks, and a band is left as it is", () => {
  const notes = [40, 52, 60, 64, 72, 80].map((midi) => ({ midi }));
  const solo = parts([track("keys", "piano", "notes", notes)]);
  assert.deepEqual(solo.map((p) => p.notes.length), [2, 2, 2]);
  assert.deepEqual(solo.map((p) => p.name), ["keys low", "keys middle", "keys high"]);
  assert.ok(assign(solo).every(({ family }) => family === "ingots"));
  const band = [track("keys", "piano", "notes", notes), track("kick", "drums")];
  assert.equal(parts(band), band);
});

test("labels read like the track list", () => {
  assert.equal(label({ name: "leadSynth", kind: "notes", sample: null }), "lead");
  assert.equal(label({ name: "ost", kind: "notes", sample: "strings-spiccato" }), "ost · strings spiccato");
  assert.equal(label({ name: "openHat", kind: "hits", sample: "drums" }), "open hat");
});
