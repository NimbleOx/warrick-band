// The town, modelled once: quays, four bridges, a thousand houses climbing the
// far hill, the temple. It comes in blocks sixty metres long, and every block
// within reach of the camera is modelled twice. The plain one has walls and
// roofs; the fine one adds window frames, rafters, balconies, eave tiles,
// balusters and arch stones. city.js draws whichever the distance calls for.
//
// It also returns the fixed lights (street lamps, strings of paper lanterns,
// boat lamps) for lamps.js, and where the people, trees, boats and stalls
// stand for props.js.
import { CLOTH, EARTH, PAPER, PAVE, ROOF, STONE, WALL, WOOD, mould } from "./mould.js";
import { BRIDGES, MAIN, QUAY, RIVER, SITES, deck, ground, mix } from "./plan.js";

function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

export const WARM = [[1, 0.56, 0.22], [1, 0.42, 0.16], [1, 0.68, 0.36], [1, 0.27, 0.16]];
const X0 = -760, X1 = 1180, BLOCK = 60;
const FINE = [-300, 240]; // the stretch the camera ever comes close to
const CELL = 1.75, STOREY = 3; // one window's share of a wall

export function buildTown() {
  const lamps = [];
  const spots = { people: [], trees: [], posts: [], bollards: [], boats: [], stalls: [] };
  const rng = dice(20261224);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const between = (a, b) => a + (b - a) * rng();
  const lamp = (x, y, z, size, color = WARM[0], kind = 0) => lamps.push({ x, y, z, size, color, kind, seed: rng() });

  const blocks = new Map();
  const block = (x, z) => {
    const key = `${Math.floor((x - X0) / BLOCK)} ${Math.sign(z)}`;
    if (!blocks.has(key)) blocks.set(key, { always: mould(), plain: mould(), fine: mould() });
    return blocks.get(key);
  };
  const isFine = (x) => x > FINE[0] && x < FINE[1];

  // ── Parts ──────────────────────────────────────────────────
  // A roof that steepens toward the ridge, so the eaves flare, with corners
  // swept up. `hip` is how far the ridge is cut back at each end; `upto`
  // stops it short for the skirt under another storey; `turned` runs the
  // ridge the other way. The current `place` is the house.
  function roof(m, { x = 0, z = 0, w, d, y, rise, over, seed, base, hip = 0.8, upto = 1, turned = false, detail = 0 }) {
    if (turned) [w, d] = [d, w];
    const run = d / 2 + over, half = w / 2 + over;
    const ridge = Math.max(0.3, half - run * hip);
    const at = (px, py, pz) => (turned ? [x + pz, py, z + px] : [x + px, py, z + pz]);
    const ring = (s) => ({ w: half - s * (half - ridge), d: run * (1 - s), y: y - 0.3 + rise * (0.3 * s + 0.7 * s * s) });
    const sweep = (t, s) => Math.abs(t) ** 5 * (1 - s) ** 3 * Math.min(0.75, over * 0.6);
    const slope = (s) => Math.hypot(run * s, ring(s).y - ring(0).y);
    const [nu, nv] = detail ? [12, 5] : [3, 2];
    for (const side of [-1, 1]) {
      m.ink(ROOF, seed, base);
      const long = (t, s) => {
        const r = ring(s);
        return at(t * r.w, r.y + sweep(t, s), r.d * side * (1 + 0.04 * Math.abs(t) ** 5 * (1 - s)));
      };
      const short = (t, s) => {
        const r = ring(s);
        return at(r.w * side * (1 + 0.04 * Math.abs(t) ** 5 * (1 - s)), r.y + sweep(t, s), t * r.d);
      };
      m.sheet(nu, nv, (u, v) => long(u * 2 - 1, v * upto), { uv: (u, v) => [(u * 2 - 1) * ring(v * upto).w, slope(v * upto)] });
      m.sheet(nu, nv, (u, v) => short(u * 2 - 1, v * upto), { uv: (u, v) => [(u * 2 - 1) * ring(v * upto).d, slope(v * upto)] });
      if (!detail) continue;
      // The eave's edge (tile ends, drawn where st.y is below zero), the
      // boards under it and the rafters that carry it.
      for (const [edge, span] of [[long, half], [short, run]]) {
        m.ink(ROOF, seed, base);
        m.sheet(12, 1, (u, v) => {
          const p = edge(u * 2 - 1, 0);
          p[1] -= v * 0.17;
          return p;
        }, { uv: (u, v) => [(u * 2 - 1) * span, -0.05 - v * 0.17] });
        const inner = (t) => {
          const p = edge(t, 0), k = over / (edge === long ? run : half);
          return [mix(p[0], x, edge === long === turned ? k : 0), y - 0.24, mix(p[2], z, edge === long === !turned ? k : 0)];
        };
        m.ink(WOOD, 0.3, base, 0, 0.42).sheet(6, 1, (u, v) => {
          const t = u * 2 - 1;
          if (v) return inner(t);
          const p = edge(t, 0);
          p[1] -= 0.17;
          return p;
        }, { uv: (u, v) => [u * span, v] });
        if (detail < 2) {
          const n = Math.round((span * 2) / 0.62);
          m.ink(WOOD, 0.55, base, 0, 0.62);
          for (let i = 1; i < n; i++) {
            const t = (i / n) * 2 - 1;
            const p = edge(t, 0), q = inner(t);
            const o = edge === long === !turned ? [0.045, 0, 0] : [0, 0, 0.045];
            p[1] -= 0.2; q[1] -= 0.05;
            const a = [p[0] - o[0], p[1] - 0.09, p[2] - o[2]], b = [p[0] + o[0], p[1] - 0.09, p[2] + o[2]];
            const c = [q[0] + o[0], q[1] - 0.09, q[2] + o[2]], e = [q[0] - o[0], q[1] - 0.09, q[2] - o[2]];
            const up = (r) => [r[0], r[1] + 0.12, r[2]];
            m.quad(a, b, c, e).quad(a, b, up(b), up(a)).quad(a, e, up(e), up(a)).quad(b, c, up(c), up(b));
          }
        }
      }
    }
    if (detail) {
      // Ridge and hips in half-round tile, with a raised end to the ridge.
      m.ink(ROOF, seed + 0.4, base);
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        m.tube(Array.from({ length: 6 }, (unused, i) => {
          const s = (i / 5) * upto, r = ring(s);
          return at(a * r.w * (1 + 0.04 * (1 - s)), r.y + sweep(1, s) + 0.05, b * r.d * (1 + 0.04 * (1 - s)));
        }), 0.12, 5);
      }
      if (upto === 1) {
        const top = ring(1).y;
        m.tube([-1.16, -1.04, -0.96, -0.5, 0.5, 0.96, 1.04, 1.16].map((t) => at(t * ridge, top + 0.1 + (Math.abs(t) > 1 ? (Math.abs(t) - 1) * 3.2 : 0), 0)), (t) => 0.17 - 0.09 * Math.abs(t * 2 - 1) ** 9, 6);
      }
    } else if (upto === 1) {
      const top = ring(1).y;
      m.quad(at(-ridge, top, 0.12), at(ridge, top, 0.12), at(ridge, top + 0.22, 0), at(-ridge, top + 0.22, 0));
    }
    return y - 0.3 + rise;
  }

  // The four sides of a storey, each wall holding a whole number of windows.
  // Returns the walls so the fine house can hang things on them.
  function storey(m, w, d, y0, y1, seed, base, x = 0, z = 0, first = 0) {
    m.ink(WALL, seed, base);
    const ring = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([a, b]) => [x + a, z + b]);
    return ring.map(([ax, az], i) => {
      const [bx, bz] = ring[(i + 1) % 4];
      const run = i % 2 ? d : w;
      const n = Math.max(1, Math.round(run / CELL));
      const u = (first + i * 11) * CELL;
      const v0 = y0, v1 = y1;
      m.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], [u, v0, u + n * CELL, v1], [0.75, 0.75, 1, 1]);
      const t = [(bx - ax) / run, 0, (bz - az) / run];
      return { at: (along, up, out) => [ax + t[0] * along + t[2] * out, up, az + t[2] * along - t[0] * out], run, n, cell: run / n };
    });
  }
  // A bar fixed to a wall: front, both ends, top and bottom.
  function bar(m, wall, u0, u1, v0, v1, out, back = 0, ends = true) {
    const p = (u, v, o) => wall.at(u, v, o);
    m.quad(p(u0, v0, out), p(u1, v0, out), p(u1, v1, out), p(u0, v1, out), [u0, v0, u1, v1]);
    m.quad(p(u0, v0, back), p(u0, v0, out), p(u0, v1, out), p(u0, v1, back), [0, v0, out, v1]);
    m.quad(p(u1, v0, out), p(u1, v0, back), p(u1, v1, back), p(u1, v1, out), [0, v0, out, v1]);
    if (!ends) return;
    m.quad(p(u0, v1, out), p(u1, v1, out), p(u1, v1, back), p(u0, v1, back), [u0, 0, u1, out]);
    m.quad(p(u0, v0, back), p(u1, v0, back), p(u1, v0, out), p(u0, v0, out), [u0, 0, u1, out], [0.4, 0.4, 0.4, 0.4]);
  }

  // ── Houses ─────────────────────────────────────────────────
  // Everything is decided first, so the plain house and the fine one match.
  function house(x, z, w, d, side, row, base) {
    const front = row < 2;
    const floors = Math.max(2, Math.round(between(1.7, 3.2) + Math.min(row, 3) * 0.4 + (rng() < 0.1 ? 1.4 : 0)));
    const h = {
      seed: rng(), floors, top: floors * STOREY, yaw: (rng() - 0.5) * (row ? 0.24 : 0.05) + (side > 0 ? 0 : Math.PI),
      turned: rng() < 0.34, rise: between(0.24, 0.36), over: between(0.85, 1.25), hip: between(0.3, 0.85),
      attic: front && rng() < 0.3, pent: rng() < 0.82, balcony: rng() < 0.6 && floors > 2, look: Array.from({ length: 12 }, rng),
    };
    const { seed, floors: n, top } = h;
    const rise = h.rise * (h.turned ? w : d);
    const to = block(x, z);
    const build = (m, detail) => {
      m.place(x, base, z, h.yaw);
      m.ink(STONE, 0.5, base).block(0, -0.6, 0, w + 0.24, 0.85, d + 0.24);
      // Each upper floor steps out a little over the one below.
      const step = detail || front ? 0.16 : 0;
      if (step) {
        for (let f = 0; f < n; f++) {
          const e = Math.min(f, 2) * step;
          const y0 = f * STOREY, y1 = f === n - 1 ? top : y0 + STOREY;
          const walls = storey(m, w + e, d + e, y0, y1, seed, base);
          if (!detail) continue;
          if (front) dress(m, walls, f, y0, y1, h, e);
          if (f) m.ink(WOOD, 0.25, base).block(0, y0 - 0.12, 0, w + e + 0.14, 0.24, d + e + 0.14, 0, 0.5);
        }
      } else storey(m, w, d, 0, top, seed, base);
      const e = step * Math.min(n - 1, 2);
      const roofDetail = detail ? (front ? 1 : 2) : 0;
      if (h.attic) {
        roof(m, { w: w + e, d: d + e, y: top, rise: rise * 0.8, over: h.over, seed, base, hip: 0.9, upto: 0.55, turned: h.turned, detail: roofDetail });
        const walls = storey(m, w * 0.6, d * 0.58, top, top + 3, seed + 0.31, base);
        if (detail) dress(m, walls, n, top, top + 3, h, 0);
        roof(m, { w: w * 0.6, d: d * 0.58, y: top + 3, rise: rise * 0.7, over: 0.9, seed, base, hip: 0.7, turned: h.turned, detail: roofDetail });
      } else roof(m, { w: w + e, d: d + e, y: top, rise, over: h.over, seed, base, hip: h.hip, turned: h.turned, detail: roofDetail });
      if (!front) return;
      // The tiled pent roof over the shop front.
      if (h.pent) {
        const out = 1.5, y = 3.2;
        const nu = detail ? 10 : 2;
        const pent = (u, v) => [(u - 0.5) * (w + 0.5) * (1 + 0.02 * (1 - v)), y - (1 - v) * 0.72 + 0.16 * (1 - v) ** 2 + (Math.abs(u * 2 - 1) ** 5) * (1 - v) ** 2 * 0.2, -d / 2 - out * (1 - v)];
        m.ink(ROOF, seed, base).sheet(nu, detail ? 4 : 1, pent, { uv: (u, v) => [u * w, v * 1.7] });
        if (detail) {
          m.sheet(nu, 1, (u, v) => { const p = pent(u, 0); p[1] -= v * 0.15; return p; }, { uv: (u, v) => [u * w, -0.05 - v * 0.15] });
          m.ink(WOOD, 0.35, base, 0, 0.6);
          for (let i = 0; i <= Math.round(w / 1.75); i++) {
            const px = (i / Math.round(w / 1.75) - 0.5) * (w - 0.2);
            m.tube([[px, 2.1, -d / 2 - 0.05], [px, 2.42, -d / 2 - 0.62], [px, 2.42, -d / 2 - 1.3]], 0.045, 4);
          }
        }
      }
    };
    build(to.plain, 0);
    if (isFine(x) && row < 4) build(to.fine, 1);
    else if (isFine(x)) build(to.fine, 0);

    if (front && x > -300 && x < 330) {
      const face = z - side * (d / 2);
      const across = (px, out) => [x + px, face - side * out];
      if (h.look[0] < 0.85) {
        const [lx, lz] = across((h.look[1] - 0.5) * w * 0.7, 1.35);
        lamp(lx, base + 2.05, lz, 0.4, WARM[Math.floor(h.look[2] * 4)], 2);
      }
      // Long paper banners on brackets.
      for (let k = 0; k < 2; k++) {
        if (h.look[3 + k] > 0.45) continue;
        const [bx, bz] = across((k ? 1 : -1) * w * mix(0.24, 0.42, h.look[5 + k]), 0.62);
        const up = base + mix(5.4, 6.6, h.look[7 + k]);
        for (const m of [to.plain, to.fine]) {
          m.place();
          m.ink(PAPER, h.look[9 + k], base, 0.5);
          m.sheet(1, 5, (u, v) => [bx + 0.03 * Math.sin(v * 5 + k), up - 2.5 * v, bz + (u - 0.5) * 0.62], { uv: (u, v) => [u, v] });
          m.ink(WOOD, 0.2, base).tube([[bx, up + 0.03, bz + side * 0.62], [bx, up + 0.03, bz - side * 0.36]], 0.025, 4);
        }
      }
    }
  }

  // Window frames, corner posts, shutters, a balcony and the shop's curtain.
  function dress(m, walls, f, y0, y1, h, e) {
    const base = 0;
    walls.forEach((wall, i) => {
      if (i === 2) return; // nobody sees the back
      m.ink(WOOD, 0.3, base);
      bar(m, wall, -0.09, 0.12, y0, y1, 0.09, -0.12, false);
      for (let k = 0; k < wall.n; k++) {
        const c = wall.cell, u = k * c;
        const r = h.look[(k * 5 + f * 3 + i) % 12];
        const [lo, hi, v0, v1] = f ? [0.2, 0.8, 0.28, 0.78] : [0.1, 0.9, 0.1, 0.84];
        const a = u + lo * c, b = u + hi * c, p = y0 + v0 * STOREY, q = y0 + v1 * STOREY;
        m.ink(WOOD, 0.45, base);
        bar(m, wall, a - 0.07, b + 0.07, q, q + 0.09, 0.1);
        bar(m, wall, a - 0.1, b + 0.1, p - 0.1, p, f ? 0.17 : 0.1);
        bar(m, wall, a - 0.07, a, p, q, 0.085, 0, false);
        bar(m, wall, b, b + 0.07, p, q, 0.085, 0, false);
        if (f && r > 0.62 && c > 1.4) {
          // Shutters folded back against the wall.
          m.ink(WOOD, 0.1 + r * 0.7, base);
          bar(m, wall, a - 0.4, a - 0.1, p, q, 0.05, 0, false);
          bar(m, wall, b + 0.1, b + 0.4, p, q, 0.05, 0, false);
        }
        if (!f && i === 0 && r > 0.35) {
          // Split curtain in the doorway.
          m.ink(CLOTH, 0.25, base);
          m.sheet(6, 3, (s, t) => wall.at(mix(a, b, s), q - 0.05 - t * 0.72, 0.16 + 0.03 * Math.sin(s * 25 + k) * (0.3 + t)), { uv: (s, t) => [s * 2, t] });
        }
      }
    });
    if (f === 1 && h.balcony) {
      const wall = walls[0], out = 0.95, y = y0 + 0.05;
      m.ink(WOOD, 0.35, base);
      bar(m, wall, 0.1, wall.run - 0.1, y - 0.12, y, out);
      bar(m, wall, 0.1, wall.run - 0.1, y + 0.82, y + 0.9, out + 0.03, out - 0.05);
      bar(m, wall, 0.1, wall.run - 0.1, y + 0.12, y + 0.17, out, out - 0.04);
      const n = Math.round(wall.run / 0.24);
      for (let k = 0; k <= n; k++) {
        const u = mix(0.12, wall.run - 0.12, k / n), big = k % 8 === 0;
        const p = (du, v, o) => wall.at(u + du, v, o);
        const t = big ? 0.05 : 0.018;
        m.quad(p(-t, y, out), p(t, y, out), p(t, y + (big ? 1 : 0.82), out), p(-t, y + (big ? 1 : 0.82), out));
        m.quad(p(t, y, out), p(t, y, out - 2 * t), p(t, y + (big ? 1 : 0.82), out - 2 * t), p(t, y + (big ? 1 : 0.82), out));
      }
    }
  }

  // ── The banks ──────────────────────────────────────────────
  for (const side of [-1, 1]) {
    const edge = side * RIVER;
    for (let x = X0; x < X1; x += BLOCK / 4) {
      const near = isFine(x);
      const { always: m, fine, plain } = block(x + 1, side);
      const x1 = x + BLOCK / 4;
      m.place();
      m.ink(STONE, 0.3, 2).quad([x, -2, edge], [x1, -2, edge], [x1, QUAY - 0.3, edge], [x, QUAY - 0.3, edge], [x, -2, x1, QUAY - 0.3], [0.5, 0.5, 1, 1]);
      m.ink(PAVE, 0.6, QUAY).sheet(near ? 6 : 1, near ? 4 : 1, (u, v) => [mix(x, x1, u), QUAY, side * mix(RIVER + 0.5, 34.5, v)], { uv: (u, v, p) => [p[0], Math.abs(p[2])] });
      // A coping stone along the edge, overhanging the water.
      plain.place().ink(STONE, 0.75, QUAY).block((x + x1) / 2, QUAY - 0.3, side * (RIVER + 0.2), BLOCK / 4, 0.36, 0.7);
      fine.place().ink(STONE, 0.75, QUAY);
      for (let k = 0; k < 10; k++) fine.block(x + (k + 0.5) * 1.5, QUAY - 0.3, side * (RIVER + 0.2), 1.48, 0.36 + 0.02 * ((k * 7) % 3), 0.7, 0.035);
    }
    // The land behind, in a grid that follows the hill.
    const depth = 30, across = 33;
    for (let i = 0; i < across; i++) {
      const x0 = mix(X0, X1, i / across), x1 = mix(X0, X1, (i + 1) / across);
      const far = (t) => side * (33 + 900 * t * t);
      block((x0 + x1) / 2, side).always.place().ink(EARTH, 0, -1000).sheet(3, depth, (u, v) => {
        const x = mix(x0, x1, u), z = far(v);
        return [x, ground(x, z) - 0.03, z];
      }, { uv: (u, v, p) => [p[0], p[2]] });
    }
    for (let x = -751.5; x < X1; x += 9) {
      const z = side * (RIVER + 1.5);
      if (x > -420 && x < 420) {
        spots.posts.push({ x, y: QUAY, z, yaw: -side * Math.PI / 2, seed: rng() });
        spots.bollards.push({ x: x + 4.5, y: QUAY + 0.05, z: side * (RIVER + 0.55), yaw: rng() * 6, seed: rng() });
      }
      lamp(x, QUAY + 4.05, z - side * 0.7, Math.abs(x) < 520 ? 0.62 : 0.5, WARM[2]);
    }
  }

  // Rows parallel to the river with lantern-hung streets between them.
  const crossing = (x) => BRIDGES.some((b) => Math.abs(x - b.x) < b.width / 2 + 2.5) || Math.abs(((x + 1000) % 96) - 48) < 3;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 13; row++) {
      const lane = 33 + 6.5 + row * 17 + (row > 5 ? (row - 5) * 6 : 0);
      const z = side * lane;
      const reach = row < 4 ? [X0 + 200, X1 - 300] : [-380 + row * 8, 660 - row * 12];
      let x = reach[0] + rng() * 8;
      while (x < reach[1]) {
        const w = between(7, 14);
        const d = between(9.5, 12.5);
        const cx = x + w / 2;
        // Fewer houses up the hill and out of town.
        const sparse = row > 6 ? 0.25 + 0.06 * (row - 6) : Math.abs(cx - 60) > 420 ? 0.2 : 0;
        if (!crossing(cx) && rng() > sparse) house(cx, z + between(-0.6, 0.6), w, d, side, row, ground(cx, z));
        x += w + (rng() < 0.3 ? between(1.2, 3) : 0.35);
      }
      // A string of lanterns sagging over each street between the rows.
      if (row < 7) {
        const street = side * (lane + 8.5);
        for (let sx = -330; sx < 520; sx += 5.5) {
          const sag = 0.7 * Math.sin(((sx + 330) % 22) / 22 * Math.PI);
          lamp(sx, ground(sx, street) + 6 - sag, street, 0.4, WARM[Math.floor(rng() * 3)], 2);
        }
      }
    }
    // Strings from the lamp posts across the promenade to the house fronts.
    for (let x = -292.5; x < 300; x += 9) {
      if (crossing(x)) continue;
      const line = (t) => [x, QUAY + 5 - 1.1 * Math.sin(t * Math.PI), side * (RIVER + 1.5 + 8.2 * t)];
      if (isFine(x)) block(x, side).fine.place().ink(WOOD, 0.05, QUAY).tube(Array.from({ length: 11 }, (unused, i) => line(i / 10)), 0.013, 3);
      for (let k = 1; k < 7; k++) {
        const p = line(k / 7);
        lamp(p[0], p[1] - 0.24, p[2], 0.36, pick(WARM), 2);
      }
    }
  }

  // ── The temple on the hill, and two towers by the water ────
  function tower(x, z, base, width, tiers, seed) {
    const to = block(x, z);
    let y = 0;
    let w = width;
    const build = (m, detail) => {
      y = 0;
      w = width;
      m.place(x, base, z);
      for (let t = 0; t < tiers; t++) {
        const walls = storey(m, w, w, y, y + 2.6, seed + t * 0.07, base);
        if (detail) dress(m, walls, t, y, y + 2.6, { look: [0.1, 0.2, 0.3, 0.1, 0.2, 0.1, 0.4, 0.2, 0.3, 0.1, 0.2, 0.3], balcony: false }, 0);
        roof(m, { w, d: w, y: y + 2.6, rise: 1.6, over: 1.55, seed, base, hip: 0.96, upto: t === tiers - 1 ? 1 : 0.6, detail: detail ? 1 : 0 });
        y += STOREY;
        w *= 0.84;
      }
      m.ink(WOOD, 0.6, base).lathe([[0.4, y + 0.3], [0.32, y + 0.7], [0.14, y + 0.9], [0.24, y + 1.5], [0.12, y + 1.7], [0.2, y + 2.3], [0.1, y + 2.5], [0.05, y + 5], [0, y + 5.1]], detail ? 10 : 5);
    };
    build(to.plain, 0);
    build(to.fine, isFine(x) && Math.abs(z) < 60 ? 1 : 0);
    let ly = base, lw = width;
    for (let t = 0; t < tiers; t++) {
      ly += STOREY;
      lw *= 0.84;
      for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) lamp(x + a * (lw * 0.6 + 1.35), ly - 0.75, z + b * (lw * 0.6 + 1.35), 0.42, WARM[2], 2);
    }
    lamp(x, base + y + 5.3, z, 1, WARM[0]);
  }
  const hill = { x: 196, z: -246 };
  const top = ground(hill.x, hill.z);
  {
    const m = block(hill.x, hill.z).always;
    m.place(hill.x, top, hill.z);
    m.ink(STONE, 0.4, top - 14).block(0, -14, 0, 92, 16.5, 54, 0.4);
    const base = top + 2.5;
    m.place(hill.x, base, hill.z);
    storey(m, 46, 22, 0, 8.5, 0.52, base);
    roof(m, { w: 46, d: 22, y: 8.5, rise: 4.5, over: 3.2, seed: 0.5, base, hip: 0.9, upto: 0.55, detail: 1 });
    storey(m, 30, 13, 9.5, 14, 0.61, base);
    roof(m, { w: 30, d: 13, y: 14, rise: 6.5, over: 3, seed: 0.5, base, hip: 0.85, detail: 1 });
  }
  tower(hill.x - 36, hill.z + 16, top + 2.5, 8.5, 8, 0.3);
  tower(hill.x + 36, hill.z + 10, top + 2.5, 7.5, 5, 0.7);
  for (let t = 0; t < 1; t += 0.014) {
    const z = mix(-40, hill.z + 30, t), x = mix(120, hill.x - 4, t * t);
    for (const s of [-1, 1]) lamp(x + s * 2.4, ground(x, z) + 1.6, z, 0.4, WARM[2], 2);
  }
  tower(84, -43, QUAY, 9, 7, 0.15);
  tower(-64, 44, QUAY, 8, 5, 0.85);
  // Distant farms and villages.
  for (let i = 0; i < 520; i++) {
    const x = between(-1500, 2400), z = (rng() < 0.5 ? -1 : 1) * between(160, 1500);
    if (Math.abs(x - 100) < 480 && Math.abs(z) < 260) continue;
    lamp(x, ground(x, z) + 3, z, 1.3, WARM[Math.floor(rng() * 3)], 3);
  }

  // ── Bridges ────────────────────────────────────────────────
  const bridges = BRIDGES.map((b) => {
    const parts = { always: mould(), plain: mould(), fine: mould() };
    const x0 = b.x - b.width / 2, x1 = b.x + b.width / 2;
    const reach = RIVER + 7;
    const piers = [-8.2, 8.2], thick = 1.2;
    const spans = [[-RIVER + 0.4, piers[0] - thick], [piers[0] + thick, piers[1] - thick], [piers[1] + thick, RIVER - 0.4]];
    const arch = ([a, c]) => {
      const mid = (a + c) / 2, half = (c - a) / 2;
      return { mid, half, rise: Math.min(deck(b, mid) - 1.25, half * 0.95) };
    };
    const soffit = (z) => {
      for (const span of spans) {
        if (z <= span[0] || z >= span[1]) continue;
        const { mid, half, rise } = arch(span);
        return 0.25 + rise * Math.sqrt(Math.max(0, 1 - ((z - mid) / half) ** 2));
      }
      return -2;
    };
    const cuts = new Set();
    for (let i = 0; i <= 56; i++) cuts.add(mix(-reach, reach, i / 56));
    for (const [a, c] of spans) {
      for (const z of [a, c]) cuts.add(z).add(z + (z === a ? 0.01 : -0.01));
      // Closer together toward the springing, where the arch is steepest.
      for (let i = 1; i < 26; i++) cuts.add((a + c) / 2 - Math.cos((i / 26) * Math.PI) * (c - a) / 2);
    }
    const zs = [...cuts].sort((p, q) => p - q);
    const m = parts.always;
    m.place();
    for (let i = 0; i < zs.length - 1; i++) {
      const za = zs[i], zb = zs[i + 1];
      const ta = deck(b, za), tb = deck(b, zb);
      const sa = Math.abs(za) < RIVER ? soffit(za) : QUAY - 0.2, sb = Math.abs(zb) < RIVER ? soffit(zb) : QUAY - 0.2;
      for (const x of [x0, x1]) m.ink(STONE, 0.45, 0).quad([x, sa, za], [x, sb, zb], [x, tb, zb], [x, ta, za], [[za, sa], [zb, sb], [zb, tb], [za, ta]]);
      m.ink(STONE, 0.25, 0, 0, 0.55).quad([x0, sa, za], [x1, sa, za], [x1, sb, zb], [x0, sb, zb], [x0, za, x1, zb]);
      m.ink(PAVE, 0.6, mix(ta, tb, 0.5)).quad([x0, ta, za], [x1, ta, za], [x1, tb, zb], [x0, tb, zb], [x0, za, x1, zb]);
    }
    // Parapets: a solid wall when plain; a coping on turned balusters, a
    // string course and a ring of arch stones when fine.
    const run = Array.from({ length: 41 }, (unused, i) => mix(-reach, reach, i / 40));
    for (const [x, s] of [[x0, -1], [x1, 1]]) {
      parts.plain.place().ink(STONE, 0.8, 0).sheet(40, 1, (u, v) => {
        const z = mix(-reach, reach, u);
        return [x, deck(b, z) + v, z];
      }, { uv: (u, v, p) => [p[2], v] });
      const f = parts.fine;
      f.place();
      const ribbon = (y0, y1, half, shade) => {
        // A band of stone that follows the hump of the deck.
        f.ink(STONE, shade, 0);
        const p = (z, dy, dx) => [x + dx, deck(b, z) + dy, z];
        f.sheet(40, 1, (u, v) => p(run[Math.round(u * 40)], mix(y0, y1, v), s * half), { uv: (u, v, q) => [q[2], v * 0.3] });
        f.sheet(40, 1, (u, v) => p(run[Math.round(u * 40)], mix(y0, y1, v), -s * half), { uv: (u, v, q) => [q[2], v * 0.3] });
        f.sheet(40, 1, (u, v) => p(run[Math.round(u * 40)], y1, mix(-half, half, v)), { uv: (u, v, q) => [q[2], v * 0.3] });
        f.sheet(40, 1, (u, v) => p(run[Math.round(u * 40)], y0, mix(-half, half, v)), { uv: (u, v, q) => [q[2], v * 0.3], open: () => 0.4 });
      };
      ribbon(0.84, 1, 0.17, 0.9);
      ribbon(0, 0.16, 0.15, 0.7);
      ribbon(-0.34, -0.12, 0.13, 0.75);
      f.ink(STONE, 0.8, 0);
      for (let z = -reach + 0.4; z < reach; z += 0.42) {
        const y = deck(b, z);
        f.lathe([[0.075, 0.15], [0.05, 0.24], [0.095, 0.44], [0.05, 0.66], [0.075, 0.86]], 7, { x, y, z });
      }
      for (const span of spans) {
        const { mid, half, rise } = arch(span);
        const n = 19;
        for (let i = 0; i < n; i++) {
          const a0 = Math.PI * (i + 0.04) / n, a1 = Math.PI * (i + 0.96) / n, key = i === (n - 1) / 2;
          const p = (a, r) => [mid - Math.cos(a) * (half + r), 0.25 + Math.sin(a) * (rise + r)];
          const [r1, out] = key ? [0.72, 0.14] : [0.5 + 0.06 * (i % 2), 0.07];
          const [A, B, C, D] = [p(a0, 0), p(a1, 0), p(a1, r1), p(a0, r1)];
          const at = ([z, y], o) => [x + s * o, y, z];
          f.ink(STONE, 0.6 + 0.35 * ((i * 5) % 7) / 7, 0);
          f.quad(at(A, out), at(B, out), at(C, out), at(D, out), [0.1, 0.1, 0.9, 0.5]);
          f.quad(at(D, out), at(C, out), at(C, 0), at(D, 0), [0.1, 0.1, 0.9, 0.5]);
          f.quad(at(A, 0), at(D, 0), at(D, out), at(A, out), [0.1, 0.1, 0.9, 0.5]).quad(at(B, 0), at(C, 0), at(C, out), at(B, out), [0.1, 0.1, 0.9, 0.5]);
          f.quad(at(A, 0), at(B, 0), at(B, out), at(A, out), [0.1, 0.1, 0.9, 0.5], [0.5, 0.5, 0.5, 0.5]);
        }
      }
      // Cutwaters: the pointed noses that part the stream at each pier.
      for (const z of piers) {
        for (const p of [parts.always]) {
          p.ink(STONE, 0.5, 0).lathe([[1.55, -2], [1.5, 0.6], [1.35, 1.7], [0.5, 2.5], [0, 2.6]], 12, { x, z, wide: 1.1 });
        }
      }
    }
    for (let z = -RIVER; z <= RIVER; z += 6) {
      for (const x of [x0, x1]) {
        const y = deck(b, z);
        parts.plain.place().ink(STONE, 0.9, y).block(x, y, z, 0.34, 1.3, 0.34);
        parts.plain.ink(WOOD, 0.3, y).block(x, y + 1.3, z, 0.1, 1.2, 0.1);
        parts.fine.place().ink(STONE, 0.9, y).block(x, y - 0.05, z, 0.42, 1.18, 0.42, 0.04).block(x, y + 1.13, z, 0.52, 0.12, 0.52, 0.035);
        parts.fine.ink(WOOD, 0.3, y).lathe([[0.07, 1.25], [0.05, 1.4], [0.04, 2.45], [0.13, 2.5], [0.13, 2.55], [0, 2.56]], 8, { x, y, z });
        lamp(x, y + 2.9, z, 0.55, WARM[0]);
      }
    }
    if (b.pavilion) {
      // A tiled pavilion over the crown: eight columns on stone feet, beams,
      // two roofs with a lit clerestory between them.
      const y = deck(b, 0);
      for (const detail of [0, 1]) {
        const p = detail ? parts.fine : parts.plain;
        p.place(b.x, y, 0);
        for (const px of [-1, 1]) for (const pz of [-4.2, -1.4, 1.4, 4.2]) {
          const x = px * (b.width / 2 - 0.75);
          p.ink(WOOD, 0.9, y).lathe([[0.19, 0.2], [0.18, 1.4], [0.155, 4.2]], detail ? 14 : 6, { x, z: pz });
          if (!detail) continue;
          p.ink(STONE, 0.9, y).lathe([[0.3, -0.1], [0.3, 0.1], [0.24, 0.2], [0, 0.22]], 14, { x, z: pz });
          // Stepped brackets under the eaves.
          p.ink(WOOD, 0.5, y);
          for (const [k, len] of [[0, 0.7], [1, 1.15]]) p.block(x, 3.72 + k * 0.2, pz, 0.16, 0.16, len, 0.02).block(x, 3.72 + k * 0.2, pz, len, 0.16, 0.16, 0.02);
        }
        p.ink(WOOD, 0.75, y);
        for (const px of [-1, 1]) p.block(px * (b.width / 2 - 0.75), 3.4, 0, 0.2, 0.3, 9, 0.03);
        for (const pz of [-4.2, -1.4, 1.4, 4.2]) p.block(0, 3.45, pz, b.width - 1.4, 0.25, 0.2, 0.03);
        const w = b.width - 1, d = 9;
        roof(p, { w, d, y: 4.25, rise: 2, over: 1.6, seed: 0.35, base: y, hip: 0.92, upto: 0.6, turned: true, detail });
        p.ink(PAPER, 0.3, y, 0.5);
        const cw = w * 0.6, cd = d * 0.55;
        for (const s of [-1, 1]) {
          p.quad([-cw / 2, 4.7, s * cd / 2], [cw / 2, 4.7, s * cd / 2], [cw / 2, 6.3, s * cd / 2], [-cw / 2, 6.3, s * cd / 2], [0, 0, cw, 1.6]);
          p.quad([s * cw / 2, 4.7, -cd / 2], [s * cw / 2, 4.7, cd / 2], [s * cw / 2, 6.3, cd / 2], [s * cw / 2, 6.3, -cd / 2], [0, 0, cd, 1.6]);
        }
        if (detail) {
          p.ink(WOOD, 0.85, y);
          for (const s of [-1, 1]) for (let i = 0; i <= 6; i++) {
            p.block(mix(-cw / 2, cw / 2, i / 6), 4.7, s * cd / 2, 0.09, 1.65, 0.12);
            p.block(s * cw / 2, 4.7, mix(-cd / 2, cd / 2, i / 6), 0.12, 1.65, 0.09);
          }
        }
        roof(p, { w: cw, d: cd, y: 6.4, rise: 2.7, over: 1.25, seed: 0.35, base: y, hip: 0.85, turned: true, detail });
      }
      lamp(b.x, y + 2.75, 0, 1.15, WARM[1]);
      for (const pz of [-2.8, 2.8]) for (const px of [-1, 1]) lamp(b.x + px * (b.width / 2 - 0.1), y + 3.05, pz, 0.5, WARM[3], 2);
    }
    return { ...parts, x: b.x };
  });

  // ── Boats, people and trees ────────────────────────────────
  function boat(x, z, yaw) {
    const kind = pick(["cabin", "cabin", "cabin", "open", "skiff"]);
    const scale = between(0.86, 1.12);
    spots.boats.push({ x, y: 0, z, yaw, scale, seed: rng(), kind });
    const put = (along, y, size, color, k = 0) => lamp(x + Math.cos(yaw) * along * scale, y * scale, z + Math.sin(yaw) * along * scale, size, color, k);
    put(4.06, 2.5, 0.46, pick(WARM));
    if (kind === "cabin") put(-2.75, 1.45, 0.36, pick(WARM), 2);
  }
  function barge(x, z) {
    spots.boats.push({ x, y: 0, z, yaw: 0, scale: 1, seed: rng(), kind: "barge" });
    for (const sx of [-5.5, 5.5]) for (const sz of [-2.2, 2.2]) lamp(x + sx, 2.98, z + sz, 0.46, WARM[3]);
  }
  for (const side of [-1, 1]) {
    for (let x = -330; x < 470; x += between(10.5, 19)) {
      if (BRIDGES.some((b) => Math.abs(x - b.x) < 12)) continue;
      boat(x, side * (RIVER - between(2.1, 3.2)), between(-0.08, 0.08) + (rng() < 0.5 ? Math.PI : 0));
    }
  }
  for (const site of SITES) {
    if (site.kind === "barge") barge(site.x, site.z);
    if (site.kind === "boat") {
      spots.boats.push({ x: site.x, y: 0, z: site.z, yaw: 0, scale: 1.25, seed: rng(), kind: "skiff" });
      lamp(site.x + 5.07, 3.1, site.z, 0.5, WARM[0]);
    }
  }
  // The firework barges, anchored in midstream, and a few boats under way.
  for (const [x, z] of [[78, 1], [112, -3], [150, 4], [-52, -3]]) barge(x, z);
  for (const [x, z, yaw] of [[-96, 10, 0.3], [58, -12, -0.2], [128, 13, 0.15], [-150, -9, 2.9], [226, -4, 0.1], [20, 11, 3.3], [260, 12, -0.3], [-172, 9, 0.1], [-196, -12, 0.2]]) boat(x, z, yaw);

  function person(x, y, z, yaw, pose = null) {
    const tall = rng() < 0.12 ? between(0.62, 0.78) : between(0.93, 1.05);
    const p = { x, y, z, yaw, scale: tall, seed: rng(), kind: pose ?? pick(["stand", "stand", "gaze", "gaze", "hat", "carry", "stand"]) };
    spots.people.push(p);
    // One who carries a lantern holds it out in front on a short stick.
    if (p.kind === "carry") lamp(x + Math.cos(yaw) * 0.47 * tall - Math.sin(yaw) * 0.12, y + 0.92 * tall, z + Math.sin(yaw) * 0.47 * tall + Math.cos(yaw) * 0.12, 0.3, pick(WARM), 2);
  }
  // Clear of the walk the camera takes along the near quay.
  const inTheWay = (x, z) => z > 27.6 && z < 31 && x > -42 && x < -23;
  const toward = (x, z, side) => Math.atan2(-side * 1.3, 34 - x > 0 ? 1 : -1) + between(-0.7, 0.7);
  for (const side of [-1, 1]) {
    let x = -330;
    while (x < 440) {
      x += between(13, 27);
      const tx = Math.round(x / 9) * 9 + 1.2;
      const z = side * (RIVER + between(2.7, 3.8));
      if (crossing(tx) || SITES.some((s) => s.kind === "quay" && Math.sign(s.z) === side && Math.abs(s.x - tx) < 6)) continue;
      if (side > 0 && tx > -80 && tx < -19) continue;
      spots.trees.push({ x: tx, y: QUAY, z, yaw: rng() * 6.28, scale: between(0.85, 1.15), seed: rng(), kind: pick(["willow", "willow", "maple", "blossom", "blossom"]) });
    }
    for (let sx = -262; sx < 330; sx += between(6.5, 17)) {
      if (crossing(sx) || crossing(sx - 1.5) || crossing(sx + 1.5)) continue;
      spots.stalls.push({ x: sx, y: QUAY, z: side * between(31.7, 32.1), yaw: -side * Math.PI / 2 + between(-0.06, 0.06), scale: 1, seed: rng() });
      lamp(sx - 1.2, QUAY + 1.85, side * 30.75, 0.3, pick(WARM), 2);
      lamp(sx + 1.2, QUAY + 1.85, side * 30.75, 0.3, pick(WARM), 2);
      // A customer or two at the counter, and the keeper behind it.
      person(sx + between(-0.9, 0.9), QUAY, side * 30.45, side * Math.PI / 2 + between(-0.4, 0.4), "stand");
      person(sx + between(-0.5, 0.5), QUAY, side * 32, -side * Math.PI / 2, "stand");
    }
    for (let px = -262; px < 330; px += between(1.1, 5.5)) {
      const pz = side * between(RIVER + 0.9, RIVER + 6.2);
      const n = 1 + Math.floor(rng() * 3);
      const yaw = toward(px, pz, side);
      for (let i = 0; i < n; i++) {
        const qx = px + i * between(0.5, 0.75), qz = pz + between(-0.35, 0.35);
        if (!inTheWay(qx, qz)) person(qx, QUAY, qz, yaw + between(-0.4, 0.4));
      }
    }
  }
  for (const site of SITES) {
    if (site.kind === "quay") {
      const s = Math.sign(site.z);
      for (let i = 0; i < 9; i++) {
        const px = site.x + between(-1, 1) * 3.4 - 1, pz = site.z + s * between(-2.4, 2);
        if (!inTheWay(px, pz)) person(px, QUAY, pz, toward(px, pz, s) + between(-0.4, 0.4), i < 4 ? "raise" : null);
      }
    } else if (site.kind === "bridge") {
      for (let i = 0; i < 7; i++) {
        const z = site.z + between(-1, 1) * 3;
        person(site.x + between(-1, 1) * 3.2, deck(MAIN, z), z, between(2.4, 3.9), i < 3 ? "raise" : null);
      }
    } else if (site.kind === "barge") {
      person(site.x + 2.7, 0.52, site.z, 0, "raise");
      for (let i = 0; i < 4; i++) person(site.x + between(-4, 1.6), 0.52, site.z + between(-1.5, 1.5), between(2.2, 4), i ? null : "raise");
    } else {
      for (let i = 0; i < 3; i++) person(site.x - 1.4 + i * 1.3, 0.3, site.z + between(-0.3, 0.3), between(2.2, 4), i ? null : "raise");
    }
  }
  for (const b of BRIDGES) {
    for (let z = -RIVER - 3; z < RIVER + 3; z += between(0.9, 3.4)) {
      const s = rng() < 0.62 ? -1 : 1;
      person(b.x + s * between(b.width / 2 - 1.5, b.width / 2 - 0.55), deck(b, z), z, (s < 0 ? Math.PI : 0) + between(-0.5, 0.5));
    }
  }

  const list = [...blocks.values()].filter((b) => b.always.triangles || b.plain.triangles).concat(bridges);
  return { blocks: list, lamps, spots };
}
