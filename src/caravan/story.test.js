import assert from "node:assert/strict";
import test from "node:test";
import { ACTS, plan, roles } from "./story.js";

const hull = { bpm: 170, length: 176, sections: [
  { start: 0, type: "intro" }, { start: 16, type: "build" }, { start: 24, type: "drop" }, { start: 56, type: "drop" },
  { start: 72, type: "breakdown" }, { start: 96, type: "build" }, { start: 104, type: "drop" }, { start: 136, type: "drop" },
  { start: 160, type: "outro" }] };
const names = (story) => story.shots.map((s) => s.name);

test("the story is told in order, whatever the tempo", () => {
  for (const bpm of [62, 92, 120, 174]) {
    const story = plan({ ...hull, bpm }, 176);
    const order = names(story).filter((n) => ["crest", "hoist", "vigil", "swallowed", "shelter", "kindle", "emerge", "recede"].includes(n));
    assert.deepEqual([...new Set(order)], ["crest", "hoist", "vigil", "swallowed", "shelter", "kindle", "emerge", "recede"], `${bpm} bpm`);
  }
});

test("the cut has no gaps, never repeats itself, and holds each shot long enough to read", () => {
  for (const bpm of [70, 128, 170]) {
    const { shots } = plan({ ...hull, bpm }, 176);
    assert.equal(shots[0].from, 0);
    assert.equal(shots.at(-1).to, 176);
    shots.forEach((s, i) => {
      assert.ok(s.to > s.from && Number.isInteger(s.from));
      if (i) assert.equal(s.from, shots[i - 1].to);
      if (i) assert.notEqual(s.name, shots[i - 1].name);
      const seconds = (s.to - s.from) * 240 / bpm;
      assert.ok(seconds > 2.5 && seconds < 32, `${s.name} ${seconds}s at ${bpm}`);
    });
  }
});

test("the beacon is lit on the downbeat of the last entrance, inside the storm, and the city walks out after it", () => {
  const story = plan(hull, 176);
  const at = (bar) => story(bar * 16);
  assert.equal(story.turns.climax, 104);
  assert.equal(at(103.9).beacon, 0);
  assert.equal(at(104).shot, "kindle");
  assert.ok(at(104.5).beacon > 1);
  assert.ok(at(103).engulfed > 0.95 && at(104.5).engulfed > 0.95);
  assert.ok(at(103).lights < 0.2 && at(107).lights > 1.5);
  const { out, clear } = story.turns;
  assert.equal(at(out).shot, "emerge");
  assert.ok(at(out).wall > 125, "its bow is still inside");
  assert.ok(at(clear).wall < -200, "and it has left the wall behind");
  assert.equal(at(40).storm, 0);
  assert.equal(at(170).storm, 0);
});

test("the sun goes down through the whole song and the stars come out at the end", () => {
  const story = plan(hull, 176);
  let last = 99;
  for (let bar = 0; bar <= 176; bar += 2) {
    const { sun } = story(bar * 16);
    assert.ok(sun <= last + 1e-9);
    last = sun;
  }
  assert.ok(story(104 * 16).sun > 0 && story(160 * 16).sun < -3);
  assert.equal(story(80 * 16).stars, 0);
  assert.ok(story(172 * 16).stars > 0.9);
  assert.ok(story(0).black === 0 && story(170 * 16).black === 0 && story(176 * 16).black === 1);
});

test("lines come one at a time and fade in and out", () => {
  const story = plan(hull, 176);
  assert.equal(story.lines.length, 5);
  story.lines.forEach((l, i) => {
    assert.ok(l.to > l.from + 1);
    if (i) assert.ok(l.from > story.lines[i - 1].to);
    assert.equal(story(l.from * 16).shown, 0);
    assert.ok(story((l.from + l.to) * 8).shown > 0.95);
  });
});

test("untyped sections are read from how busy they are", () => {
  const info = { bpm: 128, length: 80, sections: [{ name: "Signal", start: 0 }, { name: "Relay", start: 8 }, { name: "Open Water", start: 40 },
    { name: "High Tide", start: 48 }, { name: "Shore", start: 72 }] };
  const busy = Float32Array.from({ length: 80 }, (_, bar) => bar < 8 ? 0.3 : bar < 40 ? 0.9 : bar < 48 ? 0.25 : bar < 72 ? 1 : 0.3);
  assert.deepEqual(roles(info, 80, busy).map((s) => s.role), ["intro", "big", "still", "big", "outro"]);
  assert.equal(plan(info, 80, busy).turns.climax, 48);
});

test("short, slow and unmarked songs still get a beginning, a storm and an end", () => {
  for (const info of [{ bpm: 84, length: 65 }, { bpm: 120, length: 40 }, { bpm: 60, length: 48 }, { bpm: 150, length: 100 },
    { bpm: 84, length: 65, sections: [0, 8, 22, 29, 40, 49, 51].map((start) => ({ start })) }]) {
    const story = plan(info, info.length);
    const seen = names(story);
    for (const name of ["crest", "hoist", "swallowed", "shelter", "kindle", "emerge", "recede"]) assert.ok(seen.includes(name), `${name} in ${JSON.stringify(info)}: ${seen}`);
    assert.equal(story.shots.at(-1).to, info.length);
    assert.equal(story((info.length + 20) * 16).shot, "recede", "held past the end");
  }
});

test("seeking is repeatable, a loop comes back to its opening, and reduced motion holds one picture", () => {
  const story = plan({ bpm: 128 }, 64);
  assert.deepEqual(story(700.5), story(700.5));
  assert.deepEqual(story(64 * 16 + 12), story(12));
  assert.ok(Math.abs(story(64 * 16 - 0.01).sun - story(0).sun) < 0.01);
  assert.equal(story(64 * 16 - 0.01).storm < 0.01, true);
  assert.equal(story(0).black, 0);
  const still = plan(hull, 176);
  for (const bar of [3, 50, 104, 170]) {
    const { bar: _, ...rest } = still(bar * 16, true), { bar: __, ...first } = still(0, true);
    assert.deepEqual(rest, first);
  }
});

test("every act's shots are ones the camera knows", async () => {
  const { SHOTS } = await import("./shots.js");
  for (const { must, reel } of Object.values(ACTS)) for (const name of [...must, ...reel]) assert.ok(SHOTS[name], name);
  for (const name of ["watch", "swallowed", "shelter", "kindle", "emerge", "still"]) assert.ok(SHOTS[name], name);
});
