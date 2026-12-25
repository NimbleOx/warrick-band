// The line is laid out from the song's sections: where the stations, tunnels
// and the viaduct fall, how the track curves and what the land does beside it.
// Everything is a function of the distance run, so a seek arrives in the right
// country. `f` is metres ahead of the starting signal on the map (world −z),
// `s` is metres along the rails.
import { METRES_PER_STEP, tau } from "./gear.js";

export const BAR = 16 * METRES_PER_STEP; // a bar is always the same length of track
const QUIET = /break|bridge|interlude|alone|ebb|lament|crevasse|deep|underground|quiet|lull|silt/i;
const BUILD = /build|^pre|ris|approach|gather|swell|ignition|muster|hints|tick|draw/i;
const BIG = /^(drop\d?|chorus|peak|storm|final|climax|triumph|boss|hook)$/i;
const OPEN = ["forest", "moor"];
const VIADUCT = 16; // bars: about 400 m
const TUNNEL = 16; // the longest a breakdown stays underground

// What the country does in each kind of place: how far the land lies above
// or below the rails, how rough it is, how wooded, and whether water stands.
export const LAND = {
  station: { level: 0.2, relief: 0.1, trees: 0, water: 0 },
  forest: { level: 1.6, relief: 0.62, trees: 1, water: 0 },
  cutting: { level: 10, relief: 0.72, trees: 0.8, water: 0 },
  tunnel: { level: 34, relief: 1, trees: 0.6, water: 0 },
  viaduct: { level: -78, relief: 0.62, trees: 0.3, water: 0 },
  moor: { level: -3.4, relief: 0.3, trees: 0.07, water: 1 },
  plain: { level: -2.4, relief: 0.2, trees: 0.04, water: 0.55 },
};

/** The kind of country for every bar, and where the big moment falls. */
export function plan(info, bars) {
  const loop = !info.length;
  const marks = (info.sections ?? []).filter(({ start }) => start >= 0 && start < bars)
    .slice().sort((a, b) => a.start - b.start);
  if (!marks.length || marks[0].start > 0) marks.unshift({ type: "intro", start: 0 });
  const spans = marks.map(({ type = "" }, i) => ({ type, start: marks[i].start, end: marks[i + 1]?.start ?? bars }));

  // The last big entrance with room to run on afterwards, as Leviathan's dive
  // picks it. A song without one peaks two thirds of the way through.
  const big = spans.findLast(({ type, start }) => BIG.test(type) && start >= bars * 0.46 && start <= bars * 0.8);
  const peak = big ? big.start : Math.min(bars - 8, Math.max(8, Math.round((bars * 0.65) / 4) * 4));
  const after = big ? big.end : spans.find(({ end }) => end > peak + 4)?.end ?? bars;
  const crossing = Math.max(Math.min(8, bars - peak), Math.min(VIADUCT, after - peak));

  const kinds = new Array(bars).fill("forest");
  let turn = 0;
  spans.forEach(({ type, start, end }, i) => {
    const last = i === spans.length - 1 && i > 0;
    if (i === 0) {
      // Pull out of the station, then the edge of town gives way to trees.
      const platform = Math.max(4, Math.min(8, end));
      kinds.fill("station", 0, Math.min(bars, platform));
      return;
    }
    if (last && !loop) return void kinds.fill("plain", start, end);
    if (QUIET.test(type)) {
      // Stay underground for most of a breakdown. One that leads straight
      // into the big moment keeps its tunnel for the end.
      const length = Math.min(TUNNEL, end - start);
      const from = end === peak ? end - length : start;
      kinds.fill("cutting", start, end);
      kinds.fill("tunnel", from, from + length);
      return;
    }
    if (BUILD.test(type)) return void kinds.fill("cutting", start, end);
    // Long sections change scenery every sixteen bars.
    for (let bar = start; bar < end; bar += 16) kinds.fill(OPEN[turn++ % OPEN.length], bar, Math.min(end, bar + 16));
  });
  // Burst from a short tunnel straight onto the viaduct.
  kinds.fill("moor", peak, after);
  kinds.fill("viaduct", peak, peak + crossing);
  kinds.fill("tunnel", Math.max(4, peak - 4), peak);
  kinds.fill("station", 0, 4);
  // A loop runs back into the station it left.
  if (loop) kinds.fill("station", bars - 4, bars);

  const zones = [];
  kinds.forEach((kind, bar) => {
    if (zones.at(-1)?.kind === kind) zones.at(-1).end = bar + 1;
    else zones.push({ kind, start: bar, end: bar + 1 });
  });
  return { bars, loop, zones, kinds, peak, crossing };
}

// Blend across a boundary. A gorge keeps its cliffs close to the portal
// and the far abutment: everywhere else the land changes gently.
function ramp(before, after) {
  if (after === "viaduct") return [4, 58];
  if (before === "viaduct") return [-58, -4];
  return [-36, 36];
}
const smooth = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
const FIELDS = ["level", "relief", "trees", "water"];
const WAVES = [
  [0.0061, 0.0043, 1.3, 1], [-0.0113, 0.0087, 4.1, 0.6], [0.021, 0.019, 0.7, 0.33],
  [0.043, -0.037, 2.9, 0.17], [0.083, 0.071, 5.3, 0.09],
];
export const HILLS = WAVES.flat();
const HILL_SUM = WAVES.reduce((sum, wave) => sum + wave[3], 0);

export function createRoute(info, bars = info.length ?? 64) {
  const map = plan(info, bars);
  const length = bars * BAR;
  // One broad curve with the viaduct on its tightest part, bending to the
  // right so a camera inside the curve looks across it towards the moon. A
  // smaller wander goes on top. On a loop both close exactly after one lap.
  const mid = (map.peak + map.crossing / 2) * BAR * 0.985;
  const curve = { a1: 84, k1: tau / 1760, p1: 0, a2: 9, k2: tau / 610, p2: 1.9 };
  const x = (f) => curve.a1 * Math.sin(curve.k1 * f + curve.p1) + curve.a2 * Math.sin(curve.k2 * f + curve.p2);
  const slope = (f) => curve.a1 * curve.k1 * Math.cos(curve.k1 * f + curve.p1) + curve.a2 * curve.k2 * Math.cos(curve.k2 * f + curve.p2);
  let around = length;
  if (map.loop) {
    // The lap on the map is a little shorter than the rails laid round it.
    // Fit both waves to it a whole number of times, and settle on the
    // lap whose rails come out at the song's length.
    for (let pass = 0; pass < 16; pass++) {
      curve.k1 = (tau * Math.max(1, Math.round(length / 1760))) / around;
      curve.k2 = (tau * Math.max(1, Math.round(length / 610))) / around;
      curve.p1 = -tau / 4 - curve.k1 * mid;
      let rails = 0;
      for (let i = 0; i < 4000; i++) rails += Math.hypot(1, slope(((i + 0.5) / 4000) * around)) / 4000;
      around = length / rails;
    }
  }
  curve.p1 = -tau / 4 - curve.k1 * mid;

  // Distance along the rails against distance on the map, every two metres.
  const GRID = 2, lead = 600;
  const count = Math.ceil((length * 1.04 + 2 * lead + 2600) / GRID);
  const rails = new Float64Array(count + 1);
  for (let i = 0; i < count; i++) {
    const m = slope(-lead + (i + 0.5) * GRID);
    rails[i + 1] = rails[i] + GRID * Math.sqrt(1 + m * m);
  }
  const zero = rails[lead / GRID];
  function arc(f) {
    const at = Math.max(0, Math.min(count - 1e-6, (f + lead) / GRID));
    const i = Math.floor(at);
    return rails[i] + (rails[i + 1] - rails[i]) * (at - i) - zero;
  }
  function along(s) {
    let lo = 0, hi = count;
    const target = s + zero;
    while (hi - lo > 1) {
      const middle = (lo + hi) >> 1;
      if (rails[middle] <= target) lo = middle;
      else hi = middle;
    }
    return -lead + GRID * (lo + (target - rails[lo]) / (rails[lo + 1] - rails[lo]));
  }

  const zones = map.zones.map((zone) => ({ ...zone, from: along(zone.start * BAR), to: along(zone.end * BAR) }));
  const lap = map.loop ? around : along(length);
  const spans = (kind) => zones.filter((zone) => zone.kind === kind).map(({ from, to }) => [from, to]);
  const tunnels = spans("tunnel");
  const viaduct = spans("viaduct")[0];
  const stations = map.loop ? [[zones.at(-1).from - lap, zones[0].to]] : [[-90, zones[0].to]];

  // The four fields of LAND at a place on the map.
  function land(f) {
    if (map.loop) f -= Math.floor(f / lap) * lap;
    let i = zones.findIndex((zone) => f < zone.to);
    if (i < 0) i = zones.length - 1;
    const here = zones[i];
    const prev = zones[i - 1] ?? (map.loop ? zones.at(-1) : null);
    const next = zones[i + 1] ?? (map.loop ? zones[0] : null);
    let a = LAND[here.kind], b = a, mix = 0;
    if (prev && prev.kind !== here.kind) {
      const [from, to] = ramp(prev.kind, here.kind);
      if (f - here.from < to) [a, b, mix] = [LAND[prev.kind], LAND[here.kind], smooth((f - here.from - from) / (to - from))];
    }
    if (next && next.kind !== here.kind) {
      const [from, to] = ramp(here.kind, next.kind);
      if (f - here.to > from) [a, b, mix] = [LAND[here.kind], LAND[next.kind], smooth((f - here.to - from) / (to - from))];
    }
    return FIELDS.map((field) => a[field] + (b[field] - a[field]) * mix);
  }

  // Bake the fields for the land's shaders. JavaScript reads the same table
  // with the same interpolation, so a camera never ends up underground.
  const profile = { from: -2200, span: lap + 4400, width: 2048 };
  profile.data = new Float32Array(profile.width * 4);
  for (let i = 0; i < profile.width; i++) {
    profile.data.set(land(profile.from + ((i + 0.5) / profile.width) * profile.span), i * 4);
  }
  function fields(f) {
    const at = Math.max(0, Math.min(profile.width - 1, ((f - profile.from) / profile.span) * profile.width - 0.5));
    const i = Math.min(profile.width - 2, Math.floor(at)), t = at - i;
    return FIELDS.map((_, c) => profile.data[i * 4 + c] * (1 - t) + profile.data[i * 4 + 4 + c] * t);
  }
  const inside = (ranges, f, edge) => ranges.reduce((most, [from, to]) =>
    Math.max(most, smooth((f - from) / edge) * smooth((to - f) / edge)), 0);

  /** Height of the land above the rails. Mirrored by `landHeight` in air.js. */
  function height(wx, wz) {
    const f = -wz, u = wx - x(f);
    const [level, relief, , water] = fields(f);
    let hills = 0;
    for (const [kx, kz, phase, amp] of WAVES) hills += amp * Math.sin(kx * wx + kz * wz + phase);
    const away = Math.abs(u);
    let far = level + relief * (14 * hills / HILL_SUM + 24 * smooth((away - 40) / 560));
    // A lake lies to the right of the line across the moor.
    far -= water * 6.5 * smooth((u - 14) / 46) * (1 - smooth((u - 330) / 260));
    const shoulder = 3.6, toe = shoulder + 3 + 0.5 * Math.abs(level);
    let h = -0.62 + (far + 0.62) * smooth((away - shoulder) / (toe - shoulder));
    if (viaduct) h += (far - h) * inside([viaduct], f, 10);
    const cover = inside(tunnels, f, 3);
    return h + (Math.max(far, 11) - h) * cover;
  }

  /** A point beside the line: `side` metres to the right of travel, `up` above the rails. */
  function place(s, side = 0, up = 0) {
    const f = along(s), m = slope(f), n = Math.sqrt(1 + m * m);
    return { x: x(f) + side / n, y: up, z: -f + (side * m) / n, heading: Math.atan(m), f };
  }
  const kindAt = (bar) => map.kinds[Math.max(0, Math.min(bars - 1, Math.floor(map.loop ? ((bar % bars) + bars) % bars : bar)))];
  const inTunnel = (f) => tunnels.some(([from, to]) => f > from && f < to);

  return { ...map, length, lap, curve, x, slope, arc, along, zones, tunnels, viaduct, stations,
    land: fields, profile, height, place, kindAt, inTunnel };
}
