import assert from "node:assert/strict";
import test from "node:test";
import { FAMILIES, busiest, familyOf, pitched, socketsFor, stand, strikeOf } from "./cast.js";

const note = (start, midi = 60, length = 2, velocity = 0.8) => ({ start, midi, length, velocity });

test("instruments are sorted into families by what was recorded", () => {
  const cases = [
    [{ name: "sub" }, "bass"], [{ name: "bassline", sample: "bass-electric" }, "bass"], [{ name: "low", sample: "contrabass" }, "bass"],
    [{ name: "reese" }, "grit"], [{ name: "wobble" }, "grit"],
    [{ name: "keys", sample: "piano" }, "keys"], [{ name: "comp", sample: "rhodes" }, "keys"],
    [{ name: "lead", sample: "vibraphone" }, "mallets"], [{ name: "timps", sample: "timpani" }, "mallets"],
    [{ name: "spiccato", sample: "strings-spiccato" }, "strings"], [{ name: "riff", sample: "guitar-nylon" }, "strings"],
    [{ name: "horns", sample: "trombone" }, "brass"], [{ name: "tune", sample: "flute" }, "winds"],
    [{ name: "wood", sample: "bassoon" }, "winds"],
    [{ name: "hornPad", sample: "horn" }, "voices"], [{ name: "choir" }, "voices"],
    [{ name: "lead" }, "lead"], [{ name: "arp" }, "lead"],
  ];
  for (const [track, family] of cases) assert.equal(familyOf(track), family, JSON.stringify(track));
  assert.ok(Object.values(FAMILIES).every(({ shape, colors }) => shape && colors.length));
  assert.equal(new Set(Object.values(FAMILIES).map((f) => f.shape)).size, Object.keys(FAMILIES).length);
});

test("the kit plays the floor", () => {
  assert.equal(strikeOf({ name: "kick" }), "jolt");
  assert.equal(strikeOf({ name: "floorTom" }), "jolt");
  assert.equal(strikeOf({ name: "snare" }), "ring");
  assert.equal(strikeOf({ name: "clap" }), "ring");
  assert.equal(strikeOf({ name: "closedHat" }), "tremor");
  assert.equal(strikeOf({ name: "shaker" }), "tremor");
});

test("every pitched track with notes gets a stone; drums and empty tracks do not", () => {
  const parts = pitched([
    { name: "kick", kind: "hits", notes: [note(0)] },
    { name: "sub", kind: "notes", notes: [note(0, 36)] },
    { name: "ghost", kind: "notes", notes: [] },
    { name: "lead", kind: "notes", sample: "vibraphone", notes: [note(4, 72)] },
  ]);
  assert.deepEqual(parts.map((p) => [p.track, p.family, p.name]), [[1, "bass", "sub"], [3, "mallets", "lead · vibraphone"]]);
});

test("a piano alone stands as three registers", () => {
  const parts = pitched([{ name: "piano", kind: "notes", sample: "piano", notes: [note(0, 40), note(1, 60), note(2, 80), note(3, 84)] }]);
  assert.deepEqual(parts.map((p) => [p.family, p.notes.length]), [["bass", 1], ["keys", 1], ["lead", 2]]);
  assert.ok(parts.every((p) => p.track === 0));
});

test("stones take separate sockets, basses at the back, none in the entrance", () => {
  for (const count of [1, 3, 8, 12, 13, 16, 20]) {
    const parts = Array.from({ length: count }, (_, i) => ({ family: i % 3 ? "lead" : "bass" }));
    const places = stand(parts);
    assert.equal(places.length, count);
    assert.equal(new Set(places.map((p) => p.socket)).size, count);
    assert.ok(places.every((p) => p.sockets === socketsFor(count) && p.socket < p.sockets));
    // No stone on the hall's axis: the camera comes in along it.
    assert.ok(places.every((p) => Math.abs(Math.sin(p.angle)) > 0.1));
    const back = (p) => Math.abs(Math.PI - p.angle);
    const basses = places.filter((p) => p.family === "bass"), leads = places.filter((p) => p.family === "lead");
    if (leads.length) assert.ok(Math.max(...basses.map(back)) <= Math.min(...leads.map(back)) + 1e-9);
  }
  assert.deepEqual(stand([]), []);
  // Two of a family take different shades of its colour.
  assert.deepEqual(stand([{ family: "keys" }, { family: "keys" }]).map((p) => p.shade).sort(), [0, 1]);
});

test("the close shot goes to whoever plays most in those bars", () => {
  const parts = [
    { notes: [note(0), note(4), note(8), note(40)] },
    { notes: [note(34), note(36), note(38), note(44), note(46)] },
  ];
  assert.equal(busiest(parts, 0, 2), 0);
  assert.equal(busiest(parts, 2, 4), 1);
  assert.equal(busiest(parts, 2, 4, 1), 1); // still the only one with much to say
  assert.equal(busiest(parts, 8, 12), -1);
  assert.equal(busiest([{ notes: [note(0), note(2)] }, { notes: [note(1), note(3)] }], 0, 1, 0), 1);
});
