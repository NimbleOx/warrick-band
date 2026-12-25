// The shape of one lightning fork: a main channel from a to b, kinked by
// repeated midpoint displacement, with thinner branches leaving it part of
// the way down. The same seed always draws the same fork, so a seek shows
// the strike that playing up to it would have shown.
export function dice(seed) {
  seed = (seed * 2654435761) >>> 0;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function channel(a, b, levels, wander, rng) {
  let points = [a, b];
  let reach = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) * wander;
  for (let level = 0; level < levels; level++) {
    const next = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const p = points[i - 1], q = points[i];
      next.push([0, 1, 2].map((k) => (p[k] + q[k]) / 2 + (rng() - 0.5) * reach), q);
    }
    points = next;
    reach *= 0.52;
  }
  return points;
}

export const MAIN = 33, BRANCH = 17, BRANCHES = 4;

/** [{ points, weight }]: the main channel first, then up to four branches. */
export function fork(seed, a, b) {
  const rng = dice(seed + 1);
  const main = channel(a, b, 5, 0.3, rng);
  const strokes = [{ points: main, weight: 1 }];
  const span = [0, 1, 2].map((k) => b[k] - a[k]);
  const count = 2 + Math.floor(rng() * (BRANCHES - 1));
  for (let i = 0; i < count; i++) {
    const from = main[4 + Math.floor(rng() * 20)];
    const length = 0.2 + 0.25 * rng();
    // Branches keep heading the way the stroke is going, and splay out.
    const to = [0, 1, 2].map((k) => from[k] + span[k] * length + (rng() - 0.5) * Math.hypot(...span) * 0.5);
    strokes.push({ points: channel(from, to, 4, 0.34, rng), weight: 0.3 + 0.25 * rng() });
  }
  return strokes;
}

/**
 * How bright a strike is `age` seconds after its note: a hard first stroke
 * and two return strokes, then an afterglow. With reduced motion it is a
 * single slow swell instead.
 */
export function strike(age, calm = false) {
  if (age < 0) return 0;
  if (calm) return 0.3 * Math.min(1, age / 0.12) * Math.exp(-age / 0.7);
  const stroke = (at, width) => Math.exp(-(((age - at) / width) ** 2));
  return Math.exp(-age / 0.055) + 0.55 * stroke(0.1, 0.024) + 0.32 * stroke(0.19, 0.03) + 0.14 * Math.exp(-age / 0.4);
}
