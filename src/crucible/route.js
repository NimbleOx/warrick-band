// The camera's tour of the hall and the timing of the casting, both in bars,
// so a seek (even with Play off) goes straight to the matching shot.
//
// A camera pose is [bearing, range, height, target x, y, z, field of view].
// Bearing and range are measured around the bell on an oval that fits the
// nave, so any blend of two poses stays between the moat and the terraces.

const { sin, cos, abs, sqrt, min, max, PI } = Math;
const unit = (x) => max(0, min(1, x));
const smooth = (x, a = 0, b = 1) => (x = unit((x - a) / (b - a))) * x * (3 - 2 * x);

const CLIMAX = /^(drop\d*|chorus|peak|storm|final|climax|triumph)$/;
const OPEN = /^(intro|title|prologue)$/;
const CLOSE = /^(outro|coda|credits|tag|lastcall)$/;
const RISE = /^(build|pre|rising|gathering|approach|swell|muster|dawn)$/;
const QUIET = /^(breakdown|bridge|break|interlude|verse|alone|lament|half|halfTime|deep|ebb|thaw|watch|lamp|hints|standoff)$/;

const SHOTS = {
  gate: () => [0, 1, 4.6, 0, 10.5, 0, 34],
  approach: (s) => [0.08 * s, 0.55, 3.2, 0, 10, 0, 42],
  wide: (s) => [0.26 * s, 0.42, 9, 0, 9, -4, 50],
  low: (s) => [0.22 * s, 0.2, 2.4, 0, 10.5, 0, 58],
  // From the ring round the moat, along one arm of the tiers.
  side: (s) => [1.15 * s, 1, 6, 22 * s, 8, -20, 64],
  // Craned up over the tiers, across the bell to the far side.
  crane: (s) => [1.3 * s, 0.9, 27, 0, 6, 0, 52],
  high: (s) => [0.3 * s, 0.3, 24, 0, 6, -3, 50],
  over: (s) => [0.12 * s, 0.05, 30, 0, 2, 0, 54],
  crack: (s) => [0.16 * s, 0.08, 3, 0, 9, 0, 62],
  reveal: () => [0, 0.36, 6.5, 0, 10.5, 0, 46],
  farewell: (s) => [-0.2 * s, 0.7, 12, 0, 9, 0, 36],
  end: () => [0, 0.97, 6.5, 0, 10.5, 0, 34],
};
const STILL = [0.24, 0.4, 8, 0, 9.5, -3, 50];
const BIG = ["low", "wide", "side", "crane"];
const CALM = ["over", "high", "crane"];

/**
 * Where a pose puts the lens: { x, y, z }. The camera has the open floor in
 * front of the bell, the ring between the moat and the first tier, and the
 * air above the machines. Range runs from the edge of the moat to the limit
 * of whichever of those the bearing and height allow.
 */
export function locate([bearing, range, height]) {
  const y = max(1.8, min(34, height));
  const turn = abs(Math.atan2(sin(bearing), cos(bearing)));
  const front = smooth(turn, 0.6, 0.3);
  const aloft = smooth(y, 19, 24);
  const near = 14.5;
  const far = 16.5 + 49.5 * front + 14 * (1 - front) * aloft;
  const reach = near + unit(range) * (far - near);
  return { x: reach * sin(bearing), y, z: reach * cos(bearing) };
}

// What each section is for the camera: "open", "rise", "big", "quiet" or
// "close". A song that names its sections without typing them is judged by
// how busy the recording is: `density(from, to)` is that stretch's share of
// the blows against its share of the bars.
function read(info, bars, density) {
  const sections = (info.sections ?? []).filter(({ start }) => start < bars);
  return sections.map(({ type, start }, i) => {
    const end = sections[i + 1]?.start ?? bars;
    let kind = "big";
    if (type) {
      kind = OPEN.test(type) ? "open" : CLOSE.test(type) ? "close" : RISE.test(type) ? "rise" : QUIET.test(type) ? "quiet" : "big";
    } else if (density) {
      const busy = density(start, end);
      kind = i === 0 && busy < 0.85 ? "open" : i === sections.length - 1 && i > 0 && busy < 0.9 ? "close" : busy < 0.62 ? "quiet" : "big";
    }
    return { start, end, kind, named: !!type && CLIMAX.test(type) };
  });
}

function climaxOf(sections, bars) {
  const within = sections.filter(({ start }) => start >= bars * 0.46 && start <= bars * 0.8);
  const big = within.findLast(({ named }) => named) ?? within.findLast(({ kind }) => kind === "big");
  return big ? big.start : Math.round(bars * 0.65);
}

// One key per phrase. A long section gets a fresh angle every eight bars.
function plan(sections, bars, peak, lift, loop) {
  const wanted = [];
  const want = (bar, name, fixed) => wanted.push({ bar, name, fixed });
  if (loop) {
    const k = bars / 64;
    want(0, "gate");
    want(7 * k, "approach", 1);
    want(14 * k, "low", 1);
    want(22 * k, "side", 1);
    want(30 * k, "crane", 1);
    want(37 * k, "over", -1);
    want(peak, "crack", -1);
    want(peak + lift, "reveal");
    want(53 * k, "farewell", 1);
  } else {
    let big = 0, calm = 0;
    want(0, "gate");
    for (const { start, end, kind } of sections) {
      for (let bar = start; bar <= end - 6 || bar === start; bar += 8) {
        if (bar === 0) continue;
        if (kind === "close" && bar > peak) {
          if (bar === start) want(bar, "farewell");
        } else if (kind === "open") want(bar, "approach");
        else if (kind === "rise") want(bar, bar === start ? "wide" : "high");
        else if (kind === "quiet") want(bar, CALM[calm++ % CALM.length]);
        else want(bar, BIG[big++ % BIG.length]);
      }
    }
    want(peak, "crack");
    want(peak + lift, "reveal");
    want(bars, "end");
  }
  wanted.sort((a, b) => a.bar - b.bar);
  const fixed = (name) => ["gate", "crack", "reveal", "end"].includes(name);
  // Leave the camera room to settle into the reveal and the last shot, and
  // to pull back from the bell once it is out.
  const kept = wanted.filter(({ bar, name }, i) => {
    if (fixed(name)) return true;
    if (bar >= peak - 3 && bar < peak + lift + 6) return false;
    const next = wanted.slice(i + 1).find((other) => fixed(other.name));
    return !(next && next.bar - bar < 4);
  });

  const keys = [];
  let side = 1, bearing = 0, last = 0;
  for (const { bar, name, fixed: given } of kept) {
    if (keys.length && bar - last < 0.5) continue;
    let pose;
    if (given != null) pose = SHOTS[name](given);
    else {
      // Stay on this side of the hall unless the camera has just come past the front.
      const options = [SHOTS[name](side), SHOTS[name](-side)];
      pose = abs(bearing) < 0.25 || abs(options[0][0] - bearing) <= abs(options[1][0] - bearing) + 0.3 ? options[0] : options[1];
      // Too far round the bell for the bars there are: carry on to the next key.
      if (!loop && keys.length && abs(pose[0] - bearing) > 0.34 * (bar - last)) continue;
    }
    // Between a shot from above the tiers and one from the floor in front,
    // swing round high over the ring rather than dropping through the machines.
    const before = keys.at(-1)?.pose;
    const perched = (p) => p[2] > 20 && abs(p[0]) > 0.5;
    const grounded = (p) => p[2] < 20 && abs(p[0]) < 0.5;
    if (before && bar - last >= 4 && ((perched(before) && grounded(pose)) || (grounded(before) && perched(pose)))) {
      keys.push({ bar: (last + bar) / 2, pose: [(before[0] + pose[0]) / 2, 0.25, 25, 0, 6, 0, 52], name: "swing" });
    }
    if (abs(pose[0]) > 0.25) side = Math.sign(pose[0]);
    else if (abs(bearing) > 0.25) side = -side;
    bearing = pose[0];
    last = bar;
    keys.push({ bar, pose, name });
  }
  return keys;
}

// A cubic through the keys with tangents from each one's neighbours, so the
// camera never stops between phrases. A loop wraps round onto its first key.
function travel(keys, bars, loop) {
  const n = keys.length;
  const at = (i) => {
    if (!loop) return keys[max(0, min(n - 1, i))];
    const lap = Math.floor(i / n);
    const k = keys[i - lap * n];
    return lap ? { bar: k.bar + lap * bars, pose: k.pose } : k;
  };
  return (bar) => {
    let i = keys.findLastIndex((k) => k.bar <= bar);
    if (i < 0) i = 0;
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2);
    const span = c.bar - b.bar;
    if (!(span > 0)) return b.pose.slice();
    const t = unit((bar - b.bar) / span);
    return b.pose.map((start, j) => {
      const end = c.pose[j];
      // One-sided at the ends of a song: ease out of the first key and into the last.
      const m0 = c.bar > a.bar && (loop || i > 0) ? (end - a.pose[j]) / (c.bar - a.bar) * span : 0;
      const m1 = d.bar > b.bar && (loop || i < n - 2) ? (d.pose[j] - start) / (d.bar - b.bar) * span : 0;
      return start + t * (m0 + t * (3 * (end - start) - 2 * m0 - m1 + t * (2 * (start - end) + m0 + m1)));
    });
  };
}

/**
 * direct(info, bars, density)(step, calm) →
 *   pose    the camera (see locate)
 *   strain  0 → 1 over the bar before the mould breaks
 *   reveal  0 → 1 as the staves are hauled clear
 *   flash   the burst of light on the break, fading over a bar
 *   heat    the bell's temperature once it is out, 1 → 0
 *   shut    a loop lowers the mould again before it comes round
 */
export function direct(info, bars, density) {
  const loop = !info.length;
  const sections = read(info, bars, density);
  const peak = loop ? Math.round(bars * 0.65) : climaxOf(sections, bars);
  const lift = max(2, min(4, Math.round((bars - peak) * 0.25)));
  const closing = sections.find(({ kind, start }) => kind === "close" && start > peak)?.start ?? peak + (bars - peak) * 0.62;
  const keys = plan(sections, bars, peak, lift, loop);
  const path = travel(keys, bars, loop);

  function at(step, calm = false) {
    const bar = loop ? (step / 16) % bars : max(0, min(bars, step / 16));
    const pose = calm ? STILL.slice() : path(bar);
    pose[1] = unit(pose[1]);
    const out = bar - peak;
    const shut = loop ? smooth(bar / bars, 0.9, 0.985) : 0;
    // White for a bar or two, a long glow through the last chorus, then the
    // outro lets it go dark.
    const settle = 0.56 + 0.2 * Math.exp(-out / max(1, 0.4 * (closing - peak)));
    const heat = out < 0 ? 1
      : (settle + (1 - settle) * Math.exp(-out / 1.6)) * (1 - 0.9 * smooth(bar, closing, bars) ** 0.8);
    return {
      bar, pose, shut,
      // The glow through the cracks builds over the last bar and dies as the staves lift.
      strain: out < 0 ? smooth(out, -1.5, 0) : (1 - unit(out / lift)) ** 2 * (1 - shut),
      reveal: smooth(out, 0, lift) * (1 - shut),
      flash: out < 0 ? 0 : Math.exp(-out / 0.8) * (1 - shut),
      heat,
    };
  }
  at.peak = peak;
  at.lift = lift;
  at.keys = keys;
  return at;
}
