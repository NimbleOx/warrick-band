// The country a song paints: where the peaks stand, what the light is doing
// and which pigments are on the palette. A song's name and mood choose it,
// so the same song always paints the same place. No WebGL.

export const SHEET = { x: 8, y: 6 }; // half size of the finished sheet, in page units
export const FIELD = { x: 8.8, y: 6.6 }; // the painting runs a little past it on every side
export const HORIZON = -1.55; // height of the horizon on the page
export const EYE = 3.6; // height of the painter's eye above the lake
export const LENS = 0.072; // page units to view slope

/** The painting's sheets of depth, far to near. */
export const LAYERS = ["sky", "far", "peaks", "lake", "shore", "near"];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const lerp = (a, b, t) => a + (b - a) * t;

export function dice(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function hex(text) {
  const n = parseInt(text.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

/** Where a point in the world lands on the page. */
export const onPage = (x, y, z) => [x / (z * LENS), HORIZON + (y - EYE) / (z * LENS)];
/** The spot on the lake (or a height above it) under a point of the page. */
export const onLake = (px, py, height = 0) => {
  const z = (height - EYE) / ((py - HORIZON) * LENS);
  return [px * z * LENS, z];
};

// Azurite, malachite, cinnabar and gold: the mineral pigments of a
// blue-and-green landscape, set for four kinds of light.
const PALETTES = {
  blossom: {
    top: "#5b86bd", mid: "#efb2a4", low: "#ffe2bd", sun: "#fff3e2", glow: "#ffb98a",
    cloudLit: "#fff0dd", cloudShade: "#a58cb6", rockLit: "#b9cfc6", rockMid: "#5f94b6", rockShade: "#274a8a",
    greenLit: "#a9d08a", greenShade: "#1c7566", earth: "#b98660", mist: "#f8dccd", deep: "#1f5a86", shallow: "#7fb9bd",
    leaf: ["#8c2f5c", "#e77fa2", "#ffd9e0"], bark: ["#2b1c1e", "#6d4a3e", "#c79a78"], ink: "#1d1a22", gold: "#ffdf9a", lamp: "#ffb765",
  },
  autumn: {
    top: "#4d8494", mid: "#e6b86c", low: "#ffe0a0", sun: "#fff0d8", glow: "#ff9f4a",
    cloudLit: "#ffe9bd", cloudShade: "#b58468", rockLit: "#c9cfa4", rockMid: "#4f94a0", rockShade: "#17456f",
    greenLit: "#b9b64f", greenShade: "#22695a", earth: "#b0713a", mist: "#f6dcaa", deep: "#174e66", shallow: "#6fae9f",
    leaf: ["#7a1714", "#d8401c", "#ffb03a"], bark: ["#22150f", "#5f3d28", "#c98f58"], ink: "#1c1714", gold: "#ffd877", lamp: "#ffb250",
  },
  moonlit: {
    top: "#0a1536", mid: "#1b3d6c", low: "#5c8fa8", sun: "#fdf6e4", glow: "#9cc6d8",
    cloudLit: "#c9dde6", cloudShade: "#1f3a63", rockLit: "#9fc0c8", rockMid: "#2f5f88", rockShade: "#0a1a40",
    greenLit: "#4f9484", greenShade: "#083440", earth: "#4e5270", mist: "#6d9cb2", deep: "#071c3c", shallow: "#2f6c86",
    leaf: ["#08302f", "#1d6b5f", "#8fcfae"], bark: ["#0d0f1c", "#2f3450", "#8f9fb4"], ink: "#0b0e1a", gold: "#ffe6a8", lamp: "#ffb54a",
  },
  jade: {
    top: "#2f82bd", mid: "#9fd4d6", low: "#fbf2cc", sun: "#fffaea", glow: "#ffe39a",
    cloudLit: "#fffdf0", cloudShade: "#86a9c4", rockLit: "#cfdcb4", rockMid: "#4f9fae", rockShade: "#155585",
    greenLit: "#b4d455", greenShade: "#0f6c55", earth: "#b48a4e", mist: "#e2f2e2", deep: "#0f6383", shallow: "#6fc4b4",
    leaf: ["#0a4335", "#2a8a50", "#b5d964"], bark: ["#241711", "#6a4a32", "#c9a070"], ink: "#161a1c", gold: "#ffe48c", lamp: "#ffbe5c",
  },
};

/** The light a song is painted in, from its tags. */
export function lightOf(tags = [], seed = 0) {
  const any = (...list) => list.some((t) => tags.includes(t));
  if (any("night", "dark")) return seed % 5 === 0 ? "autumn" : "moonlit";
  if (any("epic", "cinematic", "melancholy")) return seed % 4 === 0 ? "blossom" : "autumn";
  if (any("dreamy", "chill", "jazzy", "lo-fi")) return seed % 3 === 0 ? "jade" : "blossom";
  return ["jade", "autumn", "jade", "blossom", "autumn"][seed % 5];
}

/**
 * One country. World units: the lake lies at height 0, x runs across and z
 * away from us. Towers are { x, z, h, r, lean }.
 */
export function survey(info = {}) {
  const seed = seedOf(info.title ?? "");
  const rng = dice(seed);
  const light = lightOf(info.tags, seed >>> 5);
  const palette = Object.fromEntries(Object.entries(PALETTES[light]).map(([k, v]) => [k, Array.isArray(v) ? v.map(hex) : hex(v)]));
  const side = rng() < 0.5 ? 1 : -1; // the great peak stands on this side, the great tree on the other
  const near = (v, by) => v + (rng() - 0.5) * 2 * by;

  // Stand a tower by where its summit should fall on the page.
  const tower = (px, py, z, wide, lean = 0) => {
    const h = (py - HORIZON) * z * LENS + EYE;
    return { x: side * px * z * LENS, z, h, r: wide * z * LENS, lean: side * lean };
  };
  const peaks = [
    tower(near(3.1, 0.35), near(4.85, 0.25), 150, 1.45, 0.03), // the great peak
    tower(near(4.7, 0.2), near(3.5, 0.3), 146, 1.0, -0.02),
    tower(near(1.75, 0.15), near(2.2, 0.35), 158, 0.78, 0.02),
    tower(near(6.4, 0.35), near(2.6, 0.4), 172, 1.25, 0),
    tower(near(8.2, 0.3), near(4.1, 0.4), 160, 1.35, 0.02),
    tower(near(0.75, 0.2), near(0.45, 0.25), 135, 0.5, 0),
    tower(near(-5.0, 0.4), near(1.15, 0.3), 215, 0.75, -0.02),
    tower(near(-6.3, 0.3), near(2.3, 0.3), 225, 1.05, 0.02),
    tower(near(-8.0, 0.3), near(1.3, 0.4), 200, 1.1, 0),
  ];
  const far = [
    tower(near(-2.6, 0.4), near(1.75, 0.3), 420, 1.3), tower(near(-0.9, 0.3), near(0.95, 0.25), 400, 1.0),
    tower(near(-4.3, 0.3), near(2.5, 0.3), 460, 1.25), tower(near(1.6, 0.4), near(3.1, 0.4), 480, 1.5),
    tower(near(-7.2, 0.4), near(3.2, 0.4), 470, 1.6), tower(near(5.6, 0.4), near(4.6, 0.4), 500, 1.7),
    tower(near(8.2, 0.4), near(3.2, 0.5), 460, 1.6),
  ];
  return {
    seed, light, palette, side, peaks, far,
    night: light === "moonlit",
    sun: { x: -side * near(1.75, 0.35), y: near(2.7, 0.25), r: light === "moonlit" ? 0.5 : 0.62 },
    // The fall runs down the lake side of the great peak.
    fall: { tower: 0, offset: -0.34 },
    offset: [rng() * 100, rng() * 100, rng() * 100],
  };
}
