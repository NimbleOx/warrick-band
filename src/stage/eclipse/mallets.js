// The concert vibraphone keeps the bar and resonator positions from the
// playing rig. Its two banks are suspended in a tapered touring frame.
import * as THREE from "three";
import { box, gloss, group, matte, merged, mesh, metal, once, rod } from "../parts.js";

const bronze = metal(0xe7bc77, 0.32);
const nickel = metal(0xb8b9bd, 0.32);
const enamel = gloss(0x1c1e22, 0.34);
const rubber = matte(0x101115);

// A single unit tube, scaled to pitch by the player's instance matrix.
// The rolled lip surrounds a dark bore. A narrow band marks the tuning cap.
function resonator() {
  const profile = [
    [0, -0.5, 0.32], [0.466, -0.5, 0.8], [0.5, -0.493, 1], [0.5, -0.472, 1],
    [0.49, -0.47, 0.22], [0.49, -0.46, 0.22], [0.49, -0.458, 0.9],
    [0.49, 0.48, 0.9], [0.5, 0.493, 1], [0.45, 0.5, 1], [0.43, 0.48, 0.04], [0, 0.35, 0.01],
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 16);
  const colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const value = profile[i % profile.length][2];
    colors.push(value, value, value);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

const tube = new THREE.MeshStandardMaterial({ color: 0xcf9f69, metalness: 0.86, roughness: 0.36, vertexColors: true });
// A satin finish keeps the light on the struck bar visible
// even when the stage lamps are reflected in the adjacent notes.
const bar = new THREE.MeshStandardMaterial({ color: 0xccac77, metalness: 0.74, roughness: 0.55 });
bar.userData.shared = true;
tube.userData.shared = true;

let cabinet;
function buildFrame(spec, total, near, far) {
  const edge = total / 2 + 0.045;
  const mid = (near + far) / 2;
  const { high, thick } = spec;
  const black = [], silver = [], brass = [], tyres = [];
  const block = (list, x, y, z, w, h, d, yaw = 0, tilt = 0) => {
    list.push(new THREE.BoxGeometry(w, h, d).rotateX(tilt).rotateY(yaw).translate(x, y, z));
  };
  const shaft = (list, a, b, r) => {
    const line = rod(a, b, r, nickel, { sides: 8 });
    line.updateMatrix();
    list.push(line.geometry.clone().applyMatrix4(line.matrix));
  };
  const axle = (list, x, y, z, r, length) => {
    list.push(new THREE.CylinderGeometry(r, r, length, 16).rotateX(Math.PI / 2).translate(x, y, z));
  };
  // Two deep stringers support each set of bars at the vibration nodes.
  // Each resonator bank hangs from a pair of polished rods below them.
  const taper = (spec.long[0] - spec.long[1]) * 0.28;
  const offset = (spec.long[0] + spec.long[1]) * 0.14;
  const yaw = -Math.atan2(taper, edge * 2);
  for (const [z, y] of [[near, high - thick], [far, high + 0.028 - thick]]) {
    for (const side of [-1, 1]) {
      const rail = z + side * offset;
      block(black, 0, y - 0.033, rail, edge * 2 + 0.006, 0.057, 0.024, side * yaw);
      block(brass, 0, y - 0.049, rail + side * 0.012, edge * 2, 0.006, 0.002, side * yaw);
      shaft(tyres, [-edge, y - 0.005, rail - side * taper / 2], [edge, y - 0.005, rail + side * taper / 2], 0.005);
      block(silver, 0, y - 0.082, z + side * 0.023, edge * 2, 0.014, 0.009);
    }
  }
  // Brass plate with the same three diagonal strokes as the loudspeakers.
  const face = far + offset + 0.016;
  block(brass, 0, high - 0.016, face, 0.128, 0.033, 0.005, yaw);
  for (const x of [-0.018, 0, 0.018]) {
    black.push(new THREE.BoxGeometry(0.009, 0.021, 0.003).rotateZ(-0.4).translate(x, high - 0.016, face + 0.004));
  }
  for (const side of [-1, 1]) {
    const x = side * edge;
    const span = (far - near) / 2 + offset + side * taper / 2;
    block(black, x, high - 0.041, mid, 0.066, 0.119, 2 * span + 0.081);
    block(brass, x, high - 0.053, mid, 0.068, 0.008, 2 * span + 0.083);
    block(black, x, 0.105, mid, 0.05, 0.04, 2 * span + 0.055);
    block(black, x, 0.19, mid, 0.046, 0.172, 0.045);
    for (const z of [mid - span, mid + span]) {
      block(black, x, 0.324, z, 0.044, 0.447, 0.044);
      block(silver, x, 0.674, z, 0.033, 0.29, 0.033);
      for (const y of [0.15, 0.53, 0.794]) {
        block(black, x, y, z, 0.057, 0.043, 0.057);
        axle(brass, x, y, z + 0.029, 0.009, 0.008);
      }
      block(silver, x, 0.076, z, 0.042, 0.035, 0.034);
      axle(tyres, x, 0.041, z, 0.041, 0.036);
      axle(silver, x, 0.041, z, 0.021, 0.04);
      axle(black, x, 0.041, z, 0.009, 0.043);
    }
    shaft(black, [x, 0.113, mid], [side * 0.35, 0.264, mid], 0.014);
    shaft(black, [x, 0.108, mid], [x, 0.49, mid + span], 0.011);
  }
  // Damper pedal, pivot and the link to the felt between the banks.
  block(black, 0, 0.259, mid, 2 * edge, 0.041, 0.056);
  block(black, 0, high - 0.034, mid, 2 * edge, 0.038, 0.036);
  block(tyres, 0, high - 0.01, mid, total, 0.015, 0.041);
  shaft(silver, [0, 0.076, mid], [0, high - 0.034, mid], 0.009);
  block(black, 0, 0.155, mid, 0.043, 0.202, 0.045);
  block(brass, 0, 0.051, mid - 0.24, 0.088, 0.014, 0.47, 0, -0.1);
  block(tyres, 0, 0.045, mid - 0.39, 0.081, 0.01, 0.161, 0, -0.1);
  block(silver, 0, 0.076, mid, 0.105, 0.026, 0.026);
  // A motor on the treble end drives the spindles above the tubes.
  block(black, -edge, high - 0.152, far, 0.092, 0.105, 0.141);
  for (let i = 0; i < 5; i++) block(silver, -edge, high - 0.13 - 0.011 * i, far + 0.071, 0.061, 0.004, 0.003);
  const made = group();
  for (const [parts, finish] of [[black, enamel], [silver, nickel], [brass, bronze], [tyres, rubber]]) {
    const geometry = merged(parts);
    geometry.userData.shared = true;
    made.add(mesh(geometry, finish));
  }
  return made;
}

export function vibraphone(spec, total, near, far) {
  cabinet ??= buildFrame(spec, total, near, far);
  return {
    frame: cabinet.clone(),
    bar,
    tube,
    barShape: once("vibraphone:bar", () => box(0.045, 0.013, 0.3, 0.002, 1).clone().scale(1 / 0.045, 1 / 0.013, 1 / 0.3)),
    tubeShape: once("vibraphone:tube", resonator),
  };
}
