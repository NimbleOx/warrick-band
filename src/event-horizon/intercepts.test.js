import assert from "node:assert/strict";
import test from "node:test";
import * as THREE from "three";
import { createIntercepts } from "./intercepts.js";
import { castParts } from "./parts.js";
import { createShip } from "./ship.js";

test("an asteroid arrives across the loop, meets the bow beam and clears on a seek", () => {
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 4/3, .2, 360);
  camera.position.z = 36;
  camera.updateMatrixWorld();
  const ship = createShip();
  const encounters = createIntercepts(world);
  const tracks = [{ name: "kick", kind: "hits", notes: [{ start: .25, velocity: 1, length: 0 }] }];
  encounters.assign(castParts(tracks, 64, .125, true), 64, .125, true);
  function frame(step, active = true) {
    ship.quaternion.identity();
    encounters.update([{ ship }], camera, { x: .335, y: .275, fit: 1 }, step, active);
    return world.children.filter(m => m.visible);
  }
  const [rock] = frame(1020);
  const distance = camera.position.z - rock.position.z;
  const [target, flash] = frame(1025.5);
  assert.equal(rock, target);
  assert.ok(camera.position.z - target.position.z < distance);
  const u = flash.material.uniforms;
  assert.ok(u.age.value > 0 && u.beam.value > .8);
  const muzzle = ship.worldToLocal(u.from.value.clone());
  assert.ok(Math.abs(muzzle.z - ship.geometry.boundingBox.min.z) < .1);
  const hit = u.hit.value.clone().project(camera);
  const centre = target.position.clone().project(camera);
  assert.ok(Math.hypot(hit.x - centre.x, hit.y - centre.y) < 1e-6);
  assert.deepEqual(frame(1025.5, false), []); // reduced motion or stopped
  assert.deepEqual(frame(128), []);
  frame(1.5);
  assert.ok(rock.position.clone().project(camera).distanceTo(centre) < 1e-6);
  encounters.assign([]);
  assert.deepEqual(frame(1.5), []);
});
