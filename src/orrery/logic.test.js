import assert from "node:assert/strict";
import test from "node:test";
import { castMachine, chimeAngle, chimes, familyOf } from "./cast.js";
import { createEnergy, createLine, onsets } from "./score.js";
import { createPendulum, hammer, LIFT } from "./motion.js";
import { alignment, direct } from "./timing.js";

const note = (start, midi = null, length = 0, velocity = 0.8) => ({ start, midi, length, velocity });
const hits = (name, starts) => ({ name, kind: "hits", sample: "kit", notes: starts.map((s) => note(s)) });
const part = (name, sample, notes) => ({ name, kind: "notes", sample, notes });
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test("each instrument family gets its own kind of mechanism", () => {
  assert.equal(familyOf(hits("kick", [0])), "kick");
  assert.equal(familyOf(hits("snare", [4])), "hammer");
  assert.equal(familyOf(hits("closedHat", [2])), "escapement");
  assert.equal(familyOf(hits("crash", [0])), "gong");
  // The kit a hit came from doesn't name the piece.
  assert.equal(familyOf({ ...hits("congaHigh", [0]), sample: "percussion" }), "hammer");
  assert.equal(familyOf({ ...hits("snareNoise", [0]), sample: "kit" }), "hammer");
  assert.equal(familyOf(hits("riser", [0])), "gong");
  assert.equal(familyOf(part("sub", null, [note(0, 36, 4)])), "bass");
  assert.equal(familyOf(part("line", "contrabass", [note(0, 40, 2)])), "bass");
  assert.equal(familyOf(part("reed", "bassoon", [note(0, 50, 2), note(4, 52, 2)])), "tubes");
  assert.equal(familyOf(part("keys", "piano", [note(0, 60, 2)])), "rods");
  assert.equal(familyOf(part("lead", "vibraphone", [note(0, 72, 2)])), "bells");
  assert.equal(familyOf(part("ost", "violin", [note(0, 67, 1), note(2, 69, 1)])), "wires");
  assert.equal(familyOf(part("section", "violin", [note(0, 67, 16), note(16, 69, 16)])), "pad");
  assert.equal(familyOf(part("warmPad", null, [note(0, 60, 2)])), "pad");
  assert.equal(familyOf(part("bones", "trombone", [note(0, 55, 3)])), "tubes");
});

test("every track with notes has one mechanism, and only the first kick swings", () => {
  const tracks = [
    hits("kick", [0, 8]), hits("boom", [0]), hits("snare", [4, 12]), hits("hat", [0, 2, 4]), hits("crash", [0]),
    part("sub", null, [note(0, 36, 8)]), part("keys", "piano", [note(0, 60, 1), note(2, 64, 1), note(4, 67, 1)]),
    part("lead", null, [note(0, 84, 1), note(1, 86, 1)]), part("pad", null, [note(0, 60, 16)]), part("silent", null, []),
  ];
  const machine = castMachine(tracks);
  assert.equal(machine.parts.length, 9);
  assert.deepEqual(machine.parts.map((p) => p.track), [0, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(machine.pendulum.track, 0);
  assert.deepEqual(machine.stations.map((s) => [s.part.track, s.kind]), [[1, "hammer"], [2, "hammer"], [3, "escapement"], [4, "gong"]]);
  assert.deepEqual(machine.tiers.map((t) => t.kind), ["bells", "rods", "bass"]);
  assert.equal(machine.rings.length, 1);
  // The stair steps down and out, with the bass on the outside.
  for (let i = 1; i < machine.tiers.length; i++) {
    assert.ok(machine.tiers[i].rIn >= machine.tiers[i - 1].rOut - 1e-9);
    assert.ok(machine.tiers[i].y < machine.tiers[i - 1].y);
  }
  assert.ok(new Set(machine.tiers.map((t) => t.turns)).size === 3);
});

test("a rising line climbs from left to right along its ring", () => {
  const { pitches, slotOf } = chimes([60, 64, 67, 72].map((m, i) => note(i, m)), 30);
  assert.deepEqual(pitches, [60, 64, 67, 72]);
  assert.deepEqual([60, 64, 67, 72].map(slotOf), [0, 1, 2, 3]);
  const wide = chimes(Array.from({ length: 40 }, (_, i) => note(i, 40 + i)), 10);
  assert.equal(wide.pitches.length, 10);
  assert.equal(wide.slotOf(40), 0);
  assert.equal(wide.slotOf(79), 9);
  assert.ok(wide.slotOf(60) > wide.slotOf(50));
  const [tier] = castMachine([part("keys", "piano", [60, 62, 64, 65, 67].map((m, i) => note(i, m))), part("b", "contrabass", [note(0, 36, 2)])]).tiers;
  assert.ok(chimeAngle(tier, 0) < 0 && chimeAngle(tier, 4) > 0);
  near(chimeAngle(tier, 2), 0);
});

test("a solo piano fills three rings", () => {
  const machine = castMachine([part("piano", "piano", [note(0, 40, 2), note(0, 60, 2), note(1, 76, 2)])]);
  assert.deepEqual(machine.tiers.map((t) => t.kind), ["rods", "rods", "bass"]);
  assert.ok(machine.parts.every((p) => p.track === 0));
});

test("a line reports strikes before, on and after the note", () => {
  const line = createLine([note(8, 60, 4), note(8, 64, 4), note(16, 60, 1)], { slots: 2, slotOf: (m) => (m === 60 ? 0 : 1), sps: 0.125, bars: 4, loop: false });
  let r = line.read(7);
  near(r.until[0], 0.125);
  assert.equal(r.since[0], 99);
  assert.equal(r.count, 0);
  r = line.read(8);
  near(r.since[0], 0);
  near(r.since[1], 0);
  near(r.struck[0], 0.8);
  near(r.held[1], 0.8);
  assert.equal(r.count, 2);
  assert.equal(r.last, 8);
  r = line.read(13);
  assert.equal(r.held[0], 0);
  near(r.since[1], 0.625);
  near(r.until[0], 0.375);
});

test("a loop carries ringing notes and the first lift across the seam", () => {
  const line = createLine([note(0, 60, 1), note(62, 60, 6)], { slots: 1, slotOf: () => 0, sps: 0.125, bars: 4, loop: true });
  const end = line.read(63.5);
  near(end.until[0], 0.0625);
  const start = line.read(64 + 1);
  near(start.since[0], 0.125);
  assert.ok(start.held[0] > 0, "the note from the end of the loop is still sounding");
  assert.equal(line.read(64).count, 3);
  assert.deepEqual([...line.read(5).since], [...line.read(64 * 3 + 5).since]);
});

test("simultaneous hits on one chime are one strike, and a reversed cymbal swells", () => {
  assert.equal(onsets([note(0), note(0.05), note(4)]).length, 2);
  const line = createLine([{ start: 8, length: 0, midi: null, velocity: 1, reverse: true }], { slots: 1, sps: 0.125, bars: 2, loop: false });
  assert.equal(line.read(8).until[0], 99);
  assert.ok(line.read(15).held[0] > line.read(10).held[0]);
  near(line.read(16).since[0], 0);
});

test("the energy follows the arrangement", () => {
  const busy = Array.from({ length: 64 }, (_, i) => note(64 + i));
  const energy = createEnergy([hits("hat", busy.map((n) => n.start))], 8, 0.125, false);
  assert.ok(energy(96).intensity > energy(16).intensity);
  near(energy(70).pulse, 0.8, 0.01);
});

test("a hammer rests, draws back, and touches the chime as the note starts", () => {
  assert.equal(hammer(99, 99), 0);
  assert.ok(hammer(99, LIFT * 0.6) < 0);
  near(hammer(99, 0), 1);
  near(hammer(0, 99), 1);
  near(hammer(0, 0.08), 1);
  assert.ok(hammer(0.05, 99) < 0.6);
  near(hammer(1, 99), 0);
});

test("the pendulum reaches the end of a swing on each kick, alternating", () => {
  const kicks = onsets([0, 8, 16, 18, 32].map((s) => note(s)));
  const swing = createPendulum(kicks, { sps: 0.125, bars: 4, loop: false });
  const ends = kicks.map((k) => swing(k.start).x);
  ends.forEach((x, i) => assert.ok(i % 2 ? x < -0.3 : x > 0.3, `kick ${i} at ${x}`));
  assert.ok(Math.abs(ends[3]) < Math.abs(ends[2]), "a quick double swings less far");
  near(swing(4).x, (ends[0] + ends[1]) / 2);
  near(swing(8).since, 0);
  // Never beyond the ends it is heading between.
  for (let s = 0; s < 16; s += 0.25) assert.ok(Math.abs(swing(s).x) <= 1);
  assert.ok(Math.abs(swing(63).x) < 0.5, "it dies away after the last kick");
});

test("a looping pendulum crosses the seam without a jump", () => {
  const swing = createPendulum(onsets([0, 8, 20].map((s) => note(s))), { sps: 0.125, bars: 2, loop: true });
  for (const seam of [32, 64, 96]) near(swing(seam - 0.001).x, swing(seam + 0.001).x, 0.01);
  assert.ok(Math.abs(swing(32).x) > 0.3);
});

const marked = { length: 100, sections: [{ type: "intro", start: 0 }, { type: "build", start: 12 }, { type: "drop", start: 24 },
  { type: "breakdown", start: 44 }, { type: "drop", start: 60 }, { type: "outro", start: 76 }, { type: "drop", start: 96 }] };

test("the alignment is the last big entrance with room to settle", () => {
  const mark = alignment(marked, 100);
  near(mark.peak, 0.6);
  near(mark.until, 0.76);
  near(alignment({ length: 80 }, 80).peak, 0.65);
});

test("the rings slow into line, hold through the section and move on", () => {
  const at = direct(marked, 100);
  const bar = (b) => at(b * 16);
  near(bar(60).turn, 0);
  near(bar(70).turn, 0);
  assert.equal(bar(60).align, 1);
  assert.equal(bar(75).align, 1);
  assert.equal(bar(20).align, 0);
  assert.equal(bar(90).align, 0);
  assert.ok(bar(40).turn < bar(50).turn && bar(50).turn < 0 && bar(90).turn > 0);
  // Slower over the last bars before the alignment than in the verse.
  assert.ok(bar(60).turn - bar(59).turn < (bar(41).turn - bar(40).turn) / 4);
  assert.equal(bar(59).open, 0);
  assert.equal(bar(62).open, 1);
  assert.equal(bar(100).open, 0);
  assert.equal(bar(100).wane, 1);
});

test("the camera is square on for the alignment and ends where it began", () => {
  const at = direct(marked, 100);
  const peak = at(60 * 16).shot;
  assert.ok(Math.abs(peak.azimuth) < 0.05);
  const first = at(0).shot, last = at(100 * 16).shot;
  for (const key of Object.keys(first)) near(first[key], last[key], 1e-6);
  assert.deepEqual(at(105 * 16), at(100 * 16));
  // A move lands on the build at bar 12.
  for (let b = 0; b <= 100; b += 0.5) {
    const { shot } = at(b * 16);
    assert.ok(shot.distance > 1 && shot.distance < 3 && shot.elevation > 0.03 && shot.elevation < 0.9, `bar ${b}`);
  }
});

test("a loop comes back to its opening composition and turns whole revolutions", () => {
  const at = direct({}, 64);
  const a = at(40.5), b = at(64 * 16 + 40.5);
  near(b.turn - a.turn, 1);
  for (const key of Object.keys(a.shot)) near(a.shot[key], b.shot[key], 1e-9);
  near(at(64 * 16 * 0.65).turn, 0);
  near(at(64 * 16 - 0.01).shot.distance, at(0).shot.distance, 0.01);
});

test("reduced motion holds one composition for the whole song", () => {
  const at = direct(marked, 100);
  for (let b = 1; b <= 100; b++) assert.deepEqual(at(b * 16, true).shot, at(0, true).shot);
});
