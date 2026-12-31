// The painter. From the study of the country it plans every brushstroke of
// the finished picture, then hands each one to a note of the song. The work
// goes the way a painting does: ink drawing, thin washes of colour, solid
// colour, form, detail and last the light. By the end of the song every
// stroke has been laid, whoever was playing.
//
// Page units throughout (see land.js). No WebGL.
import { FIELD, HORIZON, LAYERS, dice, lerp, mix } from "./land.js";
import { BRUSH, PASS, boat, cranes, grasses, greatTree, line, mark, smallTree, village } from "./subjects.js";

export { BRUSH, PASS };
export const STRIDE = 20; // floats per stroke, five texels
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/** Reads the study: colour, coverage and the run of the surface at a point of the page. */
export function reader({ w, h, layers }) {
  const index = (x, y) => {
    const i = clamp(Math.floor((x / FIELD.x * 0.5 + 0.5) * w), 0, w - 1), j = clamp(Math.floor((y / FIELD.y * 0.5 + 0.5) * h), 0, h - 1);
    return (j * w + i) * 4;
  };
  const get = {};
  for (const id of LAYERS) {
    const { colour, run } = layers[id];
    get[id] = {
      cover: (x, y) => colour[index(x, y) + 3] / 255,
      colour(x, y) {
        const k = index(x, y);
        return [colour[k] / 255, colour[k + 1] / 255, colour[k + 2] / 255];
      },
      light(x, y) {
        const k = index(x, y);
        return (colour[k] * 0.3 + colour[k + 1] * 0.59 + colour[k + 2] * 0.11) / 255;
      },
      run(x, y) {
        const k = index(x, y), a = run[k] / 127.5 - 1, b = run[k + 1] / 127.5 - 1, l = Math.hypot(a, b) || 1;
        return [a / l, b / l];
      },
      busy: (x, y) => run[index(x, y) + 2] / 255,
      depth: (x, y) => run[index(x, y) + 3] / 255,
    };
  }
  return get;
}

// Follow the surface from a point, half the length each way, stopping at an
// edge or where the colour stops belonging to this stroke.
function trace(field, x, y, length, stray) {
  const [cr, cg, cb] = field.colour(x, y);
  const ends = [];
  const step = length / 6;
  for (const way of [-1, 1]) {
    let px = x, py = y, [dx, dy] = field.run(x, y);
    dx *= way; dy *= way;
    const path = [];
    for (let i = 0; i < 3; i++) {
      const nx = px + dx * step, ny = py + dy * step;
      if (field.cover(nx, ny) < 0.5) break;
      const [r, g, b] = field.colour(nx, ny);
      if (Math.abs(r - cr) + Math.abs(g - cg) + Math.abs(b - cb) > stray) break;
      px = nx; py = ny;
      path.push([px, py]);
      let [ex, ey] = field.run(px, py);
      if (ex * dx + ey * dy < 0) { ex = -ex; ey = -ey; }
      const l = Math.hypot(dx + ex, dy + ey) || 1;
      dx = (dx + ex) / l; dy = (dy + ey) / l;
    }
    ends.push(path);
  }
  const points = [...ends[0].reverse(), [x, y], ...ends[1]];
  if (points.length < 2) return null;
  const n = points.length - 1;
  return [0, 1 / 3, 2 / 3, 1].map((t) => {
    const f = t * n, i = Math.min(n - 1, Math.floor(f)), k = f - i;
    return [lerp(points[i][0], points[i + 1][0], k), lerp(points[i][1], points[i + 1][1], k)];
  });
}

// How each sheet is worked, pass by pass:
// [spacing, half width, length, opacity, how much the study must be doing there]
const WORK = {
  sky: { wash: [0.95, 0.72, 4.2, 0.4, 0], body: [0.42, 0.25, 1.9, 0.8, 0], form: [0.27, 0.12, 0.95, 0.72, 0.16], detail: [0.17, 0.055, 0.55, 0.7, 0.36] },
  far: { wash: [0.7, 0.5, 2.2, 0.42, 0], body: [0.3, 0.17, 0.9, 0.82, 0], form: [0.19, 0.08, 0.5, 0.75, 0.2], detail: [0.13, 0.034, 0.3, 0.7, 0.34] },
  peaks: { wash: [0.62, 0.44, 1.9, 0.45, 0], body: [0.23, 0.125, 0.75, 0.88, 0], form: [0.125, 0.056, 0.4, 0.88, 0.16], detail: [0.078, 0.025, 0.23, 0.88, 0.3] },
  lake: { wash: [0.75, 0.42, 3.4, 0.45, 0], body: [0.25, 0.1, 1.5, 0.85, 0], form: [0.15, 0.045, 0.85, 0.8, 0.2], detail: [0.115, 0.02, 0.5, 0.75, 0.36] },
  shore: { wash: [0.5, 0.36, 1.5, 0.45, 0], body: [0.2, 0.11, 0.55, 0.9, 0], form: [0.11, 0.055, 0.26, 0.9, 0.1], detail: [0.075, 0.028, 0.14, 0.9, 0.24] },
  near: { wash: [0.65, 0.5, 1.9, 0.5, 0], body: [0.27, 0.16, 0.8, 0.92, 0], form: [0.155, 0.075, 0.42, 0.9, 0.12], detail: [0.1, 0.032, 0.24, 0.9, 0.3] },
};
const AREA = { sky: "sky", far: "far", peaks: "peaks", lake: "lake", shore: "wood", near: "bank" };

function surface(id, field, land, rng, keep, out) {
  const { palette } = land;
  for (const [name, [gap, w, length, alpha, need]] of Object.entries(WORK[id])) {
    const pass = PASS[name], fine = pass >= PASS.form;
    for (let gy = -FIELD.y; gy < FIELD.y; gy += gap) {
      for (let gx = -FIELD.x; gx < FIELD.x; gx += gap) {
        const x = gx + rng() * gap, y = gy + rng() * gap;
        if (field.cover(x, y) < 0.5) continue;
        if (fine && keep.some((k) => ((x - k.x) / k.rx) ** 2 + ((y - k.y) / k.ry) ** 2 < 1)) continue;
        const busy = field.busy(x, y);
        if (busy < need * (0.55 + rng() * 0.9)) continue;
        const points = trace(field, x, y, length * (0.7 + rng() * 0.6), pass === PASS.wash ? 9 : pass === PASS.body ? 0.55 : 0.3);
        if (!points) continue;
        let wide = w * (0.75 + rng() * 0.5);
        // Washes keep back from an edge, or they'd stain what lies behind it.
        if (pass === PASS.wash && id !== "sky") {
          const r = wide * 0.75, out_ = [[r, 0], [-r, 0], [0, r], [0, -r]].filter(([a, b]) => Math.abs(x + a) < FIELD.x && Math.abs(y + b) < FIELD.y && field.cover(x + a, y + b) < 0.5).length;
          if (out_ > 1) continue;
          if (out_) wide *= 0.5;
        }
        let colour = field.colour(x, y);
        // Fresh pigment: each stroke a touch purer than the study and never
        // quite the same as its neighbour.
        const grey = (colour[0] + colour[1] + colour[2]) / 3, pure = pass === PASS.wash ? 1.22 : 1.12;
        const value = (rng() - 0.5) * (pass === PASS.wash ? 0.05 : 0.085), warm = (rng() - 0.5) * 0.05;
        colour = colour.map((c, i) => clamp(grey + (c - grey) * pure + value + [warm, 0, -warm][i], 0, 1));
        if (pass === PASS.wash) colour = mix(colour, palette.sun, 0.1);
        out.push(mark(AREA[id], id, pass, points, wide, colour,
          { brush: pass === PASS.wash ? BRUSH.wash : BRUSH.flat, alpha, dry: pass === PASS.body ? 0.22 : 0.45, vary: 0.11 }));
      }
    }
  }
}

// The drawing. Ink follows every edge in the study, thin and grey far off
// and black and full close to, and the joints inside the rock.
function drawing(id, field, land, rng, out) {
  const { palette } = land;
  const spec = { far: [0.013, 0.42, 0.55], peaks: [0.02, 0.74, 0.85], shore: [0.017, 0.7, 0.8], near: [0.03, 0.9, 0.95] }[id];
  const [w, tone, alpha] = spec, e = 0.03;
  const ink = mix(palette.mist, palette.ink, tone);
  const mass = (x, y) => (Math.abs(x) > FIELD.x || Math.abs(y) > FIELD.y ? 0 : field.cover(x, y) * (1.5 - field.depth(x, y)));
  const edge = (x, y) => {
    const gx = mass(x + e, y) - mass(x - e, y), gy = mass(x, y + e) - mass(x, y - e);
    return [gx, gy, Math.hypot(gx, gy)];
  };
  const cell = 0.1, used = new Set(), key = (x, y) => Math.round(x / cell) * 4096 + Math.round(y / cell);
  const seeds = [];
  for (let y = -FIELD.y; y < FIELD.y; y += 0.055) for (let x = -FIELD.x; x < FIELD.x; x += 0.055) {
    const s = edge(x, y)[2];
    if (s > 0.16) seeds.push([s + rng() * 0.3, x, y]);
  }
  seeds.sort((a, b) => b[0] - a[0]);
  for (const [, x, y] of seeds) {
    if (used.has(key(x, y))) continue;
    const sides = [];
    for (const way of [-1, 1]) {
      let px = x, py = y, lx = 0, ly = 0;
      const path = [];
      for (let i = 0; i < 26; i++) {
        const [gx, gy, s] = edge(px, py);
        if (s < 0.09) break;
        let dx = (-gy / s) * way, dy = (gx / s) * way;
        if (i && dx * lx + dy * ly < 0.1) break;
        px += dx * 0.05; py += dy * 0.05; lx = dx; ly = dy;
        const k = key(px, py);
        if (i > 2 && used.has(k)) break;
        path.push([px, py]);
      }
      sides.push(path);
    }
    const path = [...sides[0].reverse(), [x, y], ...sides[1]];
    for (const [a, b] of path) used.add(key(a, b));
    if (path.length < 5) continue;
    for (let i = 0; i + 4 < path.length; i += 15) {
      const j = Math.min(path.length - 1, i + 17), at = (t) => path[Math.round(lerp(i, j, t))];
      const points = [at(0), at(1 / 3), at(2 / 3), at(1)];
      if (rng() < 0.5) points.reverse();
      const more = { brush: BRUSH.line, alpha, dry: 0.4 };
      const width = w * (0.7 + rng() * 0.7);
      out.push(mark("drawing", id, PASS.ink, points, width, ink, more));
      // The bone line is restated over the finished colour, lighter.
      if (rng() < (id === "far" ? 0.35 : 0.72)) out.push(mark("drawing", id, PASS.detail, points, width * 0.62, ink, { ...more, alpha: alpha * 0.72 }));
    }
  }
  if (id === "near") return;
  // Texture strokes down the joints, where the study is darkest.
  const gap = id === "peaks" ? 0.15 : 0.24;
  for (let y = -FIELD.y; y < FIELD.y; y += gap) for (let x = -FIELD.x; x < FIELD.x; x += gap) {
    const px = x + rng() * gap, py = y + rng() * gap;
    if (field.cover(px, py) < 0.5 || field.light(px, py) > (id === "peaks" ? 0.5 : 0.42) || rng() < 0.25) continue;
    const points = trace(field, px, py, 0.5 + rng() * 0.4, 1.2);
    if (points) out.push(mark("drawing", id, PASS.ink, points, w * (0.8 + rng() * 1.3), ink, { brush: BRUSH.flat, alpha: alpha * 0.6, dry: 0.92 }));
  }
}

// The last of the light: the sun's edge on the crests, its road across the
// water, and gold laid into the clouds.
function lighting(get, land, rng, keep, out) {
  const { palette, sun, night } = land;
  const ring = (r, w, n, colour, alpha, pass) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * 6.283, d = r * Math.sqrt(rng()), arc = 0.5 + rng() * 0.7;
      const p = [0, 1, 2, 3].map((k) => [sun.x + Math.cos(a + (arc * k) / 3) * d, sun.y + Math.sin(a + (arc * k) / 3) * d]);
      out.push(mark("sun", "sky", pass, p, w * (0.7 + rng() * 0.6), colour, { alpha, dry: 0.15, vary: 0.05 }));
    }
  };
  ring(sun.r * 0.9, 0.12, 34, mix(palette.sun, palette.glow, night ? 0.05 : 0.16), 0.9, PASS.form);
  ring(sun.r * 0.82, 0.075, 40, palette.sun, 0.95, PASS.light);
  for (let i = 0; i < 90; i++) {
    const a = rng() * 6.283, r = sun.r * (1.12 + rng() * rng() * 3.2), arc = 0.12 + rng() * 0.35;
    const p = [0, 1, 2, 3].map((k) => [sun.x + Math.cos(a + (arc * k) / 3) * r, sun.y + Math.sin(a + (arc * k) / 3) * r]);
    out.push(mark("sun", "sky", PASS.light, p, 0.03 + rng() * 0.03, mix(palette.sun, palette.glow, rng() * 0.7), { alpha: 0.5, dry: 0.85 }));
  }
  const catches = (id, area, gap, w, length, over, colour, alpha) => {
    const field = get[id];
    for (let y = -FIELD.y; y < FIELD.y; y += gap) for (let x = -FIELD.x; x < FIELD.x; x += gap) {
      const px = x + rng() * gap, py = y + rng() * gap;
      if (field.cover(px, py) < 0.5 || keep[id]?.some((k) => ((px - k.x) / k.rx) ** 2 + ((py - k.y) / k.ry) ** 2 < 1.1)) continue;
      const l = field.light(px, py), around = (field.light(px - 0.16, py) + field.light(px + 0.16, py) + field.light(px, py - 0.16) + field.light(px, py + 0.16)) / 4;
      if (l - around < over * (0.6 + rng() * 0.8)) continue;
      const points = trace(field, px, py, length * (0.6 + rng() * 0.8), 0.35);
      if (points) out.push(mark(area, id, PASS.light, points, w * (0.5 + rng() * rng() * 1.3), mix(field.colour(px, py), colour, 0.4 + rng() * 0.3), { alpha, dry: 0.5 }));
    }
  };
  catches("sky", "gold", 0.13, 0.034, 0.8, 0.035, night ? palette.cloudLit : palette.gold, night ? 0.4 : 0.5);
  catches("peaks", "peaks", 0.09, 0.019, 0.36, 0.06, palette.sun, 0.74);
  catches("far", "far", 0.14, 0.02, 0.3, 0.03, palette.gold, 0.5);
  catches("shore", "wood", 0.07, 0.022, 0.12, 0.06, mix(palette.greenLit, palette.sun, 0.55), 0.85);
  catches("near", "bank", 0.1, 0.022, 0.2, 0.06, mix(palette.greenLit, palette.sun, 0.4), 0.8);
  for (let i = 0; i < 420; i++) {
    const down = 0.12 + rng() ** 1.5 * 4.7, y = HORIZON - down, spread = 0.22 + down * 0.2;
    const x = sun.x + (rng() + rng() + rng() - 1.5) * spread * 1.6, half = (0.07 + rng() * 0.22) * (0.5 + down * 0.22);
    if (get.lake.cover(x, y) < 0.5 || get.near.cover(x, y) > 0.5) continue;
    out.push(mark("glints", "lake", PASS.light, line(x - half, y, x + half, y + (rng() - 0.5) * 0.02), 0.01 + rng() * 0.008 * (1 + down * 0.4), mix(palette.sun, palette.glow, rng() * 0.45), { brush: BRUSH.line, alpha: 0.88 }));
  }
  for (let i = 0; i < 260; i++) {
    const x = (rng() * 2 - 1) * FIELD.x, y = HORIZON - 0.3 - rng() ** 1.4 * 4.5, half = 0.06 + rng() * 0.2;
    if (get.near.cover(x, y) > 0.5 || get.shore.cover(x, y) > 0.5) continue;
    out.push(mark("glints", "lake", PASS.light, line(x - half, y, x + half, y), 0.008 + rng() * 0.006, mix(get.lake.colour(x, y), palette.cloudLit, 0.65), { brush: BRUSH.line, alpha: 0.7 }));
  }
  for (let i = 0; i < 240; i++) {
    // Flecks of gold leaf, thickest near the light.
    const a = rng() * 6.283, r = 0.9 + rng() ** 0.7 * 7, x = sun.x + Math.cos(a) * r, y = sun.y + Math.sin(a) * r * 0.6;
    if (Math.abs(x) > FIELD.x || y > FIELD.y || y < 0) continue;
    const s = 0.008 + rng() ** 3 * 0.03;
    out.push(mark("gold", "sky", PASS.light, line(x - s, y, x + s, y + (rng() - 0.5) * s), s, palette.gold, { brush: BRUSH.fleck, alpha: 0.85 }));
  }
}

/** Every stroke of the finished picture, in no particular order. */
export function design(study, land) {
  const get = reader(study), out = [], { side } = land;
  const rng = dice(land.seed ^ 0x51ed);
  const topOf = (id, x, from = FIELD.y, to = -FIELD.y) => {
    for (let y = from; y > to; y -= 0.03) if (get[id].cover(x, y) > 0.5) return y;
    return null;
  };
  const shore = (x) => {
    const crest = topOf("shore", x, 2, HORIZON - 2.4);
    if (crest == null) return null;
    let water = crest;
    while (water > -FIELD.y && get.shore.cover(x, water - 0.03) > 0.5) water -= 0.03;
    return crest - water > 0.12 ? { crest, water } : null;
  };
  const homes = village(land, rng, shore), sampan = boat(land, rng);
  const keep = { shore: [...homes.keep, ...sampan.keep] };
  for (const id of LAYERS) surface(id, get[id], land, rng, keep[id] ?? [], out);
  for (const id of ["far", "peaks", "shore", "near"]) drawing(id, get[id], land, rng, out);

  // Pines take hold wherever the crags are green, above all on the crests.
  const sites = [];
  for (let i = 0; i < 4200 && sites.length < 150; i++) {
    const x = (rng() * 2 - 1) * FIELD.x, y = -1.2 + rng() * 6.4;
    if (get.peaks.cover(x, y) < 0.5) continue;
    const [r, g, b] = get.peaks.colour(x, y), crest = get.peaks.cover(x, y + 0.12) < 0.5;
    if (!(crest || (g > b * 1.02 && g > r * 0.98 && rng() < 0.3))) continue;
    if (sites.some((s) => Math.hypot(s[0] - x, s[1] - y) < 0.17)) continue;
    sites.push([x, y, crest]);
  }
  for (const [x, y, crest] of sites) out.push(...smallTree(land, rng, x, y - 0.03, (crest ? 0.2 : 0.17) + rng() * 0.17, "peaks", clamp(0.42 - (y + 1) * 0.1, 0.06, 0.5)));
  const wood = [];
  for (let i = 0; i < 5200 && wood.length < 210; i++) {
    const x = (rng() * 2 - 1) * FIELD.x, y = HORIZON - 1 + rng() * 1.9;
    if (get.shore.cover(x, y) < 0.5) continue;
    if (homes.keep.some((k) => Math.abs(k.x - x) < k.rx * 1.05 && y < k.y + k.ry && y > k.y - k.ry * 1.7)) continue;
    if (wood.some((s) => Math.hypot(s[0] - x, (s[1] - y) * 1.6) < 0.17)) continue;
    wood.push([x, y]);
  }
  wood.sort((a, b) => b[1] - a[1]);
  for (const [x, y] of wood) out.push(...smallTree(land, rng, x, y, 0.27 + rng() * 0.25 + (HORIZON - y) * 0.12, "shore", clamp(0.16 + (y - HORIZON) * 0.2, 0, 0.35)));
  out.push(...homes.strokes, ...sampan.strokes, ...cranes(land, rng));

  const footX = -side * 6.35, foot = topOf("near", footX, 0) ?? -2.9;
  out.push(...greatTree(land, rng, [footX, foot - 0.12]).strokes);
  out.push(...grasses(land, rng, (x) => topOf("near", x, 0)));
  lighting(get, land, rng, keep, out);
  return out.filter((s) => s.p.every(Number.isFinite));
}

// Who paints what. The first family listed that is playing at the time
// takes the work; after that, anyone.
const HANDS = {
  sky: ["pads", "winds", "keys"], far: ["sub", "bass", "pads"], peaks: ["bass", "brass", "sub"], lake: ["keys", "pads", "sub"],
  wood: ["snare", "plucked", "brass"], bank: ["kick", "tom", "bass"], drawing: ["lead", "keys", "strings", "plucked"],
  tree: ["strings", "plucked", "lead"], leaves: ["strings", "plucked", "winds", "lead"], grove: ["perc", "tom", "plucked"],
  village: ["brass", "lead", "keys"], lamps: ["mallets", "brass", "lead"], boat: ["winds", "lead", "keys"], birds: ["mallets", "winds", "lead"],
  grass: ["plucked", "tom", "perc"], flowers: ["mallets", "winds", "plucked"], sun: ["cymbal", "brass", "pads"], gold: ["cymbal", "hats", "pads"],
  glints: ["hats", "cymbal", "keys"],
};
// Home ground for each family, so everyone who plays has something to do.
export const HOME = {
  sub: ["far", "peaks"], bass: ["peaks", "far"], strings: ["leaves", "tree"], plucked: ["grass", "leaves", "tree"], mallets: ["birds", "flowers", "lamps"],
  winds: ["sky", "boat", "leaves"], brass: ["village", "peaks"], pads: ["sky", "lake"], keys: ["lake", "sky"], lead: ["drawing", "village"],
  kick: ["bank", "peaks"], tom: ["bank", "grove", "grass"], snare: ["wood", "grove"], perc: ["grove", "wood"], hats: ["glints", "lake", "wood"], cymbal: ["sun", "gold", "sky"],
};

/** When each pass of the work is done, in bars. */
export function timetable({ bars, peak, outro }) {
  const end = Math.max(outro, peak + 2);
  const span = (a, b) => [a, Math.max(a + 0.5, b)];
  return [span(0, end * 0.15), span(end * 0.035, end * 0.3), span(end * 0.13, end * 0.55), span(end * 0.32, end * 0.78),
    span(Math.min(end * 0.5, peak * 0.86), end * 0.95), span(peak, end + (bars - end) * 0.55)];
}

// Split strokes among notes: high strokes to high notes, and across the
// page as time goes by. Each note ends up with one compact patch of work.
// The edges of a patch are kept loose so no seam shows between two hands.
function share(strokes, notes, axis, give) {
  if (!strokes.length || !notes.length) return;
  if (notes.length === 1) return give(notes[0], strokes);
  if (strokes.length === 1) return give(notes[0], strokes);
  const tuned = axis === 0 && notes[0].midi !== null && notes.some((n) => n.midi !== notes[0].midi);
  if (tuned) {
    notes.sort((a, b) => (a.midi ?? 0) - (b.midi ?? 0) || a.start - b.start);
    strokes.sort((a, b) => a.p[1] + a.p[7] + a.loose - b.p[1] - b.p[7] - b.loose);
  } else {
    notes.sort((a, b) => a.start - b.start);
    strokes.sort((a, b) => a.p[0] + a.p[6] + a.loose - b.p[0] - b.p[6] - b.loose);
  }
  const half = notes.length >> 1;
  let left = 0, all = 0;
  notes.forEach((n, i) => { all += n.weight; if (i < half) left += n.weight; });
  const cut = clamp(Math.round((strokes.length * left) / all), 1, strokes.length - 1);
  const [n0, n1, s0, s1] = [notes.slice(0, half), notes.slice(half), strokes.slice(0, cut), strokes.slice(cut)];
  share(s0, n0, 1 - axis, give);
  share(s1, n1, 1 - axis, give);
}

/**
 * Give every stroke a moment. Returns new strokes with `born` and `dur` in
 * steps, `part` (whose note it is) and `seed`. Notes with no work left to do
 * still touch the page: they glaze over a stroke that is already there.
 */
export function assign(strokes, parts, { bars, sps, peak, outro, seed = 1 }) {
  const windows = timetable({ bars, peak, outro }), total = bars * 16, last = total - 1 / sps;
  const rng = dice(seed + 77);
  const notes = parts.map((part, index) => part.notes
    .filter((n) => n.start >= 0 && n.start < total)
    .map((n) => ({ start: n.start, length: n.length ?? 0, midi: n.midi ?? null, part: index,
      weight: (0.35 + Math.min(1, n.velocity ?? 1)) * (0.6 + Math.min(3, (n.length ?? 0) * sps)) }))
    .sort((a, b) => a.start - b.start));
  const busy = new Set(), out = [], laid = parts.map(() => []);
  const within = (index, [a, b]) => notes[index].filter((n) => n.start >= a * 16 && n.start < b * 16);

  const groups = new Map();
  for (const s of strokes) {
    const key = `${s.area}/${s.pass}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const give = (note, list) => {
    busy.add(note);
    list.sort((a, b) => a.p[0] + a.p[1] * 0.6 - b.p[0] - b.p[1] * 0.6);
    // A held note works steadily through its patch, a short one dashes it off.
    const time = clamp(note.length * sps, Math.min(0.9, 0.12 + list.length * 0.03), 3.2) / sps;
    list.forEach((s, i) => {
      const reach = Math.hypot(s.p[6] - s.p[0], s.p[7] - s.p[1]);
      const dur = clamp(0.1 + reach * 0.2, 0.1, 0.8) / sps;
      const born = Math.min(note.start + (list.length > 1 ? (i / list.length) * time : 0), Math.max(note.start, last - dur));
      const stroke = { ...s, born, dur, part: note.part, seed: rng() };
      out.push(stroke);
      if (s.pass <= PASS.form) laid[note.part].push(stroke);
    });
  };

  const order = (area) => {
    const first = HANDS[area];
    const rank = (p) => {
      const i = first.indexOf(p.family);
      if (i >= 0) return i;
      return HOME[p.family].includes(area) ? 5 + HOME[p.family].indexOf(area) : 20;
    };
    return parts.map((p, i) => [rank(p), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  };
  for (const [key, list] of groups) {
    const [area, pass] = key.split("/"), ranked = order(area);
    let window = windows[pass];
    // The back of the picture goes first.
    const back = LAYERS.indexOf(list[0].layer) / (LAYERS.length - 1), width = window[1] - window[0];
    if (+pass > 0 && +pass < 5) window = [window[0] + width * 0.3 * back, window[1] - width * 0.22 * (1 - back)];
    // Worked through in stretches of a few bars, so there is always a brush
    // on the paper whoever happens to be playing.
    const stretches = Math.max(1, Math.min(8, Math.round((window[1] - window[0]) / 3), Math.ceil(list.length / 6)));
    const sweep = (rng() < 0.5 ? -1 : 1), lift = (rng() - 0.5) * 1.2;
    // The drawing spreads out from the middle of the page, colour sweeps across it.
    for (const s of list) s.order = (+pass ? s.p[0] * sweep + s.p[1] * lift : Math.hypot(s.p[0] * 0.7, s.p[1])) + (rng() - 0.5) * 2.4;
    list.sort((a, b) => a.order - b.order);
    const span = (window[1] - window[0]) / stretches;
    for (let k = 0; k < stretches; k++) {
      const work = list.slice(Math.round((k * list.length) / stretches), Math.round(((k + 1) * list.length) / stretches));
      deal(work, ranked, [window[0] + k * span, window[0] + (k + 1) * span]);
    }
  }
  function deal(list, ranked, window) {
    if (!list.length) return;
    let hands = [];
    for (let widen = 0; widen < 6 && !hands.length; widen++) {
      const w = [Math.max(0, window[0] - widen * (widen > 2 ? 4 : 1)), Math.min(bars, window[1] + widen * (widen > 2 ? 3 : 1))];
      const best = ranked.map(([r, i]) => [r, i, within(i, w)]).filter(([, , n]) => n.length);
      if (!best.length) continue;
      // Everyone in the leading family who is playing, split across the page.
      const lead = best[0][0];
      hands = best.filter(([r]) => r === lead).slice(0, lead === 20 ? 2 : 99);
    }
    if (!hands.length) hands = [[0, 0, notes.flat().slice(-1)]];
    if (!hands[0][2].length) return;
    const weight = hands.map(([, , n]) => 1 + Math.sqrt(n.length)), all = weight.reduce((a, b) => a + b);
    for (const s of list) s.loose = (rng() - 0.5) * 1.5;
    const across = list.slice().sort((a, b) => a.p[0] + a.loose - b.p[0] - b.loose);
    let from = 0;
    hands.forEach(([, , n], i) => {
      const to = i === hands.length - 1 ? across.length : Math.min(across.length, from + Math.ceil((across.length * weight[i]) / all));
      const mine = across.slice(from, to);
      from = to;
      const use = n.length > mine.length ? Array.from({ length: mine.length }, (_, k) => n[Math.floor(((k + 0.5) * n.length) / mine.length)]) : n;
      share(mine, use.map((x) => x), 0, give);
    });
  }

  // Anyone still idle retouches their own ground.
  const all = out.filter((s) => s.pass >= PASS.body && s.pass <= PASS.detail).sort((a, b) => a.born - b.born);
  parts.forEach((part, index) => {
    const home = HOME[part.family][0], own = laid[index].sort((a, b) => a.born - b.born);
    const ground = own.length > 12 ? own : all.filter((s) => s.area === home || HOME[part.family].includes(s.area));
    const from = ground.length ? ground : all;
    if (!from.length) return;
    for (const note of notes[index]) {
      if (busy.has(note)) continue;
      let hi = from.length;
      while (hi > 1 && from[hi - 1].born > note.start) hi = hi > 64 ? hi >> 1 : hi - 1;
      const s = from[Math.floor(rng() * hi)];
      const early = s.born > note.start - 1;
      const dx = (rng() - 0.5) * s.w, dy = (rng() - 0.5) * s.w, tint = (rng() - 0.5) * 0.1;
      out.push({ ...s, p: s.p.map((v, i) => v + (i % 2 ? dy : dx)), w: s.w * (0.35 + rng() * 0.25), alpha: s.alpha * (early ? 0.22 : 0.5),
        colour: s.colour.map((c) => clamp(c + tint, 0, 1)), born: note.start, dur: 0.16 / sps, part: index, seed: rng(), touch: 1 });
    }
  });
  return out.sort((a, b) => a.born - b.born);
}

/** One float array per sheet of depth, in the order the strokes are laid. */
export function pack(strokes) {
  const lists = Object.fromEntries(LAYERS.map((id) => [id, []]));
  for (const s of strokes) lists[s.layer].push(s);
  return Object.fromEntries(LAYERS.map((id) => {
    const list = lists[id], data = new Float32Array(list.length * STRIDE), born = new Float32Array(list.length);
    let longest = 0;
    list.forEach((s, i) => {
      born[i] = s.born;
      longest = Math.max(longest, s.dur);
      data.set([...s.p, s.born, s.dur, s.w, s.brush, ...s.colour, s.alpha, s.seed, s.dry, s.vary, s.touch ?? 0], i * STRIDE);
    });
    return [id, { data, born, longest, count: list.length }];
  }));
}

/** Index of the first stroke born after `step`. */
export function upTo(born, step) {
  let lo = 0, hi = born.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (born[mid] <= step) lo = mid + 1; else hi = mid;
  }
  return lo;
}
