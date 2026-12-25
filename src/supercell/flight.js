import { clamp, mix, ss } from "./world.js";

// The flight is charted in bars from the song's sections, so a seek (even
// with Play off) lands on the right leg and the right shot. Every leg is one
// of five places in the storm. The ship changes place inside cloud: a veil
// closes over the picture before the boundary and opens on the next place.
const PLACES = [
  ["approach", /^(intro|prologue|prelude|opening|title|gathering|hints|approach|muster|dawn|lamp)/i],
  ["drift", /^(outro|coda|credits|tag|lastcall|ending|epilogue|mended)/i],
  ["eye", /^(breakdown|bridge|break$|interlude|alone|ebb|lament|lull|half|dub|deep|crevasse|standoff|watch|thaw|underground)/i],
];
const BUILD = /^(build|pre|rising|swell|riser)/i;
const BIG = /^(drop|chorus|peak|storm|final|climax|triumph|hook|boss|victory|clash|heat|ignition|drive|double|speed)/i;

export const placeOf = (type = "") => PLACES.find(([, words]) => words.test(type))?.[0] ?? "climb";

function fury({ type, place, big }, u) {
  if (place === "approach") return mix(0.18, 0.4, u);
  if (place === "eye") return 0.08;
  if (place === "drift") return mix(0.3, 0.12, u);
  if (place === "above") return 0.62;
  if (big) return 1;
  return BUILD.test(type) ? mix(0.5, 0.95, u) : 0.64;
}

/**
 * Returns (step, calm) → where the ship is in the flight:
 *   place   approach | climb | eye | above | drift
 *   bar     bars into this leg, span its length and u the fraction flown
 *   veil    0 in clear air, 1 at the moment the place changes
 *   climb   0–1, how far up the storm the climbing legs have brought us
 *   fury    0–1, how hard the weather is working
 *   rising  0–1 over the last bars before the ship breaks out on top
 */
export function chart(info, bars = info.length ?? 64) {
  const loop = !info.length;
  const marks = (info.sections ?? [])
    .filter(({ start }) => start < bars)
    .map(({ type = "", start }) => ({ type, start }))
    .sort((a, b) => a.start - b.start);
  if (!marks.length || marks[0].start > 0) marks.unshift({ type: "", start: 0 });
  // A big entrance is named as one, or is whatever a build lets go into.
  const sections = marks.map((mark, i) => ({
    ...mark, end: marks[i + 1]?.start ?? bars, place: placeOf(mark.type),
    big: placeOf(mark.type) === "climb" && (BIG.test(mark.type) || BUILD.test(marks[i - 1]?.type ?? "")) && !BUILD.test(mark.type),
  }));
  function cut(bar, edit) {
    const i = sections.findIndex((s) => s.start < bar && bar < s.end);
    if (i < 0) return;
    const whole = sections[i];
    const parts = [{ ...whole, end: bar }, { ...whole, start: bar }];
    edit(...parts);
    sections.splice(i, 1, ...parts);
  }

  // Break out above the anvil on the last big entrance that leaves time to
  // fly away afterwards, like the closest pass in Leviathan. Unmarked songs
  // break out at 65%.
  let breakout = sections.findLast((s) => s.big && s.start >= bars * 0.46 && s.start <= bars * 0.8)?.start;
  if (breakout == null) {
    breakout = Math.round(bars * 0.65);
    cut(breakout, (before, after) => { if (after.place === "climb") after.big = true; });
  }
  for (const s of sections) if (s.place === "climb" && s.start >= breakout) s.place = "above";

  // Always open on the storm wall and leave time to drift away from it.
  const first = sections[0];
  if (first.place !== "approach") {
    const lead = Math.min(4, (first.end - first.start) / 2);
    cut(lead, (before) => { before.place = "approach"; before.big = false; });
  }
  const last = sections.at(-1);
  if (last.place !== "drift") {
    const tail = Math.min(clamp(Math.round(bars * 0.07), 2, 8), (last.end - last.start) / 2);
    cut(bars - tail, (before, after) => { after.place = "drift"; after.big = false; });
  }

  const legs = [];
  let climbed = 0;
  for (const s of sections) {
    if (legs.at(-1)?.place === s.place) legs.at(-1).end = s.end;
    else legs.push({ place: s.place, start: s.start, end: s.end, climbed });
    if (s.place === "climb") climbed += s.end - s.start;
  }
  const total = Math.max(1, climbed);
  // A loop comes round to the storm wall a bar early, so its first bar is
  // already in clear air: the approach runs across the seam as one leg.
  const early = loop && legs.length > 2 ? Math.min(1, (legs.at(-1).end - legs.at(-1).start) / 2) : 0;
  if (early) {
    legs.at(-1).end -= early;
    legs[0].start = -early;
  }
  const count = legs.length;

  return function at(step, calm = false) {
    let bar = step / 16;
    bar = loop ? ((bar % bars) + bars) % bars : clamp(bar, 0, bars);
    const section = sections.findLast((s) => s.start <= bar) ?? sections[0];
    if (early && bar >= bars - early) bar -= bars;
    const i = Math.max(0, legs.findLastIndex((leg) => leg.start <= bar));
    const leg = legs[i];
    const span = leg.end - leg.start;
    const into = bar - leg.start;
    const next = legs[(i + 1) % count];
    const entered = count > 1 && (i > 0 || loop);
    const leaving = count > 1 && (i < count - 1 || loop);
    // Climb into the anvil for two bars, then punch out in half a bar.
    const out = Math.min(leg.place === "above" ? 0.5 : 1, span / 3);
    const lead = Math.min(next.place === "above" ? 2 : 1, span / 3);
    const opening = entered ? 1 - ss(0, out, into) : 0;
    const closing = leaving ? ss(leg.end - lead, leg.end, bar) : 0;
    return {
      place: leg.place,
      bar: calm ? 0 : into,
      span,
      u: calm ? 0.5 : into / span,
      veil: Math.max(opening, closing),
      climb: (leg.climbed + (leg.place === "climb" ? into : 0)) / total,
      fury: fury({ ...section, place: leg.place }, clamp((bar - section.start) / (section.end - section.start))),
      rising: leaving && next.place === "above" ? closing : 0,
      emerged: leg.place === "above" ? (calm ? 1 : ss(0, 3, into)) : 0,
    };
  };
}

/** The ship's position (km), heading and nose-up pitch for a moment of the flight. */
export function route(f, seconds) {
  const { place, u } = f;
  if (place === "approach") {
    const z = mix(27.5, 15, ss(0, 1, u) * 0.6 + u * 0.4);
    return { pos: [0.7 + 1.1 * Math.sin(seconds * 0.05), 3.3 + 0.2 * Math.sin(seconds * 0.11), z], yaw: -Math.PI / 2, pitch: 0.03 };
  }
  if (place === "drift") {
    // Out past the edge of the anvil and down, until the whole storm is in view astern.
    return { pos: [mix(21, 40, u), mix(11.7, 8.2, u), -3 + 0.8 * Math.sin(seconds * 0.04)], yaw: 0, pitch: -0.03 };
  }
  // Everywhere else the ship circles the storm's axis.
  const [radius, angle, y, pitch] = {
    climb: [7.7, 0.95 + seconds * 0.015, mix(1.9, 7.2, f.climb) + 1.3 * f.rising, 0.1 + 0.22 * f.rising],
    eye: [0.75, seconds * 0.05, 4.4 + 1.4 * u, 0.04],
    above: [7, 2.3 + seconds * 0.013, mix(11.05, 12.45, f.emerged), 0.3 * (1 - f.emerged)],
  }[place];
  return { pos: [radius * Math.cos(angle), y, radius * Math.sin(angle)], yaw: angle + Math.PI / 2, pitch };
}

// Camera marks around the ship, spaced in bars from the start of the leg.
// Angles are in degrees: az 0 looks along the ship from astern and turns to
// starboard, el raises the camera. Distances are kilometres; `ahead` and
// `up` move the point the camera looks at off the ship to frame the storm.
const SHOTS = {
  //            bar  az    el   dist  fov  ahead  up    roll
  approach: [16, [0, 16, -9, 0.92, 54, 0.5, 0.4, -2],
                 [6, 44, -3, 0.72, 48, 0.3, 0.27, 1.5],
                 [11, -24, 5, 1.2, 56, 0.6, 0.45, 2]],
  climb: [24, [0, 150, -24, 0.62, 60, -0.1, 0.24, 3],
              [6, 96, -7, 0.85, 50, 0.1, 0.2, -2],
              [12, 28, 11, 1.05, 56, 0.5, 0.08, -4],
              [18, 100, -16, 0.7, 54, 0.15, 0.22, 2]],
  eye: [16, [0, 158, -46, 0.78, 62, 0, 0.3, 0],
            [8, 64, -30, 1, 58, 0.1, 0.36, 3]],
  above: [26, [0, 164, 5, 0.8, 56, -0.2, 0.02, -3],
              [4, 116, 12, 1.1, 54, 0.1, -0.02, 0],
              [11, 26, 17, 1.3, 58, 0.8, -0.12, 3],
              [18, 72, 9, 0.95, 50, 0.3, 0.02, -1]],
  drift: [16, [0, 171, 5, 0.72, 44, -0.5, 0.2, 1],
              [9, 152, 9, 1.15, 40, -0.6, 0.22, -1.5]],
};

/** Interpolate the marks with a closed cubic so the move never stops dead. */
export function shot(place, bar) {
  const [period, ...keys] = SHOTS[place];
  const n = keys.length;
  bar = ((bar % period) + period) % period;
  const i = keys.findLastIndex((key) => key[0] <= bar);
  const key = (j) => keys[((j % n) + n) % n];
  const a = key(i - 1), b = key(i), c = key(i + 1), d = key(i + 2);
  const gapOf = (from, to) => (((to[0] - from[0]) % period) + period) % period || period;
  const length = gapOf(b, c);
  const t = (bar - b[0]) / length;
  const pose = [];
  for (let k = 1; k < b.length; k++) {
    // Tangents scaled by the neighbouring spans keep the speed continuous.
    const m0 = (c[k] - a[k]) / (gapOf(a, b) + length) * length;
    const m1 = (d[k] - b[k]) / (length + gapOf(c, d)) * length;
    pose.push(b[k] + t * (m0 + t * (3 * (c[k] - b[k]) - 2 * m0 - m1 + t * (2 * (b[k] - c[k]) + m0 + m1))));
  }
  const [az, el, dist, fov, ahead, up, roll] = pose;
  return { az, el, dist, fov, ahead, up, roll };
}
