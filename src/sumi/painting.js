// The painting is planned before a note sounds. Each part gets a subject: a
// set of places where its brush may land, sorted by height on the page. A
// note takes the free place nearest its pitch and is drawn there for as long
// as it sounds, so the picture at any position is a function of the notes
// before it. A seek shows the right painting without replaying anything.
//
// Everything here is in page units (the sheet is 16 by 12, origin at its
// centre) plus a depth behind the sheet. No WebGL.
import { grounds } from "./brushes.js";

export const BRUSH = { line: 0, wash: 1, dry: 2, blot: 3, spatter: 4, leaf: 5, fan: 6, bird: 7, ripple: 8, mist: 9 };
export const TINT = { ink: 0, indigo: 1, malachite: 2, ochre: 3, pine: 4, spring: 5, vermilion: 6, peach: 7, water: 8 };
export const SUN = { x: -1.5, y: 2.55 };
export const SPAN = 32; // page units covered by the ridge profiles
export const SAMPLES = 512;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const lerp = (a, b, t) => a + (b - a) * t;

export function dice(seed) {
  seed >>>= 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function noise1(x, seed) {
  const i = Math.floor(x), f = x - i;
  const at = (n) => {
    let h = Math.imul(n ^ seed, 374761393);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return lerp(at(i), at(i + 1), f * f * (3 - 2 * f));
}

// Seven ridges from the far ranges to the banks at our feet: [x, height,
// left width, right width] for each summit. The song's name moves them a
// little, so every song has its own country.
const RIDGES = [
  { id: "far0", z: -15, base: 0.05, tone: 0.34, tint: TINT.indigo, rough: 0.5, hills: 0.5,
    peaks: [[3.1, 4.25, 1.15, 1.7], [5.9, 2.5, 1.2, 1.9], [-6.8, 1.9, 2.6, 2.2], [10.8, 3.0, 1.8, 2], [-12.6, 2.9, 2, 2.4]] },
  { id: "far1", z: -12, base: -0.55, tone: 0.5, tint: TINT.indigo, rough: 0.42, hills: 0.3,
    peaks: [[-4.3, 2.9, 1.5, 1.2], [-1.9, 1.5, 0.9, 1.3], [8.4, 1.7, 2.1, 2.2], [-10.4, 2.4, 2, 1.8], [13.5, 2.3, 2, 2]] },
  { id: "mid0", z: -8, base: -1.75, tone: 0.95, tint: TINT.malachite, rough: 0.34, hills: 0,
    peaks: [[-7.7, 2.75, 1.3, 1.0], [-5.6, 1.5, 0.8, 1.25], [-11.2, 3.3, 2, 1.6]] },
  { id: "mid1", z: -6.5, base: -1.95, tone: 0.9, tint: TINT.malachite, rough: 0.26, hills: 0,
    peaks: [[4.9, 0.95, 1.9, 1.3], [8.1, 2.0, 1.5, 1.6], [11.6, 2.4, 1.8, 2]] },
  { id: "bankL", z: -2, base: -6.7, tone: 1.35, tint: TINT.ochre, rough: 0.3, hills: 0,
    peaks: [[-8.3, 3.9, 2.4, 1.6], [-5.5, 3.0, 1.2, 1.35], [-11.8, 4.6, 3, 2]] },
  { id: "bankR", z: -1.2, base: -6.8, tone: 1.2, tint: TINT.ochre, rough: 0.26, hills: 0,
    peaks: [[7.8, 2.2, 1.5, 1.8], [11, 3.0, 2, 2.5]] },
  // Rocks standing in the lake, so the heaviest drops land where every shot can see them.
  { id: "isle", z: -3.7, base: -4.2, tone: 1.25, tint: TINT.ochre, rough: 0.22, hills: 0,
    peaks: [[-2.1, 0.9, 0.42, 0.8], [-1.05, 0.5, 0.3, 0.5], [3.3, 0.6, 0.5, 0.65]] },
];
export const ROWS = RIDGES.length;

export function land(seed = 1) {
  const rng = dice(seed);
  const rows = {};
  RIDGES.forEach((spec, index) => {
    const peaks = spec.peaks.map(([x, h, l, r]) =>
      [x + (rng() - 0.5) * 0.7, h * (0.9 + rng() * 0.2), l * (0.85 + rng() * 0.3), r * (0.85 + rng() * 0.3)]);
    const salt = Math.floor(rng() * 1e6);
    const body = (x) => {
      let y = spec.hills * (0.35 + 0.65 * noise1(x * 0.21 + 40, salt));
      for (const [px, h, l, r] of peaks) y += h * Math.exp(-(Math.abs((x - px) / (x < px ? l : r)) ** 1.55));
      return y;
    };
    const height = (x) => {
      const y = body(x);
      // Crags: three octaves of folded noise, quiet where the land is low.
      let crag = 0;
      for (let o = 0, f = 0.9, a = 0.55; o < 3; o++, f *= 2.3, a *= 0.5) {
        crag += a * (1 - Math.abs(2 * noise1(x * f + 9 * o, salt + o) - 1));
      }
      return spec.base + y + spec.rough * (crag - 0.45) * clamp(y / 1.4, 0, 1);
    };
    rows[spec.id] = { ...spec, index, peaks, height };
  });
  return { rows, list: Object.values(rows) };
}

/** Ridge heights for the shader's stencil, one row per ridge. */
export function profile(world) {
  const table = new Float32Array(world.list.length * SAMPLES);
  world.list.forEach((row, r) => {
    for (let i = 0; i < SAMPLES; i++) table[r * SAMPLES + i] = row.height(((i + 0.5) / SAMPLES - 0.5) * SPAN);
  });
  return table;
}

/**
 * Where each note sits between the bottom and top of its subject. Ranking
 * the pitches spreads a narrow part over the whole subject; notes on one
 * pitch share its slice of the range, so higher still means higher.
 */
export function heights(notes) {
  const count = new Map();
  for (const { midi } of notes) count.set(midi ?? 60, (count.get(midi ?? 60) ?? 0) + 1);
  const below = new Map();
  let sum = 0;
  for (const midi of [...count.keys()].sort((a, b) => a - b)) {
    below.set(midi, sum);
    sum += count.get(midi);
  }
  const seen = new Map();
  return notes.map(({ midi }) => {
    const m = midi ?? 60, j = seen.get(m) ?? 0;
    seen.set(m, j + 1);
    return (below.get(m) + ((j * 0.618034 + 0.31) % 1) * count.get(m)) / sum;
  });
}

// A stroke runs from `a` to `b`, bowed sideways by `bend` of its length.
function stroke(ax, ay, bx, by, bend, rest) {
  const mx = (ax + bx) / 2 - (by - ay) * bend, my = (ay + by) / 2 + (bx - ax) * bend;
  return { x0: ax, y0: ay, x1: mx, y1: my, x2: bx, y2: by, z: -1, w: 0.03, brush: BRUSH.line,
    mask: -1, tint: TINT.ink, sway: 0, shape: 0, gain: 0.5, water: 0, ...rest };
}

function shuffle(list, rng) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Evenly thin a list that has more places than the part has notes for.
function thin(list, want) {
  if (list.length <= want) return list;
  return Array.from({ length: want }, (_, i) => list[Math.floor((i + 0.5) * list.length / want)]);
}

// The lake lies on a plane that tips up towards the far shore, as the
// ground does in a scroll painting.
const lakeDepth = (y) => lerp(-6.2, -2.3, clamp((-1.95 - y) / 2.6, 0, 1));
function lakeSpan(world, y) {
  const { bankL, bankR, mid0, mid1 } = world.rows;
  let left = -9.5, right = 9.5;
  const stands = (row, x) => row.height(x) - row.base > 0.3 && row.height(x) > y - 0.15;
  for (let x = -9.5; x < 0; x += 0.25) if (stands(bankL, x) || stands(mid0, x)) left = x + 0.4;
  for (let x = 9.5; x > 0; x -= 0.25) if (stands(bankR, x) || stands(mid1, x)) right = x - 0.4;
  return [left, right];
}

const SUBJECTS = {
  // Broad strokes laid side by side, stencilled by the ridge they belong to.
  washes(part, rng, world, ids) {
    const slots = [];
    for (const id of ids) {
      const row = world.rows[id];
      for (let x = -12.5; x <= 12.5; x += 1.5 + rng() * 0.6) {
        const top = row.height(x), rise = top - row.base;
        if (rise < 0.4) continue;
        const tiers = Math.min(4, Math.ceil(rise / 1.05));
        for (let j = 0; j < tiers; j++) {
          const g = 1 - j / tiers;
          const y = j ? row.base + g * rise - 0.15 : top - 0.32;
          const length = 3.1 + rng() * 1.3, dir = rng() < 0.5 ? 1 : -1;
          const slope = (row.height(x + 0.8) - row.height(x - 0.8)) / 1.6 * 0.6 * g;
          slots.push({
            h: y, stretch: true, max: 5, ink: row.tone * (0.5 + 0.5 * g) / 1.55,
            mark: stroke(x - dir * length / 2, y - dir * slope * length / 2, x + dir * length / 2, y + dir * slope * length / 2,
              (rng() - 0.5) * 0.1, { z: row.z, w: 0.66 + rng() * 0.22, brush: BRUSH.wash, mask: row.index, tint: row.tint, gain: 0.75 }),
          });
        }
      }
    }
    return { slots, passes: [0.5, 0.3, 0.2] };
  },

  // Heavy drops that build a bank, crest first.
  drops(part, rng, world, ids) {
    const slots = [];
    for (const id of ids) {
      const row = world.rows[id];
      const far = row.z < -5 ? 1.7 : 1;
      for (let x = -12; x <= 12; x += (0.62 + rng() * 0.2) * far) {
        const top = row.height(x), rise = top - row.base;
        if (rise < 0.35) continue;
        const tiers = Math.min(5, Math.ceil(rise / (0.7 * far)));
        for (let j = 0; j < tiers; j++) {
          const g = 1 - j / tiers;
          const y = row.base + g * rise - 0.18 - rng() * 0.2;
          const r = (0.3 + rng() * 0.2) * far, length = r * (0.5 + rng());
          slots.push({
            h: (1 - g) + rng() * 0.7 + part.variant * 0.01, ink: row.tone * (0.6 + 0.4 * g) / 1.25,
            mark: stroke(x - length / 2, y, x + length / 2, y + (rng() - 0.5) * 0.1, 0,
              { z: row.z + 0.02, w: r, brush: BRUSH.blot, mask: row.index, tint: row.tint, gain: 1.1, shape: 1 }),
          });
        }
      }
    }
    slots.sort((a, b) => a.h - b.h);
    return { slots, ordered: true, passes: [0.6, 0.4] };
  },

  // Flat stones leading out from the bank into the shallows.
  stones(part, rng, world) {
    const slots = [];
    const count = clamp(Math.round(part.notes.length / 2), 5, 13);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const x = -3.3 + t * 4.4 + (rng() - 0.5) * 0.3 + part.variant * 0.31;
      const y = -4.9 - 0.42 * Math.sin(t * 2.2 + part.variant * 0.8) - rng() * 0.2;
      const r = (0.07 + rng() * 0.06) * (1 - t * 0.4), length = r * (2.2 + rng() * 2.6);
      slots.push({
        h: i, ink: 1.25,
        mark: stroke(x - length / 2, y, x + length / 2, y, 0,
          { z: -1.9, w: r, brush: BRUSH.blot, tint: TINT.ochre, gain: 0.9, shape: 0.4 }),
      });
    }
    return { slots, ordered: true, passes: [0.6, 0.4] };
  },

  // A loaded brush flicked across the crests leaves moss behind.
  spatter(part, rng, world) {
    const homes = [["mid0", "mid1"], ["far1", "far0"], ["bankL", "bankR"]][part.variant % 3];
    const slots = [];
    for (const id of homes) {
      const row = world.rows[id];
      for (let x = -10; x <= 10; x += 0.5 + rng() * 0.35) {
        const top = row.height(x);
        if (top - row.base < 0.45) continue;
        const lean = clamp((row.height(x + 0.4) - row.height(x - 0.4)) * 1.2, -1, 1);
        const angle = Math.PI / 2 - lean * 0.6 + (rng() - 0.5) * 1.3;
        const far = row.z < -10 ? 0.55 : row.z < -5 ? 0.8 : 1;
        const length = (0.8 + rng() * 0.8) * far;
        const y = top - rng() * 0.35;
        slots.push({
          h: rng(), ink: 1.5 * far * far,
          mark: stroke(x, y - 0.1, x + Math.cos(angle) * length, y - 0.1 + Math.sin(angle) * length * 0.7, (rng() - 0.5) * 0.2,
            { z: row.z + 0.05, w: (0.2 + rng() * 0.14) * far, brush: BRUSH.spatter, gain: 1.4, tint: rng() < 0.3 ? TINT.vermilion : TINT.pine }),
        });
      }
    }
    shuffle(slots, rng);
    return { slots: thin(slots, clamp(Math.round(part.notes.length / 2), 12, 110)), ordered: true, passes: [0.36, 0.2] };
  },

  // Lichen: small dots in threes along the faces of the rocks.
  dots(part, rng, world) {
    const homes = [["mid0", "bankL"], ["mid1", "bankR"], ["far1", "mid0"], ["bankL", "mid1"]][part.variant % 4];
    const slots = [];
    const want = clamp(Math.round(part.notes.length / 2), 24, 300);
    for (let n = 0; slots.length < want && n < want * 6; n++) {
      const row = world.rows[homes[n % homes.length]];
      const x = -10 + rng() * 20, top = row.height(x), rise = top - row.base;
      if (rise < 0.5) continue;
      const cx = x, cy = top - 0.05 - rng() * rng() * rise * 0.7;
      const far = row.z < -10 ? 0.6 : row.z < -5 ? 0.8 : 1;
      const size = (0.022 + rng() * 0.022) * far * (1 + 0.3 * (part.variant % 3));
      for (let k = 0; k < 3; k++) {
        const dx = (rng() - 0.5) * 0.26 * far, dy = (rng() - 0.5) * 0.14 * far;
        slots.push({
          h: slots.length, ink: 1.9 * far * far,
          mark: stroke(cx + dx - size * 0.6, cy + dy, cx + dx + size * 0.6, cy + dy - size * 0.3, 0,
            { z: row.z + 0.06, w: size, brush: BRUSH.blot, tint: TINT.pine, gain: 1, shape: 0.25 }),
        });
      }
    }
    return { slots, ordered: true, passes: [0.6, 0.4] };
  },

  // Short dashes where a drop touched the lake, each inside its own ring.
  ripples(part, rng, world) {
    const slots = [];
    const want = clamp(Math.round(part.notes.length / 5), 30, 240);
    const speck = part.variant % 2 === 1;
    for (let n = 0; slots.length < want && n < want * 5; n++) {
      const u = rng() ** 1.8, y = -2.02 - u * 2.5;
      const [left, right] = lakeSpan(world, y);
      if (right - left < 1) continue;
      // Thick under the far shore, thinning to open paper towards us.
      const x = lerp(left, right, 0.5 + (rng() - 0.5) * (1 - 0.45 * u));
      const near = 0.45 + u;
      const length = speck ? 0.02 + rng() * 0.04 : (0.14 + rng() * 0.34) * near;
      slots.push({
        h: slots.length, ink: 0.85 - 0.3 * u,
        mark: stroke(x - length / 2, y, x + length / 2, y, 0,
          { z: lakeDepth(y), w: (speck ? 0.015 : 0.011) * (0.7 + near * 0.5), brush: BRUSH.ripple, tint: TINT.water, gain: 1.6,
            shape: speck ? 0.5 : 1, water: 1 }),
      });
    }
    return { slots, ordered: true, passes: [0.6, 0.4] };
  },

  // Wide rings from the cymbals, which leave only a faint line behind.
  rings(part, rng, world) {
    const slots = [];
    const want = clamp(part.notes.length, 4, 22);
    for (let n = 0; slots.length < want && n < 200; n++) {
      const y = -2.5 - rng() * 2.1;
      const [left, right] = lakeSpan(world, y);
      if (right - left < 3) continue;
      const x = lerp(left + 1, right - 1, rng()), length = 0.5 + rng() * 0.6;
      slots.push({
        h: slots.length, ink: 0.6,
        mark: stroke(x - length / 2, y, x + length / 2, y, 0,
          { z: lakeDepth(y), w: 0.016 + rng() * 0.008, brush: BRUSH.ripple, tint: TINT.water, gain: 2.2, shape: 7, water: 1 }),
      });
    }
    return { slots, ordered: true, passes: [0.5, 0.3] };
  },

  // Pines on the near bank: a note is a fan of needles, and the trunk and
  // boughs grow just far enough to carry it.
  pines(part, rng, world) {
    const sites = [
      { xs: [-6.3, -7.6, -4.9, -8.6], row: "bankL", z: -1.75, scale: 1 },
      { xs: [8.3, 7.2, 9.4], row: "mid1", z: -6.3, scale: 0.36 },
      { xs: [-9.6, -3.9, -10.6], row: "bankL", z: -1.45, scale: 0.72 },
      { xs: [-7.6, -6.3, -8.7], row: "mid0", z: -7.8, scale: 0.34 },
    ];
    const site = sites[part.variant % sites.length];
    const trees = clamp(Math.round(part.notes.length / 60), 1, site.xs.length);
    const each = clamp(Math.round(part.notes.length / (trees * 1.7)), 12, 40);
    const slots = [], structure = [];
    for (let k = 0; k < trees; k++) {
      const s = site.scale * (1 - 0.1 * k) * (0.92 + rng() * 0.16);
      const bx = site.xs[k] + (rng() - 0.5) * 0.4, by = world.rows[site.row].height(bx) - 0.12 * s;
      const tall = (6.4 - 0.5 * k) * s, lean = (0.07 + rng() * 0.1) * (k % 2 ? -0.6 : 1), phase = rng() * 6;
      const z = site.z + 0.12 * k;
      const at = (t) => [bx + lean * tall * t + 0.3 * s * Math.sin(t * 4 + phase), by + tall * t];
      const trunk = [];
      for (let j = 0; j < 6; j++) {
        const [ax, ay] = at(j / 6), [cx, cy] = at((j + 1) / 6);
        trunk.push(structure.length);
        structure.push({ sec: 0.34, stroke: stroke(ax, ay, cx, cy, 0.04 * (j % 2 ? 1 : -1),
          { z, w: s * lerp(0.26, 0.07, j / 5), brush: BRUSH.dry, tint: TINT.ochre, ink: 2.4, shape: 0.25 }) });
      }
      const boughs = clamp(Math.round(each / 4.5), 3, 8);
      let side = rng() < 0.5 ? 1 : -1;
      for (let b = 0; b <= boughs; b++) {
        const crown = b === boughs;
        const t = crown ? 1 : 0.36 + 0.6 * (b / boughs) ** 0.9;
        const [sx, sy] = at(t);
        const reach = crown ? 0.5 * s : (2.5 - 1.6 * (t - 0.36) / 0.64) * s * (0.8 + rng() * 0.4);
        const ex = sx + side * reach, ey = sy + (crown ? 0.3 * s : (0.16 - 0.3 * rng()) * reach);
        const needs = trunk.slice(0, Math.min(6, Math.ceil(t * 6)));
        if (!crown) {
          needs.push(structure.length);
          structure.push({ sec: 0.3, stroke: stroke(sx, sy, ex, ey, -0.16 * side,
            { z, w: s * 0.045, tint: TINT.ochre, ink: 2 }) });
        }
        const tufts = crown ? 3 : Math.max(2, Math.round(each / boughs * (0.6 + reach / (2.2 * s) * 0.6)));
        for (let i = 0; i < tufts; i++) {
          const f = crown ? i / 2 - 0.5 : (i + 0.7) / tufts;
          const tx = crown ? sx + f * 0.7 * s : lerp(sx, ex, f) + (rng() - 0.5) * 0.15 * s;
          const ty = (crown ? sy + 0.1 * s : lerp(sy, ey, f) + 0.1 * s * Math.sin(f * 3)) + (rng() - 0.5) * 0.1 * s;
          const r = (0.44 + rng() * 0.2) * s, tilt = (rng() - 0.5) * 0.5 + side * 0.15 * (crown ? 0 : 1);
          slots.push({
            h: ty, stretch: true, needs, ink: 2.05,
            mark: stroke(tx, ty, tx + Math.sin(tilt) * r, ty + Math.cos(tilt) * r, 0,
              { z: z + 0.02, w: r * 0.98, brush: BRUSH.fan, tint: TINT.pine, sway: 0.035 * s, gain: 0.6 }),
          });
        }
        side = -side;
      }
    }
    return { slots, structure, passes: [0.62, 0.38] };
  },

  // A willow leaning over the water from the right bank; a note is one
  // hanging strand.
  willow(part, rng, world) {
    const sites = [{ x: 7.5, row: "bankR", z: -0.95, scale: 0.92, dir: -1 }, { x: -3.4, row: "bankL", z: -1.3, scale: 0.55, dir: 1 },
      { x: 9.4, row: "bankR", z: -1.1, scale: 0.8, dir: -1 }];
    const site = sites[part.variant % sites.length], s = site.scale, d = site.dir;
    const bx = site.x, by = world.rows[site.row].height(bx) - 0.1;
    const at = (t) => [bx + d * 1.5 * s * t ** 1.5, by + 4.5 * s * t];
    const slots = [], structure = [], trunk = [];
    for (let j = 0; j < 4; j++) {
      const [ax, ay] = at(j / 4), [cx, cy] = at((j + 1) / 4);
      trunk.push(structure.length);
      structure.push({ sec: 0.4, stroke: stroke(ax, ay, cx, cy, 0.05 * d,
        { z: site.z, w: s * lerp(0.17, 0.07, j / 3), brush: BRUSH.dry, tint: TINT.ochre, ink: 2.2, shape: 0.2 }) });
    }
    const limbs = 5, want = clamp(Math.round(part.notes.length / 2), 14, 70);
    for (let l = 0; l < limbs; l++) {
      const t = 0.55 + 0.45 * (l / (limbs - 1));
      const [sx, sy] = at(t);
      const out = (l % 2 ? -0.5 : 1) * d * (1.4 + rng() * 1.4) * s;
      const ex = sx + out, ey = sy + (-0.15 + rng() * 0.6) * s;
      const id = structure.length;
      structure.push({ sec: 0.35, stroke: stroke(sx, sy, ex, ey, 0.3 * Math.sign(out),
        { z: site.z, w: 0.034 * s, tint: TINT.ochre, ink: 1.9 }) });
      const strands = Math.ceil(want / limbs);
      for (let i = 0; i < strands; i++) {
        const f = (i + 0.5) / strands;
        // Follow the arch of the limb, then hang.
        const px = lerp(sx, ex, f), py = lerp(sy, ey, f) + 0.6 * Math.hypot(ex - sx, ey - sy) * f * (1 - f);
        const floor = Math.max(-4.9, world.rows[site.row].height(px) + 0.2);
        const length = Math.min((0.7 + rng() * rng() * 3.6) * s, py - floor);
        if (length < 0.4) continue;
        const wind = d * (0.04 + rng() * 0.24);
        slots.push({
          h: py - length * 0.5, stretch: true, needs: [...trunk, id], ink: 1.35,
          mark: { ...stroke(px + (rng() - 0.5) * 0.1, py + (rng() - 0.5) * 0.12, px + wind * length, py - length, 0,
            { z: site.z + 0.03, w: 0.012 + rng() * 0.007, tint: TINT.spring, sway: 0.1, shape: 0.12 }),
          x1: px + wind * length * 0.1 + (rng() - 0.3) * 0.3 * Math.sign(out), y1: py - length * (0.25 + rng() * 0.3) },
        });
      }
    }
    return { slots, structure, passes: [0.62, 0.38] };
  },

  // Bamboo in the foreground. The culms climb joint by joint to carry each
  // leaf; a note is one leaf, pressed down and lifted off to a point.
  bamboo(part, rng, world) {
    const groves = [{ x: 2.7, z: -0.7, scale: 0.8 }, { x: -7.7, z: -0.85, scale: 0.75 }, { x: 5.4, z: -1.05, scale: 0.62 }];
    const grove = groves[part.variant % groves.length], s = grove.scale;
    const culms = clamp(Math.round(part.notes.length / 45), 2, 4);
    const want = clamp(Math.round(part.notes.length / 2.5), 12, 64);
    const slots = [], structure = [];
    for (let k = 0; k < culms; k++) {
      const bx = grove.x + k * 0.52 * s + (rng() - 0.5) * 0.2, lean = (rng() - 0.35) * 0.11;
      const top = -2.35 - k * 0.55 + rng() * 0.4 - (0.8 - s) * 2, by = -6.5;
      const joints = Math.max(3, Math.round((top - by) / (1.15 * s)));
      const at = (j) => [bx + lean * (j / joints) * (top - by) + 0.06 * Math.sin(j * 1.3 + k), lerp(by, top, j / joints)];
      const chain = [];
      const thick = (0.085 - 0.012 * k) * s;
      for (let j = 0; j < joints; j++) {
        const [ax, ay] = at(j), [cx, cy] = at(j + 1);
        chain.push(structure.length);
        structure.push({ sec: 0.26, stroke: stroke(ax, ay + 0.035, cx, cy - 0.035, 0.012,
          { z: grove.z - 0.04 * k, w: thick * lerp(1, 0.55, j / joints), tint: TINT.malachite, ink: 1.05 + 0.2 * k, shape: 1 }) });
        if (j < 1) continue;
        const [nx, ny] = at(j + 1);
        const sprays = Math.max(1, Math.round(want / culms / (joints - 1) / 3.5));
        for (let p = 0; p < sprays; p++) {
          const side = (j + p + k) % 2 ? 1 : -1;
          const reach = (0.35 + rng() * 0.6) * s;
          const tx = nx + side * reach, ty = ny + (rng() - 0.2) * 0.3;
          const twig = structure.length;
          structure.push({ sec: 0.18, stroke: stroke(nx, ny, tx, ty, 0.15 * side,
            { z: grove.z, w: 0.016, tint: TINT.malachite, ink: 1.6 }) });
          const leaves = 3 + Math.floor(rng() * 2);
          for (let i = 0; i < leaves; i++) {
            const angle = -Math.PI / 2 + side * 0.3 + (i - (leaves - 1) / 2) * 0.55 + (rng() - 0.5) * 0.2;
            const length = (0.62 + rng() * 0.42) * s;
            slots.push({
              h: ty - length * 0.3, stretch: true, needs: [...chain, twig], ink: 2.2,
              mark: stroke(tx, ty, tx + Math.cos(angle) * length, ty + Math.sin(angle) * length, (rng() - 0.5) * 0.14,
                { z: grove.z + 0.03, w: (0.085 + rng() * 0.03) * s, brush: BRUSH.leaf, tint: TINT.pine, sway: 0.05, gain: 0.45 }),
            });
          }
        }
      }
    }
    return { slots, structure, passes: [0.64, 0.36] };
  },

  // The upper notes are birds strung across the sky and the lower ones
  // reeds at the water's edge.
  flock(part, rng, world) {
    const want = clamp(Math.round(part.notes.length / 4), 9, 34);
    const birds = Math.round(want * 0.55);
    const slots = [];
    const groups = [[[-3.4, 4.4, 1], [0.9, 3.5, 0.66]], [[1.4, 4.9, 0.7], [-5.9, 3.2, 0.55]], [[-0.6, 5.1, 0.6], [4.4, 3.6, 0.5]]][part.variant % 3];
    for (let i = 0; i < birds; i++) {
      const [gx, gy, gs] = groups[i % 3 === 2 ? 1 : 0];
      const rank = i % 3 === 2 ? Math.floor(i / 3) : i - Math.floor((i + 1) / 3), arm = rank % 2 ? 1 : -0.8, back = Math.ceil(rank / 2);
      const x = gx + arm * back * 0.42 * gs + (rng() - 0.5) * 0.14 + back * 0.12 * gs;
      const y = gy - back * 0.2 * gs + (rng() - 0.5) * 0.14;
      const span = (0.26 + rng() * 0.12) * gs, tilt = (rng() - 0.5) * 0.3;
      slots.push({
        h: y, ink: 2.0,
        mark: stroke(x - span / 2, y - tilt * span / 2, x + span / 2, y + tilt * span / 2, 0,
          { z: -10.2, w: span * 0.36, brush: BRUSH.bird, gain: 0.8 }),
      });
    }
    const clumps = [-2.3, -0.9, 0.6, -1.6].map((x) => x + part.variant * 0.8);
    for (let i = birds; i < want; i++) {
      const cx = clumps[i % clumps.length] + (rng() - 0.5) * 0.7, by = -4.85 - rng() * 0.35;
      const tall = 0.8 + rng() * 1.1, lean = (rng() - 0.4) * 0.45;
      const tx = cx + lean * tall, ty = by + tall;
      slots.push({
        h: by + tall * 0.5 - 6, stretch: true, ink: 1.65,
        mark: stroke(cx, by, tx, ty, 0.14 * Math.sign(lean || 1), { z: -1.55, w: 0.022, tint: TINT.spring, sway: 0.08, shape: 0.1 }),
        tail: [stroke(tx - 0.01, ty + 0.03, tx + 0.03 * Math.sign(lean || 1), ty - 0.07, 0,
          { z: -1.54, w: 0.022, brush: BRUSH.blot, tint: TINT.ochre, ink: 1.6, sway: 0.08, shape: 0.2, sec: 0.12 })],
      });
    }
    return { slots, passes: [0.62, 0.38] };
  },

  // Texture strokes on the faces of the cliffs, dragged downhill with a
  // brush that is running dry.
  rocks(part, rng, world) {
    const slots = [];
    const homes = [["mid0", "mid1", "bankL", "far1"], ["bankL", "bankR", "mid0", "far0"]][part.variant % 2];
    for (const id of homes) {
      const row = world.rows[id];
      const size = row.z < -10 ? 0.75 : row.z < -5 ? 1 : 1.5;
      for (let x = -10.5; x <= 10.5; x += 0.3 + rng() * 0.2) {
        const top = row.height(x), rise = top - row.base;
        if (rise < 0.7) continue;
        const fall = row.height(x + 0.3) - row.height(x - 0.3);
        const g = 0.35 + rng() * 0.62, y = row.base + g * rise;
        const length = (0.45 + rng() * 0.6) * size;
        const dx = -Math.sign(fall || 1) * length * (0.25 + rng() * 0.45);
        slots.push({
          h: y, stretch: true, ink: row.z < -10 ? 0.5 : row.z < -5 ? 1.0 : 1.45,
          mark: stroke(x, y, x + dx, y - length, (rng() - 0.5) * 0.16,
            { z: row.z + 0.04, w: (0.075 + rng() * 0.06) * size, brush: BRUSH.dry, mask: row.index, tint: TINT.ochre, shape: 0.75 }),
        });
      }
    }
    shuffle(slots, rng);
    return { slots: thin(slots, clamp(Math.round(part.notes.length * 0.8), 20, 230)), passes: [0.62, 0.38] };
  },

  // Bands of clear water that lift the ink behind them, shaded above so a
  // cloud shows even on bare paper.
  mist(part, rng) {
    const slots = [], structure = [];
    const want = clamp(Math.round(part.notes.length / 2), 5, 16);
    for (let i = 0; i < want; i++) {
      const near = (i + part.variant) % 2 === 1;
      const y = near ? -3.4 + rng() * 1.6 : -0.7 + rng() * 2.4;
      const x = -7 + ((i * 0.618 + rng() * 0.2 + part.variant * 0.37) % 1) * 14;
      const length = 5 + rng() * 4.5, w = near ? 0.36 + rng() * 0.2 : 0.5 + rng() * 0.36;
      const z = near ? -3.3 : -9.6, dir = rng() < 0.5 ? 1 : -1;
      const id = structure.length;
      structure.push({ sec: 2.4, stroke: stroke(x - dir * length * 0.4, y + w * 1.3, x + dir * length * 0.4, y + w * 1.4, 0.02,
        { z: z - 0.15, w: w * 1.5, brush: BRUSH.wash, tint: TINT.peach, ink: 0.034, gain: 2.2, shape: 1 }) });
      slots.push({
        h: y, stretch: true, max: 6, needs: [id], ink: 0.5,
        mark: stroke(x - dir * length / 2, y, x + dir * length / 2, y + (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.05,
          { z, w, brush: BRUSH.mist, gain: 0.5 }),
      });
    }
    return { slots, structure, passes: [0.6, 0.4] };
  },

  // Fine level lines for the lake, closest together under the far shore.
  lake(part, rng, world) {
    const slots = [];
    const want = clamp(Math.round(part.notes.length * 0.3), 18, 120);
    for (let n = 0; slots.length < want && n < want * 5; n++) {
      const u = rng() ** 1.7, y = -2.0 - u * 2.6 - (part.variant % 2) * 0.05;
      const [left, right] = lakeSpan(world, y);
      if (right - left < 2) continue;
      const near = 0.5 + u;
      const length = Math.min((0.4 + rng() * rng() * 2.4) * near, right - left);
      const x = lerp(left, right - length, rng());
      const dir = rng() < 0.5 ? 1 : -1, cx = x + length / 2;
      slots.push({
        h: y, stretch: true, ink: 0.6 + 0.5 * rng(),
        mark: stroke(cx - dir * length / 2, y, cx + dir * length / 2, y + (rng() - 0.5) * 0.04, (rng() - 0.5) * 0.03,
          { z: lakeDepth(y), w: (0.007 + rng() * 0.006) * (0.75 + near * 0.5), tint: TINT.water, shape: 0.25, water: 1 }),
      });
    }
    return { slots, passes: [0.7, 0.3] };
  },

  // The bones of the land: lines along every crest, and the folds that
  // run down from them.
  contours(part, rng, world) {
    const crest = [], folds = [];
    for (const row of world.list) {
      const far = row.z < -10, near = row.z > -3;
      const w = far ? 0.024 : near ? 0.05 : 0.036, ink = far ? 0.8 : near ? 2.2 : 1.5;
      for (let x = -11; x < 11;) {
        const length = (1.1 + rng() * 0.9) * (near ? 1.2 : 1);
        const a = row.height(x), b = row.height(x + length), m = row.height(x + length / 2);
        if (Math.max(a, b, m) - row.base > 0.3) {
          const dir = rng() < 0.6 ? 1 : -1;
          const s = stroke(x, a, x + length, b, 0, { z: row.z + 0.08, w, ink, shape: 0.35 });
          // Pass through the crest halfway along.
          s.x1 = x + length / 2;
          s.y1 = 2 * m - (a + b) / 2;
          if (dir < 0) [s.x0, s.y0, s.x2, s.y2] = [s.x2, s.y2, s.x0, s.y0];
          crest.push({ h: m, stretch: false, ink, mark: s });
        }
        x += length * (0.86 + rng() * 0.3);
      }
      for (let x = -10.5; x < 10.5; x += 0.7 + rng() * 0.9) {
        const top = row.height(x), rise = top - row.base;
        if (rise < 0.9) continue;
        const fall = row.height(x + 0.4) - row.height(x - 0.4);
        const depth = rise * (0.25 + rng() * 0.4), drift = -Math.sign(fall || 1) * depth * (0.2 + rng() * 0.5);
        folds.push({
          h: top - depth * 0.5, stretch: true, ink: ink * 0.7,
          mark: stroke(x, top - 0.03, x + drift, top - depth, 0.16 * Math.sign(drift || 1),
            { z: row.z + 0.07, w: w * 0.75, mask: row.index, ink: ink * 0.7 }),
        });
      }
    }
    const want = clamp(Math.round(part.notes.length * 0.7), 30, 250);
    const keep = thin(crest, Math.round(want * 0.6));
    return { slots: keep.concat(thin(shuffle(folds, rng), want - keep.length)), passes: [0.64, 0.36] };
  },
};

// A pavilion on the right-hand point, eleven lines in the order a painter
// would set them down.
function pavilion(world) {
  const x = 3.95, y = world.rows.mid1.height(3.95) - 0.03, z = -6.42;
  const line = (ax, ay, bx, by, bend, w, rest) => stroke(x + ax, y + ay, x + bx, y + by, bend,
    { z, w, ink: 2.2, shape: 1, sec: 0.3, ...rest });
  const post = { tint: TINT.vermilion, shape: 1 };
  return [
    line(-0.62, 0.12, 0.62, 0.12, 0, 0.028), line(-0.5, 0.0, 0.5, 0.0, 0, 0.02),
    line(-0.4, 0.12, -0.4, 0.62, 0, 0.022, post), line(0.4, 0.12, 0.4, 0.62, 0, 0.022, post),
    line(-0.13, 0.12, -0.13, 0.62, 0, 0.018, post), line(0.13, 0.12, 0.13, 0.62, 0, 0.018, post),
    line(0, 0.98, -0.78, 0.6, -0.16, 0.05, { shape: 0.3 }), line(0, 0.98, 0.78, 0.6, 0.16, 0.05, { shape: 0.3 }),
    line(-0.6, 0.63, 0.6, 0.63, 0, 0.022),
    line(0, 1.26, -0.36, 1.02, -0.14, 0.036, { shape: 0.3 }), line(0, 1.26, 0.36, 1.02, 0.14, 0.036, { shape: 0.3 }),
    line(0, 1.26, 0.0, 1.44, 0, 0.022),
  ];
}

// A boat with one figure and a long pole, out on the open water.
function boat() {
  const x = 0.35, y = -3.05, z = lakeDepth(y) + 0.05;
  const line = (ax, ay, bx, by, bend, w, rest) => stroke(x + ax, y + ay, x + bx, y + by, bend,
    { z, w, ink: 2.2, water: 1, sec: 0.35, ...rest });
  return [
    line(-0.74, 0.1, 0.78, 0.13, -0.11, 0.046, { shape: 0.3 }),
    line(-0.3, 0.1, 0.22, 0.1, 0.34, 0.03, { shape: 1 }),
    line(0.46, 0.1, 0.48, 0.4, 0.04, 0.034, { shape: 0.3 }),
    line(0.46, 0.45, 0.5, 0.47, 0, 0.045, { brush: BRUSH.blot, shape: 0.1 }),
    line(0.52, 0.56, 1.05, -0.1, 0.02, 0.011, { shape: 0.6 }),
    line(-0.6, -0.08, 0.6, -0.08, 0, 0.014, { ink: 0.9, tint: TINT.water }),
  ];
}

// Colour arrives with the last big entrance: a sun behind the far ranges,
// light spreading through the mist and lying on the water.
function dawn(rng, step, bar) {
  const marks = [];
  const add = (after, sec, s) => marks.push({ ...s, born: step + after * bar, dur: sec, keep: 1, colour: 1, part: -1 });
  add(0, bar * 2, stroke(SUN.x - 0.02, SUN.y, SUN.x + 0.02, SUN.y, 0,
    { z: -18, w: 0.62, brush: BRUSH.blot, tint: TINT.vermilion, ink: 0.8, gain: 0.5, shape: 0 }));
  for (let i = 0; i < 6; i++) {
    const y = SUN.y - 1.7 + i * 0.62 + (rng() - 0.5) * 0.3, length = 9 + rng() * 6, dir = i % 2 ? 1 : -1;
    const x = SUN.x + (rng() - 0.5) * 4;
    add(0.5 + i * 0.6, bar * 2, stroke(x - dir * length / 2, y, x + dir * length / 2, y + (rng() - 0.5) * 0.5, (rng() - 0.5) * 0.06,
      { z: -17.5, w: 1.3 + rng() * 0.7, shape: 1, brush: BRUSH.wash, tint: i < 2 ? TINT.vermilion : TINT.peach, ink: i < 2 ? 0.05 : 0.085, gain: 0.5 }));
  }
  for (let i = 0; i < 9; i++) {
    const y = -2.15 - i * 0.2 - rng() * 0.08, length = (0.6 + rng() * 1.3) * (1 + i * 0.12);
    const x = SUN.x * 0.8 + (rng() - 0.5) * (0.8 + i * 0.25);
    add(1.5 + i * 0.3, bar * 0.5, stroke(x - length / 2, y, x + length / 2, y, 0,
      { z: lakeDepth(y) - 0.03, w: 0.016 + rng() * 0.012, tint: i % 3 ? TINT.peach : TINT.vermilion, ink: 0.5, shape: 0.5, water: 1 }));
  }
  return marks;
}

const SUBJECT_OF = {
  sub: "washes", bass: "washes", kick: "drops", tom: "stones", snare: "spatter", perc: "dots", hats: "ripples",
  cymbal: "rings", strings: "pines", plucked: "willow", winds: "bamboo", mallets: "flock", brass: "rocks",
  pads: "mist", keys: "lake", lead: "contours",
};

function probe(used, target, reach) {
  for (let pass = 0; pass < used.length; pass++) {
    for (let d = 0; d <= reach; d++) {
      for (const i of d ? [target + d, target - d] : [target]) {
        if (i >= 0 && i < used[pass].length && !used[pass][i]) {
          used[pass][i] = 1;
          return [i, pass];
        }
      }
    }
  }
  return [target, -1];
}

function lay(part, index, subject, { sps, total, out }) {
  const { slots, structure = [], props = [], passes, ordered = false } = subject;
  const notes = part.notes.filter((n) => n.start >= 0 && n.start < total).sort((a, b) => a.start - b.start);
  if (!slots.length || !notes.length) return;
  if (!ordered) slots.sort((a, b) => a.h - b.h);
  const S = slots.length, P = passes.length, n = notes.length;
  const tuned = !ordered && notes.some((note) => note.midi != null);
  const where = tuned ? heights(notes) : null;
  const seconds = notes.map((note) => (note.length ?? 0) * sps).sort((a, b) => a - b);
  const usual = seconds[n >> 1] + 0.05;
  const used = passes.map(() => new Uint8Array(S));
  const rng = dice(index * 7919 + 13);
  notes.forEach((note, i) => {
    let slot, pass;
    if (tuned) [slot, pass] = probe(used, Math.min(S - 1, Math.floor(where[i] * S)), Math.ceil(S * 0.08) + 1);
    else {
      const k = n > S * P ? Math.floor(i * S * P / n) : i;
      slot = k % S;
      pass = Math.floor(k / S);
      if (pass >= P || used[pass][slot]) pass = -1;
      else used[pass][slot] = 1;
    }
    const place = slots[slot], mark = { ...place.mark };
    const sec = (note.length ?? 0) * sps, loud = clamp(note.velocity ?? 1, 0.2, 1);
    if (place.stretch) {
      const k = clamp(Math.sqrt((sec + 0.05) / usual), 0.62, 1.4);
      mark.x1 = mark.x0 + (mark.x1 - mark.x0) * k;
      mark.y1 = mark.y0 + (mark.y1 - mark.y0) * k;
      mark.x2 = mark.x0 + (mark.x2 - mark.x0) * k;
      mark.y2 = mark.y0 + (mark.y2 - mark.y0) * k;
      if (mark.brush === BRUSH.fan) mark.w *= k;
    }
    if (pass > 0) {
      // A second coat never lands exactly on the first.
      const dx = (rng() - 0.5) * mark.w * 1.2, dy = (rng() - 0.5) * mark.w * 0.8;
      for (const key of ["x0", "x1", "x2"]) mark[key] += dx;
      for (const key of ["y0", "y1", "y2"]) mark[key] += dy;
    }
    const dur = clamp(sec, 0.09, place.max ?? 2.6) / sps;
    let cursor = note.start;
    for (const id of place.needs ?? []) {
      const s = structure[id];
      if (s.born != null) continue;
      s.born = cursor;
      cursor += 0.5 * s.sec / sps;
    }
    out.push({ ...mark, born: note.start, dur, keep: pass < 0 ? 0 : passes[pass], ink: place.ink * (0.74 + 0.26 * loud),
      seed: rng(), part: index });
    if (pass === 0) {
      for (const t of place.tail ?? []) out.push({ ...t, born: note.start + dur, dur: t.sec / sps, keep: 1, seed: rng(), part: index });
    }
  });
  for (const s of structure) {
    if (s.born != null) out.push({ ...s.stroke, born: s.born, dur: s.sec / sps, keep: 1, seed: rng(), part: index });
  }
  // Props go up one line at a time over the first third of the part.
  const lines = props.flat();
  const spread = Math.min(n, Math.max(lines.length, Math.floor(n * 0.34)));
  lines.forEach((s, j) => {
    const note = notes[Math.min(n - 1, Math.floor(j * spread / lines.length))];
    out.push({ ...s, born: note.start, dur: s.sec / sps, keep: 1, seed: rng(), part: index });
  });
}

/**
 * Every stroke of the song. `flood` is the step at which colour arrives.
 * A stroke is a curve from (x0, y0) through the pull of (x1, y1) to
 * (x2, y2) at depth z, born at a step and drawn over `dur` steps. `keep`
 * is the share of its ink that stays once it has dried: none for a note
 * that only wets a place already painted.
 */
export function compose(parts, { bars, sps, seed = 1, flood = null }) {
  const world = land(seed);
  const total = bars * 16;
  const ground = grounds(parts);
  const out = [];
  const first = (order, not) => {
    for (const family of order) {
      const part = parts.find((p) => p.family === family && p !== not);
      if (part) return part;
    }
    return null;
  };
  const builder = first(["keys", "plucked", "lead", "winds", "mallets", "strings", "brass"]);
  const ferryman = first(["lead", "winds", "keys", "plucked", "mallets", "strings"], builder) ?? builder;
  parts.forEach((part, index) => {
    const rng = dice(seed + 7919 * (part.track + 1) + 104729 * part.variant + part.family.length);
    let kind = SUBJECT_OF[part.family];
    let rows = ground[part.family];
    // A kick with no banks to build, or a bass with nothing left to wash,
    // still marks the paper.
    if (kind === "drops" && !rows.length) kind = "stones";
    if (kind === "washes" && !rows.length) rows = part.family === "sub" ? ["far0", "far1"] : ["mid0", "mid1"];
    const subject = SUBJECTS[kind](part, rng, world, rows);
    subject.props = [];
    if (part === builder) subject.props.push(pavilion(world));
    if (part === ferryman) subject.props.push(boat());
    lay(part, index, subject, { sps, total, out });
  });
  if (flood != null) out.push(...dawn(dice(seed + 5), flood, 16).map((s, i) => ({ ...s, seed: (i * 0.137) % 1 })));
  return { strokes: out.filter((s) => s.born < total), land: world };
}

const STRIDE = 20;
/**
 * Instance buffers, far to near: three sheets of ink with a band of mist
 * between each. Twenty floats a stroke.
 */
export function pack(strokes) {
  const sheet = (s) => (s.brush === BRUSH.mist ? (s.z < -6 ? 1 : 3) : s.z < -9.55 ? 0 : s.z < -3.25 ? 2 : 4);
  const groups = [[], [], [], [], []];
  for (const s of strokes) groups[sheet(s)].push(s);
  return groups.map((list) => {
    list.sort((a, b) => a.z - b.z);
    const data = new Float32Array(list.length * STRIDE);
    list.forEach((s, i) => {
      data.set([s.x0, s.y0, s.x1, s.y1, s.x2, s.y2, s.z, s.w, s.born, s.dur, s.ink, s.keep,
        s.brush, s.seed, s.mask, s.tint + (s.colour ? 16 : 0), s.sway, s.shape, s.gain, s.water], i * STRIDE);
    });
    return { data, count: list.length };
  });
}

/** Ink that has dried onto the page by a position: the test's view of a seek. */
export function settled(strokes, step) {
  let ink = 0;
  for (const s of strokes) if (s.born + s.dur <= step) ink += s.ink * s.keep;
  return ink;
}
