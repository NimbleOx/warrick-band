// The walk is worked out once from the kick drum. A footfall lands on every
// kick, the hull's travel is the sum of those steps, and each leg knows all
// its plants in advance, so any bar can be posed without walking up to it.
export const LEGS = 12; // six pairs, numbered from the stern: 2 * pair + side
export const STRIDE = 3.4; // how far a leg reaches in one full-weight step
const CYCLE = 3.1; // seconds a leg likes to take from one plant to the next
const REST = 0.85; // and the least it will take
const GRID = 4; // travel samples per sixteenth

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
// Starts and stops without a jolt: no speed and no push at either end.
const glide = (x) => { const u = clamp(x, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };

/**
 * Where the feet come down, from the kick tracks' notes: [{ step, weight }].
 * Ghost notes are left out and flams count once. Where the kick rests for
 * two bars or more (or the song has none), the city keeps a slow march on
 * the bar lines while anything is playing: `busy` is the score's bar levels.
 */
export function footfalls(kicks, bars, sps, busy = null) {
  const loudest = kicks.reduce((peak, k) => Math.max(peak, k.velocity ?? 1), 0);
  const hits = kicks
    .filter((k) => !k.reverse && (k.velocity ?? 1) >= 0.35 * loudest && k.start >= 0 && k.start < bars * 16)
    .map((k) => ({ step: k.start, weight: clamp((k.velocity ?? 1) / loudest, 0.5, 1) }))
    .sort((a, b) => a.step - b.step);
  const falls = [];
  for (const hit of hits) {
    const last = falls.at(-1);
    if (last && (hit.step - last.step) * sps < 0.19) last.weight = Math.max(last.weight, hit.weight);
    else falls.push(hit);
  }

  // The march: the bar, or the half bar, nearest to a step every two seconds
  // (slower still than the walk), or every 1.2 s for a song with no kick.
  const alone = falls.length < bars / 8;
  const pace = alone ? 1.2 : 2;
  const every = [4, 8, 16, 32].reduce((best, n) =>
    Math.abs(Math.log(n * sps / pace)) < Math.abs(Math.log(best * sps / pace)) ? n : best);
  const weight = alone ? 0.7 : 0.45;
  const marched = [];
  const edges = [-every, ...(alone ? [] : falls.map((f) => f.step)), bars * 16 + every];
  for (let i = 1; i < edges.length; i++) {
    if (edges[i] - edges[i - 1] < 32 + every) continue;
    for (let step = Math.ceil((edges[i - 1] + every) / every) * every; step <= edges[i] - every; step += every) {
      const bar = Math.floor(step / 16);
      if (step < 0 || bar >= bars || (busy && !(busy[bar] > 0.02))) continue;
      marched.push({ step, weight, soft: true });
    }
  }
  return (alone ? marched : falls.concat(marched)).sort((a, b) => a.step - b.step);
}

// Legs on opposite sides, three pairs apart, move together: first the
// three such couples of one alternating tripod, then those of the other.
// However many come down on a kick, each side keeps its share planted.
const phaseOf = (leg) => ((((leg >> 1) + (leg & 1)) % 2) * 3 + (leg >> 1) % 3) / 6;

export function createGait(falls, bars, sps, loop = false) {
  const period = bars * 16;
  const seconds = (step) => step * sps;
  const count = falls.length;

  // How many legs each footfall brings down, from the time between kicks:
  // two on a four-on-the-floor, four on a half-time stomp.
  const gaps = falls.map((f, i) => {
    const before = i ? f.step - falls[i - 1].step : Infinity;
    const next = i + 1 < count ? falls[i + 1].step - f.step : Infinity;
    return clamp(Math.min(before, next) * sps, 0.2, CYCLE);
  });
  const steady = gaps.map((_, i) => {
    const near = gaps.slice(Math.max(0, i - 2), i + 3).sort((a, b) => a - b);
    return near[near.length >> 1];
  });

  const lastPlant = Array.from({ length: LEGS }, (_, leg) => -phaseOf(leg) * CYCLE - REST);
  const plants = Array.from({ length: LEGS }, () => []);
  for (let i = 0; i < count; i++) {
    const t = seconds(falls[i].step);
    const want = clamp(Math.round(LEGS * steady[i] / CYCLE), 1, LEGS / 3);
    const ready = [];
    for (let leg = 0; leg < LEGS; leg++) if (t - lastPlant[leg] >= REST) ready.push(leg);
    ready.sort((a, b) => lastPlant[a] - lastPlant[b] || a - b);
    falls[i].legs = ready.slice(0, want);
    for (const leg of falls[i].legs) {
      lastPlant[leg] = t;
      plants[leg].push({ step: falls[i].step, weight: falls[i].weight, fall: i });
    }
  }

  // Each footfall carries the hull forward by its share of a stride, spread
  // over the time until the next one and rounded off by the hull's inertia.
  const size = period * GRID;
  const speed = new Float32Array(size + 1);
  for (let i = 0; i < count; i++) {
    const { step, weight, legs } = falls[i];
    const advance = STRIDE * weight * legs.length / LEGS;
    const next = i + 1 < count ? falls[i + 1].step : loop && count ? falls[0].step + period : step + 2.5 / sps;
    const from = Math.round(step * GRID);
    const to = Math.max(from + 1, Math.round(Math.min(next, step + 2.5 / sps) * GRID));
    for (let k = from; k < to; k++) speed[loop ? k % size : Math.min(size, k)] += advance / (to - from);
  }
  const ease = Math.exp(-sps / GRID / 0.32);
  for (let pass = 0; pass < 2; pass++) {
    let v = loop ? speed[pass ? 0 : size - 1] : 0;
    for (let n = 0; n < size; n++) {
      const k = pass ? size - 1 - n : n;
      v += (speed[k] - v) * (1 - ease);
      speed[k] = v;
    }
  }
  const distance = new Float32Array(size + 1);
  for (let k = 0; k < size; k++) distance[k + 1] = distance[k] + speed[k];
  const lap = distance[size];

  /** How far the hull has walked by this step. */
  function travel(step) {
    const laps = loop ? Math.floor(step / period) : 0;
    const at = clamp((step - laps * period) * GRID, 0, size);
    const k = Math.min(size - 1, Math.floor(at));
    return laps * lap + distance[k] + (distance[k + 1] - distance[k]) * (at - k);
  }

  // How long a leg is in the air before it comes down, given the time between its plants.
  const aloft = (span) => Math.min(clamp(0.58 * span, 0.6, 2.2), Math.max(0.2, span - 0.12));

  // Plant each foot so the hip passes over it halfway through its stand.
  for (let leg = 0; leg < LEGS; leg++) {
    const list = plants[leg];
    list.forEach((plant, j) => {
      const until = Math.min(list[j + 1]?.step ?? Infinity, plant.step + 1.6 * CYCLE / sps);
      const lifts = until - aloft((until - plant.step) * sps) / sps;
      plant.x = (travel(plant.step) + travel(lifts)) / 2;
    });
    // Before its first step a foot stands where its place in the ripple left it.
    const first = { step: -Infinity, x: (0.5 - ((phaseOf(leg) + 0.5) % 1)) * STRIDE * 0.7, weight: 0.6, fall: -1 };
    if (loop && list.length) {
      const tail = list.at(-1), head = list[0];
      list.unshift({ ...tail, step: tail.step - period, x: tail.x - lap });
      list.push({ ...head, step: head.step + period, x: head.x + lap });
    } else list.unshift(first);
  }

  const out = Array.from({ length: LEGS }, () => ({ trail: [NaN, NaN, NaN] }));
  /**
   * Every leg at this step: where the foot is ahead of its hip (x), how
   * high it is lifted (0 to 1), how far it is pressed into the sand (0 to
   * 1), how long ago it came down (age, seconds) and how hard (weight).
   */
  function pose(step) {
    const laps = loop ? Math.floor(step / period) : 0;
    const local = step - laps * period;
    const here = travel(step) - laps * lap;
    for (let leg = 0; leg < LEGS; leg++) {
      const list = plants[leg];
      let lo = 0, hi = list.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid].step <= local) lo = mid + 1;
        else hi = mid;
      }
      const from = list[lo - 1], to = list[lo];
      const state = out[leg];
      state.x = from.x - here;
      state.lift = 0;
      state.swing = 0;
      state.age = Number.isFinite(from.step) ? (local - from.step) * sps : 60;
      state.weight = from.weight;
      state.ordinal = from.fall + laps * count;
      state.planted = from.x - here;
      // It settles into the sand as it takes the weight.
      state.press = from.weight * (1 - Math.exp(-state.age / 0.14));
      // The step before, for dust that is still hanging where it left.
      const before = list[lo - 2];
      state.beforeAge = before && Number.isFinite(before.step) ? (local - before.step) * sps : Infinity;
      state.beforeAt = before ? before.x - here : NaN;
      state.beforeWeight = before?.weight ?? 0;
      // And the prints it left before that.
      for (let k = 0; k < 3; k++) state.trail[k] = list[lo - 3 - k] ? list[lo - 3 - k].x - here : NaN;
      if (!to) continue;
      const span = (to.step - from.step) * sps;
      const time = aloft(span);
      const u = 1 - (to.step - local) * sps / time;
      // The weight comes off it before it leaves, and the sand lets go slowly.
      const unload = Math.min(0.5, span - time);
      state.press *= 1 - glide((u * time + unload) / (unload + 0.3 * time));
      if (u <= 0) continue;
      // Up out of its hole first, then forward, and straight down on the beat.
      state.x = from.x + (to.x - from.x) * glide((u - 0.06) / 0.86) - here;
      // It is heaved up slowly, hangs, and falls.
      state.lift = glide(u / 0.56) * (1 - Math.min(1, Math.max(0, u - 0.52) / 0.48) ** 2);
      state.swing = u;
    }
    return out;
  }

  /** The weight of recent footfalls: `visit(age in seconds, fall)`, newest first. */
  function recent(step, within, visit) {
    const laps = loop ? Math.floor(step / period) : 0;
    const local = step - laps * period;
    let lo = 0, hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (falls[mid].step <= local) lo = mid + 1;
      else hi = mid;
    }
    for (let n = 0; n < count; n++) {
      let i = lo - 1 - n, shift = 0;
      if (i < 0) {
        if (!loop) break;
        i += count;
        shift = period;
      }
      const age = (local + shift - falls[i].step) * sps;
      if (age > within || i < 0) break;
      visit(age, falls[i], i);
    }
  }

  /** The hull's speed in units per second, for dust and for the camera. */
  function pace(step) {
    return (travel(step + 0.5) - travel(step - 0.5)) / sps;
  }

  return { falls, plants, travel, pose, recent, pace, lap };
}
