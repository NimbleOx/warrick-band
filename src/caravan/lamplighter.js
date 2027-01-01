import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { all, ball, block, cut, drape, hypot, join, noise, rod, skin, smooth } from "./clay.js";
import { hangCloth, sheet } from "./cloth.js";
import { boot, gripping, HAIR, head, plait } from "./figure.js";
import { forge, occlusion, PAINT } from "./kit.js";

// The lamplighter: one skinned figure, sculpted standing straight with her
// arms at her sides. Metres, facing +x, feet at y = 0, her right at +z.
const { abs, atan2, cos, max, min, PI, sin } = Math;
const WOOL = 21, FELT = 20, LEATHER = 10;
const TONE = [0.33, 0.175, 0.105];
const COAT = [0.045, 0.068, 0.108, WOOL], CAPE = [0.31, 0.225, 0.145, FELT], SCARF = [0.42, 0.075, 0.04, WOOL], TROUSERS = [0.135, 0.095, 0.066, WOOL], LINING = [0.2, 0.08, 0.05, WOOL];
const BOOT = [0.095, 0.055, 0.032, LEATHER], BELT = [0.12, 0.064, 0.036, LEATHER], BAG = [0.21, 0.11, 0.052, LEATHER], GLOVE = [0.13, 0.072, 0.04, LEATHER], COPPER = [0.5, 0.24, 0.11, 4], STRAW = [0.42, 0.3, 0.14, 15], ROLL = [0.34, 0.2, 0.09, WOOL];

// Her bones: name, what it hangs from, and where its joint is.
const J = [["hips", null, 0, 0.94, 0], ["torso", "hips", 0, 0.97, 0], ["head", "torso", 0.01, 1.52, 0]];
for (const [s, z] of [["L", -1], ["R", 1]]) J.push([`thigh${s}`, "hips", 0, 0.92, 0.088 * z], [`shin${s}`, `thigh${s}`, 0, 0.49, 0.088 * z], [`foot${s}`, `shin${s}`, 0, 0.083, 0.088 * z], [`arm${s}`, "torso", -0.005, 1.345, 0.165 * z], [`fore${s}`, `arm${s}`, -0.005, 1.065, 0.165 * z]);
export const HER = J;
const B = Object.fromEntries(J.map(([name], i) => [name, i]));
/** From the elbow to the middle of what the hand holds. */
export const GRIP = 0.325;

const waist = (x, y, z) => { const t = smooth(y, 0.9, 1.05); return [B.hips, 1 - t, B.torso, t]; };
const chest = () => [B.torso, 1];
const nape = (x, y) => { const t = smooth(y, 1.43, 1.51); return [B.torso, 1 - t, B.head, t]; };
const leg = (x, y, z) => {
  const s = z < 0 ? "L" : "R", knee = smooth(-y, -0.55, -0.43), ankle = smooth(-y, -0.125, -0.06);
  return [B[`thigh${s}`], 1 - knee, B[`shin${s}`], knee * (1 - ankle), B[`foot${s}`], knee * ankle];
};
const sleeve = (x, y, z) => { const s = z < 0 ? "L" : "R", t = smooth(-y, -1.115, -1.015), u = 0.5 * smooth(y, 1.345, 1.41) * smooth(-abs(z), -0.17, -0.12); return [B.torso, u, B[`arm${s}`], (1 - t) * (1 - u), B[`fore${s}`], t * (1 - u)]; };
const skirt = (x, y, z) => { const t = 0.86 * smooth(-y, -0.9, -0.58), r = smooth(z, -0.075, 0.075); return [B.hips, 1 - t, B.thighL, t * (1 - r), B.thighR, t * r]; };
const mantle = (x, y, z) => {
  // Its two front edges stay on her breast whatever her arms do.
  const t = 0.97 * smooth(abs(z), 0.075, 0.165) * smooth(atan2(abs(z), x), 0.72, 1.2) * smooth(-y, -1.42, -1.24), low = 0.5 * smooth(-y, -1.15, -1.03);
  return [B.torso, 1 - t, z < 0 ? B.armL : B.armR, t * (1 - low), z < 0 ? B.foreL : B.foreR, t * low];
};

/** Where a level ray from outside, at an angle round the body, meets a solid. */
const meet = (solid, y, a, cx = 0, from = 0.45) => { let r = from; for (let i = 0; i < 40; i++) { const d = solid(cx + r * cos(a), y, r * sin(a)); if (d < 0.0006) break; r -= d * 0.85; } return v3(cx + r * cos(a), y, r * sin(a)); };

export function lamplighter() {
  const f = forge(), rng = dice(12);

  // ── Head ──
  const hx = 0.01, hy = 1.52;
  f.rig(nape);
  const face = head(f, { at: [hx, hy, 0], tone: TONE, neck: 0.11, step: 0.0034, look: [1, 0.02, 0] });
  f.rig(() => [B.head, 1]);
  // Hair: drawn back from the brow in locks, into one long plait.
  const scalp = (x, y, z) => {
    const s = abs(z), line = (x - 0.05 - 0.02 * smooth(s, 0.02, 0.06)) * 0.75 - (y - 0.146) * 0.85;
    const shell = join(ball(-0.014, 0.128, 0, 0.1045, 0.1, 0.0825)(x, y, z), ball(-0.062, 0.062, 0, 0.05, 0.056, 0.055)(x, y, z), 0.05);
    // Combed towards the nape: long grooves round the skull.
    const comb = atan2(y - 0.05 - 0.35 * (x + 0.09), s + 0.012), lock = sin(comb * 31 + 5 * noise(x * 30, y * 30, s * 30));
    return max(shell - 0.0021 * lock - 0.0035 * noise(x * 26, y * 26, z * 26), line, 0.036 - y + 0.9 * max(0, x + 0.02) - 0.02 * smooth(-x, 0.03, 0.07), s > 0.06 ? ball(-0.011, 0.082, 0.083, 0.017, 0.027, 0.02)(x, y, s) * -1 : -1);
  };
  f.paint((x, y, z) => { const t = noise(x * 90, y * 90, z * 90); return [0.032 + 0.03 * t, 0.019 + 0.016 * t, 0.013 + 0.009 * t, HAIR]; });
  skin(f, (x, y, z) => scalp(x - hx, y - hy, z), [hx - 0.14, hy + 0.0, -0.11, hx + 0.1, hy + 0.25, 0.11], 0.0052);
  for (let k = 0; k < 54; k++) {
    // Loose strands at the temples, over the ears and at the nape.
    const long = k % 18 === 0, s = k % 4 > 1 ? 1 : -1, t = rng(), y0 = 0.15 - 0.03 * t, x0 = (long ? 0.024 : 0.05) - 0.045 * t + 0.008 * rng(), pts = [];
    for (let i = 0; i < 11; i++) {
      const u = i / 10, y = hy + y0 - u * (long ? 0.1 : 0.062) - 0.01 * t, x = hx + x0 + (long ? 0.016 * sin(u * 3) : -0.085 * u * u - 0.012 * u), lift = long ? 0.004 + 0.006 * u : 0.001 + 0.0024 * sin(u * 3) * ((k % 5) / 5);
      let z = 0.11; for (let n = 0; n < 16; n++) z -= min(face(x - hx, y - hy, z), scalp(x - hx, y - hy, z)) * 0.8;
      pts.push(v3(x, y, (z + lift) * s));
    }
    f.tube(pts, (u) => (long ? 0.0007 : 0.0012) * (1 - 0.6 * u), 4);
  }
  f.rig((x, y) => { const t = smooth(-y, -1.57, -1.42); return [B.head, 1 - t, B.torso, t]; });
  f.paint((x, y, z) => { const t = noise(x * 120, y * 34, z * 120); return [0.03 + 0.035 * t, 0.018 + 0.018 * t, 0.012 + 0.01 * t, HAIR]; });
  plait(f, (t) => v3(hx - 0.092 - 0.055 * sin(t * 1.9) + 0.03 * t, hy + 0.055 - 0.46 * t, 0.055 * t * t), (t) => 0.021 * (1 - 0.42 * t) * (0.8 + 0.2 * min(1, t * 8)), 8);
  f.paint(SCARF).at(hx - 0.113, hy - 0.402, 0.0555, 0, () => f.lathe([[0.0125, -0.014], [0.0155, -0.006], [0.0155, 0.006], [0.0125, 0.014]], 14));
  f.paint([0.04, 0.024, 0.016, HAIR]);
  for (let k = 0; k < 26; k++) { const a = k * 2.4, r = 0.0022 * Math.sqrt(k); f.tube([v3(hx - 0.113 + r * 0.7 * cos(a), hy - 0.41, 0.056 + r * 0.7 * sin(a)), v3(hx - 0.112 + 1.5 * r * cos(a), hy - 0.445, 0.057 + 1.5 * r * sin(a)), v3(hx - 0.108 + r * cos(a), hy - 0.475 - 0.02 * rng(), 0.06 + r * sin(a))], (t) => 0.0019 * (1 - 0.8 * t), 4); }

  // The hat: straw plaited in a long spiral, sunk and frayed with use.
  f.rig(() => [B.head, 1]);
  const dip = (a, r) => 0.016 * sin(a * 2 + 0.6) * ((r - 0.11) / 0.25) ** 2 + 0.006 * sin(a * 5 + 2) * ((r - 0.11) / 0.25) ** 3;
  const weave = (profile, sides, under) => {
    const points = [], quads = [];
    profile.forEach(([r, y], i) => { for (let k = 0; k <= sides; k++) {
      const a = k / sides * tau, q = profile[Math.min(profile.length - 1, i + 1)], o = profile[Math.max(0, i - 1)], nr = q[1] - o[1], ny = o[0] - q[0], l = (Math.hypot(nr, ny) || 1) * (under ? -1 : 1);
      points.push([r * cos(a), y + dip(a, max(0.11, r)), r * sin(a), nr / l * cos(a), ny / l, nr / l * sin(a), 0]);
    } });
    for (let i = 0; i + 1 < profile.length; i++) for (let k = 0; k < sides; k++) { const o = i * (sides + 1) + k; quads.push(o, o + 1, o + sides + 2, o + sides + 1); }
    f.shell(points, quads, false);
  };
  const brim = (t) => 0.02 - 0.072 * t ** 2.1;
  f.paint(STRAW).at(hx - 0.008, hy + 0.157, 0, 0, () => {
    const rows = Array.from({ length: 73 }, (_, i) => { const t = 1 - i / 72; return [0.112 + 0.25 * t, brim(t) + 0.0024 * abs(sin(i * PI / 6))]; });
    weave([[0.361, -0.058], [0.366, -0.053], ...rows, [0.1085, 0.034], [0.1065, 0.052], [0.1045, 0.07], [0.1, 0.088], [0.092, 0.101], [0.078, 0.11], [0.05, 0.1145], [0.02, 0.1155], [0, 0.1157]], 72);
    weave([[0.066, 0.012], [0.1, 0.01], [0.112, 0.013], ...Array.from({ length: 14 }, (_, i) => { const t = (i + 1) / 14; return [0.112 + 0.25 * t, brim(t) - 0.0055]; })], 72, true);
    for (let k = 0; k < 60; k++) { const a = rng() * tau, r = 0.359 + 0.005 * rng(), y = brim((r - 0.112) / 0.25) + dip(a, r), b = a + 0.05 + 0.05 * rng(); f.tube([v3(r * cos(a), y, r * sin(a)), v3((r + 0.006) * cos((a + b) / 2), y - 0.001, (r + 0.006) * sin((a + b) / 2)), v3((r + 0.014) * cos(b), y - 0.008 + 0.006 * rng(), (r + 0.014) * sin(b))], (t) => 0.0009 * (1 - 0.5 * t), 4); }
  }, 0.12);
  f.paint(SCARF).at(hx - 0.008, hy + 0.175, 0, 0, () => {
    f.lathe([[0.1125, -0.004], [0.1145, 0], [0.1135, 0.009], [0.1125, 0.011], [0.113, 0.019], [0.1105, 0.029], [0.1085, 0.031]], 48);
    // Its knot, and two short ends.
    f.at(-0.02, 0.019, 0.113, 0, () => { f.lathe([[0, -0.011], [0.009, -0.008], [0.012, 0], [0.009, 0.008], [0, 0.011]], 12); for (const s of [-1, 1]) f.tube([v3(0, 0, 0), v3(-0.016, 0.004 + 0.007 * s, 0.006), v3(-0.045, -0.012 + 0.012 * s, 0.006 + 0.004 * s)], (t) => 0.004 + 0.004 * t, 7, true); });
  }, 0.12);
  // Its cord, under her jaw.
  f.paint(BELT);
  for (const s of [-1, 1]) f.tube([[0.03, 0.168], [0.034, 0.12], [0.034, 0.07], [0.036, 0.03], [0.045, -0.004]].map(([x, y], i) => { let z = 0.12; for (let n = 0; n < 16; n++) z -= min(face(x, y, z), i < 3 ? scalp(x, y, z) : 9) * 0.8; return v3(hx + x, hy + y, (z + 0.0018) * s); }).concat(v3(hx + 0.056, hy - 0.016, 0.018 * s), v3(hx + 0.058, hy - 0.02, 0)), 0.0019, 6);

  // ── Body and coat ──
  const body = drape([[0.8, -0.006, 0, 0.13, 0.172], [0.9, 0, 0, 0.121, 0.157], [0.97, 0, 0, 0.108, 0.138], [1.06, 0.002, 0, 0.114, 0.149], [1.2, 0.012, 0, 0.131, 0.17], [1.3, 0.006, 0, 0.122, 0.178], [1.38, -0.004, 0, 0.096, 0.158], [1.435, -0.004, 0, 0.068, 0.088], [1.5, 0.002, 0, 0.058, 0.063]]);
  const jacket = (x, y, z) => {
    const fold = noise(x * 13 + y * 9, y * 21 - abs(z) * 9, z * 13), pull = smooth(-abs(y - 1.01), -0.1, -0.02);
    return body(x, y, z) - 0.004 - 0.008 * (fold - 0.45) * (0.4 + pull) - (x > 0 && z < 0.052 + 0.02 * (y - 1) ? 0.0042 : 0);
  };
  f.rig(waist).paint(COAT);
  skin(f, jacket, [-0.17, 0.84, -0.22, 0.17, 1.5, 0.22], 0.0098);
  // Two rows of brass, and a belt with its buckle.
  for (const z of [-0.036, 0.04]) for (const y of [1.04, 1.1, 1.16]) { const p = meet(jacket, y, atan2(z, 0.13)); f.paint(PAINT.brass).at(p.x, p.y, p.z, 0, () => f.under(new THREE.Matrix4().makeRotationZ(-PI / 2), () => f.lathe([[0.0085, -0.001], [0.0092, 0.0012], [0.0075, 0.0034], [0.003, 0.0042], [0, 0.0043]], 14))); }
  f.paint(BELT);
  const strap = (x, y, z) => max(jacket(x, y, z) - 0.0075, abs(y - 0.955 - 0.02 * x) - 0.0235);
  skin(f, strap, [-0.17, 0.91, -0.2, 0.17, 1.0, 0.2], 0.0068, null, (x, y, z) => jacket(x, y, z) < 0.002);
  const buckle = meet(strap, 0.957, 0.05);
  f.paint(PAINT.brass).at(buckle.x + 0.002, 0.957, buckle.z, 0, () => f.tube([[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]].flatMap(([y, z], i, all_) => { const q = all_[i + 1]; return q ? [0, 0.5].map((t) => v3(0, 0.027 * (y + (q[0] - y) * t), 0.024 * (z + (q[1] - z) * t))) : [v3(0, 0.027 * y, 0.024 * z)]; }), 0.0036, 7).tube([v3(0.003, 0, -0.024), v3(0.005, 0.002, 0.026)], 0.0027, 6, true));

  // ── Legs and boots ──
  f.rig(leg);
  const thighs = (x, y, s) => {
    const z = s - 0.088, t = noise(x * 15, y * 26, z * 15), bunch = smooth(-abs(y - 0.36), -0.1, -0.02), knee = smooth(-abs(y - 0.5), -0.07, -0.01);
    return all(0.06, rod(-0.006, 0.93, s > 0 ? 0.085 : 0.085, 0, 0.5, 0.088, 0.088, 0.063), rod(0, 0.5, 0.088, -0.014, 0.36, 0.088, 0.063, 0.072), rod(-0.014, 0.36, 0.088, -0.004, 0.27, 0.088, 0.07, 0.056))(x, y, s)
      - 0.006 * sin(y * 105 + 8 * t + 9 * z) * bunch - 0.004 * sin(y * 74 + 6 * t) * knee * smooth(-x, -0.02, 0.05) - 0.006 * (t - 0.5);
  };
  for (const s of [-1, 1]) {
    f.paint(TROUSERS);
    skin(f, (x, y, z) => thighs(x, y, z * s), [-0.11, 0.25, s > 0 ? -0.012 : -0.2, 0.11, 0.86, s > 0 ? 0.2 : 0.012], 0.0115);
    boot(f, { at: [0, 0.083, 0.088 * s], side: s, tone: BOOT, tall: 0.235 });
  }

  // ── Arms and hands ──
  f.rig(sleeve);
  const arm = all(0.05, rod(-0.006, 1.335, 0.158, -0.005, 1.08, 0.165, 0.061, 0.052), rod(-0.005, 1.08, 0.165, -0.004, 0.86, 0.165, 0.053, 0.0455));
  const cuff = (x, y, s) => max(abs(hypot(x + 0.004, s - 0.165) - 0.0485 - 0.05 * (0.875 - y)) - 0.0045, abs(y - 0.865) - 0.031);
  const wrinkled = (x, y, s) => {
    const z = s - 0.165, t = noise(x * 19, y * 23, z * 19), elbow = smooth(-abs(y - 1.07), -0.11, -0.02), wrist = smooth(-abs(y - 0.92), -0.07, -0.02);
    // Slimmer where the cape covers it, so that it never shows through.
    return arm(x, y, s) + 0.014 * smooth(y, 1.0, 1.08) - 0.0055 * sin(y * 128 + 7 * t - 16 * x) * (elbow * smooth(x, -0.05, 0.03) + 0.7 * wrist) - 0.007 * (t - 0.5);
  };
  for (const s of [-1, 1]) {
    const side = s > 0 ? [0.08, 0.25] : [-0.25, -0.08], solid = (x, y, z) => max(wrinkled(x, y, z * s), 0.862 - y);
    f.paint(COAT);
    skin(f, solid, [-0.085, 0.84, side[0], 0.085, 1.42, side[1]], 0.0088);
    f.paint(LINING);
    skin(f, (x, y, z) => cuff(x, y, z * s), [-0.075, 0.82, side[0], 0.075, 0.91, side[1]], 0.0062);
    gripping(f, { grip: [0.003, 1.065 - GRIP, 0.165 * s - 0.02 * s + 0.0], thick: 0.0155, palm: -s, tone: TONE, glove: GLOVE });
  }

  // ── What hangs: the skirt of the coat, and the cape ──
  const limbs = (x, y, z) => { const s = abs(z); return min(body(x, max(y, 0.81), z), thighs(x, y, s), y < 0.34 ? rod(-0.01, 0.33, 0.088, 0, 0.1, 0.088, 0.062, 0.05)(x, y, s) : 9); };
  const AROUND = 92, DOWN = 30, LONG = 0.5;
  // Cut nearly to a half circle, with one front lapped over the other.
  const gore = (i, j, lap = 0) => {
    const u = i / (AROUND - 1), a = -0.3 + u * (tau + 0.6), t = j / (DOWN - 1), c = cos(a), s = sin(a), r = t * LONG, off = 0.006 + 0.011 * u + lap;
    return [c * (0.117 + off + r * 0.56) + 0.001, 0.945 - r * 0.83, s * (0.15 + off + r * 0.5)];
  };
  const skirts = hangCloth({ cols: AROUND, rows: DOWN, at: gore, pinned: (i, j) => j === 0, solid: limbs, gap: 0.009, steps: 190, stiff: 0.16, seed: 5 });
  f.rig(skirt).paint(COAT);
  sheet(f, skirts, (i, j, x, y) => [0.5 * (j / (DOWN - 1)) ** 2, 0.001 + min((DOWN - 1 - j) * LONG / DOWN, i * 0.02, (AROUND - 1 - i) * 0.02), i * 0.02, j * LONG / DOWN]);
  f.paint(COAT);
  const edge = (cloth, list, r) => f.tube(list.map(([i, j]) => { const k = cloth.id(i, j) * 3; return v3(cloth.p[k], cloth.p[k + 1], cloth.p[k + 2]); }), r, 5, true);
  f.cue([0.5, 0, 0, 0]);
  edge(skirts, Array.from({ length: AROUND }, (_, i) => [i, DOWN - 1]), 0.0042);
  f.cue([0, 0, 0, 0]);
  for (const i of [0, AROUND - 1]) edge(skirts, Array.from({ length: DOWN }, (_, j) => [i, j]), 0.0038);

  // The cape lies over her shoulders and arms, under the pack.
  const carried = (x, y, z) => cut(cut(x + 0.156 + (y - 0.8) * 0.085, 0.165 - abs(z), 0.05), 1.5 - y, 0.05);
  const figure = (x, y, z) => min(jacket(x, y, z), arm(x, y, abs(z)) - 0.002, carried(x, y, z), strap(x, y, z));
  const WIDE = 104, DEEP = 27, FALL = 0.5, open = 0.42;
  const mantled = hangCloth({
    cols: WIDE, rows: DEEP, pinned: (i, j) => j === 0, solid: figure, gap: 0.008, steps: 210, stiff: 0.2, seed: 8,
    at: (i, j) => {
      const a = open + i / (WIDE - 1) * (tau - 2 * open), r = j / (DEEP - 1) * FALL, back = smooth(-cos(a), 0.2, 0.9);
      return [cos(a) * (0.074 + r * 0.8) * (1 - 0.0 * back), 1.462 - r * 0.42 + 0.03 * back * (1 - j / DEEP) + 0.006 * sin(a * 9) * r, sin(a) * (0.088 + r * 0.88)];
    },
  });
  f.rig(mantle).paint(CAPE);
  const across = 0.021, downs = FALL / DEEP;
  sheet(f, mantled, (i, j) => [0.55 * (j / (DEEP - 1)) ** 2, 0.001 + min((DEEP - 1 - j) * downs, i * across, (WIDE - 1 - i) * across), i * across, j * downs]);
  f.cue([0.55, 0, 0, 0]);
  f.paint(SCARF);
  edge(mantled, Array.from({ length: WIDE }, (_, i) => [i, DEEP - 1]), 0.0036);
  f.cue([0, 0, 0, 0]);
  for (const i of [0, WIDE - 1]) edge(mantled, Array.from({ length: DEEP }, (_, j) => [i, j]), 0.0034);

  // ── The scarf, three turns of it, and its end down her back ──
  f.rig((x, y) => { const t = 0.35 * smooth(y, 1.46, 1.53); return [B.torso, 1 - t, B.head, t]; }).paint(SCARF);
  const turns = (x, y, z) => {
    const a = atan2(z, x - 0.01), r = hypot(x - 0.01, z * 0.95), ply = noise(3 + 2.2 * cos(a), 2.2 * sin(a), y * 60);
    const ring = (h, far, tall, thick, tip, phase) => { const q = r - far - 0.01 * sin(a + phase) - 0.004 * sin(a * 3 + phase * 5), v = y - h - tip * cos(a + phase) - 0.005 * sin(a * 2 + phase), e = hypot(q / thick, v / tall) - 1; return e * thick * 0.8 - 0.0028 * sin(v * 420 + 6 * ply + 5 * sin(a * 2 + phase)); };
    return join(join(ring(1.447, 0.079, 0.03, 0.019, -0.016, 0.3), ring(1.476, 0.07, 0.026, 0.0175, 0.011, 2.4), 0.006), ring(1.5, 0.061, 0.022, 0.0155, -0.009, 4.1), 0.006);
  };
  skin(f, turns, [-0.14, 1.38, -0.15, 0.15, 1.56, 0.15], 0.0074);
  const TAIL = 19;
  const tail = hangCloth({ cols: 9, rows: TAIL, pinned: (i, j) => j === 0, solid: (x, y, z) => min(mantledNear(x, y, z), carried(x, y, z)), gap: 0.004, steps: 60, stiff: 0.3, seed: 3, at: (i, j) => [0.085 + j * 0.0062, 1.452 + 0.001 * i - j * 0.0135, -0.03 + (i - 4) * (0.007 + 0.0007 * min(8, j)) - 0.0012 * j] });
  function mantledNear(x, y, z) { return figure(x, y, z) - 0.018; }
  sheet(f, tail, (i, j) => [0.5 * (j / TAIL) ** 2, 0, 0, 0]);
  f.cue([0.5, 0, 0, 0]);
  for (let k = 0; k < 14; k++) { const t = k / 13 * 8, i = Math.min(7, Math.floor(t)), a = tail.id(i, TAIL - 1) * 3, b = tail.id(i + 1, TAIL - 1) * 3, u = t - i, q = [0, 1, 2].map((c) => tail.p[a + c] + (tail.p[b + c] - tail.p[a + c]) * u); f.tube([v3(...q), v3(q[0] + 0.003 * rng(), q[1] - 0.02, q[2] + 0.004 * (rng() - 0.5)), v3(q[0] + 0.006 * (rng() - 0.3), q[1] - 0.042, q[2] + 0.01 * (rng() - 0.5))], 0.0024, 5, true); }
  f.cue([0, 0, 0, 0]);

  pack(f, figure);
  return f.geometry(occlusion(f, 0.036), true);
}

/** Her pack: ash poles, a cistern of oil, a blanket roll, a coil of wick; and a bag at her hip. */
function pack(f, figure) {
  f.rig(chest).paint(PAINT.timber);
  for (const z of [-0.128, 0.128]) f.tube([v3(-0.186, 0.75, z), v3(-0.212, 1.05, z * 1.01), v3(-0.238, 1.3, z), v3(-0.252, 1.53, z * 0.97)], (t) => 0.0142 - 0.002 * t, 9, true);
  for (const y of [0.8, 1.12, 1.44]) f.tube([v3(-0.19 - (y - 0.78) * 0.09, y, -0.158), v3(-0.187 - (y - 0.78) * 0.09, y + 0.003, 0), v3(-0.19 - (y - 0.78) * 0.09, y, 0.158)], 0.0112, 8, true);
  f.paint(PAINT.rope);
  for (const y of [0.8, 1.12, 1.44]) for (const s of [-1, 1]) for (let k = 0; k < 4; k++) f.at(-0.19 - (y - 0.78) * 0.09, y, 0.128 * s, 0, () => f.lathe(Array.from({ length: 7 }, (_, i) => [0.0195 + 0.003 * cos(i / 6 * tau), 0.0062 * (k - 1.5) + 0.003 * sin(i / 6 * tau)]), 12), 0.5 * (k % 2 ? 1 : -1), 0.5 * s);
  // The cistern, banded and riveted, its tap at the foot and a dented lid.
  f.paint((x, y, z) => { const t = noise(x * 24, y * 24, z * 24), verd = smooth(t, 0.62, 0.85) * 0.5 + 0.5 * smooth(-abs(((y - 0.98) % 0.18) - 0.115), -0.012, 0); return [0.5 - 0.3 * verd, 0.24 - 0.02 * verd, 0.11 + 0.06 * verd, 4]; });
  f.at(-0.33, 0.985, 0, 0, () => {
    f.lathe([[0, 0], [0.088, 0], [0.1, 0.006], [0.1045, 0.02], [0.105, 0.034], [0.105, 0.098], [0.1085, 0.101], [0.111, 0.107], [0.111, 0.121], [0.1085, 0.127], [0.105, 0.13], [0.105, 0.2], [0.1055, 0.278], [0.1085, 0.281], [0.111, 0.287], [0.111, 0.301], [0.1085, 0.307], [0.105, 0.31], [0.101, 0.33], [0.09, 0.349], [0.07, 0.363], [0.045, 0.371], [0.029, 0.376], [0.0265, 0.385], [0.0265, 0.408], [0.034, 0.411], [0.0365, 0.416], [0.0365, 0.433], [0.033, 0.438], [0.012, 0.441], [0.009, 0.452], [0.004, 0.457], [0, 0.457]], 44);
    for (const y of [0.114, 0.294]) for (let k = 0; k < 16; k++) { const a = k / 16 * tau; f.at(0.111 * cos(a), y, 0.111 * sin(a), 0, () => f.lathe([[0.0042, -0.0035], [0.0035, 0.002], [0, 0.0042]], 7), -PI / 2 * cos(a), PI / 2 * sin(a)); }
    f.tube([v3(-0.1, 0.05, 0.02), v3(-0.125, 0.05, 0.02), v3(-0.139, 0.045, 0.02), v3(-0.142, 0.022, 0.02)], 0.0085, 9, true).tube([v3(-0.122, 0.05, 0.02), v3(-0.122, 0.072, 0.02)], 0.004, 7, true).tube([v3(-0.122, 0.071, 0.003), v3(-0.122, 0.074, 0.037)], 0.0042, 7, true);
    // A handle each side.
    for (const s of [-1, 1]) f.tube([v3(0, 0.19, 0.104 * s), v3(0, 0.19, 0.122 * s), v3(0, 0.215, 0.127 * s), v3(0, 0.24, 0.122 * s), v3(0, 0.24, 0.104 * s)], 0.0042, 7);
  });
  f.paint((x, y, z) => (abs(abs(z) - 0.19) < 0.012 ? [0.42, 0.075, 0.04, WOOL] : abs(abs(z) - 0.16) < 0.006 ? [0.07, 0.096, 0.135, WOOL] : ROLL));
  skin(f, (x, y, z) => {
    const r = hypot(x + 0.302, y - 0.862), a = atan2(y - 0.862, x + 0.302);
    return max(r - 0.077 - 0.004 * sin(r * 260 + a) - 0.006 * (noise(z * 24, a * 2, 1) - 0.5) + 0.013 * max(0, 1 - abs(abs(z) - 0.125) * 55), abs(z) - 0.238 + 0.008 * sin(a * 2));
  }, [-0.41, 0.76, -0.26, -0.2, 0.97, 0.26], 0.0092);
  f.paint(BELT);
  for (const z of [-0.125, 0.125]) { f.under(new THREE.Matrix4().makeTranslation(-0.302, 0.862, z).multiply(new THREE.Matrix4().makeRotationX(PI / 2)), () => f.lathe([[0.07, -0.01], [0.0735, -0.0105], [0.0745, 0], [0.0735, 0.0105], [0.07, 0.01]], 28)); }
  // Shoulder straps, laid over the cape.
  for (const s of [-1, 1]) {
    const way = [[-0.215, 1.36, 0.12], [-0.15, 1.44, 0.122], [-0.06, 1.47, 0.118], [0.03, 1.455, 0.116], [0.1, 1.39, 0.118], [0.15, 1.3, 0.122], [0.168, 1.19, 0.128], [0.15, 1.08, 0.145], [0.09, 1.0, 0.18], [0, 0.97, 0.2], [-0.09, 0.95, 0.19], [-0.19, 0.94, 0.135]].map(([x, y, z]) => {
      const q = v3(x, y, z); if (x < -0.16) return q.setZ(z * s);
      for (let n = 0; n < 12; n++) { const d = figure(q.x, q.y, q.z) - 0.019, e = 0.004; if (abs(d) < 0.001) break; const g = v3(figure(q.x + e, q.y, q.z) - d - 0.019, figure(q.x, q.y + e, q.z) - d - 0.019, figure(q.x, q.y, q.z + e) - d - 0.019).normalize(); q.addScaledVector(g, -d * 0.8); }
      return q.setZ(q.z * s);
    });
    const line = new THREE.CatmullRomCurve3(way).getPoints(44), points = [], quads = [];
    line.forEach((q, i) => {
      const along = v3().subVectors(line[Math.min(44, i + 1)], line[max(0, i - 1)]).normalize(), out = v3(q.x + 0.02, max(0, q.y - 1.3) * 1.6, q.z).normalize(), wide = v3().crossVectors(along, out).normalize();
      out.crossVectors(wide, along);
      [[-1, 0], [-0.9, 1], [0.9, 1], [1, 0], [0.9, -1], [-0.9, -1], [-1, 0]].forEach(([w, h]) => { const p = v3().copy(q).addScaledVector(wide, w * 0.0155).addScaledVector(out, h * 0.0028), n = v3().addScaledVector(out, h || 0.001).addScaledVector(wide, h ? w * 0.25 : w).normalize(); points.push([p.x, p.y, p.z, n.x, n.y, n.z, 0]); });
    });
    for (let i = 0; i < 44; i++) for (let k = 0; k < 6; k++) { const o = i * 7 + k; quads.push(o, o + 1, o + 8, o + 7); }
    f.paint(BELT).shell(points, quads, false);
    const b = line[20];
    f.paint(PAINT.brass).tube([[-1, -1], [-1, 1], [1, 1], [1, -1], [-1, -1]].map(([y, z]) => v3(b.x + 0.005, b.y + 0.016 * y, b.z + 0.021 * z)), 0.0028, 6);
  }
  f.paint(PAINT.rope).at(-0.345, 1.16, 0.135, 0, () => f.under(new THREE.Matrix4().makeRotationX(PI / 2), () => { for (let k = 0; k < 5; k++) f.lathe(Array.from({ length: 8 }, (_, i) => [0.06 + 0.005 * (k % 2) + 0.0072 * cos(i / 7 * tau), k * 0.0115 + 0.0072 * sin(i / 7 * tau)]), 26); }));
  // The bag.
  f.rig(waist).paint((x, y, z) => { const t = noise(x * 26, y * 26, z * 26); return [BAG[0] * (0.7 + 0.6 * t), BAG[1] * (0.7 + 0.6 * t), BAG[2] * (0.7 + 0.6 * t), LEATHER]; });
  skin(f, (x, y, z) => {
    const sag = 0.008 * noise(x * 20, y * 20, z * 20), pouch = block(0.01, 0.812, 0.238, 0.082, 0.07, 0.032, 0.024)(x, y, z) - sag, flap = max(block(0.01, 0.835, 0.241, 0.087, 0.052, 0.037, 0.02)(x, y, z) - 0.002, 0.805 - y + 0.25 * abs(x - 0.01), 0.235 - z + (y > 0.87 ? 0.1 : 0));
    return join(pouch, flap, 0.004);
  }, [-0.11, 0.72, 0.18, 0.13, 0.91, 0.3], 0.0068);
  f.paint(PAINT.brass).at(0.01, 0.815, 0.282, 0, () => f.lathe([[0, -0.009], [0.008, -0.006], [0.0095, 0], [0.008, 0.006], [0, 0.009]], 12));
}

/** Her lamp: a brass cage with a flame in it, hung on a ring from (0, 0, 0). */
export function lantern() {
  const f = forge();
  f.paint(PAINT.brass).at(0, -0.036, 0, 0, () => {
    f.lathe([[0, -0.36], [0.068, -0.36], [0.082, -0.358], [0.087, -0.352], [0.088, -0.338], [0.083, -0.331], [0.076, -0.324], [0.055, -0.314], [0.052, -0.305], [0.03, -0.3], [0.022, -0.292], [0.022, -0.276], [0.012, -0.272], [0, -0.271]], 40);
    f.lathe([[0.07, -0.13], [0.084, -0.128], [0.091, -0.123], [0.091, -0.115], [0.08, -0.1], [0.064, -0.084], [0.057, -0.074], [0.057, -0.064], [0.046, -0.056], [0.031, -0.05], [0.029, -0.041], [0.016, -0.036], [0, -0.034]], 40);
    for (let k = 0; k < 6; k++) { const a = k / 6 * tau; f.tube([v3(0.07 * cos(a), -0.335, 0.07 * sin(a)), v3(0.08 * cos(a), -0.27, 0.08 * sin(a)), v3(0.08 * cos(a), -0.19, 0.08 * sin(a)), v3(0.07 * cos(a), -0.122, 0.07 * sin(a))], 0.0036, 7); }
    for (const y of [-0.285, -0.175]) f.lathe(Array.from({ length: 7 }, (_, i) => [0.0805 + 0.0026 * cos(i / 6 * tau), y + 0.0026 * sin(i / 6 * tau)]), 40);
    for (let k = 0; k < 10; k++) { const a = k / 10 * tau; f.at(0.0705 * cos(a), -0.092, 0.0705 * sin(a), 0, () => f.lathe([[0.0035, -0.003], [0.003, 0.002], [0, 0.0035]], 6)); }
    f.under(new THREE.Matrix4().makeRotationX(PI / 2), () => f.lathe(Array.from({ length: 11 }, (_, i) => [0.036 + 0.0042 * cos(i / 10 * tau), 0.0042 * sin(i / 10 * tau)]), 32));
  });
  return f.geometry(occlusion(f, 0.03));
}

/** The long pole she lights lamps with, carried like a staff. */
export function staff() {
  const f = forge(), knots = (x, y) => 0.0158 - 0.0032 * (y + 1.15) / 2.2 + 0.0024 * max(0, 1 - abs(((y + 3) % 0.37) - 0.18) * 40);
  f.paint(PAINT.timber).tube(Array.from({ length: 67 }, (_, i) => { const y = -1.15 + i / 66 * 2.2; return v3(0.004 * sin(y * 3.1), y, 0.003 * sin(y * 4.3 + 1)); }), (t) => knots(0, -1.15 + t * 2.2), 10, true);
  f.paint(PAINT.brass).lathe([[0, -1.17], [0.012, -1.168], [0.0175, -1.15], [0.0182, -1.1], [0.0165, -1.095]], 14);
  f.tube([v3(0, 1, 0), v3(0, 1.13, 0), v3(0.006, 1.16, 0), v3(0.022, 1.182, 0), v3(0.045, 1.188, 0), v3(0.063, 1.177, 0), v3(0.069, 1.15, 0)], (t) => 0.0125 - 0.005 * t, 10, true).lathe([[0.0125, 0.985], [0.017, 0.99], [0.017, 1.005], [0.0125, 1.01]], 14);
  f.paint(PAINT.rope);
  for (let k = 0; k < 11; k++) f.lathe(Array.from({ length: 6 }, (_, i) => [0.0155 + 0.0032 * cos(i / 5 * tau), -0.05 + k * 0.0064 + 0.0032 * sin(i / 5 * tau)]), 12);
  return f.geometry();
}
