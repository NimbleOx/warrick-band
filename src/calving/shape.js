// The shelf as plain functions of position, shared by the mesh, the cracks
// and the slabs so they agree on where the ice is. No three.js here: the
// tests run these in node.
export const tau = Math.PI * 2;
export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export function smooth(x) {
  x = clamp(x);
  return x * x * (3 - 2 * x);
}
export const ramp = (x, a, b) => smooth((x - a) / (b - a));

// Repeatable from a seed, so a song builds the same shelf on every visit.
export function dice(seed) {
  seed >>>= 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export function hash(ix, iy = 0) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function noise(x, y = 0) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = smooth(x - ix), fy = smooth(y - iy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), fx), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx), fy);
}

// Flat cells with a narrow bevel: sheared blocks rather than rolling hills.
function blocks(u, v, bevel = 0.1) {
  const iu = Math.floor(u), iv = Math.floor(v);
  const fu = smooth((u - iu) / bevel), fv = smooth((v - iv) / bevel);
  return lerp(lerp(hash(iu - 1, iv - 1), hash(iu, iv - 1), fu), lerp(hash(iu - 1, iv), hash(iu, iv), fu), fv);
}

// Metres, more or less. The face runs along x at about z = 0 and looks out
// over the water towards +z. The bay in the middle holds the lighthouse.
export const SHELF = { half: 560, back: -900, bay: 21, bayDepth: 38, wall: 4.5 };
export const LIGHT = { x: 0, z: -17, lamp: 44 };

/** Height of the lip above the water. */
export function crest(x) {
  return 49 + 11 * (noise(x / 83, 3.1) - 0.5) + 5 * (noise(x / 19, 9.2) - 0.5) + 9 * Math.exp(-x * x / 5000);
}

/** 1 inside the bay, 0 on the open face. */
export function bay(x) {
  return smooth((SHELF.bay + SHELF.wall - Math.abs(x)) / SHELF.wall);
}

/** Where the face stands at this point, before any slab is hung on it. */
export function faceZ(x, y) {
  const inside = bay(x);
  let z = 22 * (noise(x / 140, 1.7) - 0.5) + 7 * (noise(x / 41, 4.4) - 0.5);
  z *= 1 - Math.exp(-x * x / 9000); // keep the bay mouth near z = 0
  z -= SHELF.bayDepth * inside * (1 - 0.16 * Math.cos(x / SHELF.bay * 1.4));
  // Pillars a few metres across, broken at different heights.
  const lean = 5 * (noise(x / 37, y / 61) - 0.5);
  const column = (x + lean) / 6.4;
  const split = 11 + 9 * hash(Math.floor(column), 7);
  z += 3.4 * blocks(column, 0.5, 0.08) + 1.9 * blocks(column * 2.3 + 11, y / split, 0.12);
  z += 1.2 * blocks(x / 3.1 + 40, y / 5.7 + 0.37 * Math.floor(x / 3.1), 0.16);
  z += 0.3 * (noise(x / 2.1, y / 3.3) - 0.5);
  // The sea undercuts the foot of the wall, and the top leans back to the lip.
  z -= 2.6 * Math.exp(-Math.max(0, y) / 1.9);
  const up = y / crest(x);
  z -= 5 * Math.max(0, up - 0.78) ** 2 * 20;
  return z;
}

/** The snow on top, sagging towards the edge and rolling away behind it. */
export function topY(x, z) {
  const back = Math.max(0, -z);
  return crest(x) + 5 * (noise(x / 90, z / 120) - 0.5) * smooth(back / 80) + 14 * smooth(back / 700);
}
