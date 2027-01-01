// Bodies and cloth are modelled as clay: solids given by their distance, run
// together with soft joins, then skinned with a net of small quads.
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
    return Math.hypot(x - ax - ux * t, y - ay - uy * t, z - az - uz * t) - (r0 + (r1 - r0) * t);
  };
}
export function ball(cx, cy, cz, rx, ry = rx, rz = rx) {
  return (x, y, z) => {
    const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
    return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
}
export function block(cx, cy, cz, hx, hy, hz, round = 0.01) {
  return (x, y, z) => {
    const a = Math.abs(x - cx) - hx + round, b = Math.abs(y - cy) - hy + round, c = Math.abs(z - cz) - hz + round;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - round;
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
    const px = (x - cx) / rx, pz = (z - cz) / rz, r = Math.hypot(px, pz);
    let d = (r - 1) * Math.min(rx, rz) * 0.9;
    if (folds) d -= folds(Math.atan2(pz, px), h);
    const over = Math.max(low - y, y - high);
    return over > 0 ? Math.hypot(Math.max(d, 0), over) : Math.max(d, over);
  };
}
export const all = (k, ...parts) => (x, y, z) => {
  let d = parts[0](x, y, z);
  for (let i = 1; i < parts.length; i++) d = join(d, parts[i](x, y, z), k);
  return d;
};

/**
 * Skin a solid with quads about `step` across, in the forge's current paint.
 * `loose(x, y, z)` says how freely each point swings, for cloth.
 */
export function skin(f, solid, [x0, y0, z0, x1, y1, z1], step, loose = null) {
  const nx = Math.ceil((x1 - x0) / step) + 1, ny = Math.ceil((y1 - y0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const field = new Float32Array(nx * ny * nz), at = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) field[at(i, j, k)] = solid(x0 + i * step, y0 + j * step, z0 + k * step);
  const vertex = new Map();
  const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = (x, y, z) => ({ x, y, z });
  function corner(i, j, k) {
    const id = at(i, j, k);
    if (vertex.has(id)) return vertex.get(id);
    const d = [];
    for (let n = 0; n < 8; n++) d.push(field[at(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))]);
    let x = 0, y = 0, z = 0, count = 0;
    for (const [a, b] of EDGES) {
      if ((d[a] < 0) === (d[b] < 0)) continue;
      const t = d[a] / (d[a] - d[b]);
      x += (a & 1) + ((b & 1) - (a & 1)) * t;
      y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
      z += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
      count++;
    }
    const p = v(x0 + (i + x / count) * step, y0 + (j + y / count) * step, z0 + (k + z / count) * step), e = step * 0.35;
    const n = v(solid(p.x + e, p.y, p.z) - solid(p.x - e, p.y, p.z), solid(p.x, p.y + e, p.z) - solid(p.x, p.y - e, p.z), solid(p.x, p.y, p.z + e) - solid(p.x, p.y, p.z - e));
    const l = Math.hypot(n.x, n.y, n.z) || 1;
    const made = [p, v(n.x / l, n.y / l, n.z / l), loose ? [loose(p.x, p.y, p.z), 0, 0, 0] : undefined];
    vertex.set(id, made);
    return made;
  }
  const face = (a, b, c, d, flip) => {
    const q = flip ? [d, c, b, a] : [a, b, c, d];
    f.quad(q[0][0], q[1][0], q[2][0], q[3][0], q.map((m) => m[1]), loose ? q.map((m) => m[2]) : null);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const here = field[at(i, j, k)] < 0;
    if (here !== field[at(i + 1, j, k)] < 0) face(corner(i, j - 1, k - 1), corner(i, j, k - 1), corner(i, j, k), corner(i, j - 1, k), !here);
    if (here !== field[at(i, j + 1, k)] < 0) face(corner(i - 1, j, k - 1), corner(i - 1, j, k), corner(i, j, k), corner(i, j, k - 1), !here);
    if (here !== field[at(i, j, k + 1)] < 0) face(corner(i - 1, j - 1, k), corner(i, j - 1, k), corner(i, j, k), corner(i - 1, j, k), !here);
  }
}
