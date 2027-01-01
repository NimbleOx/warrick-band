import { dice, tau, v3 } from "./gl.js";
import { all, ball, cut, hypot, join, noise, rod, skin, smooth } from "./clay.js";

// The parts people are made of: heads, eyes, hands, plaits and boots. Metres,
// facing +x. A head stands on the joint at the top of its neck.
const { abs, atan2, cos, exp, max, min, PI, sin } = Math;
export const SKIN = 18, HAIR = 19, EYE = 16;
const mixed = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3]];

/** A ball of an eye. Its cue tells the shader where on it each point is; `beast` gives it a wide dark iris. */
export function eyeball(f, [x, y, z], r, { beast = 0, look = [1, 0, 0], tone = [0.11, 0.05, 0.02], fine = 1 } = {}) {
  const n = Math.round(14 * fine), m = Math.round(20 * fine), points = [], quads = [], l = Math.hypot(...look);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) {
    const a = j / n * PI, b = i / m * tau, d = [cos(a), sin(a) * cos(b), sin(a) * sin(b)];
    const off = [d[0] - look[0] / l, d[1] - look[1] / l, d[2] - look[2] / l];
    // The cornea stands a little proud of the white.
    const far = hypot(...off), proud = 1 + 0.045 * max(0, 1 - (far / 0.5) ** 2);
    points.push([x + d[0] * r * proud, y + d[1] * r * proud, z + d[2] * r * proud, ...d, [0.5 + beast, off[1], off[2], d[0] > 0 ? far : 2]]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * (m + 1) + i; quads.push(a, a + 1, a + m + 2, a + m + 1); }
  f.paint([...tone, EYE]).shell(points, quads, true);
}

/**
 * A face. `at` is the top of the neck. `age` from 0 (a child) through 1 (grown)
 * to 2 (old); `broad` widens the jaw and nose; `step` is how fine.
 */
export function head(f, { at: [hx, hy, hz], tone = [0.33, 0.175, 0.105], age = 1, broad = 0, step = 0.0036, brows = [0.03, 0.02, 0.016], look = [1, -0.04, 0], neck = 0.1, beard = null, seed = 4 }) {
  const old = max(0, age - 1), young = max(0, 1 - age), b = broad, rng = dice(seed);
  const eye = [0.0735, 0.0965 - 0.008 * young, 0.0315], R = 0.0122 + 0.0015 * young;
  const mouth = 0.0295 + 0.006 * young;
  const cranium = ball(-0.012, 0.128, 0, 0.098, 0.0935, 0.0765), mass = ball(0.03, 0.072, 0, 0.06, 0.083, 0.0565 + 0.003 * b);
  const jaw = rod(0.008, 0.034, 0.0435 + 0.008 * b, 0.0745, 0.0045 + 0.01 * young, 0.0095 + 0.008 * b, 0.0175 + 0.002 * b, 0.0135), chin = ball(0.0795, 0.0035 + 0.01 * young, 0, 0.0145, 0.0125, 0.0165 + 0.005 * b);
  const cheekbone = ball(0.055, 0.0745, 0.0435, 0.024, 0.0165, 0.0175), cheek = ball(0.057, 0.0465, 0.0315, 0.024, 0.0245, 0.0175 + 0.005 * young - 0.004 * old);
  const socket = ball(0.101, 0.0985, 0.032, 0.021, 0.0125, 0.0195), ridge = rod(0.0885, 0.1155, 0.009, 0.071, 0.117, 0.05, 0.0082 + 0.0016 * b, 0.0066);
  const lids = ball(eye[0], eye[1], eye[2], R * 1.13), slit = (x, y, s) => {
    // An almond: the lids meet lower at the nose than at the temple.
    const u = (s - eye[2]) / 0.0152, top = 0.0037 * max(0, 1 - abs(u) ** 2.4) ** 0.7, low = 0.0039 * max(0, 1 - abs(u) ** 2.2) ** 0.8, v = y - eye[1] - 0.0012 * u;
    return max(v - top + 0.0008 * old, -v - low, abs(u) * 0.0152 - 0.0148, eye[0] - x + 0.002) * 0.8;
  };
  const crease = rod(eye[0] + 0.0135, eye[1] + 0.0092, eye[2] - 0.011, eye[0] + 0.006, eye[1] + 0.0082, eye[2] + 0.016, 0.0006, 0.0006);
  const bridge = rod(0.0875, 0.109, 0, 0.1065 + 0.002 * old, 0.0655, 0, 0.0064, 0.0078 + 0.0015 * b), tip = ball(0.1095 + 0.0015 * old, 0.0605 - 0.001 * old, 0, 0.0092, 0.0084, 0.0094 + 0.002 * b), wing = ball(0.0985, 0.0565, 0.0112 + 0.002 * b, 0.0098, 0.0072, 0.0058);
  const nostril = ball(0.1065, 0.0502, 0.0061 + 0.0012 * b, 0.0046, 0.003, 0.0031), groove = rod(0.1005, 0.0475, 0, 0.1005, mouth + 0.0105, 0, 0.0012, 0.0018);
  const upper = all(0.004, rod(0.0958, mouth + 0.0046, 0.0042, 0.082, mouth + 0.0009, 0.0242, 0.0047, 0.002), ball(0.0972, mouth + 0.0042, 0, 0.0042, 0.0036, 0.005)), lower = all(0.004, rod(0.0935, mouth - 0.0052, 0.004, 0.082, mouth - 0.0006, 0.0228, 0.0056, 0.0022), ball(0.0945, mouth - 0.0052, 0, 0.005, 0.005, 0.006));
  const part = rod(0.1035, mouth - 0.0004, 0, 0.0855, mouth + 0.0009, 0.0246, 0.0006, 0.0006), under = ball(0.0985, mouth - 0.0145, 0, 0.0068, 0.0042, 0.0135);
  const laugh = rod(0.0965, 0.0565, 0.0195, 0.082, 0.03, 0.0315, 0.0009 + 0.001 * old, 0.0009), bag = rod(0.0895, eye[1] - 0.0125, 0.022, 0.078, eye[1] - 0.0125, 0.044, 0.0008, 0.0008);
  const ear = (x, y, s) => {
    const u = x + 0.012, v = y - 0.084, lean = u * 0.95 + v * 0.3, tall = v * 0.95 - u * 0.3, w = s - 0.0755 - 0.28 * max(0, -lean);
    const out = hypot(lean / 0.0175, tall / 0.0305) - 1, d = max(out * 0.0175, abs(w) - 0.0045);
    const rim = hypot(out * 0.0175 + 0.0025, w - 0.003) - 0.0032, bowl = ball(0.001, -0.002, 0.007, 0.0085, 0.0145, 0.007)(lean, tall, w);
    return cut(join(join(d, rim, 0.003), ball(0, -0.027, 0.001, 0.008, 0.0085, 0.0045)(lean, tall, w), 0.004), bowl, 0.005);
  };
  const throat = rod(-0.018, 0.045, 0, -0.012, -neck, 0, 0.049 - 0.006 * young, 0.053 - 0.006 * young), cord = rod(-0.03, 0.035, 0.047, 0.028, -0.095, 0.012, 0.0085, 0.008);
  const face = (x, y, z) => {
    const s = abs(z);
    let d = join(cranium(x, y, z), mass(x, y, z), 0.055);
    d = join(d, jaw(x, y, s), 0.032);
    if (y < 0.06) d = join(join(d, throat(x, y, z), 0.022), cord(x, y, s), 0.016);
    if (x < 0.03 && s > 0.045) d = join(d, ear(x, y, s), 0.007);
    if (x < 0.03) return d;
    d = join(d, chin(x, y, z), 0.022);
    d = join(d, cheekbone(x, y, s), 0.028);
    d = join(d, cheek(x, y, s), 0.03);
    d = cut(d, socket(x, y, s), 0.02);
    d = join(d, ridge(x, y, s), 0.015);
    d = join(d, bridge(x, y, z), 0.0135);
    d = join(d, tip(x, y, z), 0.0075);
    d = join(d, wing(x, y, s), 0.0055);
    d = cut(d, nostril(x, y, s), 0.0025);
    d = cut(d, groove(x, y, z), 0.0042);
    d = join(d, upper(x, y, s), 0.0055);
    d = cut(d, under(x, y, z), 0.011);
    d = join(d, lower(x, y, s), 0.0055);
    d = cut(d, part(x, y, s), 0.0032);
    d = cut(d, laugh(x, y, s), 0.007 + 0.004 * old);
    if (old) d = cut(d, bag(x, y, s), 0.005);
    d = join(d, lids(x, y, s), 0.0042);
    d = cut(d, crease(x, y, s), 0.0028);
    if (old && x > 0.05) d += 0.0007 * old * (sin(y * 900 + 30 * noise(x * 60, y * 60, s * 60)) * smooth(y, 0.122, 0.135) + sin(s * 800 + y * 500) * smooth(s, 0.047, 0.054) * smooth(-abs(y - 0.095), -0.02, -0.008));
    return cut(d, slit(x, y, s), 0.0012);
  };
  const local = (g) => (x, y, z, n) => g(x - hx, y - hy, z - hz, n);
  f.paint(local((x, y, z) => {
    const s = abs(z), lips = min(upper(x, y, s), lower(x, y, s)), blush = exp(-((hypot(x - 0.07, y - 0.058, s - 0.04) / 0.022) ** 2)) + 0.8 * exp(-((hypot(x - 0.112, y - 0.06, s) / 0.012) ** 2)) + 0.7 * smooth(s, 0.07, 0.078);
    const round = hypot(x - eye[0] - 0.01, (y - eye[1]) * 1.1, s - eye[2]);
    let c = [...tone, SKIN];
    c = mixed(c, [tone[0] * 1.12, tone[1] * 0.78, tone[2] * 0.7, SKIN], min(1, blush) * 0.5);
    c = mixed(c, [tone[0] * 0.62, tone[1] * 0.5, tone[2] * 0.52, SKIN], exp(-((round / 0.0165) ** 2)) * 0.5);
    c = mixed(c, [tone[0] * 0.98, tone[1] * 0.52, tone[2] * 0.56, SKIN], x > 0.07 ? smooth(-lips, -0.0014, 0.0002) * (1 - 0.4 * old) * (1 - 0.55 * b) : 0);
    c = mixed(c, [tone[0] * 0.3, tone[1] * 0.16, tone[2] * 0.15, SKIN], max(smooth(-part(x, y, s), -0.0022, 0), smooth(-nostril(x, y, s), -0.0015, 0.001)) * 0.85);
    const arch = s > 0.009 && s < 0.053 ? abs(y - 0.1162 - 0.0052 * sin((s - 0.0115) / 0.0375 * 2.2) + 0.004 * ((s - 0.0115) / 0.0375) ** 2) : 9;
    if (x > 0.05) c = mixed(c, [...brows, SKIN], 0.62 * smooth(-arch, -0.0042 + 0.0018 * smooth(s, 0.02, 0.052), -0.0008) * smooth(s, 0.009, 0.014) * smooth(-s, -0.053, -0.045));
    if (beard) c = mixed(c, [...beard, SKIN], 0.55 * smooth(-y, -0.06, -0.03) * smooth(x, 0.01, 0.03));
    return c;
  }), true);
  // The face finely; the back of the skull, which hair or a hood covers, coarsely.
  const solid = (x, y, z) => face(x - hx, y - hy, z - hz), seam = 0.024;
  skin(f, solid, [hx + seam, hy - 0.022, hz - 0.082, hx + 0.126, hy + 0.15, hz + 0.082], step);
  skin(f, solid, [hx - 0.125, hy - neck, hz - 0.1, hx + 0.1, hy + 0.235, hz + 0.1], step * 2.1, null, (x, y, z) => x - hx > seam + step * 3 && y - hy > -0.022 + step * 3 && y - hy < 0.15 - step * 4);
  for (const s of [-1, 1]) eyeball(f, [hx + eye[0], hy + eye[1], hz + eye[2] * s], R, { look: [look[0], look[1], look[2] + 0.03 * s], fine: step < 0.005 ? 1 : 0.6 });
  if (step > 0.006) return face;
  for (const s of [-1, 1]) {
    f.paint([0.018, 0.012, 0.01, HAIR]);
    for (let k = 0; k < 15; k++) {
      const u = k / 14 * 2 - 1, w = eye[2] + 0.0148 * u, y = eye[1] + 0.0012 * u + 0.0037 * max(0, 1 - abs(u) ** 2.4) ** 0.7, x = eye[0] + Math.sqrt(max(1e-6, (R * 1.13) ** 2 - (y - eye[1]) ** 2 - (w - eye[2]) ** 2)) - 0.0004;
      f.tube([v3(hx + x, hy + y, hz + w * s), v3(hx + x + 0.0035, hy + y + 0.0004, hz + (w + 0.0016 * u) * s), v3(hx + x + 0.006, hy + y + 0.0032, hz + (w + 0.0036 * u + 0.0008) * s)], (t) => 0.00055 * (1 - 0.75 * t), 4);
    }
    f.paint([...brows, HAIR]);
    for (let k = 0; k < 84; k++) {
      const t = rng(), v = (rng() - 0.5) * (0.006 - 0.0036 * t), w = 0.0115 + 0.0375 * t, y = 0.1158 + 0.0052 * sin(t * 2.2) - 0.004 * t * t + v;
      let x = 0.11; for (let i = 0; i < 14; i++) x -= face(x, y, w) * 0.8;
      const l = 0.0062 - 0.0014 * t;
      f.tube([v3(hx + x - 0.0006, hy + y, hz + w * s), v3(hx + x + 0.0009 - 0.1 * l, hy + y + l * 0.26 * (1 - 1.3 * t), hz + (w + l * 0.6) * s), v3(hx + x - 0.25 * l, hy + y + l * 0.3 * (1 - 2 * t), hz + (w + l) * s)], (u) => 0.0005 * (1 - 0.7 * u), 4);
    }
  }
  return face;
}

/** Three strands plaited, hanging along `path(t)`; `thick(t)` is how wide the whole plait is. */
export function plait(f, path, thick, turns = 9, sides = 7, parts = 90) {
  for (let k = 0; k < 3; k++) {
    const line = Array.from({ length: parts + 1 }, (_, i) => {
      const t = i / parts, a = t * turns * tau / 2 + k * tau / 3, c = path(t), w = thick(t);
      return v3(c.x - 0.42 * w * sin(2 * a), c.y, c.z + 0.62 * w * sin(a));
    });
    f.tube(line, (t) => thick(t) * 0.47, sides, true);
  }
}

/**
 * A hand closed round something that runs along x. `grip` is the middle of
 * what it holds and `thick` its radius; the wrist is above it. `palm` is +1
 * when the palm faces +z. Fingerless gloves when `glove` is given.
 */
export function gripping(f, { grip: [gx, gy, gz], thick = 0.0165, palm = 1, tone, glove = null, step = 0.0042, straight = [] }) {
  const fingers = [], nails = [];
  for (let k = 0; k < 4; k++) {
    const x = 0.0275 - 0.0192 * k, r = [0.0093, 0.0097, 0.0092, 0.0079][k], R = thick + r * 0.94, slant = 0.1 * (k - 1.5);
    const knuckle = [x * 1.12, 0.0235 - 0.0035 * abs(k - 1.2), -thick - r - 0.005];
    const on = (a, far = R) => [x + 0.006 * slant * a, -far * sin(a), -far * cos(a)];
    const joints = straight.includes(k) ? [knuckle, [x * 1.1, -0.022, -thick - r], [x * 1.05, -0.049, -thick - r + 0.002], [x, -0.07 + 0.006 * abs(k - 1.3), -thick - r + 0.006]] : [knuckle, on(0.55, R + 0.0045), on(1.75, R + 0.0015), on(2.95 - 0.12 * abs(k - 1))];
    fingers.push(all(0.0045, rod(...joints[0], ...joints[1], r * 1.06, r), rod(...joints[1], ...joints[2], r, r * 0.93), rod(...joints[2], ...joints[3], r * 0.93, r * 0.8)));
    nails.push([joints[3], straight.includes(k) ? [x, -0.068, -thick - r * 1.9] : on(2.6, R + r * 0.75), r]);
  }
  const back = all(0.016, rod(0.018, 0.064, -0.0085, 0.027, 0.02, -thick - 0.0075, 0.0165, 0.0115), rod(-0.012, 0.066, -0.0085, -0.029, 0.018, -thick - 0.006, 0.0155, 0.0105), rod(0.002, 0.07, -0.006, 0.001, 0.02, -thick - 0.0085, 0.017, 0.0125));
  const wrist = rod(0.001, 0.125, 0, 0.001, 0.072, -0.004, 0.0255, 0.0232);
  const thumb = all(0.005, rod(0.022, 0.058, 0.002, 0.043, 0.03, 0.008, 0.0155, 0.0118), rod(0.043, 0.03, 0.008, 0.041, 0.006, thick + 0.0075, 0.0112, 0.0102), rod(0.041, 0.006, thick + 0.0075, 0.028, -0.012, thick + 0.0105, 0.01, 0.0078));
  const tendon = (x, y, z) => { let d = 9; for (let k = 0; k < 4; k++) d = min(d, rod(0.003 - 0.003 * k, 0.07, -0.0205, 0.029 - 0.0195 * k, 0.026, -thick - 0.0165, 0.0018, 0.0028)(x, y, z)); return d; };
  const solid = (x, y, z) => {
    let d = join(wrist(x, y, z), back(x, y, z), 0.02);
    d = join(d, tendon(x, y, z), 0.007);
    let g = 9;
    for (const finger of fingers) { const q = finger(x, y, z); g = g > 8 ? q : join(g, q, 0.0022); }
    d = join(d, g, 0.0065);
    return join(d, thumb(x, y, z), 0.008);
  };
  const nail = (x, y, z) => { let d = 9; for (const [, c, r] of nails) d = min(d, ball(...c, r * 0.72, r * 0.9, r * 0.9)(x, y, z)); return min(d, ball(0.032, -0.006, thick + 0.0195, 0.007, 0.0075, 0.004)(x, y, z)); };
  const local = (g) => (x, y, z) => g(x - gx, y - gy, (z - gz) * palm), dark = [tone[0] * 0.72, tone[1] * 0.58, tone[2] * 0.55, SKIN];
  const wide = 0.034 + thick, box = [gx - 0.055, gy - (straight.length ? 0.09 : 0.034 + thick), gz - wide, gx + 0.068, gy + 0.125, gz + wide];
  f.paint(local((x, y, z) => mixed(mixed([...tone, SKIN], dark, 0.6 * smooth(noise(x * 190, y * 190, z * 190), 0.55, 0.9) + 0.3 * smooth(-abs(y - 0.02), -0.008, -0.002)), [tone[0] * 1.45, tone[1] * 1.35, tone[2] * 1.3, SKIN], 0.8 * smooth(-nail(x, y, z), -0.0005, 0.0008))), true);
  skin(f, local(solid), box, step);
  if (glove) {
    // Worn leather over the palm, stopping short of the second knuckles.
    const bare = (x, y, z) => { const a = atan2(-y, -z); return y < 0.012 && a > 0.95 ? 1 : 0; };
    f.paint(glove);
    skin(f, local((x, y, z) => max(solid(x, y, z) - 0.0019 - 0.0006 * sin(y * 420 + 60 * noise(x * 40, y * 40, z * 40)), bare(x, y, z) ? 0.01 : -1, y - 0.108, thumb(x, y, z) < 0.004 ? 0.022 - y : -1)), box, step, null, (x, y, z) => local(solid)(x, y, z) < 0.0006);
  }
}

/** A boot on the left or right (`side`), its ankle at `at`. */
export function boot(f, { at: [ax, ay, az], side, tall = 0.24, tone, sole = [0.045, 0.03, 0.022, 10], step = 0.0062, laced = true }) {
  const shaft = rod(-0.012, tall, 0, 0.004, 0.02, 0, 0.0565, 0.045), heel = ball(-0.028, -0.022, 0, 0.042, 0.047, 0.036), instep = rod(0.008, 0.012, 0, 0.088, -0.034, 0.003, 0.043, 0.032), toes = ball(0.112, -0.046, 0.005, 0.058, 0.03, 0.044), ball_ = ball(0.07, -0.05, 0.006, 0.05, 0.027, 0.046);
  const upper = (x, y, z) => {
    let d = join(shaft(x, y, z), heel(x, y, z), 0.05);
    d = join(d, instep(x, y, z), 0.04);
    d = join(d, join(toes(x, y, z), ball_(x, y, z), 0.03), 0.035);
    // Creases where it bends, and slouch in the leg.
    const t = noise(x * 22, y * 30, z * 22);
    d += 0.0035 * sin((y + 0.55 * x) * 190 + 7 * t) * smooth(-abs(y + 0.3 * x - 0.02), -0.05, -0.01) + 0.005 * sin(y * 78 + 5 * t) * smooth(y, 0.05, 0.1) * smooth(-y, -tall + 0.02, -tall + 0.06);
    return max(d, -0.071 - y, y - tall + 0.005);
  };
  const local = (g) => (x, y, z, n) => g(x - ax, y - ay, (z - az) * side, n);
  const welt = local((x, y, z) => { const d = hypot(max(0, abs(x - 0.049) - 0.072), z - 0.004 * (x > 0 ? 1 : 0)) - (x > 0.02 ? 0.05 : 0.041 + 0.06 * max(0, x)); return max(d - 0.003, abs(y + 0.0745) - 0.0055 - (x < 0.012 ? 0 : 0)); });
  const box = [ax - 0.085, ay - 0.082, az - 0.065, ax + 0.185, ay + tall + 0.02, az + 0.065];
  f.paint(local((x, y, z) => { const t = noise(x * 30, y * 30, z * 30), dusty = smooth(-y, 0.02, 0.065) * 0.6 + 0.25 * smooth(t, 0.5, 0.9); return mixed(mixed(tone, [tone[0] * 1.7, tone[1] * 1.6, tone[2] * 1.5, tone[3]], 0.5 * t), [0.34, 0.24, 0.15, tone[3]], dusty * 0.7); }), true);
  skin(f, local(upper), box, step);
  f.paint(sole);
  skin(f, welt, [ax - 0.08, ay - 0.086, az - 0.065, ax + 0.19, ay - 0.06, az + 0.065], step);
  f.at(ax - 0.03, ay - 0.083, az, 0, () => f.box(0, -0.001, 0, 0.072, 0.012, 0.074, 0.04, true));
  // A turned cuff, a strap, and laces up the front.
  f.paint([tone[0] * 1.5, tone[1] * 1.45, tone[2] * 1.4, tone[3]]);
  skin(f, local((x, y, z) => max(abs(shaft(x, y, z) - 0.0035) - 0.0042, abs(y - tall + 0.018) - 0.0175 - 0.003 * sin(atan2(z, x) * 3))), box, step);
  skin(f, local((x, y, z) => max(upper(x, y, z) - 0.0042, abs(y - 0.016 - 0.55 * (x + 0.02)) - 0.0085)), [ax - 0.075, ay - 0.04, az - 0.06, ax + 0.08, ay + 0.08, az + 0.06], step, null, (x, y, z) => local(upper)(x, y, z) < 0.001);
  if (!laced) return;
  f.paint([0.28, 0.2, 0.12, 10]);
  for (let k = 0; k < 6; k++) {
    const y = 0.06 + k * 0.024, x = (w) => { let q = 0.09; for (let i = 0; i < 12; i++) q -= upper(q, y, w) * 0.9; return q + 0.0016; };
    for (const w of [-1, 1]) f.tube([-1, -0.33, 0.33, 1].map((u) => v3(ax + x(0.017 * u), ay + y + 0.012 * (u * w + 1) / 2, az + 0.017 * u * side)), 0.0019, 5, true);
  }
}
