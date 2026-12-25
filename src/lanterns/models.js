// The props that repeat: festival-goers, trees, boats, stalls and lamp posts.
// Each is a function that models one, in metres, standing at the origin and
// facing +x, at a level of detail: 0 for close up, 1 for across the river,
// 2 for the far end of the quay and for reflections. props.js scatters them.
import { CANVAS, CLOTH, GLOW, HAIR, LEAF, PAPER, SKIN, STONE, WOOD, mould } from "./mould.js";
import { mix, smooth } from "./plan.js";

const TAU = Math.PI * 2;
function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// ── People ─────────────────────────────────────────────────────
// Cloth seeds name the garment, so each person's own seed can colour it:
// 0 robe, 0.25 sash, 0.5 collar and lining, 0.75 straw.
const BODY = [ // height, half-width across the shoulders, half-depth
  [0.05, 0.215, 0.2], [0.3, 0.2, 0.185], [0.6, 0.185, 0.165], [0.86, 0.175, 0.145], [1, 0.155, 0.12], [1.1, 0.15, 0.115],
  [1.22, 0.175, 0.125], [1.33, 0.195, 0.115], [1.4, 0.165, 0.095], [1.44, 0.09, 0.07], [1.47, 0.056, 0.056], [1.52, 0.054, 0.056],
];
export const POSES = ["stand", "raise", "carry", "gaze", "hat"];

export function person(pose, detail) {
  const m = mould();
  const sides = [20, 9, 6][detail];
  const rings = detail === 2 ? BODY.filter((r, i) => [0, 3, 5, 7, 9, 11].includes(i)) : BODY;
  const lean = pose === "raise" ? -0.06 : pose === "gaze" ? -0.05 : 0.02;
  const bend = (y) => lean * smooth(y / 1.5) * 1.4;
  // The robe, folded at the hem and gathered at the sash.
  m.ink(CLOTH, 0, 0);
  m.sheet(sides, rings.length - 1, (u, v) => {
    const [y, w, d] = rings[Math.round(v * (rings.length - 1))];
    const a = u * TAU;
    const fold = detail ? 0 : (1 - smooth(y / 1.05)) * (0.02 * Math.cos(a * 7 + 0.6) + 0.013 * Math.cos(a * 11 + 2.2)) + 0.004 * Math.cos(a * 9 + y * 9);
    const step = 0.05 * (1 - smooth(y / 0.8)) * Math.cos(a) * Math.sin(a * 2);
    return [Math.cos(a) * (d + fold) + bend(y) + step * 0.4, y, Math.sin(a) * (w + fold)];
  }, { round: true, uv: (u, v, p) => [u * 1.2, p[1]], open: (u, v, p) => 0.45 + 0.55 * smooth(p[1] / 0.7) });
  if (detail < 2) {
    m.ink(CLOTH, 0.25, 0);
    m.lathe([[0.158, 0.98], [0.168, 1.0], [0.166, 1.1], [0.156, 1.13]], sides, { x: bend(1.05), wide: 0.8, deep: 1.01 });
  }
  if (!detail) {
    // The bow at the back, the crossed collar, the feet.
    m.block(bend(1.05) - 0.155, 0.97, 0, 0.07, 0.17, 0.2, 0.02);
    m.ink(CLOTH, 0.5, 0);
    for (const s of [-1, 1]) {
      m.tube([[0.03 + bend(1.44), 1.47, s * 0.062], [0.085 + bend(1.38), 1.38, s * 0.052], [0.112 + bend(1.2), 1.2, -s * 0.012], [0.112 + bend(1.12), 1.12, -s * 0.03]], 0.014, 5);
      m.ink(WOOD, 0.3, 0).block(0.05, 0, s * 0.085, 0.24, 0.05, 0.09, 0.012).ink(CLOTH, 0.5, 0);
    }
  }
  // Arms: shoulder, elbow, wrist, by pose; then the hanging sleeve and hand.
  const arms = {
    stand: [[[0.07, 1.12, 0.21], [0.2, 1.04, 0.06]], [[0.07, 1.12, -0.21], [0.2, 1.05, -0.06]]],
    raise: [[[0.24, 1.47, 0.2], [0.33, 1.72, 0.1]], [[0.24, 1.47, -0.2], [0.33, 1.72, -0.1]]],
    carry: [[[0.16, 1.14, 0.22], [0.38, 1.17, 0.12]], [[0.0, 1.1, -0.23], [0.07, 0.86, -0.21]]],
    gaze: [[[-0.05, 1.12, 0.22], [-0.16, 0.98, 0.06]], [[0.2, 1.3, -0.2], [0.17, 1.52, -0.09]]],
    hat: [[[0.02, 1.1, 0.23], [0.08, 0.86, 0.2]], [[0.04, 1.1, -0.23], [0.12, 0.88, -0.2]]],
  }[pose];
  arms.forEach(([elbow, hand], i) => {
    const s = i ? -1 : 1;
    const shoulder = [bend(1.36), 1.355, s * 0.165];
    const path = detail ? [shoulder, elbow, hand] : [shoulder, shoulder.map((v, k) => mix(v, elbow[k], 0.55)), elbow, elbow.map((v, k) => mix(v, hand[k], 0.5)), elbow.map((v, k) => mix(v, hand[k], 0.86))];
    m.ink(CLOTH, 0, 0, 0, 0.92).tube(path, (t) => 0.058 + 0.03 * t * t, [8, 5, 3][detail]);
    if (detail < 2) {
      // The sleeve's drop below the forearm.
      m.sheet(detail ? 1 : 5, detail ? 1 : 4, (u, v) => {
        const along = elbow.map((p, k) => mix(p, hand[k], u * 0.9));
        const drop = v * (0.2 + 0.1 * u) * (1 - 0.35 * (1 - u));
        return [along[0] + 0.012 * Math.sin(u * 9 + v * 3), along[1] - drop, along[2] + s * 0.02 * Math.sin(u * 6)];
      }, { uv: (u, v) => [u * 0.4, 1.1 - v * 0.3] });
      m.ink(SKIN, 0, 0).lathe([[0, -0.05], [0.032, -0.02], [0.034, 0.02], [0, 0.055]], detail ? 4 : 7, { x: hand[0], y: hand[1], z: hand[2], deep: 0.7 });
    }
  });
  // Head and hair, tipped back when looking up.
  const tip = pose === "raise" || pose === "gaze" ? 0.42 : 0.05;
  const hx = bend(1.6) + 0.012, hy = 1.605;
  const nod = (x, y, z) => [hx + x * Math.cos(tip) - y * Math.sin(tip), hy + x * Math.sin(tip) + y * Math.cos(tip), z];
  const skull = (rx, ry, rz, from, to, nu, nv, front) => m.sheet(nu, nv, (u, v) => {
    const a = u * TAU, lat = mix(from, to, v);
    const c = Math.cos(lat), x = c * Math.cos(a);
    // Jaw and brow: the front narrows toward the chin.
    const jaw = front && lat < 0 ? 1 - 0.28 * Math.sin(-lat) : 1;
    return nod(x * rx * (x > 0 ? jaw * 1.03 : 1), Math.sin(lat) * ry, c * Math.sin(a) * rz * jaw);
  }, { round: true });
  const nu = [14, 7, 5][detail], nv = [10, 5, 3][detail];
  m.ink(SKIN, 0, 0);
  skull(0.098, 0.122, 0.082, -1.55, 1.5, nu, nv, true);
  if (!detail) m.tube([nod(0.092, 0.025, 0), nod(0.118, -0.018, 0), nod(0.096, -0.03, 0)], (t) => 0.007 + 0.006 * t, 5);
  if (!detail) {
    // Lowered eyes, brows and a mouth: enough of a face to be somebody.
    const across = (y, z0, z1, x0, x1, sag, r) => m.tube([0, 0.5, 1].map((t) => nod(mix(x0, x1, t), y - sag * Math.sin(t * Math.PI), mix(z0, z1, t))), r, 4);
    m.ink(HAIR, 0, 0);
    for (const s of [-1, 1]) {
      across(0.02, s * 0.018, s * 0.05, 0.095, 0.08, 0.006, 0.0042);
      across(0.046, s * 0.016, s * 0.054, 0.093, 0.076, -0.005, 0.003);
    }
    m.ink(SKIN, 0, 0, 0, 0.42);
    across(-0.056, -0.018, 0.018, 0.083, 0.083, 0.003, 0.0055);
  }
  if (pose === "hat") {
    m.ink(CLOTH, 0.75, 0);
    m.lathe([[0.3, 1.63], [0.305, 1.645], [0.2, 1.72], [0.09, 1.785], [0, 1.81]], [22, 10, 6][detail], { x: hx });
    if (!detail) m.lathe([[0.3, 1.63], [0.1, 1.7], [0, 1.72]], 14, { x: hx, open: () => 0.3 });
  } else {
    m.ink(HAIR, 0, 0);
    m.sheet(nu, Math.max(3, nv - 2), (u, v) => {
      const a = u * TAU;
      // The hairline runs high over the brow and low at the nape.
      const low = mix(0.62, -0.75, smooth((1 - Math.cos(a)) / 1.5));
      const lat = mix(low, 1.57, v), c = Math.cos(lat);
      return nod(c * Math.cos(a) * 0.107 - 0.006, Math.sin(lat) * 0.131, c * Math.sin(a) * 0.092);
    }, { round: true, uv: (u, v) => [u * 3, v] });
    if (detail < 2) {
      const at = nod(-0.085, 0.075, 0);
      m.lathe([[0, -0.05], [0.04, -0.03], [0.05, 0], [0.04, 0.032], [0, 0.05]], detail ? 5 : 10, { x: at[0], y: at[1], z: at[2] });
    }
    if (!detail) {
      const pin = nod(-0.085, 0.09, 0);
      m.ink(CLOTH, 0.25, 0).tube([[pin[0], pin[1], -0.1], [pin[0], pin[1] + 0.01, 0.1]], 0.005, 4);
    }
  }
  return m;
}

// ── Trees ──────────────────────────────────────────────────────
// Leaves are small bent diamonds, shaded as if they lay on the surface of
// the crown, which keeps the whole mass soft instead of glittering.
function leaf(m, at, along, side, size, outward, open) {
  const p = (a, b, c = 0) => at.map((v, i) => v + along[i] * a * size + side[i] * b * size + outward[i] * c * size);
  const tip = p(1, 0, -0.12), left = p(0.42, -0.27), stem = p(0, 0), right = p(0.42, 0.27);
  m.sheet(1, 1, (u, v) => (u ? (v ? tip : right) : v ? left : stem), { facing: () => outward, open: () => open });
}
const turnOf = (rng) => {
  const z = rng() * 2 - 1, a = rng() * TAU, r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), z, r * Math.sin(a)];
};

export function tree(kind, detail) {
  const m = mould();
  const rng = dice(kind === "willow" ? 811 : 4243);
  const bark = [8, 5, 4][detail];
  m.ink(WOOD, 0.12, 0);
  const trunkTop = kind === "willow" ? 2.9 : 2.5;
  const sway = [0.35 * (rng() - 0.3), 0.3 * (rng() - 0.5)];
  const trunk = Array.from({ length: detail ? 4 : 7 }, (unused, i, n = detail ? 3 : 6) => {
    const t = i / n;
    return [sway[0] * Math.sin(t * 2.4), t * trunkTop, sway[1] * Math.sin(t * 3)];
  });
  m.tube(trunk, (t) => 0.24 - 0.09 * t + 0.13 * (1 - t) ** 6, detail ? bark : 10, { open: () => 0.8 });
  const crown = kind === "willow" ? [0, 4.9, 0] : [0, 4.6, 0];
  const limbs = [];
  const count = kind === "willow" ? 9 : 8;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + rng() * 0.5;
    const reach = mix(1.1, 2.1, rng()), height = mix(4.1, 5.9, rng());
    const from = trunk[trunk.length - 1 - (i % 2)];
    const end = [Math.cos(a) * reach, height, Math.sin(a) * reach];
    const middle = [mix(from[0], end[0], 0.45), mix(from[1], end[1], 0.62), mix(from[2], end[2], 0.45)];
    m.tube([from, middle, end], (t) => 0.1 - 0.075 * t, bark, { open: () => 0.7 });
    limbs.push(end);
    if (!detail) for (let k = 0; k < 3; k++) {
      const twig = end.map((v, q) => v + (rng() - (q === 1 ? 0.2 : 0.5)) * 1.7);
      m.tube([middle.map((v, q) => mix(v, end[q], 0.5)), twig], (t) => 0.034 - 0.024 * t, 3);
      limbs.push(twig);
    }
  }
  if (kind === "willow") {
    // Long fronds that spill from the crown almost to the ground.
    const fronds = [150, 62, 26][detail], leaves = [13, 8, 4][detail], size = [0.34, 0.6, 1.2][detail];
    m.ink(LEAF, 0.1, 0);
    for (let f = 0; f < fronds; f++) {
      const a = rng() * TAU, out = Math.sqrt(rng()) * 2.5;
      const top = 5 + 1.35 * Math.sqrt(Math.max(0, 1 - (out / 2.75) ** 2)) + rng() * 0.3;
      const fall = mix(1.2, 3.7, rng()) * (0.5 + 0.5 * out / 2.5);
      const outward = [Math.cos(a), 0.45, Math.sin(a)];
      for (let k = 0; k < leaves; k++) {
        const t = (k + rng() * 0.6) / leaves;
        const spread = out + 0.75 * Math.sin(Math.min(1, t * 1.8) * 1.57);
        const at = [Math.cos(a) * spread + (rng() - 0.5) * 0.12, top - fall * t * t * 0.35 - fall * t * 0.65, Math.sin(a) * spread + (rng() - 0.5) * 0.12];
        const swing = (rng() - 0.5) * 1.1;
        leaf(m, at, [Math.cos(a) * 0.18 + swing * 0.3, -1, Math.sin(a) * 0.18 + swing * 0.3], [Math.cos(a + 1.57 + swing), 0, Math.sin(a + 1.57 + swing)],
          size * mix(0.75, 1.2, rng()), outward, 0.42 + 0.58 * smooth(out / 2.3) * mix(1, 0.75, t));
      }
    }
  } else {
    // Clumps of leaf round the twig ends.
    const total = [1700, 420, 110][detail], size = [0.27, 0.52, 1.05][detail];
    m.ink(LEAF, kind === "blossom" ? 0.9 : 0.5, 0);
    const clumps = limbs.map((c) => ({ c, r: mix(0.75, 1.25, rng()) }));
    for (let i = 0; i < total; i++) {
      const { c, r } = clumps[Math.floor(rng() * clumps.length)];
      const d = turnOf(rng), q = r * (0.45 + 0.55 * Math.cbrt(rng()));
      const at = [c[0] + d[0] * q, c[1] + d[1] * q * 0.68, c[2] + d[2] * q];
      const from = [at[0] - crown[0], at[1] - crown[1] + 0.6, at[2] - crown[2]];
      const l = Math.hypot(...from) || 1;
      const outward = from.map((v, k) => v / l * 0.65 + d[k] * 0.35);
      const along = turnOf(rng);
      along[1] = along[1] * 0.5 - 0.35;
      const side = turnOf(rng);
      leaf(m, at, along, side, size * mix(0.7, 1.25, rng()), outward, 0.3 + 0.7 * smooth(l / 2.6) * (0.6 + 0.4 * smooth((at[1] - 3.2) / 2.5)));
    }
  }
  return m;
}

// ── On the quay ────────────────────────────────────────────────
// A turned post with a bracket over the water; its lantern is one of the
// lamps. The bracket points along +x.
export function post(detail) {
  const m = mould();
  const sides = [12, 7, 4][detail];
  m.ink(STONE, 0.6, 0);
  if (detail < 2) m.block(0, 0, 0, 0.46, 0.2, 0.46, detail ? 0 : 0.03).block(0, 0.2, 0, 0.34, 0.16, 0.34, detail ? 0 : 0.03);
  m.ink(WOOD, 0.35, 0);
  if (detail) m.lathe([[0.095, 0], [0.07, 4.55], [0, 4.6]], sides);
  else {
    m.lathe([[0.11, 0.34], [0.125, 0.4], [0.125, 0.52], [0.085, 0.6], [0.075, 2.4], [0.1, 2.45], [0.1, 2.52], [0.072, 2.58],
      [0.062, 4.4], [0.09, 4.46], [0.09, 4.56], [0.05, 4.62], [0.055, 4.7], [0, 4.78]], sides);
    m.tube([[0.03, 3.85, 0], [0.25, 4.05, 0], [0.42, 4.36, 0]], 0.02, 5);
    // A small roof over the lantern.
    m.ink(WOOD, 0.2, 0).lathe([[0.3, 4.5], [0.31, 4.53], [0.16, 4.64], [0.03, 4.74], [0, 4.75]], 4, { x: 0.7 });
  }
  m.ink(WOOD, 0.35, 0).tube([[0, 4.36, 0], [0.4, 4.42, 0], [0.78, 4.47, 0]], 0.032, detail ? 3 : 6);
  return m;
}

export function bollard(detail) {
  const m = mould();
  m.ink(STONE, 0.85, 0);
  m.lathe([[0.2, 0], [0.19, 0.08], [0.15, 0.14], [0.14, 0.5], [0.19, 0.57], [0.2, 0.66], [0.13, 0.75], [0, 0.78]], [14, 7, 5][detail]);
  // Two turns of rope.
  if (!detail) {
    m.ink(WOOD, 0.95, 0);
    m.tube(Array.from({ length: 34 }, (unused, i) => [Math.cos(i * 0.4) * 0.165, 0.2 + i * 0.0055, Math.sin(i * 0.4) * 0.165]), 0.02, 5);
  }
  return m;
}

// A festival stall: a counter of lit goods under a sagging striped canopy.
// It opens toward +x.
export function stall(detail) {
  const m = mould();
  const W = 2.7;
  m.ink(WOOD, 0.45, 0);
  const cut = detail ? 0 : 0.015;
  for (const s of [-1, 1]) {
    m.block(0.75, 0, s * W / 2, 0.09, 2.15, 0.09, cut);
    m.block(-0.75, 0, s * W / 2, 0.09, 2.6, 0.09, cut);
  }
  m.block(0.55, 0, 0, 0.5, 0.86, W, cut).block(0.55, 0.86, 0, 0.62, 0.05, W + 0.12, cut);
  if (detail < 2) m.block(-0.72, 0.9, 0, 0.3, 0.04, W, 0).block(-0.72, 1.45, 0, 0.3, 0.04, W, 0);
  // The canopy sags between its poles and hangs in scallops at the front.
  const nu = [18, 6, 2][detail], nv = [7, 3, 1][detail];
  m.ink(CANVAS, 0, 0, 0.3);
  const top = (u, v) => {
    const x = mix(-0.95, 1.15, v), z = mix(-W / 2 - 0.2, W / 2 + 0.2, u);
    return [x, mix(2.68, 2.12, v) - 0.09 * Math.sin(u * Math.PI) - 0.1 * Math.sin(v * Math.PI) + 0.012 * Math.sin(u * 40), z];
  };
  m.sheet(nu, nv, top, { uv: (u, v) => [u * (W + 0.4), v * 2] });
  m.sheet(detail ? nu : 36, detail ? 1 : 2, (u, v) => {
    const [x, y, z] = top(u, 1);
    const scallop = 0.2 + 0.09 * Math.abs(Math.sin(u * Math.PI * 9));
    return [x + 0.02 * Math.sin(u * 60) * v, y - v * scallop, z];
  }, { uv: (u, v) => [u * (W + 0.4), 2 + v * 0.2] });
  // Whatever is for sale glows in the lamplight.
  const rng = dice(77);
  m.ink(GLOW, 0.2, 0, 0.5);
  const goods = [26, 8, 0][detail];
  for (let i = 0; i < goods; i++) {
    const z = mix(-W / 2 + 0.2, W / 2 - 0.2, (i + 0.5) / goods), x = 0.48 + 0.14 * (i % 2);
    m.ink(GLOW, rng(), 0, 0.35 + 0.3 * rng());
    m.lathe([[0.05, 0], [0.085, 0.05], [0.07, 0.13], [0.03, 0.17], [0, 0.18]], detail ? 5 : 9, { x, y: 0.91, z });
    m.lathe([[0.06, 0], [0.07, 0.16], [0, 0.17]], detail ? 4 : 7, { x: -0.72, y: i % 2 ? 0.94 : 1.49, z });
  }
  m.ink(GLOW, 0.4, 0, 0.42).quad([-0.8, 0.9, -W / 2], [-0.8, 0.9, W / 2], [-0.8, 2.4, W / 2], [-0.8, 2.4, -W / 2]);
  return m;
}

// ── Afloat ─────────────────────────────────────────────────────
// A clinker hull: overlapping planks from stem to stern, a rubbing strake,
// a deck, and (for two of the three) a cabin of hoops and paper.
function hull(m, length, beam, detail, seed, { square = false, high = 0.62 } = {}) {
  const nu = [30, 14, 8][detail], planks = [6, 3, 1][detail];
  const shape = (t) => (square ? Math.min(1, (1 - Math.abs(t)) * 7) ** 0.6 : (1 - Math.abs(t) ** 3.4) ** 0.85) * beam / 2;
  const sheer = (t) => (square ? 0.78 + 0.2 * t ** 8 : high + 0.72 * Math.abs(t) ** 4 + 0.2 * t * t);
  const side = (t, v, s, out = 0) => {
    const belly = Math.sin((0.28 + 0.72 * v) * 1.5708);
    return [t * length / 2 * (1 - 0.06 * (1 - v)), mix(-0.55, sheer(t), v), (shape(t) * belly + out) * s];
  };
  for (const s of [-1, 1]) {
    for (let p = 0; p < planks; p++) {
      m.ink(WOOD, seed + 0.13 * ((p * 3) % 5) * 0.2, 0);
      m.sheet(nu, 1, (u, v) => side(u * 2 - 1, (p + v) / planks, s, detail ? 0 : (1 - v) * 0.022), { uv: (u, v, q) => [q[0], v * 0.2], open: (u, v) => 0.55 + 0.45 * v });
    }
    const rail = Array.from({ length: nu + 1 }, (unused, i) => {
      const t = (i / nu) * 2 - 1, q = side(t, 1, s, 0.02);
      return [q[0], q[1] + 0.015, q[2]];
    });
    m.ink(WOOD, seed + 0.35, 0).tube(rail, 0.045, detail ? 3 : 6);
    // The inside of the hull.
    m.ink(WOOD, seed + 0.1, 0, 0, 0.55).sheet(nu, 1, (u, v) => {
      const q = side(u * 2 - 1, mix(0.62, 1, v), s, -0.05);
      return q;
    }, { uv: (u, v, q) => [q[0], v * 0.5] });
  }
  const deck = square ? 0.52 : 0.2;
  m.ink(WOOD, seed + 0.22, 0, 0, 0.75).sheet(nu, 1, (u, v) => {
    const t = u * 2 - 1;
    return [t * length / 2 * 0.985, Math.max(deck, sheer(t) - 0.42), (v * 2 - 1) * (shape(t) * 0.93)];
  }, { uv: (u, v, q) => [q[2] * 1, q[0]] });
  if (!detail && !square) for (const t of [-0.62, -0.42, 0.44, 0.64]) {
    m.ink(WOOD, seed + 0.4, 0).block(t * length / 2, deck + 0.22, 0, 0.24, 0.05, shape(t) * 1.8, 0.012);
  }
  return { shape, sheer, deck };
}

export function boat(kind, detail) {
  const m = mould();
  const cut = detail ? 0 : 0.012;
  if (kind === "barge") {
    const { deck } = hull(m, 13, 5.2, detail, 0.3, { square: true });
    // A low rail on turned posts, and a mast with a lantern at each corner.
    for (const s of [-1, 1]) {
      const n = detail ? 0 : 15;
      for (let i = 0; i < n; i++) m.ink(WOOD, 0.4, 0).lathe([[0.04, 0], [0.03, 0.12], [0.045, 0.26], [0.03, 0.42], [0, 0.44]], 6, { x: mix(-5.6, 5.6, i / (n - 1)), y: 0.76, z: s * 2.36 });
      m.ink(WOOD, 0.55, 0).block(0, 1.18, s * 2.36, 11.4, 0.07, 0.1, cut);
      for (const x of [-5.5, 5.5]) {
        m.ink(WOOD, 0.25, 0).lathe([[0.075, 0], [0.05, 2.1], [0, 2.14]], [9, 5, 3][detail], { x, y: deck, z: s * 2.2 });
      }
    }
    if (detail < 2) {
      // The great drum on its stand, for the low instruments that ride here.
      const n = [26, 10][detail];
      m.ink(WOOD, 0.75, 0);
      const drum = [[0, -0.55], [0.6, -0.55], [0.63, -0.5], [0.74, -0.2], [0.76, 0], [0.74, 0.2], [0.63, 0.5], [0.6, 0.55], [0, 0.55]];
      m.sheet(n, drum.length - 1, (u, v) => {
        const [r, along] = drum[Math.round(v * (drum.length - 1))];
        return [3.9 + along, deck + 1.05 + Math.sin(u * TAU) * r, Math.cos(u * TAU) * r];
      }, { round: true, uv: (u, v) => [u * 4, v] });
      m.ink(CLOTH, 0.5, 0);
      for (const s of [-1, 1]) m.sheet(n, 2, (u, v) => [3.9 + s * 0.56, deck + 1.05 + Math.sin(u * TAU) * 0.6 * v, Math.cos(u * TAU) * 0.6 * v], { round: true });
      m.ink(WOOD, 0.2, 0);
      for (const s of [-1, 1]) m.block(3.9, deck, s * 0.42, 1.2, 0.42, 0.12, cut);
      for (const [x, z, h] of [[-4.6, 1.3, 0.55], [-4.1, 1.45, 0.4], [-4.7, -1.4, 0.45]]) m.ink(WOOD, 0.6 + h * 0.3, 0).block(x, deck, z, 0.55, h, 0.5, cut);
    }
    return m;
  }
  const length = 8.4, beam = 2.3;
  const { deck, sheer } = hull(m, length, beam, detail, kind === "open" ? 0.5 : 0.15);
  if (kind === "cabin") {
    // Bent hoops under a barrel roof of woven bamboo, paper screens below.
    const x0 = -2.3, x1 = 0.9, r = 0.95;
    m.ink(PAPER, 0.45, 0, 0.36);
    for (const s of [-1, 1]) m.quad([x0, deck + 0.35, s * 0.84], [x1, deck + 0.35, s * 0.84], [x1, deck + 1.18, s * 0.84], [x0, deck + 1.18, s * 0.84], [0, 0, x1 - x0, 0.83]);
    const arch = (x, q, out = 0) => [x, deck + 1.12 + Math.sin(q * Math.PI) * (0.62 + out), Math.cos(q * Math.PI) * (r + out)];
    m.ink(WOOD, 0.85, 0);
    m.sheet([12, 6, 4][detail], 1, (u, v) => arch(mix(x0 - 0.25, x1 + 0.25, v), u), { uv: (u, v, p) => [p[0] * 3, u * 2.4] });
    if (!detail) {
      for (let k = 0; k < 6; k++) m.ink(WOOD, 0.3, 0).tube(Array.from({ length: 13 }, (unused, i) => arch(mix(x0 - 0.25, x1 + 0.25, k / 5), i / 12, 0.02)), 0.025, 4);
      m.ink(WOOD, 0.35, 0);
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) m.block(mix(x0, x1, k / 4), deck + 0.1, s * 0.86, 0.06, 1.1, 0.05, 0);
      m.block((x0 + x1) / 2, deck + 0.28, 0.87, x1 - x0, 0.07, 0.05).block((x0 + x1) / 2, deck + 0.28, -0.87, x1 - x0, 0.07, 0.05);
    }
  } else if (detail < 2) {
    const goods = kind === "open" ? 5 : 3;
    for (let k = 0; k < goods; k++) m.ink(WOOD, 0.5 + 0.09 * k, 0).block(-1.6 + k * 0.62, deck, (k % 2 ? 0.35 : -0.3), 0.5, 0.3 + 0.1 * (k % 3), 0.5, cut);
  }
  // The bow lantern's staff, and a long sweep over the stern.
  m.ink(WOOD, 0.25, 0).tube([[length * 0.42, sheer(0.84) - 0.3, 0], [length * 0.425, 1.9, 0], [length * 0.43, 2.72, 0], [length * 0.455, 2.86, 0], [length * 0.48, 2.84, 0]], 0.03, detail ? 3 : 6);
  if (detail < 2) m.ink(WOOD, 0.55, 0).tube([[-length * 0.36, 1.35, 0.25], [-length * 0.52, 0.6, 0.7], [-length * 0.7, -0.25, 1.15]], (t) => 0.03 + 0.03 * t * t, detail ? 3 : 6);
  return m;
}
