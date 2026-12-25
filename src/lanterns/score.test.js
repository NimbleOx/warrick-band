import assert from "node:assert/strict";
import test from "node:test";
import { after, createScore } from "./score.js";

const song = (extra = {}) => ({ info: { bpm: 120, length: 8, ...extra } });
const note = (start, midi, length = 2, velocity = 0.8) => ({ start, midi, length, velocity });
const hit = (start, velocity = 0.9) => ({ start, length: 0, midi: null, velocity });
const band = [
  { name: "kick", kind: "hits", notes: [hit(0), hit(16), hit(32)] },
  { name: "kickBody", kind: "hits", notes: [hit(0, 1), hit(16), hit(32)] },
  { name: "snare", kind: "hits", notes: [hit(8), hit(24)] },
  { name: "hat", kind: "hits", notes: [hit(2), hit(4), hit(6)] },
  { name: "sub", kind: "notes", notes: [note(0, 36, 16), note(32, 38, 16)] },
  { name: "lead", kind: "notes", sample: "piano", notes: [note(0, 60), note(4, 72), note(8, 84, 12), note(200, 60)] },
  { name: "strings", kind: "notes", sample: "violin", notes: [note(16, 67), note(16, 71), note(16, 74)] },
];

test("every pitched note inside the song is one lantern, in the order they are let go", () => {
  const score = createScore(song(), band);
  assert.equal(score.lanterns.length, 2 + 3 + 3); // the note at step 200 is past the last bar
  assert.equal(score.total, 8);
  for (let i = 1; i < score.lanterns.length; i++) assert.ok(score.lanterns[i].start >= score.lanterns[i - 1].start);
  assert.equal(score.lanterns[0].start, 0);
  assert.equal(after(score.lanterns, 1.9), 4); // the sub and three of the lead in the first two seconds (eight sixteenths a second)
});

test("each part has its own paper and its own place", () => {
  const score = createScore(song(), band);
  const pitched = score.parts.filter((p) => !p.drum);
  assert.deepEqual(pitched.map((p) => p.family), ["bass", "keys", "bowed"]);
  assert.equal(pitched[0].site.kind, "barge");
  const places = new Set(pitched.map((p) => `${p.site.x},${p.site.z}`));
  assert.equal(places.size, 3);
  const shapes = new Set(pitched.map((p) => p.paper.shape));
  assert.equal(shapes.size, 3);
  // A lantern rises from within a few metres of its part's spot.
  for (const l of score.lanterns) {
    const { site } = score.parts[l.part];
    assert.ok(Math.abs(l.x - site.x) < 1 && Math.abs(l.z - site.z) <= site.across + 1e-9);
  }
});

test("higher notes have higher ceilings and longer notes are larger and brighter", () => {
  const score = createScore(song(), band);
  const lead = score.lanterns.filter((l) => l.part === 5);
  assert.ok(lead[0].ceiling < lead[1].ceiling && lead[1].ceiling < lead[2].ceiling);
  assert.ok(lead[2].size > lead[0].size);
  assert.ok(lead[2].bright > lead[1].bright);
  const sub = score.lanterns.find((l) => l.part === 4);
  assert.ok(sub.ceiling < lead[0].ceiling);
});

test("drums become fireworks, and a layered kick is one shell", () => {
  const score = createScore(song(), band);
  assert.equal(score.fireworks.shell.length, 3);
  assert.equal(score.fireworks.shell[0].velocity, 1); // the louder of the two layers
  assert.equal(score.fireworks.crackle.length, 2);
  assert.equal(score.fireworks.sparkler.length, 3);
  assert.equal(score.lanterns.some((l) => score.parts[l.part].drum), false);
  // Shells break high over the water, sparklers sit on a bridge parapet.
  assert.ok(score.fireworks.shell.every((b) => b.y > 20 && Math.abs(b.z) < 24 && b.lead > 0));
  assert.ok(score.fireworks.sparkler.every((b) => b.y < 12 && b.radius < 4 && b.lead === 0));
  // Successive hats run along the string.
  const [a, b, c] = score.fireworks.sparkler;
  assert.ok(b.z > a.z && c.z > b.z);
});

test("the river follows the low notes and the kick", () => {
  const { sample } = createScore(song(), band);
  assert.ok(sample(0.5).bass > 0.6);
  assert.ok(sample(20).bass < sample(16.2).bass); // the sub has stopped; the kick at 16 is dying away
  assert.ok(sample(8.1).beat > 0.8); // the snare
  assert.ok(sample(12).beat < 0.1);
});

test("a part's attack is 1 on its note and gone soon after", () => {
  const score = createScore(song(), band);
  assert.ok(score.attack(5, 4) > 0.79);
  assert.ok(score.attack(5, 7.5) < 0.2);
  assert.equal(score.attack(6, 2), 0);
});

test("a song with no length loops, and its envelopes cross the seam", () => {
  const loop = createScore({ info: { bpm: 120 } }, [{ name: "kick", kind: "hits", notes: [hit(1023.5)] }], 64);
  assert.equal(loop.loop, true);
  assert.equal(loop.period, 1024);
  assert.ok(loop.sample(0.2).bass > 0.5); // the tail of the last kick
  assert.equal(loop.sample(1024 + 300).bass, loop.sample(300).bass);
});

test("a solo piano lets go of each register from its own place", () => {
    const solo = [{ name: "piano", kind: "notes", sample: "piano", notes: [note(0, 40), note(2, 60), note(4, 76), note(6, 80)] }];
    const score = createScore(song(), solo);
    assert.deepEqual(score.parts.map((p) => p.name), ["piano (low)", "piano (middle)", "piano (high)"]);
    assert.equal(score.lanterns.length, 4);
    assert.equal(new Set(score.parts.map((p) => `${p.site.x},${p.site.z}`)).size, 3);
    assert.notDeepEqual(score.parts[0].paper.color, score.parts[2].paper.color);
  });

test("with no recording yet there is still a score to draw", () => {
  const score = createScore(song(), []);
  assert.equal(score.lanterns.length, 0);
  assert.deepEqual(score.sample(3), { bass: 0, beat: 0, energy: 0 });
});
