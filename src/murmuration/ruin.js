import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { ABBEY, atAbbey, heightAt } from "./ground.js";

// The abbey, or what the weather has left of it. The west front still
// stands, with the great window empty; behind it the two walls of the nave
// walk away towards the sun, more broken the further they go; and one tower
// has kept most of its height.
//
// Built on its own axes: x to the right, z towards the camera, y up. Kinds
// (see matter.js): 1 dressed stone, 5 ivy, 6 turf.

export const WINDOW = { sill: 5.6, spring: 11.4, half: 3.5, top: 17.5 };
/** The middle of the great window, in the world. */
export const WINDOW_AT = (() => {
  const [x, z] = atAbbey(0, -0.7);
  return [x, ABBEY.floor + 11.6, z];
})();

// The outline of a pointed arch from its left foot over to its right, with
// the points where two arcs of radius `r` times its width meet.
function arch(x0, x1, foot, spring, r = 1, steps = 10) {
  const w = x1 - x0, radius = w * r, points = [[x0, foot]];
  const cut = Math.acos((radius - w / 2) / radius);
  for (let i = 0; i <= steps; i++) {
    const a = cut * i / steps;
    points.push([x0 + radius - radius * Math.cos(a), spring + radius * Math.sin(a)]);
  }
  for (let i = steps - 1; i >= 0; i--) {
    const a = cut * i / steps;
    points.push([x1 - radius + radius * Math.cos(a), spring + radius * Math.sin(a)]);
  }
  points.push([x1, foot]);
  return points;
}
const crownOf = (x0, x1, spring, r = 1) => {
  const w = x1 - x0, radius = w * r;
  return spring + Math.sqrt(radius * radius - (radius - w / 2) ** 2);
};

export function buildAbbey(form) {
  const rng = dice(3313);
  const seat = new THREE.Matrix4().makeRotationY(ABBEY.turn).setPosition(ABBEY.x, ABBEY.floor - 0.5, ABBEY.z);
  const place = new THREE.Matrix4(), local = new THREE.Matrix4();

  // A broken edge walks in courses: level for a few blocks, then a step.
  function ragged(from, to, y0, y1, wild) {
    const points = [];
    const way = Math.sign(to - from), n = Math.max(2, Math.round(Math.abs(to - from) / 0.75));
    let y = y0;
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = from + (to - from) * t;
      const want = y0 + (y1 - y0) * t + wild * (Math.sin(t * 9 + from) * 0.5 + rng() - 0.5);
      if (Math.abs(want - y) > 0.45 || i === n) {
        const next = i === n ? y1 : Math.round(want / 0.45) * 0.45;
        points.push([x - way * 0.02, y], [x, next]);
        y = next;
      }
    }
    return points;
  }
  function slab(outline, holes, depth, at, turn = 0, kind = 1) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 4 });
    geometry.translate(0, 0, -depth / 2);
    local.makeRotationY(turn).setPosition(...at);
    form.absorb(geometry, place.multiplyMatrices(seat, local), kind);
    geometry.dispose();
  }
  // A moulding: a square rib swept along a line of points in the wall's plane.
  function rib(points, wide, deep, at, turn = 0, from = 0, to = 1) {
    local.makeRotationY(turn).setPosition(...at);
    place.multiplyMatrices(seat, local);
    const n = points.length - 1, first = Math.floor(n * from), last = Math.ceil(n * to);
    const side = points.map((p, i) => {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n, i + 1)];
      const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
      return [-dy / l * wide, dx / l * wide];
    });
    const corner = (i, k) => {
      const [sx, sy] = side[i], sign = k === 0 || k === 3 ? 1 : -1, z = k < 2 ? deep : -deep;
      return v3(points[i][0] + sx * sign, points[i][1] + sy * sign, z).applyMatrix4(place);
    };
    for (let i = first; i < last; i++) {
      for (let k = 0; k < 4; k++) form.quad(corner(i, k), corner(i, (k + 1) % 4), corner(i + 1, (k + 1) % 4), corner(i + 1, k), { kind: 1 });
    }
  }
  const box = (x, y, z, w, h, d, turn = 0, lean = 0, kind = 1) => {
    const geometry = new THREE.BoxGeometry(w, h, d);
    local.makeRotationFromEuler(new THREE.Euler(lean, turn, lean * 0.7)).setPosition(x, y + h / 2, z);
    form.absorb(geometry, place.multiplyMatrices(seat, local), kind);
    geometry.dispose();
  };
  const drum = (x, y, z, r0, r1, h, sides = 8) => {
    const geometry = new THREE.CylinderGeometry(r1, r0, h, sides, 1);
    local.makeTranslation(x, y + h / 2, z);
    form.absorb(geometry, place.multiplyMatrices(seat, local), 1);
    geometry.dispose();
  };

  // ── The west front ──
  const { sill, spring, half, top } = WINDOW;
  const front = [
    [-9.6, 0], ...ragged(-9.6, -7.2, 9.4, 14.2, 1.2), [-7.2, 16.4], [-3.6, 20.4], [-1.1, 23.2],
    // The gable's point has gone, and the right shoulder has slipped.
    ...ragged(-1.1, 1.6, 23.2, 21.6, 0.9), [3.2, 20.3], ...ragged(3.2, 6.4, 20.3, 17, 1), [8.9, 16.6], [8.9, 0],
    // The west door runs down through the bottom edge.
    ...arch(-1.75, 1.75, 0, 2.7, 0.9, 7).reverse(),
  ];
  slab(front, [
    arch(-half, half, sill, spring, 0.98, 14),
    arch(-6.9, -5.4, 6.4, 10.2, 1.1, 6), arch(5.4, 6.9, 6.4, 10.2, 1.1, 6),
    arch(-0.62, 0.62, 18.9, 19.7, 1, 5),
  ], 1.5, [0, 0, 0]);
  // Rings of moulding stand proud of the wall round each opening.
  for (const [grow, z] of [[0.28, 0.95], [0.75, 0.8]]) {
    rib(arch(-half - grow, half + grow, sill, spring, 0.98, 14), 0.13, 0.16, [0, 0, z]);
    rib(arch(-1.75 - grow, 1.75 + grow, 0, 2.7, 0.9, 8), 0.12, 0.16, [0, 0, z]);
  }
  for (const s of [-1, 1]) rib(arch(s * 6.15 - 0.95, s * 6.15 + 0.95, 6.4, 10.2, 1.1, 6), 0.1, 0.14, [0, 0, 0.8]);
  rib([[-9.4, 5], [8.8, 5]], 0.16, 0.3, [0, 0, 0.75]);
  rib([[-7.1, 15.1], [-half - 0.9, 15.1]], 0.14, 0.24, [0, 0, 0.75]);
  // The tracery: a rose of six lights at the head, still whole, carried on
  // two lancets of which one has lost its shaft.
  const roseY = 14.35, rose = 1.5;
  const circle = (r, x = 0, y = roseY) => Array.from({ length: 29 }, (_, i) => [x + Math.cos(i / 28 * tau) * r, y + Math.sin(i / 28 * tau) * r]);
  rib(circle(rose), 0.13, 0.2, [0, 0, 0]);
  rib(circle(0.34), 0.07, 0.14, [0, 0, 0]);
  for (let k = 0; k < 6; k++) {
    const t = (k + 0.5) / 6 * tau;
    rib([[Math.cos(t) * 0.36, roseY + Math.sin(t) * 0.36], [Math.cos(t) * rose, roseY + Math.sin(t) * rose]], 0.06, 0.12, [0, 0, 0]);
  }
  rib([[0, sill], [0, spring + 1.4]], 0.13, 0.2, [0, 0, 0]);
  rib(arch(-half, 0, sill, spring - 0.6, 1, 8), 0.12, 0.18, [0, 0, 0]);
  rib(arch(0, half, sill, spring - 0.6, 1, 8), 0.12, 0.18, [0, 0, 0]);
  rib([[-half / 2, sill], [-half / 2, spring + 1.5]], 0.08, 0.14, [0, 0, 0]);
  rib([[half / 2, sill], [half / 2, sill + 2.1]], 0.08, 0.14, [0, 0, 0]);

  // Buttresses in three stages.
  for (const [x, tall] of [[-9.3, 1], [-4.6, 0.86], [4.6, 0.92]]) {
    box(x, 0, 1.6, 1.5, 6.5 * tall, 1.9);
    box(x, 6.5 * tall, 1.3, 1.3, 4.5 * tall, 1.3);
    box(x, 11 * tall, 1.05, 1.05, 3.4 * tall, 0.8);
  }
  drum(-9.3, 14.4, 1, 0.5, 0.06, 3.4, 4);

  // ── The nave: an arcade on either side, going to pieces eastwards ──
  const BAY = 6.4;
  for (const side of [-1, 1]) {
    const x = side * 7.1, bays = side < 0 ? 5 : 6;
    const heights = side < 0 ? [15.4, 13.6, 10.6, 9.4, 8.2, 6.2] : [15.8, 15.2, 13.8, 14.2, 10.2, 8.6, 6];
    const outline = [[0, 0]], holes = [];
    for (let b = 0; b < bays; b++) {
      const z0 = b * BAY + 0.85, z1 = (b + 1) * BAY - 0.85;
      outline.push(...arch(z0, z1, 0, 5.2, 0.92, 8));
      // Clerestory windows, where the wall above still stands.
      const roof = Math.min(heights[b], heights[b + 1]);
      if (roof > 13) holes.push(arch(z0 + 1.35, z1 - 1.35, 10.6, 11.5, 1, 6));
    }
    outline.push([bays * BAY, 0]);
    outline.push([bays * BAY, heights[bays]]);
    for (let b = bays; b > 0; b--) outline.push(...ragged(b * BAY, (b - 1) * BAY + 0.05, heights[b], heights[b - 1], 1.5));
    slab(outline, holes, 1.15, [x, 0, -0.6], Math.PI / 2);
    // Clustered shafts and a ring of capital on every pier.
    for (let b = 0; b <= bays; b++) {
      const z = -0.6 - b * BAY;
      if (b) for (const [dx, dz] of [[0.62, 0], [-0.62, 0], [0, 0.72], [0, -0.72]]) drum(x + dx, 0, z + dz, 0.27, 0.25, 5.1, 7);
      if (b) box(x, 5, z, 1.75, 0.34, 1.95);
      if (b) box(x, 0, z, 1.9, 0.6, 2.1);
    }
    for (let b = 0; b < bays; b++) {
      const z0 = b * BAY + 0.85, z1 = (b + 1) * BAY - 0.85;
      rib(arch(z0 - 0.2, z1 + 0.2, 5.2, 5.2, 0.92, 8), 0.12, 0.7, [x, 0, -0.6], Math.PI / 2);
    }
    // The aisle's outer wall, knee-high in places.
    const low = [[0, 0]];
    const run = side < 0 ? 27 : 20;
    low.push([run, 0], [run, 0.8], ...ragged(run, 14, 1.4, 4.6, 1.6), ...ragged(14, 0, 5.2, 7.4, 1.4));
    slab(low, [arch(3, 5.2, 2.2, 4, 1, 6)], 0.9, [side * 12.4, 0, -0.6], Math.PI / 2);
  }

  // ── The tower, on the north side ──
  const tx = 13.7, tz = -3.6, wide = 8.4, wall = 1.25;
  const crowns = [[32.5, 36.2], [36.2, 30.4], [27.2, 33], [33, 32.5]]; // height at each end of each wall
  [[0, wide / 2, 0], [wide / 2, 0, Math.PI / 2], [0, -wide / 2, Math.PI], [-wide / 2, 0, -Math.PI / 2]].forEach(([dx, dz, turn], i) => {
    const h = wide / 2, [a, b] = crowns[i];
    const outline = [[-h, 0], [h, 0], [h, b], ...ragged(h, -h, b, a, 2.1)];
    const holes = [arch(-2.4, -0.4, 22.4, 26, 1.05, 6), arch(0.4, 2.4, 22.4, 26, 1.05, 6), arch(-0.4, 0.4, 14.5, 16.8, 1, 4)];
    if (i === 0) holes.push(arch(-1, 1, 7, 9.6, 1, 6));
    slab(outline, holes, wall, [tx + dx * 0.93, 0, tz + dz * 0.93], turn);
    const out = 0.72;
    const at = [tx + dx * 0.93 + Math.sin(turn) * out, 0, tz + dz * 0.93 + Math.cos(turn) * out];
    for (const y of [6, 13, 21.2, 29.4]) if (y < Math.min(a, b) - 1) rib([[-h, y], [h, y]], 0.17, 0.22, at, turn);
    for (const x of [-1.4, 1.4]) rib(arch(x - 1.2, x + 1.2, 22.4, 26, 1.05, 6), 0.12, 0.12, at, turn);
  });
  for (const [sx, sz, tall] of [[-1, 1, 33.4], [1, 1, 36.8], [1, -1, 30.6], [-1, -1, 27]]) {
    const x = tx + sx * (wide / 2 + 0.1), z = tz + sz * (wide / 2 + 0.1);
    let y = 0;
    for (const [w, share] of [[2.3, 0.36], [1.9, 0.33], [1.5, 0.31]]) {
      box(x, y, z, w, tall * share, w);
      y += tall * share;
    }
    // Two of the four pinnacles are left.
    if (tall > 33) {
      drum(x, y, z, 0.86, 0.7, 1.4, 8);
      drum(x, y + 1.4, z, 0.8, 0.05, tall > 36 ? 4.6 : 2, 8);
    }
  }

  // ── The far end: two stumps with the sky between them ──
  slab([[-7.6, 0], [-3.4, 0], ...ragged(-3.4, -7.6, 4.2, 10.5, 1.8)], [], 1.3, [0, 0, -0.6 - 6 * BAY]);
  slab([[4, 0], [7.8, 0], ...ragged(7.8, 4, 8.2, 3, 1.4)], [], 1.3, [0, 0, -0.6 - 6 * BAY]);

  // Fallen stone, in the grass and at the water's edge.
  for (let i = 0; i < 230; i++) {
    const x = (rng() - 0.5) * 38 + 1, z = 6 - rng() * 48;
    const [wx, wz] = atAbbey(x, z), y = heightAt(wx, wz) - ABBEY.floor + 0.5;
    const s = 0.25 + 0.85 * rng() ** 2.4;
    box(x, y - s * 0.25, z, s * (1 + rng()), s * 0.8, s, rng() * 6, (rng() - 0.5) * 0.7);
  }
  // The brothers' stones.
  for (let i = 0; i < 17; i++) {
    const x = -19 - (i % 4) * 2.7 + rng(), z = 3 - Math.floor(i / 4) * 3.4 + rng();
    const [wx, wz] = atAbbey(x, z), y = heightAt(wx, wz) - ABBEY.floor + 0.5;
    if (i % 5 === 2) {
      box(x, y - 0.1, z, 0.2, 1.7, 0.16, 0.1 * rng(), 0.12 * (rng() - 0.5));
      box(x, y + 0.95, z, 0.85, 0.2, 0.15, 0.1 * rng(), 0);
    } else box(x, y - 0.15, z, 0.62, 0.95 + 0.4 * rng(), 0.15, 0.3 * (rng() - 0.5), 0.22 * (rng() - 0.5));
  }

  // Ivy: leaves hung in curtains from the broken tops and up the tower.
  const leaf = v3(), a = v3(), b = v3(), out = v3();
  const curtains = [
    [-8.4, 13.5, 0.82, 0, 2.6, 7.5, 900], [7.4, 16.4, 0.82, 0, 1.6, 9, 700], [-7.8, 11.5, -14, 1, 5, 6, 900], [-7.8, 8.8, -26, 1, 4, 5, 600],
    [7.75, 13.6, -17, 1, 4.6, 8, 800], [tx - 3.2, 31.5, tz + wide / 2 + 0.45, 0, 1.9, 15, 1100], [tx + wide / 2 + 0.6, 29, tz - 1, 1, 3, 12, 900],
    [-12.4, 5, -10, 1, 7, 4, 700], [12.9, 4, -9, 1, 6, 3.4, 500],
  ];
  for (const [cx, cy, cz, along, width, drop, count] of curtains) {
    for (let i = 0; i < count; i++) {
      const u = (rng() + rng() - 1), fall = rng() ** 1.6 * drop * (1 - 0.55 * u * u) * (0.55 + 0.45 * Math.sin(u * 11 + cx) ** 2);
      const bulge = 0.12 + 0.34 * rng() * (1 - fall / drop);
      const s = 0.13 + 0.15 * rng();
      leaf.set(along ? cx + bulge * Math.sign(cx || 1) : cx + u * width, cy + 0.5 - fall, along ? cz + u * width : cz + bulge);
      a.set(rng() - 0.5, rng() - 0.5, rng() - 0.5).normalize();
      b.set(rng() - 0.5, rng() - 0.9, rng() - 0.5).normalize();
      out.set(along ? Math.sign(cx || 1) : rng() - 0.5, 0.5 * rng(), along ? rng() - 0.5 : 1).normalize();
      const n = out.clone().transformDirection(seat);
      const p = leaf.clone().addScaledVector(a, s).applyMatrix4(seat), q = leaf.clone().addScaledVector(b, s * 1.3).applyMatrix4(seat), r = leaf.clone().addScaledVector(a, -s).applyMatrix4(seat);
      form.triangle(p, q, r, { kind: 5 }, [n, n, n]);
    }
  }
}
