import * as THREE from "three";
import { LIGHTS, seating, SITES } from "./cast.js";
import { LEGS } from "./gait.js";
import { clamp, dice, tau, v3 } from "./gl.js";
import { forge, PAINT, shaded } from "./kit.js";
import { LENGTH, lines } from "./spots.js";

// The walker: a keel a quarter of a kilometre long, slung between twelve
// legs that stand over it like buttresses, knees higher than the deck. It
// heads +x; in the hull's own frame the sand is near y = 0. Metres.
const UPPER = 45, LOWER = 86, LIFT = 14;
export const FEET = 84; // how far out the feet stand

export const hipOf = (leg) => {
  const x = -100 + 40 * (leg >> 1), side = leg & 1 ? -1 : 1;
  return [x, 48, side * (lines(x).beam + 4), side];
};

/** A gear lying in the xy plane. */
function gear(f, radius, teeth, thick, coat) {
  f.paint(coat);
  f.under(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => {
    f.lathe([[radius * 0.84, -thick / 2], [radius, -thick / 2], [radius, thick / 2], [radius * 0.84, thick / 2], [radius * 0.84, -thick / 2]], 28, { sharp: true });
    f.lathe([[radius * 0.2, -thick * 0.8], [radius * 0.24, -thick * 0.8], [radius * 0.24, thick * 0.8], [0, thick * 0.8]], 10, { sharp: true });
  });
  for (let k = 0; k < teeth; k++) f.at(0, 0, 0, 0, () => f.box(radius + 0.45, -0.38, 0, 1, 0.76, thick), k / teeth * tau);
  for (let k = 0; k < 6; k++) f.at(0, 0, 0, 0, () => f.box(radius * 0.52, -radius * 0.045, 0, radius * 0.68, radius * 0.09, thick * 0.6), k / 6 * tau);
}

function hullOf(f) {
  const rng = dice(301), stations = 60;
  const ring = (x) => {
    const { beam, keel, deck } = lines(x), depth = deck - keel;
    return [[keel, 0], [keel + 0.6, 0.18 * beam], [keel + 0.17 * depth, 0.55 * beam], [keel + 0.42 * depth, 0.85 * beam], [keel + 0.68 * depth, 0.98 * beam],
      [deck - 2.4, beam], [deck - 2.2, beam + 1.1], [deck - 0.4, beam + 1.3], [deck, beam + 1.1], [deck, 0]].map(([y, z]) => [x, y, z]);
  };
  const coats = [PAINT.iron, PAINT.iron, PAINT.iron, PAINT.red, PAINT.iron, PAINT.timber, PAINT.timber, PAINT.timber, PAINT.grey];
  let before = ring(-LENGTH);
  for (let i = 1; i <= stations; i++) {
    const here = ring(-LENGTH + 2 * LENGTH * i / stations);
    for (const side of [1, -1]) {
      for (let k = 0; k + 1 < here.length; k++) {
        f.paint(shaded(coats[k], 0.75 + 0.5 * rng()));
        const at = ([x, y, z]) => v3(x, y, z * side);
        const c = [at(before[k]), at(here[k]), at(here[k + 1]), at(before[k + 1])];
        side > 0 ? f.quad(c[0], c[1], c[2], c[3]) : f.quad(c[3], c[2], c[1], c[0]);
      }
    }
    before = here;
  }
  // The transom.
  const stern = ring(-LENGTH);
  f.paint(PAINT.timber);
  for (let k = 0; k + 1 < stern.length; k++) {
    const [, y0, z0] = stern[k], [, y1, z1] = stern[k + 1];
    if (y1 > y0) f.quad(v3(-LENGTH, y0, -z0), v3(-LENGTH, y0, z0), v3(-LENGTH, y1, z1), v3(-LENGTH, y1, -z1));
  }

  // Ribs outside the plating, the keel, wales, and pipes run along the flank.
  for (let i = 0; i <= 26; i++) {
    const x = -118 + i * 8.7, { beam, keel, deck } = lines(x), depth = deck - keel;
    for (const side of [1, -1]) {
      f.paint(i % 3 ? PAINT.iron : PAINT.red);
      const q = [[keel - 0.8, 1], [keel + 0.12 * depth, 0.52 * beam], [keel + 0.4 * depth, 0.88 * beam + 0.6], [keel + 0.7 * depth, beam + 0.9], [deck - 1, beam + 1.6]];
      for (let k = 0; k + 1 < q.length; k++) f.bar(v3(x, q[k][0], side * q[k][1]), v3(x, q[k + 1][0], side * q[k + 1][1]), 1.1, 0.8);
    }
  }
  const run = (height, out, radius, coat, from = -112, to = 96) => {
    for (const side of [1, -1]) {
      f.paint(coat).tube(Array.from({ length: 27 }, (_, i) => {
        const x = from + (to - from) * i / 26, { beam, keel, deck } = lines(x);
        return v3(x, keel + (deck - keel) * height, side * (beam * (height < 0.5 ? 0.62 + 0.62 * height : 1) + out));
      }), radius, 6);
    }
  };
  run(0.78, 1.5, 0.62, PAINT.brass);
  run(0.86, 1.35, 0.34, PAINT.iron);
  run(0.3, 1.6, 0.8, PAINT.iron, -100, 80);
  f.paint(PAINT.iron);
  for (let i = 0; i < 25; i++) {
    const a = -118 + i * 9.4, b = a + 9.4;
    f.bar(v3(a, lines(a).keel - 0.9, 0), v3(b, lines(b).keel - 0.9, 0), 2.6, 2.4);
  }
  // Ports, each with its deadlight swung up.
  for (let i = 0; i < 34; i++) {
    const x = -112 + i * 6.3, { beam, keel, deck } = lines(x);
    for (const side of [1, -1]) {
      f.at(x, keel + (deck - keel) * 0.6, side * (beam * 0.965 + 0.1), side > 0 ? 0 : Math.PI, () => f.under(new THREE.Matrix4().makeRotationX(Math.PI / 2), () => {
        f.paint(PAINT.brass).lathe([[0.75, 0], [0.75, 0.35], [1.05, 0.35], [1.05, -0.2]], 10, { sharp: true });
      }));
    }
  }
  // The stem sweeps up past the bow, and a rail runs right round.
  f.paint(PAINT.timber);
  const stem = Array.from({ length: 9 }, (_, i) => v3(112 + 17 * Math.sin(i / 8 * 1.5), 48 + 33 * (i / 8) ** 1.25, 0));
  for (let i = 0; i + 1 < stem.length; i++) f.bar(stem[i], stem[i + 1], 2.4 - i * 0.12, 3.6 - i * 0.22);
  for (const side of [1, -1]) {
    let last = null;
    for (let x = -124; x <= 118; x += 4) {
      const { beam, deck } = lines(x), at = v3(x, deck, side * (beam + 0.9));
      f.paint(PAINT.timber).box(at.x, at.y, at.z, 0.22, 1.25, 0.22);
      if (last) {
        f.bar(v3(last.x, last.y + 1.25, last.z), v3(at.x, at.y + 1.25, at.z), 0.2, 0.16);
        f.paint(PAINT.rope).line(v3(last.x, last.y + 0.7, last.z), v3(at.x, at.y + 0.7, at.z), 0.04, 0.08, 3);
      }
      last = at;
    }
  }
}

// The places the rhythm section works, in the hull's frame: [x, y, z, side].
function stations() {
  const flank = (xs, height, out) => xs.flatMap((x) => [1, -1].map((side) => {
    const { beam, deck, keel } = lines(x);
    return [x, height(deck, keel), side * (beam + out), side];
  }));
  return {
    piston: [...flank([-80, -40, 0, 40, 80], (deck) => deck - 11, 1.6), [-LENGTH - 1.5, 53, 11, 1], [-LENGTH - 1.5, 53, -11, -1]],
    hammer: flank([74, 86, 98, -116, -104], (deck) => deck + 0.1, -4.4),
    wheel: flank([-70, -30, 10, 50, 90], (deck) => deck - 7, 2.6),
    chime: flank([-90, -50, -10, 30, 70], (deck) => deck + 1, 7),
  };
}

export function createWalker(solid, matter, air) {
  const root = new THREE.Group();
  solid.add(root);
  const places = stations();

  const f = forge();
  hullOf(f);
  for (let leg = 0; leg < LEGS; leg++) {
    // Hips: a bearing as big as a house, on a bracket off the hull.
    const [x, y, z, side] = hipOf(leg);
    const lay = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
    f.at(x, y, z, 0, () => {
      f.under(lay, () => {
        f.paint(PAINT.iron).lathe([[0, -5.2], [4, -5.2], [6.4, -4.2], [6.4, 4.2], [4, 5.2], [0, 5.2]], 20, { sharp: true });
        f.paint(PAINT.brass).lathe([[0, -6.4], [2.4, -6.4], [2.9, -5.6], [2.9, 5.6], [2.4, 6.4], [0, 6.4]], 14, { sharp: true });
        for (let k = 0; k < 10; k++) f.paint(PAINT.steel).box(5 * Math.cos(k * tau / 10), 5.0, 5 * Math.sin(k * tau / 10), 0.7, 0.7, 0.7);
      });
      f.paint(PAINT.red).box(0, -5.5, -side * 5.4, 13, 12, 5, 0.12, true);
      f.paint(PAINT.iron);
      f.bar(v3(-5, 5, -side * 3), v3(-8, 14, -side * 5), 1.4);
      f.bar(v3(5, 5, -side * 3), v3(8, 14, -side * 5), 1.4);
      f.bar(v3(-8, 14, -side * 5), v3(8, 14, -side * 5), 1.2);
    });
  }
  for (const [x, y, z, side] of places.piston) {
    const aft = x < -LENGTH;
    const lay = aft ? new THREE.Matrix4().makeRotationZ(Math.PI / 2) : new THREE.Matrix4().makeRotationX(side * Math.PI / 2);
    f.at(x, y, aft ? z : z - side * 3, 0, () => f.under(lay, () => {
      f.paint(PAINT.brass).lathe([[2.5, -4], [2.5, 1.2], [3.1, 1.4], [3.1, 2.6], [1.4, 2.8], [1.4, 1.5]], 28, { sharp: true });
      f.paint(PAINT.iron).lathe([[2.8, -2.8], [2.8, -2.2]], 16, { sharp: true });
    }));
    // The vent above each.
    f.paint(PAINT.iron).tube([v3(x + 3, y + 1, z - side * 2), v3(x + 3.4, y + 5, z - side * 0.4), v3(x + 3.6, y + 8.2, z + side * 2)], (t) => 0.75 + 0.35 * t * t, 8);
    f.paint(PAINT.brass).tube([v3(x + 3.56, y + 7.6, z + side * 1.6), v3(x + 3.62, y + 8.4, z + side * 2.1)], 1.3, 8);
  }
  for (const [x, y, z] of places.hammer) {
    f.paint(PAINT.timber);
    f.box(x - 5, y, z - 1.2, 0.9, 8.4, 0.9).box(x - 5, y, z + 1.2, 0.9, 8.4, 0.9).box(x - 5, y + 8, z, 1.3, 0.9, 3.6);
    f.paint(PAINT.iron).box(x + 5.2, y, z, 4.4, 1.9, 3.6, 0.15);
    f.paint(PAINT.steel).box(x + 5.2, y + 1.9, z, 2.6, 0.9, 2.2);
  }
  for (const [x, y, z, side] of places.wheel) {
    f.paint(PAINT.iron).at(x, y, z - side * 1.6, 0, () => f.under(new THREE.Matrix4().makeRotationX(side * Math.PI / 2), () => f.lathe([[1.3, -2], [1.3, 1], [0, 1]], 10, { sharp: true })));
    // A smaller gear that never turns out of step, fixed to the plating.
    f.at(x + 8.6, y - 3.4, z - side * 0.9, 0, () => gear(f, 3, 12, 0.9, PAINT.brass));
  }
  for (const [x, y, z, side] of places.chime) {
    f.paint(PAINT.timber).bar(v3(x, y - 2, z - side * 7), v3(x, y + 8, z), 0.5);
    f.bar(v3(x - 3.4, y + 7.8, z), v3(x + 3.4, y + 7.8, z), 0.4);
    f.paint(PAINT.rope).line(v3(x, y + 6, z - side * 7), v3(x, y + 8, z), 0.06);
  }
  // The furnace mouths along the keel, barred.
  const mouths = [-72, -46, -20, 6, 32, 58];
  for (const x of mouths) {
    const low = lines(x).keel;
    f.paint(PAINT.soot);
    for (let k = -4; k <= 4; k++) f.box(x + k * 2.1, low - 2.6, 0, 0.55, 1.1, 9.4, 0, true);
    f.paint(PAINT.iron).box(x, low - 3, 5, 20, 2.4, 1, 0, true).box(x, low - 3, -5, 20, 2.4, 1, 0, true).box(x - 10, low - 3, 0, 1, 2.4, 11, 0, true).box(x + 10, low - 3, 0, 1, 2.4, 11, 0, true);
  }
  // What hangs under a city: nets, tanks, ladders and the ends of ropes.
  const rng = dice(88);
  for (let i = 0; i < 46; i++) {
    const x = -108 + 190 * rng(), { beam, keel, deck } = lines(x), side = rng() < 0.5 ? 1 : -1, w = 0.35 + 0.5 * rng();
    const y = keel + (deck - keel) * (w - 0.35) * 0.9, z = side * beam * w, long = 4 + 15 * rng() ** 2;
    f.paint(PAINT.rope).line(v3(x, y, z), v3(x + rng() - 0.5, y - long, z), 0.07);
    if (i % 3 === 0) f.paint(PAINT.timber).at(x, y - long - 2.4, z, rng() * 3, () => f.lathe([[0.9, 0], [1.25, 1.2], [0.9, 2.4], [0, 2.4]], 9).lathe([[0, 0], [0.9, 0]], 9));
    else if (i % 3 === 1) f.paint(PAINT.linen).at(x, y - long - 1.8, z, 0, () => f.lathe([[0, 0], [1.2, 0.5], [1.1, 1.3], [0.2, 2]], 7));
  }
  for (const [x, w] of [[-60, 0.8], [18, -0.8], [66, 0.8]]) {
    const { beam, keel, deck } = lines(x), z = beam * w * 1.16, y = keel + (deck - keel) * 0.5;
    f.paint(PAINT.rope).line(v3(x - 0.5, y, z), v3(x - 0.5, 14, z), 0.05).line(v3(x + 0.5, y, z), v3(x + 0.5, 14, z), 0.05);
    for (let k = 0; k < 34; k++) f.line(v3(x - 0.5, y - k * 0.9, z), v3(x + 0.5, y - k * 0.9, z), 0.04);
  }

  // ── The fire ──
  const flame = () => new THREE.ShaderMaterial({
    uniforms: { ...air, tone: { value: v3() } },
    vertexShader: "varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */`
      varying vec3 p;
      uniform vec3 tone;
      ${AIRLESS}
      void main() {
        vec2 q = p.xz * .22 + vec2(uHaze.w * .7, uHaze.w * .3);
        float n = noise2(q) * .6 + noise2(q * 2.7 - uHaze.w) * .4;
        gl_FragColor = vec4(tone * (.35 + 1.5 * n * n), 1.);
      }`,
  });
  const fires = mouths.map((x, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(18.6, 0.4, 9), flame());
    mesh.position.set(x, lines(x).keel - 1.1, 0);
    root.add(mesh);
    return { mesh, site: Math.floor(i * SITES.furnace / mouths.length) };
  });

  // ── Legs ──
  const upper = forge(), lower = forge(), foot = forge(), knee = forge();
  {
    // The thigh: an armoured girder, open on its inner face, with the rams that lift it.
    for (const x of [-3.4, 3.4]) {
      for (const z of [-2.2, 2.2]) upper.paint(PAINT.iron).bar(v3(x * 1.1, 0, z * 1.15), v3(x * 0.72, UPPER, z * 0.8), 1, 1);
    }
    for (let k = 0; k < 8; k++) {
      const y = 3 + k * 5, w = 3.6 - 0.14 * k;
      for (const z of [-2.4, 2.4]) {
        upper.paint(PAINT.iron).bar(v3(-w, y, z), v3(w * 0.96, y + 4.6, z), 0.5, 0.5).bar(v3(w, y, z), v3(-w * 0.96, y + 4.6, z), 0.5, 0.5);
      }
    }
    for (const [y, h] of [[4, 12], [17.5, 11], [30, 10]]) {
      upper.paint(PAINT.red).at(0, y, 0, 0, () => {
        const w = 4.3 - y * 0.03;
        upper.box(-w, 0, 0, 0.6, h, 6.2 - y * 0.05, 0.06, true).box(w, 0, 0, 0.6, h, 6.2 - y * 0.05, 0.06, true);
      });
    }
    upper.paint(PAINT.brass);
    for (const y of [1.6, 16.4, 29, 41]) upper.box(0, y, 0, 9.4 - y * 0.05, 1.1, 6.6 - y * 0.05, 0, true);
    for (const x of [-1.6, 1.6]) {
      upper.paint(PAINT.iron).tube([v3(x, 5, 4.4), v3(x, 25, 3.4)], 1.05, 10, true);
      upper.paint(PAINT.steel).tube([v3(x, 24, 3.45), v3(x, 41, 2.6)], 0.55, 8);
      upper.paint(PAINT.brass).tube([v3(x, 23.6, 3.47), v3(x, 25.2, 3.4)], 1.3, 10, true);
    }
    upper.paint(PAINT.brass).tube([v3(-2.6, 2, -3.4), v3(-2.8, 20, -3.4), v3(-1.6, 24, -3.2), v3(-1.6, 44, -2.5)], 0.34, 6);

    // The shin: a tapering column banded like a mast, with a blade down its back.
    lower.paint(PAINT.iron).lathe([[2.7, 0], [3.3, 5], [3.1, 12], [2.3, 34], [1.75, 60], [1.5, 78], [1.9, 82], [1.9, LOWER]], 12);
    for (const y of [3, 14, 26, 39, 52, 66, 78]) {
      const r = 3.6 - y * 0.024;
      lower.paint(PAINT.brass).at(0, y, 0, 0, () => lower.lathe([[r - 0.6, -0.3], [r, 0], [r, 1.1], [r - 0.6, 1.4]], 12, { sharp: true }));
    }
    lower.paint(PAINT.red);
    const blade = [[4, 0.6], [10, 7.2], [22, 8.6], [40, 5.4], [58, 2]];
    for (let i = 0; i + 1 < blade.length; i++) {
      const [y0, d0] = blade[i], [y1, d1] = blade[i + 1];
      for (const [x, s] of [[-0.45, -1], [0.45, 1]]) {
        const c = [v3(x, y0, -1.4), v3(x, y1, -1.2), v3(x * 0.5, y1, -1.2 - d1), v3(x * 0.5, y0, -1.4 - d0)];
        s > 0 ? lower.quad(...c) : lower.quad(c[3], c[2], c[1], c[0]);
      }
    }
    for (const x of [-1.1, 1.1]) {
      lower.paint(PAINT.iron).tube([v3(x * 1.4, 4, 3.6), v3(x * 1.3, 24, 3)], 0.85, 8, true);
      lower.paint(PAINT.steel).tube([v3(x * 1.3, 23, 3.05), v3(x, 46, 2.3)], 0.42, 8);
    }
    for (let k = 0; k < 46; k++) lower.paint(PAINT.iron).bar(v3(-0.5, 8 + k * 1.5, 3.7 - k * 0.035), v3(0.5, 8 + k * 1.5, 3.7 - k * 0.035), 0.1);

    // The foot: a hoof of iron and hide that spreads as it takes the weight.
    foot.paint(PAINT.iron).lathe([[0, 5.4], [2.6, 5.4], [3.4, 4.2], [4.6, 2.6], [8.4, 0.9], [9.4, -0.6], [9.2, -2.6], [0, -2.6]], 20);
    for (let k = 0; k < 7; k++) {
      const a = k / 7 * tau;
      foot.at(0, 0, 0, -a, () => {
        foot.paint(k % 2 ? PAINT.red : PAINT.iron);
        const top = [[6.2, 2.3, 2.2], [9.6, 1.4, 2.9], [12.2, -0.5, 2.6], [13.4, -2.6, 1.7]];
        for (let i = 0; i + 1 < top.length; i++) {
          const [x0, y0, w0] = top[i], [x1, y1, w1] = top[i + 1];
          foot.quad(v3(x0, y0, -w0), v3(x0, y0, w0), v3(x1, y1, w1), v3(x1, y1, -w1));
          foot.quad(v3(x0, y0, w0), v3(x0, -2.6, w0), v3(x1, -2.6, w1), v3(x1, y1, w1));
          foot.quad(v3(x0, -2.6, -w0), v3(x0, y0, -w0), v3(x1, y1, -w1), v3(x1, -2.6, -w1));
        }
        foot.paint(PAINT.steel).tube([v3(3, 4, 0), v3(7.6, 2.7, 0)], 0.5, 7);
      });
    }
    foot.paint(PAINT.brass).lathe([[3.7, 3.8], [4.2, 4.2], [3.9, 5], [3, 5.4]], 16, { sharp: true });

    const lay = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
    knee.under(lay, () => {
      knee.paint(PAINT.iron).lathe([[0, -4.6], [3.4, -4.6], [4.8, -3.6], [4.8, 3.6], [3.4, 4.6], [0, 4.6]], 18, { sharp: true });
      knee.paint(PAINT.brass).lathe([[0, -5.6], [1.6, -5.6], [2, -4.8], [2, 4.8], [1.6, 5.6], [0, 5.6]], 12, { sharp: true });
    });
    knee.paint(PAINT.red).lathe([[5.6, 0.5], [5.4, 3], [4, 5], [0, 6]], 14, { from: -0.9, sweep: 1.8 }).lathe([[5.6, 0.5], [5.4, 3], [4, 5], [0, 6]], 14, { from: Math.PI - 0.9, sweep: 1.8 });
    knee.paint(PAINT.iron).tube([v3(0, 5.4, 0), v3(0, 8, 0)], 0.35, 6);
    knee.paint(PAINT.brass).at(0, 7.7, 0, 0, () => knee.lathe([[1, 0], [1.1, 0.3], [0.2, 0.3]], 8).lathe([[1.05, 2.1], [0.2, 2.9]], 8));
  }
  const cable = forge();
  cable.paint(PAINT.cable).line(v3(), v3(0, 1, 0), 0.22);
  const limb = (g, count) => {
    const mesh = new THREE.InstancedMesh(g.geometry(), matter, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    solid.add(mesh);
    return mesh;
  };
  const limbs = { upper: limb(upper, LEGS), lower: limb(lower, LEGS), foot: limb(foot, LEGS), knee: limb(knee, LEGS), cable: limb(cable, LEGS * 4) };

  // ── The works: what the snares, toms, hats and bells set moving ──
  const moving = (g, count) => {
    const mesh = new THREE.InstancedMesh(g.geometry(), matter, count);
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  };
  const rod = forge(), ram = forge(), wheel = forge(), bell = forge();
  rod.paint(PAINT.steel).lathe([[1.1, -5], [1.1, 4.4]], 12);
  rod.paint(PAINT.iron).lathe([[1.1, 3.4], [2.5, 3.5], [2.7, 3.7], [2.7, 4.5], [2.5, 4.7], [1.5, 4.75], [1.4, 5.2], [0, 5.25]], 28, { sharp: true });
  for (let k = 0; k < 8; k++) rod.paint(PAINT.brass).box(2.05 * Math.cos(k * tau / 8), 4.7, 2.05 * Math.sin(k * tau / 8), 0.36, 0.25, 0.36);
  ram.paint(PAINT.timber).box(4.6, -0.6, 0, 12, 1.2, 1.2, 0, true);
  ram.paint(PAINT.iron).box(10.2, -2.6, 0, 3.2, 4, 3, 0.1, true);
  ram.paint(PAINT.brass).box(8.3, -0.9, 0, 0.5, 1.8, 1.8, 0, true).box(1, -0.9, 0, 0.5, 1.8, 1.8, 0, true);
  gear(wheel, 6.2, 24, 1.1, PAINT.iron);
  wheel.paint(PAINT.brass).box(3.8, -0.6, 0.7, 1.2, 1.2, 0.5, 0, true);
  bell.paint(PAINT.rope).line(v3(), v3(0, -2.6, 0), 0.05);
  bell.paint(PAINT.brass).at(0, -5, 0, 0, () => bell.lathe([[1.5, 0], [1.2, 0.5], [0.95, 1.4], [0.6, 2.2], [0, 2.4]], 14).lathe([[1.4, 0.05], [0, 1.6]], 14));
  bell.paint(PAINT.madder);
  bell.quad(v3(-0.7, -5.2, 0), v3(0.7, -5.2, 0), v3(0.7, -8.6, 0), v3(-0.7, -8.6, 0), null, [[0, 0, 0, 0], [0, 0, 0, 0], [2, 0, 0, 0], [2, 0, 0, 0]]);
  const works = { piston: moving(rod, SITES.piston), hammer: moving(ram, SITES.hammer), wheel: moving(wheel, SITES.wheel), chime: moving(bell, SITES.chime) };

  let seats = {};
  const units = {};
  for (const family of Object.keys(works)) units[family] = Array.from({ length: SITES[family] }, () => ({ hit: 0, age: 9, count: 0, swing: 0 }));
  const steam = []; // puffs for the dust to draw
  const feet = Array.from({ length: LEGS }, () => ({ at: v3(), before: v3(), pad: v3() }));
  // What glows on the legs, for lamps.js: joints, then knee lamps.
  const joints = Array.from({ length: LEGS * 2 }, () => ({ at: v3(), colour: v3() }));
  const lanterns = Array.from({ length: LEGS }, () => ({ at: v3(), colour: v3() }));

  function assign(cast) {
    seats = {};
    for (const family of ["piston", "hammer", "wheel", "chime", "furnace", "joint", "kick"]) seats[family] = seating(cast, family);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = v3(1, 1, 1), up = v3(0, 1, 0);
  const p = v3(), hip = v3(), ankle = v3(), bend = v3(), along = v3(), pole = v3(), axis = v3(), side3 = v3(), hinge = v3(), basis = new THREE.Matrix4();
  const frameOf = (origin, y, x) => {
    side3.crossVectors(x, y).normalize();
    axis.crossVectors(y, side3).normalize();
    return basis.makeBasis(axis, y, side3).setPosition(origin);
  };

  function update(state) {
    const { legs, parts, cast, under, time, calm, score, step, gait, journey } = state;
    // The keel rides the sand under it and sags as each foot takes the weight.
    let ground = 0;
    for (const x of [-100, -50, 0, 50, 100]) for (const z of [-50, 50]) ground += under(x, z) / 10;
    let sag = 0, lean = 0, nod = 0;
    gait.recent(step, 2.6, (age, fall) => {
      // The hull follows a footfall a moment late, as anything that heavy would.
      const weight = fall.weight * fall.legs.length / 4 * Math.exp(-age / 0.6) * (1 - Math.exp(-((age / 0.16) ** 2)));
      sag += weight * Math.cos(age * 4.2);
      for (const leg of fall.legs) {
        lean += (leg & 1 ? -1 : 1) * weight / fall.legs.length * Math.cos(age * 3.1);
        nod += ((leg >> 1) - 2.5) / 2.5 * weight / fall.legs.length * Math.cos(age * 3.1);
      }
    });
    const ease = calm ? 0.35 : 1;
    root.position.set(0, ground - 1.5 - 1.5 * sag * ease + (calm ? 0 : 0.12 * state.bass * Math.sin(time * 38)), 0);
    root.rotation.set(0.009 * lean * ease + 0.004 * Math.sin(time * 0.5), 0, -0.004 * nod * ease + 0.0025 * Math.sin(time * 0.37));
    root.updateMatrixWorld(true);

    // Rhythm: spread each track's hits over the sites it was given.
    steam.length = 0;
    for (const family of Object.keys(works)) {
      const list = units[family];
      for (const unit of list) unit.hit = 0, unit.age = 9, unit.count = 0, unit.swing = 0;
      (seats[family] ?? []).forEach((tracks, site) => {
        for (const [track, turn, turns] of tracks) {
          const unit = list[site], part = parts[track];
          if (!part) continue;
          unit.count += Math.floor((part.count + turns - 1 - turn) / turns);
          score.recent(track, step, family === "chime" ? 3 : 2, (age, velocity, ordinal) => {
            if (((ordinal % turns) + turns) % turns !== turn) return;
            unit.hit = Math.max(unit.hit, velocity * Math.exp(-age / 0.13));
            unit.age = Math.min(unit.age, age);
            unit.swing += velocity * Math.exp(-age / 0.7) * Math.sin(age * 9.5);
            if (family === "piston") {
              const [x, y, z, side] = places.piston[site];
              steam.push({ at: p.set(x + 3.6, y + 8.6, z + side * 2.2).applyMatrix4(root.matrixWorld).clone(), side, age, power: velocity, seed: ordinal * 7 + site });
            }
          });
          // Show the hit on this track's row of lamps too.
          part.slots[turn] = Math.max(part.slots[turn], unit.hit);
        }
      });
    }
    places.piston.forEach(([x, y, z, side], i) => {
      const out = 0.6 + 6 * units.piston[i].hit;
      if (x < -LENGTH) m.compose(p.set(x - out, y, z), q.setFromEuler(e.set(0, 0, Math.PI / 2)), one);
      else m.compose(p.set(x, y, z + side * (out - 2)), q.setFromEuler(e.set(side * Math.PI / 2, 0, 0)), one);
      works.piston.setMatrixAt(i, m);
    });
    places.hammer.forEach(([x, y, z], i) => {
      works.hammer.setMatrixAt(i, m.compose(p.set(x - 5, y + 7.6, z), q.setFromEuler(e.set(0, 0, 0.85 * (1 - units.hammer[i].hit) - 0.36)), one));
    });
    places.wheel.forEach(([x, y, z, side], i) => {
      const { count, age } = units.wheel[i];
      works.wheel.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, 0, -side * (count - Math.exp(-age / 0.06)) * tau / 24)), one));
    });
    places.chime.forEach(([x, y, z], i) => {
      works.chime.setMatrixAt(i, m.compose(p.set(x, y + 7.6, z), q.setFromEuler(e.set(clamp(0.5 * units.chime[i].swing, -1.1, 1.1) + 0.05 * Math.sin(time * 1.3 + i), 0, 0.03 * Math.sin(time + i))), one));
    });
    for (const mesh of Object.values(works)) mesh.instanceMatrix.needsUpdate = true;

    // Bass: the fire in the hull, by site, and the joints.
    const level = (family, site) => {
      let most = 0;
      for (const [track] of seats[family]?.[site] ?? []) most = Math.max(most, parts[track]?.level ?? 0);
      return most;
    };
    const tint = (family, site) => {
      const track = seats[family]?.[site]?.[0]?.[0];
      return track == null ? LIGHTS[family][0] : cast[track].colour;
    };
    let fire = 0;
    const banked = 0.12 + 0.2 * Math.min(1, journey.lights);
    for (const { mesh, site } of fires) {
      const heat = Math.max(level("furnace", site), 0.6 * state.bass, banked);
      const [r, g, b] = tint("furnace", site);
      mesh.material.uniforms.tone.value.set(r, g * 0.9, b).multiplyScalar((0.4 + 15 * heat * heat) * state.gain);
      fire = Math.max(fire, heat);
    }

    // Legs: two bones from the hip to the planted foot, knee up and out.
    for (let leg = 0; leg < LEGS; leg++) {
      const [hx, hy, hz, side] = hipOf(leg);
      const { x, lift, press, planted, age, weight, beforeAt } = legs[leg];
      hip.set(hx, hy, hz).applyMatrix4(root.matrixWorld);
      const fx = hx + x, fz = side * FEET, sand = under(fx, fz);
      p.set(fx, sand + 2.7 + LIFT * lift - 2.4 * press, fz);
      feet[leg].at.set(hx + planted, under(hx + planted, fz), fz);
      feet[leg].pad.copy(p);
      feet[leg].before.set(hx + beforeAt, Number.isFinite(beforeAt) ? under(hx + beforeAt, fz) : 0, fz);
      ankle.copy(p).setY(p.y + 4.6);
      along.subVectors(ankle, hip);
      const d = clamp(along.length(), LOWER - UPPER + 4, UPPER + LOWER - 2);
      along.normalize();
      const cos = (UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d);
      pole.set(0, 1, side * 0.75).normalize();
      pole.addScaledVector(along, -pole.dot(along)).normalize();
      bend.copy(hip).addScaledVector(along, UPPER * cos).addScaledVector(pole, UPPER * Math.sqrt(Math.max(0, 1 - cos * cos)));
      hinge.crossVectors(pole, along).normalize(); // roughly fore and aft
      limbs.upper.setMatrixAt(leg, frameOf(hip, pole.subVectors(bend, hip).normalize(), hinge));
      // Column foot down: the shin is modelled from the ankle up.
      limbs.lower.setMatrixAt(leg, frameOf(ankle, pole.subVectors(bend, ankle).normalize(), hinge));
      limbs.knee.setMatrixAt(leg, frameOf(bend, up, hinge));
      // The foot stays level and settles a little off true.
      limbs.foot.setMatrixAt(leg, m.compose(p, q.setFromEuler(e.set(0.05 * Math.sin(leg * 2.1), leg * 0.7, 0.05 * Math.cos(leg * 1.3) - 0.3 * lift * (1 - legs[leg].swing))), one));
      // Stays from the hull take some of the weight.
      [[-8, 62, -5], [8, 62, -5], [-3, 58, -1], [3, 58, -1]].forEach(([ax, ay, az], k) => {
        along.set(hx + ax, ay, hz + side * az).applyMatrix4(root.matrixWorld);
        ankle.copy(bend).add(axis.set(ax * 0.2, k < 2 ? 1 : -1.5, 0));
        pole.subVectors(ankle, along);
        const long = pole.length();
        limbs.cable.setMatrixAt(leg * 4 + k, m.compose(along, q.setFromUnitVectors(up, pole.divideScalar(long)), side3.set(1, long, 1)));
      });

      const site = leg % SITES.joint;
      const work = Math.max(level("joint", site), 0.25 * Math.exp(-age / 0.3) * weight);
      const [r, g, b] = tint("joint", site), power = 0.15 + 7 * work * work;
      joints[leg * 2].at.copy(bend).setZ(bend.z + side * 5.2);
      joints[leg * 2 + 1].at.copy(hip).setZ(hip.z + side * 7);
      joints[leg * 2].colour.set(r, g, b).multiplyScalar(power);
      joints[leg * 2 + 1].colour.copy(joints[leg * 2].colour);
      // The knee lamp flashes as its own foot comes down.
      const kicks = seats.kick?.[0], kick = kicks?.[leg % Math.max(1, kicks.length)];
      const beat = Math.max(Math.exp(-age / 0.3) * weight, kick ? 0.5 * (parts[kick[0]]?.attack ?? 0) : 0);
      lanterns[leg].at.copy(bend).setY(bend.y + 9.1);
      lanterns[leg].colour.set(...LIGHTS.kick[0]).multiplyScalar(0.6 * Math.min(1, 0.4 + journey.lights) + 9 * beat);
    }
    for (const mesh of Object.values(limbs)) mesh.instanceMatrix.needsUpdate = true;
    return fire;
  }

  return { root, places, feet, steam, joints, lanterns, body: f, assign, update };
}
const AIRLESS = /* glsl */`
  uniform sampler2D uNoise;
  uniform vec4 uHaze;
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return textureLod(uNoise, (i + f + .5) / 256., 0.).r;
  }`;
