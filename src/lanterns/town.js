// The town, built once into a single mesh: quays, four bridges, a few thousand
// houses climbing the far hill, boats, barges and the festival crowd. Every
// face carries what its shader needs to light it: a material (`kind`), a
// seed, its height above the street and metres across and up for the windows
// and roof tiles. It also returns the fixed lights (street lamps, strings of
// paper lanterns, boat lamps) for lamps.js to draw.
import * as THREE from "three";
import { BRIDGES, MAIN, QUAY, RIVER, SITES, deck, ground, mix } from "./plan.js";

export const WALL = 0, ROOF = 1, STONE = 2, WOOD = 3, CLOTH = 4, EARTH = 5, PAPER = 6, LEAF = 7;

function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

const WARM = [[1, 0.62, 0.26], [1, 0.48, 0.2], [1, 0.74, 0.42], [1, 0.3, 0.2]];

export function buildTown() {
  const P = [], N = [], U = [], A = [];
  const lamps = [];
  const rng = dice(20261224);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const between = (a, b) => a + (b - a) * rng();
  const lamp = (x, y, z, size, color = WARM[0], kind = 0) => lamps.push({ x, y, z, size, color, kind, seed: rng() });

  // a, b along the bottom and d, c above them. `uv` is [u0, v0, u1, v1] or
  // one pair per corner. `base` is the street under the face.
  function quad(a, b, c, d, uv, kind, seed = 0, base = 0, glow = 0) {
    // The normal from whichever pair of edges is not collapsed (a hip or the
    // tip of a hull brings two corners together).
    const edge = (p, q) => [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    let n = cross(edge(a, d), edge(a, b));
    if (Math.hypot(...n) < 1e-6) n = cross(edge(a, c), edge(a, b));
    if (Math.hypot(...n) < 1e-6) n = cross(edge(a, d), edge(a, c));
    if (Math.hypot(...n) < 1e-6) n = [0, 1, 0];
    const length = Math.hypot(...n);
    const corners = uv.length === 4
      ? [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]]
      : uv;
    const points = [a, b, c, d];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      const p = points[i];
      P.push(p[0], p[1], p[2]);
      N.push(n[0] / length, n[1] / length, n[2] / length);
      U.push(corners[i][0], corners[i][1]);
      A.push(kind, seed, p[1] - base, glow);
    }
  }

  // Four walls round a footprint turned by `yaw`, with the metres running on
  // round the corners so windows never line up from one side to the next.
  function walls(cx, cz, w, d, y0, y1, kind, seed, base = y0, yaw = 0, glow = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (x, z) => [cx + x * cos - z * sin, cz + x * sin + z * cos];
    const ring = [at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)];
    let u = seed * 7;
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % 4];
      const run = i % 2 ? d : w;
      quad([x0, y0, z0], [x1, y0, z1], [x1, y1, z1], [x0, y1, z0], [u, y0 - base, u + run, y1 - base], kind, seed, base, glow);
      u += run + 0.7;
    }
  }
  function slab(cx, cz, w, d, y, kind, seed, base = y, yaw = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (x, z) => [cx + x * cos - z * sin, y, cz + x * sin + z * cos];
    quad(at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2), [0, 0, w, d], kind, seed, base);
  }
  function box(cx, cz, w, d, y0, y1, kind, seed, base = y0, yaw = 0) {
    walls(cx, cz, w, d, y0, y1, kind, seed, base, yaw);
    slab(cx, cz, w, d, y1, kind, seed, base, yaw);
  }

  // A hipped roof whose slope steepens toward the ridge, so the eaves flare.
  // `hip` is how far the ridge is cut back at each end (0 is a plain gable).
  function roof(cx, cz, w, d, y, rise, over, seed, base, yaw = 0, hip = 0.8, upto = 1) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (x, yy, z) => [cx + x * cos - z * sin, yy, cz + x * sin + z * cos];
    const run = d / 2 + over;
    const half = w / 2 + over;
    const ridge = Math.max(0.3, half - run * hip);
    const steps = [0, 0.5, 1].map((s) => Math.min(s, upto));
    const ring = (s) => ({
      w: half - s * (half - ridge), d: run * (1 - s), y: y - 0.3 + rise * (0.3 * s + 0.7 * s * s),
    });
    let slope = 0;
    for (let k = 0; k < 2; k++) {
      const lo = ring(steps[k]), hi = ring(steps[k + 1]);
      if (steps[k] === steps[k + 1]) break;
      const length = Math.hypot(lo.d - hi.d, hi.y - lo.y);
      for (const side of [-1, 1]) {
        // The long slopes, then the hips at either end.
        quad(at(-lo.w * side, lo.y, lo.d * side), at(lo.w * side, lo.y, lo.d * side),
          at(hi.w * side, hi.y, hi.d * side), at(-hi.w * side, hi.y, hi.d * side),
          [[-lo.w, slope], [lo.w, slope], [hi.w, slope + length], [-hi.w, slope + length]], ROOF, seed, base);
        const far = Math.hypot(lo.w - hi.w, hi.y - lo.y);
        quad(at(lo.w * side, lo.y, lo.d * side), at(lo.w * side, lo.y, -lo.d * side),
          at(hi.w * side, hi.y, -hi.d * side), at(hi.w * side, hi.y, hi.d * side),
          [[-lo.d, slope], [lo.d, slope], [hi.d, slope + far], [-hi.d, slope + far]], ROOF, seed, base);
      }
      slope += length;
    }
    return y - 0.3 + rise;
  }

  // ── The banks ──────────────────────────────────────────────
  const X0 = -760, X1 = 1180;
  for (const side of [-1, 1]) {
    const edge = side * RIVER;
    // The quay wall, with a darker waterline, and the promenade above it.
    for (let x = X0; x < X1; x += 60) {
      quad([x, -2, edge], [x + 60, -2, edge], [x + 60, QUAY, edge], [x, QUAY, edge], [x, -2, x + 60, QUAY], STONE, 0.3, 2);
      quad([x, QUAY, edge], [x + 60, QUAY, edge], [x + 60, QUAY, side * 33], [x, QUAY, side * 33], [x, 0, x + 60, 9], STONE, 0.6, QUAY);
    }
    // The land behind, in a grid that follows the hill.
    const depth = 26, across = 44;
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < depth; j++) {
        const x0 = mix(X0, X1, i / across), x1 = mix(X0, X1, (i + 1) / across);
        const far = (t) => side * (33 + 900 * t * t);
        const z0 = far(j / depth), z1 = far((j + 1) / depth);
        const p = (x, z) => [x, ground(x, z), z];
        quad(p(x0, z0), p(x1, z0), p(x1, z1), p(x0, z1), [x0, z0, x1, z1], EARTH, 0, -1000);
      }
    }
    // Lamp posts along the water every nine metres, and mooring posts between.
    for (let x = -751.5; x < X1; x += 9) {
      const z = side * (RIVER + 1.5);
      if (Math.abs(x) < 520) {
        box(x, z, 0.16, 0.16, QUAY, QUAY + 4.5, WOOD, 0.2, QUAY);
        box(x, z - side * 0.35, 0.1, 0.8, QUAY + 4.4, QUAY + 4.5, WOOD, 0.2, QUAY);
        box(x + 4.5, side * (RIVER + 0.45), 0.34, 0.34, QUAY, QUAY + 0.75, STONE, 0.9, QUAY);
      }
      lamp(x, QUAY + 4.05, z - side * 0.7, Math.abs(x) < 520 ? 0.62 : 0.5, WARM[2]);
    }
  }

  // ── Houses ─────────────────────────────────────────────────
  // Rows parallel to the river with lantern-hung streets between them. The
  // front rows get balconies, awnings and banners; the back rows are plainer.
  const crossing = (x) => BRIDGES.some((b) => Math.abs(x - b.x) < b.width / 2 + 2.5) || Math.abs(((x + 1000) % 96) - 48) < 3;
  function house(x, z, w, d, side, row, base) {
    const seed = rng();
    const near = row < 2 && x > -260 && x < 330;
    const floors = Math.max(2, Math.round(between(2, 3.6) + Math.min(row, 3) * 0.45 + (rng() < 0.12 ? 2 : 0)));
    const h = floors * 3 + 0.5;
    // Most ridges run with the street; some houses turn their gable to it,
    // and the back rows stand a little askew.
    let yaw = (rng() - 0.5) * (row ? 0.28 : 0.07);
    if (rng() < 0.3) {
      [w, d] = [d, w];
      yaw += Math.PI / 2;
    }
    walls(x, z, w, d, base - 0.5, base + h, WALL, seed, base, yaw);
    const rise = between(2.2, 3.8) * (d / 11);
    if (rng() < 0.74 || !near) roof(x, z, w, d, base + h, rise, between(0.7, 1.2), seed, base, yaw, between(0.35, 0.9));
    else {
      // A taller house with a second, narrower storey behind its own skirt.
      roof(x, z, w, d, base + h, rise * 0.8, 1.1, seed, base, yaw, 0.9, 0.55);
      walls(x, z, w * 0.62, d * 0.6, base + h, base + h + 3.2, WALL, seed + 0.31, base, yaw);
      roof(x, z, w * 0.62, d * 0.6, base + h + 3.2, rise * 0.75, 0.9, seed, base, yaw, 0.7);
    }
    if (!near) return;
    if (yaw > 1) [w, d] = [d, w];
    const front = z - side * (d / 2);
    // An awning over the shop and a balcony above it.
    if (rng() < 0.7) {
      quad([x - w / 2 + 0.2, base + 2.9, front], [x + w / 2 - 0.2, base + 2.9, front],
        [x + w / 2 - 0.2, base + 2.45, front - side * 1.5], [x - w / 2 + 0.2, base + 2.45, front - side * 1.5],
        [0, 0, w, 1.6], ROOF, seed, base);
    }
    if (rng() < 0.55 && floors > 2) {
      box(x, front - side * 0.5, w * 0.8, 1, base + 5.9, base + 6.05, WOOD, seed, base);
      walls(x, front - side * 0.5, w * 0.8, 1, base + 6.05, base + 6.9, WOOD, 0.99, base);
    }
    // Paper banners and a lantern or two by the door.
    for (let k = 0; k < 2; k++) {
      if (rng() < 0.55) {
        const bx = x + (k ? 1 : -1) * w * between(0.22, 0.4);
        const top = base + between(5.2, 7.4);
        quad([bx - 0.32, top - 2.6, front - side * 0.3], [bx + 0.32, top - 2.6, front - side * 0.3],
          [bx + 0.32, top, front - side * 0.3], [bx - 0.32, top, front - side * 0.3], [0, 0, 1, 1], PAPER, rng(), base, 1);
      }
    }
    if (rng() < 0.8) lamp(x + between(-1, 1) * w * 0.3, base + 2.6, front - side * 0.55, 0.42, pick(WARM), 2);
  }
  for (const side of [-1, 1]) {
    for (let row = 0; row < 13; row++) {
      const lane = 33 + 6.5 + row * 17 + (row > 5 ? (row - 5) * 6 : 0);
      const z = side * lane;
      const reach = row < 4 ? [X0 + 200, X1 - 300] : [-380 + row * 8, 660 - row * 12];
      let x = reach[0] + rng() * 8;
      while (x < reach[1]) {
        const w = between(7, 14.5);
        const d = between(9.5, 12.5);
        const cx = x + w / 2;
        // Fewer houses up the hill and out of town.
        const sparse = row > 6 ? 0.25 + 0.06 * (row - 6) : Math.abs(cx - 60) > 420 ? 0.2 : 0;
        if (!crossing(cx) && rng() > sparse) house(cx, z + between(-0.6, 0.6), w, d, side, row, ground(cx, z));
        x += w + (rng() < 0.3 ? between(1.2, 3) : 0.25);
      }
      // A string of lanterns sagging over each street between the rows.
      if (row < 7) {
        const street = side * (lane + 8.5);
        for (let sx = -330; sx < 520; sx += 5.5) {
          const sag = 0.7 * Math.sin(((sx + 330) % 22) / 22 * Math.PI);
          lamp(sx, ground(sx, street) + 6 - sag, street, 0.4, WARM[Math.floor(rng() * 3)], 2);
        }
      }
    }
    // Strings from the lamp posts across the promenade to the house fronts.
    for (let x = -211.5; x < 300; x += 9) {
      if (crossing(x)) continue;
      for (let k = 1; k < 6; k++) {
        const t = k / 6;
        lamp(x, QUAY + 4.7 - 1.1 * Math.sin(t * Math.PI), side * (RIVER + 1.5 + 7.6 * t), 0.36, pick(WARM), 2);
      }
    }
  }

  // The temple on the hill: terraces, a great hall and two tiered towers,
  // with a lamp-lit stair climbing to it from the river.
  function tower(x, z, base, width, tiers, seed) {
    let y = base, w = width;
    for (let t = 0; t < tiers; t++) {
      const h = t ? 3.4 : 5;
      walls(x, z, w, w, y, y + h, WALL, seed + t * 0.07, base);
      roof(x, z, w, w, y + h, 1.5, 1.5, seed, base, 0, 0.96, t === tiers - 1 ? 1 : 0.6);
      y += h + 0.5;
      w *= 0.82;
      lamp(x, y - 1.2, z + w * 0.72, 0.5, WARM[2], 2);
      lamp(x - w * 0.72, y - 1.2, z, 0.5, WARM[2], 2);
    }
    box(x, z, 0.3, 0.3, y + 0.6, y + 5, WOOD, 0.4, base);
    lamp(x, y + 5.2, z, 1, WARM[0]);
    return y;
  }
  const hill = { x: 196, z: -246 };
  const top = ground(hill.x, hill.z);
  box(hill.x, hill.z, 92, 54, top - 14, top + 2.5, STONE, 0.4, top - 14);
  walls(hill.x, hill.z, 46, 22, top + 2.5, top + 11, WALL, 0.52, top + 2.5);
  roof(hill.x, hill.z, 46, 22, top + 11, 4.5, 3.2, 0.5, top + 2.5, 0, 0.9, 0.55);
  walls(hill.x, hill.z, 30, 13, top + 12, top + 16.5, WALL, 0.61, top + 2.5);
  roof(hill.x, hill.z, 30, 13, top + 16.5, 6.5, 3, 0.5, top + 2.5, 0, 0.85);
  tower(hill.x - 36, hill.z + 16, top + 2.5, 8.5, 6, 0.3);
  tower(hill.x + 36, hill.z + 10, top + 2.5, 7.5, 4, 0.7);
  for (let t = 0; t < 1; t += 0.014) {
    const z = mix(-40, hill.z + 30, t), x = mix(120, hill.x - 4, t * t);
    for (const s of [-1, 1]) lamp(x + s * 2.4, ground(x, z) + 1.6, z, 0.4, WARM[2], 2);
  }
  // Two landmarks on the water: a beacon tower past the main bridge and a
  // gatehouse on the near bank.
  tower(84, -43, QUAY, 9, 6, 0.15);
  tower(-64, 44, QUAY, 8, 4, 0.85);
  // Distant farms and villages.
  for (let i = 0; i < 520; i++) {
    const x = between(-1500, 2400), z = (rng() < 0.5 ? -1 : 1) * between(160, 1500);
    if (Math.abs(x - 100) < 480 && Math.abs(z) < 260) continue;
    lamp(x, ground(x, z) + 3, z, 1.3, WARM[Math.floor(rng() * 3)], 3);
  }

  // Old trees along both promenades, between the lamp posts: a trunk and
  // three lumpy crowns, lit from underneath by the lamps.
  function crown(cx, cy, cz, rx, ry, seed) {
    const rows = 4, cols = 7;
    const at = (i, j) => {
      const lat = (j / rows - 0.5) * Math.PI, lon = (i / cols) * Math.PI * 2;
      const lump = 0.8 + 0.4 * hashish(i % cols, j, seed);
      return [cx + Math.cos(lat) * Math.cos(lon) * rx * lump, cy + Math.sin(lat) * ry * (j === rows ? 1 : lump), cz + Math.cos(lat) * Math.sin(lon) * rx * lump];
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), [0, 0, 1, 1], LEAF, seed, QUAY);
    }
  }
  const hashish = (a, b, c) => Math.abs(Math.sin(a * 12.9898 + b * 78.233 + c * 437.5) * 43758.5453) % 1;
  for (const side of [-1, 1]) {
    for (let x = -338; x < 440; x += between(15, 34)) {
      const tx = Math.round(x / 9) * 9;
      const z = side * (RIVER + between(4.4, 6.2));
      if (crossing(tx) || SITES.some((s) => s.kind === "quay" && Math.sign(s.z) === side && Math.abs(s.x - tx) < 9)) continue;
      // Keep the walk along the near quay clear: the camera opens the song there.
      if (side > 0 && tx > -80 && tx < -16) continue;
      const tall = between(5.5, 8);
      box(tx, z, 0.4, 0.4, QUAY, QUAY + tall * 0.62, WOOD, 0.25, QUAY, between(0, 1));
      const seed = rng();
      crown(tx, QUAY + tall * 0.86, z, between(2.4, 3.3), between(1.6, 2.2), seed);
      crown(tx + between(-1.6, 1.6), QUAY + tall * 0.7, z + between(-1.4, 1.4), between(1.7, 2.4), between(1.2, 1.6), seed + 0.3);
      crown(tx + between(-1.6, 1.6), QUAY + tall * 0.74, z + between(-1.4, 1.4), between(1.5, 2.2), between(1.1, 1.5), seed + 0.6);
    }
  }

  // ── Bridges ────────────────────────────────────────────────
  function bridge(b) {
    const x0 = b.x - b.width / 2, x1 = b.x + b.width / 2;
    const reach = RIVER + 7;
    const piers = [-8.2, 8.2], thick = 1.2;
    const spans = [[-RIVER + 0.4, piers[0] - thick], [piers[0] + thick, piers[1] - thick], [piers[1] + thick, RIVER - 0.4]];
    const soffit = (z) => {
      for (const [a, c] of spans) {
        if (z <= a || z >= c) continue;
        const mid = (a + c) / 2, half = (c - a) / 2;
        const rise = Math.min(deck(b, mid) - 1.25, half * 0.95);
        return 0.25 + rise * Math.sqrt(Math.max(0, 1 - ((z - mid) / half) ** 2));
      }
      return -2;
    };
    const cuts = new Set();
    for (let i = 0; i <= 56; i++) cuts.add(mix(-reach, reach, i / 56));
    for (const [a, c] of spans) {
      for (const z of [a, c]) cuts.add(z).add(z + (z === a ? 0.01 : -0.01));
      for (let i = 1; i < 14; i++) cuts.add(mix(a, c, i / 14));
    }
    const zs = [...cuts].sort((p, q) => p - q);
    for (let i = 0; i < zs.length - 1; i++) {
      const za = zs[i], zb = zs[i + 1];
      const ta = deck(b, za), tb = deck(b, zb);
      const sa = Math.abs(za) < RIVER ? soffit(za) : QUAY - 0.2, sb = Math.abs(zb) < RIVER ? soffit(zb) : QUAY - 0.2;
      for (const x of [x0, x1]) {
        quad([x, sa, za], [x, sb, zb], [x, tb, zb], [x, ta, za], [[za, sa], [zb, sb], [zb, tb], [za, ta]], STONE, 0.45, 0);
        // The parapet.
        quad([x, ta, za], [x, tb, zb], [x, tb + 1, zb], [x, ta + 1, za], [za, 0, zb, 1], STONE, 0.8, mix(ta, tb, 0.5));
      }
      quad([x0, sa, za], [x1, sa, za], [x1, sb, zb], [x0, sb, zb], [x0, za, x1, zb], STONE, 0.2, 0);
      quad([x0, ta, za], [x1, ta, za], [x1, tb, zb], [x0, tb, zb], [x0, za, x1, zb], STONE, 0.6, mix(ta, tb, 0.5));
    }
    for (let z = -RIVER; z <= RIVER; z += 6) {
      for (const x of [x0, x1]) {
        const y = deck(b, z);
        box(x, z, 0.3, 0.3, y, y + 2.5, STONE, 0.9, y);
        lamp(x, y + 2.9, z, 0.55, WARM[0]);
      }
    }
    if (!b.pavilion) return;
    // The pavilion over the crown: eight posts, a two-tiered roof and a great
    // lantern hung under it.
    const y = deck(b, 0);
    for (const px of [-1, 1]) for (const pz of [-3.6, -1.2, 1.2, 3.6]) box(b.x + px * (b.width / 2 - 0.5), pz, 0.34, 0.34, y, y + 4.2, WOOD, 0.3, y);
    roof(b.x, 0, 10.4, b.width, y + 4.2, 1.7, 1.5, 0.35, y, Math.PI / 2, 0.92, 0.6);
    walls(b.x, 0, b.width * 0.55, 5.4, y + 4.9, y + 6.3, PAPER, 0.4, y, 0, 0.55);
    roof(b.x, 0, 5.4, b.width * 0.55, y + 6.3, 2.4, 1.2, 0.35, y, Math.PI / 2, 0.85);
    lamp(b.x, y + 3.1, 0, 1.25, WARM[1]);
  }
  BRIDGES.forEach(bridge);

  // ── Boats and barges ───────────────────────────────────────
  function hull(x, z, length, beam, yaw, seed, flat = false) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const at = (along, y, off) => [x + along * cos - off * sin, y, z + along * sin + off * cos];
    const cutsAlong = 10;
    const shape = (t) => (flat ? Math.min(1, (1 - Math.abs(t)) * 9) : (1 - t ** 4) ** 0.8) * beam / 2;
    const sheer = (t) => (flat ? 0.75 : 0.62 + 0.62 * t * t * t * t + 0.25 * t * t);
    for (let i = 0; i < cutsAlong; i++) {
      const ta = -1 + (2 * i) / cutsAlong, tb = -1 + (2 * (i + 1)) / cutsAlong;
      const xa = ta * length / 2, xb = tb * length / 2;
      for (const s of [-1, 1]) {
        quad(at(xa, -0.5, shape(ta) * 0.6 * s), at(xb, -0.5, shape(tb) * 0.6 * s),
          at(xb, sheer(tb), shape(tb) * s), at(xa, sheer(ta), shape(ta) * s), [xa, 0, xb, 1.2], WOOD, seed, 1.2);
      }
      quad(at(xa, sheer(ta) - 0.22, -shape(ta)), at(xb, sheer(tb) - 0.22, -shape(tb)),
        at(xb, sheer(tb) - 0.22, shape(tb)), at(xa, sheer(ta) - 0.22, shape(ta)), [xa, 0, xb, beam], WOOD, seed + 0.2, 0.4);
    }
    return at;
  }
  function boat(x, z, yaw) {
    const seed = rng();
    const length = between(6.5, 10), beam = between(1.9, 2.5);
    const at = hull(x, z, length, beam, yaw, seed);
    if (rng() < 0.62) {
      // A cabin under a little curved roof.
      const [cx, , cz] = at(-length * 0.08, 0, 0);
      walls(cx, cz, length * 0.36, beam * 0.74, 0.5, 1.75, PAPER, rng(), -0.6, yaw, 0.32);
      roof(cx, cz, length * 0.42, beam * 0.8, 1.75, 0.5, 0.3, seed, -2.5, yaw, 0.5);
    }
    const [lx, , lz] = at(length * 0.42, 0, 0);
    box(lx, lz, 0.08, 0.08, 0.8, 2.5, WOOD, 0.2, 1);
    lamp(lx, 2.6, lz, 0.5, pick(WARM));
    if (rng() < 0.5) {
      const [sx, , sz] = at(-length * 0.44, 0, 0);
      lamp(sx, 1.7, sz, 0.4, pick(WARM));
    }
  }
  function barge(x, z) {
    const at = hull(x, z, 13, 5.2, 0, 0.5, true);
    walls(x, z, 11.4, 4.6, 0.55, 1.05, WOOD, 0.99, 0);
    for (const sx of [-5.5, 5.5]) for (const sz of [-2.2, 2.2]) {
      box(x + sx, z + sz, 0.1, 0.1, 0.5, 2.6, WOOD, 0.2, 1);
      lamp(x + sx, 2.75, z + sz, 0.46, WARM[3]);
    }
    return at;
  }
  // Moored along both quays, nose to tail, with gaps at the bridges.
  for (const side of [-1, 1]) {
    for (let x = -330; x < 470; x += between(10, 19)) {
      if (BRIDGES.some((b) => Math.abs(x - b.x) < 12)) continue;
      boat(x, side * (RIVER - between(2.2, 3.4)), between(-0.08, 0.08) + (rng() < 0.5 ? Math.PI : 0));
    }
  }
  for (const site of SITES) {
    if (site.kind === "barge") barge(site.x, site.z);
    if (site.kind === "boat") {
      hull(site.x, site.z, 11, 3.2, 0, 0.7);
      lamp(site.x + 5, 2.5, site.z, 0.5, WARM[0]);
      lamp(site.x - 5, 2.5, site.z, 0.5, WARM[0]);
    }
  }
  // The firework barges, anchored in midstream below the main bridge.
  for (const [x, z] of [[78, 1], [112, -3], [150, 4], [-52, -3]]) barge(x, z);
  // A few boats out on the water.
  for (const [x, z, yaw] of [[-96, 10, 0.3], [58, -12, -0.2], [128, 13, 0.15], [-150, -9, 2.9], [226, -4, 0.1], [20, 11, 3.3], [260, 12, -0.3]]) boat(x, z, yaw);

  // ── People ─────────────────────────────────────────────────
  // A robe and a head, six-sided: enough for a silhouette against the lamps.
  function person(x, y, z, facing) {
    const seed = rng();
    const tall = between(1.45, 1.78), wide = between(0.24, 0.31);
    const hat = rng() < 0.28;
    const ring = (radius, yy, turn = 0) => Array.from({ length: 6 }, (unused, i) => {
      const a = facing + turn + (i / 6) * Math.PI * 2;
      return [x + Math.cos(a) * radius, y + yy, z + Math.sin(a) * radius * 0.8];
    });
    const tiers = [ring(wide, 0), ring(wide * 0.74, tall * 0.52), ring(wide * 0.62, tall * 0.8), ring(0.07, tall * 0.84),
      ring(0.115, tall * 0.9), ring(0.105, tall * 0.99), ring(hat ? 0.34 : 0.02, tall * (hat ? 0.98 : 1.04)), ring(0.01, tall * 1.1)];
    // One in three carries a small lantern of their own.
    if (rng() < 0.34) lamp(x + Math.cos(facing) * 0.36, y + tall * 0.62, z + Math.sin(facing) * 0.3, 0.3, pick(WARM), 2);
    for (let t = 0; t < tiers.length - 1; t++) {
      if (!hat && t === tiers.length - 2) break;
      for (let i = 0; i < 6; i++) {
        const j = (i + 1) % 6;
        quad(tiers[t][i], tiers[t][j], tiers[t + 1][j], tiers[t + 1][i], [0, 0, 1, 1], CLOTH, seed, y);
      }
    }
  }
  function crowd(x, z, count, spreadX, spreadZ, y) {
    for (let i = 0; i < count; i++) {
      const px = x + between(-1, 1) * spreadX, pz = z + between(-1, 1) * spreadZ;
      person(px, y ?? ground(px, pz), pz, between(0, 6.28));
    }
  }
  for (const site of SITES) {
    if (site.kind === "quay") crowd(site.x - 1.5, site.z + Math.sign(site.z) * 1.2, 11, 4.5, 2);
    else if (site.kind === "bridge") {
      for (let i = 0; i < 7; i++) {
        const z = site.z + between(-1, 1) * 4;
        person(site.x + between(-1, 1) * 3.4, deck(MAIN, z), z, between(0, 6.28));
      }
    } else {
      for (let i = 0; i < 4; i++) person(site.x + between(-1, 1) * 3.5, 0.52, site.z + between(-1, 1) * 1, between(0, 6.28));
    }
  }
  for (const side of [-1, 1]) {
    for (let x = -240; x < 330; x += between(1.2, 7)) crowd(x, side * between(RIVER + 1.2, RIVER + 8.4), 1 + Math.floor(rng() * 3), 0.9, 0.6);
  }
  for (const b of BRIDGES) {
    for (let z = -RIVER - 4; z < RIVER + 4; z += between(1.5, 5)) person(b.x + between(-1, 1) * (b.width / 2 - 0.7), deck(b, z), z, between(0, 6.28));
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  geometry.setAttribute("paint", new THREE.Float32BufferAttribute(A, 4));
  return { geometry, lamps };
}
