import * as THREE from "three";
import { dice, lerp, tau, v3 } from "./gl.js";
import { KIND, PAINT, shaded } from "./kit.js";
import { HOIST, LENGTH, LEVEL, lines, SPOTS, TOWER, towerRadius } from "./spots.js";

// The city on the walker's back: tower houses of mud plaster packed on two
// hills of terraces, a works between them under three funnels, four tanned
// sails, and over it all the beacon. Every lamp and window is listed as it
// is built, with whose it is and where it comes in pitch order along its row.
const deckAt = (x) => lines(x).deck, beamAt = (x) => lines(x).beam;
export function createCity(walker) {
  const f = walker.body;
  const rng = dice(5150);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const lights = [], stands = [];
  const turn = v3();
  /** A light at a place in the current frame of `spot`: across and up are half-extents. */
  const light = (family, site, kind, at, across, up, rank, gain = 1) => lights.push({ family, site, kind, at: at.toArray(), across: across.toArray(), up: up.toArray(), rank, gain, seed: rng() });
  /** Somebody stands here, facing `yaw`. */
  const stand = (x, y, z, yaw) => stands.push([x, y, z, yaw]);

  // ── A house ──
  const walls = [PAINT.clay, PAINT.clay, PAINT.sand, PAINT.sand, PAINT.ochre, PAINT.rose, PAINT.pale, PAINT.umber];
  const cloths = [PAINT.madder, PAINT.indigo, PAINT.saffron, PAINT.linen, PAINT.moss, PAINT.plum];
  /**
   * One wall, from corners as seen from outside, with real openings cut in
   * it. `place` turns the wall's own frame into the hull's for the panes.
   */
  function wall(bl, br, tr, tl, normal, storeys, columns, coat, trim, glass, door = false) {
    const P = (s, t, out = 0) => v3().copy(bl).lerp(br, s).lerp(v3().copy(tl).lerp(tr, s), t).addScaledVector(normal, out);
    const wide = bl.distanceTo(br), tall = bl.distanceTo(tl);
    f.paint(coat);
    const face = (s0, s1, t0, t1, out = 0) => { if (s1 - s0 > 1e-4 && t1 - t0 > 1e-4) f.quad(P(s0, t0, out), P(s1, t0, out), P(s1, t1, out), P(s0, t1, out)); };
    if (!columns) return face(0, 1, 0, 1);
    const w = 0.52 / wide;
    for (let k = 0; k < storeys; k++) {
      const t0 = k / storeys, t1 = (k + 1) / storeys, h = tall / storeys;
      const ground = door && k === 0;
      const lo = t0 + (ground ? 0.02 : 0.3) / storeys, hi = lo + Math.min(ground ? 2.3 : 1.55, h * 0.6) / tall;
      f.paint(coat);
      face(0, 1, t0, lo);
      face(0, 1, hi, t1);
      let last = 0;
      for (let c = 0; c < columns; c++) {
        const mid = (c + 0.5) / columns, s0 = mid - w, s1 = mid + w;
        f.paint(coat);
        face(last, s0, lo, hi);
        last = s1;
        // The reveals, a forearm deep.
        const deep = -0.42;
        const o = [P(s0, lo), P(s1, lo), P(s1, hi), P(s0, hi)], i = [P(s0, lo, deep), P(s1, lo, deep), P(s1, hi, deep), P(s0, hi, deep)];
        f.paint(shaded(trim ?? coat, 0.9));
        f.quad(o[0], o[1], i[1], i[0]);
        f.quad(o[1], o[2], i[2], i[1]);
        f.quad(o[2], o[3], i[3], i[2]);
        f.quad(o[3], o[0], i[0], i[3]);
        if (ground && c === (columns >> 1)) {
          f.paint(rng() < 0.4 ? PAINT.verd : rng() < 0.4 ? PAINT.lapis : PAINT.timber);
          f.quad(i[0], i[1], i[2], i[3]);
        } else {
          const centre = v3().addVectors(i[0], i[2]).multiplyScalar(0.5);
          glass(centre, v3().subVectors(i[1], i[0]).multiplyScalar(0.5), v3().subVectors(i[3], i[0]).multiplyScalar(0.5));
        }
        if (trim && !ground) {
          // Gypsum round the opening, and a fanlight drawn above it.
          f.paint(trim);
          const b = 0.2 / wide, v = 0.2 / tall;
          face(s0 - b, s0, lo - v, hi + v, 0.05);
          face(s1, s1 + b, lo - v, hi + v, 0.05);
          face(s0, s1, hi, hi + v, 0.05);
          face(s0, s1, lo - v, lo, 0.05);
          f.tri(P(s0 - b, hi + v * 1.4, 0.05), P(s1 + b, hi + v * 1.4, 0.05), P(mid, hi + v * 4.4, 0.05));
        }
      }
      f.paint(coat);
      face(last, 1, lo, hi);
      if (trim && k) { f.paint(trim); face(0, 1, t0 - 0.12 / tall, t0 + 0.12 / tall, 0.06); }
    }
  }

  function roofscape(w, h, d, coat, x, y, z, yaw) {
    const what = rng();
    if (what < 0.2) {
      f.paint(coat).box(w * 0.18 * (rng() < 0.5 ? 1 : -1), h, -d * 0.1, w * 0.5, 2.3 + rng(), d * 0.5, 0.05);
    } else if (what < 0.36) {
      // A wind tower, to draw the breeze down into the rooms.
      const s = 1.5 + 0.5 * rng(), up = 4 + 3.5 * rng(), px = w * 0.2 * (rng() < 0.5 ? 1 : -1);
      f.paint(coat).box(px, h, -d * 0.15, s, up, s, 0.06);
      f.paint(PAINT.soot);
      for (const o of [-0.25, 0.25]) f.box(px + o * s, h + up * 0.62, -d * 0.15, s * 0.2, up * 0.28, s * 1.0, 0).box(px, h + up * 0.62, -d * 0.15 + o * s, s * 1.0, up * 0.28, s * 0.2, 0);
      f.paint(coat).box(px, h + up, -d * 0.15, s * 1.25, 0.3, s * 1.25, 0, true);
    } else if (what < 0.5) {
      f.paint(PAINT.timber);
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.box(a * w * 0.3, h, b * d * 0.26, 0.14, 2.4, 0.14);
      f.paint(pick(cloths));
      const c = (a, b, t) => v3(a * w * 0.36, h + 2.4 - t, b * d * 0.32);
      f.quad(c(-1, 1, 0.3), c(1, 1, 0.3), c(1, -1, 0), c(-1, -1, 0), null, [[1, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    } else if (what < 0.62) {
      const a = v3(-w * 0.42, h + 2.2, d * 0.2), b = v3(w * 0.42, h + 2.2, d * 0.2);
      f.paint(PAINT.timber).box(a.x, h, a.z, 0.12, 2.3, 0.12).box(b.x, h, b.z, 0.12, 2.3, 0.12);
      f.paint(PAINT.rope).line(a, b, 0.02, 0.1);
      for (let k = 0; k < 4; k++) {
        const s = (k + 0.7) / 4.6 * w * 0.84 - w * 0.42, l = 0.9 + 0.7 * rng(), n = 0.32 + 0.2 * rng();
        f.paint(pick(cloths)).quad(v3(s - n, h + 2.1 - l, d * 0.2), v3(s + n, h + 2.1 - l, d * 0.2), v3(s + n, h + 2.1, d * 0.2), v3(s - n, h + 2.1, d * 0.2), null, [[2, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
      }
    } else if (what < 0.74) {
      f.paint(PAINT.bone).at(w * 0.15, h, -d * 0.1, 0, () => f.lathe([[1.1, 0.5], [1.1, 2.3], [0.7, 2.7], [0, 2.8]], 12));
      f.paint(PAINT.timber).box(w * 0.15, h, -d * 0.1, 1.7, 0.5, 1.7);
    } else if (what < 0.84) {
      palm(0, h, 0, 2.6 + 2 * rng(), 0.6);
    } else if (rng() < 0.5) stand(x + Math.sin(yaw) * d * 0.25, y + h, z + Math.cos(yaw) * d * 0.25, yaw);
  }

  function palm(x, y, z, tall, size = 1) {
    const lean = (rng() - 0.5) * 0.25 * tall, away = rng() * tau;
    const top = v3(x + Math.cos(away) * lean, y + tall, z + Math.sin(away) * lean);
    f.paint(PAINT.timber).tube([v3(x, y, z), v3(x + Math.cos(away) * lean * 0.35, y + tall * 0.5, z + Math.sin(away) * lean * 0.35), top], (t) => (0.3 - 0.12 * t) * size, 6);
    for (let k = 0; k < 13; k++) {
      const a = k * 2.4 + rng(), droop = 0.5 + 0.8 * rng(), long = (2.6 + rng()) * size;
      let last = null;
      f.paint(shaded(PAINT.leaf, 0.7 + 0.7 * rng()));
      for (let i = 0; i <= 4; i++) {
        const t = i / 4, r = long * t, c = v3(top.x + Math.cos(a) * r, top.y + 0.25 * size + long * (0.55 * t - droop * t * t), top.z + Math.sin(a) * r);
        const w = 0.42 * size * Math.sin(Math.PI * (0.12 + 0.86 * t)), side = v3(-Math.sin(a) * w, -w * 0.5, Math.cos(a) * w), other = v3(Math.sin(a) * w, -w * 0.5, -Math.cos(a) * w);
        const now = [v3().addVectors(c, side), c, v3().addVectors(c, other)];
        if (last) for (const j of [0, 1]) f.quad(last[j], last[j + 1], now[j + 1], now[j], null, [[t - 0.25, 0, 0, 0], [t - 0.25, 0, 0, 0], [t, 0, 0, 0], [t, 0, 0, 0]]);
        last = now;
      }
    }
  }

  /** `open`: columns of windows in front, behind and at each end. */
  function house(x, y, z, yaw, w, h, d, district, { open = [2, 0, 0, 0], storeys = Math.max(1, Math.round(h / 3.3)), coat = pick(walls), door = false, plain = false } = {}) {
    coat = shaded(coat, 0.8 + 0.35 * rng());
    const trim = rng() < 0.42 ? PAINT.white : null;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const out = (p) => turn.set(x + p.x * c + p.z * s, y + p.y, z - p.x * s + p.z * c).clone();
    const spin = (p) => v3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c);
    const glass = (at, across, up) => {
      const place = out(at);
      light("windows", district, "pane", place, spin(across), spin(up), place.y + 0.12 * place.x);
    };
    f.at(x, y, z, yaw, () => {
      const a = w / 2, b = d / 2, k = 0.955, i = a * k, j = b * k;
      const q = [v3(-a, 0, b), v3(a, 0, b), v3(a, 0, -b), v3(-a, 0, -b)], t = [v3(-i, h, j), v3(i, h, j), v3(i, h, -j), v3(-i, h, -j)];
      wall(q[0], q[1], t[1], t[0], v3(0, 0, 1), storeys, open[0], coat, trim, glass, door);
      wall(q[2], q[3], t[3], t[2], v3(0, 0, -1), storeys, open[1], coat, trim, glass);
      wall(q[1], q[2], t[2], t[1], v3(1, 0, 0), storeys, open[2], coat, trim, glass);
      wall(q[3], q[0], t[0], t[3], v3(-1, 0, 0), storeys, open[3], coat, trim, glass);
      f.paint(shaded(coat, 0.85)).quad(t[0], t[1], t[2], t[3]);
      // A parapet with raised corners.
      f.paint(trim && rng() < 0.6 ? trim : coat);
      const high = 0.7 + 0.5 * rng();
      f.box(0, h, j - 0.15, 2 * i, high, 0.3).box(0, h, -j + 0.15, 2 * i, high, 0.3).box(i - 0.15, h, 0, 0.3, high, 2 * j).box(-i + 0.15, h, 0, 0.3, high, 2 * j);
      const horn = 0.7 + 0.9 * rng();
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.box(u * (i - 0.25), h + high, v * (j - 0.25), 0.5, horn, 0.5, 0.45);
      if (rng() < 0.4) {
        // Poles left in the wall for the plasterers to stand on.
        f.paint(PAINT.timber);
        for (let row = 1; row < storeys + (h > 8 ? 0 : 1); row++) for (let n = 0; n < Math.round(w / 1.5); n++) {
          const px = (n + 0.5) / Math.round(w / 1.5) * 2 * i - i, py = row / storeys * h - 0.35;
          f.bar(v3(px, py, b - 0.4), v3(px, py + 0.05, b + 0.55), 0.13);
        }
      }
      if (door && rng() < 0.7) awning(0, 2.7, b, Math.min(w * 0.8, 4), 1.7);
      if (!plain) roofscape(w, h, d, coat, x, y, z, yaw);
    });
  }
  function awning(x, y, z, w, reach) {
    f.paint(pick(cloths)).quad(v3(x - w / 2, y - 0.6, z + reach), v3(x + w / 2, y - 0.6, z + reach), v3(x + w / 2, y, z), v3(x - w / 2, y, z), null, [[1, 0, 0, 0], [1, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    f.paint(PAINT.timber).bar(v3(x - w / 2, y - 0.62, z + reach), v3(x - w / 2, y - 1.5, z), 0.07).bar(v3(x + w / 2, y - 0.62, z + reach), v3(x + w / 2, y - 1.5, z), 0.07);
  }

  // ── Two hills of streets ──
  // [from, to] of each level, the window district of the lower and upper
  // houses, and how tall the houses are allowed to grow at a place.
  const hills = [
    { levels: [[-117, -27], [-109, -33], [-98, -42]], low: 0, high: 1, crown: (x) => Math.max(0, 1 - Math.abs(x + 72) / 48), base: deckAt(-70) },
    { levels: [[12, 96], [18, 80], [28, 62]], low: 2, high: 3, crown: (x) => 0.7 * Math.max(0, 1 - Math.abs(x - 44) / 48), base: deckAt(44) },
  ];
  const IN = [4.4, 15, 25]; // how far in from the side of the hull each row of fronts stands
  const DEEP = [6.6, 6, 5.4];
  hills.forEach(({ levels, low, high, crown, base }) => {
    levels.forEach(([from, to], tier) => {
      const floor = (x) => tier ? base + tier * LEVEL : deckAt(x);
      // The mass each street stands on, faced with buttresses.
      if (tier) {
        for (let x = from; x < to; x += 6) {
          const w = Math.min(6, to - x), half = beamAt(x + w / 2) - IN[tier - 1] - DEEP[tier - 1] - 0.05;
          if (half < 2) continue;
          f.paint(shaded(PAINT.clay, 0.72 + 0.1 * rng())).box(x + w / 2, deckAt(x) - 1, 0, w + 0.02, base + tier * LEVEL - deckAt(x) + 1, half * 2);
        }
      }
      for (const side of [1, -1]) {
        for (let x = from; x < to - 3;) {
          const w = Math.min(to - x, 4.2 + 3.6 * rng()), cx = x + w / 2, front = beamAt(cx) - IN[tier];
          x += w + (rng() < 0.16 ? 1.6 : 0.08);
          const d = Math.min(DEEP[tier], front - 0.6);
          if (d < 2.5) continue;
          const c = crown(cx);
          const h = (tier === 0 ? 8.5 + 7.5 * rng() ** 1.5 : tier === 1 ? 7 + 9 * rng() : 6 + 9 * rng()) + 9 * c * rng() + (rng() < 0.07 ? 6 : 0);
          const columns = Math.max(1, Math.round(w / 2.3));
          // Fronts that look onto a street have doors; backs that rise above
          // the next street up have windows onto it.
          house(cx, floor(cx), side * (front - d / 2), side > 0 ? 0 : Math.PI, w, h, d, tier < 2 ? low : high,
            { open: [columns, tier < 2 && h > LEVEL + 3 ? columns : 0, 1, 1], door: true });
        }
      }
    });
  });

  // The citadel: the oldest houses, grown up round the foot of the tower.
  const crag = hills[0].base + 2 * LEVEL;
  for (const [x, z, w, d, h] of [[-90, 0, 7, 11, 17], [-82, 4.6, 7.5, 6.4, 24], [-82, -4.6, 7.5, 6.4, 20], [-60, 4.4, 6.6, 6.8, 21], [-60, -4.4, 6.6, 6.8, 26], [-53, 0, 6, 10, 15], [-46.5, 0, 6, 9, 10]]) {
    house(x, crag, z, 0, w, h, d, 1, { open: [2, 2, 1, 1], coat: pick([PAINT.pale, PAINT.sand, PAINT.clay]) });
  }

  // ── The beacon tower ──
  const { x: tx, base: ty, top: th } = TOWER;
  f.at(tx, 0, 0, 0, () => {
    const profile = Array.from({ length: 15 }, (_, i) => { const y = lerp(ty - 14, th, i / 14); return [y < ty ? TOWER.wide + 0.4 : towerRadius(y), y]; });
    f.paint(PAINT.pale).lathe(profile, 20);
    for (const y of [ty + 22, ty + 47, ty + 72, th - 3]) f.paint(PAINT.white).lathe([[towerRadius(y) - 0.1, y - 0.5], [towerRadius(y) + 0.35, y - 0.2], [towerRadius(y) + 0.35, y + 0.5], [towerRadius(y) - 0.1, y + 0.8]], 20, { sharp: true });
    // Pilasters, and the stair that winds up outside them.
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * tau, at = (y, o) => v3(Math.cos(a) * (towerRadius(y) + o), y, Math.sin(a) * (towerRadius(y) + o));
      f.paint(PAINT.sand);
      for (let i = 0; i < 6; i++) { const y0 = lerp(ty, th - 4, i / 6), y1 = lerp(ty, th - 4, (i + 1) / 6); f.bar(at(y0, 0.05), at(y1, 0.05), 0.9, 0.5); }
    }
  });
  const steps = 430;
  for (let k = 0; k < steps; k++) {
    const u = k / steps, y = lerp(ty, th, u), a = u * TOWER.turns * tau + 0.6, r = towerRadius(y);
    f.at(tx, y, 0, -a, () => {
      f.paint(shaded(PAINT.sand, 0.85 + 0.2 * rng())).box(r + 0.95, -0.55, 0, 2, 0.6, 0.72, 0, true);
      f.paint(PAINT.pale).box(r + 1.95, -0.8, 0, 0.26, 1.75, 0.76, 0, true);
      if (k % 10 === 0) f.paint(PAINT.timber).bar(v3(r - 0.2, -2.6, 0), v3(r + 1.9, -0.6, 0), 0.28);
    });
  }
  // The gallery and the lamp room.
  f.at(tx, th, 0, 0, () => {
    f.paint(PAINT.timber).lathe([[4.2, -3.6], [7.6, -0.4], [8, -0.2], [8, 0.4], [0, 0.4]], 24, { sharp: true });
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * tau, b = (k + 1) / 24 * tau, p = (t, y) => v3(7.8 * Math.cos(t), y, 7.8 * Math.sin(t));
      f.paint(PAINT.iron).box(p(a, 0).x, 0.4, p(a, 0).z, 0.12, 1.15, 0.12);
      f.bar(p(a, 1.55), p(b, 1.55), 0.14).paint(PAINT.rope).line(p(a, 1), p(b, 1), 0.03);
    }
    f.paint(PAINT.iron);
    for (let k = 0; k < 8; k++) {
      const a = (k + 0.5) / 8 * tau, p = (r, y) => v3(r * Math.cos(a), y, r * Math.sin(a));
      f.bar(p(3.9, 0.4), p(3.5, 10), 0.32).bar(p(3.5, 9.8), p(0.4, 15), 0.26).bar(p(4, 0.6), p(5.4, 0.5), 0.2);
    }
    f.lathe([[3.4, 9.6], [4.5, 9.4], [4.5, 9.9], [3.4, 10.2]], 24, { sharp: true });
    f.paint(PAINT.brass).lathe([[4.7, 9.9], [4, 11], [2.6, 12.8], [0.9, 15], [0.35, 16.4], [0, 19]], 24);
    f.lathe([[1.6, 0.4], [1.3, 1.4], [0.5, 2.1], [0.6, 3.6], [1.7, 4.3], [1.8, 4.6], [0, 4.5]], 20);
    // The lens: rings of glass in brass, open towards the bow.
    for (const [y, r] of [[3.1, 2.5], [4, 2.75], [4.9, 2.86], [5.8, 2.9], [6.7, 2.86], [7.6, 2.75], [8.5, 2.5]]) {
      f.paint(PAINT.glass).lathe([[r - 0.12, y - 0.36], [r + 0.1, y - 0.3], [r + 0.22, y], [r + 0.1, y + 0.3], [r - 0.12, y + 0.36]], 26, { from: 0.55, sweep: tau - 1.1 });
      f.paint(PAINT.brass).lathe([[r - 0.1, y + 0.38], [r + 0.24, y + 0.38], [r + 0.24, y + 0.5], [r - 0.1, y + 0.5]], 26, { sharp: true, from: 0.55, sweep: tau - 1.1 });
    }
  });

  // ── Lesser towers: over the fore town, and at the bow ──
  const slim = (x, y, z, tall, r0, r1, coat) => f.at(x, y, z, 0, () => {
    f.paint(coat).lathe([[r0, 0], [lerp(r0, r1, 0.5), tall * 0.5], [r1, tall]], 14);
    for (const t of [0.35, 0.7]) { const r = lerp(r0, r1, t); f.paint(PAINT.white).lathe([[r, tall * t - 0.3], [r + 0.3, tall * t], [r, tall * t + 0.5]], 14, { sharp: true }); }
    f.paint(PAINT.timber).lathe([[r1, tall - 1.2], [r1 + 1.3, tall], [r1 + 1.3, tall + 0.35], [0, tall + 0.35]], 14, { sharp: true });
    f.paint(PAINT.iron);
    for (let k = 0; k < 6; k++) { const a = k / 6 * tau; f.bar(v3(r1 * Math.cos(a), tall, r1 * Math.sin(a)), v3(r1 * 0.9 * Math.cos(a), tall + 3, r1 * 0.9 * Math.sin(a)), 0.18); }
    f.paint(PAINT.brass).lathe([[r1 + 0.6, tall + 3], [r1 * 0.7, tall + 4.2], [0.2, tall + 5.4], [0, tall + 7]], 14);
  });
  const fore = hills[1].base + 2 * LEVEL;
  slim(32, fore - 2, 0, 44, 3.4, 2.2, PAINT.clay);
  slim(112, deckAt(112), 0, 21, 2.2, 1.4, PAINT.pale);
  const spires = [
    [tx, ty + 2, th - ty - 6, (y) => towerRadius(y + ty + 2), 84, 0.62],
    [32, fore, 40, (y) => lerp(3.4, 2.2, y / 42), 40, 0.5],
    [112, deckAt(112) + 2, 17, (y) => lerp(2.2, 1.4, y / 19), 18, 0.42],
  ];
  spires.forEach(([x, y, tall, radius, count, wide], site) => {
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count, a = k * 2.39996, r = radius(t * tall) + 0.06, out = v3(Math.cos(a), 0, Math.sin(a));
      light("spire", site, "pane", v3(x + out.x * r, y + t * tall, out.z * r), v3(out.z * wide, 0, -out.x * wide), v3(0, wide * 1.7, 0), t, 1.4);
    }
  });

  // A palm garden under glass ribs, on top of the fore town.
  f.at(47, fore, 0, 0, () => {
    f.paint(PAINT.clay).lathe([[11, -1], [11, 1.4], [10.4, 1.4], [10.4, 0.8], [0, 0.8]], 24, { sharp: true });
    f.paint(PAINT.verd);
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * tau;
      f.tube(Array.from({ length: 9 }, (_, i) => { const t = i / 8 * Math.PI / 2; return v3(10.6 * Math.cos(t) * Math.cos(a), 1.4 + 11 * Math.sin(t), 10.6 * Math.cos(t) * Math.sin(a)); }), 0.16, 5);
    }
    for (const t of [0.3, 0.62, 0.92, 1.2]) f.lathe([[10.6 * Math.cos(t) - 0.12, 1.4 + 11 * Math.sin(t)], [10.6 * Math.cos(t) + 0.12, 1.4 + 11 * Math.sin(t)]], 32);
    for (let k = 0; k < 9; k++) { const a = k * 2.4, r = 2 + 0.75 * k; palm(r * Math.cos(a), 0.8, r * Math.sin(a), 4 + 3.5 * rng(), 1); }
    f.paint(PAINT.verd).lathe([[1.2, 12.3], [1.2, 13.4], [0, 14.6]], 10);
  });
  for (let k = 0; k < 7; k++) palm(100 + k * 2.6, deckAt(104), (k % 2 ? 1 : -1) * (2 + 2 * rng()), 3.5 + 3 * rng(), 0.9);

  // ── The works: boilers, an engine house and three funnels ──
  const wy = deckAt(-8);
  f.paint(PAINT.red).box(-9, wy, 0, 32, 15, 42, 0.03);
  f.paint(PAINT.iron);
  for (let k = 0; k < 9; k++) for (const side of [1, -1]) f.box(-24 + k * 3.75, wy, side * 21.2, 0.8, 15.4, 0.9, 0.02);
  f.box(-9, wy + 15, 0, 33, 1, 43, 0, true);
  for (const [x, z, r, h] of [[-19, 9, 5.4, 13], [-19, -9, 5.4, 13], [1.5, 11, 4.6, 10], [1.5, -11, 4.6, 10]]) {
    f.at(x, wy + 16, z, 0, () => {
      f.paint(PAINT.iron).lathe([[r, 0], [r, h], [r * 0.86, h + r * 0.35], [r * 0.5, h + r * 0.6], [0, h + r * 0.68]], 20);
      f.paint(PAINT.brass);
      for (const y of [1, h * 0.5, h - 0.5]) f.lathe([[r, y - 0.4], [r + 0.3, y - 0.3], [r + 0.3, y + 0.3], [r, y + 0.4]], 20, { sharp: true });
      f.tube([v3(0, h + r * 0.6, 0), v3(0, h + 6, 0), v3(5 * -Math.sign(x + 9), h + 7, -z * 0.35), v3(8 * -Math.sign(x + 9), h - 2, -z * 0.5)], 0.7, 8);
    });
  }
  const stacks = [[-21, 0, 50], [-10, 6.6, 42], [-1, -6.6, 35]].map(([x, z, tall], site) => {
    const foot = v3(x, wy + 14, z), head = v3(x - 5, wy + 16 + tall, z), at = (t) => v3().lerpVectors(foot, head, t);
    f.paint(PAINT.soot).tube([foot, at(0.5), head], (t) => 3.5 - 0.7 * t, 16);
    f.paint(PAINT.red).tube([at(0.8), at(0.92)], 3.05, 16);
    f.paint(PAINT.brass).tube([at(0.955), at(1), at(1.012)], (t) => 3.3 + 0.5 * t, 16);
    for (let k = 0; k < 4; k++) f.paint(PAINT.iron).tube([at(0.2 + k * 0.17), at(0.206 + k * 0.17)], 3.6 - 0.1 * k, 16);
    for (let k = 0; k < 4; k++) { const a = k * tau / 4 + 0.7; f.paint(PAINT.cable).line(at(0.8), v3(x + 15 * Math.cos(a), wy + 16, z + 17 * Math.sin(a)), 0.07); }
    light("smoke", site, "lamp", v3().copy(head).setY(head.y + 1.6), v3(6, 0, 0), v3(0, 6, 0), 0, 0.8);
    return { at: head, colour: [0.5, 0.45, 0.42], level: 0 };
  });
  // Glazed galleries either side of the engine house, and across the stern.
  for (const [site, side] of [[0, 1], [1, -1]]) {
    for (let k = 0; k < 16; k++) {
      const x = -22.3 + k * 1.78;
      light("glass", site, "pane", v3(x, wy + 8, side * 21.05), v3(side * 0.74, 0, 0), v3(0, 4.4, 0), k, 0.9);
      f.paint(PAINT.brass).box(x + 0.89, wy + 3.2, side * 21.12, 0.22, 9.4, 0.3);
    }
    f.paint(PAINT.brass).box(-9, wy + 3, side * 21.12, 29, 0.35, 0.4).box(-9, wy + 7.8, side * 21.12, 29, 0.22, 0.34).box(-9, wy + 12.4, side * 21.12, 29, 0.35, 0.4);
  }
  f.paint(PAINT.timber).box(-LENGTH - 0.9, 48, 0, 1.8, 15.5, 47, 0, true).box(-LENGTH - 1.6, 47.4, 0, 3.4, 1, 49, 0, true).box(-LENGTH - 1.6, 63.2, 0, 3.6, 1, 49, 0, true);
  for (let k = 0; k < 20; k++) {
    const z = -20.4 + (k % 10) * 4.53, row = k >= 10 ? 1 : 0;
    light("glass", 2, "pane", v3(-LENGTH - 1.86, 51.2 + row * 7, z), v3(0, 0, 1.7), v3(0, 2.5, 0), k % 10 + row * 0.5, 0.9);
    f.paint(PAINT.brass).box(-LENGTH - 1.9, 48.4 + row * 7, z + 2.26, 0.4, 5.8, 0.4, 0, true);
  }

  // ── Houses that would not fit, hung out over the side ──
  for (const [x, side, reach] of [[-80, 1, 14], [-40, 1, 15], [-80, -1, 12], [40, 1, 14], [40, -1, 13], [0, 1, 10], [80, -1, 11]]) {
    const { beam, deck } = lines(x), y = deck + 1.5, z = side * (beam + reach / 2 + 1);
    f.paint(PAINT.timber).box(x, y - 0.7, z, 17, 0.7, reach, 0, true);
    for (const dx of [-7.5, -2.5, 2.5, 7.5]) {
      f.bar(v3(x + dx, y - 0.7, side * (beam + reach)), v3(x + dx, y - 13, side * (beam + 1)), 0.7).bar(v3(x + dx, y - 0.7, side * (beam + reach * 0.5)), v3(x + dx, y - 8, side * (beam + 1)), 0.5);
      f.paint(PAINT.cable).line(v3(x + dx, y, side * (beam + reach)), v3(x + dx, y + 20, side * (beam - 5)), 0.08).paint(PAINT.timber);
    }
    let at = x - 8;
    while (at < x + 6) {
      const w = 3.4 + 2.2 * rng(), d = Math.min(reach - 2, 4.6 + rng());
      house(at + w / 2, y, side * (beam + reach - 1.4 - d / 2), side > 0 ? 0 : Math.PI, w, 4 + 6.5 * rng(), d, x < 0 ? 0 : 2, { open: [Math.max(1, Math.round(w / 2.4)), 0, 1, 1] });
      at += w + 0.3;
    }
    for (let k = 0; k < 4; k++) stand(x - 7 + 14 * rng(), y, side * (beam + reach - 0.6), side > 0 ? 0 : Math.PI);
  }

  // ── Sails ──
  const masts = [
    [97, 0, 94, 38, [-1, 0, 0.16]], [66, 21, 84, 32, [-0.96, 0, 0.3]],
    [-34, -21.5, 100, 33, [0.95, 0, -0.32]], [-113, 0, 82, 37, [-1, 0, -0.12]],
  ].map(([x, z, tall, wide, lie], site) => {
    const base = deckAt(x), dir = v3(lie[0], 0, lie[2]).normalize(), top = v3(x + dir.x * 2, base + tall, z + dir.z * 2);
    f.paint(PAINT.timber).tube([v3(x, base - 2, z), v3(x, base + tall * 0.5, z), top], (t) => 1.15 - 0.72 * t, 10);
    for (const t of [0.24, 0.5, 0.76]) f.paint(PAINT.iron).tube([v3(x + dir.x * 2 * t, base + tall * t - 0.5, z + dir.z * 2 * t), v3(x + dir.x * 2 * t, base + tall * t + 0.5, z + dir.z * 2 * t)], 1.3 - 0.7 * t, 10);
    const on = (a, y) => v3(x + dir.x * a, base + y, z + dir.z * a);
    const corner = { tack: on(1.2, 15), clew: on(wide, 18), peak: on(wide * 0.86, tall * 1.02), throat: on(2, tall * 0.8) };
    f.paint(PAINT.timber).tube([on(-3, 14.6), on(wide + 2.5, 17.7)], (t) => 0.62 - 0.25 * t, 8, true);
    f.tube([on(-2.5, tall * 0.785), on(wide * 0.9, tall * 1.035)], (t) => 0.55 - 0.3 * t, 8, true);
    const normal = v3(-dir.z, 0, dir.x), coat = shaded([0.42, 0.125, 0.05, KIND.sail], 0.85 + 0.3 * rng());
    const nx = 12, ny = 18, P = (s, t) => v3().lerpVectors(corner.tack, corner.clew, s).lerp(v3().lerpVectors(corner.throat, corner.peak, s), t);
    f.paint(coat);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a / nx, b / ny]);
      f.quad(...c.map(([s, t]) => P(s, t)), [normal, normal, normal, normal], c.map(([s, t]) => [site, s, t, 0]));
    }
    f.paint(PAINT.rope);
    f.line(corner.peak, top, 0.09).line(on(wide * 0.5, tall * 0.9), top, 0.09).line(corner.clew, on(wide, 0), 0.09).line(on(wide + 2.5, 17.7), top, 0.06);
    for (const [a, b] of [[14, 12], [-14, 12], [14, -12], [-14, -12]]) f.line(v3(x + dir.x, base + tall * 0.78, z), v3(x + a, base, Math.max(-beamAt(x), Math.min(beamAt(x), z + b))), 0.08);
    return top;
  });

  // ── Lamps strung from tower to tower ──
  const hang = (site, a, b, count, sag) => {
    f.paint(PAINT.cable).line(a, b, 0.06, sag, 16);
    for (let k = 1; k <= count; k++) {
      const t = k / (count + 1), at = v3().lerpVectors(a, b, t);
      at.y -= 4 * sag * t * (1 - t) + 0.8;
      light("strings", site, "lamp", at, v3(2.2, 0, 0), v3(0, 2.2, 0), t);
    }
  };
  hang(0, v3(tx + 4, th - 4, 0), masts[0], 44, 30);
  hang(1, v3(tx + 5, th - 34, -3), masts[2], 18, 7);
  hang(2, v3(32, fore + 43, 0), v3(112, deckAt(112) + 22, 0), 26, 11);
  hang(3, v3(tx - 4, th - 46, 0), masts[3], 18, 6);

  // ── Paper lanterns down the middle of each high street ──
  const strung = (site, from, to, tier, side, base, count) => {
    let last = null;
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count, x = lerp(from, to, t), z = side * (beamAt(x) - IN[tier] + (tier ? 2 : -1.2)), y = base + tier * LEVEL + 4.6 - 0.9 * Math.sin(Math.PI * ((t * count / 4) % 1));
      const at = v3(x, y, z);
      f.paint(PAINT.paper).cue([site, t, 0, 0]).at(x, y - 0.5, z, 0, () => f.lathe([[0.16, 0], [0.33, 0.14], [0.42, 0.36], [0.42, 0.58], [0.33, 0.8], [0.16, 0.94]], 14)).cue([0, 0, 0, 0]);
      f.paint(PAINT.timber).at(x, y - 0.56, z, 0, () => f.lathe([[0, 0], [0.17, 0], [0.17, 0.09]], 10).lathe([[0.17, 0.98], [0.17, 1.07], [0, 1.07]], 10));
      if (last) f.paint(PAINT.cable).line(last, v3(x, y + 0.42, z), 0.02);
      last = v3(x, y + 0.42, z);
      light("lanterns", site, "lamp", at, v3(1.5, 0, 0), v3(0, 1.5, 0), t);
    }
  };
  strung(0, 19, 79, 1, 1, hills[1].base, 26);
  strung(1, 19, 79, 1, -1, hills[1].base, 26);
  strung(2, -107, -34, 1, 1, hills[0].base, 32);
  strung(3, -107, -34, 1, -1, hills[0].base, 32);
  for (let k = 0; k < 24; k++) {
    const a = k / 24 * tau;
    light("lanterns", 4, "lamp", v3(47 + 11.6 * Math.cos(a), fore + 2.4, 11.6 * Math.sin(a)), v3(1.5, 0, 0), v3(0, 1.5, 0), k / 24);
  }

  // ── Banners down the walls ──
  const banners = (site, x0, x1, y, z, count, facing) => {
    for (let k = 0; k < count; k++) {
      const t = (k + 0.5) / count, x = lerp(x0, x1, t);
      light("banners", site, "banner", facing ? v3(x, y, z + (t - 0.5) * 11) : v3(x, y, z), facing ? v3(0, 0, 0.62) : v3(0.95, 0, 0), v3(0, -10 - 2.4 * Math.sin(k * 1.7), 0), t);
    }
    f.paint(PAINT.timber);
    if (facing) f.box(x0, y, z, 0.3, 0.3, 13, 0, true);
    else f.box((x0 + x1) / 2, y, z, Math.abs(x1 - x0) + 2, 0.3, 0.3, 0, true);
  };
  for (const [site, side] of [[0, 1], [1, -1]]) banners(site, -96, -58, hills[0].base + 2 * LEVEL + 8.5, side * (beamAt(-77) - IN[2] + 0.9), 13, false);
  for (const [site, side] of [[2, 1], [3, -1]]) banners(site, 30, 60, hills[1].base + 2 * LEVEL + 7.5, side * (beamAt(45) - IN[2] + 0.9), 11, false);
  banners(4, -42.8, -42.8, crag + 12, 0, 8, true);

  // ── Lamps at the machinery, and the signal mirrors ──
  const { places } = walker;
  const spot = (family, r, gain, move) => places[family].forEach(([x, y, z, side], site) => light(family, site, "lamp", move(v3(x, y, z), side), v3(r, 0, 0), v3(0, r, 0), 0, gain));
  spot("piston", 5, 1.4, (p, side) => p.add(v3(3.6, 9, side * 2.4)));
  spot("hammer", 5, 1.5, (p) => p.add(v3(5.2, 3.4, 0)));
  spot("wheel", 3.6, 1, (p, side) => p.add(v3(0, 0, side * 1.6)));
  spot("chime", 3.6, 1.2, (p) => p.add(v3(0, 2, 0)));
  [v3(112, deckAt(112) + 23, 0), v3(-34, deckAt(-34) + 88, -21.5), v3(32, fore + 44, 0), masts[3]].forEach((at, site) => {
    f.paint(PAINT.steel).at(at.x + 0.6, at.y + 2.4, at.z, 0, () => f.under(new THREE.Matrix4().makeRotationZ(-Math.PI / 2), () => f.lathe([[0, -0.2], [1.3, 0.1], [1.4, 0.2]], 16)));
    light("flare", site, "flare", at.clone().add(v3(1, 2.4, 0)), v3(26, 0, 0), v3(0, 26, 0), 0);
  });

  // ── The hoist ──
  const jib = SPOTS.hoist(1);
  f.paint(PAINT.timber).box(jib.x, deckAt(HOIST), 2 - beamAt(HOIST), 1.4, 17, 1.4, 0.2).bar(v3(jib.x, deckAt(HOIST) + 15.5, 4 - beamAt(HOIST)), v3(jib.x, jib.y + 14, jib.z), 0.9);
  f.paint(PAINT.cable).line(v3(jib.x, deckAt(HOIST) + 17, 2 - beamAt(HOIST)), v3(jib.x, jib.y + 14, jib.z), 0.06);
  f.paint(PAINT.iron).at(jib.x, jib.y + 13.2, jib.z, 0, () => f.under(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => f.lathe([[0.7, -0.2], [0.55, 0], [0.7, 0.2]], 12)));

  // ── The high streets: stalls, jars, washing overhead, and who is about ──
  for (const { levels, base } of hills) {
    const [from, to] = levels[1], y = base + LEVEL;
    for (const side of [1, -1]) {
      for (let x = from + 2; x < to - 2; x += 2.2 + 2.6 * rng()) {
        const inner = side * (beamAt(x) - IN[1] + 0.7), outer = side * (beamAt(x) - IN[1] + 3.3), what = rng();
        const at = rng() < 0.6 ? inner : outer;
        if (what < 0.3) {
          for (let k = 0; k < 3; k++) f.paint(pick([PAINT.rose, PAINT.umber, PAINT.clay])).at(x + k * 0.55 - 0.5, y, at + (rng() - 0.5) * 0.4, 0, () => { const s = 0.7 + 0.6 * rng(); f.lathe([[0.16 * s, 0], [0.32 * s, 0.32 * s], [0.26 * s, 0.7 * s], [0.13 * s, 0.86 * s], [0.18 * s, 0.98 * s]], 9); });
        } else if (what < 0.5) {
          f.paint(PAINT.timber).box(x, y, at, 1.9, 0.85, 0.8);
          for (let k = 0; k < 5; k++) f.paint(pick([PAINT.saffron, PAINT.madder, PAINT.moss, PAINT.linen])).at(x - 0.75 + k * 0.38, y + 0.85, at, 0, () => f.lathe([[0.2, 0], [0.16, 0.12], [0, 0.22]], 7));
        } else if (what < 0.62) palm(x, y, at, 1.6 + rng(), 0.42);
        else if (what < 0.8) stand(x, y, at, side > 0 === (at === inner) ? 0 : Math.PI);
        if (rng() < 0.2) {
          const h = y + 6 + 2 * rng(), a = v3(x, h, inner - side * 0.7), b = v3(x, h, outer + side * 0.8);
          f.paint(PAINT.rope).line(a, b, 0.02, 0.15);
          for (let k = 0; k < 3; k++) {
            const z = lerp(a.z, b.z, (k + 0.6) / 3.4), l = 1 + rng();
            f.paint(pick(cloths)).quad(v3(x, h - 0.1 - l, z - 0.5), v3(x, h - 0.1 - l, z + 0.5), v3(x, h - 0.1, z + 0.5), v3(x, h - 0.1, z - 0.5), null, [[2, 0, 0, 0], [2, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
          }
        }
      }
    }
  }
  // At the rails, to see and be seen.
  for (let k = 0; k < 120; k++) {
    const x = -118 + 228 * rng(), side = rng() < 0.4 ? 1 : -1;
    if (Math.abs(x - HOIST) < 3 && side < 0) continue;
    stand(x, deckAt(x), side * (beamAt(x) + 0.15 - 0.4 * rng()), side > 0 ? 0 : Math.PI);
  }
  // And at the stern, where there is something to see.
  for (let k = 0; k < 34; k++) if (rng() < 0.85) stand(-LENGTH - 2.8 + (k % 3) * 0.9 + 0.3 * rng(), 64.2, -19 + k * 1.15 + 0.5 * rng(), -Math.PI / 2 + (rng() - 0.5) * 0.7);
  for (const a of [0.9, 2.3, 4]) { const p = SPOTS.gallery(a, 7); stand(p.x, p.y - 0.1, p.z, Math.PI / 2 - a); }

  return { lights, stands, stacks };
}
