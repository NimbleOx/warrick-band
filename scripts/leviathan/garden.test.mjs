import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { direct, pose } from "../../src/leviathan/dive.js";
import { speciesOf } from "../../src/leviathan/species.js";
import { planting } from "../../src/leviathan/garden.js";
import { seabed } from "../../src/leviathan/reef.js";
import { colony } from "../../src/leviathan/colony.js";

test("a sample identifies a lead, and different parts of the same kit grow independently", () => {
  const tracks = [
    ["lead", "strings-spiccato", "fan"], ["lead", "vibraphone", "bells"],
    ["sub", null, "plates"], ["hornPad", "horn", "plume"], ["horn", "horn", "chimneys"],
    ["kick", "drums", "bells"], ["snare", "drums", "chimneys"], ["hat", "drums", "polyps"],
  ];
  for (const [name, sample, expected] of tracks) {
    const kind = sample === "drums" ? "hits" : "notes";
    assert.equal(speciesOf({ name, sample, kind }), expected);
  }
});

test("every coral has a buried foot and flexible tips", () => {
  for (const species of ["bells", "polyps", "plates", "fan", "chimneys", "plume"]) {
    const mesh = colony(species, 2);
    const { position, paint, signal } = mesh.geometry.attributes;
    assert.equal(signal.count, 2);
    assert.equal(position.count, paint.count);
    assert.ok(paint.array.every(Number.isFinite));
    assert.ok(position.array.every(Number.isFinite));
    assert.ok(position.array.some((n, i) => i % 3 === 1 && n < -0.1), species);
    assert.ok(paint.array.some((n, i) => i % 3 === 2 && n > 0.7), species);
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});

const tracks = Array.from({ length: 24 }, (_, i) => ({ kind: i < 16 ? "hits" : "notes" }));
const dive = direct({ length: 100 }, 100);

function lens(time, bar, aspect = 4 / 3, calm = false) {
  const camera = new THREE.PerspectiveCamera(46, aspect, 0.5, 110);
  pose(new THREE.Group(), new THREE.Group(), camera, new THREE.Vector2(),
    { time, bass: 0.5, calm, ...dive(bar * 16, calm) });
  camera.updateMatrixWorld();
  return camera;
}

test("the arc keeps each of 24 fixed colonies reachable through the reveal on narrow screens", () => {
  const roots = planting(tracks);
  assert.equal(roots.length, tracks.length);
  assert.deepEqual(roots, planting(tracks));
  for (const { x, y, z } of roots) assert.ok(y <= seabed(x, z));
  for (const aspect of [256 / 220, 4 / 3]) {
    for (const bar of [0, 8, 40, 65, 90]) {
      for (let time = 0; time < 80; time += 2) {
        const camera = lens(time, bar, aspect);
        const projected = roots.map(({ x, y, z, size }) => new THREE.Vector3(x, y + 0.55 * size, z).project(camera));
        for (const [i, p] of projected.entries()) {
          assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1 && p.z < 1, i);
          for (const q of projected.slice(i + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 0.06);
        }
      }
    }
  }
});

test("the camera drifts in normal motion and holds position and zoom in reduced motion", () => {
  assert.ok(lens(0, 65).position.distanceTo(lens(5, 65).position) > 3);
  const a = lens(0, 0, 4 / 3, true), b = lens(25, 65, 4 / 3, true);
  assert.ok(a.matrixWorld.equals(b.matrixWorld));
  assert.equal(a.fov, b.fov);
});
