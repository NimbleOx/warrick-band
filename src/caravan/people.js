import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { all, ball, block, cut, drape, join, rod, skin } from "./clay.js";
import { forge, PAINT, shaded } from "./kit.js";

// Everyone in the story: the lamplighter with her flame, the beasts that
// carry her oil, the riders who walk beside the city, and the people at its
// rails. Metres; everybody is modelled facing +x with their feet at y = 0.
const P = {
  ...PAINT,
  skin: [0.33, 0.175, 0.105, 10], coat: [0.075, 0.1, 0.135, 5], cape: [0.3, 0.215, 0.14, 5], scarf: [0.4, 0.075, 0.04, 5], wool: [0.34, 0.2, 0.09, 5], umber: [0.13, 0.09, 0.062, 5], umberCloth: [0.24, 0.15, 0.09, 5],
  straw: [0.42, 0.3, 0.14, 15], boot: [0.085, 0.05, 0.03, 10], belt: [0.11, 0.06, 0.034, 10], satchel: [0.2, 0.105, 0.05, 10], copper: [0.5, 0.24, 0.11, 4],
  hide: [0.4, 0.265, 0.15, 12], dark: [0.055, 0.036, 0.026, 12],
};

const { sin, cos, max, min, hypot, PI } = Math;
/** A geometry from one build. */
const part = (build) => { const f = forge(); build(f); return f.geometry(); };
/** Folds that hang from `top` and deepen on the way down. */
const hang = (n, deep, top, long, phase = 0) => (a, y) => {
  const t = max(0, min(1, (top - y) / long));
  return deep * t * (0.6 * sin(a * n + phase + 1.3 * sin(a * 2 + phase)) + 0.4 * sin(a * (n * 1.7) - phase * 2 + y * 3));
};

// ── The lamplighter ──
// Built in pieces that turn about their joints. A felt cape over her
// shoulders hides where the arms are joined.
function lamplighter() {
  return {
    torso: part((f) => {
      // A long coat, split behind for walking, belted at the waist.
      const coat = drape([[0.36, -0.01, 0, 0.25, 0.27], [0.6, 0, 0, 0.205, 0.225], [0.84, 0, 0, 0.15, 0.178], [0.95, 0, 0, 0.122, 0.152], [1.08, 0, 0, 0.128, 0.168], [1.26, -0.005, 0, 0.125, 0.195], [1.38, -0.005, 0, 0.1, 0.16], [1.46, 0, 0, 0.062, 0.07]], hang(9, 0.022, 0.96, 0.6, 0.4));
      f.paint(P.coat);
      skin(f, (x, y, z) => cut(coat(x, y, z), block(-0.3, 0.3, 0, 0.3, 0.34, 0.012)(x, y, z), 0.02), [-0.36, 0.28, -0.36, 0.36, 1.54, 0.36], 0.0165, (x, y) => max(0, (0.8 - y) * 2.2) ** 1.4);
      f.paint(P.belt);
      skin(f, (x, y, z) => max(coat(x, y, z) - 0.014, Math.abs(y - 0.945 - 0.02 * x) - 0.032), [-0.2, 0.86, -0.22, 0.2, 1.03, 0.22], 0.012);
      // The cape, thrown back a little on the left where the lamp is.
      const fold = hang(7, 0.026, 1.42, 0.45, 1.1);
      const cape = drape([[0.98, -0.045, 0.012, 0.215, 0.292], [1.12, -0.025, 0.006, 0.2, 0.288], [1.26, -0.008, 0, 0.18, 0.282], [1.37, 0, 0, 0.142, 0.242], [1.44, 0, 0, 0.088, 0.115], [1.49, 0.005, 0, 0.07, 0.078]], fold);
      f.paint(P.cape);
      skin(f, (x, y, z) => cut(cape(x, y, z), drape([[0.8, 0, 0, 0.14, 0.17], [1.3, 0, 0, 0.115, 0.185]])(x, y, z), 0.02), [-0.32, 0.92, -0.36, 0.3, 1.56, 0.36], 0.0165, (x, y) => max(0, (1.25 - y) * 2.4) ** 1.5);
      f.paint(P.brass).at(0.142, 1.385, 0.035, 0, () => f.under(new THREE.Matrix4().makeRotationZ(-PI / 2 - 0.35), () => f.lathe([[0, 0.012], [0.014, 0.01], [0.02, 0], [0.014, -0.006]], 16)));
      // A scarf wound twice, its end down her back.
      f.paint(P.scarf);
      skin(f, (x, y, z) => {
        const ring = (h, r, t) => { const q = hypot(x - 0.012, z) - r - 0.006 * sin(Math.atan2(z, x) * 5 + h * 40); return hypot(q, (y - h + 0.03 * (x - 0.02)) * 0.85) - t; };
        return join(join(ring(1.452, 0.082, 0.036), ring(1.497, 0.07, 0.031), 0.02), rod(-0.08, 1.45, 0.05, -0.215, 1.24, 0.085, 0.032, 0.036)(x, y, z), 0.03);
      }, [-0.28, 1.16, -0.16, 0.16, 1.57, 0.17], 0.0125);
      // Her pack: ash poles, a cistern of oil with its tap, a blanket roll, a coil of wick.
      f.paint(P.timber);
      for (const z of [-0.125, 0.125]) f.bar(v3(-0.185, 0.76, z), v3(-0.25, 1.5, z), 0.026);
      for (const y of [0.8, 1.12, 1.44]) f.bar(v3(-0.19 - (y - 0.78) * 0.09, y, -0.15), v3(-0.19 - (y - 0.78) * 0.09, y, 0.15), 0.022);
      f.paint(P.copper).at(-0.325, 0.98, 0, 0, () => f.lathe([[0, 0], [0.09, 0], [0.103, 0.012], [0.106, 0.03], [0.106, 0.1], [0.111, 0.106], [0.111, 0.122], [0.106, 0.128], [0.106, 0.28], [0.111, 0.286], [0.111, 0.302], [0.106, 0.308], [0.1, 0.335], [0.08, 0.36], [0.05, 0.374], [0.026, 0.38], [0.026, 0.41], [0.036, 0.414], [0.036, 0.436], [0.012, 0.442], [0, 0.442]], 36).tube([v3(-0.1, 0.05, 0.02), v3(-0.135, 0.048, 0.02), v3(-0.142, 0.02, 0.02)], 0.009, 8, true));
      f.paint(P.wool);
      skin(f, (x, y, z) => {
        const r = hypot(x + 0.3, y - 0.86), a = Math.atan2(y - 0.86, x + 0.3);
        return max(r - 0.078 - 0.0035 * sin(r * 260 + a) - 0.006 * sin(z * 21) ** 2, Math.abs(z) - 0.235);
      }, [-0.41, 0.75, -0.27, -0.19, 0.97, 0.27], 0.0135);
      f.paint(P.belt);
      for (const z of [-0.14, 0.14]) f.under(new THREE.Matrix4().makeTranslation(-0.3, 0.86, z).multiply(new THREE.Matrix4().makeRotationX(PI / 2)), () => f.lathe([[0.08, -0.011], [0.088, -0.011], [0.088, 0.011], [0.08, 0.011]], 22, { sharp: true }));
      for (const s of [-1, 1]) f.tube([v3(-0.215, 1.36, 0.12 * s), v3(-0.13, 1.43, 0.125 * s), v3(0, 1.43, 0.128 * s), v3(0.1, 1.36, 0.125 * s), v3(0.135, 1.2, 0.13 * s), v3(0.08, 1.02, 0.17 * s), v3(-0.06, 0.96, 0.175 * s), v3(-0.19, 0.95, 0.13 * s)], 0.012, 7);
      f.paint(P.rope).at(-0.335, 1.15, 0.122, 0, () => f.under(new THREE.Matrix4().makeRotationX(PI / 2), () => { for (let k = 0; k < 4; k++) f.lathe(Array.from({ length: 7 }, (_, i) => [0.062 + 0.004 * (k % 2) + 0.008 * cos(i / 6 * tau), k * 0.013 + 0.008 * sin(i / 6 * tau)]), 20); }));
      f.paint(P.satchel);
      skin(f, (x, y, z) => join(block(0.01, 0.78, 0.222, 0.085, 0.075, 0.032, 0.022)(x, y, z), block(0.01, 0.825, 0.236, 0.09, 0.034, 0.03, 0.016)(x, y, z), 0.01), [-0.12, 0.67, 0.16, 0.14, 0.9, 0.3], 0.011);
    }),
    head: part((f) => {
      f.paint(P.skin);
      // Skull and jaw run together; sockets pressed in, then brow, nose, lips.
      const head = (x, y, z) => {
        const s = Math.abs(z);
        let d = join(ball(-0.005, 0.105, 0, 0.098, 0.115, 0.079)(x, y, z), ball(0.034, 0.035, 0, 0.068, 0.072, 0.058)(x, y, z), 0.06);
        d = join(d, ball(0.072, -0.012, 0, 0.024, 0.02, 0.024)(x, y, z), 0.035);
        d = join(d, ball(0.052, 0.048, 0.04, 0.03, 0.024, 0.02)(x, y, s), 0.03);
        d = cut(d, ball(0.106, 0.088, 0.032, 0.022, 0.014, 0.019)(x, y, s), 0.022);
        d = join(d, ball(0.081, 0.085, 0.031, 0.014, 0.0115, 0.0145)(x, y, s), 0.006);
        d = join(d, rod(0.09, 0.112, 0.012, 0.074, 0.112, 0.05, 0.0085, 0.007)(x, y, s), 0.018);
        d = join(d, rod(0.094, 0.1, 0, 0.117, 0.054, 0, 0.0085, 0.0125)(x, y, z), 0.017);
        d = join(d, ball(0.104, 0.048, 0.011, 0.011, 0.008, 0.008)(x, y, s), 0.01);
        d = join(d, rod(0.099, 0.022, 0, 0.086, 0.021, 0.021, 0.0075, 0.004)(x, y, s), 0.008);
        d = join(d, rod(0.097, 0.01, 0, 0.086, 0.012, 0.018, 0.0085, 0.004)(x, y, s), 0.008);
        d = join(d, ball(-0.008, 0.07, 0.078, 0.02, 0.03, 0.009)(x, y, s), 0.008);
        return join(d, rod(-0.012, 0.03, 0, -0.005, -0.09, 0, 0.05, 0.047)(x, y, z), 0.035);
      };
      skin(f, head, [-0.13, -0.12, -0.11, 0.15, 0.24, 0.11], 0.0068);
      f.paint(P.dark);
      for (const s of [-1, 1]) {
        f.tube([v3(0.0935, 0.089, 0.019 * s), v3(0.097, 0.0945, 0.031 * s), v3(0.086, 0.089, 0.046 * s)], 0.0022, 6);
        f.tube([v3(0.1, 0.119, 0.012 * s), v3(0.1, 0.1235, 0.03 * s), v3(0.083, 0.118, 0.053 * s)], (t) => 0.0052 - 0.0026 * t, 7);
      }
      for (const s of [-1, 1]) skin(f, ball(0.0905, 0.0872, 0.0315 * s, 0.0062, 0.0052, 0.0088), [0.08, 0.079, 0.0315 * s - 0.012, 0.1, 0.096, 0.0315 * s + 0.012], 0.0026);
      f.paint([0.36, 0.13, 0.085, 10]);
      skin(f, (x, y, z) => max(head(x, y, z) - 0.0014, hypot((y - 0.0165) / 0.0125, z / 0.0235) * 0.0125 - 0.0125, 0.08 - x), [0.076, 0, -0.028, 0.12, 0.034, 0.028], 0.0026);
      f.paint(P.dark);
      skin(f, (x, y, z) => max(head(x, y, z) - 0.0024, Math.abs(y - 0.0168 - 3 * z * z) - 0.0016, Math.abs(z) - 0.0215, 0.08 - x), [0.076, 0.008, -0.026, 0.12, 0.026, 0.026], 0.0012);
      // Hair drawn back into one long plait.
      skin(f, (x, y, z) => {
        const shell = max(join(ball(-0.008, 0.108, 0, 0.105, 0.121, 0.086)(x, y, z), ball(-0.055, 0.03, 0, 0.05, 0.06, 0.052)(x, y, z), 0.05), (x - 0.055) * 0.8 - (y - 0.1) * 0.9, 0.02 - y + max(0, x) * 2.6);
        let d = shell - 0.0025 * sin(Math.atan2(y - 0.1, x) * 34 + z * 40);
        for (let i = 0; i < 9; i++) d = join(d, ball(-0.1 - 0.02 * sin(i * 0.34), 0.03 - i * 0.043, 0.01 * (i % 2 ? 1 : -1), 0.022 - 0.0011 * i, 0.028, 0.02 - 0.001 * i)(x, y, z), 0.007);
        return d;
      }, [-0.16, -0.4, -0.12, 0.13, 0.26, 0.12], 0.0088);
      f.paint(P.scarf).at(-0.112, -0.352, 0, 0, () => f.lathe([[0.012, -0.012], [0.0165, 0], [0.012, 0.012]], 12));
      // A wide straw hat, plaited in rings and worn down at the back.
      const brim = Array.from({ length: 30 }, (_, i) => { const t = i / 29, r = 0.112 + 0.25 * t; return [r, 0.022 - 0.075 * t ** 2.1 + 0.0022 * sin(i * PI)]; }).reverse();
      f.paint(P.straw).at(-0.005, 0.158, 0, 0, () => {
        f.lathe([[0.36, -0.06], [0.366, -0.056], ...brim, [0.107, 0.05], [0.102, 0.09], [0.093, 0.112], [0.07, 0.126], [0, 0.131]], 56);
        f.lathe([[0, 0.012], [0.11, 0.012], [0.2, 0.002], [0.3, -0.03], [0.36, -0.06]], 56);
        for (let k = 0; k < 9; k++) { const t = (k + 0.5) / 9, r = 0.112 + 0.25 * t, y = 0.0235 - 0.075 * t ** 2.1; f.lathe([[r + 0.006, y - 0.002], [r, y + 0.0032], [r - 0.006, y - 0.001]], 56); }
      }, 0.13);
      f.paint(P.scarf).at(-0.005, 0.176, 0, 0, () => f.lathe([[0.1135, 0], [0.1145, 0.004], [0.1115, 0.031], [0.109, 0.034]], 40), 0.13);
      f.paint(P.belt).tube([v3(0.02, 0.17, 0.09), v3(0.035, 0.05, 0.079), v3(0.066, -0.028, 0.034), v3(0.07, -0.036, 0)], 0.003, 6).tube([v3(0.02, 0.17, -0.09), v3(0.035, 0.05, -0.079), v3(0.066, -0.028, -0.034), v3(0.07, -0.036, 0)], 0.003, 6);
    }),
    thigh: part((f) => { f.paint(P.umber); skin(f, (x, y, z) => rod(0, 0.02, 0, 0.005, -0.43, 0, 0.092, 0.068)(x, y, z) - 0.004 * sin(y * 34 + z * 20), [-0.12, -0.54, -0.12, 0.12, 0.13, 0.12], 0.0165); }),
    shin: part((f) => {
      f.paint(P.umber);
      skin(f, (x, y, z) => join(rod(0, 0.02, 0, -0.012, -0.14, 0, 0.068, 0.07)(x, y, z), rod(-0.012, -0.14, 0, 0, -0.24, 0, 0.07, 0.064)(x, y, z), 0.03) - 0.005 * sin(y * 44 + z * 18), [-0.11, -0.33, -0.11, 0.11, 0.11, 0.11], 0.0155);
      // Boots, creased at the ankle.
      f.paint(P.boot);
      skin(f, (x, y, z) => {
        const leg = rod(-0.004, -0.2, 0, 0.002, -0.4, 0, 0.069, 0.053)(x, y, z) - 0.0035 * sin(y * 62);
        const foot = join(rod(-0.02, -0.445, 0, 0.12, -0.462, 0.004, 0.047, 0.042)(x, y, z), ball(0.05, -0.415, 0, 0.07, 0.05, 0.043)(x, y, z), 0.04);
        return max(join(leg, foot, 0.045), -0.5 - y);
      }, [-0.12, -0.53, -0.1, 0.2, -0.13, 0.1], 0.0145);
      f.box(0.045, -0.505, 0, 0.255, 0.02, 0.098, 0, true);
    }),
    arm: part((f) => { f.paint(P.coat); skin(f, (x, y, z) => join(rod(0, -0.03, 0, 0, -0.28, 0, 0.056, 0.054)(x, y, z), ball(0, -0.01, 0, 0.058)(x, y, z), 0.05) - 0.0045 * sin(y * 46 + x * 24), [-0.12, -0.37, -0.12, 0.12, 0.12, 0.12], 0.0145); }),
    fore: part((f) => {
      f.paint(P.coat);
      skin(f, (x, y, z) => join(rod(0, 0.01, 0, 0, -0.2, 0, 0.057, 0.05)(x, y, z), rod(0, -0.17, 0, 0, -0.21, 0, 0.056, 0.057)(x, y, z), 0.02) - 0.0045 * sin(y * 52 + z * 20), [-0.1, -0.3, -0.1, 0.1, 0.1, 0.1], 0.0135);
      f.paint(P.skin);
      skin(f, (x, y, z) => {
        let d = join(rod(0, -0.2, 0, 0.002, -0.262, 0, 0.026, 0.024)(x, y, z), ball(0.006, -0.292, 0, 0.041, 0.042, 0.021)(x, y, z), 0.03);
        // Fingers curled round whatever she has hold of.
        for (let k = 0; k < 4; k++) {
          const fx = -0.024 + k * 0.0205, l = 0.034 - 0.004 * Math.abs(k - 1.4);
          d = join(d, rod(fx, -0.318, 0.004, fx, -0.318 - l, 0.017, 0.0104, 0.0096)(x, y, z), 0.008);
          d = join(d, rod(fx, -0.318 - l, 0.017, fx, -0.332, 0.036, 0.0096, 0.0086)(x, y, z), 0.006);
        }
        return join(d, all(0.008, rod(0.034, -0.272, 0.006, 0.05, -0.304, 0.018, 0.0125, 0.011), rod(0.05, -0.304, 0.018, 0.03, -0.324, 0.034, 0.011, 0.0095))(x, y, z), 0.014);
      }, [-0.07, -0.39, -0.05, 0.09, -0.17, 0.07], 0.0072);
    }),
    // Her lamp: a brass cage with a flame in it, on a ring.
    lamp: part((f) => {
      f.paint(P.brass).lathe([[0, -0.36], [0.07, -0.36], [0.086, -0.354], [0.088, -0.336], [0.076, -0.322], [0.05, -0.306], [0, -0.302]], 32).lathe([[0.072, -0.128], [0.09, -0.122], [0.09, -0.114], [0.06, -0.084], [0.05, -0.062], [0.03, -0.052], [0.026, -0.04], [0.012, -0.034], [0, -0.03]], 32);
      for (let k = 0; k < 6; k++) { const a = k / 6 * tau; f.tube([v3(0.07 * cos(a), -0.33, 0.07 * sin(a)), v3(0.082 * cos(a), -0.23, 0.082 * sin(a)), v3(0.07 * cos(a), -0.122, 0.07 * sin(a))], 0.0042, 6); }
      f.under(new THREE.Matrix4().makeRotationX(PI / 2), () => f.lathe(Array.from({ length: 11 }, (_, i) => [0.036 + 0.0048 * cos(i / 10 * tau), 0.0048 * sin(i / 10 * tau)]), 24));
    }),
    // The long pole she lights lamps with, carried like a staff.
    pole: part((f) => { f.paint(P.timber).tube([v3(0, -1.15, 0), v3(0.004, -0.3, 0), v3(-0.003, 0.5, 0), v3(0, 1.05, 0)], (t) => 0.0165 - 0.004 * t, 9); f.paint(P.brass).tube([v3(0, 0.99, 0), v3(0, 1.13, 0), v3(0.02, 1.18, 0), v3(0.06, 1.185, 0), v3(0.07, 1.15, 0)], 0.0125, 9, true); }),
  };
}

// ── The beasts ──
// Long in the leg and neck, one low hump under the load.
function beast() {
  const trunk = (x, y, z) => {
    let d = join(ball(-0.42, 1.5, 0, 0.62, 0.42, 0.34)(x, y, z), ball(0.4, 1.46, 0, 0.56, 0.42, 0.31)(x, y, z), 0.3);
    d = join(d, ball(-0.05, 1.86, 0, 0.42, 0.34, 0.2)(x, y, z), 0.3);
    d = join(d, ball(-0.9, 1.5, 0, 0.2, 0.26, 0.2)(x, y, z), 0.22);
    d = join(d, rod(0.78, 1.42, 0, 1.24, 1.32, 0, 0.23, 0.15)(x, y, z), 0.2);
    d = join(d, rod(1.24, 1.32, 0, 1.5, 1.68, 0, 0.15, 0.105)(x, y, z), 0.12);
    d = join(d, rod(1.5, 1.68, 0, 1.62, 2.26, 0, 0.105, 0.085)(x, y, z), 0.12);
    d = join(d, ball(1.66, 2.36, 0, 0.13, 0.115, 0.09)(x, y, z), 0.08);
    d = join(d, rod(1.72, 2.35, 0, 2.03, 2.24, 0, 0.088, 0.062)(x, y, z), 0.06);
    const s = Math.abs(z);
    d = join(d, ball(2.05, 2.215, 0, 0.055, 0.058, 0.058)(x, y, z), 0.03);
    d = join(d, ball(1.72, 2.42, 0.066, 0.045, 0.03, 0.026)(x, y, s), 0.03);
    d = join(d, rod(1.6, 2.44, 0.07, 1.56, 2.545, 0.115, 0.026, 0.01)(x, y, s), 0.03);
    for (const [hx, hy, hz] of HIPS) d = join(d, ball(hx, hy + 0.08, hz * 0.95 * (z < 0 === hz < 0 ? 1 : 9), 0.2, 0.3, 0.13)(x, y, z), 0.14);
    return d;
  };
  const body = part((f) => {
    f.paint(P.hide);
    skin(f, trunk, [-1.2, 0.94, -0.46, 2.18, 2.62, 0.46], 0.036);
    f.paint(P.dark);
    skin(f, all(0.03, rod(-1.06, 1.55, 0, -1.16, 1.2, 0, 0.032, 0.022), rod(-1.16, 1.2, 0, -1.14, 0.95, 0, 0.022, 0.03), ball(-1.13, 0.86, 0, 0.04, 0.09, 0.04)), [-1.24, 0.72, -0.1, -0.98, 1.64, 0.1], 0.02);
    f.paint(shaded(P.hide, 0.62));
    skin(f, (x, y, z) => max(trunk(x, y, z) - 0.014 - 0.02 * sin(x * 23) * sin(z * 31 + y * 9), hypot(x - 1.27, (y - 1.24) * 1.1) - 0.2, y - 1.36 - (x - 1.27) * 0.5), [0.96, 1.0, -0.24, 1.6, 1.62, 0.24], 0.026);
    // Blanket and saddlecloth follow the back they lie on.
    for (const [coat, off, half, foot, wave] of [[P.madder, 0.03, 0.6, 1.17, 0.012], [P.indigo, 0.05, 0.43, 1.34, 0.01]]) {
      f.paint(coat);
      skin(f, (x, y, z) => max(trunk(x, y, z) - off - wave * sin(x * 19 + y * 6), Math.abs(x + 0.1) - half, foot + 0.03 * sin(x * 11) - y), [-0.8, 1.06, -0.54, 0.6, 2.36, 0.54], 0.036, (x, y) => max(0, 1.5 - y) * 0.5);
    }
    f.paint(P.timber);
    for (const x of [-0.46, 0.26]) for (const s of [-1, 1]) f.bar(v3(x, 1.8, 0.4 * s), v3(x * 0.75, 2.5, 0.09 * s), 0.05).bar(v3(-0.56, 1.86, 0.42 * s), v3(0.36, 1.86, 0.42 * s), 0.045);
    for (const s of [-1, 1]) for (const x of [-0.38, 0.16]) {
      f.paint(shaded(P.rose, 0.8)).at(x, 1.2, 0.56 * s, 0, () => f.lathe([[0, 0], [0.06, 0.004], [0.13, 0.08], [0.18, 0.22], [0.19, 0.32], [0.16, 0.44], [0.09, 0.53], [0.06, 0.56], [0.062, 0.6], [0.08, 0.62], [0.05, 0.625]], 22));
      f.paint(P.rope).line(v3(x, 1.85, 0.44 * s), v3(x - 0.06, 1.56, 0.7 * s), 0.013).line(v3(x, 1.85, 0.44 * s), v3(x + 0.08, 1.5, 0.71 * s), 0.013);
    }
    f.paint(P.linen);
    skin(f, (x, y, z) => all(0.05, ball(-0.12, 2.42, 0, 0.27, 0.15, 0.25), ball(0.12, 2.36, 0.1, 0.16, 0.12, 0.17))(x, y, z) - 0.01 * sin(x * 30) * sin(z * 26), [-0.46, 2.2, -0.32, 0.36, 2.64, 0.34], 0.03);
    f.paint(P.wool).under(new THREE.Matrix4().makeTranslation(-0.36, 2.52, 0).multiply(new THREE.Matrix4().makeRotationX(PI / 2)), () => f.lathe([[0, -0.46], [0.1, -0.46], [0.12, -0.43], [0.125, -0.2], [0.118, 0], [0.125, 0.2], [0.12, 0.43], [0.1, 0.46], [0, 0.46]], 22));
    f.paint(P.timber).tube([v3(-0.5, 1.95, 0), v3(-0.6, 2.7, 0), v3(-0.6, 3.05, 0), v3(-0.5, 3.12, 0), v3(-0.44, 3.08, 0)], 0.016, 8);
    f.paint(P.brass).at(-0.44, 2.78, 0, 0, () => f.lathe([[0, 0], [0.05, 0], [0.055, 0.015], [0.04, 0.03]], 16).lathe([[0.048, 0.15], [0.058, 0.16], [0.03, 0.2], [0.008, 0.215], [0.008, 0.3]], 16));
    // Halter. (The rope to whoever is in front is hung in `tether`.)
    f.paint(P.scarf);
    for (const [cx, cy, r] of [[1.93, 2.275, 0.078], [1.77, 2.34, 0.103]]) f.at(cx, cy, 0, 0, () => f.under(new THREE.Matrix4().makeRotationZ(PI / 2 - 0.34), () => f.lathe([[r, -0.014], [r + 0.008, 0], [r, 0.014]], 20)));
  });
  const upper = part((f) => { f.paint(P.hide); skin(f, all(0.08, rod(0, 0.1, 0, 0.01, -0.32, 0, 0.12, 0.078), rod(0.01, -0.32, 0, 0, -0.6, 0, 0.078, 0.062), ball(0.01, -0.62, 0, 0.075, 0.09, 0.07)), [-0.2, -0.76, -0.18, 0.2, 0.28, 0.18], 0.026); });
  const lower = part((f) => {
    f.paint(P.hide);
    skin(f, all(0.05, rod(0, 0, 0, 0, -0.2, 0, 0.064, 0.042), rod(0, -0.2, 0, 0.005, -0.62, 0, 0.042, 0.038), ball(0.008, -0.65, 0, 0.055, 0.06, 0.05)), [-0.11, -0.76, -0.11, 0.11, 0.1, 0.11], 0.02);
  });
  // The pad stays flat on the sand while the leg goes over it.
  const pad = part((f) => {
    f.paint(shaded(P.hide, 0.4));
    skin(f, (x, y, z) => max(all(0.03, ball(0.045, -0.045, 0.035, 0.115, 0.06, 0.06), ball(0.045, -0.045, -0.035, 0.115, 0.06, 0.06))(x, y, z), -0.09 - y), [-0.11, -0.13, -0.13, 0.19, 0.05, 0.13], 0.018);
  });
  return { body, upper, lower, pad };
}
const HIPS = [[0.7, 1.38, 0.2], [0.7, 1.38, -0.2], [-0.8, 1.38, 0.2], [-0.8, 1.38, -0.2]];

// ── Townsfolk ──
// Seven of them: hands on the rail, arms folded, pointing, a child on a hip,
// one old and bent on a stick, one with a jar, one small.
function folk(which) {
  const rng = dice(17 + which * 31);
  const robe = [P.madder, P.indigo, P.linen, P.saffron, P.moss, P.plum, P.linen][which], wrap = [P.linen, P.saffron, P.madder, P.linen, P.umberCloth, P.indigo, P.madder][which];
  const tall = [1, 1.05, 0.96, 0.94, 0.9, 1, 0.66][which], bent = which === 4 ? 0.16 : 0.02;
  return part((f) => f.at(0, 0, 0, 0, () => {
    const lean = (y) => bent * max(0, y - 0.8) ** 1.3;
    const gown = drape([[0.03, 0, 0, 0.225, 0.25], [0.4, 0.01, 0, 0.185, 0.205], [0.82, 0.005, 0, 0.148, 0.18], [1, lean(1), 0, 0.128, 0.165], [1.22, lean(1.22), 0, 0.13, 0.205], [1.36, lean(1.36), 0, 0.105, 0.17], [1.45, lean(1.45), 0, 0.06, 0.07]], hang(8 + which % 3, 0.03, 1.02, 0.9, which * 1.7));
    f.paint(shaded(robe, 0.9 + 0.3 * rng()));
    const sx = lean(1.34);
    // Shoulder, elbow, hand for each arm.
    const reach = {
      rail: [[0.05, 1.08, 0.255], [0.3, 1.06, 0.2]], fold: [[0.03, 1.09, 0.25], [0.18, 1.12, -0.05]], point: [[0.2, 1.24, 0.26], [0.5, 1.4, 0.2]], down: [[-0.02, 1.07, 0.24], [0.04, 0.82, 0.22]],
      hip: [[0.04, 1.06, 0.27], [0.21, 1.04, 0.13]], stick: [[0.12, 1.02, 0.25], [0.34, 0.98, 0.2]], head: [[0.1, 1.52, 0.31], [0.02, 1.82, 0.15]],
    };
    const arms = [["rail", "rail"], ["fold", "fold"], ["point", "down"], ["hip", "down"], ["stick", "down"], ["head", "down"], ["rail", "down"]][which];
    const sleeves = arms.map((name, i) => { const s = i ? -1 : 1, [e, h] = reach[name]; return all(0.05, rod(sx, 1.33, 0.165 * s, e[0] + sx, e[1], e[2] * s, 0.068, 0.056), rod(e[0] + sx, e[1], e[2] * s, h[0] + sx, h[1], h[2] * s, 0.056, 0.062)); });
    skin(f, (x, y, z) => join(join(gown(x, y, z), sleeves[0](x, y, z), 0.05), sleeves[1](x, y, z), 0.05) - 0.003 * sin(y * 40 + z * 23), [-0.36, -0.02, -0.4, 0.66, which === 5 ? 1.94 : 1.52, 0.42], 0.024, (x, y) => max(0, 0.9 - y) * 0.7);
    f.paint(P.skin);
    arms.forEach((name, i) => { const s = i ? -1 : 1, h = reach[name][1]; skin(f, all(0.02, ball(h[0] + sx + 0.03, h[1] - 0.005, h[2] * s, 0.05, 0.026, 0.034), rod(h[0] + sx + 0.05, h[1] - 0.01, h[2] * s, h[0] + sx + 0.1, h[1] - 0.02, h[2] * s, 0.017, 0.012)), [h[0] + sx - 0.05, h[1] - 0.06, h[2] * s - 0.06, h[0] + sx + 0.14, h[1] + 0.05, h[2] * s + 0.06], 0.013); });
    const hx = lean(1.55) + 0.02, hy = 1.56;
    skin(f, (x, y, z) => { const s = Math.abs(z); return all(0.03, ball(hx - 0.005, hy + 0.025, 0, 0.092, 0.108, 0.076), ball(hx + 0.03, hy - 0.04, 0, 0.062, 0.062, 0.052), rod(hx + 0.088, hy + 0.012, 0, hx + 0.108, hy - 0.025, 0, 0.008, 0.012), rod(hx - 0.02, hy - 0.03, 0, sx, 1.42, 0, 0.048, 0.05))(x, y, z) + 0.012 * max(0, 1 - hypot((x - hx - 0.09) * 30, (y - hy - 0.008) * 60, (s - 0.03) * 45)); }, [hx - 0.13, 1.36, -0.11, hx + 0.15, hy + 0.16, 0.11], 0.0135);
    // Head cloths: a shawl over head and shoulders, a turban, a cap.
    f.paint(shaded(wrap, 0.9 + 0.3 * rng()));
    if (which % 3 === 1) {
      skin(f, (x, y, z) => { const a = Math.atan2(z, x - hx), r = hypot(x - hx + 0.012, z * 1.1), t = (y - hy - 0.075 + 0.05 * (x - hx)) ; return join(hypot(r - 0.084 + 0.006 * sin(a * 3 + y * 90), t) - 0.043, ball(hx - 0.012, hy + 0.095, 0, 0.085, 0.052, 0.077)(x, y, z), 0.02) - 0.004 * sin(y * 150 + a * 2); }, [hx - 0.18, hy - 0.02, -0.17, hx + 0.16, hy + 0.2, 0.17], 0.0125);
      skin(f, all(0.03, rod(sx - 0.03, 1.4, -0.12, sx + 0.02, 1.42, 0.12, 0.05), rod(sx - 0.09, 1.4, 0.06, sx - 0.17, 1.08, 0.09, 0.045, 0.05)), [sx - 0.27, 0.98, -0.2, sx + 0.12, 1.52, 0.2], 0.018);
    } else {
      const shawl = drape([[1.02, sx - 0.09, 0, 0.15, 0.225], [1.2, sx - 0.05, 0, 0.17, 0.245], [1.34, sx - 0.02, 0, 0.14, 0.2], [1.44, hx - 0.03, 0, 0.112, 0.125], [1.55, hx - 0.018, 0, 0.114, 0.1], [1.64, hx - 0.015, 0, 0.108, 0.092], [1.69, hx - 0.018, 0, 0.07, 0.06]], hang(6, 0.022, 1.5, 0.5, which));
      skin(f, (x, y, z) => cut(shawl(x, y, z), ball(hx + 0.12, hy - 0.01, 0, 0.1, 0.105, 0.066)(x, y, z), 0.025), [sx - 0.32, 0.95, -0.3, hx + 0.2, 1.76, 0.3], 0.018, (x, y) => max(0, 1.2 - y) * 1.4);
    }
    if (which === 3) {
      // The child on her hip.
      f.paint(P.saffron);
      skin(f, all(0.05, ball(0.13, 1.1, 0.2, 0.085, 0.14, 0.08), rod(0.15, 1.18, 0.17, 0.06, 1.3, 0.1, 0.035), rod(0.14, 1, 0.23, 0.2, 0.86, 0.26, 0.045, 0.035)), [-0.02, 0.78, 0.02, 0.3, 1.4, 0.34], 0.018);
      f.paint(P.skin);
      skin(f, all(0.02, ball(0.15, 1.33, 0.2, 0.068, 0.078, 0.064), ball(0.17, 1.3, 0.2, 0.05, 0.045, 0.045)), [0.05, 1.22, 0.1, 0.26, 1.44, 0.3], 0.013);
      f.paint(P.dark);
      skin(f, (x, y, z) => max(ball(0.145, 1.34, 0.2, 0.075, 0.083, 0.07)(x, y, z), x - 0.17 - (y - 1.34) * 0.7), [0.05, 1.22, 0.1, 0.26, 1.46, 0.3], 0.013);
    } else if (which === 4) f.paint(P.timber).tube([v3(0.42, 0, 0.21), v3(0.41, 0.6, 0.205), v3(0.4, 1.12, 0.2), v3(0.36, 1.17, 0.2)], 0.017, 8);
    else if (which === 5) f.paint(P.rose).at(hx - 0.01, hy + 0.13, 0.02, 0, () => f.lathe([[0, 0], [0.07, 0.004], [0.13, 0.09], [0.15, 0.17], [0.12, 0.27], [0.06, 0.33], [0.055, 0.37], [0.08, 0.4], [0.05, 0.4]], 20));
  }, 0, 0, tall));
}

export function createPeople(solid, matter, city, walker) {
  const m = new THREE.Matrix4(), n = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = v3(), one = v3(1, 1, 1);
  // Her.
  const her = new THREE.Group();
  const pieces = lamplighter();
  her.rotation.order = "YXZ";
  const mesh = (geometry) => { const made = new THREE.Mesh(geometry, matter); made.frustumCulled = false; return made; };
  const bones = {};
  const bone = (name, geometry, parent, x, y, z) => { const b = new THREE.Group(); b.position.set(x, y, z); if (geometry) b.add(mesh(geometry)); parent.add(b); bones[name] = b; return b; };
  const hips = bone("hips", null, her, 0, 0, 0), torso = bone("torso", pieces.torso, hips, 0, 0, 0);
  bone("head", pieces.head, torso, 0.01, 1.52, 0);
  for (const [s, z] of [["L", -1], ["R", 1]]) {
    const thigh = bone(`thigh${s}`, pieces.thigh, hips, 0, 0.94, 0.082 * z);
    bone(`shin${s}`, pieces.shin, thigh, 0, -0.44, 0);
    const arm = bone(`arm${s}`, pieces.arm, torso, -0.005, 1.335, 0.165 * z);
    bone(`fore${s}`, pieces.fore, arm, 0, -0.28, 0);
  }
  const lampHook = bone("lamp", pieces.lamp, bones.foreL, 0.005, -0.352, 0.022);
  bone("pole", pieces.pole, bones.foreR, 0.008, -0.325, 0.02);
  solid.add(her);

  // The beasts: hers, and the train that keeps pace with the city.
  const BEASTS = 22, animal = beast();
  const herd = (geometry, count) => { const made = new THREE.InstancedMesh(geometry, matter, count); made.frustumCulled = false; made.instanceMatrix.setUsage(THREE.DynamicDrawUsage); solid.add(made); return made; };
  const bodies = herd(animal.body, BEASTS), uppers = herd(animal.upper, BEASTS * 4), lowers = herd(animal.lower, BEASTS * 4), pads = herd(animal.pad, BEASTS * 4);
  // Lead ropes, each a chain of short lengths.
  const LINKS = 12, cord = forge();
  cord.paint(P.rope).line(v3(0, -0.5, 0), v3(0, 0.5, 0), 0.011);
  const links = herd(cord.geometry(), LINKS * 4);

  // Townsfolk, on the hull; and a few on foot with the train.
  const KINDS = 7, DROVERS = 14;
  const crowd = Array.from({ length: KINDS }, (_, which) => {
    const at = city.stands.filter((_, i) => i % KINDS === which);
    const made = new THREE.InstancedMesh(folk(which), matter, at.length);
    at.forEach(([x, y, z, yaw], i) => made.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw - Math.PI / 2, 0)), one)));
    made.frustumCulled = false;
    walker.root.add(made);
    return made;
  });
  const drovers = herd(folk(1), DROVERS);

  // The basket she is hauled up in, and its rope.
  const wicker = forge();
  wicker.paint(P.timber).lathe([[0, 0], [1.05, 0], [1.2, 0.5], [1.22, 1.05], [1.28, 1.1], [1.12, 1.1], [1.02, 0.1], [0, 0.1]], 16);
  for (let k = 0; k < 14; k++) { const a = k / 14 * tau; wicker.paint(k % 2 ? P.umber : P.straw).bar(v3(1.08 * Math.cos(a), 0, 1.08 * Math.sin(a)), v3(1.26 * Math.cos(a), 1.08, 1.26 * Math.sin(a)), 0.07); }
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * tau; wicker.paint(P.rope).line(v3(1.2 * Math.cos(a), 1.1, 1.2 * Math.sin(a)), v3(0, 3.6, 0), 0.025); }
  const basket = mesh(wicker.geometry()), fall = forge();
  fall.paint(P.rope).line(v3(), v3(0, 1, 0), 0.035);
  const rope = mesh(fall.geometry());
  solid.add(basket, rope);

  const flame = v3(), turned = new THREE.Quaternion(), tilt = new THREE.Quaternion(), down = v3(0, -1, 0), rise = v3(0, 1, 0);
  const target = v3(), reach = v3(), side = v3(), first = v3(), second = v3();
  /** Two bones from the shoulder so that the hand comes to `at`, elbow down and out. */
  function bendArm(which, at, out) {
    const arm = bones[`arm${which}`], fore = bones[`fore${which}`], a = 0.28, c = 0.325;
    target.set(...at).sub(arm.position);
    const d = Math.min(target.length(), a + c - 0.004);
    reach.copy(target).normalize();
    const along = (a * a + d * d - c * c) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along));
    side.set(-0.35, -1, 0.55 * out);
    side.addScaledVector(reach, -side.dot(reach)).normalize();
    first.copy(reach).multiplyScalar(along).addScaledVector(side, off);
    second.copy(reach).multiplyScalar(d).sub(first).normalize();
    arm.quaternion.setFromUnitVectors(down, first.normalize());
    fore.quaternion.copy(arm.quaternion).invert().multiply(tilt.setFromUnitVectors(down, second));
  }
  let beasts = 0, walkers = 0, ropes = 0;
  function begin() {
    beasts = walkers = ropes = 0;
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
      b[`shin${k}`].rotation.z = -step * 1.2 * back - (pose === "climb" ? 0.4 : 0.06) - (pose === "shelter" ? 0.22 : 0);
    }
    const breath = 0.008 * Math.sin(time * 1.7);
    const raise = pose === "raise" ? lift : 0, offer = pose === "offer" ? lift : 0, shelter = pose === "shelter" ? lift : 0, climb = pose === "climb" ? 1 : 0;
    torso.rotation.set(0.05 * s * step, 0.1 * s * step, -0.05 - 0.09 * climb - 0.2 * shelter - 0.1 * offer - 0.1 * wind + 0.05 * raise + breath);
    b.head.rotation.set(0.05 * Math.sin(time * 0.6), 0.1 * Math.sin(time * 0.37) * (1 - shelter), 0.04 + 0.26 * raise - 0.22 * shelter + 0.16 * offer + 0.1 * climb);
    // Where each hand is, in the frame of her chest: ahead, up, and out. The
    // lamp is always in her left; her right has the pole, or shields the flame.
    const mixed = (rest, up, mid, near) => rest.map((v, i) => v + (up[i] - v) * raise + (mid[i] - v) * offer + (near[i] - v) * shelter);
    const swing = 0.06 * s * step;
    bendArm("L", mixed([0.27 + 0.1 * climb + swing, 1.0 + 0.14 * climb, -0.25], [0.3, 1.86, -0.2], [0.5, 1.42, -0.09], [0.31, 1.2, -0.05]), -1);
    bendArm("R", mixed([0.31 - swing, 1.14 + 0.06 * climb, 0.27], [0.28, 1.16, 0.27], [0.36, 1.2, 0.12], [0.41, 1.0, 0.085]), 1);
    b.pole.visible = pose !== "shelter" && pose !== "offer";
    // Pole and lamp hang and stand true, whatever her arms are doing.
    torso.updateWorldMatrix(true, true);
    her.getWorldQuaternion(q);
    b.pole.quaternion.copy(b.foreR.getWorldQuaternion(turned).invert()).multiply(q).multiply(tilt.setFromEuler(e.set(-0.03, 0, -0.06 + 0.12 * s * step)));
    lampHook.quaternion.copy(b.foreL.getWorldQuaternion(turned).invert()).multiply(q).multiply(tilt.setFromEuler(e.set(0.05 * Math.sin(time * 2.3), 0, 0.14 * s * step + 0.2 * wind * Math.sin(time * 5.1))));
    her.updateMatrixWorld(true);
    hitch.set(-0.26, 0.82, 0.1).applyMatrix4(torso.matrixWorld);
    return flame.set(0, -0.22, 0).applyMatrix4(lampHook.matrixWorld);
  }

  // Where the last beast can be led from and followed by, and where a rope is made fast to her.
  const swayed = v3(), nose = v3(), croup = v3(), hitch = v3(), ankle = v3(), sole = v3(), THIGH = 0.62, SHIN = 0.65, DROP = 0.1, FOOT = 0.085;
  const GAIT = 1.9, STANCE = 0.62, turn = (angle) => q.setFromEuler(e.set(0, 0, angle));
  /**
   * A beast at a place, walking or standing; returns where its lamp hangs.
   * `gone` is metres walked. Each foot is set down on the sand, as `under`
   * gives it, and stays there while the body goes over it.
   */
  function lead(x, y, z, yaw, gone, seed = 0, pitch = 0, under = null) {
    if (beasts >= BEASTS) return swayed;
    const i = beasts++, phase = gone / GAIT + seed, a = phase * tau, bob = 0.02 * Math.cos(a * 2) - DROP;
    n.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, pitch, "YZX")), one);
    m.compose(p.set(0, bob, 0), q.setFromEuler(e.set(0.03 * Math.sin(a), 0, 0.012 * Math.sin(a * 2))), one).premultiply(n);
    bodies.setMatrixAt(i, m);
    HIPS.forEach(([hx, hy, hz], k) => {
      // They pace: both legs of a side go together, the hind one a little before.
      const t = (((phase + (k & 1 ? 0.5 : 0) + (k > 1 ? 0.12 : 0)) % 1) + 1) % 1, half = GAIT * STANCE / 2, air = Math.max(0, (t - STANCE) / (1 - STANCE));
      let fore = t < STANCE ? half * (1 - 2 * t / STANCE) : half * (2 * air * air * (3 - 2 * air) - 1), up = 0.17 * Math.sin(Math.PI * air);
      if (!gone) { fore = 0.07 * Math.sin(seed * 40 + k * 2.1); up = 0; }
      if (under) { sole.set(hx + fore, 0, hz).applyMatrix4(n); up += under(sole.x, sole.z) - sole.y; }
      // Hip to ankle by way of a knee: forward in front, back behind.
      const dx = fore, dy = FOOT + up - (hy + bob), d = Math.min(Math.hypot(dx, dy), THIGH + SHIN - 0.002), way = k > 1 ? -1 : 1;
      const line = Math.atan2(dx, -dy), thigh = line + way * Math.acos(Math.min(1, (THIGH * THIGH + d * d - SHIN * SHIN) / (2 * THIGH * d)));
      const kx = THIGH * Math.sin(thigh), ky = -THIGH * Math.cos(thigh), ax = d * Math.sin(line), ay = -d * Math.cos(line);
      uppers.setMatrixAt(i * 4 + k, m.compose(p.set(hx, hy + bob, hz), turn(thigh), one).premultiply(n));
      lowers.setMatrixAt(i * 4 + k, m.compose(p.set(hx + kx, hy + bob + ky, hz), turn(Math.atan2(ax - kx, ky - ay)), one).premultiply(n));
      pads.setMatrixAt(i * 4 + k, m.compose(p.set(hx + ax, hy + bob + ay, hz), turn(-0.5 * Math.sin(Math.PI * air)), one).premultiply(n));
    });
    nose.set(1.96, 2.2 + bob, 0).applyMatrix4(n);
    croup.set(-0.5, 1.95 + bob, 0).applyMatrix4(n);
    return swayed.set(-0.44, 2.88 + bob, 0).applyMatrix4(n);
  }
  /** A slack rope between two places. */
  function tether(from, to, sag = 0.22) {
    if (ropes >= 4) return;
    for (let k = 0; k < LINKS; k++) {
      const at = (u, out) => { out.lerpVectors(from, to, u); out.y -= 4 * sag * u * (1 - u); return out; };
      at(k / LINKS, ankle); at((k + 1) / LINKS, sole);
      const long = ankle.distanceTo(sole);
      target.copy(sole).sub(ankle).normalize();
      links.setMatrixAt(ropes * LINKS + k, m.compose(p.copy(ankle).add(sole).multiplyScalar(0.5), q.setFromUnitVectors(rise, target), reach.set(1, long * 1.06, 1)));
    }
    ropes++;
  }
  function drover(x, y, z, yaw) {
    if (walkers < DROVERS) drovers.setMatrixAt(walkers++, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), one));
  }
  function finish() {
    bodies.count = beasts;
    uppers.count = lowers.count = pads.count = beasts * 4;
    links.count = ropes * LINKS;
    drovers.count = walkers;
    for (const made of [bodies, uppers, lowers, pads, links, drovers]) made.instanceMatrix.needsUpdate = true;
  }
  /** The basket hanging at p from a rope that goes up to y = `to`. */
  function hang(p, to) {
    basket.visible = rope.visible = true;
    basket.position.set(p.x, p.y, p.z);
    rope.position.set(p.x, p.y + 3.6, p.z);
    rope.scale.set(1, Math.max(0.1, to - p.y - 3.6), 1);
  }
  return { hang, begin, place, lead, tether, drover, finish, nose, croup, hitch };
}
