import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { all, ball, cut, hypot, join, noise, rod, skin, smooth, spine } from "./clay.js";
import { forge, occlusion, PAINT } from "./kit.js";

// A dromedary under load, sculpted as one animal in the pose it stands in
// and bent by its bones. Metres, facing +x, feet at y = 0.
const { abs, cos, exp, max, min, PI, sin } = Math;
const mixed = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]];
const HIDE = 12, HORN = 10, CLOTH = 5;

// Where it bends. The legs: shoulder or hip, then knee (stifle and hock
// behind), then fetlock.
export const BONES = { body: 0, neck: 1, crest: 2, head: 3, tail: 4, tuft: 5, leg: (k) => 6 + k * 4 };
export const JOINTS = {
  neck: [0.86, 1.34, 0], crest: [1.42, 1.5, 0], head: [1.62, 2.24, 0], tail: [-1.0, 1.62, 0], tuft: [-1.1, 1.22, 0],
  // Front left and right, then hind left and right, as in `place`.
  fore: [[0.55, 1.46], [0.6, 0.62], [0.6, 0.62], [0.585, 0.15]],
  hind: [[-0.66, 1.5], [-0.47, 1.06], [-0.84, 0.66], [-0.745, 0.15]],
  out: 0.2,
};
const SIDES = [1, -1, 1, -1];

// ── The animal ──
const wool = (x, y, z) => noise(x * 21, y * 11, z * 21) * 0.65 + noise(x * 47, y * 24, z * 47) * 0.35;

const neckLine = spine([[0.72, 1.42, 0, 0.25], [0.98, 1.27, 0, 0.19], [1.2, 1.255, 0, 0.158], [1.38, 1.38, 0, 0.14], [1.5, 1.6, 0, 0.122], [1.565, 1.86, 0, 0.108], [1.6, 2.08, 0, 0.1], [1.635, 2.27, 0, 0.096]], 1.42, 0.12);
const barrel = [
  ball(0.2, 1.43, 0, 0.66, 0.44, 0.335), ball(-0.34, 1.47, 0, 0.56, 0.36, 0.315), ball(-0.72, 1.5, 0, 0.3, 0.29, 0.24),
  ball(0.66, 1.3, 0, 0.22, 0.3, 0.19), ball(-0.03, 1.83, 0, 0.36, 0.33, 0.17), ball(-0.06, 2.0, 0, 0.2, 0.2, 0.11),
];
const blade = ball(0.5, 1.5, 0.2, 0.17, 0.33, 0.095), pad = ball(0.42, 1.005, 0, 0.13, 0.065, 0.105), pin = ball(-0.92, 1.58, 0.1, 0.09, 0.09, 0.07);
const loin = ball(-0.52, 1.72, 0.13, 0.17, 0.07, 0.08);
const tailbone = all(0.04, rod(-0.94, 1.66, 0, -1.07, 1.44, 0, 0.05, 0.03), rod(-1.07, 1.44, 0, -1.12, 1.16, 0, 0.03, 0.018));
function trunk(x, y, z) {
  const s = abs(z);
  let d = barrel[0](x, y, z);
  for (let i = 1; i < barrel.length; i++) d = join(d, barrel[i](x, y, z), i > 3 ? 0.22 : 0.28);
  d = join(d, blade(x, y, s), 0.1);
  d = join(d, pad(x, y, z), 0.07);
  d = join(d, pin(x, y, s), 0.1);
  d = join(d, loin(x, y, s), 0.1);
  // Ribs, just to be seen behind the shoulder.
  return d + 0.0045 * sin((x + 0.25 * (y - 1.4)) * 58) * smooth(x, -0.45, -0.2) * smooth(-x, -0.34, -0.1) * smooth(-y, -1.66, -1.4) * smooth(y, 1.08, 1.25);
}
// Legs, in the left half only: `s` is the distance out from the middle.
const O = JOINTS.out;
const arm = all(0.07, ball(0.53, 1.32, O + 0.01, 0.15, 0.23, 0.1), rod(0.55, 1.2, O + 0.005, 0.59, 0.86, O, 0.112, 0.062), rod(0.59, 0.86, O, 0.6, 0.66, O, 0.062, 0.05));
const knee = all(0.03, ball(0.612, 0.62, O, 0.062, 0.088, 0.066), ball(0.648, 0.615, O, 0.028, 0.055, 0.046));
const cannon = all(0.03, rod(0.598, 0.56, O, 0.588, 0.2, O, 0.041, 0.035), rod(0.562, 0.56, O, 0.555, 0.22, O, 0.02, 0.019), ball(0.58, 0.155, O, 0.05, 0.056, 0.052));
const ham = all(0.1, ball(-0.66, 1.36, O - 0.02, 0.24, 0.3, 0.115), ball(-0.49, 1.1, O - 0.005, 0.125, 0.145, 0.088), ball(-0.8, 1.28, O - 0.04, 0.14, 0.24, 0.085));
const gaskin = all(0.05, rod(-0.52, 1.06, O, -0.8, 0.72, O, 0.1, 0.05), rod(-0.79, 1.06, O - 0.01, -0.875, 0.74, O, 0.03, 0.02));
const hock = all(0.03, ball(-0.838, 0.665, O, 0.062, 0.08, 0.052), ball(-0.888, 0.705, O, 0.034, 0.05, 0.03));
const shank = all(0.03, rod(-0.838, 0.62, O, -0.752, 0.2, O, 0.046, 0.036), rod(-0.872, 0.62, O, -0.785, 0.22, O, 0.021, 0.019), ball(-0.747, 0.155, O, 0.05, 0.056, 0.052));
/** The foot: two toes on one broad pad. `x` is ahead of the fetlock. */
const pastern = rod(0, 0.14, O, 0.035, 0.07, O, 0.045, 0.056), sole = ball(0.035, 0.038, O, 0.128, 0.058, 0.108);
const toe = (x, y, s) => min(ball(0.105, 0.042, O + 0.046, 0.075, 0.046, 0.049)(x, y, s), ball(0.105, 0.042, O - 0.046, 0.075, 0.046, 0.049)(x, y, s));
function foot(x, y, s) {
  let d = join(pastern(x, y, s), sole(x, y, s), 0.05);
  d = join(d, toe(x, y, s), 0.03);
  d = cut(d, rod(0.1, 0.085, O, 0.22, 0.03, O, 0.006, 0.012)(x, y, s), 0.03);
  return max(d, 0.004 - y);
}
function legs(x, y, z) {
  const s = abs(z);
  let d = 9;
  if (x > 0.1) {
    if (y > 0.5) d = join(arm(x, y, s), knee(x, y, s), 0.04);
    if (y < 0.72) d = join(d, join(knee(x, y, s), cannon(x, y, s), 0.04), 0.004);
    if (y < 0.3) d = join(d, foot(x - 0.585, y, s), 0.03);
  } else {
    if (y > 0.5) d = join(join(ham(x, y, s), gaskin(x, y, s), 0.07), hock(x, y, s), 0.035);
    if (y < 0.82) d = join(d, join(hock(x, y, s), shank(x, y, s), 0.04), 0.004);
    if (y < 0.3) d = join(d, foot(x + 0.745, y, s), 0.03);
  }
  return d;
}

// The head: long in the face and heavy in the lip, with the eye set high.
const EYE = [1.79, 2.392, 0.072];
const skull = all(0.06, ball(1.655, 2.365, 0, 0.125, 0.108, 0.082), rod(1.74, 2.37, 0, 1.96, 2.27, 0, 0.082, 0.056), rod(1.93, 2.285, 0, 2.06, 2.215, 0, 0.058, 0.05));
const jaw = all(0.05, rod(1.66, 2.27, 0, 1.94, 2.185, 0, 0.066, 0.036), ball(2.02, 2.15, 0, 0.055, 0.026, 0.034));
const cheek = ball(1.7, 2.3, 0.05, 0.1, 0.085, 0.032), brow = rod(1.745, 2.437, 0.05, 1.825, 2.415, 0.07, 0.022, 0.014), bone = rod(1.79, 2.35, 0.068, 1.9, 2.3, 0.05, 0.018, 0.012);
const lip = ball(2.085, 2.205, 0.022, 0.05, 0.05, 0.03), chin = ball(2.055, 2.143, 0, 0.034, 0.025, 0.032);
const slit = rod(2.085, 2.262, 0.022, 2.113, 2.228, 0.034, 0.005, 0.0085), mouth = rod(1.965, 2.196, 0.05, 2.14, 2.17, 0.02, 0.004, 0.006), cleft = rod(2.135, 2.24, 0, 2.145, 2.16, 0, 0.005, 0.007);
const socket = ball(EYE[0] + 0.006, EYE[1], EYE[2] + 0.012, 0.036, 0.026, 0.02), lidded = ball(EYE[0], EYE[1], EYE[2] - 0.004, 0.0295, 0.0295, 0.0295);
const opening = ball(EYE[0] + 0.003, EYE[1] - 0.003, EYE[2] + 0.028, 0.0235, 0.0125, 0.03);
const ear = (x, y, s) => {
  // A small leaf, curled forward, set well back.
  const u = x - 1.585, v = y - 2.45, w = s - 0.062, along = u * -0.28 + v * 0.8 + w * 0.53, t = along / 0.1;
  const across = hypot(u + 0.28 * along, v - 0.8 * along, w - 0.53 * along);
  const d = across - 0.021 * max(0, sin(min(1, max(0, t * 0.9 + 0.1)) * PI)) ** 0.7;
  return max(cut(d, rod(1.607, 2.475, 0.078, 1.585, 2.535, 0.12, 0.009, 0.007)(x, y, s), 0.012), -along - 0.01, along - 0.103);
};
function head(x, y, z) {
  const s = abs(z);
  let d = join(skull(x, y, z * 1.06), jaw(x, y, z), 0.035);
  d = join(d, cheek(x, y, s), 0.05);
  d = join(d, lip(x, y, s), 0.03);
  d = join(d, chin(x, y, z), 0.022);
  d = join(d, brow(x, y, s), 0.03);
  d = join(d, bone(x, y, s), 0.03);
  d = cut(d, mouth(x, y, s), 0.014);
  d = cut(d, cleft(x, y, z), 0.014);
  d = cut(d, slit(x, y, s), 0.01);
  d = cut(d, socket(x, y, s), 0.022);
  d = join(d, cut(lidded(x, y, s), opening(x, y, s), 0.004), 0.007);
  return join(d, ear(x, y, s), 0.012);
}

/** How long the coat is here: on the hump, the nape, the throat and shoulders. */
function shag(x, y, z) {
  const hump = smooth(y, 1.86, 2.05) * smooth(-x, -0.5, -0.1) * (x < 0.5 ? 1 : 0);
  const throat = smooth(x, 0.72, 0.95) * smooth(-(y - 1.2 - max(0, x - 1.2) * 1.55), -0.1, 0.03) * smooth(-y, -2.1, -1.8);
  const nape = smooth(x, 0.8, 1) * smooth(y - 1.48 - max(0, x - 1.16) * 1.75, -0.03, 0.06) * smooth(-y, -2.42, -2.3);
  const poll = smooth(y, 2.43, 2.49) * smooth(-x, -1.72, -1.66);
  return min(1, max(hump, throat, 0.55 * nape, 0.7 * poll, 0.45 * smooth(y, 1.45, 1.7) * smooth(x, 0.3, 0.5) * smooth(-x, -0.9, -0.7)));
}
export function animal(x, y, z) {
  let d = 9;
  if (x < 1.5) d = trunk(x, y, z);
  if (x > 0.35) d = join(d, neckLine(x, y, z), 0.2);
  if (y < 1.75 && x < 0.95) d = join(d, legs(x, y, z), y > 1 ? 0.07 : 0.01);
  if (x > 1.4 && y > 1.9) d = join(d, head(x, y, z), 0.05);
  if (x < -0.8) d = join(d, tailbone(x, y, z), 0.05);
  if (d > 0.09 || d < -0.09) return d;
  const long = shag(x, y, z);
  return long > 0 ? d - long * (0.05 * wool(x, y, z) - 0.006) : d;
}

/** Sand above, cream below, dark where the coat is long and where it kneels. */
function coat(x, y, z, n) {
  const s = abs(z), long = shag(x, y, z), patch = noise(x * 3.1 + 7, y * 3.1, z * 3.1);
  let c = mixed([0.43, 0.285, 0.165, HIDE], [0.35, 0.215, 0.115, HIDE], smooth(y, 1.1, 1.9) * 0.7 + 0.5 * (patch - 0.5));
  c = mixed(c, [0.56, 0.43, 0.29, HIDE], smooth(-n.y, 0.1, 0.8) * smooth(y, 0.8, 1.1) * 0.7 + 0.35 * smooth(-s, -0.17, -0.11) * smooth(-y, -1.1, -0.9));
  c = mixed(c, [0.2, 0.112, 0.055, HIDE], long * (0.45 + 0.5 * wool(x, y, z)));
  const kneel = max(smooth(-hypot((x - 0.655) * 1.3, y - 0.61, (s - O) * 0.9), -0.075, -0.04), smooth(-hypot(x - 0.42, (y - 0.98) * 1.2, z), -0.15, -0.09), smooth(-hypot(x + 0.47, y - 1.0, s - 0.28), -0.1, -0.05) * 0.7);
  c = mixed(c, [0.15, 0.105, 0.08, HIDE], kneel * 0.85);
  if (x > 1.6 && y > 1.95) {
    const muzzle = smooth(x, 1.9, 2.07), rim = exp(-((hypot(x - EYE[0], (y - EYE[1]) * 1.5, (s - EYE[2]) * 0.8) / 0.03) ** 2));
    c = mixed(c, [0.47, 0.34, 0.23, HIDE], muzzle * 0.8);
    c = mixed(c, [0.09, 0.055, 0.04, HIDE], max(rim * 0.8, smooth(-slit(x, y, s), -0.009, -0.001), smooth(-mouth(x, y, s), -0.008, 0) * 0.9, smooth(-cleft(x, y, z), -0.006, 0.001) * 0.7));
  }
  if (y < 0.16) c = mixed(c, [0.17, 0.12, 0.09, HIDE], smooth(-y, -0.1, -0.03));
  return c;
}

/** Which bones hold each part of it, and how much. */
export function held(x, y, z) {
  const k = (x > 0.05 ? 0 : 2) + (z < 0 ? 1 : 0), leg = BONES.leg(k);
  if (x < -0.94 && abs(z) < 0.085 && y < 1.66 && y > 0.7) {
    const t = smooth(-x, 0.96, 1.05), low = smooth(-y, -1.34, -1.12);
    return [0, 1 - t, BONES.tail, t * (1 - low), BONES.tuft, t * low];
  }
  if (x > 0.72 && y > 1) {
    const a = smooth(x + 0.35 * (y - 1.3), 0.76, 1.14), b = smooth(y + 0.25 * (x - 1.4), 1.42, 1.86) * smooth(x, 1.25, 1.4), c = smooth(y + 0.3 * (x - 1.62), 2.14, 2.32);
    return [0, 1 - a, BONES.neck, a * (1 - b), BONES.crest, a * b * (1 - c), BONES.head, a * b * c];
  }
  const fore = k < 2, top = fore ? smooth(-y, -1.5, -1.08) * smooth(abs(z), 0.03, 0.16) : smooth(-y, -1.62, -1.12) * smooth(abs(z), 0.02, 0.13) * smooth(-x, 0.28, 0.5);
  if (top <= 0) return [0, 1];
  const [, j1, j2, j3] = fore ? JOINTS.fore : JOINTS.hind;
  const low = smooth(-y, -j3[1] - 0.035, -j3[1] + 0.035);
  if (fore) {
    const under = smooth(-y, -j1[1] - 0.085, -j1[1] + 0.085);
    return [0, 1 - top, leg, top * (1 - under), leg + 2, top * under * (1 - low), leg + 3, top * under * low];
  }
  // The thigh gives way to the gaskin along the line between its joints.
  const past = smooth((j1[1] - y) + 0.5 * (j1[0] - x), -0.12, 0.16), under = smooth(-y, -j2[1] - 0.075, -j2[1] + 0.075);
  const a = top * (1 - past), b = top * past * (1 - under), c = top * past * under * (1 - low), d = top * past * under * low;
  return d > 0 ? [leg + 1, b, leg + 2, c, leg + 3, d, 0, 1 - top] : [0, 1 - top, leg, a, leg + 1, b, leg + 2, c];
}

/** Where a level line from outside first meets the load: for hanging things on its side. */
const sideAt = (solid, x, y, s) => { let z = 0.75; for (let i = 0; i < 60; i++) { const d = solid(x, y, z * s); if (d < 0.002) break; z -= d * 0.8; } return z * s; };

// ── What it carries ──
/** How wide a turned pot is at a height. */
const girth = (pot, y) => { const i = Math.max(2, pot.findIndex((p, k) => k > 1 && p[1] >= y)), [ra, ya] = pot[i - 1], [rb, yb] = pot[i]; return ra + (rb - ra) * (y - ya) / (yb - ya || 1); };
function load(f, fine) {
  const q = fine ? 1 : 2.4, rng = dice(5), ring = (x, y, z, r, tilt, build) => f.under(new THREE.Matrix4().makeTranslation(x, y, z).multiply(new THREE.Matrix4().makeRotationZ(tilt)), build);
  f.rig(() => [0, 1]);
  const body = (x, y, z) => trunk(x, y, z) - (shag(x, y, z) > 0 ? 0.02 : 0);
  // A woven blanket under a saddlecloth: bands, lozenges and a fringe.
  const cloths = [
    { off: 0.022, half: 0.6, low: 1.13, ground: PAINT.madder, band: PAINT.saffron, dark: PAINT.indigo },
    { off: 0.042, half: 0.43, low: 1.34, ground: PAINT.indigo, band: PAINT.madder, dark: PAINT.linen },
  ];
  const cloth = ({ off, half, low }) => (x, y, z) => {
    const fall = max(0, 1.66 - y), puck = noise(x * 7, y * 2.2, z * 3) - 0.5;
    const d = body(x, y, z) - off - fall * (0.05 * sin(x * 21 + 2 * sin(x * 7 + y * 2)) ** 3 + 0.06 * puck + 0.03) - 0.006 * puck;
    return max(d, abs(x + 0.1) - half - 0.012 * sin(y * 9), low + 0.018 * sin(x * 9) - y);
  };
  for (const kind of cloths) {
    const { ground, band, dark, half, low, off } = kind, solid = cloth(kind);
    f.paint([...ground.slice(0, 3), 17]);
    // Along the back, and over it by arc length.
    skin(f, solid, [-0.78, low - 0.06, -0.62, 0.58, 2.36, 0.62], 0.021 * q,
      (x, y, z) => [max(0, 1.5 - y) * 0.35, min(half - abs(x + 0.1), y - low), x + 0.1, Math.sign(z) * (y > 1.9 ? abs(z) : 0.3 + (1.9 - y) * 1.06)],
      (x, y, z) => body(x, y, z) < off - 0.02 || (half > 0.5 && abs(x + 0.1) < 0.4 && y > 1.37));
    if (!fine) continue;
    for (const s of [-1, 1]) for (let i = 0; i < 46; i++) {
      const x = -0.1 - half + 0.02 + (2 * half - 0.04) * i / 45, z = sideAt(solid, x, low + 0.035, s), long = 0.055 + 0.02 * rng();
      f.paint(i % 3 ? band : dark).tube([v3(x, low + 0.03, z), v3(x + 0.004 * rng(), low, z + 0.004 * s), v3(x + 0.016 * (rng() - 0.5), low - long, z - 0.004 * s)], (t) => 0.0042 + 0.0035 * t, 5, true);
    }
  }
  // The pack frame: crossed ash poles before and behind the hump, lashed.
  f.paint(PAINT.timber);
  for (const x of [-0.46, 0.28]) for (const s of [-1, 1]) f.tube([v3(x, 1.62, 0.43 * s), v3(x * 0.9, 2.06, 0.25 * s), v3(x * 0.78, 2.5, -0.05 * s)], (t) => 0.029 - 0.006 * t, 9, true);
  for (const s of [-1, 1]) for (const [y, z] of [[1.74, 0.395], [2.02, 0.285]]) f.tube([v3(-0.58, y, z * s), v3(-0.1, y + 0.006, (z + 0.01) * s), v3(0.4, y, z * s)], 0.021, 8, true);
  f.paint(PAINT.rope);
  for (const x of [-0.46, 0.28]) for (const s of [-1, 1]) for (const [y, z] of [[1.74, 0.395], [2.02, 0.285], [2.4, 0]]) for (let k = 0; k < (fine ? 4 : 1); k++) ring(x * (1 - (y - 1.7) * 0.25), y + 0.014 * (k - 1.5), z * s, 0, 0.3 * (k % 2 ? 1 : -1), () => f.lathe(Array.from({ length: 6 }, (_, i) => [0.033 + 0.006 * cos(i / 5 * tau), 0.006 * sin(i / 5 * tau)]), 10));
  // Girth and breast strap.
  f.paint([0.13, 0.075, 0.042, HORN]);
  for (const at of [-0.34, 0.24]) skin(f, (x, y, z) => max(body(x, y, z) - 0.014, abs(x - at - 0.06 * (1.4 - y)) - 0.026, y - 1.4, 0.9 - y), [at - 0.1, 0.88, -0.46, at + 0.14, 1.44, 0.46], 0.0135 * q, null, (x, y, z) => body(x, y, z) < 0.004);

  // Oil jars in rope nets, and a goatskin of water on each side.
  for (const s of [-1, 1]) {
    for (const x of [-0.36, 0.08]) {
      const jar = [[0, 0.0], [0.055, 0.0], [0.09, 0.022], [0.14, 0.1], [0.168, 0.2], [0.172, 0.28], [0.15, 0.37], [0.1, 0.445], [0.062, 0.485], [0.052, 0.52], [0.058, 0.548], [0.076, 0.56], [0.076, 0.574], [0.055, 0.578], [0.045, 0.56], [0.043, 0.52]];
      f.paint((px, py) => { const ring = smooth(sin(py * 190), 0.2, 0.9) * 0.1, soot = smooth(py, 1.5, 1.72); return [0.46 - 0.2 * soot - ring * 0.5, 0.235 - 0.09 * soot - ring * 0.3, 0.15 - 0.05 * soot - ring * 0.2, 0]; });
      f.at(x, 1.19, 0.575 * s, 0, () => f.lathe(jar, fine ? 36 : 14), 0, -0.07 * s);
      f.paint([0.3, 0.2, 0.12, CLOTH]).at(x, 1.745, 0.555 * s, 0, () => f.lathe([[0.06, -0.012], [0.068, 0], [0.058, 0.02], [0.03, 0.034], [0, 0.038]], 14));
      if (fine) {
        f.paint(PAINT.rope);
        for (let k = 0; k < 8; k++) for (const way of [1, -1]) f.tube(Array.from({ length: 10 }, (_, i) => { const t = i / 9, y = 0.02 + 0.44 * t, r = girth(jar, y) + 0.005, a = k / 8 * tau + way * t * 0.8; return v3(x + r * cos(a), 1.19 + y, 0.575 * s + r * sin(a) + 0.07 * s * (y - 0.1) * -1); }), 0.0042, 5);
      }
      for (const dx of [-0.07, 0.07]) f.paint(PAINT.rope).tube([v3(x + dx, 1.64, 0.55 * s), v3(x + dx * 0.5, 1.72, 0.49 * s), v3(x + dx * 0.3, 1.76, 0.4 * s)], 0.0085, 6);
    }
    // The skin: a whole goat's, tied at neck and legs, sagging with water.
    const sag = all(0.07, ball(0.37, 1.45, 0.47 * s, 0.13, 0.2, 0.095), ball(0.35, 1.32, 0.475 * s, 0.14, 0.13, 0.11), rod(0.4, 1.6, 0.46 * s, 0.43, 1.74, 0.42 * s, 0.045, 0.03), rod(0.28, 1.26, 0.48 * s, 0.22, 1.19, 0.5 * s, 0.035, 0.02), rod(0.44, 1.25, 0.48 * s, 0.5, 1.185, 0.5 * s, 0.035, 0.02));
    f.paint((x, y, z) => { const t = noise(x * 14, y * 14, z * 14); return [0.13 + 0.07 * t, 0.07 + 0.04 * t, 0.04 + 0.022 * t, HORN]; });
    skin(f, (x, y, z) => sag(x, y, z) - 0.006 * sin(y * 46 + 5 * noise(x * 9, y * 9, z * 9)) * smooth(y, 1.42, 1.62) - 0.008 * noise(x * 16, y * 16, z * 16), [0.14, 1.12, s > 0 ? 0.32 : -0.64, 0.58, 1.8, s > 0 ? 0.64 : -0.32], 0.016 * q);
  }
  // On top: a bale of linen roped down, a rolled rug, and the lamp on its crook.
  f.paint((x, y, z) => { const t = noise(x * 5, y * 5, z * 5); return [0.5 + 0.12 * t, 0.41 + 0.1 * t, 0.29 + 0.07 * t, CLOTH]; });
  const bale = all(0.06, ball(0.04, 2.4, 0, 0.27, 0.15, 0.27), ball(0.18, 2.34, 0.1, 0.16, 0.13, 0.19), ball(-0.06, 2.45, -0.07, 0.19, 0.12, 0.2));
  skin(f, (x, y, z) => { const t = noise(x * 8, y * 8, z * 8); return bale(x, y, z) - 0.03 * abs(sin(x * 13 + 5 * t)) * (0.4 + 0.6 * t) + 0.03 * max(0, 1 - abs(abs(x - 0.06) - 0.1) * 45); }, [-0.36, 2.16, -0.36, 0.44, 2.66, 0.36], 0.018 * q);
  f.paint(PAINT.rope);
  for (const x of [-0.04, 0.16]) f.tube(Array.from({ length: 15 }, (_, i) => { const a = PI * i / 14, z = 0.285 * cos(a); let y = 2.72; for (let k = 0; k < 40 && bale(x, y, z) > 0.008 && y > 2.16; k++) y -= max(0.004, bale(x, y, z) * 0.7); return v3(x, max(2.2, y), z); }), 0.0095, 6);
  f.paint((x, y, z) => (abs(abs(z) - 0.3) < 0.03 || abs(abs(z) - 0.14) < 0.018 ? PAINT.madder : abs(abs(z) - 0.22) < 0.022 ? PAINT.indigo : [0.38, 0.24, 0.12, CLOTH]));
  skin(f, (x, y, z) => { const r = hypot(x + 0.36, y - 2.53), a = Math.atan2(y - 2.53, x + 0.36); return max(r - 0.108 - 0.006 * sin(r * 200 - a) - 0.012 * (noise(z * 9, a * 2, 1) - 0.5) + 0.02 * max(0, 1 - abs(abs(z) - 0.26) * 40), abs(z) - 0.45 + 0.012 * sin(a * 3)); }, [-0.52, 2.36, -0.5, -0.2, 2.69, 0.5], 0.0155 * q);
  f.paint(PAINT.timber).tube([v3(-0.5, 1.72, 0.2), v3(-0.56, 2.3, 0.1), v3(-0.6, 2.78, 0.02), v3(-0.6, 3.02, 0), v3(-0.57, 3.12, 0), v3(-0.5, 3.155, 0), v3(-0.44, 3.11, 0)], (t) => 0.02 - 0.008 * t, 8, true);
  f.paint(PAINT.brass).at(-0.44, 2.78, 0, 0, () => {
    f.lathe([[0, 0], [0.05, 0], [0.058, 0.012], [0.046, 0.026], [0.03, 0.03]], 20).lathe([[0.05, 0.15], [0.064, 0.158], [0.044, 0.19], [0.02, 0.21], [0.01, 0.226], [0.01, 0.3]], 20);
    for (let k = 0; k < 5; k++) { const a = k / 5 * tau; f.tube([v3(0.046 * cos(a), 0.022, 0.046 * sin(a)), v3(0.054 * cos(a), 0.09, 0.054 * sin(a)), v3(0.046 * cos(a), 0.156, 0.046 * sin(a))], 0.003, 5); }
  });
}

// Halter, brow tassels, and a collar of bells low on the neck.
function tack(f, fine) {
  const strap = [0.36, 0.055, 0.035, CLOTH], rng = dice(9), q = fine ? 1 : 2;
  f.rig(held);
  const band = (along, at, width, box, off = 0.005) => skin(f, (x, y, z) => max(animal(x, y, z) - off, abs(along(x, y, z) - at) - width), box, 0.0075 * q, null, (x, y, z) => animal(x, y, z) < off * 0.3);
  f.paint((x, y) => (((x * 31 + y * 47) % 1 + 1) % 1 < 0.3 ? PAINT.saffron : strap));
  const noseband = (x, y) => x * 0.94 - y * 0.34, headband = (x, y) => x * 0.83 + y * -0.56;
  band(noseband, 1.94 * 0.94 - 2.25 * 0.34, 0.0095, [1.84, 2.1, -0.11, 2.05, 2.38, 0.11]);
  band(headband, 1.655 * 0.83 - 2.36 * 0.56, 0.0095, [1.5, 2.12, -0.13, 1.85, 2.56, 0.13]);
  band((x, y) => y + 0.36 * x, 2.305 + 0.36 * 1.8, 0.008, [1.72, 2.2, -0.13, 1.96, 2.39, 0.13]);
  const tassel = (x, y, z, size, coat) => {
    f.paint(PAINT.brass).at(x, y, z, 0, () => f.lathe([[0, 0.006 * size], [0.008 * size, 0.003 * size], [0.01 * size, -0.006 * size], [0.007 * size, -0.012 * size]], 9));
    f.paint(coat);
    for (let k = 0; k < (fine ? 11 : 4); k++) { const a = k * 2.4, r = 0.004 * size * Math.sqrt(k / 3); f.tube([v3(x + r * cos(a), y - 0.01 * size, z + r * sin(a)), v3(x + 1.9 * r * cos(a), y - 0.035 * size, z + 1.9 * r * sin(a)), v3(x + 2.3 * r * cos(a) + 0.003 * rng(), y - (0.07 + 0.012 * rng()) * size, z + 2.3 * r * sin(a))], 0.0028 * size, 4); }
  };
  for (const s of [-1, 1]) tassel(1.93, 2.2, 0.064 * s, 1.1, PAINT.madder), tassel(1.7, 2.29, 0.096 * s, 1.5, PAINT.saffron);
  // The collar, where the neck is lowest.
  const round = (a, drop = 0) => { const y = 1.315 + 0.2 * cos(a) - drop, x = 1.135 + 0.1 * cos(a), z = 0.15 * sin(a); let k = 1; for (let i = 0; i < 24; i++) { const d = animal(x, 1.315 + (y - 1.315) * k, z * k); if (abs(d - 0.016) < 0.002) break; k -= (d - 0.016) * 2.6; } return v3(x, 1.315 + (y - 1.315) * k, z * k); };
  const loop = Array.from({ length: 29 }, (_, i) => round(i / 28 * tau));
  f.paint((x, y, z) => (((Math.atan2(z, y - 1.3) * 5.1) % 1 + 1) % 1 < 0.5 ? PAINT.indigo : strap)).tube(loop, 0.016, 9);
  for (let k = 0; k < 9; k++) {
    const a = PI + (k - 4) * 0.33, c = round(a);
    if (k % 2) { tassel(c.x, c.y - 0.01, c.z, 1.7, k % 4 === 1 ? PAINT.saffron : PAINT.madder); continue; }
    f.paint(PAINT.brass).at(c.x, c.y - 0.066, c.z, 0, () => f.lathe([[0.03, 0], [0.034, -0.002], [0.029, 0.012], [0.022, 0.034], [0.012, 0.045], [0.004, 0.05], [0.004, 0.06]], 14), 0, 0, k === 4 ? 1.7 : 1);
  }
}

function build(fine) {
  const f = forge(), q = fine ? 1 : 2.1;
  f.rig(held).paint(coat);
  // One solid, skinned finely where the eye goes and coarsely where it does not.
  skin(f, animal, [-1.16, 0.84, -0.5, 1.78, 2.06, 0.5], 0.021 * q, null, (x, y, z) => (abs(x + 0.1) < 0.56 && y > 1.19 && abs(z) > 0) || (x > 1.2 && y > 2.03));
  skin(f, animal, [1.3, 1.99, -0.2, 2.2, 2.62, 0.2], fine ? 0.0082 : 0.022);
  for (const s of [-1, 1]) for (const x of [0.58, -0.78]) {
    skin(f, animal, [x - 0.2, 0.19, O * s - 0.15, x + 0.24, 0.9, O * s + 0.15], 0.0135 * q);
    skin(f, animal, [x - 0.16, -0.02, O * s - 0.15, x + 0.28, 0.225, O * s + 0.15], 0.0098 * q);
  }
  // Tail tuft, eyes and lashes.
  const rng = dice(3);
  f.paint([0.07, 0.042, 0.028, HIDE]);
  for (let k = 0; k < (fine ? 34 : 9); k++) { const a = k * 2.4, r = 0.006 * Math.sqrt(k / (fine ? 1 : 0.3)), l = 0.2 + 0.16 * rng(); f.tube([v3(-1.115 + r * 0.5 * cos(a), 1.22 - 0.002 * k, r * 0.5 * sin(a)), v3(-1.13 + r * cos(a), 1.1, r * sin(a)), v3(-1.12 + 0.9 * r * cos(a), 1.16 - l, 0.9 * r * sin(a))], (t) => 0.009 * (1 - 0.8 * t), 4); }
  for (const s of [-1, 1]) {
    f.paint((x, y, z) => { const r = hypot(x - EYE[0] - 0.004, y - EYE[1] + 0.002) / 0.0255; return hypot((x - EYE[0] - 0.004) * 0.7, (y - EYE[1] + 0.002) * 1.5) < 0.0085 ? [0.006, 0.005, 0.005, 16] : [0.09 - 0.05 * r, 0.042 - 0.024 * r, 0.018 - 0.01 * r, 16]; });
    skin(f, (x, y, z) => hypot(x - EYE[0], y - EYE[1], z - (EYE[2] - 0.004) * s) - 0.0262, [EYE[0] - 0.034, EYE[1] - 0.034, (EYE[2] - 0.004) * s - 0.034, EYE[0] + 0.034, EYE[1] + 0.034, (EYE[2] - 0.004) * s + 0.034], fine ? 0.0042 : 0.014);
    if (!fine) continue;
    f.paint([0.035, 0.022, 0.016, HIDE]);
    for (let k = 0; k < 15; k++) {
      const t = k / 14 * 2 - 1, x = EYE[0] + 0.003 + 0.023 * t, y = EYE[1] + 0.0085 * (1 - t * t) - 0.001, z = (EYE[2] + 0.0235 - 0.009 * t * t) * s;
      f.tube([v3(x, y, z), v3(x + 0.007 * t, y - 0.001, z + 0.014 * s), v3(x + 0.013 * t, y - 0.009, z + 0.025 * s)], (u) => 0.0013 * (1 - 0.7 * u), 4);
    }
  }
  load(f, fine);
  tack(f, fine);
  return f.geometry(occlusion(f, 0.05), true);
}

/** The camel for close shots, to be bent by bones. */
export const fineCamel = () => build(true);

/**
 * The same camel for the distance, cut into stiff pieces at its joints:
 * [[bone, geometry], …], so a train of them is a handful of draws.
 */
export function farCamel() {
  const whole = build(false), index = whole.index.array, bones = whole.attributes.skinIndex.array, weights = whole.attributes.skinWeight.array;
  const bins = new Map();
  const heavy = (i) => { let best = 0; for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + best]) best = k; return bones[i * 4 + best]; };
  for (let t = 0; t < index.length; t += 3) {
    const bone = heavy(index[t]), bin = bone < 6 ? 0 : bone;
    (bins.get(bin) ?? bins.set(bin, []).get(bin)).push(index[t], index[t + 1], index[t + 2]);
  }
  return [...bins].map(([bone, list]) => {
    const g = new THREE.BufferGeometry(), map = new Map(), own = list.map((i) => map.get(i) ?? map.set(i, map.size).get(i));
    for (const name of ["position", "normal", "paint", "cue"]) {
      const from = whole.attributes[name], to = new Float32Array(map.size * from.itemSize);
      for (const [i, j] of map) for (let c = 0; c < from.itemSize; c++) to[j * from.itemSize + c] = from.array[i * from.itemSize + c];
      g.setAttribute(name, new THREE.BufferAttribute(to, from.itemSize));
    }
    g.setIndex(own);
    return [bone, g];
  });
}

// ── How it walks ──
const WALK = 2.05, STANCE = 0.63, SLIDE = 0.3;
const A = new THREE.Matrix4(), T = new THREE.Matrix4(), axis = v3(0, 0, 1), spot = v3();
/** Turn about a joint by `angle` (z), then move the joint by (dx, dy). */
const swung = (out, [jx, jy], angle, dx = 0, dy = 0) => out.makeRotationAxis(axis, angle).setPosition(jx + dx - (jx * cos(angle) - jy * sin(angle)), jy + dy - (jx * sin(angle) + jy * cos(angle)), 0);
const reach = (a, b) => hypot(b[0] - a[0], b[1] - a[1]), heading = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);

/**
 * Pose it: fills `out` with a matrix for each bone, from the pose it was
 * sculpted in to where it is now. `gone` is metres walked; each foot is set
 * down on the sand that `under` gives and stays there while the body passes.
 */
export function poseCamel(out, frame, gone, seed, time, under = null) {
  const phase = gone / WALK + seed, a = phase * tau, still = gone ? 0 : 1, breath = sin(time * 1.1 + seed * 30);
  const bob = (1 - still) * 0.018 * cos(a * 2) - 0.03;
  // The whole animal rolls with its pace; the neck reaches and draws back.
  A.makeRotationFromEuler(new THREE.Euler((1 - still) * 0.035 * sin(a), 0, (1 - still) * 0.012 * sin(a * 2)));
  A.setPosition(0, bob + 1.4 - 1.4 * A.elements[5], -1.4 * A.elements[9] * -1);
  out[0].multiplyMatrices(frame, A);
  const nod = (1 - still) * 0.075 * sin(a * 2 + 0.6) + 0.02 * breath, look = still * 0.16 * sin(time * 0.23 + seed * 50);
  out[1].multiplyMatrices(out[0], swung(T, JOINTS.neck, 0.5 * nod));
  out[2].multiplyMatrices(out[1], swung(T, JOINTS.crest, -0.35 * nod));
  swung(T, JOINTS.head, -0.55 * nod + 0.03 * breath);
  out[3].multiplyMatrices(out[2], T);
  if (look) { A.makeRotationY(look).setPosition(JOINTS.head[0] * (1 - cos(look)), 0, JOINTS.head[0] * sin(look)); out[3].multiply(A); }
  const flick = 0.1 * sin(a + 1) * (1 - still) + 0.14 * sin(time * 1.9 + seed * 20) * max(0, sin(time * 0.31 + seed * 9));
  A.makeRotationX(flick).setPosition(0, JOINTS.tail[1] * (1 - cos(flick)), -JOINTS.tail[1] * sin(flick));
  out[4].multiplyMatrices(out[0], A);
  A.makeRotationX(flick * 1.4).setPosition(0, JOINTS.tuft[1] * (1 - cos(flick * 1.4)), -JOINTS.tuft[1] * sin(flick * 1.4));
  out[5].multiplyMatrices(out[4], A);

  const half = WALK * STANCE / 2;
  for (let k = 0; k < 4; k++) {
    // They pace: both legs of a side go together, the hind one a little before.
    const hind = k > 1, t = (((phase + (k & 1 ? 0.5 : 0) + (hind ? 0.1 : 0)) % 1) + 1) % 1, air = max(0, (t - STANCE) / (1 - STANCE));
    const J = hind ? JOINTS.hind : JOINTS.fore, [top, j1, j2, ankle] = J, leg = BONES.leg(k);
    let fore = t < STANCE ? half * (1 - 2 * t / STANCE) : half * (2 * air * air * (3 - 2 * air) - 1), up = 0.2 * sin(PI * air) ** 1.2, roll = 0;
    if (still) fore = (hind ? 0.05 : 0.07) * sin(seed * 40 + k * 2.1), up = 0;
    else {
      // The heel comes up before the toes do, and the foot lands nearly flat.
      const leaving = t < STANCE ? smooth(t / STANCE, 0.66, 1) : 1 - smooth(air, 0.1, 0.75);
      roll = -0.62 * leaving + 0.12 * (t > STANCE ? smooth(air, 0.6, 1) : 1 - smooth(t / STANCE, 0, 0.1));
      up += 0.085 * leaving;
    }
    let ground = 0;
    if (under) { spot.set(ankle[0] + fore, 0, SIDES[k] * O).applyMatrix4(frame); ground = under(spot.x, spot.z) - spot.y; }
    // Hip to fetlock in two lengths; behind, thigh and cannon keep one angle and the gaskin the other.
    const px = top[0] + SLIDE * fore, py = top[1] + bob, tx = ankle[0] + fore, ty = ankle[1] + up + ground;
    const rest = hind ? [top[0], top[1]] : top, a1 = hind ? [j1[0] - top[0] + ankle[0] - j2[0], j1[1] - top[1] + ankle[1] - j2[1]] : [j1[0] - top[0], j1[1] - top[1]];
    const b1 = hind ? [j2[0] - j1[0], j2[1] - j1[1]] : [ankle[0] - j1[0], ankle[1] - j1[1]], la = hypot(...a1), lb = hypot(...b1);
    const dx = tx - px, dy = ty - py, d = min(hypot(dx, dy), (la + lb) * 0.9995), line = Math.atan2(dy, dx), wide = Math.acos(max(-1, min(1, (la * la + d * d - lb * lb) / (2 * la * d))));
    const aim = line + wide, ta = aim - Math.atan2(a1[1], a1[0]);
    const ex = la * cos(aim), ey = la * sin(aim), tb = Math.atan2(d * sin(line) - ey, d * cos(line) - ex) - Math.atan2(b1[1], b1[0]);
    const turn = (v, angle) => [v[0] * cos(angle) - v[1] * sin(angle), v[0] * sin(angle) + v[1] * cos(angle)];
    out[leg].multiplyMatrices(frame, swung(T, rest, ta, px - rest[0], py - rest[1]));
    let at = turn([j1[0] - top[0], j1[1] - top[1]], ta);
    at = [px + at[0], py + at[1]];
    if (hind) {
      out[leg + 1].multiplyMatrices(frame, swung(T, j1, tb, at[0] - j1[0], at[1] - j1[1]));
      const g = turn(b1, tb);
      at = [at[0] + g[0], at[1] + g[1]];
      out[leg + 2].multiplyMatrices(frame, swung(T, j2, ta, at[0] - j2[0], at[1] - j2[1]));
      const c = turn([ankle[0] - j2[0], ankle[1] - j2[1]], ta);
      at = [at[0] + c[0], at[1] + c[1]];
    } else {
      out[leg + 1].copy(out[leg]);
      out[leg + 2].multiplyMatrices(frame, swung(T, j1, tb, at[0] - j1[0], at[1] - j1[1]));
      const c = turn(b1, tb);
      at = [at[0] + c[0], at[1] + c[1]];
    }
    out[leg + 3].multiplyMatrices(frame, swung(T, ankle, roll, at[0] - ankle[0], at[1] - ankle[1]));
  }
  return out;
}
export const BONE_COUNT = 22;
