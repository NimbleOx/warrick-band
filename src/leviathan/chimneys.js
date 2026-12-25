import { clamp, dice, lerp, surfaces, tau, v } from "./geometry.js";

const { sin, cos, PI } = Math;

// Height along a vase, radius and light. Follow the wall up from the
// shared foot, roll over the flared lip and down into the dark throat.
const profile = [
  [0, 0.71, 0.034], [0.21, 0.55, 0.13], [0.34, 0.61, 0.18],
  [0.45, 0.67, 0.29], [0.56, 0.71, 0.33], [0.66, 0.68, 0.39],
  [0.74, 0.64, 0.35], [0.82, 0.65, 0.43], [0.88, 0.71, 0.59],
  [0.93, 0.84, 0.78], [0.965, 1, 1.17], [0.985, 1.02, 1.58],
  [1, 0.96, 2.65], [0.995, 0.83, 1.52], [0.975, 0.77, 0.19],
  [0.94, 0.66, 0.052], [0.87, 0.51, 0.03], [0.78, 0, 0.03],
];

// The crowns step down towards the viewer. The tallest trumpets behind
// them have a little space to either side to show the curve of the neck.
// x, y, z, radius, forward tilt, curvature, sides
const crowns = [
  [-0.046, 0.91, -0.08, 0.173, 0.62, 0.046, 20],
  [-0.348, 0.685, 0.053, 0.136, 0.71, -0.052, 16],
  [0.285, 0.754, 0.014, 0.151, 0.48, 0.036, 18],
  [0.409, 0.374, 0.165, 0.112, 0.76, -0.043, 14],
  [-0.207, 0.337, 0.257, 0.112, 0.87, 0.029, 14],
  [0.092, 0.52, 0.272, 0.129, 0.79, -0.055, 16],
];

export function chimneys() {
  const { sheet, geometry } = surfaces();
  const rng = dice(4351);
  for (const [x, y, z, radius, tilt, bend, sides] of crowns) {
    const phase = tau * rng();
    function wall(a, t, width, light) {
      const p = v(x * (0.4 + 0.6 * t) + bend * sin(PI * t), lerp(-0.2, y, t),
        z * (0.33 + 0.67 * t) - 0.14 * sin(PI * t));
      const lean = x * (0.5 + t);
      const axis = v(lean, 1, tilt * t * t).normalize();
      const right = v(1, -lean, 0).normalize();
      const front = right.clone().cross(axis);
      const ridge = sin(7 * a + 3 * t + phase);
      const warp = sin(3 * a + phase + t * 4);
      const r = radius * width * (1 + 0.043 * ridge + 0.064 * warp);
      p.addScaledVector(right, cos(a) * r).addScaledVector(front, -sin(a) * r);
      p.y += radius * (0.07 * warp + 0.048 * sin(a * 5 + phase)) * t ** 6;
      return [p, clamp(light * (1 + 0.24 * ridge + 0.12 * warp), 0.03, 3), t, t * t];
    }
    sheet(sides, profile.length - 1, (u, s) =>
      wall(u * tau, ...profile[Math.round(s * (profile.length - 1))]));

    // Raised luminous pores, mostly along the outward-facing wall.
    for (let i = 0; i < 12; i++) {
      const a = -PI * (i + rng()) / 12;
      const j = 2 + Math.floor(6 * rng());
      const t = profile[j][0];
      const [center] = wall(a, ...profile[j]);
      const r = radius * (0.052 + 0.081 * rng());
      const glow = 1.23 + 1.66 * rng();
      sheet(5, 2, (s, u) => {
        const d = r * sin(PI * u);
        const p = v(d * cos(s * tau), d * sin(s * tau), -r * cos(PI * u));
        return [p.add(center), glow, t, t * t];
      });
    }
  }
  return geometry();
}
