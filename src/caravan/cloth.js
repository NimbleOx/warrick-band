import { dice } from "./gl.js";

/**
 * Hang a cloth and let it settle. `at(i, j)` is where each point starts, laid
 * out at its full size, so cloth cut wider than what it hangs on falls into
 * folds; `pinned(i, j)` says which points are sewn down; `solid` is what it
 * lies against. Settled once, when the scene is built; always the same way.
 */
export function hangCloth({ cols, rows, wrap = false, at, pinned, solid, gap = 0.007, steps = 170, passes = 4, stiff = 0.12, drop = 0.00022, seed = 1 }) {
  const rng = dice(seed), n = cols * rows, p = new Float64Array(n * 3), old = new Float64Array(n * 3), held = new Uint8Array(n);
  const id = (i, j) => j * cols + (wrap ? (i + cols) % cols : i);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const q = at(i, j), k = id(i, j);
    held[k] = pinned(i, j) ? 1 : 0;
    for (let c = 0; c < 3; c++) p[k * 3 + c] = q[c];
  }
  const ties = [];
  const tie = (a, b, give) => ties.push(a, b, Math.hypot(p[a * 3] - p[b * 3], p[a * 3 + 1] - p[b * 3 + 1], p[a * 3 + 2] - p[b * 3 + 2]), give);
  const last = wrap ? cols : cols - 1;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    if (i < last) tie(id(i, j), id(i + 1, j), 1);
    if (j < rows - 1) tie(id(i, j), id(i, j + 1), 1);
    if (i < last && j < rows - 1) tie(id(i, j), id(i + 1, j + 1), 0.35), tie(id(i + 1, j), id(i, j + 1), 0.35);
    if (wrap || i < cols - 2) tie(id(i, j), id(i + 2, j), stiff);
    if (j < rows - 2) tie(id(i, j), id(i, j + 2), stiff);
  }
  // Perfectly even cloth would not know which way to fold.
  for (let k = 0; k < n; k++) if (!held[k]) for (let c = 0; c < 3; c++) p[k * 3 + c] += (rng() - 0.5) * 0.007;
  old.set(p);
  const count = ties.length / 4, e = 0.003;
  for (let s = 0; s < steps; s++) {
    for (let k = 0; k < n; k++) {
      if (held[k]) continue;
      for (let c = 0; c < 3; c++) {
        const o = k * 3 + c, v = (p[o] - old[o]) * 0.965;
        old[o] = p[o];
        p[o] += v - (c === 1 ? drop : 0);
      }
    }
    for (let r = 0; r < passes; r++) for (let t = 0; t < count; t++) {
      const a = ties[t * 4], b = ties[t * 4 + 1], A = a * 3, B = b * 3, x = p[B] - p[A], y = p[B + 1] - p[A + 1], z = p[B + 2] - p[A + 2];
      const d = Math.sqrt(x * x + y * y + z * z) || 1e-6, wa = held[a] ? 0 : 1, wb = held[b] ? 0 : 1;
      if (!(wa + wb)) continue;
      const k = (d - ties[t * 4 + 2]) / d * ties[t * 4 + 3] / (wa + wb);
      p[A] += x * k * wa; p[A + 1] += y * k * wa; p[A + 2] += z * k * wa;
      p[B] -= x * k * wb; p[B + 1] -= y * k * wb; p[B + 2] -= z * k * wb;
    }
    for (let k = 0; k < n; k++) {
      if (held[k]) continue;
      const o = k * 3, x = p[o], y = p[o + 1], z = p[o + 2], d = solid(x, y, z) - gap;
      if (d >= 0) continue;
      const gx = solid(x + e, y, z) - d - gap, gy = solid(x, y + e, z) - d - gap, gz = solid(x, y, z + e) - d - gap, l = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      const go = Math.min(-d, 0.03);
      p[o] += gx / l * go; p[o + 1] += gy / l * go; p[o + 2] += gz / l * go;
      // It grips what it lies on.
      for (let c = 0; c < 3; c++) old[o + c] += (p[o + c] - old[o + c]) * 0.5;
    }
  }
  return { p, cols, rows, wrap, id };
}

/** Put a settled cloth into the forge. `cue(i, j, x, y, z)` gives each point's cue; `turn` is which side faces out. */
export function sheet(f, { p, cols, rows, wrap, id }, cue, turn = 1) {
  const points = [], quads = [], get = (i, j) => { const k = id(wrap ? i : Math.max(0, Math.min(cols - 1, i)), Math.max(0, Math.min(rows - 1, j))) * 3; return [p[k], p[k + 1], p[k + 2]]; };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = get(i - 1, j), b = get(i + 1, j), c = get(i, j - 1), d = get(i, j + 1), q = get(i, j);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
    const x = (uy * vz - uz * vy) * turn, y = (uz * vx - ux * vz) * turn, z = (ux * vy - uy * vx) * turn, l = Math.hypot(x, y, z) || 1;
    points.push([...q, x / l, y / l, z / l, cue(i, j, ...q)]);
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < (wrap ? cols : cols - 1); i++) quads.push(id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1));
  f.shell(points, quads, true);
}
