import * as THREE from "three";
import { tau, v3 } from "./gl.js";

// What a surface is made of. matter.js knows how each one weathers.
export const KIND = {
  plaster: 0, trim: 1, timber: 2, iron: 3, brass: 4, cloth: 5, sail: 6, leaf: 7, rope: 8, soot: 9, skin: 10, glass: 11, hide: 12, wreck: 13, paper: 14, straw: 15, eye: 16, woven: 17, flesh: 18, hair: 19, felt: 20, wool: 21,
};
const paint = (kind, r, g, b) => [r, g, b, KIND[kind]];
export const PAINT = {
  clay: paint("plaster", 0.5, 0.31, 0.19), sand: paint("plaster", 0.58, 0.41, 0.26), ochre: paint("plaster", 0.55, 0.33, 0.14),
  rose: paint("plaster", 0.5, 0.27, 0.19), pale: paint("plaster", 0.66, 0.53, 0.38), umber: paint("plaster", 0.33, 0.2, 0.13),
  white: paint("trim", 0.76, 0.69, 0.57), lapis: paint("trim", 0.1, 0.2, 0.34), verd: paint("trim", 0.13, 0.27, 0.22),
  timber: paint("timber", 0.2, 0.125, 0.075), grey: paint("timber", 0.27, 0.22, 0.17),
  iron: paint("iron", 0.1, 0.09, 0.085), red: paint("iron", 0.2, 0.06, 0.035), blue: paint("iron", 0.07, 0.115, 0.13), bone: paint("iron", 0.36, 0.3, 0.22),
  brass: paint("brass", 0.62, 0.4, 0.15), steel: paint("brass", 0.42, 0.4, 0.38),
  rope: paint("rope", 0.16, 0.11, 0.07), cable: paint("rope", 0.05, 0.045, 0.045), soot: paint("soot", 0.025, 0.022, 0.022),
  leaf: paint("leaf", 0.09, 0.13, 0.035), glass: paint("glass", 0.5, 0.62, 0.6), wreck: paint("wreck", 0.3, 0.2, 0.13),
  paper: paint("paper", 0.62, 0.5, 0.36),
  madder: paint("cloth", 0.38, 0.06, 0.035), indigo: paint("cloth", 0.055, 0.07, 0.125), saffron: paint("cloth", 0.5, 0.25, 0.05),
  linen: paint("cloth", 0.6, 0.5, 0.37), moss: paint("cloth", 0.15, 0.145, 0.075), plum: paint("cloth", 0.155, 0.065, 0.08),
};
export const shaded = ([r, g, b, k], s) => [r * s, g * s, b * s, k];

/**
 * Collect parts into one draw. Each vertex carries a position, a normal, a
 * paint (colour and kind) and a cue: for rope, the line down its middle and
 * its radius, so that it never thins below a pixel; for sails, which sail
 * and where on it. Everything is placed through the current matrix.
 */
export function forge() {
  const P = [], N = [], S = [], C = [], B = [], W = [];
  const stack = [new THREE.Matrix4()];
  const p = v3(), n = v3(), e1 = v3(), e2 = v3(), m3 = new THREE.Matrix3();
  let top = stack[0], coat = PAINT.clay, cue = [0, 0, 0, 0], rig = null, near = false;
  m3.getNormalMatrix(top);

  function vertex(at, normal, c = cue) {
    p.copy(at).applyMatrix4(top);
    n.copy(normal).applyMatrix3(m3).normalize();
    P.push(p.x, p.y, p.z);
    N.push(n.x, n.y, n.z);
    const c4 = typeof coat === "function" ? (near ? coat(at.x, at.y, at.z, normal) : coat(p.x, p.y, p.z, n)) : coat;
    S.push(c4[0], c4[1], c4[2], c4[3]);
    if (rig) {
      const held = rig(p.x, p.y, p.z);
      for (let k = 0; k < 4; k++) B.push(held[k * 2] ?? 0), W.push(held[k * 2 + 1] ?? 0);
    }
    C.push(c[0], c[1], c[2], c[3]);
  }
  const face = v3();
  function tri(a, b, c, normals = null, cues = null) {
    if (!normals) face.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
    vertex(a, normals?.[0] ?? face, cues?.[0]);
    vertex(b, normals?.[1] ?? face, cues?.[1]);
    vertex(c, normals?.[2] ?? face, cues?.[2]);
  }
  /** Corners anticlockwise as seen from outside. */
  function quad(a, b, c, d, normals = null, cues = null) {
    tri(a, b, c, normals && [normals[0], normals[1], normals[2]], cues && [cues[0], cues[1], cues[2]]);
    tri(a, c, d, normals && [normals[0], normals[2], normals[3]], cues && [cues[0], cues[2], cues[3]]);
  }
  /** Many quads over shared points, [x, y, z, nx, ny, nz, how loose]: each point is worked out once. */
  function shell(points, quads, loose) {
    const first = P.length / 3, made = [[], [], [], [], [], []], lists = [P, N, S, C, B, W];
    for (const q of points) vertex(e1.set(q[0], q[1], q[2]), e2.set(q[3], q[4], q[5]), loose ? (q[6].length ? q[6] : [q[6], 0, 0, 0]) : cue);
    lists.forEach((list, l) => { const from = first * (l < 2 ? 3 : 4); made[l] = list.slice(from); list.length = Math.min(from, list.length); });
    const put = (i) => {
      for (let l = 0; l < 6; l++) { if (!made[l].length) continue; const n = l < 2 ? 3 : 4; for (let c = 0; c < n; c++) lists[l].push(made[l][i * n + c]); }
    };
    for (let i = 0; i < quads.length; i += 4) put(quads[i]), put(quads[i + 1]), put(quads[i + 2]), put(quads[i]), put(quads[i + 2]), put(quads[i + 3]);
  }
  const f = {
    P, N, S, C, B, W, tri, quad, shell,
    /** A colour, or a function of place and normal that gives one; `local` if it means places inside the moved frame. */
    paint(next, local = false) { coat = next; near = local; return f; },
    /** What moves with which bone: a function of place that gives up to four pairs of bone and weight, which add up to 1. */
    rig(next) { rig = next; return f; },
    cue(next) { cue = next; return f; },
    /** Work inside a moved frame: position, yaw about y, and optional pitch (z) and roll (x). */
    at(x, y, z, yaw, build, pitch = 0, roll = 0, scale = 1) {
      const m = new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, pitch, "YZX")),
        typeof scale === "number" ? v3(scale, scale, scale) : v3(...scale));
      stack.push(top = top.clone().multiply(m));
      m3.getNormalMatrix(top);
      build(f);
      stack.pop();
      top = stack.at(-1);
      m3.getNormalMatrix(top);
      return f;
    },
    under(matrix, build) {
      stack.push(top = top.clone().multiply(matrix));
      m3.getNormalMatrix(top);
      build(f);
      stack.pop();
      top = stack.at(-1);
      m3.getNormalMatrix(top);
      return f;
    },
    /** A box standing on (x, y, z), `taper` narrower at the top. */
    box(x, y, z, w, h, d, taper = 0, floor = false) {
      const a = w / 2, b = d / 2, i = a * (1 - taper), j = b * (1 - taper);
      const q = [v3(x - a, y, z - b), v3(x + a, y, z - b), v3(x + a, y, z + b), v3(x - a, y, z + b),
        v3(x - i, y + h, z - j), v3(x + i, y + h, z - j), v3(x + i, y + h, z + j), v3(x - i, y + h, z + j)];
      quad(q[3], q[2], q[6], q[7]);
      quad(q[1], q[0], q[4], q[5]);
      quad(q[2], q[1], q[5], q[6]);
      quad(q[0], q[3], q[7], q[4]);
      quad(q[7], q[6], q[5], q[4]);
      if (floor) quad(q[0], q[1], q[2], q[3]);
      return f;
    },
    /** A squared bar from one point to another. */
    bar(a, b, w, h = w) {
      const along = v3().subVectors(b, a), side = v3().crossVectors(along, Math.abs(along.y) > 0.95 * along.length() ? v3(1, 0, 0) : v3(0, 1, 0)).normalize();
      const up = v3().crossVectors(side, along).normalize();
      side.multiplyScalar(w / 2);
      up.multiplyScalar(h / 2);
      const c = (o, s, t) => v3().copy(o).addScaledVector(side, s).addScaledVector(up, t);
      const [a0, a1, a2, a3] = [c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)], [b0, b1, b2, b3] = [c(b, -1, -1), c(b, 1, -1), c(b, 1, 1), c(b, -1, 1)];
      quad(a1, b1, b2, a2);
      quad(a3, b3, b0, a0);
      quad(a2, b2, b3, a3);
      quad(a0, b0, b1, a1);
      quad(a0, a1, a2, a3);
      quad(b3, b2, b1, b0);
      return f;
    },
    /** Turn a profile of [radius, height] about y. `sharp` keeps its corners crisp. */
    lathe(profile, sides = 16, { sharp = false, from = 0, sweep = tau } = {}) {
      const slopes = profile.map((q, i) => {
        const a = profile[Math.max(0, i - 1)], b = profile[Math.min(profile.length - 1, i + 1)];
        const l = Math.hypot(b[1] - a[1], a[0] - b[0]) || 1;
        return [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
      });
      const at = (i, a) => v3(profile[i][0] * Math.cos(a), profile[i][1], profile[i][0] * Math.sin(a));
      const no = (s, a) => v3(s[0] * Math.cos(a), s[1], s[0] * Math.sin(a));
      for (let i = 0; i + 1 < profile.length; i++) {
        const l = Math.hypot(profile[i + 1][1] - profile[i][1], profile[i][0] - profile[i + 1][0]) || 1;
        const flat = [(profile[i + 1][1] - profile[i][1]) / l, (profile[i][0] - profile[i + 1][0]) / l];
        const lo = sharp ? flat : slopes[i], hi = sharp ? flat : slopes[i + 1];
        for (let k = 0; k < sides; k++) {
          const a = from + sweep * k / sides, b = from + sweep * (k + 1) / sides;
          quad(at(i, b), at(i, a), at(i + 1, a), at(i + 1, b), [no(lo, b), no(lo, a), no(hi, a), no(hi, b)]);
        }
      }
      return f;
    },
    /** A round tube along a path; `radius` may change with t. */
    tube(path, radius, sides = 6, caps = false) {
      const r = typeof radius === "function" ? radius : () => radius;
      const rings = path.map((q, i) => {
        const along = v3().subVectors(path[Math.min(path.length - 1, i + 1)], path[Math.max(0, i - 1)]).normalize();
        const side = v3().crossVectors(along, Math.abs(along.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0)).normalize(), up = v3().crossVectors(side, along);
        return Array.from({ length: sides + 1 }, (_, k) => {
          const a = k / sides * tau, d = v3().addScaledVector(side, Math.cos(a)).addScaledVector(up, Math.sin(a));
          return [v3().copy(q).addScaledVector(d, r(i / (path.length - 1))), d];
        });
      });
      for (let i = 0; i + 1 < rings.length; i++) {
        for (let k = 0; k < sides; k++) {
          const [a, b, c, d] = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]];
          quad(a[0], b[0], c[0], d[0], [a[1], b[1], c[1], d[1]]);
        }
      }
      if (caps) for (const [ring, flip] of [[rings[0], false], [rings.at(-1), true]]) {
        for (let k = 1; k + 1 < sides; k++) flip ? tri(ring[0][0], ring[k][0], ring[k + 1][0]) : tri(ring[0][0], ring[k + 1][0], ring[k][0]);
      }
      return f;
    },
    /** A line too thin to model: three-sided, and kept a pixel wide. Hangs by `sag`. */
    line(a, b, radius = 0.05, sag = 0, parts = sag ? 10 : 1) {
      const rope = coat;
      const q = Array.from({ length: parts + 1 }, (_, i) => {
        const t = i / parts;
        return v3().lerpVectors(a, b, t).add(v3(0, -4 * sag * t * (1 - t), 0));
      });
      const along = v3().subVectors(b, a).normalize();
      const side = v3().crossVectors(along, Math.abs(along.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0)).normalize(), up = v3().crossVectors(side, along);
      const out = [0, 1, 2].map((k) => v3().addScaledVector(side, Math.cos(k * tau / 3)).addScaledVector(up, Math.sin(k * tau / 3)));
      coat = rope[3] === KIND.rope ? rope : [...rope.slice(0, 3), KIND.rope];
      const mid = q.map((c) => { const w = c.clone().applyMatrix4(top); return [w.x, w.y, w.z, radius]; });
      for (let i = 0; i < parts; i++) {
        for (let k = 0; k < 3; k++) {
          const l = (k + 1) % 3, c = (o, d) => v3().copy(o).addScaledVector(d, radius);
          quad(c(q[i], out[k]), c(q[i], out[l]), c(q[i + 1], out[l]), c(q[i + 1], out[k]), [out[k], out[l], out[l], out[k]], [mid[i], mid[i], mid[i + 1], mid[i + 1]]);
        }
      }
      coat = rope;
      return f;
    },
    get triangles() { return P.length / 9; },
    /** One geometry. `weld` shares the corners that agree, for dense skins. */
    geometry(ao = null, weld = false) {
      const g = new THREE.BufferGeometry();
      const count = P.length / 3, lists = { position: [P, 3], normal: [N, 3], paint: [S, 4], cue: [C, 4] };
      if (B.length) Object.assign(lists, { skinIndex: [B, 4], skinWeight: [W, 4] });
      let keep = null;
      if (weld) {
        // Corners made from the same point are exactly equal, so compare bits.
        const where = new Float32Array(P), facing = new Float32Array(N), a = new Int32Array(where.buffer), b = new Int32Array(facing.buffer);
        const size = 2 ** Math.ceil(Math.log2(count * 2 + 2)), table = new Int32Array(size).fill(-1), index = new Uint32Array(count);
        keep = [];
        for (let i = 0; i < count; i++) {
          const o = i * 3;
          let h = Math.imul(a[o], 73856093) ^ Math.imul(a[o + 1], 19349663) ^ Math.imul(a[o + 2], 83492791) ^ Math.imul(b[o], 2654435761) ^ Math.imul(b[o + 2], 1597334677);
          h = (h ^ (h >>> 15)) & (size - 1);
          for (;;) {
            const j = table[h];
            if (j < 0) { table[h] = i; index[i] = keep.length; keep.push(i); break; }
            const q = j * 3;
            if (a[q] === a[o] && a[q + 1] === a[o + 1] && a[q + 2] === a[o + 2] && b[q] === b[o] && b[q + 1] === b[o + 1] && b[q + 2] === b[o + 2] && S[j * 4] === S[i * 4] && S[j * 4 + 3] === S[i * 4 + 3]) { index[i] = index[j]; break; }
            h = (h + 1) & (size - 1);
          }
        }
        g.setIndex(new THREE.BufferAttribute(index, 1));
      }
      for (const [name, [from, n]] of Object.entries(lists)) {
        const to = new Float32Array((keep ? keep.length : count) * n);
        if (keep) keep.forEach((i, k) => { for (let c = 0; c < n; c++) to[k * n + c] = from[i * n + c]; });
        else to.set(from);
        if (name === "paint") for (let i = 0; i < to.length / 4; i++) to[i * 4 + 3] += ao ? 0.04 + 0.92 * ao[keep ? keep[i] : i] : 0.96;
        g.setAttribute(name, new THREE.BufferAttribute(to, n));
      }
      return g;
    },
  };
  return f;
}

/**
 * How open to the sky each vertex is. The whole city is dropped into a grid
 * of two-metre cells, the grid is blurred, and each vertex looks at how full
 * it is a little way out along its normal. Figures use cells of a few
 * centimetres, read smoothly.
 */
export function occlusion({ P, N }, cell = 2) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < P.length; i++) {
    low[i % 3] = Math.min(low[i % 3], P[i]);
    high[i % 3] = Math.max(high[i % 3], P[i]);
  }
  const size = low.map((l, k) => Math.ceil((high[k] - l) / cell) + 9), from = low.map((l) => l - 4 * cell);
  const [sx, sy, sz] = size;
  let grid = new Float32Array(sx * sy * sz);
  const put = (x, y, z, w) => {
    const i = Math.floor((x - from[0]) / cell), j = Math.floor((y - from[1]) / cell), k = Math.floor((z - from[2]) / cell);
    grid[(k * sy + j) * sx + i] += w;
  };
  for (let t = 0; t < P.length; t += 9) {
    const ux = P[t + 3] - P[t], uy = P[t + 4] - P[t + 1], uz = P[t + 5] - P[t + 2], vx = P[t + 6] - P[t], vy = P[t + 7] - P[t + 1], vz = P[t + 8] - P[t + 2];
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    const n = Math.min(400, Math.max(1, Math.round(area / (0.55 * cell * cell))));
    for (let i = 0; i < n; i++) {
      let a = (i + 0.5) / n, b = (i * 0.618034 + 0.31) % 1;
      if (a + b > 1) { a = 1 - a; b = 1 - b; }
      put(P[t] + ux * a + vx * b, P[t + 1] + uy * a + vy * b, P[t + 2] + uz * a + vz * b, area / n / (cell * cell));
    }
  }
  for (let i = 0; i < grid.length; i++) grid[i] = Math.min(1, grid[i]);
  const blur = (source, reach) => {
    let a = source;
    for (const [stride, count] of [[1, sx], [sx, sy], [sx * sy, sz]]) {
      const b = new Float32Array(a.length);
      for (let i = 0; i < a.length; i++) {
        const c = Math.floor(i / stride) % count;
        let sum = 0;
        for (let k = -reach; k <= reach; k++) if (c + k >= 0 && c + k < count) sum += a[i + k * stride];
        b[i] = sum / (2 * reach + 1);
      }
      a = b;
    }
    return a;
  };
  const near = blur(grid, 1), far = blur(near, 3);
  const read = (g, x, y, z) => {
    const i = Math.round((x - from[0]) / cell - 0.5), j = Math.round((y - from[1]) / cell - 0.5), k = Math.round((z - from[2]) / cell - 0.5);
    return i < 0 || j < 0 || k < 0 || i >= sx || j >= sy || k >= sz ? 0 : g[(k * sy + j) * sx + i];
  };
  const between = (g, x, y, z) => {
    const u = (x - from[0]) / cell - 0.5, v = (y - from[1]) / cell - 0.5, w = (z - from[2]) / cell - 0.5, i = Math.floor(u), j = Math.floor(v), k = Math.floor(w);
    if (i < 0 || j < 0 || k < 0 || i + 1 >= sx || j + 1 >= sy || k + 1 >= sz) return 0;
    const at = (k * sy + j) * sx + i, a = u - i, b = v - j, c = w - k;
    const row = (o) => g[o] * (1 - a) + g[o + 1] * a, sheet = (o) => row(o) * (1 - b) + row(o + sx) * b;
    return sheet(at) * (1 - c) + sheet(at + sx * sy) * c;
  };
  const out = new Float32Array(P.length / 3), look = cell < 1 ? between : read, s = cell / 2;
  for (let i = 0; i < out.length; i++) {
    const [x, y, z, a, b, c] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2]];
    const full = 1.15 * look(near, x + a * 3 * s, y + (b * 3 + 0.6) * s, z + c * 3 * s) + 2.6 * look(far, x + a * 9 * s, y + (b * 9 + 3) * s, z + c * 9 * s);
    out[i] = Math.max(0.12, Math.exp(-1.25 * full));
  }
  return out;
}
