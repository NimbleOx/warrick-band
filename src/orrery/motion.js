// How the moving parts get from one note to the next. Each curve is a
// function of time to and from the notes around it, with no memory, so the
// hammers land on the note and a seek shows the same pose.
const unit = (x) => Math.max(0, Math.min(1, x));
const smooth = (x) => {
  x = unit(x);
  return x * x * (3 - 2 * x);
};

export const LIFT = 0.17; // seconds a hammer takes to draw back and fall
const REBOUND = 0.22;

const fall = (until) => {
  const t = 1 - until / LIFT;
  if (t < 0.55) return -0.7 * smooth(t / 0.55);
  const f = (t - 0.55) / 0.45;
  return -0.7 + 1.7 * f * f;
};
const bounce = (since) => {
  const t = since / REBOUND;
  return (1 - smooth(t * 1.6)) - 0.28 * Math.sin(Math.PI * unit(t)) * (1 - t);
};

/**
 * A hammer's travel: 0 at rest, below zero drawn back, 1 touching the chime
 * (exactly as the note starts). Fast repeats shorten the stroke.
 */
export function hammer(since, until) {
  const falling = until < LIFT, rising = since < REBOUND;
  if (falling && rising) {
    const w = smooth(since / (since + until));
    return bounce(since) * (1 - w) + fall(until) * w;
  }
  if (falling) return fall(until);
  if (rising) return bounce(since);
  return 0;
}

/** How brightly a struck chime shines: a flash that rings off, over a floor while the note is held. */
export const ring = (since, struck, held, decay = 0.5) =>
  Math.max(struck * Math.exp(-since / decay), 0.42 * held);

/**
 * The great pendulum reaches the end of a swing on every kick, alternating
 * sides. Quick doubles get short swings. Through a long rest it swings freely
 * with the beat and dies away, then is drawn back for the next entrance.
 * Returns x from -1 to 1 and the seconds since the last kick.
 */
export function createPendulum(events, { sps, bars, loop }) {
  const period = bars * 16, n = events.length;
  const beat = 4;
  // Any index: a loop carries on round, alternating without a jump at the seam.
  function kick(j) {
    if (!n || (!loop && (j < 0 || j >= n))) return null;
    const lap = Math.floor(j / n), e = events[j - lap * n];
    return { start: e.start + lap * period, velocity: e.velocity };
  }
  function reach(j) {
    const here = kick(j), before = kick(j - 1);
    const gap = before ? (here.start - before.start) * sps : 1;
    const side = ((j % 2) + 2) % 2 ? -1 : 1;
    return side * (0.34 + 0.66 * unit((gap - 0.08) / 0.4)) * (0.75 + 0.25 * here.velocity);
  }
  const free = (from, steps) => from * Math.cos((Math.PI * steps) / beat) * (0.35 + 0.65 * Math.exp((-steps * sps) / 2.2));
  const ease = (u) => 0.5 - 0.5 * Math.cos(Math.PI * unit(u));

  return function swing(step) {
    if (!n) return { x: 0.3 * Math.sin((Math.PI * step) / beat), since: 99, velocity: 0 };
    const lap = loop ? Math.floor(step / period) : 0;
    let lo = 0, hi = n;
    const local = step - lap * period;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (events[mid].start <= local) lo = mid + 1;
      else hi = mid;
    }
    const j = lap * n + lo - 1; // the last kick at or before here
    const a = kick(j), b = kick(j + 1);
    const from = a ? reach(j) : 0;
    const since = a ? (step - a.start) * sps : 99;
    if (!b) return { x: free(from, a ? step - a.start : 0), since, velocity: a?.velocity ?? 0 };
    const to = reach(j + 1);
    const gap = a ? b.start - a.start : Infinity;
    if (gap * sps <= 2.4) return { x: from + (to - from) * ease((step - a.start) / gap), since, velocity: a.velocity };
    // A long rest: swing free, then one beat to reach the next kick.
    const turn = b.start - beat;
    const drift = (s) => (a ? free(from, s - a.start) : 0);
    if (step < turn) return { x: drift(step), since, velocity: a?.velocity ?? 0 };
    const start = drift(turn);
    return { x: start + (to - start) * ease((step - turn) / beat), since, velocity: a?.velocity ?? 0 };
  };
}
