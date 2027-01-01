// Bodies and cloth are modelled as clay: solids given by their distance, run
// together with soft joins, then skinned with a net of small quads.
// Much faster than Math.hypot, which guards against overflow.
export const hypot = (a, b, c = 0) => Math.sqrt(a * a + b * b + c * c);
export const join = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const cut = (a, b, k) => -join(-a, b, k);

/** A limb: a rod from a to b, r0 thick at one end and r1 at the other. */
export function rod(ax, ay, az, bx, by, bz, r0, r1 = r0) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, l2 = ux * ux + uy * uy + uz * uz;
  return (x, y, z) => {
    const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / l2));
    return hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t) - (r0 + (r1 - r0) * t);
  };
}
export function ball(cx, cy, cz, rx, ry = rx, rz = rx) {
  return (x, y, z) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
}
export function block(cx, cy, cz, hx, hy, hz, round = 0.01) {
  return (x, y, z) => {
    const a = Math.abs(x - cx) - hx + round, b = Math.abs(y - cy) - hy + round, c = Math.abs(z - cz) - hz + round;
    return hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - round;
  };
}
/** Something draped: rows of [y, x centre, z centre, half depth, half width], low to high, with `folds` given by angle and height. */
export function drape(rows, folds = null) {
  const low = rows[0][0], high = rows.at(-1)[0];
  return (x, y, z) => {
    const h = Math.max(low, Math.min(high, y));
    let i = 1;
    while (i < rows.length - 1 && rows[i][0] < h) i++;
    const a = rows[i - 1], b = rows[i], u = (h - a[0]) / (b[0] - a[0]), t = u * u * (3 - 2 * u) * 0.6 + u * 0.4;
    const cx = a[1] + (b[1] - a[1]) * t, cz = a[2] + (b[2] - a[2]) * t, rx = a[3] + (b[3] - a[3]) * t, rz = a[4] + (b[4] - a[4]) * t;
    const px = (x - cx) / rx, pz = (z - cz) / rz, r = hypot(px, pz);
    let d = (r - 1) * Math.min(rx, rz) * 0.9;
    if (folds) d -= folds(Math.atan2(pz, px), h);
    const over = Math.max(low - y, y - high);
    return over > 0 ? hypot(Math.max(d, 0), over) : Math.max(d, over);
  };
}
export const all = (k, ...parts) => (x, y, z) => {
  let d = parts[0](x, y, z);
  for (let i = 1; i < parts.length; i++) d = join(d, parts[i](x, y, z), k);
  return d;
};

/** A limb through several points, each [x, y, z, radius]: smooth in thickness, and flatter across by `squash`. */
export function spine(points, squash = 1, k = 0.03) {
  const parts = points.slice(1).map((b, i) => { const a = points[i]; return rod(a[0], a[1], a[2] * squash, b[0], b[1], b[2] * squash, a[3], b[3]); });
  return (x, y, z) => {
    let d = 1e9;
    for (const part of parts) d = d > 1e8 ? part(x, y, z * squash) : join(d, part(x, y, z * squash), k);
    return d / Math.max(1, squash);
  };
}

const lattice = (i, j, k) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** Smooth noise from 0 to 1. */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const m = (a, b, t) => a + (b - a) * t;
  return m(
    m(m(lattice(i, j, k), lattice(i + 1, j, k), u), m(lattice(i, j + 1, k), lattice(i + 1, j + 1, k), u), v),
    m(m(lattice(i, j, k + 1), lattice(i + 1, j, k + 1), u), m(lattice(i, j + 1, k + 1), lattice(i + 1, j + 1, k + 1), u), v), w);
}
export const smooth = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * Skin a solid with quads about `step` across, in the forge's current paint.
 * `loose(x, y, z)` says how freely each point swings, for cloth, and
 * `hidden(x, y, z)` which faces nobody will ever see, so they are left out.
 * Space is searched in blocks, halved near the surface, so a fine skin costs
 * by its area.
 */
export function skin(f, solid, [x0, y0, z0, x1, y1, z1], step, loose = null, hidden = null) {
  const B = 8, nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const field = new Float32Array(nx * ny * nz), sx = nx, sy = nx * ny, live = [];
  const search = (i, j, k, size) => {
    if (i >= nx || j >= ny || k >= nz) return;
    const i1 = Math.min(nx, i + size), j1 = Math.min(ny, j + size), k1 = Math.min(nz, k + size), h = size / 2;
    const mid = solid(x0 + (i + h) * step, y0 + (j + h) * step, z0 + (k + h) * step);
    if (Math.abs(mid) > (0.87 * size + 2) * step * 1.35) {
      for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) field.fill(mid, c * sy + b * sx + i, c * sy + b * sx + i1);
    } else if (size > 4) for (let n = 0; n < 8; n++) search(i + (n & 1) * h, j + ((n >> 1) & 1) * h, k + (n >> 2) * h, h);
    else {
      live.push(i, j, k);
      for (let c = k; c < k1; c++) for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) field[c * sy + b * sx + a] = solid(x0 + a * step, y0 + b * step, z0 + c * step);
    }
  };
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) search(i, j, k, B);

  const which = new Map(), points = [], quads = [];
  const slope = (id, n, span, most) => (field[n < most - 1 ? id + span : id] - field[n > 0 ? id - span : id]) * (n > 0 && n < most - 1 ? 0.5 : 1);
  function corner(i, j, k) {
    const id = k * sy + j * sx + i, known = which.get(id);
    if (known !== undefined) return known;
    let x = 0, y = 0, z = 0, count = 0;
    for (let n = 0; n < 8; n++) for (let axis = 1; axis < 8; axis <<= 1) {
      if (n & axis) continue;
      const m = n | axis, a = field[id + (n & 1) + ((n >> 1) & 1) * sx + (n >> 2) * sy], b = field[id + (m & 1) + ((m >> 1) & 1) * sx + (m >> 2) * sy];
      if (a < 0 === b < 0) continue;
      const t = a / (a - b);
      x += (n & 1) + (axis === 1 ? t : 0);
      y += ((n >> 1) & 1) + (axis === 2 ? t : 0);
      z += (n >> 2) + (axis === 4 ? t : 0);
      count++;
    }
    x /= count; y /= count; z /= count;
    let gx = 0, gy = 0, gz = 0;
    for (let n = 0; n < 8; n++) {
      const a = n & 1, b = (n >> 1) & 1, c = n >> 2, w = (a ? x : 1 - x) * (b ? y : 1 - y) * (c ? z : 1 - z), at = id + a + b * sx + c * sy;
      gx += w * slope(at, i + a, 1, nx); gy += w * slope(at, j + b, sx, ny); gz += w * slope(at, k + c, sy, nz);
    }
    const l = hypot(gx, gy, gz) || 1, px = x0 + (i + x) * step, py = y0 + (j + y) * step, pz = z0 + (k + z) * step;
    points.push([px, py, pz, gx / l, gy / l, gz / l, loose ? loose(px, py, pz) : 0]);
    which.set(id, points.length - 1);
    return points.length - 1;
  }
  const face = (a, b, c, d, flip) => {
    const A = points[a], C = points[c];
    if (hidden?.((A[0] + C[0]) / 2, (A[1] + C[1]) / 2, (A[2] + C[2]) / 2)) return;
    if (flip) quads.push(d, c, b, a); else quads.push(a, b, c, d);
  };
  for (let n = 0; n < live.length; n += 3) {
    const i0 = Math.max(1, live[n]), j0 = Math.max(1, live[n + 1]), k0 = Math.max(1, live[n + 2]), i1 = Math.min(nx - 1, live[n] + 4), j1 = Math.min(ny - 1, live[n + 1] + 4), k1 = Math.min(nz - 1, live[n + 2] + 4);
    for (let k = k0; k < k1; k++) for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const id = k * sy + j * sx + i, here = field[id] < 0;
      if (here !== field[id + 1] < 0) face(corner(i, j - 1, k - 1), corner(i, j, k - 1), corner(i, j, k), corner(i, j - 1, k), !here);
      if (here !== field[id + sx] < 0) face(corner(i - 1, j, k - 1), corner(i - 1, j, k), corner(i, j, k), corner(i, j, k - 1), !here);
      if (here !== field[id + sy] < 0) face(corner(i - 1, j - 1, k), corner(i, j - 1, k), corner(i, j, k), corner(i - 1, j, k), !here);
    }
  }
  f.shell(points, quads, !!loose);
}
