import assert from "node:assert/strict";
import test from "node:test";
import { direct, moodOf, plan } from "./evening.js";
import { ABBEY, COTTAGE, JETTY, heightAt, shore } from "./ground.js";
import { exposureAt, sunDirection, sunlight } from "./light.js";
import { SHOT_NAMES, STANDS, falconAt, shoot } from "./shots.js";
import { ROOST, wheel } from "./wheel.js";

const info = {
  length: 176, bpm: 170,
  sections: [
    { type: "intro", start: 0 }, { type: "build", start: 16 }, { type: "drop", start: 24 }, { type: "drop", start: 56 },
    { type: "breakdown", start: 72 }, { type: "build", start: 96 }, { type: "drop", start: 104 }, { type: "drop", start: 136 },
    { type: "outro", start: 160 },
  ],
};

test("section names are read for their mood, whatever the song calls them", () => {
  assert.equal(moodOf("intro"), "arrive");
  assert.equal(moodOf("build"), "build");
  assert.equal(moodOf("drop2"), "peak");
  assert.equal(moodOf("chorus"), "peak");
  assert.equal(moodOf("breakdown"), "loose");
  assert.equal(moodOf("bridge"), "loose");
  assert.equal(moodOf("crevasse"), "loose");
  assert.equal(moodOf("outro"), "roost");
  assert.equal(moodOf("coda"), "roost");
  assert.equal(moodOf("verse"), "cruise");
  assert.equal(moodOf(undefined), "cruise");
});

test("the falcon strikes on the last big entrance that leaves room to re-form", () => {
  const shape = plan(info, 176);
  assert.equal(shape.introEnd, 16);
  assert.equal(shape.climax, 136);
  assert.equal(shape.outro, 160);
  // A drop in the last fifth of the song is too late; the one before it is used.
  const late = plan({ length: 100, sections: [{ type: "intro", start: 0 }, { type: "drop", start: 48 }, { type: "chorus", start: 58 }, { type: "drop", start: 96 }] }, 100);
  assert.equal(late.climax, 58);
  // A long first section that isn't an introduction doesn't hold the wide shot.
  const head = plan({ length: 162, sections: [{ type: "head", start: 0 }, { type: "hornSolo", start: 32 }, { type: "tag", start: 150 }] }, 162);
  assert.equal(head.introEnd, 8);
  assert.deepEqual(head.cuts.slice(0, 2), [{ bar: 0, shot: "opening" }, { bar: 8, shot: "low" }]);
  // Unmarked songs peak at about 65%, on a four-bar line.
  assert.equal(plan({ length: 80 }, 80).climax, 52);
  assert.equal(plan({}, 64).climax, 40);
});

test("the edit cuts on the bars: the falcon's sequence is fixed and everything else is cut round it", () => {
  const { cuts, climb, stoop, burst, climax, outro } = plan(info, 176);
  assert.equal(cuts[0].shot, "opening");
  for (let i = 1; i < cuts.length; i++) {
    assert.ok(cuts[i].bar > cuts[i - 1].bar + 0.9, `cut ${i} at ${cuts[i].bar}`);
    assert.notEqual(cuts[i].shot, cuts[i - 1].shot, `cut ${i} is a cut`);
    assert.ok(SHOT_NAMES.includes(cuts[i].shot), cuts[i].shot);
  }
  const at = (shot) => cuts.find((c) => c.shot === shot).bar;
  assert.deepEqual([at("inside"), at("chase"), at("burst")], [climb, stoop, burst]);
  assert.ok(climb < stoop && stoop < climax && climax < burst);
  // Behind the falcon for the last few seconds, and out just after it strikes.
  const seconds = 240 / 170;
  assert.ok((climax - stoop) * seconds > 2.5 && (climax - stoop) * seconds < 4);
  assert.ok((burst - climax) * seconds < 0.6);
  assert.deepEqual(cuts.slice(-2).map((c) => c.shot), ["dusk", "night"]);
  assert.equal(cuts.at(-2).bar, outro);
  // Everything away from the falcon falls on a bar line.
  for (const { bar, shot } of cuts) if (!["chase", "burst", "inside", "night"].includes(shot) && bar < climax) assert.equal(bar % 1, 0, `${shot} at ${bar}`);
});

test("shots last about as long at any tempo, and long songs don't sit on one", () => {
  for (const bpm of [60, 84, 120, 174]) {
    const bars = Math.round(240 / (240 / bpm) / 4) * 4;
    const { cuts } = plan({ bpm, length: bars }, bars);
    const longest = Math.max(...cuts.slice(1).map((c, i) => c.bar - cuts[i].bar)) * 240 / bpm;
    assert.ok(longest < 34, `${bpm} bpm: ${longest} s`);
  }
});

test("every section's mood shows in the shots chosen for it", () => {
  const { cuts } = plan(info, 176);
  const during = (from, to) => cuts.filter((c) => c.bar >= from && c.bar < to).map((c) => c.shot);
  assert.equal(during(72, 96)[0], "far");
  assert.ok(during(24, 56).includes("low"));
  // An uneventful song still sees most of the marsh.
  const plain = plan({ bpm: 120, length: 120 }, 120).cuts.map((c) => c.shot);
  assert.ok(new Set(plain).size >= 9, plain.join());
});

test("builds draw the flock in, breakdowns let it go, and it balls up for the falcon", () => {
  const evening = direct(info, 176);
  const gather = (bar) => evening(bar * 16).gather;
  assert.ok(gather(23.5) > gather(17) + 0.3);
  assert.ok(gather(84) < 0.15);
  assert.ok(gather(40) > 0.6);
  assert.ok(gather(135.9) > 0.9);
  assert.ok(evening(135 * 16).dive < 0 && evening(137 * 16).dive === 1);
});

test("the sun goes down with the song and the birds go down to roost in the outro", () => {
  const evening = direct(info, 176);
  const at = (bar) => evening(bar * 16);
  assert.ok(at(0).sun > 6 && at(0).dusk === 0 && at(0).roost === 0);
  assert.ok(at(136).sun > 1 && at(136).sun < 3 && at(136).roost === 0);
  for (let bar = 1; bar <= 176; bar++) assert.ok(at(bar).sun <= at(bar - 1).sun + 1e-9);
  assert.ok(at(159).roost === 0 && at(168).roost > 0.4 && at(176).roost === 1);
  // It is properly dark by the end, whatever the song.
  assert.ok(at(176).sun < -4 && at(176).dusk === 1);
  assert.equal(at(0).arrive, 0);
  assert.equal(at(16).arrive, 1);
  // Past the end holds the last frame.
  assert.equal(at(190).sun, at(176).sun);
  assert.equal(at(190).shot, "night");
});

test("cloud builds towards the falcon", () => {
  const evening = direct(info, 176);
  const towers = (bar) => evening(bar * 16).weather[1];
  assert.ok(towers(136) > towers(60) && towers(60) > towers(0));
  assert.ok(towers(176) < towers(136));
});

test("each shot knows how far through it is", () => {
  const evening = direct(info, 176);
  const { cuts } = evening.plan;
  const [first, second] = [cuts[2], cuts[3]];
  const e = evening((first.bar + second.bar) / 2 * 16);
  assert.equal(e.shot, first.shot);
  assert.ok(Math.abs(e.u - 0.5) < 1e-9);
  assert.ok(Math.abs(e.held - (second.bar - first.bar) / 2 * 240 / 170) < 1e-9);
  assert.equal(evening(first.bar * 16).u, 0);
});

test("a looping song never lands and returns to its opening composition", () => {
  const evening = direct({ bpm: 120 }, 64);
  assert.equal(evening.plan.outro, Infinity);
  const a = evening(0), b = evening(64 * 16), c = evening(64 * 16 + 300);
  assert.equal(b.lap, 1);
  for (const key of ["bar", "sun", "dusk", "roost", "gather", "dive", "shot", "nth"]) assert.equal(a[key], b[key], key);
  assert.equal(c.roost, 0);
  assert.equal(evening(300).shot, c.shot);
  // The last shot before the seam is the first one after it, from the same place.
  const end = evening(64 * 16 - 1e-6), flock = wheel(10, 1, 0.4);
  assert.equal(end.shot, "opening");
  const [from, to] = [shoot(end, flock), shoot(a, flock)];
  from.eye.forEach((v, i) => assert.ok(Math.abs(v - to.eye[i]) < 1e-3));
  // The dive comes round every lap.
  assert.equal(evening(40 * 16).dive, 0);
  assert.equal(evening((64 + 40) * 16).dive, 0);
});

test("reduced motion holds one shot for the whole song, with the birds still in it", () => {
  const evening = direct(info, 176);
  const flock = wheel(10, 1, 0.4);
  const still = shoot(evening(0, true), flock);
  for (let bar = 8; bar <= 176; bar += 8) {
    const e = evening(bar * 16, true);
    assert.equal(e.shot, "opening");
    assert.equal(e.roost, 0);
    assert.ok(e.sun > 1);
    const shot = shoot({ ...e, drift: 0 }, flock);
    assert.deepEqual([shot.eye, shot.look, shot.fov], [shoot({ ...evening(0, true), drift: 0 }, flock).eye, still.look, still.fov]);
  }
});

test("the camera never stands under water, in a bank or among standing reeds", () => {
  const evening = direct(info, 176);
  for (const nth of [0, 1, 2]) for (let k = 0; k < 40; k++) {
    const flock = wheel(k * 9, k * 0.7, (k % 5) / 4);
    for (const shot of SHOT_NAMES) for (const u of [0, 0.5, 1]) {
      const e = { ...evening(80 * 16), shot, nth, u, held: u * 12, strike: shot === "chase" ? -3.3 + 3.6 * u : 2, sun: 0.8 + (k % 7), roost: u };
      const { eye, look, fov, focus } = shoot(e, flock);
      assert.ok([...eye, ...look, fov, focus].every(Number.isFinite), shot);
      const over = eye[1] - Math.max(0, heightAt(eye[0], eye[2]));
      assert.ok(over > 0.4, `${shot} is ${over.toFixed(2)} m up at ${eye}`);
      assert.ok(fov >= 20 && fov <= 80, `${shot} fov ${fov}`);
      // At eye level it is over water, inside the abbey, or somewhere cleared.
      if (eye[1] < 3.2 && !["nave", "bank"].includes(shot)) {
        const open = shore(eye[0], eye[2]) > 0 || STANDS.some(([x, z, r]) => Math.hypot(eye[0] - x, eye[2] - z) < r);
        assert.ok(open, `${shot} stands in the reeds at ${eye}`);
      }
    }
    assert.ok(flock.core[1] > 25, `flock at ${flock.core[1]}`);
  }
});

test("the falcon comes down through the middle of the flock with the sun ahead of it", () => {
  const flock = wheel(40, 2, 0.8);
  const near = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  assert.ok(near(falconAt(0, flock), flock.core) < 1e-6);
  const from = falconAt(-3, flock), to = falconAt(-0.5, flock), sun = sunDirection(0);
  assert.ok(from[1] > to[1] + 40);
  const run = [to[0] - from[0], to[2] - from[2]], l = Math.hypot(...run);
  assert.ok((run[0] * sun[0] + run[1] * sun[2]) / l > 0.98);
  // Fast, and never through the ground.
  assert.ok(near(falconAt(-1, flock), falconAt(-0.9, flock)) / 0.1 > 60);
  for (let t = -9; t < 8; t += 0.1) assert.ok(falconAt(t, flock)[1] >= 5);
});

test("sunlight reddens and fails as the sun goes down, and lingers on high cloud", () => {
  const luma = ([r, g, b]) => 0.2 * r + 0.7 * g + 0.1 * b;
  assert.ok(luma(sunlight(8)) > luma(sunlight(2)) && luma(sunlight(2)) > 0);
  const [r, , b] = sunlight(1.5), [R, , B] = sunlight(9);
  assert.ok(r / b > R / B);
  assert.deepEqual(sunlight(-1), [0, 0, 0]);
  assert.ok(sunlight(-1, 6)[0] > 0.05);
  // The lens opens as the light goes, but never so far that night looks like day.
  for (let d = 8; d > -7; d -= 0.5) assert.ok(exposureAt(d - 0.5) >= exposureAt(d));
  const [x, y, z] = sunDirection(5);
  assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 1e-9 && y > 0 && z < 0 && x < 0);
});

test("the marsh is where the scene expects it", () => {
  assert.ok(heightAt(ABBEY.x, ABBEY.z) > 1.5 && heightAt(COTTAGE.x, COTTAGE.z) > 1);
  // Open water before the abbey, under the boat and at the jetty's end.
  for (const [x, z] of [[-20, -70], [1.2, 66.8], JETTY.to]) assert.ok(shore(x, z) > 1, `${x}, ${z}`);
  assert.ok(shore(...JETTY.from) < 0);
  // There are reeds for the birds to come down into.
  assert.ok(shore(ROOST[0] + 4, ROOST[2]) < 4);
  // The banks shelve: no step of more than half a metre in a metre.
  for (let x = -200; x < 200; x += 7) for (let z = -250; z < 120; z += 7) {
    assert.ok(Math.abs(heightAt(x, z) - heightAt(x + 1, z)) < 0.5);
  }
});
