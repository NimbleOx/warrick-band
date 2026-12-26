import assert from "node:assert/strict";
import test from "node:test";
import { PerspectiveCamera, Vector3 } from "three";
import { PLATE } from "./hall.js";
import { fit, frameShot, hides } from "./camera.js";
import { plan } from "./shots.js";

const sections = [
  { type: "intro", start: 0 }, { type: "build", start: 8 }, { type: "drop", start: 24 }, { type: "breakdown", start: 56 },
  { type: "build", start: 72 }, { type: "drop", start: 80 }, { type: "outro", start: 112 },
];
const film = plan({ bpm: 120, length: 128, sections }, 128);

function rim(camera) {
  let left = 1, right = -1, top = -1, bottom = 1;
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * 2 * Math.PI;
    const p = new Vector3(Math.sin(a) * PLATE, 0, Math.cos(a) * PLATE).project(camera);
    assert.ok(p.z > -1 && p.z < 1);
    left = Math.min(left, p.x); right = Math.max(right, p.x);
    top = Math.max(top, p.y); bottom = Math.min(bottom, p.y);
  }
  return { left, right, top, bottom };
}

test("every kind of shot is in this film", () => {
  const kinds = new Set(film.shots.map((s) => s.kind));
  for (const kind of ["threshold", "zenith", "across", "lean", "gallery", "unveil", "withdraw"]) assert.ok(kinds.has(kind), kind);
});

test("the whole floor is in the picture at every moment, whatever its shape", () => {
  for (const aspect of [0.6, 1, 4 / 3, 1.45, 2.2]) {
    const camera = new PerspectiveCamera(50, aspect, 0.2, 1800);
    for (let bar = 0; bar <= 128; bar += 0.5) {
      for (const calm of [false, true]) {
        const cut = film.at(bar * 16);
        frameShot(camera, cut, { facing: bar % 5, calm, jolt: 1, time: bar * 2 });
        const { left, right, top, bottom } = rim(camera);
        const where = `${cut.shot.kind} at bar ${bar}, ${aspect}`;
        assert.ok(left > -1 && right < 1 && bottom > -1, where);
        assert.ok(top < 0.8, `clear of the picker: ${where}`);
        assert.ok(right - left > 1.75 || top - bottom > 1.55, `and fills it: ${where}`);
      }
    }
  }
});

test("dragging walks round the floor without losing any of it", () => {
  const camera = new PerspectiveCamera(50, 4 / 3, 0.2, 1800);
  for (const bar of [4, 26, 45, 82, 90]) {
    for (const x of [-1, 0.4, 1]) for (const y of [-1, -0.5, 0.5, 1]) {
      frameShot(camera, film.at(bar * 16), { drag: { x, y }, time: 3 });
      const { left, right, top, bottom } = rim(camera);
      assert.ok(left > -1 && right < 1 && bottom > -1 && top < 0.8);
    }
  }
});

test("reduced motion holds one frame", () => {
  const camera = new PerspectiveCamera(50, 4 / 3, 0.2, 1800);
  const at = (bar) => {
    frameShot(camera, film.at(bar * 16), { calm: true, time: bar, jolt: 1 });
    return [...camera.position.toArray(), ...camera.quaternion.toArray(), camera.fov];
  };
  assert.deepEqual(at(3), at(84));
});

test("a wider view is needed from lower down", () => {
  assert.ok(fit(13.4, 7, 4 / 3).fov > fit(13.2, 12, 4 / 3).fov);
  assert.ok(fit(0.6, 30, 4 / 3, 1).pitch > fit(13.2, 12, 4 / 3).pitch);
});

test("only a monolith in front of the sand is made faint", () => {
  const stone = (angle) => ({ foot: new Vector3(Math.sin(angle) * 11.8, 0.7, Math.cos(angle) * 11.8), high: 4.5, size: 1 });
  const low = new Vector3(0, 8, 13.4), above = new Vector3(0, 30, 0.6);
  assert.equal(hides(low, stone(0.2)), 1);
  assert.equal(hides(low, stone(Math.PI)), 0);
  for (let a = 0; a < 6; a += 0.5) assert.equal(hides(above, stone(a), 1.4), 0);
});
