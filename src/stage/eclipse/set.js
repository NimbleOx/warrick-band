// A rooftop show. A raking sun behind the band casts the shadows towards
// the camera. Cooler stage lights separate the players from the skyline.
import * as THREE from "three";
import { box, dispose, ease, group, lit, matte, merged, mesh, metal } from "../parts.js";
import { createDeck } from "./deck.js";
import { createSky } from "./sky.js";
import { createLighting } from "./lighting.js";

const STAGE = 9;

export function createSet(scene) {
  const room = group([], { name: "set" });
  scene.add(room);
  scene.background = new THREE.Color(0x08121a);
  scene.fog = new THREE.Fog(0x253742, 16, 40);
  const sky = createSky(room);
  const rig = createLighting(room);
  createDeck(room, STAGE);

  const sun = new THREE.DirectionalLight(0xff8f38);
  sun.position.set(-3.5, 3, -8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 0.1, far: 24 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.009;
  sun.shadow.bias = -0.00016;
  sun.shadow.radius = 3;
  const key = new THREE.SpotLight(0xffcba6, 0, 28, 0.69, 0.8);
  key.position.set(-4, 6.5, 5);
  key.target.position.set(0, 1, 0);
  const edge = new THREE.DirectionalLight(0x32d7ff);
  edge.position.set(7, 3, -3);
  const fill = new THREE.DirectionalLight(0x7fbdff);
  fill.position.set(4, 2, 7);
  room.add(sun, key, key.target, edge, fill);

  const risers = group([], { name: "risers" });
  room.add(risers);
  const trim = lit(0xff913e, { strength: 2.2 });
  trim.userData.shared = true;
  let pulse = 0;
  return {
    riser(x, z, wide, deep, high, yaw) {
      const platform = group([], { at: [x, 0, z], turn: [0, yaw, 0] });
      const rail = metal(0x65717a, 0.36);
      platform.add(
        mesh(box(wide - 0.02, high - 0.05, deep - 0.02, 0.02, 1), matte(0x111319), { at: [0, (high - 0.05) / 2, 0] }),
        mesh(box(wide, 0.05, deep, 0.008, 1), matte(0x20222a, 0.79), { at: [0, high - 0.025, 0] }),
        mesh(box(wide * 0.86, 0.012, deep, 0.004, 1), trim, { at: [0, high - 0.076, 0], shadow: false }),
      );
      for (const side of [-1, 1]) {
        platform.add(mesh(box(0.042, high, deep, 0.005, 1), rail, { at: [side * (wide / 2 - 0.03), high / 2, 0] }));
      }
      // Sections of flight-case siding with recessed grips and edge trim.
      const frames = [], insets = [];
      const count = Math.max(2, Math.round(wide / 1.18));
      const panel = wide / count;
      for (let i = 0; i < count; i++) {
        const mid = (i + 0.5) * panel - wide / 2;
        if (i) frames.push(box(0.017, high - 0.05, deep - 0.01).clone().translate(mid - panel / 2, (high - 0.05) / 2, 0));
        const grip = high - 0.19;
        frames.push(box(0.2, 0.091, 0.013).clone().translate(mid, grip, deep / 2 - 0.004));
        insets.push(box(0.18, 0.07, 0.012).clone().translate(mid, grip, deep / 2));
        frames.push(box(0.144, 0.014, 0.011).clone().translate(mid, grip, deep / 2 + 0.009));
      }
      platform.add(mesh(merged(frames), rail), mesh(merged(insets), matte(0x06080a)));
      risers.add(platform);
    },
    clearRisers() {
      dispose(risers);
      risers.clear();
    },
    update({ dt, time, energy, beat, lights, calm, height }) {
      pulse = Math.max(calm ? 0 : beat, ease(pulse, 0, dt, 0.42));
      sky(calm ? 0 : time, lights, height);
      rig(calm ? 0 : time, energy, pulse, lights);
      trim.glow = lights * (0.68 + pulse * 0.5);
      sun.intensity = lights * (7.7 + energy * 1.2);
      key.intensity = 162 * lights;
      fill.intensity = 0.6 * lights;
      edge.intensity = lights * (4.2 + energy + pulse * 0.8);
      scene.environmentIntensity = 0.3 * lights;
    },
  };
}
