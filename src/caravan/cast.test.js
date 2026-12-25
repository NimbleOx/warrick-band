import assert from "node:assert/strict";
import test from "node:test";
import { castTracks, familyOf, seating, SITES, LIGHTS } from "./cast.js";

const hit = (name, extra = {}) => ({ name, kind: "hits", sample: "drums", notes: [], ...extra });
const part = (name, sample, low = 60, high = 72) => ({ name, kind: "notes", sample,
  notes: [{ midi: low }, { midi: (low + high) >> 1 }, { midi: high }] });

test("kit pieces go to the legs, pistons, hammers, wheels, chimes and flares", () => {
  const families = ["kick", "kickBody", "bassDrum", "snare", "snap", "rim", "tomLow", "congaHigh", "cajonBass",
    "hat", "hatOpen", "shaker", "ride", "triangle", "cowbell", "claves", "crash", "riser"].map((n) => familyOf(hit(n)));
  assert.deepEqual(families, ["kick", "kick", "kick", "piston", "piston", "piston", "hammer", "hammer", "hammer",
    "wheel", "wheel", "wheel", "wheel", "chime", "chime", "chime", "flare", "flare"]);
  assert.equal(familyOf(hit("fx", { notes: [{ reverse: true }, { reverse: true }, {}] })), "flare");
});

test("the recorded instrument decides the district, then the part's name and register", () => {
  const cases = [
    [part("lead", "vibraphone"), "lanterns"], [part("piano", "piano", 33, 100), "windows"],
    [part("spiccato", "strings-spiccato"), "sails"], [part("pizz", "strings-pizzicato"), "sails"],
    [part("cellos", "strings", 41, 51), "strings"], [part("stabs", "trumpet"), "banners"],
    [part("sax", "sax-tenor"), "banners"], [part("guitar", "guitar-nylon"), "sails"],
    [part("timpani", "timpani", 41, 51), "hammer"], [part("hornPad", "horn"), "smoke"],
    [part("voices", null), "smoke"], [part("sub", null, 29, 39), "furnace"],
    [part("reese", null, 41, 51), "joint"], [part("bass", "bass-electric", 29, 48), "joint"],
    [part("chords", null, 52, 69), "glass"], [part("lead", null, 69, 86), "spire"],
    [part("bassoon", "bassoon", 40, 55), "lanterns"],
  ];
  for (const [track, family] of cases) assert.equal(familyOf(track), family, track.name);
});

test("every track gets its own sites, a small family spreads over its district, and overflow shares", () => {
  const tracks = Array.from({ length: 7 }, (_, i) => part(`horn${i}`, "horn"));
  const parts = castTracks(tracks);
  assert.deepEqual(parts.map((p) => p.index), [0, 1, 2, 3, 4, 5, 6]);
  assert.notDeepEqual(parts[0].colour, parts[1].colour);
  for (const family of Object.keys(SITES)) assert.ok(LIGHTS[family].length > 0, family);
  const seats = seating(parts, "banners");
  assert.equal(seats.length, SITES.banners);
  assert.deepEqual(seats.map((site) => site.map(([track]) => track)), [[0, 5], [1, 6], [2], [3], [4]]);
  const two = seating(castTracks([part("a", "horn"), hit("snare"), part("b", "trumpet")]), "banners");
  assert.deepEqual(two, [[[0, 0, 3]], [[2, 0, 2]], [[0, 1, 3]], [[2, 1, 2]], [[0, 2, 3]]]);
  assert.deepEqual(seating(parts, "glass"), [[], [], []]);
});

test("with no sub the lowest bass stokes the furnace, and a lone instrument is spread wide", () => {
  const band = castTracks([part("bass", "bass-electric", 29, 48), part("basses", "contrabass", 29, 39), part("reese", null, 41, 51), part("lead", null)]);
  assert.deepEqual(band.map((p) => p.family), ["joint", "furnace", "joint", "spire"]);
  assert.ok(band[3].wide);
  const duo = castTracks([part("piano", "piano"), part("flute", "flute"), hit("kick")]);
  assert.deepEqual(duo.map((p) => p.wide), [false, false, false]);
  assert.equal(castTracks([part("piano", "piano", 33, 100)])[0].wide, true);
});
