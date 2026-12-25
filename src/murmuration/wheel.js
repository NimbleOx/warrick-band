// Where the flock is, where the sun is and where the camera stands: plain
// numbers that the shaders and the tests share. The cloud wheels round a
// slowly wandering point over the marsh, as real murmurations do above
// their roost, so it sweeps across the frame, goes round the back and
// returns.
import { smooth } from "./evening.js";

const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

// The sun sets to the left of the view down the channel.
export const SUN_AZIMUTH = -0.5;
// The reed bed the birds come down into, in sight of the tower.
export const ROOST = [-26, 0, -176];

export function sunDirection(degrees) {
  const e = degrees * Math.PI / 180;
  return [Math.sin(SUN_AZIMUTH) * Math.cos(e), Math.sin(e), -Math.cos(SUN_AZIMUTH) * Math.cos(e)];
}

// Sky and light by the sun's height in degrees. Colours are linear and
// scene-referred: the horizon is about 1, the sun's disc far above it.
const SKIES = [
  { sun: -3.2, zenith: [0.02, 0.03, 0.13], horizon: [0.5, 0.18, 0.21], haze: [0.18, 0.1, 0.15], glow: [0.8, 0.22, 0.15], light: [0, 0, 0], ambient: [0.1, 0.11, 0.2], disc: 0 },
  { sun: -0.6, zenith: [0.03, 0.05, 0.2], horizon: [0.88, 0.3, 0.15], haze: [0.32, 0.16, 0.14], glow: [1.5, 0.38, 0.12], light: [0.5, 0.13, 0.05], ambient: [0.14, 0.15, 0.26], disc: 0.5 },
  { sun: 1, zenith: [0.035, 0.075, 0.27], horizon: [1.0, 0.38, 0.14], haze: [0.42, 0.21, 0.14], glow: [2.0, 0.52, 0.11], light: [1.3, 0.38, 0.1], ambient: [0.17, 0.19, 0.31], disc: 1 },
  { sun: 3, zenith: [0.04, 0.1, 0.32], horizon: [1.02, 0.47, 0.19], haze: [0.48, 0.27, 0.16], glow: [2.0, 0.68, 0.16], light: [1.8, 0.68, 0.2], ambient: [0.2, 0.23, 0.36], disc: 1 },
  { sun: 7, zenith: [0.055, 0.15, 0.4], horizon: [1.0, 0.58, 0.28], haze: [0.52, 0.34, 0.21], glow: [1.8, 0.82, 0.26], light: [2.1, 1.1, 0.44], ambient: [0.23, 0.28, 0.42], disc: 1 },
];

export function palette(sun) {
  const above = SKIES.findIndex((sky) => sky.sun >= sun);
  const i = Math.max(1, above < 0 ? SKIES.length - 1 : above);
  const a = SKIES[i - 1], b = SKIES[i];
  const t = Math.max(0, Math.min(1, (sun - a.sun) / (b.sun - a.sun)));
  const out = { disc: mix(a.disc, b.disc, t) };
  for (const key of ["zenith", "horizon", "haze", "glow", "light", "ambient"]) out[key] = mix3(a[key], b[key], t);
  return out;
}

/**
 * The wheel at a moment of the flock's own clock. `turn` is how far round it
 * has flown (radians) and `gather` its 0–1 tightness: a tight flock turns
 * in a smaller circle, lower over the reeds.
 */
export function wheel(clock, turn, gather) {
  const radius = mix(118, 66, gather);
  const centre = [
    -8 + 40 * Math.sin(0.021 * clock + 0.6),
    mix(72, 58, gather) + 6 * Math.sin(0.043 * clock),
    -215 + 30 * Math.sin(0.017 * clock + 2.1),
  ];
  // The near side of the wheel dips towards the water.
  const tilt = [0.2 + 0.1 * Math.sin(0.05 * clock + 1), 0.1 * Math.cos(0.037 * clock)];
  const phase = turn + 0.35;
  const flock = { radius, centre, tilt, phase };
  flock.core = place(flock, phase, radius, 0);
  const ahead = place(flock, phase + 0.01, radius, 0);
  const n = Math.hypot(ahead[0] - flock.core[0], ahead[1] - flock.core[1], ahead[2] - flock.core[2]);
  flock.heading = [0, 1, 2].map((i) => (ahead[i] - flock.core[i]) / n);
  return flock;
}

/** A point on the tilted wheel: angle round it, distance from its axis, height above its plane. */
export function place({ centre, tilt }, angle, distance, height) {
  const x = distance * Math.cos(angle), z = distance * Math.sin(angle);
  const [cx, sx] = [Math.cos(tilt[0]), Math.sin(tilt[0])];
  const [cz, sz] = [Math.cos(tilt[1]), Math.sin(tilt[1])];
  const y1 = height * cx - z * sx, z1 = height * sx + z * cx;
  return [centre[0] + x * cz - y1 * sz, centre[1] + x * sz + y1 * cz, centre[2] + z1];
}

// Each shot is a place to stand, something to look at and a lens. The
// ground shots turn a little with the flock so it stays in frame as it
// wheels; the one inside rides along with the birds.
const SHOTS = {
  // From the reeds at the head of the channel: the whole marsh, the tower
  // for scale and the flock small in a large sky.
  wide: (e, f) => ({
    eye: [-3 + 3 * Math.sin(e.drift), 2.3, 86 - 9 * smooth(e.arrive)],
    look: [mix(-46, f.core[0], 0.14), 44 + 0.15 * (f.core[1] - 70), -210],
    fov: 46,
  }),
  // A hand's width above the channel, the sky doubled in the water.
  low: (e, f) => ({
    eye: [-4 + 8 * Math.sin(0.5 * e.drift + 1), 0.6, -4 - 22 * Math.cos(0.5 * e.drift)],
    look: [mix(-10, f.core[0], 0.55), 30, -250],
    fov: 54,
  }),
  // Further back and higher, for the loose flock of a breakdown.
  far: (e, f) => ({
    eye: [-52 + 8 * Math.sin(e.drift), 11, 124],
    look: [mix(0, f.core[0], 0.25), 50, -240],
    fov: 40,
  }),
  // Up over the lagoon and close enough to read each strand.
  crane: (e, f) => ({
    eye: [205 + 14 * Math.sin(e.drift), 32 + 8 * Math.cos(e.drift), 36],
    look: [mix(f.centre[0], f.core[0], 0.5), mix(f.centre[1], f.core[1], 0.5) - 12, mix(f.centre[2], f.core[2], 0.5)],
    fov: 40,
  }),
  // Inside the cloud, just behind its core, looking up the falcon's path.
  inside: (e, f) => {
    const sway = Math.sin(1.7 * e.drift);
    return {
      eye: place(f, f.phase - 34 / f.radius, f.radius + 15 + 3 * sway, -6),
      look: place(f, f.phase + 46 / f.radius, f.radius - 6, 30),
      fov: 62,
    };
  },
  // Last light: the tower against the afterglow as the birds pour down.
  dusk: (e) => ({
    eye: [2 + 3 * Math.sin(e.drift), 3.1, 62 + 10 * e.roost],
    look: [-52, 30 - 12 * e.roost, -190],
    fov: mix(46, 41, e.roost),
  }),
};

/** The camera for this moment of the evening: a blend of the shots it is between. */
export function shoot(evening, flock) {
  const shot = { eye: [0, 0, 0], look: [0, 0, 0], fov: 0 };
  let total = 0;
  for (const [name, weight] of Object.entries(evening.weights)) {
    if (!(weight > 1e-4)) continue;
    const { eye, look, fov } = SHOTS[name](evening, flock);
    for (let i = 0; i < 3; i++) {
      shot.eye[i] += weight * eye[i];
      shot.look[i] += weight * look[i];
    }
    shot.fov += weight * fov;
    total += weight;
  }
  for (let i = 0; i < 3; i++) {
    shot.eye[i] /= total;
    shot.look[i] /= total;
  }
  shot.fov /= total;
  // How far the camera has left the ground for the flock.
  shot.aloft = (evening.weights.inside ?? 0) / total;
  return shot;
}
