import { dice, tau, v3 } from "./gl.js";
import { hangCloth, sheet } from "./cloth.js";
import { PAINT, shaded } from "./kit.js";

// What grows, hangs and is sold in the streets: palms with every leaflet,
// washing and awnings that were hung and left to settle, thrown jars, and
// stalls with something on them. Each has its own dice, seeded by where it
// stands, so that the city round it is laid out the same whatever is here.
const { abs, cos, max, min, PI, sin } = Math;
const WOVEN = 17, FELT = 20, WOOL = 21;
const dyed = ([r, g, b], kind = WOOL, s = 1) => [r * s, g * s, b * s, kind];
const DYES = [PAINT.madder, PAINT.indigo, PAINT.saffron, PAINT.linen, PAINT.moss, PAINT.plum, PAINT.linen];
const seeded = (x, y, z) => dice(Math.round(abs(x * 131 + y * 17 + z * 977)) + 1);

/** A date palm: a trunk of old leaf bases, a crown of fronds from new to dead, and dates. */
export function palm(f, x, y, z, tall, size = 1) {
  const rng = seeded(x, y, z), away = rng() * tau, lean = (rng() - 0.5) * 0.3 * tall, ca = cos(away), sa = sin(away), thick = 0.17 * size + 0.012 * tall;
  const on = (t) => v3(x + ca * lean * t * t, y + tall * t, z + sa * lean * t * t), top = on(1), rings = Math.round(5 + tall * 3.4);
  // Each year's leaves left a collar where they were cut.
  const trunk = Array.from({ length: rings * 2 + 1 }, (_, i) => on(min(1, (i - (i % 2 ? 0.25 : 0)) / (rings * 2))));
  f.paint([0.19, 0.135, 0.088, 2]).tube(trunk, (t) => { const k = Math.round(t * rings * 2); return thick * (1 - 0.3 * t + 0.35 * max(0, 1 - t * 9) ** 2) * (k % 2 ? 1.2 : 0.9) * (0.96 + 0.08 * sin(k * 2.3)) + (t > 0.93 ? 0.35 * thick * sin((t - 0.93) / 0.07 * PI) : 0); }, 9);
  const fronds = size > 0.7 ? 21 : 16;
  for (let k = 0; k < fronds; k++) {
    // The youngest stand up in the middle; the oldest hang dead down the trunk.
    const u = k / (fronds - 1), a = k * 2.39996 + 0.3 * rng(), dead = u > 0.9, rise = 1.4 - 1.75 * u ** 1.15 + 0.16 * (rng() - 0.5) - (dead ? 0.75 : 0), long = (2.3 + 0.7 * rng()) * size * (0.72 + 0.5 * sin(PI * min(0.8, u + 0.12))), droop = 0.85 + 0.55 * rng() + 0.3 * u;
    const out = v3(cos(a), 0, sin(a)), across = v3(-sin(a), 0, cos(a)), spine = [], way = [], N = 9, bend = (rng() - 0.5) * 0.5;
    let px = 0.06 * size, py = -0.03 * size, side = 0;
    for (let i = 0; i <= N; i++) {
      const t = i / N, pitch = max(-1.5, rise - droop * t ** 1.4 * (dead ? 0.5 : 1.35));
      spine.push(v3(top.x, top.y + py, top.z).addScaledVector(out, px).addScaledVector(across, side));
      way.push(v3().addScaledVector(out, cos(pitch)).setY(sin(pitch)));
      px += cos(pitch) * long / N; py += sin(pitch) * long / N; side += bend * t * long / N * 0.5;
    }
    const green = dead ? [0.27, 0.185, 0.085, 7] : shaded([0.085 + 0.05 * (1 - u), 0.145 + 0.03 * (1 - u), 0.04, 7], 0.8 + 0.5 * rng());
    f.paint(dead ? green : [0.2, 0.2, 0.075, 7]).cue([0, 0, 0, 0]).tube(spine, (t) => (0.03 - 0.024 * t) * size, 3);
    f.paint(green);
    const pairs = size > 0.7 ? 24 : 16;
    for (let i = 0; i < pairs; i++) {
      const t = 0.14 + 0.86 * (i + 0.5) / pairs, s = t * N, j = min(N - 1, Math.floor(s)), at = v3().lerpVectors(spine[j], spine[j + 1], s - j), fore = way[j];
      const l = long * 0.27 * sin(PI * (0.16 + 0.76 * t)) ** 0.8 * (0.86 + 0.28 * rng()), w = 0.019 * size * (1 + 0.5 * (1 - t)), up = v3().crossVectors(across, fore).multiplyScalar(-1);
      for (const e of [-1, 1]) {
        // Folded up from the stalk, hanging a little at the tip.
        const g = v3().addScaledVector(across, e * (0.92 - 0.42 * t)).addScaledVector(fore, 0.42 + 0.5 * t).addScaledVector(up, (dead ? -0.3 : 0.34) + 0.22 * (rng() - 0.5)).normalize();
        const b = v3().crossVectors(g, up).normalize().multiplyScalar(w), mid = v3().copy(at).addScaledVector(g, l * 0.42), tip = v3().copy(at).addScaledVector(g, l); tip.y -= l * (0.12 + 0.2 * rng());
        const c0 = [t * 0.8, 0, 0, 0], c1 = [t * 0.9 + 0.08, 0, 0, 0];
        f.quad(at, v3().addVectors(mid, b), tip, v3().subVectors(mid, b), null, [c0, c1, c1, c1]);
      }
    }
  }
  f.cue([0, 0, 0, 0]);
  if (size > 0.5) for (let k = 0; k < 3; k++) {
    // Dates, on arching stalks under the crown.
    const a = k * 2.2 + rng() * 2, c = cos(a), s = sin(a), r = 0.42 * size, foot = v3(top.x + c * r, top.y - 0.34 * size, top.z + s * r);
    f.paint([0.3, 0.2, 0.06, 7]).tube([v3(top.x + c * 0.1 * size, top.y, top.z + s * 0.1 * size), v3(top.x + c * r * 0.8, top.y + 0.02 * size, top.z + s * r * 0.8), foot], 0.014 * size, 4);
    f.paint([0.24, 0.085, 0.022, 10]);
    for (let i = 0; i < 22; i++) { const q = i * 2.4, h = i / 22, w = 0.11 * size * sin(PI * (0.15 + 0.8 * h)); f.at(foot.x + w * cos(q), foot.y - 0.42 * size * h, foot.z + w * sin(q), q, () => f.lathe([[0, -0.03], [0.024, 0], [0, 0.034]], 5), 0, 0, size); }
  }
}

// ── Cloth, settled once and hung in many places ──
const away = () => 1;
let wash = null, roofs = null;
/** Washing: pegged by its top edge, sagging between the pegs, with the wind's creases in it. */
function washing() {
  return wash ??= Array.from({ length: 7 }, (_, k) => {
    const cols = 15, rows = 13, pegs = k % 3 === 1 ? 14 : 7, slack = 0.9 + 0.012 * k;
    return hangCloth({
      cols, rows, solid: away, steps: 90, seed: 60 + k, stiff: 0.06, pinned: (i, j) => j === 0 && i % pegs === 0,
      // Pegged closer than it is wide, so it gathers.
      at: (i, j) => { const u = i / (cols - 1) * 2 - 1; return [u * 0.5, -j / (rows - 1), 0.055 * sin(u * (4 + k) + k * 1.3) * (0.35 + 0.65 * j / (rows - 1)) * slack]; },
    });
  });
}
/** A piece of washing with its top edge at the middle of this frame, `w` wide and `l` long. */
export function hung(f, x, y, z, yaw, w, l, which = null) {
  const rng = seeded(x, y, z), cloth = washing()[Math.floor(rng() * 7)], dye = which ?? DYES[Math.floor(rng() * DYES.length)], kind = [WOOL, WOOL, FELT, WOVEN][Math.floor(rng() * 4)], flip = rng() < 0.5 ? -1 : 1, { cols, rows } = cloth;
  f.at(x, y, z, yaw, () => {
    f.paint(dyed(dye, kind));
    sheet(f, cloth, (i, j) => [1.5 * (j / (rows - 1)) ** 1.5, 0.001 + min((rows - 1 - j) / (rows - 1) * l, kind === FELT ? 9 : i / (cols - 1) * w, kind === FELT ? 9 : (1 - i / (cols - 1)) * w), i / (cols - 1) * w, j / (rows - 1) * l]);
    f.paint(PAINT.timber);
    for (const u of [-0.5, 0, 0.5]) f.box(u, -0.03 / l, 0, 0.022 / w, 0.085 / l, 0.03, 0, true);
  }, 0, 0, [w, l, flip * min(w, 1.2)]);
}

/** Awnings: 0 and 1 reach out from a wall, with a scalloped edge; 2 is stretched between four poles. */
function awnings() {
  return roofs ??= [0, 1, 2].map((k) => {
    const cols = 17, rows = k < 2 ? 12 : 11, edge = 9;
    return hangCloth({
      cols, rows, solid: away, steps: 110, seed: 80 + k, stiff: 0.2, drop: 0.0003,
      pinned: (i, j) => k < 2 ? j === 0 || (j === edge - 1 && i % (k ? 8 : 16) === 0) : (i % 16 === 0) && (j % 10 === 0),
      at: (i, j) => {
        const u = i / 16, t = min(1, j / (k < 2 ? edge - 1 : rows - 1)), over = max(0, j - edge + 1);
        // Cut a little full, so that it sags; the rest hangs over the front.
        return [(u - 0.5), -t * 0.36 * (k < 2) - 0.055 * sin(PI * t) * (1 + 0.7 * sin(u * 9 + k)) - 0.045 * sin(PI * u) - over * (k < 2 ? 0.07 + 0.03 * abs(sin(u * PI * 6)) : 0), t];
      },
    });
  });
}
/** Striped cloth from a wall out over the street: `w` along the wall, `reach` from it. */
export function awning(f, x, y, z, w, reach, which = null) {
  const rng = seeded(x + w, y, z + reach), k = which ?? (rng() < 0.5 ? 0 : 1), cloth = awnings()[k], { p, cols, rows, id } = cloth, plain = rng() < 0.3;
  const a = dyed(DYES[Math.floor(rng() * 3)], WOOL), b = plain ? a : dyed(PAINT.linen, WOOL);
  const points = [], quads = [[], []], get = (i, j) => { const q = id(max(0, min(cols - 1, i)), max(0, min(rows - 1, j))) * 3; return v3(p[q], p[q + 1], p[q + 2]); };
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const q = get(i, j), n = v3().crossVectors(v3().subVectors(get(i, j + 1), get(i, j - 1)), v3().subVectors(get(i + 1, j), get(i - 1, j))).normalize();
    points.push([q.x, q.y, q.z, n.x, n.y, n.z, [k < 2 ? 0.2 + 1.2 * max(0, j - 8) / 3 : 0.9 * sin(PI * i / 16), 0, 0, 0]]);
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) quads[(i >> 1) % 2].push(id(i, j), id(i, j + 1), id(i + 1, j + 1), id(i + 1, j));
  f.at(x, y, z, 0, () => { f.paint(a).shell(points, quads[0], true); f.paint(b).shell(points, quads[1], true); }, 0, 0, [w, max(1.2, reach), reach]);
}

// ── Pots ──
const SHAPES = [
  [[0, 0], [0.13, 0], [0.2, 0.06], [0.29, 0.2], [0.33, 0.36], [0.31, 0.52], [0.23, 0.68], [0.14, 0.78], [0.115, 0.84], [0.12, 0.89], [0.165, 0.935], [0.17, 0.955], [0.14, 0.96], [0.1, 0.9]],
  [[0, 0], [0.18, 0], [0.27, 0.07], [0.35, 0.2], [0.36, 0.31], [0.31, 0.43], [0.22, 0.5], [0.205, 0.54], [0.24, 0.58], [0.25, 0.6], [0.215, 0.605], [0.18, 0.55]],
  [[0, 0], [0.08, 0.01], [0.15, 0.12], [0.22, 0.34], [0.25, 0.56], [0.23, 0.74], [0.15, 0.89], [0.085, 0.98], [0.075, 1.08], [0.085, 1.15], [0.115, 1.17], [0.115, 1.2], [0.08, 1.2], [0.065, 1.12]],
];
const CLAY = [[0.44, 0.225, 0.135, 0], [0.36, 0.17, 0.105, 0], [0.5, 0.33, 0.21, 0], [0.24, 0.13, 0.09, 0]];
/** A thrown jar: slipped bands, handles on the tall ones, a cloth tied over some. */
export function jar(f, x, y, z, size = 1) {
  const rng = seeded(x, y, z), k = Math.floor(rng() * 3), shape = SHAPES[k], clay = shaded(CLAY[Math.floor(rng() * 4)], 0.85 + 0.3 * rng()), slip = rng() < 0.5 ? [0.13, 0.055, 0.035, 0] : [0.55, 0.44, 0.31, 0], tip = (rng() - 0.5) * 0.06, mouth = shape.at(-4);
  f.at(x, y, z, rng() * tau, () => {
    f.paint(clay).lathe(shape, 18);
    f.paint(slip);
    const girth = (h) => { for (let i = 1; i < shape.length; i++) if (shape[i][1] >= h) { const [r0, a] = shape[i - 1], [r1, b] = shape[i]; return r0 + (r1 - r0) * (h - a) / (b - a || 1); } return 0; };
    for (const [u, w] of [[0.5, 0.012], [0.56, 0.005], [0.66, 0.008]]) { const h = u * shape.at(-2)[1]; f.lathe([[girth(h - w) + 0.0005, h - w], [girth(h) + 0.0035, h], [girth(h + w) + 0.0005, h + w]], 18); }
    f.paint(clay);
    if (k !== 1) for (const e of [-1, 1]) { const lo = shape.at(-2)[1] * 0.71, hi = shape.at(-5)[1] + 0.015, r = girth(lo), n = girth(hi); f.tube([v3(e * (r - 0.02), lo, 0), v3(e * (r + 0.055), lo + 0.06, 0), v3(e * (r + 0.03), hi - 0.01, 0), v3(e * (n - 0.005), hi, 0)], 0.016, 6); }
    if (rng() < 0.3) {
      f.paint(dyed(DYES[Math.floor(rng() * 7)])).lathe([[mouth[0] + 0.03, mouth[1] - 0.1], [mouth[0] + 0.012, mouth[1] - 0.045], [mouth[0] + 0.03, mouth[1]], [mouth[0] + 0.022, mouth[1] + 0.05], [mouth[0] * 0.5, mouth[1] + 0.075], [0, mouth[1] + 0.07]], 14);
      f.paint(PAINT.rope).lathe([[mouth[0] + 0.006, mouth[1] - 0.056], [mouth[0] + 0.026, mouth[1] - 0.045], [mouth[0] + 0.006, mouth[1] - 0.034]], 14);
    }
  }, tip, 0, size);
}

/** A trestle with a cloth over it, and baskets of spice, fruit or dates. It runs along x. */
export function stall(f, x, y, z, toward) {
  const rng = seeded(x, y, z), W = 1.9, H = 0.8, D = 0.78;
  f.at(x, y, z, 0, () => {
    f.paint(PAINT.timber);
    for (let k = 0; k < 4; k++) f.box(0, H - 0.05, (k - 1.5) * D / 4, W, 0.045, D / 4 - 0.012);
    for (const e of [-0.82, 0.82]) f.bar(v3(e, 0, -0.32), v3(e, H - 0.05, 0.16), 0.055).bar(v3(e, 0, 0.32), v3(e, H - 0.05, -0.16), 0.055).bar(v3(e, 0.3, -0.24), v3(e, 0.3, 0.24), 0.04);
    hung(f, 0, H + 0.004, toward * (D / 2 + 0.015), 0, W * 1.02, 0.5);
    for (let k = 0; k < 5; k++) {
      const r = 0.15 + 0.035 * rng(), what = rng(), h = 0.1 + 0.06 * rng();
      f.at(-0.76 + k * 0.38, H, (rng() - 0.5) * 0.2, rng() * 6, () => {
        // A coiled basket or a beaten bowl.
        f.paint(what < 0.6 ? [0.36, 0.25, 0.12, 15] : PAINT.brass).lathe([[0, 0], [r * 0.7, 0], [r * 0.95, h * 0.5], [r, h], [r + 0.014, h + 0.012], [r - 0.006, h + 0.014], [r * 0.9, h * 0.7]], 16);
        if (what < 0.62) {
          f.paint([[0.5, 0.2, 0.025, 0], [0.34, 0.05, 0.022, 0], [0.42, 0.3, 0.05, 0], [0.19, 0.12, 0.05, 0], [0.13, 0.15, 0.05, 0]][Math.floor(rng() * 5)]).lathe([[r * 0.93, h * 0.82], [r * 0.7, h + 0.045], [r * 0.35, h + 0.1], [0.012, h + 0.145], [0, h + 0.146]], 14);
        } else {
          f.paint([[0.52, 0.17, 0.02, 10], [0.4, 0.06, 0.03, 10], [0.2, 0.25, 0.05, 10]][Math.floor(rng() * 3)]);
          for (let n = 0; n < 15; n++) { const layer = n < 9 ? 0 : n < 14 ? 1 : 2, a = n * (layer ? 1.26 : 0.7), q = [0.66, 0.34, 0][layer] * r, s = 0.042; f.at(q * cos(a), h * 0.75 + layer * 0.055, q * sin(a), a, () => f.lathe([[0, -s], [s * 0.75, -s * 0.66], [s, 0], [s * 0.72, s * 0.68], [0.006, s * 0.9], [0, s * 0.86]], 8)); }
        }
      });
    }
  });
}

/** Something green in a pot: broad leaves that arch out of it. */
export function shrub(f, x, y, z, size = 1) {
  const rng = seeded(x, y, z), clay = shaded(CLAY[Math.floor(rng() * 4)], 1);
  f.paint(clay).at(x, y, z, 0, () => f.lathe([[0, 0], [0.2, 0], [0.24, 0.05], [0.3, 0.32], [0.33, 0.4], [0.36, 0.41], [0.36, 0.47], [0.31, 0.47], [0.29, 0.4], [0, 0.39]], 16), 0, 0, size);
  for (let k = 0; k < 15; k++) {
    const a = k * 2.39996, u = k / 14, long = size * (0.75 + 0.5 * rng()) * (0.75 + 0.4 * (1 - u)), rise = 1.45 - 0.95 * u, c = cos(a), s = sin(a), wide = 0.105 * size, N = 6;
    f.paint(shaded([0.07, 0.15, 0.045, 7], 0.75 + 0.7 * rng()));
    let px = 0.03 * size, py = 0.39 * size, last = null;
    for (let i = 0; i <= N; i++) {
      const t = i / N, pitch = rise - 1.9 * t ** 1.6, w = wide * sin(PI * min(1, 0.06 + 0.94 * t)) ** 0.75 * (1 - 0.25 * t) + 0.004, m = v3(x + c * px, y + py, z + s * px), lift = w * 0.35;
      const now = [v3(m.x - s * w, m.y + lift, m.z + c * w), m, v3(m.x + s * w, m.y + lift, m.z - c * w)];
      if (last) for (const j of [0, 1]) f.quad(last[j], last[j + 1], now[j + 1], now[j], null, [[t * 0.6 - 0.1, 0, 0, 0], [t * 0.6 - 0.1, 0, 0, 0], [t * 0.6, 0, 0, 0], [t * 0.6, 0, 0, 0]]);
      last = now; px += cos(pitch) * long / N; py += sin(pitch) * long / N;
    }
  }
}
