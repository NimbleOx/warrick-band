import * as THREE from "three";
import { at, createBuilder, smoothstep, tau, v3 } from "./build.js";
import { CHANNEL, DECALS, FINISH, hullMaterial } from "./hull.js";

// The vehicle: a white core with three boosters at 120°, a short upper stage
// and a wide fairing over an observatory. Heights are metres above the core's
// engine plane. Its own design, with its own livery.
const WHITE = [0.8, 0.8, 0.79], GRAPHITE = [0.045, 0.05, 0.058], DARK = [0.016, 0.017, 0.02];
const STEEL = [0.42, 0.43, 0.45], TEAL = [0.01, 0.3, 0.3], FOIL = [0.86, 0.55, 0.17], SILVER = [0.75, 0.76, 0.78], CELL = [0.012, 0.022, 0.085];
const BRONZE = [0.32, 0.22, 0.15], ORANGE = [0.75, 0.2, 0.03];
const metal = (color, rough = 0.35) => ({ color, metal: 0.95, rough, chan: FINISH.metal });
const quilt = (color) => ({ color, rough: 0.85, chan: FINISH.quilt });
const foil = (color = FOIL) => ({ color, metal: 1, rough: 0.3, chan: FINISH.foil });
export const REACH = 5.45; // booster centres from the axis
export const BOOSTER_ANGLES = [0, tau / 3, 2 * tau / 3];
export const BANDS = 10;

const ring = (count, radius, y, turn = 0) =>
  Array.from({ length: count }, (_, i) => {
    const angle = turn + i * tau / count;
    return { angle, position: v3(radius * Math.cos(angle), y, radius * Math.sin(angle)), out: v3(Math.cos(angle), 0, Math.sin(angle)) };
  });

// An engine: a regeneratively cooled bell with stiffening bands, the
// manifold round its throat, a turbopump and the plumbing between them. Lit
// inside by a heat channel.
function engine(b, { x, z, top, length, exit, chan, pump = 1, skirt = null }) {
  const matrix = at(x, 0, z);
  const curve = (t) => exit * (0.3 + 0.7 * Math.sqrt(t));
  const profile = Array.from({ length: 13 }, (_, i) => [curve(i / 12), top - length * (0.18 + 0.82 * i / 12)]);
  b.lathe(profile, { smooth: true, segments: 40, matrix, ...metal(skirt ?? BRONZE, 0.36) });
  b.lathe(profile.map(([r, y]) => [r - 0.035, y]), {
    smooth: true, segments: 40, matrix, inside: true, color: DARK, rough: 0.6, metal: 0.4, chan, lights: [top - length, top - length * 0.18],
  });
  const local = (r, y, a) => v3(x + r * Math.cos(a), y, z + r * Math.sin(a));
  for (const t of [0.12, 0.26, 0.42, 0.6, 0.8, 1]) {
    const r = curve(t), y = top - length * (0.18 + 0.82 * t);
    b.lathe([[r, y - 0.035], [r + 0.05, y - 0.02], [r + 0.05, y + 0.02], [r, y + 0.035]], { segments: 40, matrix, ...metal(STEEL, 0.3) });
  }
  const throat = exit * 0.34, neck = top - length * 0.18;
  b.lathe([[throat, neck], [throat * 1.25, neck + 0.12], [throat * 1.25, neck + 0.4], [throat * 0.8, neck + 0.62], [throat * 0.8, top]], { segments: 24, matrix, ...metal(STEEL, 0.3) });
  b.lathe(Array.from({ length: 9 }, (_, i) => [throat * 1.42 + 0.11 * Math.sin(i / 8 * tau), neck + 0.02 - 0.11 * Math.cos(i / 8 * tau)]), { smooth: true, segments: 24, matrix, ...metal(SILVER, 0.25) });
  for (let k = 0; k < pump; k++) {
    const a = Math.atan2(z, x || 0.001) + 2.1 + k * 2.4, r = throat * 2.2;
    const foot = local(r, neck - 0.25, a), head = local(r, neck + 0.55, a);
    b.strut(foot, head, exit * 0.19, metal(SILVER, 0.28), 14);
    b.ball(foot, exit * 0.2, metal(STEEL, 0.3), 7);
    b.pipe([head, local(r * 0.7, neck + 0.75, a), local(throat * 0.6, neck + 0.5, a)], exit * 0.07, metal(SILVER, 0.25));
    b.pipe([foot, local(r * 1.05, neck - 0.55, a + 0.5), local(curve(0.3) + 0.08, top - length * 0.45, a + 0.9)], exit * 0.055, metal(BRONZE, 0.3));
  }
  for (const a of [0.6, 2.2]) b.strut(local(throat * 1.2, neck + 0.2, a), local(exit * 0.95, top + 0.15, a), 0.045, metal(SILVER, 0.2), 6);
}

// A recessed ring of lamps: a dark channel between two trims, flush with the skin.
function lightBand(b, k, radius, y, height, segments = 96) {
  b.lathe([[radius + 0.005, y - 0.06], [radius + 0.05, y - 0.04], [radius + 0.05, y]], { ...metal(STEEL, 0.3), segments });
  b.lathe([[radius + 0.03, y], [radius + 0.03, y + height]], { color: [0.5, 0.51, 0.52], rough: 0.3, metal: 0.5, chan: CHANNEL.band + k, lights: [y, y + height], segments });
  b.lathe([[radius + 0.05, y + height], [radius + 0.05, y + height + 0.04], [radius + 0.005, y + height + 0.06]], { ...metal(STEEL, 0.3), segments });
}

function stringers(b, count, radius, from, to, paint, size = 0.09) {
  for (const { position, angle } of ring(count, radius, (from + to) / 2)) {
    b.box([size, to - from, size * 1.3], at(position.x, position.y, position.z, -angle), paint);
  }
}

// A covered cable run up the hull, with its clamps.
function raceway(b, angle, radius, from, to, width = 0.62, depth = 0.3) {
  const c = Math.cos(angle), s = Math.sin(angle), r = radius + depth / 2 - 0.03;
  b.box([depth, to - from, width], at(r * c, (from + to) / 2, r * s, -angle), { color: [0.62, 0.63, 0.64], metal: 0.2, rough: 0.45 });
  for (let y = from + 0.8; y < to; y += 2.05) b.box([depth + 0.07, 0.14, width + 0.12], at(r * c, y, r * s, -angle), metal(STEEL, 0.35));
}

function feedline(b, angle, radius, from, to, size) {
  const p = (r, y) => v3(r * Math.cos(angle), y, r * Math.sin(angle));
  const out = radius + size + 0.16;
  b.pipe([p(radius - 0.1, from - 0.8), p(out, from), p(out, to), p(radius - 0.1, to + 0.8)], size, { color: WHITE, rough: 0.5, frost: 0.55 }, 16);
  for (let y = from + 1.2; y < to; y += 3.1) {
    b.lathe([[size, -0.16], [size * 1.18, -0.12], [size * 1.18, 0.12], [size, 0.16]], { matrix: at(p(out, y).x, y, p(out, y).z), segments: 16, ...metal(STEEL, 0.35) });
    b.box([0.5, 0.12, 0.2], at(p(radius + 0.12, y).x, y, p(radius + 0.12, y).z, -angle), metal(STEEL, 0.35));
  }
}

function coreGeometry() {
  const b = createBuilder();
  const wide = { segments: 96 };
  b.lathe([[3.02, -2.5], [3.4, -2.25], [3.4, -0.5], [3.2, 0]], { color: GRAPHITE, metal: 0.3, rough: 0.5, ...wide });
  stringers(b, 48, 3.44, -2.2, -0.55, { color: GRAPHITE, metal: 0.3, rough: 0.5 }, 0.1);
  b.lathe([[0, -2.35], [3.02, -2.5]], { ...quilt([0.5, 0.48, 0.44]), segments: 64 });
  engine(b, { x: 0, z: 0, top: -2.2, length: 3.6, exit: 1.24, chan: CHANNEL.heat, pump: 2 });
  for (const { position } of ring(4, 2.0, 0, tau / 8)) engine(b, { x: position.x, z: position.z, top: -2.2, length: 3.6, exit: 1.14, chan: CHANNEL.heat + 1 });
  // Fuel tank, the ribbed intertank and the cold oxidiser tank above it.
  b.lathe([[3.2, 0], [3.2, 16]], { color: WHITE, rough: 0.42, frost: 0.12, ...wide });
  b.lathe([[3.2, 16], [3.24, 16.1], [3.24, 18.9], [3.2, 19]], { color: GRAPHITE, metal: 0.4, rough: 0.5, ...wide });
  stringers(b, 72, 3.27, 16.15, 18.85, { color: GRAPHITE, metal: 0.4, rough: 0.45 });
  b.lathe([[3.2, 19], [3.2, 27], [3.2, 35], [3.2, 44]], { color: WHITE, rough: 0.45, ...wide, frost: (_, y) => 0.55 + 0.42 * smoothstep(y, 19, 40) });
  b.lathe([[3.205, 44], [3.205, 44.35]], { color: TEAL, rough: 0.35, ...wide });
  b.lathe([[3.2, 44.35], [3.06, 45.4], [2.96, 47.5]], { color: GRAPHITE, metal: 0.35, rough: 0.5, ...wide });
  stringers(b, 60, 3.0, 45.5, 47.4, { color: GRAPHITE, metal: 0.35, rough: 0.45 }, 0.08);
  for (const y of [0.05, 15.9, 19.1, 43.9]) b.torus(3.2, y, 0.05, metal(STEEL, 0.35), 96);
  // Rings of lights: five on the fuel tank, five on the oxidiser tank.
  for (let k = 0; k < BANDS; k++) lightBand(b, k, 3.2, k < 5 ? 1.7 + k * 2.75 : 20.8 + (k - 5) * 4.4, 0.85);
  raceway(b, tau / 6, 3.2, 0.3, 43.6);
  raceway(b, tau * 0.61, 3.2, 0.3, 15.6, 0.34, 0.2);
  feedline(b, -tau / 6, 3.2, 1.2, 18, 0.27);
  feedline(b, -tau / 6 + 0.2, 3.2, 1.2, 43, 0.075);
  // Forward and aft booster fittings, umbilical plates and the little pods.
  for (const angle of BOOSTER_ANGLES) for (const y of [3.4, 26.4]) {
    const c = Math.cos(angle), s = Math.sin(angle);
    b.box([0.5, 0.8, 1.5], at(3.36 * c, y + 0.4, 3.36 * s, -angle), metal(STEEL, 0.4));
  }
  for (const y of [17.4, 45.6]) b.box([0.3, 1.5, 1.7], at(-3.26, y, 0), metal(STEEL, 0.4));
  for (const { position, angle } of ring(4, 3.36, 42.6, tau / 8)) {
    b.box([0.42, 0.7, 0.62], at(position.x, position.y, position.z, -angle), { color: SILVER, metal: 0.6, rough: 0.35 });
    for (const d of [-0.18, 0.18]) b.strut(v3(position.x * 1.05, 42.6 + d, position.z * 1.05), v3(position.x * 1.12, 42.6 + d, position.z * 1.12), 0.1, metal(BRONZE, 0.3), 10);
  }
  for (const angle of [tau * 0.42, tau * 0.92]) {
    b.decal(DECALS.name, { radius: 3.215, angle, y: 32, width: 2.6, height: 11.5, up: true });
    b.decal(DECALS.plate, { radius: 3.215, angle: angle + 0.55, y: 8, width: 0.9, height: 0.9 });
    b.decal(DECALS.arrows, { radius: 3.215, angle: angle - 0.4, y: 14.6, width: 1, height: 1, color: ORANGE });
  }
  b.decal(DECALS.hazard, { radius: 3.25, angle: tau * 0.42, y: 0.62, width: 7, height: 0.5, color: ORANGE });
  b.decal(DECALS.hazard, { radius: 3.25, angle: tau * 0.92, y: 0.62, width: 7, height: 0.5, color: ORANGE });
  return b.geometry();
}

function boosterGeometry() {
  const b = createBuilder();
  const round = { segments: 64 };
  b.lathe([[1.74, -2.1], [2.06, -1.85], [2.06, -0.3], [1.9, 0]], { color: GRAPHITE, metal: 0.3, rough: 0.5, ...round });
  stringers(b, 32, 2.09, -1.8, -0.35, { color: GRAPHITE, metal: 0.3, rough: 0.5 });
  b.lathe([[0, -1.95], [1.74, -2.1]], { ...quilt([0.5, 0.48, 0.44]), ...round });
  engine(b, { x: 0, z: 0, top: -1.8, length: 3.7, exit: 1.36, chan: 0, pump: 2 });
  b.lathe([[1.9, 0], [1.9, 8], [1.9, 16], [1.9, 23.6]], { color: WHITE, rough: 0.42, frost: (_, y) => 0.05 + 0.6 * smoothstep(y, 6, 20), ...round });
  // A checked roll band below the shoulder, then the dark tip.
  for (let i = 0; i < 12; i++) for (let row = 0; row < 2; row++) {
    b.lathe([[1.905, 23.6 + row], [1.905, 24.6 + row]], { arc: [i * tau / 12, (i + 1) * tau / 12], segments: 6, color: (i + row) % 2 ? GRAPHITE : WHITE, rough: 0.42 });
  }
  b.lathe([[1.9, 25.6], [1.9, 29]], { color: WHITE, rough: 0.42, frost: 0.5, ...round });
  for (const y of [0.05, 8, 16, 23.5, 25.7, 28.9]) b.torus(1.9, y, 0.045, metal(STEEL, 0.35), 64);
  // The nose leans in towards the core.
  const lean = at(0, 29, 0);
  lean.elements[4] = -0.13;
  const ogive = Array.from({ length: 21 }, (_, i) => [1.9 * Math.cos(i / 20 * Math.PI / 2) ** 0.74, 7.8 * Math.sin(i / 20 * Math.PI / 2)]);
  b.lathe(ogive.slice(0, 11), { smooth: true, matrix: lean, color: WHITE, rough: 0.42, frost: 0.2, ...round });
  b.lathe(ogive.slice(10), { smooth: true, matrix: lean, color: GRAPHITE, metal: 0.2, rough: 0.35, ...round });
  b.lathe([[1.906, 2.6], [1.906, 3.1]], { color: TEAL, rough: 0.35, ...round });
  // Separation motors, canted out, at both ends.
  for (const [y, tilt] of [[30.2, 0.5], [1, -0.5]]) for (const z of [-0.45, 0, 0.45]) {
    b.lathe([[0.1, 0], [0.13, 0.1], [0.22, 0.42]], { segments: 14, matrix: at(1.75, y, z * 1.3, 0, 0, -1.2 + tilt * 0.3), ...metal(BRONZE, 0.3) });
  }
  raceway(b, 0.75, 1.9, 0.2, 28.6, 0.42, 0.22);
  feedline(b, -0.75, 1.9, 1.4, 22.5, 0.12);
  for (const y of [3.4, 26.4]) {
    for (const z of [-0.9, 0.9]) b.strut(v3(-1.7, y, z), v3(-2.45, y + 0.5, z * 0.55), 0.13, metal(STEEL, 0.3), 10);
    b.strut(v3(-1.7, y - 1.5, 0), v3(-2.45, y + 0.5, 0), 0.15, metal(STEEL, 0.3), 10);
    b.box([0.24, 0.7, 2.2], at(-1.88, y, 0), metal(STEEL, 0.4));
  }
  b.decal(DECALS.name, { radius: 1.915, angle: 0, y: 13, width: 1.9, height: 8.6, up: true });
  b.decal(DECALS.numeral, { radius: 1.915, angle: 0, y: 20.4, width: 1.9, height: 1.9 });
  b.decal(DECALS.plate, { radius: 1.915, angle: 0.32, y: 5.2, width: 0.7, height: 0.7 });
  b.decal(DECALS.hazard, { radius: 1.915, angle: 0, y: 0.5, width: 5, height: 0.42, color: ORANGE });
  return b.geometry();
}

function upperGeometry() {
  const b = createBuilder();
  const wide = { segments: 96 };
  b.lathe([[0, 47.7], [1.6, 47.9], [2.86, 47.5]], { ...foil(SILVER), segments: 64 });
  b.lathe([[2.9, 47.5], [2.9, 58]], { color: WHITE, metal: 0.05, rough: 0.4, frost: 0.3, ...wide });
  for (let k = 0; k < BANDS; k++) lightBand(b, k, 2.9, 48.15 + k * 0.84, 0.42);
  b.lathe([[2.9, 58], [1.75, 59.4]], { ...foil(SILVER), ...wide });
  b.lathe([[2.906, 57.0], [2.906, 57.3]], { color: TEAL, rough: 0.35, ...wide });
  for (const y of [47.55, 57.9]) b.torus(2.9, y, 0.06, metal(STEEL, 0.35), 96);
  for (const x of [-1.45, 1.45]) engine(b, { x, z: 0, top: 47.7, length: 3.5, exit: 1.24, chan: CHANNEL.heat + (x > 0 ? 1 : 0), pump: 2, skirt: [0.2, 0.17, 0.16] });
  // The thrust frame, pressure spheres and avionics between the engines.
  for (const { position } of ring(6, 2.35, 47.5)) {
    b.strut(position, v3(1.45 * Math.sign(position.x || 1), 46.9, 0), 0.07, metal(SILVER, 0.3), 8);
  }
  for (const { position } of ring(6, 2.2, 46.95, tau / 12)) if (Math.abs(position.z) > 1) b.ball(position, 0.44, foil(), 12);
  for (const { position, angle } of ring(4, 3.0, 57.4, tau / 8)) {
    b.box([0.34, 0.6, 0.6], at(position.x, position.y, position.z, -angle), { color: SILVER, metal: 0.6, rough: 0.35 });
    for (const [dy, dz] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) {
      const out = v3(Math.cos(angle), 0, Math.sin(angle)), side = v3(-out.z, 0, out.x);
      const from = position.clone().addScaledVector(out, 0.15).addScaledVector(side, dz).add(v3(0, dy, 0));
      b.strut(from, from.clone().addScaledVector(out, 0.16).addScaledVector(side, dz * 0.6).add(v3(0, dy * 0.6, 0)), 0.06, metal(BRONZE, 0.3), 8);
    }
  }
  for (const { position, angle } of ring(9, 2.1, 58.95, 0.3)) b.box([0.5, 0.42, 0.62], at(position.x, position.y, position.z, -angle, 0, 0.7), angle % 2 > 1 ? { color: GRAPHITE, rough: 0.4 } : foil());
  raceway(b, tau * 0.3, 2.9, 47.7, 57.8, 0.4, 0.2);
  feedline(b, tau * 0.72, 2.9, 48.6, 57, 0.1);
  return b.geometry();
}

const SHELL = [[2.95, 58], [3.35, 58.6], [3.8, 59.7], [3.8, 61.5], [3.8, 62.1], [3.8, 66], [3.76, 67.6], [3.62, 69.4], [3.36, 71.2], [2.98, 72.9], [2.46, 74.4], [1.82, 75.6], [1.1, 76.4], [0.5, 76.75], [0, 76.85]];
function fairingGeometry(side) {
  const b = createBuilder();
  const from = side * Math.PI, to = from + Math.PI;
  const paint = { smooth: true, segments: 56, rough: 0.38, arc: [from, to] };
  b.lathe(SHELL.slice(0, 4), { ...paint, color: WHITE });
  b.lathe(SHELL.slice(3, 5), { ...paint, color: TEAL });
  b.lathe(SHELL.slice(4, 13), { ...paint, color: WHITE });
  b.lathe(SHELL.slice(12), { ...paint, color: GRAPHITE, metal: 0.2 });
  b.lathe(SHELL.map(([r, y]) => [Math.max(0, r - 0.1), y - 0.04]), { ...paint, inside: true, ...quilt([0.62, 0.6, 0.52]) });
  // The split line: a raised rail with its latches down both edges.
  for (const edge of [from + 0.012, to - 0.012]) for (let i = 2; i < SHELL.length - 2; i++) {
    const p = ([r, y]) => v3((r + 0.02) * Math.cos(edge), y, (r + 0.02) * Math.sin(edge));
    b.strut(p(SHELL[i]), p(SHELL[i + 1]), 0.05, metal(STEEL, 0.35), 6);
  }
  const mid = from + Math.PI / 2;
  b.decal(DECALS.roundel, { radius: 3.815, angle: mid, y: 64.2, width: 3, height: 3 });
  b.decal(DECALS.name, { radius: 3.815, angle: mid, y: 60.6, width: 5.6, height: 1.4 });
  for (const y of [59.9, 62.6, 66.6]) b.torus(3.8, y, 0.025, { color: [0.5, 0.5, 0.5], rough: 0.5 }, 72);
  return b.geometry();
}

// The payload: an observatory wrapped in foil, with a baffled telescope, a
// dish on a boom and two folded solar wings. Its origin is its separation plane.
function payloadGeometry() {
  const b = createBuilder();
  b.lathe([[1.7, 0], [1.55, 0.12], [1.25, 0.3], [1.25, 1.2]], { ...metal(SILVER, 0.3), segments: 48 });
  engine(b, { x: 0, z: 0, top: 0.5, length: 1.5, exit: 0.52, chan: CHANNEL.heat, pump: 1, skirt: [0.2, 0.17, 0.16] });
  // An eight-sided bus with equipment on its faces.
  b.lathe([[1.25, 1.2], [1.6, 1.4], [1.6, 5], [1.15, 5.25]], { ...foil(), segments: 8, matrix: at(0, 0, 0, tau / 16) });
  for (let k = 0; k < BANDS; k++) {
    const y = 1.56 + k * 0.335;
    b.lathe([[1.63, y - 0.03], [1.66, y - 0.02], [1.66, y + 0.18], [1.63, y + 0.19]], { ...metal(STEEL, 0.35), segments: 64 });
    b.lathe([[1.67, y], [1.67, y + 0.16]], { color: GRAPHITE, rough: 0.3, chan: CHANNEL.band + k, lights: [y, y + 0.16], segments: 64 });
  }
  for (const { position, angle } of ring(8, 1.62, 5.12, 0.2)) b.box([0.34, 0.3, 0.46], at(position.x * 0.82, position.y + 0.1, position.z * 0.82, -angle), angle % 1.6 > 0.8 ? foil(SILVER) : { color: GRAPHITE, rough: 0.45 });
  // Telescope barrel, its stiffening rings, baffle and the cocked sunshade.
  b.lathe([[1.15, 5.2], [0.98, 5.4], [0.98, 7.9]], { ...foil(SILVER), segments: 48 });
  for (const y of [5.5, 6.2, 6.9, 7.6]) b.torus(0.98, y, 0.035, { color: GRAPHITE, rough: 0.4 }, 48);
  b.lathe([[0.93, 7.9], [0.93, 5.6]], { inside: true, color: DARK, rough: 0.95, segments: 48 });
  b.lathe([[0, 5.7], [0.9, 5.62]], { ...metal(SILVER, 0.08), segments: 40 });
  b.lathe([[0.98, 7.9], [1.1, 7.96], [1.34, 9.1]], { ...foil(), arc: [0.3, Math.PI + 1.1], segments: 24 });
  b.lathe([[1.31, 9.1], [1.07, 7.96]], { inside: true, color: DARK, rough: 0.9, arc: [0.3, Math.PI + 1.1], segments: 24 });
  // High-gain dish on a boom, with its feed on a tripod.
  const elbow = v3(2.3, 5.0, 0), dishAt = at(3.0, 5.7, 0, 0, 0, -0.9);
  b.pipe([v3(1.5, 4.3, 0), elbow, v3(3.0, 5.7, 0)], 0.055, metal(SILVER, 0.25));
  b.lathe(Array.from({ length: 10 }, (_, i) => [1.05 * i / 9, 0.34 * (i / 9) ** 2]), { smooth: true, segments: 40, matrix: dishAt, color: WHITE, rough: 0.35 });
  b.lathe([[1.05, 0.34], [1.07, 0.3], [1.05, 0.26]], { segments: 40, matrix: dishAt, ...metal(STEEL, 0.3) });
  for (let i = 0; i < 3; i++) b.strut(v3(0.8 * Math.cos(i * tau / 3), 0.2, 0.8 * Math.sin(i * tau / 3)).applyMatrix4(dishAt), v3(0, 0.78, 0).applyMatrix4(dishAt), 0.018, metal(SILVER, 0.2), 6);
  b.lathe([[0.1, 0.68], [0.12, 0.84], [0, 0.88]], { segments: 14, matrix: dishAt, color: GRAPHITE, rough: 0.4 });
  // Radiators, booms, antennas and star trackers.
  for (const x of [-1, 1]) b.box([0.05, 1.6, 1.1], at(x * 1.72, 2.9, x * 0.6, 0.5 * x), { color: WHITE, rough: 0.2, metal: 0.1 });
  b.strut(v3(-1.2, 4.6, -0.9), v3(-2.7, 6.4, -1.7), 0.03, metal(SILVER, 0.2), 6);
  b.box([0.22, 0.22, 0.3], at(-2.7, 6.4, -1.7), foil());
  b.strut(v3(-0.9, 1.4, 1.1), v3(-2.1, -0.4, 2.3), 0.02, metal(SILVER, 0.2), 6);
  b.strut(v3(0.9, 1.4, -1.1), v3(2.1, -0.4, -2.3), 0.02, metal(SILVER, 0.2), 6);
  for (const { position, out } of ring(3, 1.2, 5.45, 0.6)) b.strut(position, position.clone().addScaledVector(out, 0.35).add(v3(0, 0.25, 0)), 0.1, { color: DARK, rough: 0.4 }, 12);
  for (const { position, out } of ring(4, 1.66, 1.5, tau / 8)) b.strut(position, position.clone().addScaledVector(out, 0.2), 0.07, metal(BRONZE, 0.3), 10);
  return b.geometry();
}

function panelGeometry() {
  const b = createBuilder();
  b.box([2.5, 2.7, 0.04], at(1.32, 0, 0), { color: CELL, metal: 0.4, rough: 0.14, chan: FINISH.cells });
  for (const y of [1.37, -1.37]) b.box([2.6, 0.08, 0.09], at(1.32, y, 0), metal(SILVER, 0.3));
  for (const x of [0.05, 2.59]) b.box([0.08, 2.8, 0.09], at(x, 0, 0), metal(SILVER, 0.3));
  for (const y of [-0.7, 0.7]) b.strut(v3(0.02, y - 0.16, 0), v3(0.02, y + 0.16, 0), 0.07, metal(BRONZE, 0.3), 8);
  return b.geometry();
}

// Where the lights and jets sit for each configuration of the vehicle:
// 0 and 1 the full stack (1 without boosters), 2 the upper stage, 3 the payload.
function anchorsFor(stage) {
  const noses = BOOSTER_ANGLES.map((angle) => ({
    position: v3((REACH - 0.95) * Math.cos(angle), 36.8, (REACH - 0.95) * Math.sin(angle)), out: v3(Math.cos(angle), 0, Math.sin(angle)),
  }));
  if (stage < 2) {
    return {
      focus: 36, size: 80,
      strobes: [...ring(4, 3.85, 66, tau / 8), ...ring(4, 3.3, 41, 0), ...ring(3, 3.3, 20.4, tau / 6),
        ...(stage === 0 ? noses : ring(3, 3.4, 1, tau / 6)), ...ring(2, 2.96, 52.6, tau / 4)],
      beacons: [...ring(4, 2.96, 55.9, 0), ...ring(3, 3.3, 31.2, tau / 6), ...ring(1, 3.3, 9.4, tau / 2)],
      jets: [...ring(4, 3.3, 57.4, tau / 8), ...ring(4, 3.6, 42.6, tau / 8)],
      collar: { y: 59, radius: 4.6 },
      wake: { y: 26, radius: stage === 0 ? 8.2 : 4.2 },
      engines: stage === 0
        ? [{ x: 0, z: 0, y: -5.8, radius: 2.7, kind: 0 }, ...BOOSTER_ANGLES.map((angle) => ({ x: REACH * Math.cos(angle), z: REACH * Math.sin(angle), y: -5.5, radius: 1.35, kind: 0 }))]
        : [{ x: 0, z: 0, y: -5.8, radius: 2.7, kind: 0 }],
    };
  }
  if (stage === 2) {
    return {
      focus: 58, size: 30,
      strobes: [...ring(4, 2.96, 57.8, 0), ...ring(4, 2.96, 48, tau / 8), ...ring(4, 1.68, 62.6, 0), ...ring(4, 1.02, 66.6, tau / 8)],
      beacons: [...ring(4, 2.96, 53, tau / 8), ...ring(4, 1.68, 61.2, tau / 8)],
      jets: [...ring(4, 3.3, 57.4, tau / 8), ...ring(4, 3.1, 48.6, tau / 8)],
      collar: { y: 59.2, radius: 3.6 },
      wake: { y: 52, radius: 3.6 },
      engines: [{ x: -1.45, z: 0, y: 44.2, radius: 1.24, kind: 1 }, { x: 1.45, z: 0, y: 44.2, radius: 1.24, kind: 1 }],
    };
  }
  return {
    focus: 63.4, size: 13,
    strobes: [...ring(4, 1.7, 64.4, 0), ...ring(4, 1.7, 60.9, tau / 8), ...ring(4, 1.05, 67.3, tau / 8), ...ring(4, 1.3, 59.7, 0)],
    beacons: [...ring(4, 1.7, 62.7, tau / 8), ...ring(4, 1.7, 63.7, 0)],
    jets: [...ring(4, 1.8, 64.3, tau / 8), ...ring(4, 1.8, 60.9, tau / 8)],
    collar: { y: 62.4, radius: 2.3 },
    wake: { y: 62.4, radius: 2.3 },
    engines: [{ x: 0, z: 0, y: 58.4, radius: 0.5, kind: 2 }],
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
  // Each wing is a chain of four panels, folded flat against the bus.
  const wings = [-1, 1].map((side) => {
    const hinge = new THREE.Group();
    hinge.position.set(0, 3.3, side * 1.72);
    hinge.rotation.y = -side * Math.PI / 2;
    payload.add(hinge);
    const panels = [];
    let parent = hinge;
    for (let k = 0; k < 4; k++) {
      const joint = new THREE.Group();
      joint.position.x = k ? 2.66 : 0.12;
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
      const out = REACH + 2.2 * t + 0.55 * t * t;
      mesh.position.set(out * Math.cos(angle), -1.1 * t * t - 0.8 * t, out * Math.sin(angle));
      mesh.rotation.set(0, -angle, -Math.min(1.9, 0.07 * t + 0.02 * t * t) * (1 + 0.15 * i), "YXZ");
      mesh.rotateY(0.18 * t * (i - 1));
      mesh.visible = t < 20;
    });

    fairing.forEach((mesh, side) => {
      const t = Math.max(0, since.fairing);
      const away = side ? -1 : 1;
      // Hinged at the base: the halves open like a shell, then drop back.
      const open = Math.min(1.15, 0.4 * t) + 0.07 * Math.max(0, t - 2.9);
      mesh.position.set(0, 58, away * (0.4 * t + 0.85 * t * t)).add(v3(0, -1.3 * t * t, 0));
      mesh.rotation.set(away * open, 0, 0);
      mesh.translateY(-58);
      mesh.visible = t < 16;
    });

    const dropped = Math.max(0, since.core);
    core.position.set(-0.2 * dropped, -2.6 * dropped - 1.1 * dropped * dropped, 0.12 * dropped);
    core.rotation.set(0.012 * dropped, 0, 0.018 * dropped);
    core.visible = dropped < 26;

    // After deployment the camera follows the payload: the spent stage backs away.
    const free = Math.max(0, since.deploy);
    upper.position.set(0.1 * free, -0.9 * free - 0.05 * free * free, 0.25 * free);
    upper.rotation.set(0.016 * free, 0, -0.011 * free);
    upper.visible = free < 60;
    payload.position.set(0, 59.4, 0);
    payload.rotation.y = 0.04 * free;
    const unfold = smoothstep(free, 2.5, 12);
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
