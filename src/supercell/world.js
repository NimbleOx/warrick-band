// The storm's large shapes, in kilometres with the cloud deck near y = 0.
// The same function runs in the cloud shader and here, where the flight
// uses it to find the cloud a lightning fork or a buried flash belongs to.
export const SUN = unit([-1, 0.085, 0.2]);

export function unit([x, y, z]) {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

export const clamp = (x, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));
// Unlike GLSL's smoothstep this also takes a falling edge (a > b).
export function ss(a, b, x) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}
export const mix = (a, b, t) => a + (b - a) * t;

function gap(angle, at) {
  let d = (angle - at + Math.PI) % (2 * Math.PI);
  if (d < 0) d += 2 * Math.PI;
  return ss(0.5, 0.22, Math.abs(d - Math.PI));
}

// Cumulus turrets standing out of the deck around the storm: x, z, radius, top.
const TURRETS = [[-7, 21, 2.1, 5.2], [8.5, 24, 1.6, 3.4], [19, 7, 2.4, 6.3], [24, -10, 2, 4.6], [-17, -6, 2.6, 7]];

/** Cloud cover between 0 and 1 before the billows are carved out of it. */
export function macro(x, y, z) {
  const r = Math.hypot(x, z);
  const a = Math.atan2(z, Math.abs(x) < 1e-5 ? 1e-5 : x);
  const top = 0.3 + 0.34 * Math.sin(0.31 * x + 1) * Math.sin(0.27 * z) + 0.2 * Math.sin(0.83 * x - 0.5 * z);
  let cover = ss(0.7, -0.5, y - top);
  if (y < 7.8 && r > 12) {
    for (const [tx, tz, radius, height] of TURRETS) {
      const d = Math.hypot(x - tx, z - tz) + 0.35 * Math.sin(y * 1.7 + tx);
      cover = Math.max(cover, ss(radius + 0.8, radius - 0.9, d + 0.12 * y) * ss(height + 0.7, height - 0.9, y));
    }
  }
  // The tower flares into the deck and is hollow: the eye is open to the sky.
  const R = 5 + 1.8 * Math.exp(-Math.max(y, 0) * 0.7) + 0.55 * Math.sin(3 * a + 0.45 * y) + 0.3 * Math.sin(7 * a - 0.8 * y + 2);
  const tower = ss(R + 1, R - 1, r) * ss(11.4, 10.2, y);
  const edge = 15 + 2.2 * Math.sin(2 * a + 0.7) + 1.1 * Math.sin(5 * a + 2);
  const half = 1.15 * (1 - r / 23);
  const anvil = ss(edge + 3, edge - 3, r) * ss(half + 0.5, half - 0.4, Math.abs(y - 10));
  const dome = ss(4.6, 2, r) * ss(12.9, 11, y);
  const eye = 2.2 + 0.07 * y;
  const core = Math.max(tower, anvil, dome) * mix(1, ss(eye - 0.5, eye + 0.5, r), ss(0.9, 2, y));
  // A broken ring of feeder cloud leaves a canyon around the tower. Two
  // breaches let the ship in from the south and the low sun in from the west.
  const crest = 6.4 + 1.1 * Math.sin(3 * a + 1);
  const open = Math.max(gap(a, 1.5708), gap(a, 2.95));
  const ring = ss(1.9, 0.8, Math.abs(r - 10.8 - 0.5 * Math.sin(4 * a + 1.7))) * ss(crest + 0.8, crest - 0.8, y) * (1 - open);
  return Math.max(cover, core, ring);
}

export const MACRO = /* glsl */`
  float ss(float a, float b, float x) {
    float t = clamp((x - a) / (b - a), 0., 1.);
    return t * t * (3. - 2. * t);
  }
  float gap(float angle, float at) {
    float d = mod(angle - at + 3.14159265, 6.2831853);
    return ss(.5, .22, abs(d - 3.14159265));
  }
  const vec4 turrets[${TURRETS.length}] = vec4[](${TURRETS.map((t) => `vec4(${t.map((n) => n.toFixed(2)).join(",")})`).join(", ")});
  float macro(vec3 p) {
    float r = length(p.xz);
    float a = atan(p.z, abs(p.x) < 1e-5 ? 1e-5 : p.x);
    float top = .3 + .34 * sin(.31 * p.x + 1.) * sin(.27 * p.z) + .2 * sin(.83 * p.x - .5 * p.z);
    float cover = ss(.7, -.5, p.y - top);
    if (p.y < 7.8 && r > 12.) {
      for (int i = 0; i < ${TURRETS.length}; i++) {
        vec4 t = turrets[i];
        float d = length(p.xz - t.xy) + .35 * sin(p.y * 1.7 + t.x);
        cover = max(cover, ss(t.z + .8, t.z - .9, d + .12 * p.y) * ss(t.w + .7, t.w - .9, p.y));
      }
    }
    float R = 5. + 1.8 * exp(-max(p.y, 0.) * .7) + .55 * sin(3. * a + .45 * p.y) + .3 * sin(7. * a - .8 * p.y + 2.);
    float tower = ss(R + 1., R - 1., r) * ss(11.4, 10.2, p.y);
    float edge = 15. + 2.2 * sin(2. * a + .7) + 1.1 * sin(5. * a + 2.);
    float half_ = 1.15 * (1. - r / 23.);
    float anvil = ss(edge + 3., edge - 3., r) * ss(half_ + .5, half_ - .4, abs(p.y - 10.));
    float dome = ss(4.6, 2., r) * ss(12.9, 11., p.y);
    float eye = 2.2 + .07 * p.y;
    float core = max(tower, max(anvil, dome)) * mix(1., ss(eye - .5, eye + .5, r), ss(.9, 2., p.y));
    float crest = 6.4 + 1.1 * sin(3. * a + 1.);
    float open = max(gap(a, 1.5708), gap(a, 2.95));
    float ring = ss(1.9, .8, abs(r - 10.8 - .5 * sin(4. * a + 1.7))) * ss(crest + .8, crest - .8, p.y) * (1. - open);
    return max(cover, max(core, ring));
  }`;

/**
 * Walk a ray until it is inside cloud. Returns the point a little way in,
 * or null when the ray leaves for open sky.
 */
export function probe(from, dir, reach = 30, bury = 0.5) {
  for (let t = 0.3; t < reach; t += 0.2 + t * 0.02) {
    if (macro(from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t) > 0.55) {
      t += bury;
      return [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t];
    }
  }
  return null;
}
