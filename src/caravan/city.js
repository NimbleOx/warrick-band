import * as THREE from "three";
import { airGLSL, dice, inAir, weathered } from "./air.js";
import { PAINT, yard } from "./build.js";
import { LIGHTS, seating, SITES } from "./cast.js";
import { SLOTS } from "./score.js";
import { LENGTH, lines } from "./walker.js";

// The city on the walker's back: terraces of houses climbing to a citadel
// and its spire, a works amidships under three funnels, battened sails, and
// lamps strung from tower to tower. Every light belongs to a family of
// instruments and has a place in pitch order along its row.
const ROWS = 64;
const KIND = { pane: 0, lamp: 1, sail: 2, banner: 3, flare: 4 };
const MELODIC = ["windows", "strings", "sails", "banners", "lanterns", "glass", "spire"];

export function createCity(scene, air, walker) {
  const rng = dice(5150);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const town = yard();
  const lights = [];
  /** A light: where it is, how it lies (across and upward half-extents) and whose it is. */
  const light = (family, site, kind, at, across, upward, key, gain = 1) =>
    lights.push({ family, site, kind, at, across, upward, key, gain, seed: rng() });
  const deckAt = (x) => lines(x).deck;

  // ── Terraces of houses ──
  // [from, to, tiers, window district for the lower tiers, and for the upper]
  const quarters = [[-11.3, -3.4, 6, 0, 1], [0.9, 6.7, 4, 2, 2], [6.7, 10.7, 2, 3, 3]];
  const wallAt = (x, tier) => lines(x).beam - 0.32 - tier * 0.44;
  const walls = [PAINT.plaster, PAINT.plaster, PAINT.clay, PAINT.chalk, PAINT.ochre];
  const tops = [];
  for (const [from, to, tiers, low, high] of quarters) {
    for (let tier = 0; tier < tiers; tier++) {
      const a = from + tier * 0.62, b = to - tier * 0.5;
      const floor = (x) => deckAt((from + to) / 2) + tier * 0.84 + (tier ? 0 : deckAt(x) - deckAt((from + to) / 2));
      const reach = (x) => wallAt(x, tier);
      // The core each terrace stands on.
      const mid = (a + b) / 2, half = Math.max(0.3, reach(mid) - 0.45);
      town.box(b - a, 0.86, 2 * half, PAINT.clay, [mid, floor(mid) + 0.43, 0], null, 0.55);
      for (const side of [1, -1]) {
        for (let x = a; x < b - 0.4;) {
          const w = Math.min(b - x, 0.5 + 0.55 * rng());
          const h = 0.74 + 0.34 * rng() + (rng() < 0.12 ? 0.5 : 0);
          const d = 0.52 + 0.2 * rng();
          const cx = x + w / 2, out = reach(cx);
          if (out > 0.5) {
            const paint = pick(walls), shade = 0.75 + 0.4 * rng();
            const cz = side * (out - d / 2), y = floor(cx);
            town.box(w - 0.03, h, d, paint, [cx, y + h / 2, cz], [0, (rng() - 0.5) * 0.06, 0], shade);
            if (rng() < 0.5) town.box(w + 0.05, 0.06, d + 0.06, paint, [cx, y + h + 0.03, cz], null, shade * 0.8);
            if (rng() < 0.1) town.dome(Math.min(w, d) * 0.42, PAINT.chalk, [cx, y + h, cz], 0.8, shade);
            if (rng() < 0.2 && tier < 2) town.box(w * 0.9, 0.02, 0.36, pick([PAINT.cloth, PAINT.indigo, PAINT.canvas]), [cx, y + h * 0.62, side * (out + 0.16)], [side * 0.35, 0, 0]);
            if (rng() < 0.14) town.box(0.07, 0.19, 0.07, PAINT.soot, [cx + (rng() - 0.5) * w * 0.7, y + (rng() < 0.5 ? h : 0) + 0.095, side * (out + 0.06 - (rng() < 0.5 ? d : 0))]);
            // Windows on the street side, a storey or two of them.
            const count = Math.max(1, Math.round(w / 0.34)), storeys = h > 0.95 ? 2 : 1;
            for (let k = 0; k < count; k++) {
              const wx = cx + (k - (count - 1) / 2) * (w - 0.16) / count;
              for (let storey = 0; storey < storeys; storey++) {
                if (rng() < 0.14) continue;
                const wy = y + (storeys === 2 ? 0.3 + storey * 0.42 : 0.46 * h + 0.04);
                light("windows", tier < 3 ? low : high, KIND.pane, [wx, wy, side * (out + 0.012)], [0.05, 0, 0], [0, 0.08, 0], wy + 0.1 * wx);
              }
            }
          }
          x += w;
        }
      }
      if (tier === tiers - 1) tops.push([mid, floor(mid) + 0.86, b - a, 2 * half]);
    }
  }

  // ── The citadel and its spire ──
  const [cx, cy] = tops[0];
  const spireX = cx - 0.3;
  town.box(2.3, 1.5, 1.7, PAINT.chalk, [spireX, cy + 0.75, 0], null, 0.82);
  for (let k = 0; k < 7; k++) for (const side of [1, -1]) town.box(0.2, 0.2, 0.12, PAINT.chalk, [spireX - 1.02 + k * 0.34, cy + 1.6, side * 0.8], null, 0.78);
  const spireBase = cy + 1.5, spireTop = spireBase + 9.4;
  town.drum(0.42, 0.84, 9.4, PAINT.plaster, [spireX, spireBase, 0], null, 8, 0.86);
  for (const [f, r] of [[0.3, 0.92], [0.62, 0.78], [0.9, 0.66]]) town.drum(r, r - 0.1, 0.14, PAINT.brass, [spireX, spireBase + 9.4 * f, 0], null, 8, 0.7);
  town.drum(0.54, 0.46, 0.5, PAINT.iron, [spireX, spireTop, 0], null, 8);
  town.drum(0.03, 0.56, 0.95, PAINT.brass, [spireX, spireTop + 0.5, 0], null, 8, 0.7);
  town.spar([spireX, spireTop + 1.35, 0], [spireX, spireTop + 2.6, 0], 0.03, PAINT.iron, 0.4, 4);
  const spires = [[spireX, spireBase, 9.2, 0.84, 0.44, 48]];
  // A lesser tower over the mid town and the light at the bow.
  const [mx, my] = tops[1];
  town.drum(0.3, 0.46, 5, PAINT.clay, [mx - 1.1, my, 0], null, 8, 0.9);
  town.dome(0.38, PAINT.brass, [mx - 1.1, my + 5, 0], 1.3, 0.7);
  town.spar([mx - 1.1, my + 5.4, 0], [mx - 1.1, my + 6.3, 0], 0.025, PAINT.iron, 0.4, 4);
  spires.push([mx - 1.1, my, 4.9, 0.46, 0.31, 28]);
  town.dome(1.05, PAINT.ochre, [mx + 0.75, my, 0], 0.82, 0.9);
  town.drum(1.1, 1.1, 0.3, PAINT.chalk, [mx + 0.75, my - 0.05, 0], null, 12, 0.8);
  const bowX = 11.5, bowY = deckAt(bowX);
  town.drum(0.2, 0.34, 2.9, PAINT.chalk, [bowX, bowY, 0], null, 8, 0.85);
  town.drum(0.3, 0.26, 0.34, PAINT.iron, [bowX, bowY + 2.9, 0], null, 8);
  town.drum(0.02, 0.32, 0.5, PAINT.brass, [bowX, bowY + 3.24, 0], null, 8, 0.7);
  spires.push([bowX, bowY, 2.8, 0.34, 0.21, 16]);
  spires.forEach(([x, y, height, wide, narrow, count], site) => {
    for (let k = 0; k < count; k++) {
      const f = (k + 0.5) / count, a = k * 2.4, r = wide + (narrow - wide) * f + 0.012;
      const out = [Math.cos(a), 0, Math.sin(a)];
      light("spire", site, KIND.pane, [x + out[0] * r, y + 0.4 + f * (height - 0.7), out[2] * r],
        [-out[2] * 0.055, 0, out[0] * 0.055], [0, 0.1, 0], f, 1.3);
    }
  });

  // ── The works amidships: an engine house under three funnels ──
  const worksY = deckAt(-1.4);
  town.box(3.3, 1.8, 4.4, PAINT.iron, [-1.4, worksY + 0.9, 0], null, 1.25);
  town.box(2.7, 0.7, 2.1, PAINT.rust, [-1.4, worksY + 2.15, 0], null, 0.9);
  const stacks = [[-2.4, 0, 4.5], [-1.4, 0.75, 3.7], [-0.5, -0.75, 3.1]].map(([x, z, height], site) => {
    const foot = [x, worksY + 2.4, z], head = [x - 0.6, worksY + 2.4 + height, z];
    town.spar(foot, head, 0.34, PAINT.soot, 0.82, 10, 1.6);
    town.spar([x - 0.5, worksY + 2.4 + height * 0.84, z], head, 0.4, PAINT.brass, 0.94, 10, 0.55);
    light("smoke", site, KIND.lamp, [head[0], head[1] + 0.12, z], [0.5, 0, 0], [0, 0.5, 0], 0, 0.8);
    return { at: new THREE.Vector3(...head), colour: [0.5, 0.45, 0.42], level: 0 };
  });
  // Glazed galleries along the engine house, and the stern gallery.
  for (const [site, side] of [[0, 1], [1, -1]]) {
    for (let k = 0; k < 14; k++) {
      const x = -2.9 + k * 0.23;
      light("glass", site, KIND.pane, [x, worksY + 1.05, side * 2.215], [0.09, 0, 0], [0, 0.46, 0], k, 0.9);
      town.box(0.035, 1, 0.04, PAINT.brass, [x + 0.115, worksY + 1.05, side * 2.21], null, 0.5);
    }
  }
  for (let k = 0; k < 16; k++) {
    const z = -1.9 + (k % 8) * 0.543, row = k >> 3;
    light("glass", 2, KIND.pane, [-LENGTH - 0.04, 4.95 + row * 0.56, z], [0, 0, 0.2], [0, 0.2, 0], k % 8 + row * 0.5, 0.9);
  }
  town.box(0.12, 1.5, 4.5, PAINT.timber, [-LENGTH + 0.03, 5.23, 0], null, 0.9);

  // ── Battened sails ──
  const masts = [
    [9.5, 0, 10, 3.6, [-1, 0, 0.14]], [6.4, 2.2, 8.8, 3, [-0.96, 0, 0.28]],
    [-3.8, -2.3, 10.4, 3.2, [0.95, 0, -0.3]], [-11.3, 0, 8.4, 3.6, [-1, 0, -0.1]],
  ].map(([x, z, height, width, lie], site) => {
    const base = deckAt(x) + (site === 1 || site === 2 ? 0.9 : 0);
    town.spar([x, base - 0.6, z], [x + lie[0] * 0.25, base + height, z + lie[2] * 0.25], 0.11, PAINT.timber, 0.5, 6);
    // One cloth from boom to yard, wider aloft, with a batten at every seam.
    const panels = 9, tall = (height - 2.6) / panels;
    const yaw = Math.atan2(-lie[2], lie[0]);
    const place = (along, y) => [x + lie[0] * along, y, z + lie[2] * along];
    for (let k = 0; k < panels; k++) {
      const f = (k + 0.5) / panels;
      const w = width * (0.72 + 0.28 * f);
      const y = base + 1.5 + k * tall;
      const centre = place(w / 2 - 0.2 * w, y + tall / 2);
      town.box(w, tall * 0.99, 0.03, PAINT.tanbark, centre, [0, yaw, 0], 0.85 + 0.3 * rng());
      town.box(w + 0.14, 0.06, 0.08, PAINT.timber, [centre[0], y, centre[2]], [0, yaw, 0]);
      for (const face of [1, -1]) {
        light("sails", site, KIND.sail, [centre[0] - lie[2] * 0.03 * face, centre[1], centre[2] + lie[0] * 0.03 * face],
          [lie[0] * w / 2, 0, lie[2] * w / 2], [0, tall * 0.47, 0], f);
      }
    }
    const peak = base + 1.5 + panels * tall;
    town.spar(place(-0.2 * width - 0.1, peak - 0.02), place(0.8 * width + 0.1, peak + 0.7), 0.06, PAINT.timber, 0.6, 5);
    return [x + lie[0] * 0.25, base + height, z + lie[2] * 0.25];
  });

  // ── Lamps strung from tower to tower ──
  const hang = (site, a, b, count, sag) => {
    let last = null;
    for (let k = 0; k <= count + 1; k++) {
      const f = k / (count + 1);
      const at = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - sag * 4 * f * (1 - f), a[2] + (b[2] - a[2]) * f];
      if (last) town.spar(last, at, 0.012, PAINT.soot, 1, 3);
      if (k && k <= count) light("strings", site, KIND.lamp, [at[0], at[1] - 0.09, at[2]], [0.3, 0, 0], [0, 0.3, 0], f);
      last = at;
    }
  };
  hang(0, [spireX, spireTop + 0.3, 0], masts[0], 34, 3);
  hang(1, [spireX, spireBase + 6.6, 0], masts[2], 16, 0.9);
  hang(2, [mx - 1.1, my + 5.3, 0], [bowX, bowY + 3.3, 0], 22, 1.3);
  hang(3, [spireX, spireBase + 5, 0], masts[3], 14, 0.7);

  // ── Paper lanterns along the galleries ──
  const row = (site, from, to, side, count) => {
    for (let k = 0; k < count; k++) {
      const f = (k + 0.5) / count, x = from + (to - from) * f;
      const z = side * (lines(x).beam + 0.3), y = deckAt(x) + 0.52 - 0.12 * Math.sin(Math.PI * ((f * 4) % 1));
      town.box(0.1, 0.14, 0.1, PAINT.cloth, [x, y, z], null, 0.5);
      light("lanterns", site, KIND.lamp, [x, y, z], [0.34, 0, 0], [0, 0.34, 0], f);
    }
    town.spar([from, deckAt(from) + 0.66, side * (lines(from).beam + 0.3)], [to, deckAt(to) + 0.66, side * (lines(to).beam + 0.3)], 0.012, PAINT.soot, 1, 3);
  };
  row(0, 0.8, 10.2, 1, 24);
  row(1, 0.8, 10.2, -1, 24);
  row(2, -11.7, -3.2, 1, 22);
  row(3, -11.7, -3.2, -1, 22);
  for (let k = 0; k < 18; k++) {
    const a = k / 18 * Math.PI * 2;
    light("lanterns", 4, KIND.lamp, [mx + 0.75 + 1.14 * Math.cos(a), my + 0.34, 1.14 * Math.sin(a)], [0.3, 0, 0], [0, 0.3, 0], k / 18);
  }

  // ── Banners down the walls ──
  const banners = (site, x0, x1, y, z, count, facing) => {
    for (let k = 0; k < count; k++) {
      const f = (k + 0.5) / count, x = x0 + (x1 - x0) * f;
      const across = facing ? [0, 0, 0.12] : [0.12, 0, 0];
      light("banners", site, KIND.banner, facing ? [x, y, z + (f - 0.5) * 1.6] : [x, y, z], across, [0, -1.35 - 0.3 * Math.sin(k * 1.7), 0], f);
    }
    if (facing) town.box(0.05, 0.05, 1.9, PAINT.timber, [x0, y + 0.02, z]);
    else town.box(Math.abs(x1 - x0) + 0.3, 0.05, 0.05, PAINT.timber, [(x0 + x1) / 2, y + 0.02, z]);
  };
  const deckA = deckAt(-7.35), deckB = deckAt(3.8);
  banners(0, -9.3, -5.3, deckA + 0.84 * 4 - 0.06, wallAt(-7.3, 3) + 0.05, 13, false);
  banners(1, -9.3, -5.3, deckA + 0.84 * 4 - 0.06, -wallAt(-7.3, 3) - 0.05, 13, false);
  banners(2, 2.3, 5.6, deckB + 0.84 * 2 - 0.06, wallAt(3.8, 1) + 0.05, 11, false);
  banners(3, 2.3, 5.6, deckB + 0.84 * 2 - 0.06, -wallAt(3.8, 1) - 0.05, 11, false);
  banners(4, spireX + 1.18, spireX + 1.18, cy + 1.46, 0, 9, true);

  // ── Lamps at the machinery, and the signal mirrors ──
  const { places } = walker;
  places.piston.forEach(([x, y, z, side], site) => light("piston", site, KIND.lamp, [x + 0.36, y + 0.9, z + side * 0.32], [0.55, 0, 0], [0, 0.55, 0], 0, 1.4));
  places.hammer.forEach(([x, y, z], site) => light("hammer", site, KIND.lamp, [x + 0.52, y + 0.36, z], [0.5, 0, 0], [0, 0.5, 0], 0, 1.5));
  places.wheel.forEach(([x, y, z, side], site) => light("wheel", site, KIND.lamp, [x, y, z + side * 0.3], [0.3, 0, 0], [0, 0.3, 0], 0));
  places.chime.forEach(([x, y, z], site) => light("chime", site, KIND.lamp, [x, y - 0.05, z], [0.3, 0, 0], [0, 0.3, 0], 0, 1.2));
  const mirrors = [[bowX + 0.1, bowY + 3.5, 0], [spireX, spireTop + 0.3, 0], [mx - 1.1, my + 4.95, 0], masts[3]];
  mirrors.forEach((at, site) => {
    town.add(new THREE.CircleGeometry(0.26, 10), PAINT.chalk, [at[0] + 0.04, at[1] + 0.3, at[2]], [0, Math.PI / 2, 0]);
    light("flare", site, KIND.flare, [at[0], at[1] + 0.3, at[2]], [2.6, 0, 0], [0, 2.6, 0], 0);
  });

  // ── People, for scale: on the rails, the terraces and the galleries ──
  for (let k = 0; k < 190; k++) {
    const x = -11.8 + 22.8 * rng(), side = rng() < 0.5 ? 1 : -1;
    const z = side * (lines(x).beam - 0.1 - 0.22 * rng());
    const y = deckAt(x);
    const tall = 0.15 + 0.04 * rng();
    town.box(0.05, tall, 0.05, pick([PAINT.indigo, PAINT.soot, PAINT.cloth, PAINT.canvas]), [x, y + tall / 2, z]);
    town.box(0.04, 0.04, 0.04, PAINT.clay, [x, y + tall + 0.02, z]);
  }

  const stone = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.04 }), air, weathered);
  const mesh = new THREE.Mesh(town.fuse(), stone);
  mesh.castShadow = mesh.receiveShadow = true;
  walker.root.add(mesh);

  // ── Every light in two draws: solid ones (panes, banners), then glows ──
  for (const family of new Set(lights.map((l) => l.family))) {
    for (let site = 0; site < SITES[family]; site++) {
      const mine = lights.filter((l) => l.family === family && l.site === site).sort((a, b) => a.key - b.key);
      mine.forEach((l, i) => { l.order = i / Math.max(1, mine.length); });
    }
  }
  const levels = new Float32Array(SLOTS * ROWS);
  const levelMap = new THREE.DataTexture(levels, SLOTS, ROWS, THREE.RedFormat, THREE.FloatType);
  levelMap.needsUpdate = true;
  const uniforms = {
    ...air.uniforms, levels: { value: levelMap },
    mood: { value: new THREE.Vector4() }, // x: clock, y: every light blazing, z: ambient life, w: calm
  };
  const vertexShader = /* glsl */`
    attribute vec3 at, across, upward, tint;
    attribute vec4 lookup; // row, slot, kind, seed
    uniform sampler2D levels;
    uniform vec4 mood;
    varying vec3 airPos, colour;
    varying vec2 st;
    varying float kind, level;
    void main() {
      kind = lookup.z;
      st = position.xy;
      float seed = lookup.w;
      float note = lookup.x < 0. ? 0. : texelFetch(levels, ivec2(int(lookup.y), int(lookup.x)), 0).r;
      // Unlit, a window is a household lamp: some are dark, all waver a little.
      float home = step(.82 - .62 * mood.z, fract(seed * 7.31)) * (.3 + .7 * fract(seed * 3.7)) * (.82 + .18 * sin(mood.x * (.7 + 2. * seed) + 40. * seed));
      level = note;
      vec3 centre = at, wide = across, tall = upward;
      vec2 uv = position.xy;
      float glow = 0.;
      if (kind < .5) {
        glow = 1.25 * home + 3.6 * note + 3. * mood.y * (.45 + .55 * fract(seed * 3.7));
      } else if (kind < 1.5) {
        glow = .035 + .05 * mood.z + 3.2 * note * note + 2.4 * mood.y;
      } else if (kind < 2.5) {
        glow = .012 + 1.1 * note + .55 * mood.y;
      } else if (kind < 3.5) {
        // A banner drops on its note and is hauled up after it.
        float out_ = clamp(.16 + 1.5 * note + .5 * mood.y, 0., 1.);
        uv.y = uv.y * .5 + .5;
        tall *= out_;
        float wave = sin(mood.x * 3.1 + 9. * seed + 4. * uv.y) * (1. - mood.w);
        centre += normalize(cross(across, upward)) * .07 * wave * uv.y * out_ + across * .3 * wave * uv.y;
        glow = .2 + 1.5 * note + .5 * mood.y;
      } else {
        glow = 5. * note * note;
      }
      colour = tint * glow;
      vec4 world = modelMatrix * vec4(centre, 1.);
      if (kind > .5 && kind < 1.5 || kind > 3.5) {
        // Lamps and mirror flashes face the lens.
        float size = length(across) * (kind > 3.5 ? 1. : .55 + .45 * min(1., note + mood.y));
        vec4 view = viewMatrix * world;
        view.xy += uv * size;
        airPos = world.xyz;
        gl_Position = projectionMatrix * view;
      } else {
        world = modelMatrix * vec4(centre + wide * uv.x + tall * uv.y, 1.);
        airPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    }`;
  const fragmentShader = (solid) => /* glsl */`
    varying vec3 airPos, colour;
    varying vec2 st;
    varying float kind, level;
    ${airGLSL}
    void main() {
      vec3 c = colour;
      if (kind < .5) {
        // Glazing bars, and brighter towards the lamp inside.
        float bars = smoothstep(.06, .12, abs(st.x)) * smoothstep(.05, .1, abs(st.y - .1));
        c *= (.35 + .65 * bars) * (1.15 - .4 * length(st - vec2(0., -.3)));
      } else if (kind < 1.5) {
        float r = length(st);
        c *= exp(-r * r * 9.) + .5 * exp(-r * r * 60.);
        if (r > 1.) discard;
      } else if (kind < 2.5) {
        // Lamplight through canvas, between the battens.
        c *= .55 + .45 * (1. - abs(st.y)) * (.7 + .3 * cos(st.x * 9.));
      } else if (kind < 3.5) {
        c *= .7 + .3 * st.y;
      } else {
        // A flash off polished brass: a core and four rays.
        vec2 p = abs(st);
        float r = length(st);
        float rays = exp(-p.y * 38.) * exp(-p.x * 3.2) + .6 * exp(-p.x * 38.) * exp(-p.y * 4.5);
        c *= exp(-r * r * 60.) * 3. + rays + .3 * exp(-r * 7.);
      }
      ${solid
        ? "gl_FragColor = vec4(throughAir(c, airPos, .45), 1.);"
        : "gl_FragColor = vec4(throughAir(c, airPos, .3) - throughAir(vec3(0.), airPos, .3), 1.);"}
    }`;
  const quad = new THREE.PlaneGeometry(2, 2);
  const draw = (list, solid) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.attributes.position);
    const n = list.length;
    const put = (name, size, read) => {
      const data = new Float32Array(n * size);
      list.forEach((l, i) => data.set(read(l), i * size));
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(data, size));
    };
    put("at", 3, (l) => l.at);
    put("across", 3, (l) => l.across);
    put("upward", 3, (l) => l.upward);
    put("tint", 3, () => [0, 0, 0]);
    put("lookup", 4, (l) => [-1, 0, l.kind, l.seed]);
    geometry.instanceCount = n;
    const material = new THREE.ShaderMaterial({
      uniforms, vertexShader, fragmentShader: fragmentShader(solid), side: THREE.DoubleSide,
      ...(solid ? {} : { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = solid ? 0 : 4;
    walker.root.add(mesh);
    return { list, geometry };
  };
  const solid = draw(lights.filter((l) => l.kind === KIND.pane || l.kind === KIND.banner), true);
  const glows = draw(lights.filter((l) => l.kind !== KIND.pane && l.kind !== KIND.banner), false);

  // ── Searchlights: one turning on the spire, one sweeping from the bow ──
  const cone = new THREE.CylinderGeometry(0.12, 5.2, 78, 24, 1, true).translate(0, -39, 0).rotateZ(-Math.PI / 2);
  const beams = [[spireX, spireTop + 0.25, 0], [bowX, bowY + 3.05, 0]].map((at, i) => {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...air.uniforms, power: { value: new THREE.Vector4() } },
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true,
      vertexShader: /* glsl */`
        varying vec3 airPos, facing, toEye;
        varying float along;
        void main() {
          along = -position.x / 78.;
          vec4 world = modelMatrix * vec4(position, 1.);
          airPos = world.xyz;
          facing = normalize(mat3(modelMatrix) * normal);
          toEye = cameraPosition - world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 airPos, facing, toEye;
        varying float along;
        uniform vec4 power;
        ${airGLSL}
        void main() {
          // Brightest through the middle of the shaft, gone at its skin.
          float core = pow(abs(dot(normalize(facing), normalize(toEye))), 2.2);
          float reach = (1. - along) * (1. - along) * smoothstep(0., .03, along);
          vec3 c = power.rgb * core * reach * power.a;
          gl_FragColor = vec4(throughAir(c, airPos, .25) - throughAir(vec3(0.), airPos, .25), 1.);
        }`,
    });
    const mesh = new THREE.Mesh(cone, material);
    mesh.position.set(...at);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    walker.root.add(mesh);
    return { mesh, power: material.uniforms.power.value, site: i ? 2 : 0 };
  });

  let smoke = [], leads = [];
  function assign(cast, tracks, score) {
    const seats = {};
    const wide = cast.findIndex((part) => part.wide);
    for (const family of Object.keys(SITES)) {
      seats[family] = seating(cast, family);
      // A lone instrument plays every district at once.
      if (wide >= 0 && MELODIC.includes(family)) seats[family] = seats[family].map((_, site) => [[wide, site, SITES[family]]]);
    }
    for (const { list, geometry } of [solid, glows]) {
      const tint = geometry.attributes.tint, lookup = geometry.attributes.lookup;
      list.forEach((l, i) => {
        const here = seats[l.family]?.[l.site] ?? [];
        const seat = here[i % Math.max(1, here.length)];
        let colour = LIGHTS[l.family][l.site % LIGHTS[l.family].length], row = -1, slot = 0;
        if (seat) {
          const [track, turn] = seat;
          row = track;
          colour = wide >= 0 && MELODIC.includes(l.family) ? LIGHTS[l.family][0] : cast[track].colour;
          const size = score?.lines[track]?.count ?? 1;
          slot = tracks[track].kind === "hits" ? turn : Math.min(size - 1, Math.floor(l.order * size));
        }
        // Windows nobody plays are still homes: warm, and dimmer.
        const g = l.gain * (seat || l.kind !== KIND.pane ? 1 : 0.8);
        tint.setXYZ(i, colour[0] * g, colour[1] * g, colour[2] * g);
        lookup.setXY(i, row, slot);
      });
      tint.needsUpdate = lookup.needsUpdate = true;
    }
    leads = seats.spire.map((here) => here[0]?.[0] ?? -1);
    smoke = seats.smoke.map((here) => here[0]?.[0] ?? -1);
    smoke.forEach((track, site) => { stacks[site].colour = track < 0 ? [0.5, 0.45, 0.42] : cast[track].colour; });
  }

  function update({ parts, journey, time, calm, mids, busy }) {
    levels.fill(0);
    for (let row = 0; row < Math.min(ROWS, parts.length); row++) {
      // A note also warms the lamps either side of its own.
      const { slots } = parts[row];
      for (let s = 0; s < SLOTS; s++) levels[row * SLOTS + s] = Math.max(slots[s], 0.38 * (slots[s - 1] ?? 0), 0.38 * (slots[s + 1] ?? 0));
    }
    levelMap.needsUpdate = true;
    // More households light their lamps as the sun goes, and with the music.
    const evening = Math.min(1, 0.12 + 0.95 * journey.dusk + 0.4 * journey.dust + (calm ? 0 : 0.1 * busy + 0.2 * mids));
    uniforms.mood.value.set(time, journey.blaze, evening, calm ? 1 : 0);
    smoke.forEach((track, site) => { stacks[site].level = track < 0 ? 0 : parts[track]?.level ?? 0; });
    // The beams show in dust and dusk, burn with the lead and blaze at the storm.
    const murk = 0.12 + 0.6 * journey.dust + 0.55 * journey.dusk ** 2;
    beams.forEach(({ mesh, power, site }, i) => {
      const track = leads[site];
      const play = track >= 0 ? parts[track]?.level ?? 0 : 0;
      const colour = LIGHTS.spire[site];
      power.set(colour[0], colour[1] * 0.92, colour[2] * 0.8, murk * (0.1 + 1.1 * play + 1.5 * journey.blaze));
      if (i) mesh.rotation.set(0, Math.PI + (calm ? 0.3 : 0.55 * Math.sin(time * 0.43)), 0.07 + 0.03 * Math.sin(time * 0.31));
      else mesh.rotation.set(0, calm ? 2.2 : time * 0.32, 0.06);
    });
  }

  return {
    assign, update, stacks,
    /** What the pads are playing, for the sky: up to three [r, g, b, level]. */
    washes: () => stacks.filter((_, site) => smoke[site] >= 0).map(({ colour, level }) => [...colour, level]),
    dispose() {
      levelMap.dispose();
      quad.dispose();
      cone.dispose();
    },
  };
}
