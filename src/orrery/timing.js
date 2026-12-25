// The machine keeps the song's time in bars: where the planets are, when
// they line up, when the core opens and where the camera stands are all
// functions of position, so a seek goes straight to the right shot.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const ramp = (x) => {
  // The integral of smooth() from 0 to x, for x from 0 to 1.
  return x * x * x * (1 - x / 2);
};

const BIG = /^(drop\d*|chorus|peak|storm|final|climax|hook|boss|clash|double|victory|main|drive)$/;

/**
 * The alignment is the last big entrance with room left to settle. Unmarked
 * songs and loops line up at 65%. Returns fractions of the song.
 */
export function alignment(info, bars) {
  const sections = info.sections ?? [];
  const climax = sections.findLast(({ type, start }) => BIG.test(type) && start >= bars * 0.46 && start <= bars * 0.8);
  const peak = climax ? climax.start / bars : 0.65;
  const next = climax && sections.find((s) => s.start > climax.start);
  const hold = clamp(next ? next.start - climax.start : bars * 0.1, 4, 16) / bars;
  const until = Math.min(peak + hold, 0.9);
  // The rings slow into line over four bars and are let go as gently.
  const slow = Math.min(4 / bars, peak * 0.5);
  const release = Math.min(6 / bars, (1 - until) * 0.8);
  return { peak, until, slow, release };
}

// [time, azimuth, elevation, distance, look, side, field of view]. Distance
// and side are in machine radii and look is a fraction of its height.
function path({ peak, until, slow }, bars, sections) {
  const wide = [-0.34, 0.075, 2.12, 0.47, 0, 41];
  const after = until + (1 - until) * 0.5;
  const keys = [
    [0, ...wide],
    [peak * 0.17, -0.1, 0.17, 2.2, 0.45, 0, 41],
    [peak * 0.37, 0.6, 0.21, 1.34, 0.3, 0.1, 42], // close along the right of the stair
    [peak * 0.57, 0.26, 0.7, 1.72, 0.3, 0, 40], // high, looking down into the rings
    [peak * 0.79, -0.7, 0.2, 1.45, 0.27, -0.1, 42], // over the drums on the left
    [peak - slow * 0.6, -0.16, 0.19, 2.1, 0.46, 0, 41],
    [peak, 0, 0.21, 1.95, 0.5, 0, 40], // square on for the alignment
    [(peak + until) / 2, 0.07, 0.3, 1.3, 0.72, 0, 38], // up the line of jewels to the core
    [until, -0.3, 0.5, 1.75, 0.5, 0, 40],
    [after, -0.56, 0.22, 2.2, 0.45, 0, 41],
    [1, ...wide],
  ];
  // Let the moves before the alignment land on the song's own sections.
  const starts = sections.map((s) => s.start / bars).filter((t) => t > 0.02 && t < peak - slow);
  for (let i = 1; i <= 4; i++) {
    const near = starts.reduce((best, t) => (Math.abs(t - keys[i][0]) < Math.abs(best - keys[i][0]) ? t : best), Infinity);
    if (Math.abs(near - keys[i][0]) < 0.05 && near > keys[i - 1][0] + 0.03 && near < keys[i + 1][0] - 0.03) keys[i][0] = near;
  }
  return keys;
}

function follow(keys, p) {
  const n = keys.length;
  let i = 0;
  while (i < n - 2 && keys[i + 1][0] <= p) i++;
  const a = keys[i], b = keys[i + 1];
  // The path closes on itself, so the tangents wrap at either end.
  const before = i ? keys[i - 1] : keys[n - 2], beyond = i + 2 < n ? keys[i + 2] : keys[1];
  const t0 = i ? before[0] : before[0] - 1, t3 = i + 2 < n ? beyond[0] : beyond[0] + 1;
  const span = b[0] - a[0], u = clamp((p - a[0]) / span, 0, 1);
  const h00 = (1 + 2 * u) * (1 - u) ** 2, h10 = u * (1 - u) ** 2, h01 = u * u * (3 - 2 * u), h11 = u * u * (u - 1);
  const out = [];
  for (let k = 1; k < 7; k++) {
    const m0 = (b[k] - before[k]) / (b[0] - t0), m1 = (beyond[k] - a[k]) / (t3 - a[0]);
    out.push(h00 * a[k] + h10 * span * m0 + h01 * b[k] + h11 * span * m1);
  }
  return out;
}

/**
 * direct(info, bars) returns at(step, calm), with at.turn(step) for the clock
 * alone. at() gives
 *   turn   how far the clock has run, zero at the alignment (the planet of a
 *          ring with n turns stands at n × turn revolutions)
 *   align  0 to 1 as the rings come into line, held while they are
 *   open   0 to 1 as the core opens
 *   wane   0 to 1 through what is left after the alignment
 *   aligned  the step this pass lined up at, once it has
 *   shot   the camera: azimuth, elevation, distance, look, side, fov
 */
export function direct(info, bars) {
  const loop = !info.length;
  const mark = alignment(info, bars);
  const { peak, until, slow, release } = mark;
  const keys = path(mark, bars, info.sections ?? []);
  const stopped = (p) => slow * ramp(clamp((p - peak + slow) / slow, 0, 1)) + clamp(p - peak, 0, until - peak)
    + release * (clamp((p - until) / release, 0, 1) - ramp(clamp((p - until) / release, 0, 1)));
  const run = (p) => p - stopped(p);
  const whole = run(1);
  const sway = Math.max(1, Math.round(bars / 12));

  function turn(step) {
    const pos = step / (bars * 16);
    const laps = loop ? Math.floor(pos) : 0;
    return laps + (run(loop ? pos - laps : clamp(pos, 0, 1)) - run(peak)) / whole;
  }
  function at(step, calm = false) {
    const pos = step / (bars * 16);
    const laps = loop ? Math.floor(pos) : 0;
    const p = loop ? pos - laps : clamp(pos, 0, 1);
    const align = smooth((p - peak + slow) / slow) * (1 - smooth((p - until) / release));
    const open = smooth((p - peak + 0.5 / bars) / (1.5 / bars)) * (1 - smooth((p - until) / Math.max(release, (1 - until) * 0.6)));
    const wane = smooth((p - until) / (1 - until));
    // Where this pass lined up, if it has: a ring that has fallen silent
    // since then stays in line rather than turning back.
    const aligned = p >= peak ? (laps + peak) * bars * 16 : -Infinity;
    const now = { p, turn: turn(step), align, open, wane, aligned };
    if (calm) return { ...now, shot: { azimuth: -0.2, elevation: 0.27, distance: 2.3, look: 0.47, side: 0, fov: 41 } };
    const [azimuth, elevation, distance, look, side, fov] = follow(keys, p);
    const drift = 2 * Math.PI * p * sway;
    return {
      ...now,
      shot: {
        azimuth: azimuth + 0.035 * Math.sin(drift), elevation: Math.max(0.04, elevation + 0.012 * Math.sin(2 * drift)),
        distance, look, side, fov,
      },
    };
  }
  at.turn = turn;
  return at;
}
