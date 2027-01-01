import * as THREE from "three";
import { tau, v3 } from "./gl.js";
import { all, ball, drape, hypot, join, noise, rod, skin, smooth } from "./clay.js";
import { hangCloth, sheet } from "./cloth.js";
import { boot, gripping, HAIR, head } from "./figure.js";
import { forge, occlusion, PAINT } from "./kit.js";

// The people of the city. Seven of them: hands on the rail, arms folded,
// pointing, a child on a hip, one old and bent on a stick, one with a jar,
// one small. Each is carved in the one pose it is seen in, facing +x.
const { abs, atan2, cos, max, min, sin } = Math;
const WOOL = 21, FELT = 20, LEATHER = 10;
const dyed = ([r, g, b], kind = WOOL, s = 1) => [r * s, g * s, b * s, kind];

// Where elbow and hand are, and which way the knuckles run.
const REACH = {
  rail: { elbow: [0.02, 1.1, 0.235], hand: [0.31, 1.075, 0.19], along: [0, 0, 1], thick: 0.022 },
  fold: { elbow: [0.04, 1.09, 0.235], hand: [0.185, 1.13, -0.02] },
  point: { elbow: [0.2, 1.27, 0.25], hand: [0.43, 1.42, 0.2], along: [0, 1, 0], straight: [0], thick: 0.013 },
  down: { elbow: [-0.035, 1.07, 0.225], hand: [0.05, 0.83, 0.225], along: [1, 0, 0.2], thick: 0.026 },
  hip: { elbow: [0.0, 1.07, 0.29], hand: [0.17, 0.965, 0.25], along: [0.6, 0.35, -0.6], straight: [0, 1, 2, 3], thick: 0.02 },
  stick: { elbow: [0.1, 1.03, 0.235], hand: [0.36, 1.045, 0.2], along: [0, 1, 0], thick: 0.0165 },
  head: { elbow: [0.1, 1.5, 0.3], hand: [0.07, 1.755, 0.165], along: [1, 0.1, 0], straight: [0, 1, 2, 3], thick: 0.02 },
};
const WHO = [
  { arms: ["rail", "rail"], robe: PAINT.madder, over: PAINT.linen, tone: [0.29, 0.15, 0.09], broad: 0.7, cap: "turban", beard: 1, tall: 1, vest: [[0.12, 0.085, 0.06], [0.42, 0.27, 0.08]] },
  { arms: ["fold", "fold"], robe: PAINT.indigo, over: PAINT.saffron, tone: [0.22, 0.112, 0.068], broad: 0.8, cap: "turban", tall: 1.05, hem: true },
  { arms: ["point", "down"], robe: PAINT.linen, over: PAINT.madder, tone: [0.36, 0.2, 0.125], broad: 0.1, cap: "shawl", tall: 0.96 },
  { arms: ["hip", "down"], robe: PAINT.saffron, over: PAINT.plum, tone: [0.27, 0.14, 0.085], broad: 0, cap: "shawl", tall: 0.94, hem: true },
  { arms: ["stick", "down"], robe: PAINT.moss, over: PAINT.linen, tone: [0.3, 0.165, 0.105], broad: 0.5, age: 2, cap: "shawl", beard: 2, bent: 0.17, tall: 0.92 },
  { arms: ["head", "down"], robe: PAINT.plum, over: PAINT.indigo, tone: [0.19, 0.095, 0.058], broad: 0.1, cap: "wrap", tall: 1 },
  { arms: ["rail", "down"], robe: PAINT.linen, over: PAINT.madder, tone: [0.33, 0.18, 0.112], broad: 0, age: 0.15, cap: "cap", tall: 0.66, big: 1.34, vest: [[0.07, 0.11, 0.16], [0.45, 0.12, 0.05]] },
];
export const KINDS = WHO.length;

/** One of them. `q` is how coarse: 1 for near the lens, 2 or more for far from it. */
export function folk(which, q = 1) {
  const f = forge(), who = WHO[which], { bent = 0.012, age = 1, big = 1 } = who;
  const lean = (y) => bent * max(0, y - 0.85) ** 1.25 * 1.6;
  f.at(0, 0, 0, 0, () => {
    const neck = [lean(1.5) + 0.01, 1.5 - lean(1.5) * 0.35, 0], shoulder = (s) => [lean(1.33), 1.335, 0.158 * s];
    const build = drape([[0.78, 0, 0, 0.13, 0.172], [0.96, lean(0.96), 0, 0.118, 0.15], [1.08, lean(1.08), 0, 0.122, 0.158], [1.24, lean(1.24), 0, 0.13, 0.182], [1.35, lean(1.35), 0, 0.104, 0.165], [1.43, lean(1.43), 0, 0.07, 0.085], [1.48, lean(1.48), 0, 0.06, 0.064]]);
    const body = (x, y, z) => build(x, y, z) + 0.008 * (0.45 - noise(x * 12 + y * 8, y * 19 - abs(z) * 8, z * 12 + which));
    const robe = dyed(who.robe), over = dyed(who.over);
    const arms = who.arms.map((name, i) => {
      const s = i ? -1 : 1, { elbow: e, hand: h } = REACH[name], a = shoulder(s), lx = lean(1.2);
      return { name, s, a, e: [e[0] + lx, e[1], e[2] * s], h: [h[0] + lx, h[1], h[2] * s] };
    });
    const sleeves = arms.map(({ name, a, e, h }) => {
      // Short of the wrist, and wide at the mouth.
      const u = name === "fold" ? 1.05 : 0.72, m = e.map((v, c) => v + (h[c] - v) * u), lower = rod(...e, ...m, 0.05, 0.063), upper = rod(a[0], a[1] - 0.022, a[2] * 0.95, ...e, 0.06, 0.053);
      const way = m.map((v, c) => v - e[c]), l = Math.hypot(...way);
      return (x, y, z) => {
        const along = ((x - e[0]) * way[0] + (y - e[1]) * way[1] + (z - e[2]) * way[2]) / l, t = noise(x * 17, y * 21, z * 17);
        const d = join(upper(x, y, z), max(lower(x, y, z), along - l), 0.04), hole = rod(...m, ...m.map((v, c) => v + way[c] / l * 0.1), 0.049)(x, y, z);
        const cloth = d - 0.0055 * sin(along * 120 + 8 * t) * smooth(-abs(along), -0.13, -0.02) - 0.008 * (t - 0.5);
        return name === "fold" ? cloth : max(cloth, -hole);
      };
    });

    // ── The robe ──
    const gown = (x, y, z) => join(join(body(x, y, z), sleeves[0](x, y, z), 0.045), sleeves[1](x, y, z), 0.045);
    const lo = [-0.2, 0.84, -0.26], hi = [0.26, 1.5, 0.26];
    for (const { a, e, h } of arms) for (let c = 0; c < 3; c++) { lo[c] = min(lo[c], a[c] - 0.09, e[c] - 0.09, h[c] - 0.09); hi[c] = max(hi[c], a[c] + 0.09, e[c] + 0.09, h[c] + 0.09); }
    lo[1] = max(lo[1], 0.84);
    f.paint(robe);
    skin(f, gown, [...lo, ...hi], 0.0138 * q);
    // A worked strip round the neck and down the breast, and along every edge
    // of a coat: thin pieces laid on, so that their sides are clean.
    const strip = (solid, box, along) => { if (q > 3) return; f.paint([...edging, FELT]); skin(f, (x, y, z) => max(solid(x, y, z), abs(along(x, y, z)) - 0.0185), box, 0.0078 * (q > 1 ? 1.8 : 1), (x, y, z) => [0, 0.033 + 1.02 * max(-0.019, min(0.019, along(x, y, z))), abs(y - 1.1) + abs(x) * 0.5, along(x, y, z)], (x, y, z) => body(x, y, z) < 0.002 || abs(along(x, y, z)) > 0.021); };
    const edging = who.over.map((v) => v * 0.9).slice(0, 3);
    strip((x, y, z) => max(body(x, y, z) - 0.0062, 1.14 - y, y - 1.47, lean(y) + 0.02 - x), [-0.02, 1.12, -0.04, 0.3, 1.49, 0.04], (x, y, z) => z);
    strip((x, y, z) => max(body(x, y, z) - 0.0068, y - 1.475), [-0.12, 1.41, -0.12, 0.16, 1.5, 0.12], (x, y) => y - 1.456);
    if (who.vest) {
      // A sleeveless coat over it, open down the front and bound at the edge.
      const gap = (y) => 0.05 + 0.05 * smooth(-y, -1.3, -0.9), arm = (x, y, z) => hypot((x - lean(1.3)) * 1.05, (y - 1.285) * 0.72, max(0, 0.235 - abs(z)) * 0.9) - 0.082;
      const rim = (x, y, z) => min(1.43 - y, y - 0.79, x > lean(y) ? abs(z) - gap(y) : 1, arm(x, y, z));
      const coat = (x, y, z) => max(body(x, y, z) - 0.019 - 0.004 * noise(x * 14, y * 22, z * 14) - 0.055 * smooth(-y, -0.98, -0.8), -rim(x, y, z));
      const [main, bound] = who.vest;
      f.paint([...main, WOOL]);
      skin(f, coat, [-0.26, 0.77, -0.3, 0.28, 1.46, 0.3], 0.0125 * q, null, (x, y, z) => body(x, y, z) < 0.006);
      edging.splice(0, 3, ...bound);
      strip((x, y, z) => max(coat(x, y, z) - 0.0035, 0.008 - body(x, y, z)), [-0.27, 0.77, -0.31, 0.29, 1.47, 0.31], (x, y, z) => rim(x, y, z) - 0.0155);
    }
    const legs = (x, y, z) => min(build(x, max(y, 0.79), z), rod(0, 0.9, 0.085, 0.01, 0.1, 0.085, 0.085, 0.055)(x, y, abs(z)));
    const around = Math.round(70 / q), down = Math.round(26 / q), long = which === 6 ? 0.7 : which % 2 ? 0.84 : 0.78;
    const skirts = hangCloth({
      cols: around, rows: down, wrap: true, pinned: (i, j) => j === 0, solid: legs, gap: 0.01, steps: Math.round(170 / q), seed: 11 + which, stiff: 0.1,
      at: (i, j) => { const a = i / around * tau, r = j / (down - 1) * long, full = 1 + 0.2 * sin(a * (9 + which % 3) + which) * min(1, r * 2.4); return [lean(0.95) + cos(a) * (0.122 + r * 0.31) * full, 0.96 - r * 0.93, sin(a) * (0.153 + r * 0.29) * full]; },
    });
    f.paint(who.hem ? [...who.robe.slice(0, 3), FELT] : robe);
    sheet(f, skirts, (i, j) => [0.45 * (j / (down - 1)) ** 2, 0.001 + (down - 1 - j) * long / down, i * 0.022, j * long / down]);
    // A sash, wound twice and tucked in.
    f.paint(over);
    skin(f, (x, y, z) => max(body(x, y, z) - 0.014 - 0.003 * sin(y * 210 + 9 * noise(x * 9, y * 9, z * 9)), abs(y - 0.965 - 0.015 * sin(atan2(z, x) * 2 + which)) - 0.05), [-0.18, 0.88, -0.22, 0.22, 1.05, 0.22], 0.0135 * q, null, (x, y, z) => body(x, y, z) < 0.004);
    for (const s of [-1, 1]) boot(f, { at: [0.015 + 0.03 * s, 0.083, 0.088 * s], side: s, tall: 0.15, tone: [0.1, 0.06, 0.036, LEATHER], step: 0.0115 * q, laced: false });

    // ── Head and hands ──
    const white = [0.34, 0.32, 0.29], dark = [0.022, 0.015, 0.012], hair = who.beard === 2 ? white : dark;
    const crowned = (build_) => f.at(...neck, 0, build_, -bent * 1.2, 0, big);
    crowned(() => {
      const face = head(f, { at: [0, 0, 0], tone: who.tone, age, broad: who.broad, step: q > 3 ? 0.024 : q > 1 ? 0.0155 : 0.0046, brows: who.beard === 2 ? white : [0.03, 0.02, 0.016], look: [1, -0.1, 0], beard: who.beard ? dark : null, seed: which + 2 });
      // Hair to the nape, for whatever the head cloth leaves showing.
      f.paint([...hair, HAIR]);
      skin(f, (x, y, z) => max(ball(-0.014, 0.12, 0, 0.103, 0.106, 0.082)(x, y, z) - 0.004 * noise(x * 60, y * 30, z * 60), (x - (who.cap === "shawl" ? 0.012 : 0.045)) * 0.75 - (y - 0.15) * 0.8, 0.045 - y), [-0.13, 0.03, -0.1, 0.1, 0.24, 0.1], 0.0105 * q);
      if (who.beard) {
        const long_ = who.beard === 2 ? 0.1 : 0.018;
        const full = all(0.02, rod(0.006, 0.055, 0.056, 0.066, 0.006, 0.026, 0.011, 0.019), rod(0.078, 0.004, 0, 0.072 - 0.1 * long_, -0.012 - long_, 0, 0.024, 0.014));
        skin(f, (x, y, z) => { const s = abs(z), d = full(x, y, s) - 0.007 * noise(x * 160, y * 30, z * 160); return max(d, hypot(x - 0.1, (y - 0.0295) * 1.6, s * 0.55) * -1 + 0.0175); }, [-0.02, -0.16, -0.08, 0.125, 0.085, 0.08], 0.0078 * q);
        skin(f, (x, y, z) => rod(0.099, 0.0425, 0.004, 0.083, 0.03, 0.031, 0.0052, 0.0028)(x, y, abs(z)) - 0.002 * noise(x * 300, y * 90, z * 300), [0.07, 0.015, -0.045, 0.118, 0.06, 0.045], 0.0052 * q);
      }
      return face;
    });
    for (const { name, s, e, h } of arms) {
      const { along, straight = [], thick } = REACH[name];
      if (!along) continue;
      // Stand the hand so that its wrist points back up the forearm.
      const up = v3(e[0] - h[0], e[1] - h[1], e[2] - h[2]).normalize(), x = v3(...along).addScaledVector(up, -v3(...along).dot(up)).normalize(), z = v3().crossVectors(x, up);
      f.under(new THREE.Matrix4().makeBasis(x, up, z).setPosition(...h), () => gripping(f, { grip: [0, 0, 0], thick, palm: name === "rail" ? 1 : -s, tone: who.tone, step: 0.0078 * q, straight }));
      f.paint(dyed(who.tone, 18));
      const m = e.map((v, c) => v + (h[c] - v) * 0.6), w = h.map((v, c) => v + up.getComponent(c) * 0.11);
      f.tube([v3(...m), v3(...w)], 0.0262, Math.round(12 / q));
    }

    // ── What is on their heads ──
    const nod = bent * 1.2, cn = cos(nod), sn = sin(nod), up = (x, y, z) => [neck[0] + (x * cn + y * sn) * big, neck[1] + (y * cn - x * sn) * big, z * big];
    const skull = (x, y, z) => { const dx = (x - neck[0]) / big, dy = (y - neck[1]) / big, a = dx * cn - dy * sn, b = dy * cn + dx * sn, c = z / big; return min(ball(-0.012, 0.125, 0, 0.1, 0.1, 0.081)(a, b, c), ball(0.03, 0.07, 0, 0.062, 0.08, 0.062)(a, b, c)) * big; };
    const limbs = arms.flatMap(({ name, a, e, h }) => [rod(a[0], a[1] - 0.022, a[2] * 0.95, ...e, 0.063, 0.058), rod(...e, ...e.map((v, c) => v + (h[c] - v) * (name === "head" ? 0.1 : 0.72)), 0.058, 0.067)]), frame = all(0.04, build, ...limbs);
    const trunk = (x, y, z) => min(frame(x, y, z) - 0.006, skull(x, y, z), rod(lean(1.42), 1.42, 0, neck[0] - 0.012, neck[1] + 0.06, 0, 0.056)(x, y, z));
    if (who.cap === "turban" || who.cap === "wrap") crowned(() => {
      // Each turn of the cloth climbs on one side of the brow and drops on the other.
      const wound = (x, y, z) => { const a = atan2(z, x + 0.012), v = y - 0.172 - 0.3 * x, one = v * 150 + 2.6 * sin(a + 0.5) + 2 * noise(x * 14, y * 14, z * 14), two = v * 135 - 3.1 * sin(a - 0.3), side = smooth(sin(a * 1.5 + 0.9), -0.25, 0.25); return abs(cos(one)) ** 0.6 * side + abs(cos(two)) ** 0.6 * (1 - side); };
      f.paint((x, y, z) => { const d = 0.42 + 0.62 * wound(x, y, z); return [over[0] * d, over[1] * d, over[2] * d, WOOL]; }, true);
      const tallness = who.cap === "wrap" ? 0.042 : 0.052;
      skin(f, (x, y, z) => {
        // Wound cloth: bands that cross above the brow.
        const a = atan2(z, x + 0.012), v = y - 0.172 - 0.3 * x, fold = wound(x, y, z);
        const ring = (hypot((hypot(x + 0.012, z * 1.13) - 0.083) / 0.034, v / tallness) - 1) * 0.03, top = ball(-0.02, 0.2, 0, 0.088, 0.042, 0.08)(x, y, z);
        return join(ring, top, 0.016) - 0.0085 * fold - 0.003 * noise(x * 40, y * 40, z * 40);
      }, [-0.16, 0.06, -0.14, 0.14, 0.28, 0.14], q > 3 ? 0.026 : q > 1 ? 0.014 : 0.0052);
    });
    if (who.cap === "turban") {
      // The loose end of it, over one shoulder.
      const tail = hangCloth({ cols: 9, rows: 22, pinned: (i, j) => j < 2, solid: trunk, gap: 0.012, steps: 60, stiff: 0.25, seed: 4, at: (i, j) => [neck[0] - 0.08 - 0.002 * j, neck[1] + 0.07 - j * 0.019, 0.045 + (i - 4) * (0.007 + 0.0008 * min(8, j)) + 0.0035 * j] });
      f.paint(over);
      sheet(f, tail, (i, j) => [0.5 * (j / 21) ** 2, 0, 0, 0]);
    }
    if (who.cap === "cap") crowned(() => {
      f.paint([...PAINT.madder.slice(0, 3), WOOL]).lathe([[0.088, 0.14], [0.0905, 0.146], [0.09, 0.17], [0.083, 0.196], [0.06, 0.219], [0.03, 0.229], [0, 0.231]].map(([r, y]) => [r * 1.06, y]), Math.round(28 / q));
      f.paint([...PAINT.saffron.slice(0, 3), WOOL]).lathe([[0.0945, 0.138], [0.0975, 0.143], [0.0975, 0.153], [0.0945, 0.158]], Math.round(28 / q));
    });
    if (who.cap === "shawl" || who.cap === "wrap") {
      // Cloth over the head and shoulders, or the shoulders alone. It hangs
      // from a band across the brow, back over the crown and down.
      const hood = who.cap === "shawl", cols = Math.round(84 / q), rows = Math.round((hood ? 44 : 30) / q), fall = hood ? (which === 4 ? 0.74 : 0.86) : 0.42, open = 0.3;
      const along = (path, d) => { let k = 1; for (; k < path.length - 1; k++) { const l = Math.hypot(...path[k].map((v, c) => v - path[k - 1][c])); if (d <= l) break; d -= l; } const l = Math.hypot(...path[k].map((v, c) => v - path[k - 1][c])); return path[k].map((v, c) => path[k - 1][c] + (v - path[k - 1][c]) * d / l); };
      const paths = Array.from({ length: cols }, (_, i) => {
        const u = i / (cols - 1) * 2 - 1, turn_ = 1.25 + (1 - abs(u)) * (Math.PI - 1.25), side = u < 0 ? -1 : 1, c = cos(turn_), s = sin(turn_) * side, crown = 1 - abs(u) ** 2;
        const brow = up(0.02 + 0.076 * cos(u * 1.45), 0.152 + 0.016 * crown, 0.09 * sin(u * 1.45)), over_ = up(-0.01 + 0.055 * c * crown + 0.03 * (1 - crown), 0.178 + 0.062 * crown - 0.03 * (1 - crown), 0.096 * s * (0.55 + 0.45 * (1 - crown))), ear = up(-0.014 + 0.122 * c + 0.03 * (1 - crown), 0.085, 0.105 * s);
        const ripple = 1 + 0.07 * sin(u * 17 + which), low = lean(1.36);
        return [brow, over_, ear, [low + 0.01 + 0.17 * c * ripple, 1.43, 0.15 * s], [low + 0.255 * c * ripple, 1.3, 0.275 * s * ripple], [low + 0.33 * c * ripple, 0.5, 0.36 * s * ripple]];
      });
      const shawl = hangCloth({
        cols, rows, pinned: (i, j) => j < (hood ? 2 : 1), solid: trunk, gap: 0.0125, steps: Math.round(210 / q), seed: 21 + which, stiff: 0.12,
        at: (i, j) => {
          if (hood) return along(paths[i], j / (rows - 1) * fall);
          const r = 0.074 + j / (rows - 1) * fall, a = open + i / (cols - 1) * (tau - 2 * open);
          return [lean(1.44) + cos(a) * r * 0.8, 1.47 - r * 0.4 * min(1, r / 0.16) + 0.004 * sin(a * 7), sin(a) * r * 0.9];
        },
      });
      f.paint(which === 2 || which === 5 ? [...who.over.slice(0, 3), FELT] : over);
      sheet(f, shawl, (i, j) => [0.5 * (j / (rows - 1)) ** 2, 0.001 + min((rows - 1 - j) * fall / rows, i * 0.02, (cols - 1 - i) * 0.02, hood ? j * 0.02 + 0.004 : 9), i * 0.02, j * fall / rows]);
      if (hood) crowned(() => { f.paint(dyed(who.beard ? PAINT.umber : who.robe)); for (const y of [0.166, 0.177]) f.tube(Array.from({ length: 33 }, (_, i) => { const a = i / 32 * tau; return v3(-0.008 + 0.112 * cos(a), y + 0.1 * 0.112 * cos(a), 0.0985 * sin(a)); }), 0.0068, 7); });
    }

    // ── What they have with them ──
    if (which === 3) {
      // The child on her hip, looking over her arm.
      f.at(0.085, 1.055, 0.215, -0.35, () => {
        f.paint(dyed(PAINT.saffron, WOOL, 0.8));
        skin(f, (x, y, z) => all(0.05, ball(0, 0.08, 0, 0.075, 0.115, 0.078), ball(-0.005, -0.03, 0, 0.088, 0.075, 0.095), rod(0.02, -0.04, 0.05, 0.1, -0.1, 0.085, 0.045, 0.034), rod(0.02, -0.04, -0.05, 0.085, -0.12, -0.08, 0.045, 0.034), rod(0, 0.13, 0.065, 0.06, 0.06, 0.1, 0.032, 0.026), rod(0, 0.13, -0.065, -0.05, 0.16, -0.14, 0.032, 0.026))(x, y, z) - 0.007 * noise(x * 24, y * 30, z * 24), [-0.14, -0.2, -0.2, 0.18, 0.22, 0.17], 0.0125 * q);
        f.paint(dyed(who.tone, 18));
        for (const s of [-1, 1]) f.tube([v3(0.095, -0.1, 0.082 * s), v3(0.115, -0.16, 0.085 * s), v3(0.15, -0.172, 0.088 * s)], (t) => 0.02 - 0.004 * t, 9, true);
        f.at(0.006, 0.215, 0, 0.3, () => {
          head(f, { at: [0, 0, 0], tone: who.tone, age: 0, step: q > 3 ? 0.03 : q > 1 ? 0.019 : 0.0056, seed: 9, neck: 0.07 });
          f.paint([...dark, HAIR]);
          skin(f, (x, y, z) => max(ball(-0.012, 0.124, 0, 0.104, 0.108, 0.084)(x, y, z) - 0.006 * noise(x * 70, y * 50, z * 70), (x - 0.05) * 0.8 - (y - 0.145) * 0.75, 0.05 - y), [-0.13, 0.03, -0.1, 0.11, 0.25, 0.1], 0.0105 * q);
        }, 0, 0, 0.82);
      });
    } else if (which === 4) {
      const [x, , z] = arms[0].h;
      f.paint(PAINT.timber).tube(Array.from({ length: 24 }, (_, i) => { const y = 1.19 * i / 23; return v3(x + 0.03 * (1 - y) + 0.007 * sin(y * 9), y, z + 0.008 * sin(y * 7 + 1)); }).concat(v3(x - 0.02, 1.235, z), v3(x - 0.06, 1.225, z)), (t) => 0.0135 + 0.003 * sin(t * 31) ** 8 + 0.002 * t, 9, true);
    } else if (which === 5) {
      const pot = [[0, 0], [0.05, 0], [0.1, 0.025], [0.138, 0.08], [0.153, 0.14], [0.15, 0.2], [0.125, 0.262], [0.085, 0.305], [0.06, 0.33], [0.053, 0.355], [0.058, 0.38], [0.08, 0.395], [0.082, 0.404], [0.072, 0.407], [0.05, 0.39], [0.046, 0.36]];
      f.paint([0.47, 0.25, 0.155, 0]).at(neck[0] - 0.012, neck[1] + 0.215, 0, 0, () => f.lathe(pot, Math.round(34 / q)));
      f.paint([0.17, 0.07, 0.045, 0]).at(neck[0] - 0.012, neck[1] + 0.215, 0, 0, () => { for (const [r, y] of [[0.1515, 0.19], [0.139, 0.233], [0.147, 0.108]]) f.lathe([[r - 0.003, y - 0.006], [r + 0.0012, y], [r - 0.003, y + 0.006]], Math.round(34 / q)); });
      f.paint(over).at(neck[0] - 0.012, neck[1] + 0.208, 0, 0, () => f.lathe(Array.from({ length: 9 }, (_, i) => [0.055 + 0.017 * cos(i / 8 * tau), 0.014 * sin(i / 8 * tau)]), Math.round(24 / q)));
    }
  }, 0, 0, who.tall);
  return f.geometry(occlusion(f, 0.05), true);
}
