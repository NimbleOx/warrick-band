// The flight plan. Every event is placed in bars from the song's sections,
// and the state of the flight is a function of position alone, so a seek
// lands at the right moment of the ascent with the right hardware attached.
//
//   countdown   to the first drop or big section
//   ignition    liftoff, the climb to the cloud deck, breaking through it
//   boosters    the three boosters fall away
//   fairing     the nose opens around the payload
//   final       the last big entrance: the core drops off, the upper stage
//               burns into orbit and the sun rises over the limb
//   orbit       the outro: the payload alone
//
// Breakdowns in between are coasts with the engines off.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const smoothstep = (x, a, b) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const QUIET = /^(intro|breakdown|bridge|outro|interlude|alone|coda|break|ebb|crevasse|lament|prologue|title|credits|tag|rain|heat|lamp|shards|tick|drums|percussion|drumBreak|dawn|lastcall|dub|deep)$/;
const BUILD = /^(build|pre|rising|gathering|approach|swell|hints|ignition|watch|muster|standoff)$/;
const PEAK = /^(drop\d*|chorus|peak|climax|main|hook|storm|clash|final|triumph|boss|drive|double|draw|gold|wave|thaw|march)$/;
export const energyOf = (type) => (QUIET.test(type) ? "quiet" : BUILD.test(type) ? "build" : PEAK.test(type) ? "peak" : "big");

export const ALTITUDE = { cloud: 6, boosters: 52, fairing: 118, final: 195, orbit: 420 }; // km
export const CLOUD_TOP = ALTITUDE.cloud;
const SPEED = { boosters: 1.5, fairing: 2.8, final: 4.4, orbit: 7.6 }; // km/s downrange

// Where the events fall. `bars` is the recorded length: the song's own, or
// the 64 bars of a repeating one.
export function schedule(info, bars) {
  const loop = !info.length;
  const sections = (info.sections ?? []).filter((s) => s.start < bars).map((s) => ({ ...s, energy: energyOf(s.type) }));
  const round = (bar) => Math.round(bar);
  let ignite, final, outro;
  const coasts = [];

  if (sections.length > 1) {
    const late = sections.filter((s) => s.start >= 4);
    const drop = late.find((s) => s.energy === "peak" && s.start <= bars * 0.25)
      ?? late.find((s) => s.energy === "peak" || s.energy === "big");
    ignite = drop && drop.start <= bars * 0.4 ? drop.start : round(bars * 0.12);
    const last = sections.at(-1);
    const entrance = sections.findLast((s) =>
      (s.energy === "peak" || s.energy === "big") && s.start >= ignite + 12 && s.start <= bars * 0.87);
    final = entrance ? entrance.start : round(ignite + (bars - ignite) * 0.6);
    outro = last.energy === "quiet" && last.start >= final + 4 ? last.start : round(final + (bars - final) * 0.72);
    // A build that follows a breakdown is still waiting for the relight.
    let waiting = false;
    for (let i = 0; i < sections.length; i++) {
      const { start, energy } = sections[i];
      const end = sections[i + 1]?.start ?? bars;
      waiting = energy === "quiet" || (waiting && energy === "build");
      if (!waiting || start <= ignite || start >= final) continue;
      if (coasts.length && coasts.at(-1)[1] === start) coasts.at(-1)[1] = Math.min(end, final);
      else coasts.push([start, Math.min(end, final)]);
    }
  } else {
    ignite = Math.max(4, round(bars * 0.125));
    final = round(bars * (loop ? 0.69 : 0.66));
    outro = round(bars * 0.875);
    coasts.push([round(bars * 0.61), final]);
  }

  // Three events between liftoff and the final burn. Each takes the nearest
  // section boundary, or its own share of the climb where there is none.
  const span = final - ignite;
  const edges = sections.filter((s) => s.energy !== "build").map((s) => s.start)
    .filter((bar) => bar >= ignite + 3 && bar <= final - 3);
  const events = [];
  for (const share of [0.16, 0.45, 0.76]) {
    const ideal = ignite + span * share;
    const after = (events.at(-1) ?? ignite) + 3;
    const free = edges.filter((bar) => bar >= after && Math.abs(bar - ideal) <= span * 0.16);
    const nearest = free.sort((a, b) => Math.abs(a - ideal) - Math.abs(b - ideal))[0];
    events.push(nearest ?? Math.max(after, round(ideal)));
  }
  const [cloud, boosters, fairing] = events;
  const core = final - Math.min(1.5, span * 0.08);
  return { bars, loop, ignite, cloud, boosters, fairing, core, final, outro, deploy: outro + 1, coasts };
}

// Monotone cubic through the anchors (Fritsch–Carlson), with the slope
// given at the first and flat at the last.
function monotone(xs, ys, slope0) {
  const n = xs.length;
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = slope0;
  m[n - 1] = 0;
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) {
      m[i] = m[i + 1] = 0;
      continue;
    }
    const a = m[i] / d[i], b = m[i + 1] / d[i];
    const s = a * a + b * b;
    if (s > 9) {
      m[i] = (3 * a * d[i]) / Math.sqrt(s);
      m[i + 1] = (3 * b * d[i]) / Math.sqrt(s);
    }
  }
  return (x) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i]
      + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
}

/** The flight for a song: `plan.at(bar)` is its state at that position. */
export function createFlight(info, bars = info.length ?? 64) {
  const plan = schedule(info, bars);
  const { loop, ignite, cloud, boosters, fairing, core, final, outro, deploy, coasts } = plan;
  const spb = 240 / info.bpm; // seconds per bar

  // A heavy vehicle leaves slowly: the height grows with the square of the
  // time at first, then faster, to reach the cloud deck on its bar.
  const climb = (cloud - ignite) * spb;
  const square = clamp((1.5 * climb * climb) / (ALTITUDE.cloud * 1000), 0.04, 1);
  const first = (bar) => {
    const u = (bar - ignite) / (cloud - ignite);
    return ALTITUDE.cloud * (square * u * u + (1 - square) * u ** 4);
  };
  const slope = (ALTITUDE.cloud * (2 * square + 4 * (1 - square))) / (cloud - ignite);
  const rest = monotone(
    [cloud, boosters, fairing, final, outro],
    [ALTITUDE.cloud, ALTITUDE.boosters, ALTITUDE.fairing, ALTITUDE.final, ALTITUDE.orbit], slope);
  const altitude = (bar) => (bar <= ignite ? 0 : bar < cloud ? first(bar) : rest(bar));

  // Distance over the ground, integrated once per quarter bar.
  // Below the clouds the ground slips by only as fast as the lean allows, so
  // the exhaust stands in line with the vehicle that left it.
  const leanAt = (alt) => (Math.PI / 2) * (1 - Math.exp(-alt / 70)) ** 0.8 * smoothstep(alt, 0.25, 4);
  const sliding = (bar) => Math.tan(leanAt(altitude(bar))) * Math.max(0, altitude(bar + 0.02) - altitude(bar - 0.02)) / (0.04 * spb);
  const atDeck = sliding(cloud - 0.05);
  const speed = (bar) => {
    if (bar > ignite && bar < cloud) return sliding(bar);
    const keys = [[ignite, 0], [cloud, atDeck], [boosters, SPEED.boosters], [fairing, SPEED.fairing],
      [final, SPEED.final], [outro, SPEED.orbit]];
    if (bar <= ignite) return 0;
    if (bar >= outro) return SPEED.orbit;
    const i = keys.findLastIndex(([at]) => at <= bar);
    const [a, va] = keys[i], [b, vb] = keys[i + 1];
    return va + (vb - va) * smoothstep(bar, a, b);
  };
  const range = new Float32Array(bars * 4 + 2);
  for (let i = 1; i < range.length; i++) range[i] = range[i - 1] + speed((i - 0.5) / 4) * spb / 4;
  const downrange = (bar) => {
    const t = clamp(bar * 4, 0, range.length - 1.001), i = Math.floor(t);
    return range[i] + (range[i + 1] - range[i]) * (t - i);
  };

  // Seconds of burn, less a short spool up and shut down at each end.
  function burning(bar, from, to) {
    let on = smoothstep((bar - from) * spb, 0, 0.45) * (1 - smoothstep((bar - to) * spb, -0.5, 0));
    for (const [a, b] of coasts) {
      if (b <= from || a >= to) continue;
      on *= 1 - smoothstep((bar - a) * spb, 0, 0.6) * (1 - smoothstep((bar - b) * spb, 0, 0.45));
    }
    return on;
  }

  function at(bar) {
    bar = loop ? bar - Math.floor(bar / bars) * bars : clamp(bar, 0, bars);
    const alt = altitude(bar);
    const since = (event) => (bar - event) * spb;
    // Straight up off the pad, then over towards the horizon.
    const lean = (1 - Math.exp(-alt / 70)) ** 0.8 * smoothstep(alt, 0.25, 4);
    const pitch = (Math.PI / 2) * (lean + (1 - lean) * smoothstep(bar, final, outro));
    const stage = bar < boosters ? 0 : bar < core ? 1 : bar < deploy ? 2 : 3;
    // Degrees between the sun and the limb. Dawn is timed to the last burn.
    const sun = bar < final
      ? -8.5 + 7.1 * smoothstep(bar, ignite, final)
      : -1.4 + 7.4 * smoothstep(bar, final - 0.5, final + Math.max(8, (outro - final) * 0.8)) + 3 * smoothstep(bar, outro, bars);
    return {
      bar, alt, stage, pitch, sun,
      down: downrange(bar),
      speed: speed(bar),
      // Vertical speed in m/s, for the first seconds off the pad.
      rise: (altitude(bar + 0.01) - altitude(bar - 0.01)) * 1000 / (0.02 * spb),
      thrust: {
        boosters: burning(bar, ignite, boosters - 0.5),
        core: burning(bar, ignite, core - 0.5),
        upper: burning(bar, final, outro),
      },
      coast: bar > ignite && bar < outro && coasts.some(([a, b]) => bar >= a && bar < b),
      arms: smoothstep(bar, ignite - Math.min(6, ignite * 0.5), ignite - 0.75),
      since: {
        ignite: since(ignite), cloud: since(cloud), boosters: since(boosters), fairing: since(fairing),
        core: since(core), final: since(final), outro: since(outro), deploy: since(deploy),
      },
      // A repeating song dips to black over the seam and reopens on the pad.
      fade: loop ? Math.max(smoothstep(bar, bars - 1.5, bars - 0.15), 1 - smoothstep(bar, 0, 0.6)) : 0,
    };
  }

  /** The bar at which the vehicle passed a height in km (for the exhaust it left there). */
  function passed(km) {
    let lo = ignite, hi = outro;
    for (let i = 0; i < 26; i++) {
      const mid = (lo + hi) / 2;
      if (altitude(mid) < km) lo = mid;
      else hi = mid;
    }
    return hi;
  }

  return { ...plan, spb, at, altitude, downrange, passed };
}
