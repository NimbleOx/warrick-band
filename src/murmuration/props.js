import * as THREE from "three";
import { AIR } from "./air.js";
import { CUTOUT, dice, mould, tau, v3 } from "./gl.js";
import { COTTAGE, JETTY, fbm, heightAt } from "./ground.js";
import { SUN_AZIMUTH } from "./light.js";
import { createForm } from "./matter.js";

// The lantern on the jetty and the cottage window are the only lights on the
// marsh that aren't the sky.
export const LANTERN_AT = [JETTY.to[0] + 0.25, 2.42, JETTY.to[1] + 0.35];
const seatOf = ({ x, z, turn, floor }) => new THREE.Matrix4().makeRotationY(turn).setPosition(x, floor, z);
export const HEARTH_AT = v3(-1.5, 1.55, 3.1).applyMatrix4(seatOf(COTTAGE)).toArray();

// ── Trees ─────────────────────────────────────────────────────
// Bare in winter. Each limb leaves its parent at a joint, bends for the
// light, and divides until it is twigs a hand long.
export function growTree({ seed, tall, girth, spread, droop = 0, lean = 0, depth = 9 }) {
  const rng = dice(seed);
  const form = createForm();
  const up = v3(0, 1, 0), side = v3(), other = v3();
  function limb(from, way, length, thick, level) {
    const bends = level > depth - 3 ? 4 : 2;
    let at = from.clone(), dir = way.clone(), r = thick;
    const joints = [at.clone()];
    for (let i = 0; i < bends; i++) {
      const next = at.clone().addScaledVector(dir, length / bends);
      const thin = r * (level > 0 ? 0.86 : 0.55);
      const sides = level > depth - 2 ? 8 : level > 4 ? 5 : level > 2 ? 3 : 2;
      side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? v3(1, 0, 0) : up).normalize();
      other.crossVectors(side, dir).normalize();
      const ring = (p, radius, k) => {
        const a = k / sides * tau;
        return p.clone().addScaledVector(side, Math.cos(a) * radius).addScaledVector(other, Math.sin(a) * radius);
      };
      const facing = (k) => side.clone().multiplyScalar(Math.cos(k / sides * tau)).addScaledVector(other, Math.sin(k / sides * tau));
      const c0 = [at.x, at.y, at.z, level < 5 ? r : 0], c1 = [next.x, next.y, next.z, level < 5 ? thin : 0];
      if (sides === 2) {
        // Two ribbons crossed: nobody can count the sides of a twig.
        for (const w of [side, other]) {
          const n = w === side ? other.clone() : side.clone();
          form.quad(at.clone().addScaledVector(w, -r), at.clone().addScaledVector(w, r), next.clone().addScaledVector(w, thin), next.clone().addScaledVector(w, -thin),
            { kind: 6, centre: [c0, c0, c1, c1] }, [n, n, n, n]);
        }
      } else {
        for (let k = 0; k < sides; k++) {
          form.quad(ring(at, r, k), ring(at, r, k + 1), ring(next, thin, k + 1), ring(next, thin, k), { kind: 6, centre: [c0, c0, c1, c1] },
            [facing(k), facing(k + 1), facing(k + 1), facing(k)]);
        }
      }
      at = next;
      r = thin;
      joints.push(at.clone());
      dir.add(v3(rng() - 0.5, rng() - 0.5, rng() - 0.5).multiplyScalar(level < 4 ? 0.8 : 0.42)).add(v3(-0.05, 0.13 - droop * (1 - level / depth) * 1.1, 0)).normalize();
    }
    if (!level) return;
    const forks = level > depth - 2 ? 3 : 2 + (rng() < 0.42 ? 1 : 0);
    for (let k = 0; k < forks; k++) {
      const swing = rng() * tau;
      side.crossVectors(dir, Math.abs(dir.y) > 0.9 ? v3(1, 0, 0) : up).normalize();
      other.crossVectors(side, dir).normalize();
      const open = (k ? 0.6 + 0.6 * rng() : 0.14 + 0.24 * rng()) * spread;
      const next = dir.clone().multiplyScalar(Math.cos(open))
        .addScaledVector(side, Math.sin(open) * Math.cos(swing)).addScaledVector(other, Math.sin(open) * Math.sin(swing)).normalize();
      const root = k && joints.length > 2 && rng() < 0.6 ? joints[joints.length - 2] : at;
      limb(root, next, length * (k ? 0.5 + 0.26 * rng() : 0.74 + 0.14 * rng()), r * (k ? 0.5 + 0.18 * rng() : 0.78), level - 1);
    }
  }
  limb(v3(0, -0.5, 0), v3(lean, 1, lean * 0.4).normalize(), tall * 0.24, girth, depth);
  return form.geometry();
}

export function plantTrees(material) {
  const kinds = [
    growTree({ seed: 19, tall: 13, girth: 0.42, spread: 1.05, lean: -0.1 }), // oak
    growTree({ seed: 77, tall: 11, girth: 0.24, spread: 0.74, lean: 0.06 }), // alder
    growTree({ seed: 402, tall: 10, girth: 0.34, spread: 0.92, droop: 0.34, lean: 0.14 }), // willow
    // The same three with a fork fewer, for those across the water.
    growTree({ seed: 19, tall: 13, girth: 0.42, spread: 1.05, lean: -0.1, depth: 7 }),
    growTree({ seed: 77, tall: 11, girth: 0.24, spread: 0.74, lean: 0.06, depth: 7 }),
    growTree({ seed: 402, tall: 10, girth: 0.34, spread: 0.92, droop: 0.34, lean: 0.14, depth: 7 }),
  ];
  // kind, x, z, size, turn
  const places = [
    [0, 21.5, 73, 0.98, 0.4], [2, 31, 84, 0.9, 2], [1, 25, 91, 1, 1], [2, -23, 58, 0.8, 4.1],
    [0, -112, -96, 1.1, 1.1], [1, -118, -84, 1.05, 3], [1, -55, -104, 0.95, 5], [2, -58, -84, 0.72, 0.3], [1, -104, -122, 1.2, 2.2], [0, -72, -128, 1, 3.9],
    [0, 70, -138, 1.05, 2.6], [1, 77, -128, 1, 0.8], [1, 46, -140, 0.92, 4.4], [2, 74, -118, 0.75, 1.9],
    [1, 118, -44, 1.1, 0.1], [0, 128, -34, 1, 5.5], [2, 106, -30, 0.85, 2.9], [1, 134, -52, 1, 1.4],
    [1, -60, 14, 0.8, 3.3], [2, -66, 6, 0.7, 0.9], [1, 12, -248, 1, 2.4], [0, 2, -254, 0.9, 4.9], [1, -34, -200, 0.9, 1.2], [2, -40, -206, 0.8, 3.6],
  ];
  return places.map(([kind, x, z, size, turn]) => {
    const tree = new THREE.Mesh(kinds[kind + (z > 50 ? 0 : 3)], material);
    tree.position.set(x, Math.max(0, heightAt(x, z)), z);
    tree.rotation.y = turn;
    tree.scale.setScalar(size);
    tree.updateMatrixWorld();
    return tree;
  });
}

// ── The jetty, the boat, the cottage and the old fence ────────
export function buildHomestead(form) {
  const rng = dice(551);
  const m = new THREE.Matrix4(), e = new THREE.Euler(), rot = new THREE.Matrix4();
  function box(x, y, z, w, h, d, { turn = 0, pitch = 0, roll = 0, kind = 0, seat = null } = {}) {
    const geometry = new THREE.BoxGeometry(w, h, d);
    m.makeRotationFromEuler(e.set(pitch, turn, roll, "YXZ")).setPosition(x, y, z);
    if (seat) m.premultiply(seat);
    form.absorb(geometry, m, kind);
    geometry.dispose();
  }
  const pole = (x, z, foot, top, r, { leanX = 0, leanZ = 0, kind = 0 } = {}) => {
    const geometry = new THREE.CylinderGeometry(r * 0.86, r, top - foot, 7);
    m.makeRotationFromEuler(e.set(leanZ, rng() * 6, leanX)).setPosition(x, (foot + top) / 2, z);
    form.absorb(geometry, m, kind);
    geometry.dispose();
  };

  // Jetty: paired piles, two bearers, and boards that no longer quite match.
  const [fx, fz] = JETTY.from, [tx, tz] = JETTY.to, long = Math.hypot(tx - fx, tz - fz);
  const turn = Math.atan2(tx - fx, tz - fz), ax = Math.sin(turn), az = Math.cos(turn);
  const deck = 0.62;
  for (let d = 0; d <= long + 0.1; d += long / 7) {
    for (const s of [-0.72, 0.72]) {
      pole(fx + ax * d + az * s, fz + az * d - ax * s, -1.6, deck + (d > long * 0.55 ? 0.55 + 0.25 * rng() : 0.12), 0.085, { leanX: 0.07 * (rng() - 0.5), leanZ: 0.07 * (rng() - 0.5) });
    }
  }
  for (const s of [-0.5, 0.5]) box(fx + ax * long / 2 + az * s, deck - 0.12, fz + az * long / 2 - ax * s, 0.1, 0.14, long + 0.4, { turn });
  for (let d = 0.1; d < long + 0.2; d += 0.205) {
    if (rng() < 0.05) continue;
    const s = 0.08 * (rng() - 0.5);
    box(fx + ax * d + az * s, deck + 0.012 * rng(), fz + az * d - ax * s, 1.62 + 0.16 * rng(), 0.045, 0.175, { turn: turn + 0.05 * (rng() - 0.5), roll: 0.02 * (rng() - 0.5) });
  }
  // The lantern post at its end.
  const [lx, ly, lz] = LANTERN_AT;
  pole(lx + 0.42, lz + 0.3, -1.4, ly + 0.5, 0.06, { leanX: 0.03 });
  box(lx + 0.2, ly + 0.42, lz + 0.15, 0.6, 0.05, 0.05, { turn: Math.atan2(-0.3, 0.42) });
  box(lx, ly + 0.17, lz, 0.2, 0.05, 0.2, { kind: 8 });
  box(lx, ly - 0.17, lz, 0.18, 0.04, 0.18, { kind: 8 });
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) box(lx + sx * 0.075, ly, lz + sz * 0.075, 0.014, 0.32, 0.014, { kind: 8 });
  box(lx, ly + 0.3, lz, 0.012, 0.22, 0.012, { kind: 8 });

  // The boat: clinker planks from stem to stern, three thwarts, shipped oars.
  const hull = new THREE.Matrix4().makeRotationY(0.62).setPosition(1.2, 0.02, 66.8);
  const long2 = 2.15;
  const plank = (u, k) => {
    const beam = 0.8 * (1 - Math.abs(u) ** (u > 0 ? 2.1 : 3.4)) + 0.02, sheer = 0.4 + 0.24 * u * u;
    const a = k / 6;
    return v3(beam * Math.sin(a * Math.PI * 0.5) ** 0.72, -0.16 + (sheer + 0.16) * (1 - Math.cos(a * Math.PI * 0.5)) ** 0.9 + 0.1 * u * u * (1 - a), u * long2);
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 22; i++) for (let k = 0; k < 6; k++) {
      const u0 = i / 11 - 1, u1 = (i + 1) / 11 - 1, corners = [plank(u0, k), plank(u1, k), plank(u1, k + 1), plank(u0, k + 1)];
      // Each strake laps over the one below it.
      corners[0].x += 0.022; corners[1].x += 0.022;
      for (const c of corners) { c.x *= s; c.applyMatrix4(hull); }
      form.quad(...corners, { kind: k > 3 ? 7 : 0 });
    }
    for (let i = 0; i < 22; i++) {
      const a = plank(i / 11 - 1, 6), b = plank((i + 1) / 11 - 1, 6), inner = (p) => v3(Math.max(0, p.x - 0.07), p.y + 0.02, p.z);
      form.quad(...[a, b, inner(b), inner(a)].map((p) => { p.x *= s; return p.applyMatrix4(hull); }), { kind: 0 });
    }
  }
  for (const u of [-0.62, -0.05, 0.5]) box(0, 0.24, u * long2, 1.42 * (1 - Math.abs(u) ** 2.4), 0.04, 0.24, { seat: hull });
  for (const s of [-1, 1]) box(s * 0.28, 0.36, 0.05, 0.045, 0.045, 2.7, { seat: hull, turn: s * 0.05, pitch: 0.03 });

  // The cottage.
  const home = seatOf(COTTAGE);
  const wide = 10.4, deep = 5.6, eaves = 2.7, ridge = 5.9;
  box(0, eaves / 2 - 0.4, 0, wide, eaves + 0.8, deep, { kind: 2, seat: home });
  const roof = (x, y, z) => v3(x, y, z).applyMatrix4(home);
  const over = 0.55, hx = wide / 2 + 0.35;
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      // Thatch sags along the ridge and rolls over the windows.
      const x0 = -hx + i / 12 * hx * 2, x1 = -hx + (i + 1) / 12 * hx * 2;
      const sag = (x) => -0.2 * Math.cos(x / hx * 1.5), roll = (x) => 0.28 * Math.exp(-((Math.abs(x) - 1.6) ** 2) * 1.4);
      form.quad(roof(x0, eaves - 0.35 + roll(x0), s * (deep / 2 + over)), roof(x1, eaves - 0.35 + roll(x1), s * (deep / 2 + over)), roof(x1, ridge + sag(x1), 0), roof(x0, ridge + sag(x0), 0), { kind: 3 });
      form.quad(roof(x0, eaves - 0.35 + roll(x0), s * (deep / 2 + over)), roof(x1, eaves - 0.35 + roll(x1), s * (deep / 2 + over)), roof(x1, eaves - 0.1 + roll(x1), s * (deep / 2)), roof(x0, eaves - 0.1 + roll(x0), s * (deep / 2)), { kind: 3 });
    }
    form.triangle(roof(s * wide / 2, eaves, deep / 2), roof(s * wide / 2, eaves, -deep / 2), roof(s * wide / 2, ridge - 0.25, 0), { kind: 2 });
  }
  box(3.7, ridge + 0.2, 0, 0.9, 2.2, 0.9, { kind: 1, seat: home });
  box(3.7, ridge + 1.4, 0, 1.05, 0.2, 1.05, { kind: 1, seat: home });
  for (const x of [-1.5, 1.7]) {
    box(x, 1.5, deep / 2 + 0.02, 1.02, 1.02, 0.06, { kind: 4, seat: home });
    for (const s of [-1, 1]) box(x + s * 0.56, 1.5, deep / 2 + 0.05, 0.1, 1.2, 0.1, { seat: home });
    box(x, 2.08, deep / 2 + 0.05, 1.22, 0.1, 0.1, { seat: home });
  }
  box(0.1, 1, deep / 2 + 0.04, 0.95, 2, 0.08, { seat: home });

  // A fence that once kept cattle off the marsh, walking out into the water.
  let last = null;
  for (let i = 0; i < 34; i++) {
    const t = i / 33, x = -15 - 13 * t + 5 * Math.sin(t * 4), z = 58 - 92 * t;
    if (i > 5 && rng() < 0.13) { last = null; continue; }
    const top = Math.max(0.35, heightAt(x, z)) + 0.5 + 0.35 * rng();
    pole(x, z, -1.5, top, 0.055 + 0.02 * rng(), { leanX: 0.24 * (rng() - 0.5), leanZ: 0.2 * (rng() - 0.5) });
    if (last && rng() < 0.42) {
      const [px, pz, ptop] = last, l = Math.hypot(x - px, z - pz);
      box((x + px) / 2, (top + ptop) / 2 - 0.22, (z + pz) / 2, 0.05, 0.09, l, { turn: Math.atan2(x - px, z - pz), pitch: -Math.atan2(top - ptop, l) });
    }
    last = [x, z, top];
  }
}

// ── The far country ───────────────────────────────────────────
// A winter hedgerow drawn once, as silhouettes standing shoulder to shoulder.
function hedgeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const rng = dice(6021);
  ctx.strokeStyle = ctx.fillStyle = "#fff";
  ctx.lineCap = "round";
  function branch(x, y, angle, length, thick, level) {
    const x1 = x + Math.cos(angle) * length, y1 = y - Math.sin(angle) * length;
    ctx.lineWidth = Math.max(0.7, thick);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x1) / 2 + (rng() - 0.5) * length * 0.3, (y + y1) / 2, x1, y1);
    ctx.stroke();
    if (!level) return;
    const forks = rng() < 0.45 ? 3 : 2;
    for (let k = 0; k < forks; k++) branch(x1, y1, angle + (k - (forks - 1) / 2) * (0.5 + 0.35 * rng()) + (rng() - 0.5) * 0.3 + (1.57 - angle) * 0.1, length * (0.68 + 0.16 * rng()), thick * 0.64, level - 1);
  }
  for (let x = 30; x < 4070;) {
    const kind = rng(), size = 0.5 + 0.5 * rng();
    if (kind < 0.12) {
      // A poplar.
      for (let k = 0; k < 40; k++) branch(x, 250 - k * 5.4 * size, 1.57 + (k % 2 ? 0.32 : -0.32), (26 - k * 0.42) * size, 1.4, 1);
      branch(x, 256, 1.57, 225 * size, 4, 0);
      x += 34;
    } else {
      branch(x, 256, 1.57 + (rng() - 0.5) * 0.2, 52 * size, 7 * size, 7);
      x += (46 + 70 * rng()) * size;
    }
  }
  // Scrub along the foot.
  for (let i = 0; i < 5200; i++) {
    const x = rng() * 4096, tall = 12 + 34 * rng() ** 2 * (0.5 + 0.5 * Math.sin(x * 0.013) ** 2);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, 256);
    ctx.lineTo(x + (rng() - 0.5) * 16, 256 - tall);
    ctx.stroke();
  }
  ctx.fillRect(0, 246, 4096, 10);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

export function createDistance(air) {
  const rng = dice(1213);
  const woods = mould({ at: 2, shade: 1 });
  const strip = (points, tall, from, shade) => {
    let along = from;
    for (let i = 1; i < points.length; i++) {
      const [x0, z0, y0] = points[i - 1], [x1, z1, y1] = points[i];
      const next = along + Math.hypot(x1 - x0, z1 - z0) / (tall * 16);
      woods.quad(v3(x0, y0, z0), v3(x1, y1, z1), v3(x1, y1 + tall, z1), v3(x0, y0 + tall, z0), { at: [[along, 0], [next, 0], [next, 1], [along, 1]], shade });
      along = next;
    }
  };
  const open = (x, z) => THREE.MathUtils.smoothstep(Math.abs(Math.atan2(x, -(z - 80)) - SUN_AZIMUTH), 0.05, 0.2);
  // Hedgerows, near to far.
  for (let i = 0; i < 46; i++) {
    const far = 300 + 1250 * rng() ** 1.3, bearing = -1.5 + 3 * ((i * 0.618) % 1), length = 90 + 320 * rng(), slant = rng() * 1.1 - 0.55;
    const cx = Math.sin(bearing) * far, cz = 80 - Math.cos(bearing) * far;
    const points = [];
    for (let k = 0; k <= 10; k++) {
      const t = (k / 10 - 0.5) * length, wob = 14 * Math.sin(k * 0.9 + i);
      points.push([cx + Math.cos(bearing + slant) * t + Math.sin(bearing) * wob, cz + Math.sin(bearing + slant) * t - Math.cos(bearing) * wob, -0.2]);
    }
    if (open(cx, cz) > 0.5 || far > 1100) strip(points, 8 + 8 * rng(), rng(), 1);
  }
  // Woods all the way round behind them.
  for (const [radius, tall] of [[1700, 26], [2300, 34]]) {
    const points = [];
    for (let k = 0; k <= 160; k++) {
      const a = k / 160 * tau, r = radius * (1 + 0.12 * Math.sin(a * 3 + radius) + 0.05 * Math.sin(a * 11));
      const x = Math.sin(a) * r, z = 80 - Math.cos(a) * r;
      points.push([x, z, -tall * 0.75 * (1 - open(x, z)) - 0.5]);
    }
    strip(points, tall, rng(), 1);
  }
  const hedge = new THREE.Mesh(woods.geometry(), new THREE.ShaderMaterial({
    uniforms: { ...air, hedge: { value: hedgeTexture() } }, side: THREE.DoubleSide, ...CUTOUT,
    vertexShader: /* glsl */`
      attribute vec2 at;
      varying vec3 vWorld;
      varying vec2 vAt;
      void main() {
        vWorld = position;
        vAt = at;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform sampler2D hedge;
      varying vec3 vWorld;
      varying vec2 vAt;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        float cover = smoothstep(.16, .5, texture2D(hedge, vAt).a);
        if (cover < .06) discard;
        vec3 col = vec3(.075, .062, .05) * (skylight(vec3(0., .5, .8)) + uLight * .05);
        gl_FragColor = vec4(inMist(col, vWorld), cover);
      }`,
  }));

  // Three lines of hills. The gap is the estuary the sun goes down over.
  const hills = mould({ rise: 1 });
  for (const [radius, tall, grain, seed] of [[3600, 150, 5, 3], [6200, 330, 3.4, 11], [10500, 640, 2.6, 23]]) {
    const crest = (k) => {
      const a = k / 420 * tau, x = Math.sin(a), z = -Math.cos(a);
      const gap = THREE.MathUtils.smoothstep(Math.abs(Math.atan2(x, -z) - SUN_AZIMUTH), 0.02, 0.52);
      const h = fbm(x * grain + seed, z * grain + seed * 2) - 0.3 + 0.12 * (fbm(x * grain * 7 + seed, z * grain * 7) - 0.5);
      return [v3(x * radius, -30, z * radius), v3(x * radius, -14 + tall * Math.max(0, h) * 1.7 * (0.12 + 0.88 * gap), z * radius)];
    };
    for (let k = 0; k < 420; k++) {
      const [a0, a1] = crest(k), [b0, b1] = crest(k + 1);
      hills.quad(a0, b0, b1, a1, { rise: [[0], [0], [1], [1]] });
    }
  }
  const range = new THREE.Mesh(hills.geometry(), new THREE.ShaderMaterial({
    uniforms: air, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() {
        vWorld = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        float a = atan(vWorld.x, -vWorld.z) * length(vWorld.xz);
        float fields = fbm(vec2(a * .004, vWorld.y * .02)), woods = smoothstep(.5, .6, fbm(vec2(a * .0026 + 9., vWorld.y * .012)));
        vec3 albedo = mix(mix(vec3(.12, .13, .06), vec3(.2, .16, .09), fields), vec3(.05, .055, .035), woods);
        vec3 col = albedo * (skylight(vec3(0., .7, .7)) + uLight * .06);
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  }));
  return [range, hedge];
}

// The flame itself: a small core in the lantern's glass and the air round it.
export function createFlames(air) {
  const flames = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: air, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      uniform vec4 uLampAt[2];
      uniform vec3 uLampLight[2];
      uniform float uMirror, uPixel;
      varying vec2 vAt;
      varying vec3 vGlow;
      void main() {
        vec3 at = uLampAt[gl_InstanceID].xyz;
        vAt = position.xy;
        vGlow = uLampLight[gl_InstanceID];
        vec4 eye = viewMatrix * vec4(at, 1.);
        float size = max(gl_InstanceID == 0 ? .5 : .9, -eye.z * 3. / uPixel);
        eye.xy += position.xy * size;
        eye.z += .12;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vAt;
      varying vec3 vGlow;
      void main() {
        float r = length(vAt);
        float core = exp(-r * r * 90.) * 9. + exp(-r * 5.) * .5 * smoothstep(1., .5, r);
        gl_FragColor = vec4(vGlow * core, 1.);
      }`,
  }), 2);
  flames.frustumCulled = false;
  flames.renderOrder = 7;
  return flames;
}
