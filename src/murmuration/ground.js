// The lie of the marsh: where the water is and how high the banks stand.
// Plain arithmetic, so the reeds, the tower, the camera and the tests agree
// about what is dry.

const smooth = (x) => {
  x = Math.max(0, Math.min(1, x));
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

export const TOWER = [-86, -118];
export const TREE = [23, 9];
const ISLETS = [[TOWER[0], TOWER[1], 21, 2.1], [64, -84, 15, 0.8], [118, -196, 24, 0.9], [-34, -236, 30, 0.8], [34, -168, 10, 0.6], [-128, -40, 20, 0.9]];

// The channel the camera looks down: its centre line and half-width at z.
export const channel = (z) => [-7 + 7 * Math.sin(0.021 * z + 1), 13 + 4 * Math.sin(0.05 * z)];

/** Positive where there is open water (deeper is larger), negative on the banks. */
export function wet(x, z) {
  const lagoon = 1 - Math.hypot((x - 10) / 200, (z + 150) / 150);
  const [centre, half] = channel(z);
  const along = smooth((z + 60) / 40) * smooth((190 - z) / 50);
  const cut = (1 - Math.abs(x - centre) / half) * along;
  // Pools and creeks through the reed beds further out.
  const pools = fbm(x / 110 + 40, z / 110 + 9) - 0.56;
  let water = Math.max(lagoon * 3, cut * 1.5, pools * 3);
  for (const [ix, iz, r] of ISLETS) water = Math.min(water, (Math.hypot(x - ix, z - iz) - r) / r * 1.6);
  return water;
}

/** Height of the ground in metres above the water (negative under it). */
export function heightAt(x, z) {
  const water = wet(x, z);
  if (water > 0) return -Math.min(1.2, water * 4);
  const rise = smooth(-water * 2.4);
  let top = 0.12 + 0.4 * fbm(x / 23, z / 23);
  for (const [ix, iz, r, h] of ISLETS) top = Math.max(top, h * smooth(1.25 - Math.hypot(x - ix, z - iz) / r));
  return rise * top;
}
