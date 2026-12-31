// Where the flock is: plain numbers that the shaders, the camera and the
// tests share. The cloud wheels round a slowly wandering point over the
// marsh, as real murmurations do above their roost, so it sweeps across the
// frame, goes round the back and returns.

const mix = (a, b, t) => a + (b - a) * t;

// The reed bed the birds come down into, between the abbey and the lantern.
export const ROOST = [22, 0, -60];
// The wheel is drawn out across the view rather than round.
export const SQUASH = 0.56;

/**
 * The wheel at a moment of the flock's own clock. `turn` is how far round it
 * has flown (radians) and `gather` its 0–1 tightness: a tight flock turns
 * in a smaller circle, lower over the reeds.
 */
export function wheel(clock, turn, gather) {
  const radius = mix(104, 62, gather);
  const centre = [
    -12 + 30 * Math.sin(0.021 * clock + 0.6),
    mix(70, 60, gather) + 6 * Math.sin(0.043 * clock),
    -142 + 22 * Math.sin(0.017 * clock + 2.1),
  ];
  // The near side of the wheel dips towards the water.
  const tilt = [0.16 + 0.1 * Math.sin(0.05 * clock + 1), 0.1 * Math.cos(0.037 * clock)];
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
  const x = distance * Math.cos(angle), z = distance * Math.sin(angle) * SQUASH;
  const [cx, sx] = [Math.cos(tilt[0]), Math.sin(tilt[0])];
  const [cz, sz] = [Math.cos(tilt[1]), Math.sin(tilt[1])];
  const y1 = height * cx - z * sx, z1 = height * sx + z * cx;
  return [centre[0] + x * cz - y1 * sz, centre[1] + x * sz + y1 * cz, centre[2] + z1];
}

