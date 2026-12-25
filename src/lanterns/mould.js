// A small modelling kit. Everything solid in the scene is made with it: flat
// panels, chamfered blocks, tubes, turned shapes and curved sheets, written
// into growing typed arrays and handed over as one indexed geometry.
//
// Each vertex carries what city.js needs to light it: a material (`kind`), a
// seed, metres across and up for the pattern on it, its height above the
// street, a glow, and `shade`, how much open air it sees (0 to 1).
import * as THREE from "three";

export const WALL = 0, ROOF = 1, STONE = 2, WOOD = 3, CLOTH = 4, EARTH = 5, PAPER = 6, LEAF = 7,
  SKIN = 8, HAIR = 9, CANVAS = 10, PAVE = 11, GLOW = 12;

const minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const unit = (v) => {
  const l = Math.hypot(...v);
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 1, 0];
};

export function mould() {
  let room = 2048, vertices = 0, indices = 0;
  let P = new Float32Array(room * 3), N = new Int8Array(room * 4), S = new Float32Array(room * 3), A = new Uint8Array(room * 4);
  let I = new Uint32Array(room * 2);
  const grow = (old, size) => {
    const next = new old.constructor(size);
    next.set(old);
    return next;
  };
  // Where the next pieces go: a place, a turn about the vertical, a scale.
  let ox = 0, oy = 0, oz = 0, cos = 1, sin = 0, sx = 1, sy = 1, sz = 1;
  let kind = 0, seed = 0, base = 0, glow = 0, shade = 1;

  function vertex(x, y, z, n, u, v, open = 1) {
    if (vertices === room) {
      room *= 2;
      P = grow(P, room * 3); N = grow(N, room * 4); S = grow(S, room * 3); A = grow(A, room * 4);
    }
    x *= sx; y *= sy; z *= sz;
    const wy = oy + y;
    P[vertices * 3] = ox + x * cos - z * sin;
    P[vertices * 3 + 1] = wy;
    P[vertices * 3 + 2] = oz + x * sin + z * cos;
    let nx = n[0] / sx, ny = n[1] / sy, nz = n[2] / sz;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    N[vertices * 4] = Math.round((nx * cos - nz * sin) * 127);
    N[vertices * 4 + 1] = Math.round(ny * 127);
    N[vertices * 4 + 2] = Math.round((nx * sin + nz * cos) * 127);
    S[vertices * 3] = u;
    S[vertices * 3 + 1] = v;
    S[vertices * 3 + 2] = wy - base;
    A[vertices * 4] = kind;
    A[vertices * 4 + 1] = Math.round((((seed % 1) + 1) % 1) * 255);
    A[vertices * 4 + 2] = Math.round(Math.min(1, glow) * 255);
    A[vertices * 4 + 3] = Math.round(Math.max(0, Math.min(1, shade * open)) * 255);
    return vertices++;
  }
  function face(a, b, c) {
    if (indices + 3 > I.length) I = grow(I, I.length * 2);
    I[indices++] = a; I[indices++] = b; I[indices++] = c;
  }

  const m = {
    // The material for what follows. `street` is the height it stands on.
    ink(newKind, newSeed = 0, street = base, newGlow = 0, newShade = 1) {
      kind = newKind; seed = newSeed; base = street; glow = newGlow; shade = newShade;
      return m;
    },
    place(x = 0, y = 0, z = 0, yaw = 0, wide = 1, tall = wide, deep = wide) {
      ox = x; oy = y; oz = z; cos = Math.cos(yaw); sin = Math.sin(yaw); sx = wide; sy = tall; sz = deep;
      return m;
    },
    // A flat panel: a, b along the bottom and d, c above. `uv` is
    // [u0, v0, u1, v1] or one pair per corner; `open` shades each corner.
    quad(a, b, c, d, uv = [0, 0, 1, 1], open = null) {
      // The normal from whichever pair of edges is not collapsed.
      let n = cross(minus(d, a), minus(b, a));
      if (Math.hypot(...n) < 1e-9) n = cross(minus(c, a), minus(b, a));
      if (Math.hypot(...n) < 1e-9) n = cross(minus(d, a), minus(c, a));
      n = unit(n);
      const w = uv.length === 4 && typeof uv[0] === "number" ? [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]] : uv;
      const i = [a, b, c, d].map((p, k) => vertex(p[0], p[1], p[2], n, w[k][0], w[k][1], open ? open[k] : 1));
      face(i[0], i[1], i[2]);
      face(i[0], i[2], i[3]);
      return m;
    },
    // A curved sheet through f(u, v), smooth across it. `round` joins the
    // last column to the first. `uv(u, v, p)` and `open(u, v, p)` are optional.
    sheet(nu, nv, f, { round = false, uv = null, open = null, facing = null } = {}) {
      const across = nu + 1;
      const points = [], normals = [];
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        points.push(f(i / nu, j / nv));
        normals.push([0, 0, 0]);
      }
      const at = (i, j) => j * across + i;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
        const n = cross(minus(points[c], points[a]), minus(points[d], points[b]));
        for (const k of [a, b, c, d]) for (let q = 0; q < 3; q++) normals[k][q] += n[q];
      }
      if (round) for (let j = 0; j <= nv; j++) {
        const a = normals[at(0, j)], b = normals[at(nu, j)];
        for (let q = 0; q < 3; q++) a[q] = b[q] = a[q] + b[q];
      }
      const first = vertices;
      points.forEach((p, k) => {
        const u = (k % across) / nu, v = Math.floor(k / across) / nv;
        const w = uv ? uv(u, v, p) : [u, v];
        vertex(p[0], p[1], p[2], facing ? facing(p) : unit(normals[k]), w[0], w[1], open ? open(u, v, p) : 1);
      });
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = first + at(i, j), b = a + 1, d = a + across, c = d + 1;
        face(a, b, c);
        face(a, c, d);
      }
      return m;
    },
    // Turned on a lathe: [radius, height] from the bottom up. Repeat a point
    // for a hard edge. `wide` and `deep` squash the circle.
    lathe(profile, sides = 12, { x = 0, y = 0, z = 0, wide = 1, deep = 1, open = null } = {}) {
      const top = profile.length - 1;
      return m.sheet(sides, top, (u, v) => {
        const [r, h] = profile[Math.round(v * top)];
        const a = u * Math.PI * 2;
        return [x + Math.cos(a) * r * wide, y + h, z + Math.sin(a) * r * deep];
      }, { round: true, uv: (u, v) => [u * 6.28 * profile[Math.round(v * top)][0], profile[Math.round(v * top)][1]], open });
    },
    // A tube through `points`, its radius a number or a function of 0 to 1.
    tube(points, radius, sides = 6, { open = null } = {}) {
      const last = points.length - 1;
      const size = typeof radius === "function" ? radius : () => radius;
      let side = null;
      let run = 0;
      const rings = points.map((p, i) => {
        const along = unit(minus(points[Math.min(last, i + 1)], points[Math.max(0, i - 1)]));
        side ??= unit(cross(along, Math.abs(along[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0]));
        // Carry the frame along so the tube does not twist.
        const up = unit(cross(side, along));
        side = unit(cross(along, up));
        if (i) run += Math.hypot(...minus(p, points[i - 1]));
        return { p, side, up, run, r: size(i / last) };
      });
      return m.sheet(sides, last, (u, v) => {
        const ring = rings[Math.round(v * last)];
        const c = Math.cos(u * Math.PI * 2) * ring.r, s = Math.sin(u * Math.PI * 2) * ring.r;
        return ring.p.map((q, k) => q + ring.side[k] * c + ring.up[k] * s);
      }, { round: true, uv: (u, v) => [u, rings[Math.round(v * last)].run], open });
    },
    // A block standing on (x, y, z), its edges cut back by `cut` so they
    // catch the light. Without a cut it has no underside.
    block(x, y, z, w, h, d, cut = 0, foot = 1) {
      const X = w / 2, Z = d / 2;
      if (!cut) {
        const c = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]].map(([px, pz]) => [x + px, z + pz]);
        for (let i = 0; i < 4; i++) {
          const [x0, z0] = c[i], [x1, z1] = c[(i + 1) % 4];
          const run = i % 2 ? d : w;
          m.quad([x0, y, z0], [x1, y, z1], [x1, y + h, z1], [x0, y + h, z0], [0, 0, run, h], [foot, foot, 1, 1]);
        }
        return m.quad(...c.map(([px, pz]) => [px, y + h, pz]), [0, 0, w, d]);
      }
      // Six faces pulled in, joined by twelve strips and eight corners.
      const A3 = [X, h / 2, Z];
      const centre = [x, y + h / 2, z];
      const put = (axis, sign, a, b) => {
        // A point on the face `axis`, pulled in along the other two.
        const p = [0, 0, 0];
        const [q, r] = [(axis + 1) % 3, (axis + 2) % 3];
        p[axis] = sign * A3[axis];
        p[q] = a * (A3[q] - cut);
        p[r] = b * (A3[r] - cut);
        return p.map((v, i) => v + centre[i]);
      };
      for (let axis = 0; axis < 3; axis++) for (const s of [-1, 1]) {
        const [q, r] = [(axis + 1) % 3, (axis + 2) % 3];
        m.quad(put(axis, s, -1, -1), put(axis, s, 1, -1), put(axis, s, 1, 1), put(axis, s, -1, 1),
          [0, 0, A3[q] * 2, A3[r] * 2], axis === 1 ? null : [foot, foot, 1, 1]);
        // The strip between this face and the next one round.
        for (const t of [-1, 1]) {
          m.quad(put(axis, s, t, -1), put(axis, s, t, 1), put(q, t, 1, s), put(q, t, -1, s), [0, 0, A3[r] * 2, cut]);
        }
      }
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
        const p = put(0, a, b, c), q = put(1, b, c, a), r = put(2, c, a, b);
        m.quad(p, q, r, r, [0, 0, cut, cut]);
      }
      return m;
    },
    get vertices() { return vertices; },
    get triangles() { return indices / 3; },
    raw: () => ({ position: P.subarray(0, vertices * 3), normal: N.subarray(0, vertices * 4), st: S.subarray(0, vertices * 3), paint: A.subarray(0, vertices * 4), index: I.subarray(0, indices) }),
    geometry(target = new THREE.BufferGeometry()) {
      target.setAttribute("position", new THREE.BufferAttribute(P.slice(0, vertices * 3), 3));
      target.setAttribute("normal", new THREE.BufferAttribute(N.slice(0, vertices * 4), 4, true));
      target.setAttribute("st", new THREE.BufferAttribute(S.slice(0, vertices * 3), 3));
      target.setAttribute("paint", new THREE.BufferAttribute(A.slice(0, vertices * 4), 4, true));
      target.setIndex(new THREE.BufferAttribute(vertices > 65535 ? I.slice(0, indices) : Uint16Array.from(I.subarray(0, indices)), 1));
      return target;
    },
  };
  return m;
}
