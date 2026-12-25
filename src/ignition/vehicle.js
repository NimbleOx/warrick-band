import * as THREE from "three";
import { at, createBuilder, smoothstep, tau, v3 } from "./build.js";
import { CHANNEL, hullMaterial } from "./hull.js";

// The vehicle: a graphite core with three boosters at 120°, a short upper
// stage and a wide fairing over the payload. Heights are metres above the
// core's engine plane. Its own design, with no markings.
const WHITE = [0.78, 0.79, 0.8], GRAPHITE = [0.05, 0.055, 0.064], DARK = [0.018, 0.019, 0.022];
const STEEL = [0.3, 0.31, 0.33], TEAL = [0.015, 0.36, 0.35], FOIL = [0.78, 0.52, 0.17], CELL = [0.012, 0.02, 0.07];
const COPPER = [0.22, 0.15, 0.11];
export const REACH = 5.45; // booster centres from the axis
export const BOOSTER_ANGLES = [0, tau / 3, 2 * tau / 3];
export const BANDS = 10;

const ring = (count, radius, y, turn = 0) =>
  Array.from({ length: count }, (_, i) => {
    const angle = turn + i * tau / count;
    return { position: v3(radius * Math.cos(angle), y, radius * Math.sin(angle)), out: v3(Math.cos(angle), 0, Math.sin(angle)) };
  });

// A bell nozzle hanging from `top`, lit inside by a heat channel.
function bell(b, x, z, top, length, exit, chan) {
  const profile = [0, 0.16, 0.4, 0.68, 1].map((t) => [exit * (0.34 + 0.66 * Math.sqrt(t)), top - length * t]);
  const matrix = at(x, 0, z);
  b.lathe(profile, { smooth: true, segments: 24, matrix, color: COPPER, metal: 0.85, rough: 0.42 });
  b.lathe(profile.map(([r, y]) => [r - 0.035, y]), {
    smooth: true, segments: 24, matrix, inside: true, color: DARK, rough: 0.7, chan, lights: [top - length, top],
  });
}

function coreGeometry() {
  const b = createBuilder();
  b.lathe([[3.0, -2.4], [3.34, -2.2], [3.34, -0.4], [3.2, 0]], { color: GRAPHITE, metal: 0.55, rough: 0.5, segments: 56 });
  b.lathe([[0, -2.3], [3.0, -2.4]], { color: DARK, rough: 0.9 });
  bell(b, 0, 0, -2.2, 3.4, 1.2, CHANNEL.heat);
  for (const { position } of ring(4, 1.98, 0, tau / 8)) bell(b, position.x, position.z, -2.2, 3.4, 1.12, CHANNEL.heat + 1);
  // Fuel tank, the ribbed intertank and the cold oxidiser tank above it.
  b.lathe([[3.2, 0], [3.2, 16]], { color: GRAPHITE, metal: 0.25, rough: 0.55, frost: 0.22, segments: 56 });
  b.lathe([[3.2, 16], [3.27, 16.15], [3.27, 18.85], [3.2, 19]], { color: STEEL, metal: 0.7, rough: 0.5, segments: 56, grid: 3.2 });
  b.lathe([[3.2, 19], [3.2, 31], [3.2, 44]], {
    color: GRAPHITE, metal: 0.25, rough: 0.55, segments: 56, frost: (_, y) => 0.6 + 0.4 * smoothstep(y, 19, 40),
  });
  b.lathe([[3.2, 44], [3.2, 44.4]], { color: TEAL, rough: 0.5, segments: 56 });
  b.lathe([[3.2, 44.4], [3.06, 45.4], [2.96, 47.5]], { color: DARK, metal: 0.4, rough: 0.7, segments: 56, grid: 2.2 });
  // Rings of lights: five on the fuel tank, five on the oxidiser tank.
  for (let k = 0; k < BANDS; k++) {
    const y = k < 5 ? 1.5 + k * 2.9 : 20.5 + (k - 5) * 4.4;
    b.lathe([[3.2, y - 0.12], [3.29, y - 0.1], [3.29, y]], { color: STEEL, metal: 0.8, rough: 0.4, segments: 56 });
    b.lathe([[3.275, y], [3.275, y + 1.6]], { color: DARK, rough: 0.35, chan: CHANNEL.band + k, lights: [y, y + 1.6], segments: 56 });
    b.lathe([[3.29, y + 1.6], [3.29, y + 1.7], [3.2, y + 1.72]], { color: STEEL, metal: 0.8, rough: 0.4, segments: 56 });
  }
  // Cable tunnel and feed line up the side that faces away from the tower.
  b.box([0.5, 41, 1.1], at(3.38 * Math.cos(tau / 6), 22, 3.38 * Math.sin(tau / 6), -tau / 6), { color: GRAPHITE, metal: 0.4, rough: 0.6 });
  b.strut(v3(3.55 * Math.cos(-tau / 6), 1, 3.55 * Math.sin(-tau / 6)), v3(3.55 * Math.cos(-tau / 6), 17.5, 3.55 * Math.sin(-tau / 6)), 0.28,
    { color: STEEL, metal: 0.8, rough: 0.35 });
  for (const { position } of ring(4, 3.3, 42.6, tau / 8)) b.box([0.5, 0.6, 0.5], at(position.x, position.y, position.z), { color: STEEL, metal: 0.7, rough: 0.4 });
  return b.geometry();
}

function boosterGeometry() {
  const b = createBuilder();
  b.lathe([[1.72, -2], [2.02, -1.8], [2.02, -0.3], [1.9, 0]], { color: GRAPHITE, metal: 0.55, rough: 0.5 });
  b.lathe([[0, -1.9], [1.72, -2]], { color: DARK, rough: 0.9 });
  bell(b, 0, 0, -1.8, 3.5, 1.3, 0);
  b.lathe([[1.9, 0], [1.9, 11], [1.9, 23.6]], { color: WHITE, rough: 0.5, metal: 0.05, frost: (_, y) => 0.1 + 0.45 * smoothstep(y, 6, 20) });
  // A checked roll band below the shoulder, then the dark tip.
  for (let i = 0; i < 12; i++) {
    for (let row = 0; row < 2; row++) {
      b.lathe([[1.905, 23.6 + row * 1.1], [1.905, 24.7 + row * 1.1]], {
        arc: [i * tau / 12, (i + 1) * tau / 12], segments: 4, color: (i + row) % 2 ? DARK : WHITE, rough: 0.5,
      });
    }
  }
  b.lathe([[1.9, 25.8], [1.9, 29]], { color: WHITE, rough: 0.5, frost: 0.5 });
  // The nose leans in towards the core.
  const lean = at(0, 29, 0);
  lean.elements[4] = -0.13;
  const ogive = [0, 0.14, 0.3, 0.46, 0.62, 0.76, 0.88, 0.96, 1].map((t) => [1.9 * Math.cos(t * Math.PI / 2) ** 0.72, 7.6 * Math.sin(t * Math.PI / 2)]);
  b.lathe(ogive.slice(0, 5), { smooth: true, matrix: lean, color: WHITE, rough: 0.5, frost: 0.3 });
  b.lathe(ogive.slice(4), { smooth: true, matrix: lean, color: GRAPHITE, metal: 0.3, rough: 0.45 });
  b.lathe([[1.905, 3], [1.905, 3.7]], { color: TEAL, rough: 0.5 });
  for (const y of [3.4, 26.4]) {
    for (const z of [-0.9, 0.9]) b.strut(v3(-1.7, y, z), v3(-2.5, y + 0.5, z * 0.55), 0.13, { color: STEEL, metal: 0.8, rough: 0.4 });
    b.strut(v3(-1.7, y - 1.5, 0), v3(-2.5, y + 0.5, 0), 0.13, { color: STEEL, metal: 0.8, rough: 0.4 });
  }
  return b.geometry();
}

function upperGeometry() {
  const b = createBuilder();
  b.lathe([[0, 47.55], [2.9, 47.5]], { color: DARK, rough: 0.8 });
  b.lathe([[2.9, 47.5], [2.9, 58]], { color: WHITE, metal: 0.15, rough: 0.42, frost: 0.4, segments: 56 });
  for (let k = 0; k < BANDS; k++) {
    const y = 48.25 + k * 0.84;
    b.lathe([[2.945, y], [2.945, y + 0.52]], { color: DARK, rough: 0.35, chan: CHANNEL.band + k, lights: [y, y + 0.52], segments: 56 });
  }
  b.lathe([[2.9, 58], [1.75, 59.4]], { color: DARK, metal: 0.5, rough: 0.6, grid: 2.5 });
  b.lathe([[2.93, 56.75], [2.93, 57.1]], { color: TEAL, rough: 0.5, segments: 56 });
  for (const x of [-1.45, 1.45]) bell(b, x, 0, 47.4, 3.1, 1.22, CHANNEL.heat + (x > 0 ? 1 : 0));
  for (const { position, out } of ring(4, 2.98, 57.4, tau / 8)) {
    b.box([0.34, 0.5, 0.5], at(position.x, position.y, position.z, -Math.atan2(out.z, out.x)), { color: STEEL, metal: 0.8, rough: 0.35 });
  }
  // Pressure spheres tucked round the engines.
  for (const { position } of ring(4, 2.05, 47.0, tau / 8)) {
    b.lathe([0, 0.25, 0.5, 0.75, 1].map((t) => [0.48 * Math.sin(t * Math.PI), -0.48 * Math.cos(t * Math.PI)]),
      { smooth: true, segments: 12, matrix: at(position.x, position.y, position.z), color: FOIL, metal: 0.9, rough: 0.35 });
  }
  return b.geometry();
}

function fairingGeometry(side) {
  const b = createBuilder();
  const shell = [[2.95, 58], [3.8, 59.6], [3.8, 61.4], [3.8, 62.2], [3.8, 68], [3.62, 70.2], [3.2, 72.2], [2.5, 74.2], [1.5, 75.7], [0.6, 76.4], [0, 76.6]];
  const from = side * Math.PI, to = from + Math.PI;
  const paint = { smooth: true, segments: 28, metal: 0.05, rough: 0.46 };
  b.lathe(shell.slice(0, 3), { ...paint, arc: [from, to], color: WHITE });
  b.lathe(shell.slice(2, 4), { ...paint, arc: [from, to], color: TEAL });
  // A graphite panel down one quarter of each half, and the dark cap.
  const panel = [from + 1.05, from + 1.75];
  b.lathe(shell.slice(3, 8), { ...paint, arc: [from, panel[0]], segments: 10, color: WHITE });
  b.lathe(shell.slice(3, 8), { ...paint, arc: panel, segments: 8, color: GRAPHITE, metal: 0.3 });
  b.lathe(shell.slice(3, 8), { ...paint, arc: [panel[1], to], segments: 12, color: WHITE });
  b.lathe(shell.slice(7), { ...paint, arc: [from, to], color: GRAPHITE, metal: 0.3 });
  b.lathe(shell.map(([r, y]) => [Math.max(0, r - 0.09), y]), {
    smooth: true, segments: 28, arc: [from, to], inside: true, color: [0.1, 0.12, 0.1], rough: 0.85, grid: 2.4,
  });
  return b.geometry();
}

// The payload: an observatory wrapped in foil, with a sunshade, a dish on
// a boom and two folded solar wings. Its origin is its separation plane.
function payloadGeometry() {
  const b = createBuilder();
  b.lathe([[1.7, 0], [1.25, 0.25], [1.25, 1.3]], { color: STEEL, metal: 0.8, rough: 0.4 });
  bell(b, 0, 0, 0.3, 1.25, 0.52, CHANNEL.heat);
  b.lathe([[1.25, 1.3], [1.55, 1.45], [1.55, 5], [1.2, 5.15]], { color: FOIL, metal: 0.95, rough: 0.34, segments: 36, grid: 5 });
  for (let k = 0; k < BANDS; k++) {
    const y = 1.55 + k * 0.335;
    b.lathe([[1.585, y], [1.585, y + 0.2]], { color: DARK, rough: 0.35, chan: CHANNEL.band + k, lights: [y, y + 0.2], segments: 36 });
  }
  // Telescope barrel and its angled sunshade.
  b.lathe([[1.2, 5.15], [0.92, 5.3], [0.92, 7.4]], { color: WHITE, rough: 0.5, segments: 28 });
  b.lathe([[0.86, 7.4], [0.86, 5.4]], { inside: true, color: DARK, rough: 0.95, segments: 28 });
  b.lathe([[0.92, 7.4], [1.05, 7.45], [1.3, 8.3]], { color: FOIL, metal: 0.95, rough: 0.3, arc: [0.4, Math.PI + 0.9], segments: 16 });
  b.lathe([[1.27, 8.3], [1.02, 7.45]], { inside: true, color: DARK, rough: 0.9, arc: [0.4, Math.PI + 0.9], segments: 16 });
  // High-gain dish on a boom, with its feed.
  b.strut(v3(1.4, 4.3, 0), v3(2.5, 5.2, 0), 0.06, { color: STEEL, metal: 0.8, rough: 0.4 });
  const dish = at(2.5, 5.2, 0, 0, 0, -0.9);
  b.lathe([0, 0.25, 0.5, 0.75, 1].map((t) => [0.85 * t, 0.26 * t * t]), { smooth: true, segments: 24, matrix: dish, color: WHITE, rough: 0.4 });
  b.strut(v3(0, 0, 0).applyMatrix4(dish), v3(0, 0.62, 0).applyMatrix4(dish), 0.03, { color: STEEL, metal: 0.8, rough: 0.4 });
  // Radiator panels and star trackers.
  for (const z of [-1, 1]) b.box([1.3, 1.9, 0.05], at(-0.2, 3.3, z * 1.6), { color: WHITE, rough: 0.3, metal: 0.2, grid: 4 });
  for (const { position } of ring(3, 1.35, 5.25, 0.6)) b.box([0.2, 0.34, 0.2], at(position.x, position.y, position.z), { color: DARK, rough: 0.5 });
  return b.geometry();
}

function panelGeometry() {
  const b = createBuilder();
  b.box([2.5, 2.3, 0.05], at(1.3, 0, 0), { color: CELL, metal: 0.7, rough: 0.22, grid: 6.5, chan: -2 });
  b.box([2.56, 0.07, 0.08], at(1.3, 1.17, 0), { color: STEEL, metal: 0.8, rough: 0.4 });
  b.box([2.56, 0.07, 0.08], at(1.3, -1.17, 0), { color: STEEL, metal: 0.8, rough: 0.4 });
  return b.geometry();
}

// Where the lights and jets sit for each configuration of the vehicle:
// 0 and 1 the full stack (1 without boosters), 2 the upper stage, 3 the payload.
function anchorsFor(stage) {
  const noses = BOOSTER_ANGLES.map((angle) => ({
    position: v3((REACH - 0.95) * Math.cos(angle), 36.7, (REACH - 0.95) * Math.sin(angle)), out: v3(Math.cos(angle), 0, Math.sin(angle)),
  }));
  if (stage < 2) {
    return {
      focus: 36, size: 80,
      strobes: [...ring(4, 3.85, 66, tau / 8), ...ring(4, 3.3, 41, 0), ...ring(3, 3.3, 20.4, tau / 6),
        ...(stage === 0 ? noses : ring(3, 3.4, 1, tau / 6)), ...ring(2, 2.96, 52.6, tau / 4)],
      beacons: [...ring(4, 2.96, 55.9, 0), ...ring(3, 3.3, 31.2, tau / 6), ...ring(1, 3.3, 9.4, tau / 2)],
      jets: [...ring(4, 3.2, 57.4, tau / 8), ...ring(4, 3.55, 42.6, tau / 8)],
      collar: { y: 59, radius: 4.6 },
      wake: { y: 26, radius: stage === 0 ? 8.2 : 4.2 },
      engines: stage === 0
        ? [{ x: 0, z: 0, y: -5.6, radius: 2.7, kind: 0 }, ...BOOSTER_ANGLES.map((angle) => ({ x: REACH * Math.cos(angle), z: REACH * Math.sin(angle), y: -5.3, radius: 1.3, kind: 0 }))]
        : [{ x: 0, z: 0, y: -5.6, radius: 2.7, kind: 0 }],
    };
  }
  if (stage === 2) {
    return {
      focus: 58, size: 30,
      strobes: [...ring(4, 2.96, 57.8, 0), ...ring(4, 2.96, 48, tau / 8), ...ring(4, 1.62, 62.6, 0), ...ring(4, 0.98, 66.6, tau / 8)],
      beacons: [...ring(4, 2.96, 53, tau / 8), ...ring(4, 1.62, 61.2, tau / 8)],
      jets: [...ring(4, 3.2, 57.4, tau / 8), ...ring(4, 3.1, 48.6, tau / 8)],
      collar: { y: 59.2, radius: 3.6 },
      wake: { y: 52, radius: 3.6 },
      engines: [{ x: -1.45, z: 0, y: 44.3, radius: 1.22, kind: 1 }, { x: 1.45, z: 0, y: 44.3, radius: 1.22, kind: 1 }],
    };
  }
  return {
    focus: 63.4, size: 13,
    strobes: [...ring(4, 1.6, 64.4, 0), ...ring(4, 1.6, 60.9, tau / 8), ...ring(4, 0.96, 66.7, tau / 8), ...ring(4, 1.3, 59.7, 0)],
    beacons: [...ring(4, 1.62, 62.7, tau / 8), ...ring(4, 1.62, 63.7, 0)],
    jets: [...ring(4, 1.7, 64.3, tau / 8), ...ring(4, 1.7, 61, tau / 8)],
    collar: { y: 62.4, radius: 2.3 },
    wake: { y: 62.4, radius: 2.3 },
    engines: [{ x: 0, z: 0, y: 58.45, radius: 0.5, kind: 2 }],
  };
}
export const ANCHORS = [0, 1, 2, 3].map(anchorsFor);

export function createVehicle(lights) {
  const material = hullMaterial(lights);
  const root = new THREE.Group();
  const part = (geometry) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const core = part(coreGeometry());
  const upper = part(upperGeometry());
  const boosterShape = boosterGeometry();
  const boosters = BOOSTER_ANGLES.map((angle, i) => {
    // Each booster's nozzle glows on its own channel.
    const geometry = boosterShape.clone();
    const surf = geometry.getAttribute("surf");
    for (let k = 0; k < surf.count; k++) if (surf.getW(k) === 0) surf.setW(k, CHANNEL.heat + 2 + i);
    const mesh = part(geometry);
    mesh.userData.angle = angle;
    return mesh;
  });
  boosterShape.dispose();
  const fairing = [0, 1].map((side) => part(fairingGeometry(side)));
  const payload = new THREE.Group();
  payload.add(part(payloadGeometry()));
  const panelShape = panelGeometry();
  // Each wing is a chain of three panels, folded flat against the bus.
  const wings = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(0, 3.3, side * 1.62);
    hinge.rotation.y = -side * Math.PI / 2;
    payload.add(hinge);
    const panels = [];
    let parent = hinge;
    for (let k = 0; k < 3; k++) {
      const joint = new THREE.Group();
      joint.position.x = k ? 2.6 : 0.12;
      joint.add(part(panelShape));
      parent.add(joint);
      panels.push(joint);
      parent = joint;
    }
    return panels;
  });
  root.add(core, upper, ...boosters, ...fairing, payload);

  /** Pose every part for a flight state (see flight.js). */
  function update(state) {
    const { since, pitch } = state;
    root.rotation.z = -pitch;

    boosters.forEach((mesh, i) => {
      const t = Math.max(0, since.boosters);
      const { angle } = mesh.userData;
      // Pushed off sideways, then left behind, nose swinging out.
      const out = REACH + 3.2 * t + 1.1 * t * t;
      mesh.position.set(out * Math.cos(angle), -2.6 * t * t - 1.5 * t, out * Math.sin(angle));
      mesh.rotation.set(0, -angle, -Math.min(1.9, 0.11 * t + 0.035 * t * t) * (1 + 0.15 * i), "YXZ");
      mesh.rotateY(0.3 * t * (i - 1));
      mesh.visible = t < 16;
    });

    fairing.forEach((mesh, side) => {
      const t = Math.max(0, since.fairing);
      const away = side ? -1 : 1;
      // Hinged at the base: the halves open like a shell, then drop back.
      const open = Math.min(1.25, 0.55 * t) + 0.1 * Math.max(0, t - 2.3);
      mesh.position.set(0, 58, away * (0.5 * t + 1.6 * t * t)).add(v3(0, -3.2 * t * t, 0));
      mesh.rotation.set(away * open, 0, 0);
      mesh.translateY(-58);
      mesh.visible = t < 12;
    });

    const dropped = Math.max(0, since.core);
    core.position.set(-0.25 * dropped, -4.5 * dropped - 2.4 * dropped * dropped, 0.12 * dropped);
    core.rotation.set(0.012 * dropped, 0, 0.02 * dropped);
    core.visible = dropped < 22;

    // After deployment the camera follows the payload: the spent stage backs away.
    const free = Math.max(0, since.deploy);
    upper.position.set(0.1 * free, -0.9 * free - 0.05 * free * free, 0.25 * free);
    upper.rotation.set(0.016 * free, 0, -0.011 * free);
    upper.visible = free < 60;
    payload.position.set(0, 59.4, 0);
    payload.rotation.y = 0.05 * free;
    const unfold = smoothstep(free, 2.5, 11);
    wings.forEach((panels, w) => panels.forEach((joint, k) => {
      const folded = (1 - unfold) * (k === 0 ? Math.PI / 2 : Math.PI) * 0.985;
      joint.rotation.y = (k % 2 ? 1 : -1) * (w ? 1 : -1) * folded;
    }));
  }

  function dispose() {
    material.dispose();
    panelShape.dispose();
    root.traverse((node) => node.geometry?.dispose());
  }
  return { root, update, dispose, material };
}
