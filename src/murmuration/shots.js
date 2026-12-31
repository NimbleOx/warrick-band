import { smooth } from "./evening.js";
import { sunDirection } from "./light.js";
import { WINDOW_AT } from "./ruin.js";
import { ROOST, place } from "./wheel.js";

// The camera. Each shot is a place to stand and how it moves while the shot
// lasts, something to look at, a lens, and what is in focus. Metres, degrees.
//   bite   how quickly things go soft away from the focus
//   blur   the softest they get, as a share of the picture's height
const mix = (a, b, t) => a + (b - a) * t;
const lerp = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const sub = (a, b) => a.map((v, i) => v - b[i]);
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const far = (a, b) => Math.hypot(...sub(a, b));

// The falcon's line, in seconds either side of the strike and in metres from
// the flock's core: along the light, across it, and up. It waits on, high
// above; stoops with its back to nothing and the setting sun in front of it;
// goes through the middle, and pulls out low over the water.
const HUNT = [
  [-9, -60, 150, 96], [-6.4, -170, 90, 118], [-4.6, -238, 24, 122], [-3.4, -226, 4, 112], [-2.2, -152, 2, 78], [-1.1, -74, 0, 38],
  [0, 0, 0, 0], [0.55, 36, -3, -17], [1.3, 92, -16, -27], [2.8, 190, -60, -8], [5, 310, -150, 34], [8, 430, -270, 90],
];
export function hunt(t) {
  const i = Math.max(1, Math.min(HUNT.length - 1, HUNT.findIndex((key) => key[0] > t) < 0 ? HUNT.length - 1 : HUNT.findIndex((key) => key[0] > t)));
  const a = HUNT[i - 1], b = HUNT[i], p0 = HUNT[Math.max(0, i - 2)], p3 = HUNT[Math.min(HUNT.length - 1, i + 1)];
  const span = b[0] - a[0], u = Math.max(0, Math.min(1, (t - a[0]) / span)), u2 = u * u, u3 = u2 * u;
  return [1, 2, 3].map((k) => {
    // Catmull-Rom through the keys, with tangents scaled for uneven timing.
    const m0 = (b[k] - p0[k]) / (b[0] - p0[0]) * span, m1 = (p3[k] - a[k]) / (p3[0] - a[0]) * span;
    return (2 * u3 - 3 * u2 + 1) * a[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * b[k] + (u3 - u2) * m1;
  });
}
/** Where the falcon is, `t` seconds from the strike, given the flock it hunts. */
export function falconAt(t, flock) {
  const [x, , z] = sunDirection(0), [along, over, up] = hunt(t);
  return [flock.core[0] + x * along - z * over, Math.max(5, flock.core[1] + up), flock.core[2] + z * along + x * over];
}

// Where the camera stands among the reeds: x, z, and how far round it
// nothing grows.
export const STANDS = [[-20, 44.5, 2.6], [7.5, 92, 4.5], [11.5, 88, 3.4], [8, 77, 5], [-26, 14, 2.5]];

const SHOTS = {
  // From the reeds by the jetty: the boat, the abbey with the sun behind it,
  // and the flock arriving over a great deal of sky.
  opening: (e, f) => ({
    eye: [9.4 - (e.loop || e.calm ? 0 : 3.2 * smooth(e.u)), 1.75 + 0.05 * Math.sin(e.drift), 95.5 - (e.loop || e.calm ? 0 : 6 * smooth(e.u))],
    look: [mix(-30, f.core[0], 0.1), 24, -100], fov: 48, focus: 170, bite: 2.6, blur: 0.012,
  }),
  // Deep in the reed bed, the plumes burning in the sun, then past them.
  reeds: (e, f) => {
    const rack = smooth(e.held, 1.8, 4.2);
    return {
      eye: [-20.5 + 1.6 * e.u, 1.75 + 0.3 * e.u, 45 - 1.4 * e.u],
      look: lerp([-50, 8, -30], [mix(-46, f.core[0], 0.3), 30, -110], 0.55 + 0.2 * e.u), fov: 40, focus: Math.exp(mix(Math.log(4.2), Math.log(150), rack)), bite: 3, blur: 0.017,
    };
  },
  // A hand's width above the water, gliding, with the sky doubled in it.
  low: (e, f) => ({
    eye: [mix(2, -6, e.u) + 3 * Math.sin(e.nth), 0.55, mix(52, 26, e.u)],
    look: [mix(-24, f.core[0], 0.52), mix(26, f.core[1], 0.22), -130], fov: 52, focus: 130, bite: 2.2, blur: 0.01,
  }),
  // In line with the great window and the sun, from as far back as it takes
  // to see one through the other.
  abbey: (e, f) => {
    const s = sunDirection(Math.max(1.2, e.sun)), back = Math.min(178, 10.2 / Math.max(0.05, s[1]));
    const eye = add(add(WINDOW_AT, s, -back), [1.6 * (0.5 - e.u) * 2.4, 0, 0]);
    eye[1] = Math.max(3.7, eye[1]);
    // Lean towards wherever the birds are, so that they share the frame.
    const over = Math.max(-1.1, Math.min(1, (f.core[0] - WINDOW_AT[0]) / 110));
    return { eye, look: add(WINDOW_AT, [4 + 24 * over, 12, 0]), fov: Math.min(42, 2 * Math.atan(36 / back) * 57.3), focus: back, bite: 6, blur: 0.012 };
  },
  // From inside the walls, up past the arcade to the birds.
  nave: (e, f) => ({
    eye: [-84.4 + 1.2 * e.u, 4.1 + 0.9 * e.u, -80.5 - 2.4 * e.u],
    look: [mix(-70, f.core[0], 0.35), mix(26, f.core[1], 0.4), mix(-120, f.core[2], 0.35)], fov: 66, focus: 60, bite: 1.6, blur: 0.009, ev: 1.35,
  }),
  // Further back and higher, for the loose flock of a breakdown.
  far: (e, f) => ({
    eye: [mix(-6, 12, e.u), mix(9, 12, e.u), 168],
    look: [mix(-30, f.core[0], 0.22), 38, -130], fov: 34, focus: 260, bite: 2.5, blur: 0.012,
  }),
  // Up over the creeks and round, the whole marsh laid out below.
  crane: (e, f) => {
    const a = mix(0.62, 0.3, smooth(e.u)) + (e.nth % 3) * 0.12, r = mix(238, 196, e.u);
    return {
      eye: [-20 + Math.sin(a) * r, mix(22, 54, smooth(e.u)), -110 + Math.cos(a) * r],
      look: [mix(-30, f.core[0], 0.4), mix(20, f.core[1], 0.42), mix(-130, f.core[2], 0.3)], fov: 42, focus: 220, bite: 2, blur: 0.008,
    };
  },
  // Flying alongside, the whole flock drawn against the sunset.
  beside: (e, f) => {
    const [sx, , sz] = sunDirection(0), swing = mix(-0.42, 0.3, smooth(e.u)) * (e.nth % 2 ? 1 : -1), back = mix(112, 92, e.u);
    const x = sx * Math.cos(swing) - sz * Math.sin(swing), z = sz * Math.cos(swing) + sx * Math.sin(swing);
    return {
      eye: [f.core[0] - x * back, Math.max(16, f.core[1] - 8 + 12 * e.u), f.core[2] - z * back],
      look: [f.core[0], f.core[1] - 7, f.core[2]], fov: 50, focus: back, bite: 2, blur: 0.009, roll: 0.05 * Math.sin(e.held * 0.35),
    };
  },
  // From the cottage's side of the water, across to the abbey.
  bank: (e, f) => ({
    eye: [mix(39, 33, e.u), 1.3 + 0.5 * e.u, mix(-101, -96, e.u)],
    look: [mix(-66, f.core[0], 0.42), mix(24, f.core[1], 0.42), mix(-112, f.core[2], 0.42)], fov: 60, focus: 110, bite: 2.2, blur: 0.012,
  }),
  // Riding in the cloud, just behind its core and under its near side.
  inside: (e, f) => {
    const sway = Math.sin(e.held * 0.5), back = mix(44, 26, smooth(e.u));
    return {
      eye: place(f, f.phase - back / f.radius, f.radius + 9 + 3 * sway, -9 + 2 * Math.cos(e.held * 0.37)),
      look: place(f, f.phase + 40 / f.radius, f.radius - 4, 13), fov: 64, focus: 9, bite: 1.9, blur: 0.011, roll: 0.09 * sway,
    };
  },
  // On the falcon's shoulder as it folds up and falls.
  chase: (e, f) => {
    const t = e.strike, at = falconAt(t, f), next = falconAt(t + 0.12, f), way = unit(sub(next, at));
    const side = unit(cross(way, [0, 1, 0])), up = cross(side, way);
    const back = mix(3.9, 2.5, smooth(e.u)), shake = 0.02 * (1 + 2 * e.u);
    return {
      eye: add(add(add(at, way, -back), up, 0.85 + shake * Math.sin(t * 37)), side, 0.55 + shake * Math.sin(t * 29 + 2)),
      look: add(at, way, 7), fov: mix(56, 74, smooth(e.u)), focus: back + 1.5, bite: 0.8, blur: 0.009, ev: 1.15, roll: 0.16 * Math.sin(t * 1.3),
    };
  },
  // The burst, from the water right underneath it.
  burst: (e, f) => ({
    eye: [f.core[0] * 0.3 - 20, 0.7, -60 - 5 * e.u],
    look: [f.core[0], mix(f.core[1] + 4, f.core[1] - 14, smooth(e.u)), f.core[2]], fov: 66, focus: 110, bite: 2, blur: 0.01,
  }),
  // Last light: the birds pour down between the abbey and the lantern.
  dusk: (e) => ({
    eye: [6.6 - 1.6 * e.u, 2 - 0.25 * e.u, 88 - 5 * smooth(e.u)],
    look: [mix(-16, -8, e.u), 24 - 9 * smooth(e.u), -80], fov: mix(48, 43, smooth(e.u)), focus: 150, bite: 2.6, blur: 0.013,
  }),
  // The lantern, the boat and the moon.
  night: (e) => ({
    eye: [8.6 - 1.4 * smooth(e.u), 1.5, 77.5 - 1.6 * smooth(e.u)],
    look: [-3.5, 4.4 + 2.2 * smooth(e.u), 20], fov: 44, focus: mix(15, 13, e.u), bite: 2.2, blur: 0.014,
  }),
};
export const SHOT_NAMES = Object.keys(SHOTS);

/** The camera for this moment of the evening. */
export function shoot(evening, flock) {
  const shot = { roll: 0, ...SHOTS[evening.shot](evening, flock) };
  shot.near = evening.shot === "inside" || evening.shot === "chase" || evening.shot === "burst";
  shot.toRoost = far(shot.eye, ROOST);
  return shot;
}
