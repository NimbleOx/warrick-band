// The shots, in the city's own frame: it stands at the origin heading +x,
// the sand is near y = 0, the deck at 6, the knees at 8 and the spire's
// lamp at 22. The sun is low ahead and to the left (-z), the storm comes
// up from astern. Each shot is a move from its first bar (u = 0) to its
// last (u = 1).
const mix = (a, b, u) => a + (b - a) * u;
const ease = (u) => u * u * (3 - 2 * u);

export const SHOTS = {
  // Far astern in the corridor: a silhouette under the sun.
  horizon: (u) => ({ eye: [mix(-400, -290, u), 2.6, 10], look: [0, mix(17, 14, u), -36], fov: mix(17, 19, u) }),
  // It comes on over the sand, lit from behind the lens.
  approach: (u) => ({ eye: [mix(150, 108, u), 3.4, -12], look: [0, 10, 0], fov: 22 }),
  // The whole profile against the light.
  flank: (u) => ({ eye: [mix(-10, 12, u), 2.4, 37], look: [mix(-2, 2, u), 10.4, 0], fov: 41 }),
  // Over its shoulder on the sunlit side.
  quarter: (u) => ({ eye: [mix(-64, -50, u), mix(8, 10.5, u), 36], look: [3, 9, 0], fov: 27 }),
  // High above: the long shadows of the legs and the plan of the lights.
  aerial: (u) => ({ eye: [mix(-32, 8, u), 86, 48], look: [mix(-1, 3, u), 4, 0], fov: 25 }),
  // Low in its path as it comes on.
  prow: (u) => ({ eye: [mix(50, 37, u), 1.6, mix(-14, -9, u)], look: [1, mix(9.5, 10.5, u), 0], fov: 37 }),
  // Under the keel, looking forward past the furnace to the feet.
  under: (u) => ({ eye: [mix(-13, -4, u), 1.4, mix(5.2, 2.8, u)], look: [11, 5, -2], fov: 52 }),
  // Among the legs as the feet come down.
  legs: (u) => ({ eye: [mix(11, 2, u), 1.1, 15], look: [mix(-4, 3, u), mix(5.6, 7, u), 0], fov: 46 }),
  // Craning up past the tiers to the spire.
  climb: (u) => ({ eye: [mix(3, -3, ease(u)), mix(3.2, 21, ease(u)), mix(17, 13, u)], look: [-6.5, mix(6, 17, ease(u)), 0], fov: 35 }),
  // The still air: the city small under the wall coming up astern.
  vigil: (u) => ({ eye: [mix(80, 70, u), 5.4, 28], look: [-16, mix(14, 16, u), 0], fov: 35 }),
  // Close along the tiers while the lamps are lit one by one.
  lamps: (u) => ({ eye: [mix(-12, 9, u), 12.5, 19], look: [mix(-10, 6, u), 10.4, 0], fov: 27 }),
  // Looking back as the wall closes over it.
  swallowed: (u) => ({ eye: [mix(104, 92, u), 2.8, -10], look: [0, mix(14, 17, u), 0], fov: 31 }),
  // It walks out of the storm with every light burning.
  emerge: (u) => ({ eye: [mix(54, 33, ease(u)), mix(1.7, 3.2, u), mix(8, 13, u)], look: [mix(-3, 0, u), mix(15.5, 11.5, u), 0], fov: mix(46, 38, u) }),
  // Left standing on the sand as it goes: `walked` is how far since the cut.
  recede: (u, walked) => ({ eye: [-56 - 0.9 * walked - 95 * u, 2.2, 12], look: [0, mix(12, 20, u), -3], fov: mix(36, 31, u) }),
  // Reduced motion: one composition for the whole song.
  still: () => ({ eye: [62, 7, 40], look: [0, 9.6, 0], fov: 30 }),
};

/**
 * Where the camera stands for this moment of the journey. `walked` is the
 * distance the city has covered since the shot began, `time` a slow clock
 * for the operator's hand, and `thud` the weight of the last footfall.
 */
export function frameShot(journey, walked = 0, time = 0, thud = 0, calm = false) {
  const shot = (SHOTS[journey.shot] ?? SHOTS.still)(journey.u, walked);
  if (calm) return { ...shot, roll: 0 };
  const near = Math.min(1, 16 / Math.hypot(shot.eye[0], shot.eye[2]));
  const hand = 0.05 + 0.25 * near;
  const eye = [
    shot.eye[0] + hand * Math.sin(time * 0.31),
    shot.eye[1] + hand * 0.4 * Math.sin(time * 0.43 + 1) - 0.1 * thud * near,
    shot.eye[2] + hand * Math.sin(time * 0.23 + 2),
  ];
  const look = [shot.look[0], shot.look[1] + 0.25 * Math.sin(time * 0.19) - 0.22 * thud * near, shot.look[2]];
  return { eye, look, fov: shot.fov, roll: 0.012 * Math.sin(time * 0.27) + 0.01 * thud * near * Math.sin(time * 31) };
}
