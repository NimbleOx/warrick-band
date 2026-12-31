// The lie of the marsh: where the water is and how high the banks stand.
// Plain arithmetic, so the reeds, the buildings, the camera and the tests
// agree about what is dry. Metres; the camera looks down -z, the sun sets
// ahead and to the left, and the water is at height 0.

const unit = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = unit(x);
  return x * x * (3 - 2 * x);
};
const hash = (x, z) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
export const fbm = (x, z) => (noise(x, z) + 0.5 * noise(2.03 * x + 11, 2.03 * z + 5) + 0.25 * noise(4.1 * x + 3, 4.1 * z + 17)) / 1.75;

// The abbey stands on its own island with its west front to the camera and
// the setting sun behind it.
export const ABBEY = { x: -84, z: -92, turn: 0.5, floor: 2.3 };
export const COTTAGE = { x: 58, z: -132, turn: -0.35, floor: 1.5 };
export const JETTY = { from: [15.5, 74], to: [3.6, 63.5] };
// Firm ground, and how high it stands: x, z, radius, height.
export const ISLES = [
  [ABBEY.x - 6, ABBEY.z - 8, 40, ABBEY.floor], [COTTAGE.x + 6, COTTAGE.z - 4, 30, COTTAGE.floor],
  [26, 82, 13, 1.1], [30, -62, 12, 0.7], [-34, -198, 26, 0.8], [118, -40, 34, 1], [-60, 12, 17, 0.8], [8, -246, 30, 0.9],
];

/** The channel the camera looks down: its centre line and half-width at z. */
export const channel = (z) => [-3 + 8 * Math.sin(0.027 * z + 0.9) + 4 * Math.sin(0.011 * z), 13 + 3.5 * Math.sin(0.06 * z + 1)];

/** Metres from the water's edge, about: positive over water, negative on land. */
export function shore(x, z) {
  // Wander the whole map a little so that no edge is a circle or a line.
  const wx = x + 15 * (fbm(x / 34 + 7, z / 34) - 0.5), wz = z + 15 * (fbm(x / 34, z / 34 + 19) - 0.5);
  const [centre, half] = channel(z);
  const cut = (half - Math.abs(wx - centre)) * smooth((z + 70) / 40) + 30 * (smooth((z + 70) / 40) - 1) + 14 * (smooth((250 - z) / 90) - 1);
  const lagoon = 85 * (1 - Math.hypot((wx + 14) / 138, (wz + 112) / 88));
  // Creeks wind back into the reeds: the thin places between two heights of
  // a smooth noise, which is what a tide leaves behind.
  const bend = noise(x / 120 + 3, z / 120 + 8);
  const n = noise(wx / 86 + 50 + bend, wz / 86 + 20), m = noise(wx / 150 + 9, wz / 150 + 70 + bend);
  const creek = (0.055 + 0.07 * bend - Math.abs(n - 0.5)) * 62;
  const river = (0.05 - Math.abs(m - 0.5)) * 118;
  const pool = (fbm(x / 74 + 40, z / 74 + 9) - 0.63) * 120;
  let water = Math.max(cut, lagoon, creek, river, pool);
  for (const [ix, iz, r] of ISLES) water = Math.min(water, Math.hypot(wx - ix, wz - iz) - r);
  return water;
}

/** Height of the ground above the water (negative under it). */
export function heightAt(x, z, water = shore(x, z)) {
  if (water > 0) return -Math.min(1.4, 0.05 + water * 0.13);
  const back = -water;
  let top = (0.16 + 0.5 * fbm(x / 21, z / 21)) * smooth(back / 5) + 0.5 * smooth((back - 8) / 40) * noise(x / 60, z / 60);
  for (const [ix, iz, r, h] of ISLES) top = Math.max(top, h * smooth(1.32 - Math.hypot(x - ix, z - iz) / (r * 0.86)) * smooth(back / 9));
  return top;
}

/** A place on the abbey's own axes (x right, z towards the camera) in the world. */
export function atAbbey(x, z) {
  const c = Math.cos(ABBEY.turn), s = Math.sin(ABBEY.turn);
  return [ABBEY.x + x * c + z * s, ABBEY.z - x * s + z * c];
}
