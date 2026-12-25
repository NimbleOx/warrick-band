// Which blows bring ice down, where each slab hangs, and how it falls. A
// slab's pose is a function of the seconds since it let go, so a seek puts
// every slab where it should be: on the wall, in the air or gone.
import { SHELF, clamp, crest, dice, faceZ, ramp, smooth } from "./shape.js";

export const G = 9.8;

/**
 * The heaviest bass notes, spaced out, away from the great calving and the
 * still water at the end. `basses` and `kicks` are lists of events.
 */
export function heaviest(basses, kicks, { bars, sps, peak, outro = bars, sections = [] }) {
  const starts = new Set(sections.map((s) => s.start * 16));
  const candidates = [];
  for (const events of basses) {
    const pitches = events.map((e) => e.low ?? e.midi).filter((m) => m != null);
    const floor = Math.min(...pitches, 60);
    for (const e of events) {
      if (e.reverse) continue;
      const depth = 1 - clamp(((e.low ?? e.midi ?? floor) - floor) / 12);
      const held = clamp((e.end - e.start) * sps / 0.7);
      candidates.push({ step: e.start, weight: e.velocity * (0.55 + 0.45 * depth) * (0.5 + 0.5 * held) });
    }
  }
  // A song with no bass part still has a bass drum.
  if (!candidates.length) for (const events of kicks) for (const e of events) candidates.push({ step: e.start, weight: 0.6 * e.velocity });
  for (const c of candidates) {
    const beat = Math.round(c.step);
    if (starts.has(beat)) c.weight *= 1.6; // the first note of a section
    else if (beat % 16 === 0) c.weight *= 1.2;
    else if (beat % 4) c.weight *= 0.7;
  }
  const first = 4, last = Math.min(outro, bars - 4);
  const allowed = candidates.filter(({ step }) =>
    step >= first * 16 && step < last * 16 && Math.abs(step - peak * 16) >= 4 * 16);
  // Take the heaviest note in each stretch of the song, so ice comes down
  // all the way through rather than only in the loudest section.
  const limit = clamp(Math.round(bars / 11), 2, 14);
  const stretch = Math.max(6, (last - first) / limit) * 16;
  const picked = [];
  for (let from = first * 16; from < last * 16; from += stretch) {
    const best = allowed
      .filter(({ step }) => step >= from && step < from + stretch)
      .reduce((a, c) => (!a || c.weight > a.weight ? c : a), null);
    if (!best) continue;
    const before = picked.at(-1);
    if (before && best.step - before.step < 6 * 16) {
      if (best.weight > before.weight) picked[picked.length - 1] = best;
    } else picked.push(best);
  }
  return picked;
}

// A slab fills x ± w/2 and y to y + h. Its back is at z and its front at z + d.

/**
 * Hang a slab for each calving where the camera will be looking when it
 * goes, clear of the bay and of the slabs already hung.
 */
export function hang(calvings, focusAt, seed = 1) {
  const rng = dice(seed);
  const slabs = [];
  for (const { step, weight } of calvings) {
    const { x: fx, half } = focusAt(step);
    const w = 6 + 5 * rng();
    let best = null;
    // Look further along the wall only when the middle of the shot is taken.
    for (let tries = 0; tries < 36 && !best; tries++) {
      const x = fx + (rng() * 2 - 1) * Math.min(half * (0.4 + 0.04 * tries), 150);
      const blocked = Math.abs(x) < SHELF.bay + SHELF.wall + w / 2 + 1
        || slabs.some((s) => Math.abs(s.x - x) < (s.w + w) / 2 + 2);
      if (!blocked) best = { x };
    }
    if (!best) continue;
    const top = crest(best.x) - 1 - 6 * rng();
    const h = Math.min(top - 6, 13 + 16 * rng() + 8 * weight);
    const { x } = best;
    // Stand proud of the highest point of the wall behind.
    let z = -Infinity;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
      z = Math.max(z, faceZ(x + (i / 4 - 0.5) * w, top - h * j / 4));
    }
    slabs.push({ kind: "bass", step, x, w, y: top - h, h, z: z - 2.4, d: 4.2 + 2 * rng(), lean: rng() * 2 - 1, weight });
  }
  return slabs;
}

/** The blocks that seal the bay. They go in a cascade from the middle out. */
export function curtain(step, sps, seed = 7) {
  const rng = dice(seed);
  const slabs = [];
  const edge = SHELF.bay + SHELF.wall * 0.7;
  let x = -edge;
  const top = (at) => crest(at) - 0.5;
  while (x < edge - 0.5) {
    const w = Math.min(edge - x, 5.2 + 3.6 * rng());
    const cx = x + w / 2;
    const height = top(cx) + 2.5 * rng();
    const split = height * (0.36 + 0.24 * rng());
    const away = Math.abs(cx) / edge;
    // Upper blocks first, then the ones they stood on, in under two bars.
    const delay = (seconds) => seconds / sps;
    const common = { kind: "curtain", x: cx, w: w + 0.9, z: -9 + 1.6 * rng() - 2.2 * away, d: 11.5 + 3 * rng(), lean: rng() * 2 - 1, weight: 1 };
    slabs.push({ ...common, step: step + delay(0.1 + 1.5 * away + 0.3 * rng()), y: split, h: height - split });
    slabs.push({ ...common, step: step + delay(0.9 + 1.7 * away + 0.5 * rng()), y: -3, h: split + 3.2, z: common.z + 0.7 });
    x += w;
  }
  return slabs;
}

/** When a slab that let go at 0 meets the water, in seconds. */
export function splashAfter(slab) {
  return slab.y > 0.5 ? 0.25 + Math.sqrt(2 * slab.y / G) : 1.15;
}

/**
 * Where a slab is `age` seconds after it lets go: how far it has dropped
 * and drifted from the wall, how far it has tipped forward and twisted, and
 * whether it is still worth drawing.
 */
export function fall(slab, age) {
  if (age <= 0) return { drop: 0, out: 0, tip: 0, twist: 0, gone: false, held: true };
  const hit = splashAfter(slab);
  let drop, tip;
  if (slab.y > 0.5) {
    // It hesitates, then falls free. The water takes the speed out of it.
    const t = Math.max(0, Math.min(age, hit) - 0.25);
    drop = 0.5 * G * t * t + 0.4 * smooth(age / 0.25);
    if (age > hit) {
      const speed = G * (hit - 0.25), under = age - hit;
      drop += speed / 2.2 * (1 - Math.exp(-2.2 * under)) + 2.5 * under;
    }
    tip = 0.16 * Math.min(age, hit + 0.6) ** 2;
  } else {
    // A block standing in the water leans out and goes under.
    tip = Math.min(1.5, 0.78 * age * age);
    drop = (slab.h + 4) * ramp(age, 0.5, 3.4);
  }
  return {
    drop,
    out: 1.6 * age + 0.5 * age * age * (slab.y > 0.5 ? 0.3 : 1),
    tip,
    twist: 0.1 * slab.lean * age,
    gone: slab.y + slab.h - drop < -1.5 && age > hit + 0.4,
    held: false,
  };
}

/** The slabs that have fallen by `step`, newest first, for the rings on the water. */
export function ringsAt(slabs, step, sps, count = 6) {
  const rings = [];
  for (const slab of slabs) {
    const age = (step - slab.step) * sps - splashAfter(slab);
    if (age > 0 && age < 16) rings.push({ x: slab.x, z: slab.z + slab.d + 3, age, size: slab.w * slab.h / 150 });
  }
  return rings.sort((a, b) => a.age - b.age).slice(0, count);
}
