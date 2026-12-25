import assert from "node:assert/strict";
import test from "node:test";
import { plan } from "./shots.js";

const info = {
  bpm: 120, length: 96,
  sections: [
    { type: "intro", start: 0 }, { type: "build", start: 8 }, { type: "drop", start: 16 }, { type: "breakdown", start: 40 },
    { type: "build", start: 48 }, { type: "drop", start: 56 }, { type: "outro", start: 80 },
  ],
};
const kinds = (film) => film.shots.map((s) => s.kind);

test("shots cover the song in order, cut on the sections", () => {
  const film = plan(info, 96);
  assert.equal(film.shots[0].start, 0);
  assert.equal(film.shots.at(-1).end, 96);
  film.shots.forEach((shot, i) => {
    assert.ok(shot.end > shot.start);
    if (i) assert.equal(shot.start, film.shots[i - 1].end);
    assert.equal(shot.turn, i);
  });
  for (const { start } of info.sections) assert.ok(film.shots.some((s) => s.start === start), `cut at ${start}`);
  // Nothing holds for much longer than a phrase, and no two neighbours match.
  assert.ok(film.shots.every((s) => s.end - s.start <= 12));
  assert.ok(film.shots.every((s, i) => !i || s.kind !== film.shots[i - 1].kind));
});

test("the roof opens on the last big entrance and is read from above", () => {
  const film = plan(info, 96);
  assert.equal(film.climax, 56);
  assert.equal(film.outro, 80);
  const reveal = film.shots.findIndex((s) => s.kind === "unveil");
  assert.equal(film.shots[reveal].start, 56);
  assert.equal(film.shots[reveal + 1].kind, "zenith");
  assert.equal(kinds(film).filter((k) => k === "unveil").length, 1);
  assert.equal(film.at(55 * 16).open, 0);
  assert.ok(film.at(56 * 16).open > 0 && film.at(56 * 16).open < 0.1);
  assert.equal(film.at(58 * 16).open, 1);
  assert.equal(film.at(60 * 16).lock, 1);
  assert.equal(film.at(30 * 16).lock, 0);
});

test("it begins on the threshold and ends by backing out of it", () => {
  const film = plan(info, 96);
  assert.equal(kinds(film)[0], "threshold");
  assert.equal(kinds(film).at(-1), "withdraw");
  const start = film.at(0);
  assert.equal(start.u, 0);
  assert.ok(start.slots < 0.1 && start.day < 0.2 && start.open === 0 && start.blur === 0);
  const end = { ...film.at(96 * 16) };
  assert.equal(end.u, 1);
  assert.equal(end.blur, 1);
  assert.ok(end.open < 0.25 && end.lock === 0);
});

test("the day only moves forward until the outro, and a seek lands on it", () => {
  const film = plan(info, 96);
  let last = { day: 0, slots: 0 };
  for (let bar = 0; bar <= 80; bar += 0.5) {
    const now = { ...film.at(bar * 16) };
    assert.ok(now.day >= last.day && now.slots >= last.slots);
    assert.ok(now.u >= 0 && now.u <= 1);
    last = now;
  }
  const direct = JSON.stringify(film.at(61.3 * 16));
  film.at(5);
  film.at(90 * 16);
  assert.equal(JSON.stringify(film.at(61.3 * 16)), direct);
  // A build pulls tighter as it goes; elsewhere nothing stirs.
  assert.ok(film.at(52 * 16).stir > film.at(49 * 16).stir);
  assert.equal(film.at(30 * 16).stir, 0);
});

test("a looping song comes back to its opening frame", () => {
  const film = plan({ bpm: 100 }, 64);
  assert.equal(kinds(film)[0], "threshold");
  assert.equal(kinds(film).at(-1), "withdraw");
  assert.ok(kinds(film).includes("unveil") && kinds(film).includes("zenith"));
  const first = { ...film.at(0) }, last = { ...film.at(64 * 16 - 0.001) }, lapped = { ...film.at(64 * 16) };
  for (const key of ["day", "slots", "open", "lock"]) assert.ok(Math.abs(first[key] - last[key]) < 0.01, key);
  assert.equal(lapped.shot, first.shot);
  assert.equal(lapped.u, 0);
  assert.equal(film.at(3 * 64 * 16 + 20 * 16).index, film.at(20 * 16).index);
});

test("a song with no marked peak takes its loudest stretch", () => {
  const weight = new Float32Array(64).fill(1);
  weight.fill(6, 36, 48);
  const sections = [{ type: "a", start: 0 }, { type: "b", start: 12 }, { type: "a", start: 24 }, { type: "c", start: 36 }, { type: "a", start: 48 }];
  const film = plan({ bpm: 90, length: 64, sections }, 64, weight);
  assert.equal(film.climax, 36);
  assert.equal(film.shots.find((s) => s.kind === "unveil").start, 36);
  // Section names the planner has never seen are sorted by how much plays.
  assert.equal(film.shots.find((s) => s.start === 36).mood, "big");
  // With nothing to go on the roof opens about two thirds of the way in.
  const bare = plan({ bpm: 90, length: 40 }, 40);
  assert.ok(bare.climax > 20 && bare.climax < 32);
  assert.equal(kinds(bare).at(-1), "withdraw");
});

test("very short and oddly marked songs still plan", () => {
  for (const [given, bars] of [[{ bpm: 120, length: 4 }, 4], [{ bpm: 120, length: 8, sections: [{ type: "drop", start: 2 }] }, 8],
    [{ bpm: 120, length: 30, sections: [{ type: "intro", start: 0 }, { type: "outro", start: 26 }] }, 30]]) {
    const film = plan(given, bars);
    assert.equal(film.shots[0].start, 0);
    assert.equal(film.shots.at(-1).end, bars);
    assert.ok(film.shots.every((s) => s.end > s.start));
    for (let step = 0; step <= bars * 16; step += 7) assert.ok(Number.isFinite(film.at(step).day));
  }
});
