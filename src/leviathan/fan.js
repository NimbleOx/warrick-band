import { clamp, dice, lerp, surfaces, tau, v } from "./geometry.js";

const { sin, cos, PI } = Math;

// A gorgonian grows in a pleated sheet facing into the current. Some
// neighbouring twigs join up again, leaving little windows in the lace.
export function fan() {
  const { sheet, spine, geometry } = surfaces();
  const rng = dice(1704);
  const jitter = () => 2 * rng() - 1;

  const root = v(0, 0.128, 0);
  spine([v(0, -0.25, 0), v(0, 0, 0), v(-0.009, 0.072, 0.017), root],
    (t) => 0.042 + 0.078 * (1 - t) ** 2,
    (t, s) => {
      const h = Math.max(0, lerp(-0.25, root.y, t));
      return [0.04 + 0.24 * t * t * cos(tau * s) ** 2, h, h * h];
    }, 9, 8);

  // The ivory cups at the tips open into three bright lobes.
  function polyp(p, radius) {
    const reach = jitter() * radius;
    const power = 1.96 + rng();
    const h = clamp(p.y, 0, 1);
    sheet(6, 3, (s, t) => {
      const a = s * tau;
      const r = radius * (0.44 + sin(t * PI) * 0.69);
      const y = radius * (2.3 * t - 0.88 + 0.38 * cos(3 * a) * t * t);
      return [v(p.x + r * cos(a) + reach * t, p.y + y, p.z - r * sin(a)),
        0.66 + (power - 0.66) * t, h, h * h];
    });
  }

  function twig(a, b, radius, bridge = false) {
    const bend = a.distanceTo(b) * 0.18;
    const mid = a.clone().lerp(b, 0.52).add(v(bend * jitter(), bend * jitter(), 0.024 * jitter()));
    const value = bridge ? 0.26 : 0.25 + rng() * 0.31;
    spine([a, mid, b], (t) => radius * (1.17 - 0.4 * t + 0.23 * cos(t * PI) ** 6),
      (t, s) => {
        const h = clamp(lerp(a.y, b.y, t), 0, 1);
        const light = value + 0.21 * cos(s * tau) ** 4 + 0.98 * t ** 8;
        return [light, h, h * h];
      }, radius > 0.02 ? 6 : 4, radius > 0.02 ? 6 : 4);
  }

  // Spread each generation over a broader arc. Staggering their centres
  // leaves some stems unbranched between forks.
  let parents = [root];
  for (const [count, reach, radius] of [[4, 0.24, 0.031], [8, 0.44, 0.022], [13, 0.63, 0.016],
    [21, 0.8, 0.012], [33, 0.97, 0.009]]) {
    const row = [];
    for (let i = 0; i < count; i++) {
      const u = (i + 0.5 + jitter() * 0.24) / count;
      const angle = (2 * u - 1) * 1.42;
      const r = reach + jitter() * 0.045;
      const x = 0.568 * r * sin(angle);
      const y = root.y + 0.87 * r * (0.18 + 0.82 * cos(angle));
      const z = r * (0.111 * sin(4.6 * angle + r) + 0.035 * jitter());
      const node = v(x, y, z);
      const parent = parents[Math.floor(u * parents.length)];
      twig(parent, node, radius);
      if (i && reach > 0.4 && rng() < 0.34) twig(row[i - 1], node, radius * 0.63, true);
      if (reach > 0.9) polyp(node, 0.012 + rng() * 0.009);
      else if (rng() < 0.32) polyp(node.clone().add(v(0, 0, radius)), 0.016);
      row.push(node);
    }
    parents = row;
  }
  return geometry();
}
