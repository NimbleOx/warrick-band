// Where the cracks run. A crack is a branching path across the face that
// starts at a blow and is the same every time the song is played, so the
// scars a seek finds are the scars playing up to it would have left.
import { SHELF, clamp, crest, dice, faceZ, tau } from "./shape.js";

/**
 * A branching path from (x, y) as segments [ax, ay, bx, by, from, to, width],
 * where `from` and `to` are the distance light has run to reach each end.
 */
export function crackPath(seed, x, y, reach, { branches = 2, step = 2.2, wander = 0.55 } = {}) {
  const rng = dice(seed);
  const segments = [];
  function run(x, y, angle, length, from, width, depth) {
    let gone = 0;
    while (gone < length) {
      const stride = step * (0.5 + rng());
      angle += (rng() - 0.5) * 2 * wander;
      const nx = x + Math.cos(angle) * stride, ny = y + Math.sin(angle) * stride * 1.25;
      if (ny < 0.8 || ny > crest(nx) - 1.2) break;
      const taper = width * (1 - 0.75 * gone / length);
      segments.push([x, y, nx, ny, from + gone, from + gone + stride, taper]);
      gone += stride;
      x = nx;
      y = ny;
      if (depth < branches && rng() < 0.3) {
        const fork = angle + (rng() < 0.5 ? -1 : 1) * (0.45 + 0.7 * rng());
        run(x, y, fork, (length - gone) * (0.35 + 0.4 * rng()), from + gone, taper * 0.7, depth + 1);
      }
    }
  }
  // Ice splits along its grain: mostly up and down the wall.
  const main = tau / 4 + (rng() - 0.5) * 1.5;
  run(x, y, main, reach * (0.55 + 0.45 * rng()), 0, 1, 0);
  run(x, y, main + tau / 2 + (rng() - 0.5) * 0.8, reach * (0.3 + 0.5 * rng()), 0, 1, 0);
  return segments;
}

/**
 * Put a blow on the wall. `across` is the track's own stretch of the picture
 * (-1 to 1 around where the camera is looking) and `rise` its height on the
 * wall, 0 to 1.
 */
export function strike(seed, focus, across, rise, scatter = 0.2) {
  const rng = dice(seed);
  rng();
  const x = clamp(focus.x + (across + (rng() - 0.5) * 2 * scatter) * focus.half, -SHELF.half * 0.8, SHELF.half * 0.8);
  const y = clamp(rise + (rng() - 0.5) * 0.36, 0.08, 0.92) * (crest(x) - 3) + 1.5;
  return { x, y };
}

/**
 * The surface a crack lies on at `step`: a slab still hanging there, or the
 * wall. Gives the depth to draw at and the step at which that surface falls
 * away (Infinity for the wall). null where there is only air: the open bay.
 */
export function surfaceAt(x, y, step, slabs, opened) {
  for (const slab of slabs) {
    if (step >= slab.step) continue;
    if (Math.abs(x - slab.x) <= slab.w / 2 && y >= slab.y && y <= slab.y + slab.h) {
      return { z: slab.z + slab.d, until: slab.step };
    }
  }
  const inBay = Math.abs(x) < SHELF.bay + SHELF.wall * 0.4;
  if (inBay && step >= opened) return null;
  return { z: faceZ(x, y), until: Infinity };
}
