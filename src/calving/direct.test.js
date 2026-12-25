import assert from "node:assert/strict";
import test from "node:test";
import { climaxOf, direct, frameShot } from "./direct.js";

const info = {
  length: 168,
  bpm: 150,
  sections: [
    { type: "intro", start: 0 }, { type: "verse", start: 16 }, { type: "build", start: 32 },
    { type: "drop", start: 40 }, { type: "crevasse", start: 56 }, { type: "build", start: 72 },
    { type: "drop", start: 80 }, { type: "breakdown", start: 104 }, { type: "build", start: 120 },
    { type: "thaw", start: 128 }, { type: "outro", start: 152 },
  ],
};

test("the great calving is the last big entrance with time left to look inside", () => {
  assert.equal(climaxOf(info, 168), 128);
  assert.equal(climaxOf({ length: 100, sections: [{ type: "drop", start: 48 }, { type: "drop", start: 96 }] }, 100), 48);
  assert.equal(climaxOf({ length: 80 }, 80), 52);
  assert.equal(climaxOf({}, 64), 48);
  // No named drop: the last section that isn't a rest or a build.
  assert.equal(climaxOf({ length: 60, sections: [{ type: "intro", start: 0 }, { type: "tango", start: 30 }, { type: "outro", start: 52 }] }, 60), 30);
});

test("a seek lands on the same shot, hour and state of the ice as playing to it", () => {
  const { at, peak, cuts } = direct(info, 168);
  assert.equal(cuts[0].kind, "establish");
  assert.equal(cuts.find((c) => c.from === peak).kind, "reveal");
  assert.equal(cuts.at(-1).kind, "high");
  assert.equal(cuts.findLast((c) => c.to === peak).kind, "tower");
  assert.deepEqual(at(77 * 16 + 3), at(77 * 16 + 3));
  assert.ok(at(peak * 16 - 1).open < 0);
  assert.equal(at(peak * 16).open, 0);
  assert.equal(at(peak * 16).kind, "reveal");
  assert.ok(at(8 * 16).night < 0.2);
  assert.equal(at(140 * 16).night, 1);
  assert.equal(at(100 * 16).still, 0);
  assert.equal(at(167 * 16).still, 1);
  // Beyond the last bar it holds the final frame.
  assert.deepEqual(at(400 * 16), at(168 * 16));
});

test("no shot is held too long and none repeats straight away", () => {
  const tango = {
    length: 116,
    sections: [
      { type: "tick", start: 0 }, { type: "groove", start: 12 }, { type: "lament", start: 36 },
      { type: "clockwork", start: 56 }, { type: "groove", start: 76 }, { type: "final", start: 92 },
    ],
  };
  for (const song of [info, tango, { length: 80 }, {}]) {
    const bars = song.length ?? 64;
    const { cuts } = direct(song, bars);
    for (const [i, cut] of cuts.entries()) {
      assert.ok(cut.to - cut.from <= 24, `${cut.kind} runs ${cut.to - cut.from} bars`);
      if (i) assert.notEqual(cut.kind, cuts[i - 1].kind, `two ${cut.kind} shots at bar ${cut.from}`);
      if (i) assert.equal(cut.from, cuts[i - 1].to);
    }
    assert.equal(cuts.at(-1).to, bars);
  }
});

test("a looping song comes back to its opening composition", () => {
  const { at, loop } = direct({ bpm: 120 }, 64);
  assert.ok(loop);
  assert.deepEqual(at(0), at(64 * 16));
  assert.deepEqual(at(700.5), at(64 * 16 + 700.5));
  assert.equal(at(0).kind, "establish");
  assert.ok(at(47 * 16).open < 0 && at(50 * 16).open > 0);
  assert.equal(at(63 * 16).still, 0);
  assert.ok(Math.abs(at(1).night - at(64 * 16 - 1).night) < 0.01);
});

test("reduced motion holds one composition for the whole song", () => {
  const { at } = direct(info, 168);
  for (let bar = 1; bar <= 168; bar += 7) assert.deepEqual(at(bar * 16, true).shot, at(0, true).shot);
});

test("every shot keeps the camera above the water, in front of the wall, looking at it", () => {
  const { at } = direct(info, 168);
  for (let step = 0; step < 168 * 16; step += 8) {
    const view = at(step);
    const { pos, look, fov } = frameShot(view.shot, step * 0.1, 1);
    assert.ok(pos[1] > 0.8 && pos[2] > 20, `${view.kind} at ${pos}`);
    assert.ok(look[2] < pos[2]);
    assert.ok(fov > 20 && fov < 75);
    assert.ok(Math.abs(view.focus.x) < 300 && view.focus.half > 10);
  }
  // A narrow picture widens the lens instead of cropping the wall.
  const shot = at(0).shot;
  assert.ok(frameShot(shot, 0, 0, 0.6).fov > frameShot(shot, 0, 0, 4 / 3).fov);
});
