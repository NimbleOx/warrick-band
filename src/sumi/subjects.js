// The things a painter draws from knowledge rather than from the study: the
// great tree, the pines on the crags, the village, the boat, cranes, grasses.
// Each is a list of strokes in page units. No WebGL.
import { FIELD, HORIZON, lerp, mix } from "./land.js";

export const BRUSH = { line: 0, wash: 1, flat: 2, dab: 3, blade: 4, fleck: 5, tuft: 6 };
export const PASS = { ink: 0, wash: 1, body: 2, form: 3, detail: 4, light: 5 };
const TAU = Math.PI * 2;

/** A stroke through four points: [x, y] each. */
export const mark = (area, layer, pass, points, w, colour, more = {}) => ({
  area, layer, pass, p: points.flat(), w, colour, alpha: 0.92, brush: BRUSH.flat, dry: 0.3, vary: 0.1, ...more,
});
export const line = (x0, y0, x1, y1, bow = 0) => {
  const nx = -(y1 - y0) * bow, ny = (x1 - x0) * bow;
  return [[x0, y0], [lerp(x0, x1, 1 / 3) + nx * 0.9, lerp(y0, y1, 1 / 3) + ny * 0.9],
    [lerp(x0, x1, 2 / 3) + nx * 0.9, lerp(y0, y1, 2 / 3) + ny * 0.9], [x1, y1]];
};
const dot = (x, y, r, angle = 0, stretch = 1) => {
  const dx = Math.cos(angle) * r * stretch, dy = Math.sin(angle) * r * stretch;
  return [[x - dx, y - dy], [x - dx / 3, y - dy / 3], [x + dx / 3, y + dy / 3], [x + dx, y + dy]];
};
const vary = (c, rng, by) => {
  const l = (rng() - 0.5) * by, warm = (rng() - 0.5) * by * 0.6;
  return [c[0] + l + warm, c[1] + l, c[2] + l - warm];
};

// Limbs grow from the root, each thinner and more crooked than the last.
function grow(rng, x, y, angle, length, w, level, spec, limbs, tips, parent = null) {
  const steps = level === 0 ? 7 : level === 1 ? 5 : 4;
  let px = x, py = y, a = angle;
  const points = [[x, y]], limb = { points, w, level, parent, from: parent ? parent.points.length - 1 : 0, reach: 0 };
  for (let i = 0; i < steps; i++) {
    const t = (i + 1) / steps;
    a += (rng() - 0.5) * spec.crook * (1 + level * 0.35) + (spec.reach - a) * spec.pull[Math.min(level, 2)];
    const s = length / steps;
    px += Math.cos(a) * s;
    py += Math.sin(a) * s;
    points.push([px, py]);
    const thick = w * lerp(1, 0.42, t);
    const forks = level === 0 ? i >= 2 : level < spec.depth && i >= 1;
    if (forks && (rng() < spec.fork || i === steps - 1)) {
      const turn = (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.6);
      grow(rng, px, py, a + turn, length * (level === 0 ? 0.62 : 0.66) * (0.75 + rng() * 0.45), thick * 0.62, level + 1, spec, limbs, tips, limb);
    }
    if (level >= spec.depth - 1 && i >= 1) tips.push([px, py, limb, i + 1]);
  }
  tips.push([px, py, limb, steps]);
  limbs.push(limb);
}

/** The great tree on our bank, leaning over the water. `foot` is where it stands. */
export function greatTree(land, rng, foot) {
  const { palette, side, sun, light } = land;
  const pine = light === "jade" || light === "moonlit";
  const toward = side; // it leans across towards the great peak
  const spec = {
    crook: 0.42, reach: Math.PI / 2 - toward * 0.72, pull: [0.05, 0.1, 0.07], fork: 0.78, depth: 3,
  };
  const limbs = [], tips = [], out = [];
  grow(rng, foot[0], foot[1], Math.PI / 2 - toward * 0.1, 5.1, 0.33, 0, spec, limbs, tips);
  // A second, lower bough balances the lean.
  const trunk = limbs.find((limb) => limb.level === 0), fork = trunk.points[2];
  grow(rng, fork[0], fork[1], Math.PI / 2 + toward * 0.95, 2.6, 0.17, 1, { ...spec, reach: Math.PI / 2 + toward * 0.6 }, limbs, tips, { ...trunk, points: trunk.points.slice(0, 3), parent: trunk });
  for (let i = -3; i <= 3; i++) { // roots gripping the bank
    const s = i * 0.17;
    out.push(mark("tree", "near", PASS.body, line(foot[0] + s * 0.6, foot[1] + 0.42, foot[0] + s * 2.6, foot[1] - 0.22 - rng() * 0.2, 0.12 * Math.sign(s || 1)),
      0.11 - Math.abs(i) * 0.012, vary(palette.bark[i * toward > 0 ? 0 : 1], rng, 0.05), { brush: BRUSH.blade }));
  }
  const lightSide = Math.sign(sun.x - foot[0]) || 1, seen = [];
  // Where the leaves will be; a bough that would carry none is never drawn.
  for (const [x, y, limb, i] of tips) {
    if (Math.abs(x) > FIELD.x + 0.6 || y > FIELD.y + 0.8) continue;
    // Leave the sun and the open sky round it to be seen.
    if (Math.hypot(x - sun.x, y - sun.y) < sun.r + 1.25 || x * side > -1.9 || y < foot[1] + 2.7) continue;
    if (seen.some(([a, b]) => Math.hypot(a - x, (b - y) * 1.5) < 0.62)) continue;
    seen.push([x, y]);
    limb.reach = Math.max(limb.reach, i);
    for (let l = limb; l.parent; l = l.parent) l.parent.reach = Math.max(l.parent.reach, l.from);
  }
  for (const { points: grown, w, level, reach } of limbs) {
    if (!reach) continue;
    const points = grown.slice(0, reach + 1);
    const n = points.length - 1;
    const at = (t, off = 0) => {
      const f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), k = f - i;
      const [ax, ay] = points[i], [bx, by] = points[i + 1], l = Math.hypot(bx - ax, by - ay) || 1;
      const r = w * lerp(1, 0.42, t);
      return [lerp(ax, bx, k) - ((by - ay) / l) * off * r, lerp(ay, by, k) + ((bx - ax) / l) * off * r];
    };
    const spans = level === 0 ? 4 : level === 1 ? 2 : 1;
    for (let j = 0; j < spans; j++) {
      const t0 = j / spans, t1 = Math.min(1, (j + 1.12) / spans), r = w * lerp(1, 0.42, (t0 + t1) / 2);
      const run = (off) => [0, 1, 2, 3].map((k) => at(lerp(t0, t1, k / 3), off));
      out.push(mark("tree", "near", PASS.ink, run(level < 2 ? -0.9 : 0), Math.max(0.018, r * (level < 2 ? 0.2 : 0.8)), palette.ink, { brush: BRUSH.line, alpha: 0.9 }));
      if (level < 2) out.push(mark("tree", "near", PASS.ink, run(0.9), Math.max(0.016, r * 0.16), palette.ink, { brush: BRUSH.line, alpha: 0.85 }));
      out.push(mark("tree", "near", PASS.body, run(0), r * 1.04, palette.bark[0], { brush: level > 1 || (level && j === spans - 1) ? BRUSH.blade : BRUSH.flat, dry: 0.05, alpha: 0.97 }));
      if (level > 1) continue;
      // The bark: broken strokes that turn the trunk towards the light.
      const grain = level === 0 ? 26 : 9;
      for (let g = 0; g < grain; g++) {
        const off = rng() * 1.8 - 0.9, lit = 0.5 + 0.5 * off * -lightSide * (points[1][1] > points[0][1] ? 1 : -1);
        const a = lerp(t0, t1, rng() * 0.85), b = Math.min(1, a + 0.05 + rng() * 0.09);
        const tone = lit > 0.72 ? palette.bark[2] : lit > 0.4 ? palette.bark[1] : mix(palette.bark[0], palette.rockShade, 0.35);
        out.push(mark("tree", "near", lit > 0.72 ? PASS.detail : PASS.form, [0, 1, 2, 3].map((k) => at(lerp(a, b, k / 3), off * 0.86 + (rng() - 0.5) * 0.12)),
          r * (0.08 + rng() * 0.12), vary(tone, rng, 0.09), { dry: 0.75, alpha: 0.85 }));
      }
    }
  }
  // Foliage in clouds round the tips: dark behind, colour over it, and the
  // last touches where the light catches.
  const bright = (x, y, cx, cy) => ((x - cx) * lightSide * 0.55 + (y - cy) * 1.1);
  for (const [x, y] of seen) {
    const R = (pine ? 0.74 : 0.78) * (0.72 + rng() * 0.62), flat = pine ? 0.34 : 0.58, cy = y + 0.05;
    // Each cloud of leaves is round: it has a lit crown and a shaded belly.
    const leaf = (pass, tone, count, size, lo, hi, more = {}) => {
      for (let i = 0, tries = 0; i < count && tries < count * 5; tries++) {
        const a = rng() * TAU, d = Math.sqrt(rng()) * (1 + (rng() < 0.16 ? 0.35 : 0));
        const lx = x + Math.cos(a) * d * R, ly = cy + Math.sin(a) * d * R * flat, b = bright(Math.cos(a) * d, Math.sin(a) * d, 0, 0);
        if (b < lo || b > hi) continue;
        i++;
        const dir = pine ? Math.PI / 2 + Math.cos(a) * -0.7 * d + (rng() - 0.5) * 0.7 : a + (rng() - 0.5) * 1.6;
        const s = size * (0.65 + rng() * 0.7);
        out.push(mark("leaves", "near", pass, dot(lx, ly, s, dir, pine ? 1.5 : 0.72), s * (pine ? 0.9 : 0.66),
          vary(tone, rng, 0.09), { brush: pine ? BRUSH.tuft : BRUSH.dab, dry: 0.12, alpha: 0.95, vary: 0.16, ...more }));
      }
    };
    const [dark, mid, high] = palette.leaf, deep = mix(dark, palette.ink, 0.3);
    leaf(PASS.wash, mix(mid, dark, 0.3), 2, R * 0.55, -9, 9, { brush: BRUSH.wash, alpha: 0.38 });
    leaf(PASS.body, deep, 16, 0.15, -9, 0.45);
    leaf(PASS.body, dark, 14, 0.13, -0.6, 9);
    leaf(PASS.form, mix(dark, mid, 0.5), 30, 0.1, -0.35, 9);
    leaf(PASS.detail, mid, 42, 0.075, -0.05, 9);
    leaf(PASS.detail, mix(dark, mid, 0.3), 16, 0.07, -9, -0.1);
    leaf(PASS.detail, mix(mid, high, 0.45), 22, 0.062, 0.3, 9);
    leaf(PASS.light, mix(mid, high, pine ? 0.5 : 0.8), 20, 0.05, 0.5, 9);
  }
  return { strokes: out, crown: seen };
}

/** A small tree seen across the lake: pine on the crags, broadleaf on the shore. */
export function smallTree(land, rng, x, y, h, layer, haze) {
  const { palette } = land, out = [];
  const air = (c) => mix(c, palette.mist, haze);
  const lean = (rng() - 0.5) * 0.35, tx = x + lean * h, ty = y + h;
  out.push(mark("grove", layer, PASS.form, line(x, y - h * 0.08, tx, ty, (rng() - 0.5) * 0.12), Math.max(0.012, h * 0.035), air(palette.bark[0]), { brush: BRUSH.blade, alpha: 0.95 }));
  const pine = layer === "peaks" || rng() < 0.45;
  const dark = air(pine ? mix(palette.greenShade, palette.ink, 0.45) : palette.leaf[0]);
  const mid = air(pine ? palette.greenShade : palette.leaf[1]), high = air(pine ? palette.greenLit : palette.leaf[2]);
  if (pine) {
    const tiers = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < tiers; i++) {
      const t = 0.38 + 0.62 * (i / (tiers - 1)), r = h * lerp(0.42, 0.12, (t - 0.38) / 0.62) * (0.75 + rng() * 0.5);
      const cx = lerp(x, tx, t) + (rng() - 0.5) * r * 0.9, cy = lerp(y, ty, t);
      out.push(mark("grove", layer, PASS.form, line(cx - r, cy - r * 0.12, cx + r, cy - r * 0.1, 0.16), h * 0.075, vary(dark, rng, 0.04), { brush: BRUSH.dab, dry: 0.5 }));
      out.push(mark("grove", layer, PASS.detail, line(cx - r * 0.7, cy + h * 0.035, cx + r * 0.6, cy + h * 0.045, 0.18), h * 0.04, vary(mid, rng, 0.06), { brush: BRUSH.dab, dry: 0.6 }));
      if (rng() < 0.6) out.push(mark("grove", layer, PASS.light, line(cx - r * 0.3, cy + h * 0.06, cx + r * 0.4, cy + h * 0.065, 0.15), h * 0.02, high, { brush: BRUSH.dab, dry: 0.5, alpha: 0.8 }));
    }
  } else {
    for (const [pass, tone, n, s, up] of [[PASS.form, dark, 6, 0.2, 0], [PASS.detail, mid, 9, 0.12, 0.08], [PASS.light, high, 5, 0.08, 0.18]]) {
      for (let i = 0; i < n; i++) {
        const a = rng() * TAU, d = Math.sqrt(rng()) * h * 0.34;
        out.push(mark("grove", layer, pass, dot(tx + Math.cos(a) * d, y + h * (0.72 + up) + Math.sin(a) * d * 0.9, h * s * 0.6, rng() * TAU, 1.1), h * s * 0.6, vary(tone, rng, 0.08), { brush: BRUSH.dab, dry: 0.3 }));
      }
    }
  }
  return out;
}

function roof(out, palette, rng, layer, x, y, w, h, colour, haze) {
  const air = (c) => mix(c, palette.mist, haze);
  const eave = w * 0.62, ridge = w * 0.3;
  // Tiles run down from the ridge; the corners kick up.
  const n = Math.max(7, Math.round(w / 0.045));
  for (let i = 0; i <= n; i++) {
    const t = (i / n) * 2 - 1, kick = Math.abs(t) ** 3 * h * 0.28;
    out.push(mark("village", layer, PASS.form, [[x + t * ridge, y + h], [x + t * lerp(ridge, eave, 0.3), y + h * 0.58], [x + t * lerp(ridge, eave, 0.66), y + h * 0.24 + kick * 0.4], [x + t * eave, y + kick]],
      (w / n) * 0.75, vary(air(mix(colour, palette.ink, 0.28 + 0.25 * (t * 0.5 + 0.5))), rng, 0.06), { dry: 0.15, alpha: 0.98 }));
    if (i % 2 === 0) out.push(mark("village", layer, PASS.detail, [[x + t * ridge, y + h], [x + t * lerp(ridge, eave, 0.3), y + h * 0.58], [x + t * lerp(ridge, eave, 0.66), y + h * 0.24 + kick * 0.4], [x + t * eave, y + kick]],
      (w / n) * 0.22, vary(air(mix(colour, palette.sun, 0.3)), rng, 0.05), { brush: BRUSH.line, alpha: 0.75 }));
  }
  const curve = [[x - eave * 1.04, y + h * 0.3], [x - eave * 0.4, y - h * 0.02], [x + eave * 0.4, y - h * 0.02], [x + eave * 1.04, y + h * 0.3]];
  out.push(mark("village", layer, PASS.detail, curve, Math.max(0.011, h * 0.075), air(palette.ink), { brush: BRUSH.line, alpha: 0.95 }));
  out.push(mark("village", layer, PASS.detail, line(x - ridge * 1.12, y + h * 1.04, x + ridge * 1.12, y + h * 1.04, -0.05), Math.max(0.012, h * 0.085), air(palette.ink), { brush: BRUSH.line, alpha: 0.95 }));
}

function house(land, rng, x, y, w, layer, haze, floors = 1) {
  const { palette } = land, out = [];
  const air = (c) => mix(c, palette.mist, haze);
  const plaster = mix(palette.cloudLit, palette.earth, 0.14), timber = mix(palette.leaf[0], palette.earth, 0.35);
  out.push(mark("village", layer, PASS.form, line(x - w * 0.56, y - 0.015, x + w * 0.56, y - 0.015), w * 0.07, air(mix(palette.earth, palette.ink, 0.4)), { alpha: 0.95 }));
  let base = y, width = w;
  for (let f = 0; f < floors; f++) {
    const wall = width * (floors > 1 ? 0.34 : 0.46), tall = width * (floors > 1 ? 0.3 : 0.42), n = 7;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      out.push(mark("village", layer, PASS.form, line(x - wall + 2 * wall * t, base, x - wall + 2 * wall * t, base + tall), (wall / n) * 1.3,
        vary(air(mix(plaster, palette.rockShade, 0.1 + 0.34 * t)), rng, 0.04), { dry: 0.05, alpha: 0.98 }));
    }
    const bays = floors > 1 ? 3 : 4;
    for (let i = 0; i <= bays; i++) {
      const cx = x - wall + (2 * wall * i) / bays;
      out.push(mark("village", layer, PASS.detail, line(cx, base, cx, base + tall), Math.max(0.009, width * 0.018), air(timber), { brush: BRUSH.line, alpha: 0.95 }));
      if (i < bays) out.push(mark("lamps", layer, PASS.light, line(cx + wall / bays - wall * 0.12, base + tall * 0.42, cx + wall / bays + wall * 0.12, base + tall * 0.42), tall * 0.2,
        mix(palette.lamp, palette.sun, rng() * 0.35), { brush: BRUSH.fleck, alpha: 0.95 }));
    }
    roof(out, palette, rng, layer, x, base + tall * 0.94, width, width * (floors > 1 ? 0.24 : 0.36), f % 2 ? palette.rockMid : mix(palette.rockShade, palette.earth, 0.25), haze);
    base += tall * 0.94 + width * (floors > 1 ? 0.2 : 0.3);
    width *= 0.86;
  }
  if (floors > 1) {
    out.push(mark("village", layer, PASS.detail, line(x, base - w * 0.05, x, base + w * 0.34), w * 0.022, air(palette.ink), { brush: BRUSH.blade }));
    out.push(mark("lamps", layer, PASS.light, dot(x, base + w * 0.16, w * 0.03), w * 0.035, palette.gold, { brush: BRUSH.fleck }));
  }
  return out;
}

/** Houses along the water and a pagoda above them. `ground(x)` gives the shore's crest and waterline. */
export function village(land, rng, ground) {
  const { side } = land, out = [], keep = [];
  const sites = [[2.55, 0.62, 1, 0.22], [3.25, 0.78, 1, 0.16], [4.05, 0.7, 1, 0.14], [4.75, 0.86, 1, 0.1], [5.55, 0.66, 1, 0.12], [3.7, 0.5, 1, 0.55], [4.9, 0.56, 1, 0.6]];
  const placed = sites.map(([sx, w, floors, up]) => {
    const x = side * (sx + (rng() - 0.5) * 0.2), g = ground(x);
    return g && { x, y: lerp(g.water, g.crest, up) + 0.03, w: w * (0.88 + rng() * 0.2), floors };
  }).filter(Boolean);
  const px = side * 6.15, g = ground(px);
  if (g) placed.push({ x: px, y: lerp(g.water, g.crest, 0.72), w: 0.86, floors: 5 });
  placed.sort((a, b) => b.y - a.y);
  for (const { x, y, w, floors } of placed) {
    out.push(...house(land, rng, x, y, w, "shore", 0.06, floors));
    keep.push({ x, y: y + w * (floors > 1 ? 1.1 : 0.36), rx: w * 0.62, ry: w * (floors > 1 ? 1.25 : 0.5) });
  }
  return { strokes: out, keep };
}

export function boat(land, rng) {
  const { palette, side } = land, out = [];
  const x = -side * 0.55, y = -3.72, s = 1.05;
  const at = (ax, ay) => [x + side * ax * s, y + ay * s];
  const put = (area, layer, pass, pts, w, colour, more) => out.push(mark(area, layer, pass, pts.map(([a, b]) => at(a, b)), w * s, colour, more));
  const wood = mix(palette.earth, palette.ink, 0.45);
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    put("boat", "shore", PASS.form, [[-0.78 + t * 0.06, 0.2 - t * 0.12], [-0.3, 0.02 - t * 0.12], [0.35, 0.02 - t * 0.12], [0.86 - t * 0.1, 0.24 - t * 0.15]], 0.045, vary(mix(wood, palette.earth, (1 - t) * 0.45), rng, 0.05), { dry: 0.1, alpha: 0.98 });
  }
  put("boat", "shore", PASS.detail, [[-0.8, 0.23], [-0.3, 0.06], [0.35, 0.06], [0.9, 0.28]], 0.016, palette.ink, { brush: BRUSH.line });
  // A mat roof, a lantern, and one person with a pole.
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    put("boat", "shore", PASS.form, [[-0.36 + t * 0.44, 0.08], [-0.36 + t * 0.44, 0.24], [-0.32 + t * 0.44, 0.34], [-0.28 + t * 0.44, 0.38 - Math.abs(t - 0.5) * 0.02]], 0.04, vary(mix(palette.earth, palette.low, 0.25 + 0.3 * (1 - t)), rng, 0.09), { dry: 0.2, alpha: 0.98 });
  }
  put("boat", "shore", PASS.detail, [[-0.4, 0.34], [-0.2, 0.41], [0.02, 0.41], [0.22, 0.35]], 0.014, palette.ink, { brush: BRUSH.line });
  const robe = mix(palette.leaf[1], palette.rockShade, 0.25);
  put("boat", "shore", PASS.form, [[0.53, 0.56], [0.52, 0.42], [0.51, 0.26], [0.5, 0.1]], 0.085, robe, { brush: BRUSH.dab, dry: 0 });
  put("boat", "shore", PASS.detail, [[0.41, 0.6], [0.48, 0.67], [0.56, 0.67], [0.64, 0.6]], 0.036, mix(palette.earth, palette.low, 0.4), { brush: BRUSH.dab });
  put("boat", "shore", PASS.detail, [[0.3, 0.98], [0.5, 0.52], [0.68, 0.1], [0.86, -0.3]], 0.011, palette.ink, { brush: BRUSH.line });
  put("lamps", "shore", PASS.light, [[0.86, 0.36], [0.87, 0.37], [0.88, 0.38], [0.89, 0.39]], 0.04, palette.lamp, { brush: BRUSH.fleck });
  for (let i = 0; i < 9; i++) {
    const ry = -0.08 - i * 0.055, half = 0.72 - i * 0.05 + rng() * 0.1, sx = (rng() - 0.5) * 0.1;
    put("lake", "lake", i % 3 === 2 ? PASS.light : PASS.detail, [[-half + sx, ry], [-half / 3 + sx, ry - 0.01], [half / 3 + sx, ry], [half + sx, ry]], 0.014, i % 3 === 2 ? palette.lamp : mix(palette.deep, palette.ink, 0.45), { dry: 0.6, alpha: 0.7 });
  }
  return { strokes: out, keep: [{ x, y: y + 0.25, rx: 1, ry: 0.5 }] };
}

/** Cranes crossing the sky in a loose line. */
export function cranes(land, rng) {
  const { palette, side } = land, out = [];
  const n = 11;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), near = lerp(1, 0.5, t);
    const x = side * (-3.7 + t * 4.9 + (rng() - 0.5) * 0.4), y = 0.75 + Math.sin(t * 2.5 + 0.3) * 0.75 + (rng() - 0.5) * 0.34 + t * 0.35;
    const s = 0.34 * near, beat = 0.25 + rng() * 0.75, d = side;
    const white = mix(palette.cloudLit, palette.sun, 0.5), dark = palette.ink;
    const wing = (dir, tone, w, len, pass) => out.push(mark("birds", "shore", pass, [[x, y], [x + dir * s * 0.45 * len, y + s * (0.5 * beat)], [x + dir * s * 0.9 * len, y + s * 0.42 * beat], [x + dir * s * 1.3 * len, y + s * (0.42 * beat - 0.28)]], w * near, tone, { brush: BRUSH.blade, alpha: 0.98, dry: 0 }));
    wing(-1, white, 0.046, 1, PASS.detail);
    wing(1, white, 0.046, 0.92, PASS.detail);
    for (const dir of [-1, 1]) out.push(mark("birds", "shore", PASS.light, [[x + dir * s * 0.85, y + s * 0.4 * beat], [x + dir * s, y + s * 0.34 * beat], [x + dir * s * 1.15, y + s * (0.38 * beat - 0.12)], [x + dir * s * 1.32, y + s * (0.4 * beat - 0.3)]], 0.026 * near, dark, { brush: BRUSH.blade, alpha: 0.9 }));
    out.push(mark("birds", "shore", PASS.detail, line(x - d * s * 0.42, y - s * 0.04, x + d * s * 0.7, y + s * 0.05, 0.05), 0.026 * near, white, { brush: BRUSH.blade, alpha: 0.98 }));
    out.push(mark("birds", "shore", PASS.light, line(x - d * s * 0.36, y - s * 0.05, x - d * s * 0.85, y - s * 0.1), 0.009 * near, dark, { brush: BRUSH.line }));
  }
  return out;
}

/** Grasses, reeds and flowers along our bank. `edge(x)` is the top of the bank there. */
export function grasses(land, rng, edge) {
  const { palette, side, light } = land, out = [];
  const clumps = 64;
  for (let c = 0; c < clumps; c++) {
    const x = (rng() * 2 - 1) * FIELD.x, top = edge(x);
    if (top == null) continue;
    const y = lerp(top, -FIELD.y, rng() ** 1.6 * 0.95), near = lerp(0.5, 1.25, Math.min(1, (HORIZON - 1 - y) / 4));
    const blades = 5 + Math.floor(rng() * 7), wind = side * (0.1 + rng() * 0.22);
    for (let i = 0; i < blades; i++) {
      const h = (0.34 + rng() * 0.62) * near, bx = x + (rng() - 0.5) * 0.4 * near, lean = wind + (rng() - 0.5) * 0.55;
      const lit = rng(), tone = lit > 0.75 ? palette.greenLit : lit > 0.4 ? mix(palette.greenShade, palette.greenLit, 0.4) : mix(palette.greenShade, palette.ink, 0.4);
      out.push(mark("grass", "near", lit > 0.75 ? PASS.light : lit > 0.4 ? PASS.detail : PASS.form, [[bx, y], [bx + lean * h * 0.12, y + h * 0.38], [bx + lean * h * 0.42, y + h * 0.74], [bx + lean * h, y + h]], 0.022 * near, vary(tone, rng, 0.08), { brush: BRUSH.blade, dry: 0.1, alpha: 0.95 }));
    }
    if (rng() < 0.5) {
      for (let i = 0; i < 5; i++) {
        const tone = light === "moonlit" ? palette.cloudLit : rng() < 0.6 ? palette.leaf[2] : palette.leaf[1];
        out.push(mark("flowers", "near", PASS.light, dot(x + (rng() - 0.5) * 0.7 * near, y + (0.3 + rng() * 0.6) * near, 0.03 * near, rng() * TAU), 0.034 * near, vary(tone, rng, 0.08), { brush: BRUSH.dab, dry: 0 }));
      }
    }
  }
  return out;
}
