// The sun's light by its height in the sky, worked out rather than chosen: a
// clear atmosphere of air, dust and ozone (the ozone is what turns the zenith
// blue once the sun has gone). sky.js does the same sums on the GPU for the
// whole dome; the scene needs only the light that reaches the ground.

// Kilometres. Scattering per kilometre at sea level, for red, green and blue.
export const ATMOSPHERE = {
  ground: 6360, top: 6460,
  rayleigh: [0.0058, 0.01356, 0.0331], rayleighHeight: 8,
  mie: 0.0062, mieHeight: 1.25, mieLoss: 1.11,
  ozone: [0.00065, 0.00188, 0.000085],
};
export const SUNSHINE = 22; // the sun above the air, in scene units

// The sun sets to the left of the view down the channel, behind the abbey.
export const SUN_AZIMUTH = -0.5;
export function sunDirection(degrees) {
  const e = degrees * Math.PI / 180;
  return [Math.sin(SUN_AZIMUTH) * Math.cos(e), Math.sin(e), -Math.cos(SUN_AZIMUTH) * Math.cos(e)];
}

/** What is left of the sun's red, green and blue at `altitude` km with the sun `degrees` up. */
export function sunlight(degrees, altitude = 0) {
  const { ground, top, rayleigh, rayleighHeight, mie, mieHeight, mieLoss, ozone } = ATMOSPHERE;
  const r = ground + altitude + 0.002, mu = Math.sin(degrees * Math.PI / 180);
  // Below the horizon the ground is in the way.
  if (mu < 0 && r * r * (1 - mu * mu) < ground * ground) return [0, 0, 0];
  const far = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + top * top);
  let air = 0, dust = 0, high = 0;
  const steps = 48;
  for (let i = 0; i < steps; i++) {
    // Finer near the ground, where the air is thick.
    const a = far * (i / steps) ** 2, b = far * ((i + 1) / steps) ** 2, t = (a + b) / 2;
    const h = Math.sqrt(r * r + t * t + 2 * r * mu * t) - ground;
    air += Math.exp(-h / rayleighHeight) * (b - a);
    dust += Math.exp(-h / mieHeight) * (b - a);
    high += Math.max(0, 1 - Math.abs(h - 25) / 15) * (b - a);
  }
  return [0, 1, 2].map((k) => Math.exp(-(rayleigh[k] * air + mie * mieLoss * dust + ozone[k] * high)));
}

const mix = (a, b, t) => a + (b - a) * t;

// How far the lens is opened as the light goes. A camera left on one setting
// would show nothing by the end; one that kept up entirely would never let
// it get dark.
const STOPS = [[-7, 11], [-4.5, 5.6], [-3, 3], [-1.5, 1.45], [0, 0.78], [1.5, 0.5], [3.5, 0.35], [6, 0.27], [10, 0.22]];
export function exposureAt(degrees) {
  if (degrees <= STOPS[0][0]) return STOPS[0][1];
  const i = STOPS.findIndex(([at]) => at >= degrees);
  if (i < 0) return STOPS.at(-1)[1];
  const [a, x] = STOPS[i - 1], [b, y] = STOPS[i];
  return Math.exp(mix(Math.log(x), Math.log(y), (degrees - a) / (b - a)));
}
