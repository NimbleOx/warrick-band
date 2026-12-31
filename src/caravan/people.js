import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { forge, PAINT, shaded } from "./kit.js";

// Everyone in the story: the lamplighter with her flame, the beasts that
// carry her oil, the riders who walk beside the city, and the people at its
// rails. Metres; everybody is modelled facing +x with their feet at y = 0.
const P = {
  ...PAINT,
  skin: [0.3, 0.165, 0.1, 10], coat: [0.13, 0.15, 0.19, 5], wool: [0.42, 0.33, 0.23, 5], straw: [0.5, 0.36, 0.17, 2], boot: [0.09, 0.055, 0.035, 10],
  hide: [0.42, 0.28, 0.16, 12], dark: [0.12, 0.075, 0.045, 12],
};
const still = [0, 0, 0, 0];

/** A body of rings along a path: each ring is [x, y, z, half across (z), half along the normal]. */
function loft(f, rings, sides = 12, cues = null) {
  const made = rings.map(([x, y, z, wide, deep], i) => {
    const a = rings[Math.max(0, i - 1)], b = rings[Math.min(rings.length - 1, i + 1)];
    const along = v3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), side = v3(0, 0, 1), up = v3().crossVectors(side, along).normalize();
    side.crossVectors(along, up).normalize();
    return Array.from({ length: sides + 1 }, (_, k) => {
      const t = k / sides * tau, c = Math.cos(t), s = Math.sin(t);
      return [v3(x, y, z).addScaledVector(side, c * wide).addScaledVector(up, s * deep), v3().addScaledVector(side, c / wide).addScaledVector(up, s / deep).normalize()];
    });
  });
  for (let i = 0; i + 1 < made.length; i++) for (let k = 0; k < sides; k++) {
    const [a, b, c, d] = [made[i][k], made[i][k + 1], made[i + 1][k + 1], made[i + 1][k]];
    f.quad(a[0], d[0], c[0], b[0], [a[1], d[1], c[1], b[1]], cues && [cues[i], cues[i + 1], cues[i + 1], cues[i]]);
  }
}

// ── The lamplighter ──
// Built in pieces that turn about their joints; the coat hides the joins.
function lamplighter() {
  const part = (build) => { const f = forge(); build(f); return f.geometry(); };
  return {
    torso: part((f) => {
      f.paint(P.coat);
      // A quilted coat to the knee, belted, that swings as she walks.
      loft(f, [[0.02, 0.36, 0, 0.285, 0.27], [0.01, 0.62, 0, 0.235, 0.205], [0, 0.86, 0, 0.185, 0.15], [0, 0.96, 0, 0.165, 0.13], [0, 1.1, 0, 0.185, 0.135], [-0.01, 1.28, 0, 0.215, 0.13], [0, 1.4, 0, 0.17, 0.105], [0.01, 1.46, 0, 0.075, 0.07]], 32,
        [[1.1, 0, 0, 0], [0.5, 0, 0, 0], still, still, still, still, still, still]);
      f.paint(P.madder).at(0, 0.93, 0, 0, () => f.lathe([[0.172, 0], [0.18, 0.02], [0.18, 0.07], [0.168, 0.09]], 16));
      f.paint(P.wool);
      loft(f, [[0, 1.38, 0, 0.16, 0.13], [0.01, 1.45, 0, 0.125, 0.12], [0.015, 1.51, 0, 0.095, 0.1]], 24);
      // The scarf's end, thrown back over one shoulder.
      f.quad(v3(-0.1, 1.44, 0.03), v3(-0.1, 1.44, 0.14), v3(-0.2, 1.05, 0.16), v3(-0.2, 1.05, 0.06), null, [still, still, [1.2, 0, 0, 0], [1.2, 0, 0, 0]]);
      // Quilting, sewn in rows, and the edge the coat closes on.
      f.paint(shaded(P.coat, 0.62));
      for (const [y, w, d] of [[0.5, 0.258, 0.232], [0.66, 0.229, 0.197], [0.8, 0.201, 0.167], [1.06, 0.182, 0.137], [1.18, 0.201, 0.136], [1.3, 0.212, 0.131]]) f.at(0, y, 0, 0, () => loft(f, [[0, -0.006, 0, w, d], [0, 0, 0, w + 0.006, d + 0.006], [0, 0.006, 0, w, d]], 32));
      f.tube([v3(0.15, 1.36, 0.02), v3(0.145, 1.1, 0.03), v3(0.15, 0.9, 0.03), v3(0.23, 0.6, 0.04), v3(0.28, 0.38, 0.05)], 0.008, 6);
      f.paint(P.umber).box(-0.02, 0.86, 0.19, 0.16, 0.16, 0.07);
      f.paint(P.brass).at(0.11, 0.74, -0.17, 0, () => f.lathe([[0.045, 0], [0.05, 0.08], [0.02, 0.12], [0.015, 0.16]], 8));
      // The frame on her back: ash poles, a cistern of oil, a rolled blanket.
      f.paint(P.timber);
      for (const z of [-0.13, 0.13]) f.bar(v3(-0.17, 0.72, z), v3(-0.225, 1.5, z), 0.028);
      for (const y of [0.78, 1.12, 1.46]) f.bar(v3(-0.175 - (y - 0.78) * 0.074, y, -0.15), v3(-0.175 - (y - 0.78) * 0.074, y, 0.15), 0.024);
      f.paint(P.brass).at(-0.31, 0.96, 0, 0, () => f.lathe([[0, 0], [0.1, 0], [0.115, 0.03], [0.115, 0.1], [0.12, 0.105], [0.12, 0.125], [0.115, 0.13], [0.115, 0.28], [0.12, 0.285], [0.12, 0.3], [0.09, 0.36], [0.03, 0.39], [0.03, 0.42], [0.04, 0.425], [0.04, 0.45], [0, 0.45]], 28));
      f.paint(P.saffron).under(new THREE.Matrix4().makeTranslation(-0.27, 0.83, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), () => f.lathe([[0, -0.24], [0.085, -0.24], [0.09, -0.2], [0.09, 0.2], [0.085, 0.24], [0, 0.24]], 24));
      f.paint(P.rope).line(v3(-0.2, 1.3, 0.13), v3(0.1, 1.36, 0.11), 0.014).line(v3(-0.2, 1.3, -0.13), v3(0.1, 1.36, -0.11), 0.014).line(v3(0.1, 1.36, 0.11), v3(-0.16, 0.95, 0.15), 0.014).line(v3(0.1, 1.36, -0.11), v3(-0.16, 0.95, -0.15), 0.014);
    }),
    head: part((f) => {
      f.paint(P.skin);
      loft(f, [[0.01, -0.07, 0, 0.05, 0.052], [0.018, -0.02, 0, 0.05, 0.055], [0.034, 0.012, 0, 0.056, 0.07], [0.042, 0.045, 0, 0.066, 0.083], [0.042, 0.09, 0, 0.074, 0.092], [0.034, 0.135, 0, 0.076, 0.094], [0.022, 0.18, 0, 0.07, 0.086], [0.008, 0.225, 0, 0.035, 0.045]], 24);
      // Brow, nose, lips and chin: enough for the lamp to find.
      loft(f, [[0.118, 0.112, 0, 0.011, 0.01], [0.134, 0.085, 0, 0.0125, 0.013], [0.147, 0.06, 0, 0.0165, 0.014], [0.13, 0.048, 0, 0.012, 0.008]], 10);
      loft(f, [[0.108, 0.026, -0.022, 0.004, 0.006], [0.117, 0.028, 0, 0.007, 0.008], [0.108, 0.026, 0.022, 0.004, 0.006]].map(([x, y, z, w, d]) => [x, y, z, w, d]), 8);
      loft(f, [[0.085, -0.002, 0, 0.02, 0.016], [0.1, 0.002, 0, 0.018, 0.014], [0.108, 0.008, 0, 0.006, 0.006]], 10);
      f.paint(P.dark);
      for (const side of [-1, 1]) {
        f.tube([v3(0.112, 0.118, 0.014 * side), v3(0.115, 0.124, 0.034 * side), v3(0.098, 0.118, 0.052 * side)], 0.005, 6);
        f.tube([v3(0.113, 0.098, 0.018 * side), v3(0.114, 0.1, 0.03 * side), v3(0.103, 0.097, 0.044 * side)], 0.0042, 6);
      }
      loft(f, [[-0.015, 0.005, 0, 0.068, 0.062], [-0.034, 0.06, 0, 0.084, 0.078], [-0.036, 0.12, 0, 0.088, 0.086], [-0.022, 0.18, 0, 0.08, 0.086], [0, 0.22, 0, 0.05, 0.06]], 24);
      // One long plait.
      for (let i = 0; i < 9; i++) f.at(-0.105 - 0.03 * Math.sin(i * 0.35), 0.03 - i * 0.052, (i % 2 ? 0.009 : -0.009), 0, () => loft(f, [[0, 0.036, 0, 0.012, 0.012], [0, 0, 0, 0.03 - 0.0016 * i, 0.026 - 0.0014 * i], [0, -0.036, 0, 0.012, 0.012]], 10));
      f.paint(P.madder).at(-0.13, -0.42, 0, 0, () => loft(f, [[0, 0, 0, 0.02, 0.02], [0, -0.03, 0, 0.018, 0.018]], 10));
      // A wide straw hat, worn down at the back.
      f.paint(P.straw).at(-0.005, 0.16, 0, 0, () => f.lathe([[0.36, -0.06], [0.365, -0.05], [0.33, -0.026], [0.2, 0.012], [0.112, 0.024], [0.106, 0.06], [0.1, 0.105], [0.078, 0.128], [0, 0.134]], 44).lathe([[0, 0.004], [0.11, 0.004], [0.2, 0], [0.33, -0.036], [0.36, -0.06]], 44), 0.12);
      for (let k = 1; k < 8; k++) f.at(-0.005, 0.16, 0, 0, () => f.lathe([[0.12 + k * 0.03, 0.026 - k * k * 0.0011], [0.124 + k * 0.03, 0.03 - k * k * 0.0011], [0.128 + k * 0.03, 0.0255 - k * k * 0.0011]], 44), 0.12);
      f.paint(P.madder).at(-0.005, 0.182, 0, 0, () => f.lathe([[0.114, 0], [0.112, 0.036]], 32), 0.12);
    }),
    thigh: part((f) => { f.paint(P.umber); loft(f, [[0, 0, 0, 0.085, 0.095], [0, -0.22, 0, 0.078, 0.085], [0, -0.44, 0, 0.06, 0.064]], 18); }),
    shin: part((f) => {
      f.paint(P.wool);
      loft(f, [[0, 0.02, 0, 0.058, 0.062], [-0.01, -0.14, 0, 0.06, 0.066], [0, -0.36, 0, 0.044, 0.05]], 18);
      f.paint(P.boot);
      loft(f, [[0, -0.26, 0, 0.056, 0.06], [0, -0.38, 0, 0.052, 0.06], [0.03, -0.45, 0, 0.05, 0.05]], 10);
      f.box(0.055, -0.5, 0, 0.27, 0.07, 0.1, 0.12, true);
    }),
    arm: part((f) => { f.paint(P.coat); loft(f, [[0, 0.03, 0, 0.06, 0.065], [0, -0.14, 0, 0.055, 0.058], [0, -0.29, 0, 0.047, 0.05]], 20); }),
    fore: part((f) => {
      f.paint(P.coat);
      loft(f, [[0, 0.02, 0, 0.05, 0.052], [0, -0.13, 0, 0.048, 0.05], [0, -0.22, 0, 0.052, 0.055]], 20);
      f.paint(P.skin);
      loft(f, [[0, -0.2, 0, 0.024, 0.026], [0.003, -0.24, 0, 0.022, 0.034], [0.008, -0.285, 0, 0.017, 0.043], [0.012, -0.305, 0, 0.012, 0.04]], 14);
      // Fingers closed on the ring, and a thumb over them.
      for (let k = 0; k < 4; k++) f.tube([v3(-0.02 + k * 0.021, -0.295, 0.004), v3(-0.02 + k * 0.021, -0.328, 0.014), v3(-0.02 + k * 0.021, -0.334, -0.008), v3(-0.02 + k * 0.021, -0.312, -0.016)], 0.0095, 7, true);
      f.tube([v3(0.045, -0.25, -0.004), v3(0.056, -0.285, -0.014), v3(0.03, -0.312, -0.022)], 0.011, 7, true);
    }),
    // Her lamp: a brass cage with a flame in it, on a ring.
    lamp: part((f) => {
      f.paint(P.brass).lathe([[0, -0.36], [0.085, -0.36], [0.09, -0.33], [0.06, -0.3], [0, -0.3]], 24, { sharp: true }).lathe([[0.075, -0.13], [0.09, -0.115], [0.05, -0.06], [0.018, -0.04], [0, -0.03]], 24);
      for (let k = 0; k < 5; k++) { const a = k / 5 * tau; f.bar(v3(0.072 * Math.cos(a), -0.32, 0.072 * Math.sin(a)), v3(0.072 * Math.cos(a), -0.12, 0.072 * Math.sin(a)), 0.009); }
      f.under(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => f.lathe(Array.from({ length: 9 }, (_, i) => [0.04 + 0.006 * Math.cos(i / 8 * tau), 0.006 * Math.sin(i / 8 * tau)]), 14));
    }),
    // The long pole she lights lamps with, carried like a staff.
    pole: part((f) => { f.paint(P.timber).tube([v3(0, -1.15, 0), v3(0, 0.2, 0), v3(0, 1.05, 0)], (t) => 0.017 - 0.004 * t, 7); f.paint(P.brass).tube([v3(0, 1.02, 0), v3(0, 1.14, 0), v3(0.05, 1.19, 0)], 0.016, 7, true); }),
  };
}

// ── The beasts ──
// Long in the leg and neck, one low hump under the load.
function beast() {
  const body = forge(), upper = forge(), lower = forge();
  body.paint(P.hide);
  loft(body, [[-1.02, 1.5, 0, 0.05, 0.06], [-0.95, 1.52, 0, 0.24, 0.27], [-0.72, 1.52, 0, 0.34, 0.4], [-0.35, 1.56, 0, 0.36, 0.46], [0, 1.58, 0, 0.37, 0.5], [0.35, 1.5, 0, 0.35, 0.46], [0.68, 1.46, 0, 0.29, 0.37], [0.9, 1.5, 0, 0.19, 0.27], [1, 1.52, 0, 0.1, 0.14]], 22);
  loft(body, [[-0.5, 1.86, 0, 0.2, 0.12], [-0.22, 2.04, 0, 0.2, 0.2], [0.02, 2.16, 0, 0.14, 0.17], [0.24, 2.02, 0, 0.17, 0.18], [0.44, 1.8, 0, 0.14, 0.12]], 10);
  loft(body, [[0.78, 1.5, 0, 0.17, 0.25], [1.06, 1.34, 0, 0.135, 0.19], [1.34, 1.42, 0, 0.11, 0.15], [1.52, 1.72, 0, 0.095, 0.12], [1.6, 2.06, 0, 0.09, 0.105], [1.66, 2.3, 0, 0.085, 0.1]], 18);
  loft(body, [[1.56, 2.3, 0, 0.06, 0.07], [1.62, 2.36, 0, 0.105, 0.12], [1.78, 2.36, 0, 0.1, 0.12], [1.95, 2.3, 0, 0.075, 0.085], [2.1, 2.24, 0, 0.07, 0.075], [2.16, 2.21, 0, 0.03, 0.04]], 16);
  body.paint(P.dark);
  for (const s of [-1, 1]) loft(body, [[1.6, 2.42, 0.08 * s, 0.03, 0.02], [1.56, 2.5, 0.12 * s, 0.03, 0.015], [1.54, 2.55, 0.13 * s, 0.006, 0.006]], 6);
  loft(body, [[-1, 1.56, 0, 0.03, 0.03], [-1.1, 1.3, 0, 0.022, 0.022], [-1.09, 0.95, 0, 0.04, 0.04], [-1.08, 0.8, 0, 0.01, 0.01]], 6);
  loft(body, [[1.02, 1.18, 0, 0.05, 0.06], [1.24, 1.24, 0, 0.05, 0.07], [1.44, 1.46, 0, 0.04, 0.05]], 6);
  // The load: a blanket, a saddle, oil jars either side and a roll across.
  body.paint(P.madder);
  loft(body, [[-0.62, 1.64, 0, 0.41, 0.42], [0.42, 1.66, 0, 0.42, 0.44]], 24);
  body.paint(P.saffron);
  for (const x of [-0.6, 0.38]) loft(body, [[x, 1.65, 0, 0.418, 0.43], [x + 0.06, 1.65, 0, 0.42, 0.435]], 16);
  body.paint(P.timber);
  for (const x of [-0.5, 0.34]) for (const s of [-1, 1]) body.bar(v3(x, 1.72, 0.44 * s), v3(x * 0.8, 2.42, 0.1 * s), 0.05).bar(v3(-0.55, 1.78, 0.46 * s), v3(0.4, 1.78, 0.46 * s), 0.045);
  for (const s of [-1, 1]) {
    for (const x of [-0.36, 0.14]) {
      body.paint(shaded(P.rose, 0.9)).at(x, 1.16, 0.58 * s, 0, () => body.lathe([[0.06, 0], [0.16, 0.12], [0.19, 0.3], [0.14, 0.48], [0.06, 0.56], [0.075, 0.62]], 12));
      body.paint(P.rope).line(v3(x, 1.76, 0.5 * s), v3(x, 1.5, 0.66 * s), 0.014);
    }
  }
  body.paint(P.indigo).under(new THREE.Matrix4().makeTranslation(-0.1, 2.44, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), () => body.lathe([[0, -0.5], [0.13, -0.5], [0.15, -0.44], [0.15, 0.44], [0.13, 0.5], [0, 0.5]], 12));
  body.paint(P.linen).at(0.2, 2.34, 0, 0, () => body.lathe([[0, 0], [0.2, 0.05], [0.22, 0.2], [0.08, 0.34], [0, 0.34]], 10));
  body.paint(P.timber).bar(v3(-0.5, 2, 0), v3(-0.62, 3.05, 0), 0.03).bar(v3(-0.62, 3, 0), v3(-0.44, 3.05, 0), 0.02);
  body.paint(P.brass).at(-0.44, 2.78, 0, 0, () => body.lathe([[0.05, 0], [0.055, 0.02], [0, 0.02]], 8).lathe([[0.055, 0.15], [0.02, 0.2], [0, 0.22]], 8));
  body.paint(P.rope).line(v3(2, 2.26, 0.06), v3(2.7, 1.5, 0), 0.012, 0.14);
  upper.paint(P.hide);
  loft(upper, [[0, 0.14, 0, 0.1, 0.17], [0, -0.1, 0, 0.1, 0.14], [0.01, -0.42, 0, 0.07, 0.085], [0, -0.62, 0, 0.07, 0.08]], 10);
  lower.paint(P.hide);
  loft(lower, [[0, 0.05, 0, 0.066, 0.075], [0, -0.1, 0, 0.05, 0.055], [0, -0.5, 0, 0.04, 0.045], [0.02, -0.66, 0, 0.055, 0.06]], 9);
  lower.paint(P.dark);
  loft(lower, [[0.02, -0.64, 0, 0.055, 0.06], [0.05, -0.72, 0, 0.09, 0.1], [0.06, -0.76, 0, 0.1, 0.12]], 9);
  return { body: body.geometry(), upper: upper.geometry(), lower: lower.geometry() };
}
const HIPS = [[0.72, 1.38, 0.2], [0.72, 1.38, -0.2], [-0.78, 1.38, 0.2], [-0.78, 1.38, -0.2]];

// ── Townsfolk ──
function folk(which) {
  const f = forge(), rng = dice(17 + which * 31);
  const robe = [P.madder, P.indigo, P.linen, P.saffron, P.moss, P.plum][which], wrap = [P.linen, P.saffron, P.madder, P.indigo, P.linen, P.umber][which];
  const tall = 0.92 + 0.12 * rng();
  f.at(0, 0, 0, 0, () => {
    f.paint(shaded(robe, 1.1));
    loft(f, [[0, 0.02, 0, 0.23, 0.21], [0, 0.5, 0, 0.19, 0.17], [0, 0.95, 0, 0.165, 0.135], [0, 1.3, 0, 0.21, 0.13], [0, 1.44, 0, 0.09, 0.08]], 9, [[0.6, 0, 0, 0], [0.2, 0, 0, 0], still, still, still]);
    f.paint(P.skin);
    loft(f, [[0.01, 1.42, 0, 0.055, 0.055], [0.02, 1.55, 0, 0.075, 0.09], [0.01, 1.66, 0, 0.055, 0.065]], 8);
    f.paint(wrap);
    if (which % 2) loft(f, [[-0.02, 1.5, 0, 0.09, 0.1], [-0.02, 1.62, 0, 0.115, 0.12], [-0.01, 1.71, 0, 0.09, 0.1], [0, 1.75, 0, 0.02, 0.02]], 9);
    else loft(f, [[-0.04, 1.36, 0, 0.17, 0.13], [-0.035, 1.52, 0, 0.11, 0.105], [-0.02, 1.68, 0, 0.09, 0.1], [0, 1.74, 0, 0.02, 0.02]], 9);
    // Hands on the rail, folded, or shading the eyes.
    f.paint(robe);
    const reach = which === 2 ? [[0, 1.34, 0.19], [0.18, 1.3, 0.26], [0.13, 1.64, 0.12]] : which % 3 ? [[0, 1.34, 0.19], [0.06, 1.08, 0.24], [0.33, 1.04, 0.2]] : [[0, 1.34, 0.19], [0.02, 1.06, 0.23], [0.18, 1.02, 0.03]];
    for (const s of which === 2 ? [1] : [-1, 1]) f.tube(reach.map(([x, y, z]) => v3(x, y, z * s)), (t) => 0.06 - 0.025 * t, 6);
  }, 0, 0, tall);
  return f.geometry();
}

export function createPeople(solid, matter, city, walker) {
  const m = new THREE.Matrix4(), n = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = v3(), one = v3(1, 1, 1);
  // Her.
  const her = new THREE.Group();
  const pieces = lamplighter();
  const mesh = (geometry) => { const made = new THREE.Mesh(geometry, matter); made.frustumCulled = false; return made; };
  const bones = {};
  const bone = (name, geometry, parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); if (geometry) b.add(mesh(geometry)); parent.add(b); bones[name] = b; return b; };
  const hips = bone("hips", null, her, 0, 0, 0), torso = bone("torso", pieces.torso, hips, 0, 0, 0);
  bone("head", pieces.head, torso, 0.01, 1.52, 0);
  for (const [s, z] of [["L", -1], ["R", 1]]) {
    const thigh = bone(`thigh${s}`, pieces.thigh, hips, 0, 0.93, 0.085 * z);
    bone(`shin${s}`, pieces.shin, thigh, 0, -0.44, 0);
    const arm = bone(`arm${s}`, pieces.arm, torso, 0, 1.36, 0.215 * z);
    bone(`fore${s}`, pieces.fore, arm, 0, -0.29, 0);
  }
  const lampHook = bone("lamp", pieces.lamp, bones.foreL, 0.02, -0.33, 0);
  bone("pole", pieces.pole, bones.foreR, 0.015, -0.29, 0);
  solid.add(her);

  // The beasts: hers, and the train that keeps pace with the city.
  const BEASTS = 22, animal = beast();
  const herd = (geometry, count) => { const made = new THREE.InstancedMesh(geometry, matter, count); made.frustumCulled = false; made.instanceMatrix.setUsage(THREE.DynamicDrawUsage); solid.add(made); return made; };
  const bodies = herd(animal.body, BEASTS), uppers = herd(animal.upper, BEASTS * 4), lowers = herd(animal.lower, BEASTS * 4);

  // Townsfolk, on the hull; and a few on foot with the train.
  const KINDS = 6, DROVERS = 14;
  const crowd = Array.from({ length: KINDS }, (_, which) => {
    const at = city.stands.filter((_, i) => i % KINDS === which);
    const made = new THREE.InstancedMesh(folk(which), matter, at.length);
    at.forEach(([x, y, z, yaw], i) => made.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw - Math.PI / 2, 0)), one)));
    made.frustumCulled = false;
    walker.root.add(made);
    return made;
  });
  const drovers = herd(folk(4), DROVERS);

  // The basket she is hauled up in, and its rope.
  const wicker = forge();
  wicker.paint(P.timber).lathe([[0, 0], [1.05, 0], [1.2, 0.5], [1.22, 1.05], [1.28, 1.1], [1.12, 1.1], [1.02, 0.1], [0, 0.1]], 16);
  for (let k = 0; k < 14; k++) { const a = k / 14 * tau; wicker.paint(k % 2 ? P.umber : P.straw).bar(v3(1.08 * Math.cos(a), 0, 1.08 * Math.sin(a)), v3(1.26 * Math.cos(a), 1.08, 1.26 * Math.sin(a)), 0.07); }
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * tau; wicker.paint(P.rope).line(v3(1.2 * Math.cos(a), 1.1, 1.2 * Math.sin(a)), v3(0, 3.6, 0), 0.025); }
  const basket = mesh(wicker.geometry()), fall = forge();
  fall.paint(P.rope).line(v3(), v3(0, 1, 0), 0.035);
  const rope = mesh(fall.geometry());
  solid.add(basket, rope);

  const flame = v3();
  let beasts = 0, walkers = 0;
  function begin() {
    beasts = walkers = 0;
    her.visible = basket.visible = rope.visible = false;
  }
  /**
   * Put her somewhere. `stride` is metres walked (it drives her legs),
   * `pose`: walk, stand, raise (the lamp held high), climb, shelter (bent
   * round the flame), offer (the flame put to the wick). `tilt` leans her
   * with the ground. `base`, if given, is a frame she stands in.
   */
  function place({ at, yaw = 0, stride = 0, pose = "walk", lift = 1, time = 0, base = null, wind = 0 }) {
    her.visible = true;
    her.position.set(...(at.isVector3 ? at.toArray() : at));
    her.rotation.set(0, yaw, 0);
    if (base) {
      her.updateMatrix();
      m.multiplyMatrices(base, her.matrix).decompose(her.position, her.quaternion, p);
    }
    const going = pose === "walk" || pose === "climb";
    const a = stride / (pose === "climb" ? 0.62 : 0.74) * Math.PI, s = Math.sin(a), c = Math.cos(a), b = bones;
    const step = going ? (pose === "climb" ? 0.62 : 0.5) : 0;
    hips.position.y = going ? 0.02 * Math.cos(a * 2) - 0.03 : -0.01;
    for (const [k, sign] of [["L", 1], ["R", -1]]) {
      const swing = s * sign, back = Math.max(0, c * sign);
      b[`thigh${k}`].rotation.z = step * swing + (pose === "climb" ? 0.35 : 0.04) + (pose === "shelter" ? 0.16 * (k === "L" ? 1.6 : 0.2) : 0);
      b[`shin${k}`].rotation.z = -step * 1.7 * back - (pose === "climb" ? 0.4 : 0.06) - (pose === "shelter" ? 0.22 : 0);
    }
    const breath = 0.01 * Math.sin(time * 1.7);
    torso.rotation.set(0.05 * s * step, 0.12 * s * step, -0.07 - 0.1 * (pose === "climb") - 0.24 * (pose === "shelter") * lift - 0.12 * wind + breath);
    b.head.rotation.set(0, 0, 0.05 + 0.24 * (pose === "raise") * lift - 0.26 * (pose === "shelter") + 0.3 * (pose === "look"));
    // The lamp is always in her left hand; her right has the pole.
    const raise = pose === "raise" ? lift : 0, offer = pose === "offer" ? lift : 0, shelter = pose === "shelter" ? lift : 0;
    b.armL.rotation.set(-0.1 - 0.12 * raise, 0, 0.32 + 0.1 * s * step + 2.25 * raise + 1.35 * offer + 0.62 * shelter);
    b.foreL.rotation.set(0.5 * shelter, 0, 0.5 + 0.12 * raise + 0.1 * offer + 0.95 * shelter);
    b.armR.rotation.set(0.14 - 0.5 * shelter, 0, 0.42 - 0.25 * s * step + 0.35 * shelter);
    b.foreR.rotation.set(-0.7 * shelter, 0, 0.72 + 0.5 * shelter);
    b.pole.visible = pose !== "shelter" && pose !== "offer";
    b.pole.rotation.z = -b.armR.rotation.z - b.foreR.rotation.z - torso.rotation.z - 0.05 + 0.1 * s * step;
    // It hangs true, whatever her arm is doing, and swings a little.
    lampHook.rotation.z = -b.armL.rotation.z - b.foreL.rotation.z - torso.rotation.z + 0.12 * s * step + 0.25 * wind * Math.sin(time * 5.1);
    lampHook.rotation.x = -b.foreL.rotation.x - b.armL.rotation.x + 0.06 * Math.sin(time * 2.3);
    her.updateMatrixWorld(true);
    return flame.set(0, -0.22, 0).applyMatrix4(lampHook.matrixWorld);
  }

  /** A beast at a place, walking or standing; returns where its lamp hangs. */
  const swayed = v3();
  function lead(x, y, z, yaw, stride, seed = 0, pitch = 0) {
    if (beasts >= BEASTS) return swayed;
    const i = beasts++, a = stride / 1.5 * Math.PI + seed * tau;
    m.compose(p.set(x, y + 0.035 * Math.cos(a * 2), z), q.setFromEuler(e.set(0.03 * Math.sin(a), yaw, pitch + 0.015 * Math.sin(a * 2), "YZX")), one);
    bodies.setMatrixAt(i, m);
    HIPS.forEach(([hx, hy, hz], k) => {
      // They pace: both legs of a side go together.
      const t = a + (k & 1 ? Math.PI : 0) + (k > 1 ? 0.5 : 0), swing = 0.4 * Math.sin(t), fold = Math.max(0, Math.cos(t));
      n.compose(p.set(hx, hy, hz), q.setFromEuler(e.set(0, 0, swing + (k > 1 ? 0.06 : -0.04))), one).premultiply(m);
      uppers.setMatrixAt(i * 4 + k, n);
      n.multiply(new THREE.Matrix4().compose(p.set(0, -0.62, 0), q.setFromEuler(e.set(0, 0, -0.62 * fold)), one));
      lowers.setMatrixAt(i * 4 + k, n);
    });
    return swayed.set(-0.44, 2.88, 0).applyMatrix4(m);
  }
  function drover(x, y, z, yaw) {
    if (walkers < DROVERS) drovers.setMatrixAt(walkers++, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), one));
  }
  function finish() {
    bodies.count = beasts;
    uppers.count = lowers.count = beasts * 4;
    drovers.count = walkers;
    for (const made of [bodies, uppers, lowers, drovers]) made.instanceMatrix.needsUpdate = true;
  }
  /** The basket hanging at p from a rope that goes up to y = `to`. */
  function hang(p, to) {
    basket.visible = rope.visible = true;
    basket.position.set(p.x, p.y, p.z);
    rope.position.set(p.x, p.y + 3.6, p.z);
    rope.scale.set(1, Math.max(0.1, to - p.y - 3.6), 1);
  }
  return { hang, begin, place, lead, drover, finish };
}
