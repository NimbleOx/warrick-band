import * as THREE from "three";
import { ROWS, SAMPLES, SPAN, SUN, profile } from "./painting.js";

const SEGMENTS = 12;
const STRIDE = 20;

// What each pigment takes out of the light, per unit of ink. The ink is a
// pine-soot black that greys towards blue; the rest are the mineral colours
// of a blue-and-green landscape, and only show once the dawn reaches them.
const PIGMENTS = [
  [1.0, 0.985, 0.94], // ink
  [1.0, 0.66, 0.34], // indigo
  [0.92, 0.46, 0.6], // malachite
  [0.4, 0.6, 1.0], // ochre
  [1.1, 0.7, 0.98], // pine
  [0.72, 0.36, 0.9], // spring green
  [0.1, 0.92, 1.08], // vermilion
  [0.08, 0.46, 0.8], // peach
  [0.92, 0.56, 0.34], // water
];

const vertex = /* glsl */`
  attribute vec4 aA, aB, aT, aL, aX;
  uniform float uStep, uSps, uTime, uDepth, uSway, uWave, uSlow;
  varying vec2 vQ, vPage;
  varying vec4 vT, vL, vX;
  varying float vLen;
  void main() {
    float age = (uStep - aT.x) * uSps;
    float drawn = aT.y * uSps;
    // Not yet played, or a note that only wetted a place and has dried.
    if (age < 0. || (aT.w <= 0. && age > drawn + 6.)) {
      gl_Position = vec4(2., 2., 2., 1.);
      return;
    }
    float brush = aL.x;
    vec2 p0 = aA.xy, p1 = aA.zw, p2 = aB.xy;
    float sway = aX.x * uSway;
    vec2 wind = sway * vec2(sin(uTime * .9 + aL.y * 40. + p0.x * .5), .3 * cos(uTime * .7 + aL.y * 20.));
    p1 += wind * .5;
    p2 += wind;
    if (aX.w > .5) {
      float bob = uWave * sin(uTime * 1.1 + p0.x * 1.7 + p0.y * 5.);
      p0.y += bob; p1.y += bob; p2.y += bob;
    }
    if (brush > 8.5) {
      float drift = .7 * sin(uTime * .045 + aL.y * 6.283) + uTime * .012 * (aL.y - .5);
      p0.x += drift; p1.x += drift; p2.x += drift;
    }
    float hw = aB.w;
    float len = max(1e-4, .5 * (length(p1 - p0) + length(p2 - p1) + length(p2 - p0)));
    float wet = exp(-max(age - drawn, 0.) * uSlow / 1.6);
    // Room around the stroke for whatever leaves it: a bleed, a splash,
    // a ring running out across the water.
    float pad = 1.3;
    if (brush > 2.5 && brush < 3.5) pad = 1.35 + 1.5 * aX.y * step(.03, wet);
    else if (brush > 7.5 && brush < 8.5) pad = 1.25 + step(.02, wet) * (2.4 + 15. * aX.y * (1. - exp(-max(age, 0.) * 1.5)));
    else if (brush < .5) pad = 1.7;
    else if (brush > 5.5 && brush < 6.5) pad = 1.08;
    float s = mix(-pad * hw, len + pad * hw, position.x);
    float u = clamp(s / len, 0., 1.);
    vec2 P = mix(mix(p0, p1, u), mix(p1, p2, u), u);
    vec2 T = mix(p1 - p0, p2 - p1, u);
    if (dot(T, T) < 1e-9) T = p2 - p0;
    T = dot(T, T) < 1e-9 ? vec2(1., 0.) : normalize(T);
    vec2 page = P + T * (s - u * len) + vec2(-T.y, T.x) * position.y * pad * hw;
    gl_Position = projectionMatrix * viewMatrix * vec4(page * (1. - aB.z / uDepth), aB.z, 1.);
    vQ = vec2(s / hw, position.y * pad);
    vLen = len / hw;
    vPage = page;
    vT = vec4(age, drawn, aT.z, aT.w);
    vL = aL;
    vX = aX;
  }`;

const common = /* glsl */`
  uniform sampler2D uNoise;
  uniform float uSlow, uDry;
  varying vec2 vQ, vPage;
  varying vec4 vT, vL, vX;
  varying float vLen;
  float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
`;

const fragment = /* glsl */`
  ${common}
  uniform sampler2D uRidge;
  uniform float uBase[${ROWS}];
  uniform vec3 uPigment[9];
  uniform float uFlood, uBleed, uWetGain, uAir, uScale;
  uniform vec2 uSun;

  // A ridge is a stencil: crisp along the crest, emptying into mist below.
  float ridge(float row, vec2 p) {
    float top = texture2D(uRidge, vec2(p.x / ${SPAN.toFixed(1)} + .5, (row + .5) / ${ROWS}.)).r;
    top += (texture2D(uNoise, vec2(p.x * .31, row * .17)).g - .5) * .09;
    float base = uBase[int(row + .5)];
    float rise = top - base;
    float g = clamp((p.y - base) / max(rise, .05), 0., 1.);
    return smoothstep(top + .015, top - .045, p.y) * mix(.05, 1., pow(g, 1.45)) * smoothstep(.2, .5, rise);
  }

  void main() {
    float age = vT.x, drawn = vT.y, ink = vT.z, keep = vT.w;
    float brush = vL.x, seed = vL.y;
    float L = vLen;
    vec2 q = vQ;
    float u = clamp(q.x / max(L, 1e-3), 0., 1.);
    float fine = max(fwidth(q.y), 1e-4);          // one pixel, in half-widths
    float f = clamp(fine * 1.1, .1, 1.5);
    // A fan opens needle by needle; everything else follows the brush.
    float lead = u;
    if (brush > 5.5 && brush < 6.5) lead = clamp(atan(q.y, max(q.x, 1e-3)) / 2.8 + .5, 0., 1.);
    float local = age - lead * drawn;
    if (local < 0.) discard;
    float front = smoothstep(0., .04 + .05 * drawn, local);
    float wet = exp(-local * uSlow / (brush > .5 && brush < 1.5 ? 2.6 : 1.5)) * (1. - uDry);
    float bleed = uBleed * (1. - exp(-local * uSlow * 1.4));
    float cap = length(vec2(q.x - clamp(q.x, 0., L), q.y));
    vec4 coarse = texture2D(uNoise, vPage * .09 + seed);
    vec4 grain = texture2D(uNoise, vPage * .47 + seed * 3.);
    float a = 0., loose = 0.;

    if (brush < .5) {
      // A line: the tip lands heavy, travels, and lifts away to a point.
      float shape = vX.y;
      float lift = mix(1.2, .3, smoothstep(.04, 1., u)) * (.7 + .3 * smoothstep(0., .08, u));
      float press = texture2D(uNoise, vec2(q.x * .0045 + seed * 9., seed * 3.)).b;
      float taper = mix(lift, 1. - .14 * sin(u * 3.14159), shape) * (.85 + .3 * grain.g) * (.72 + .56 * press);
      float d = length(vec2(q.x - clamp(q.x, 0., L), q.y / taper));
      float edge = 1. + bleed * (.2 + coarse.b);
      a = smoothstep(edge + f, edge - f, d) * min(1., 1.5 / max(fine, 1.));
      a *= 1. + .7 * exp(-q.x / 3.) * (1. - shape * .6);
      a *= .74 + .4 * texture2D(uNoise, vec2(q.x * .009 + seed * 5., seed * 7.)).a;
      float streak = texture2D(uNoise, vec2(q.x * .02, q.y * .3 + seed * 7.)).r;
      a *= mix(1., smoothstep(.3, .56, streak), smoothstep(.55, 1., u) * (1. - shape) * step(6., L));
    } else if (brush < 1.5) {
      // A wash: soft, blotchy, pooled at its rim, with the odd backrun.
      // A soft wash is a lens that thins out at both ends.
      float lens = length(vec2((q.x - L * .5) / (L * .5 + 1.), q.y));
      float e = mix(cap + (coarse.r - .5) * .55 + (grain.g - .5) * .16, lens + (coarse.r - .5) * .3, step(.5, vX.y));
      // One side of the brush leaves a firmer edge than the other.
      float firm = mix(.42, .8, step(0., q.y * (seed - .5)) * (1. - vX.y));
      float hairs = texture2D(uNoise, vec2(q.x * .007 + seed * 3., q.y * .2 + seed * 5.)).r;
      float body = smoothstep(1.05, mix(firm, -.1, vX.y), e) * (.84 + .32 * hairs);
      float rim = smoothstep(.5, .86, e) * smoothstep(1.06, .9, e) * (1. - vX.y);
      float bloom = smoothstep(.66, .74, coarse.a) * smoothstep(.4, .7, grain.b);
      a = body * (.68 + .62 * coarse.g) * (1. - .3 * bloom) + rim * .3;
      a += .3 * wet * smoothstep(1.05 + bleed * 1.6 * (.3 + coarse.b), .95, e) * (1. - body);
    } else if (brush < 2.5) {
      // Dry bristle: the hairs part as the brush empties and skip the
      // high points of the paper.
      float load = 1. - smoothstep(.08, 1., u) * (.45 + .55 * vX.y);
      float hairs = texture2D(uNoise, vec2(q.x * .011 + seed * 3., q.y * .4 + seed * 11.)).r;
      float gate = mix(.82, .04, load);
      float streak = smoothstep(gate, gate + .17, hairs * .68 + grain.a * .32 + .16 * (1. - abs(q.y)));
      float taper = mix(1., .6, u) * (.9 + .2 * coarse.g);
      float d = length(vec2(q.x - clamp(q.x, 0., L), q.y / taper));
      a = smoothstep(1. + f, 1. - f, d) * streak * (1. + .5 * exp(-q.x / 2.5));
    } else if (brush < 3.5) {
      // A drop: a ragged pool with a dark rim, and beads thrown clear of it.
      vec2 c = vec2(q.x - clamp(q.x, 0., L), q.y);
      float r = length(c);
      float wobble = texture2D(uNoise, c / max(r, 1e-3) * .011 + seed * 5.).g;
      float edge = .92 + (wobble - .5) * .5 * (.1 + vX.y) + bleed * vX.y * (.5 + 1.5 * coarse.b);
      float soft = f + .06 + .25 * bleed * vX.y;
      a = smoothstep(edge + soft, edge - soft, r) * (.74 + .4 * coarse.g);
      a += .32 * smoothstep(edge - .42, edge - .1, r) * smoothstep(edge + .06, edge - .08, r);
      if (vX.y > .3) {
        float around = atan(c.y, c.x) / 6.2832 + .5;
        float cell = floor(around * 10.);
        float h1 = hash(cell + seed * 77.), h2 = hash(cell * 1.7 + seed * 31.);
        float out_ = (1.3 + 1.25 * h1 * vX.y) * smoothstep(0., .13, age);
        float where = ((cell + .5 + (h2 - .5) * .6) / 10. - .5) * 6.2832;
        vec2 dir = vec2(cos(where), sin(where));
        vec2 dd = c - out_ * dir;
        float bead = length(vec2(dot(dd, dir) / (1. + 1.4 * h1), dot(dd, vec2(-dir.y, dir.x)))) / (.06 + .13 * h2);
        loose = smoothstep(1.15, .6, bead) * step(.3, h2) * (.22 + .78 * wet);
      }
    } else if (brush < 4.5) {
      // Spatter: beads strung along the flick, thickest where it left the brush.
      a = smoothstep(.8, .3, length(q - vec2(.3, 0.))) * .8;
      vec2 g = vec2(q.x * .85, q.y * 2.3) + seed * 13.;
      vec2 id = floor(g), w = fract(g) - .5;
      vec4 h = texture2D(uNoise, (id + .5) / 256.);
      float along = q.x / max(L, 1.);
      float there = step(.2 + .65 * along + .35 * abs(q.y), h.r + .12);
      float bead = length((w - (h.gb - .5) * .5) * vec2(.6, 1.)) / (.07 + .26 * h.a * (1. - .6 * along));
      loose = smoothstep(1.1, .6, bead) * there * step(0., q.x) * step(q.x, L);
      a += loose;
      loose = 0.;
    } else if (brush < 5.5) {
      // A leaf in one stroke: press, pull, lift.
      float wide = pow(sin(3.14159 * pow(u, .6)), .85);
      float d = abs(q.y) / max(wide, .03);
      float hairs = texture2D(uNoise, vec2(q.x * .03 + seed * 3., q.y * .35 + seed * 5.)).r;
      a = smoothstep(1. + f / max(wide, .2), 1. - f / max(wide, .2), d) * step(0., q.x) * step(q.x, L);
      a *= mix(1., smoothstep(.34, .6, hairs), smoothstep(.68, 1., u));
    } else if (brush < 6.5) {
      // Pine needles: a wheel of spokes from one point, each its own length.
      float r = length(q) / L;
      float t = atan(q.y, max(q.x, 1e-3)) * 6.5 / 1.5708;
      float spoke = floor(t + .5);
      float h = hash(spoke + seed * 91.);
      float reach = .6 + .4 * h;
      float off = r * L * abs(sin((t - spoke) * 1.5708 / 6.5));
      float thick = .034 * (1.15 - .8 * r / reach) + fine * .5;
      a = smoothstep(thick + fine * .7, thick - fine * .7, off) * step(r, reach) * step(abs(spoke), 5.5) * step(0., q.x);
      a *= min(1., .9 / max(fine * 8., 1.) + .35);
      a = max(a, smoothstep(.1, .04, r));
    } else if (brush < 7.5) {
      // A bird: two wing strokes that lift on the note and settle.
      float x = (q.x / L - .5) * 2.;
      float lift = .55 + .7 * wet;
      float yc = (-.55 + 1.15 * pow(abs(x), .75)) * lift;
      float thick = .2 * (1. - pow(abs(x), 1.5)) + .05;
      a = smoothstep(thick + f, thick - f, abs(q.y - yc)) * step(abs(x), 1.);
    } else {
      // A touch on the water: the dash stays, the ring runs out and fades.
      a = smoothstep(1. + f, 1. - f, cap) * min(1., 1.5 / max(fine, 1.));
      vec2 c = (q - vec2(L * .5, 0.)) * vec2(1., 2.7);
      float radius = L * .5 + 1.6 + 15. * vX.y * (1. - exp(-local * 1.5));
      float band = .4 + .045 * radius;
      loose = smoothstep(band + f, band - f, abs(length(c) - radius)) * .42 * wet * wet * (.6 + .6 * uAir)
        * min(1., 1.2 / max(fine, 1.));
    }

    float stencil = vL.z > -.5 ? ridge(vL.z, vPage) : 1.;
    a = a * mix(stencil, 1., (brush > 2.5 && brush < 3.5 ? .5 : 0.) * wet) + loose;
    a *= front;
    if (a < .002) discard;
    float density = ink * a * (keep + vX.z * wet * uWetGain);

    // Colour runs outward from the sun through whatever ink it meets.
    float tint = mod(vL.w, 16.);
    float reach = uFlood * 27.;
    float lit = step(.001, uFlood) * smoothstep(reach, reach - 5., length((vPage - uSun) * vec2(1., 1.2)) + (coarse.r - .5) * 6.);
    lit = max(lit, step(15.5, vL.w));
    vec3 pigment = mix(uPigment[0], uPigment[int(tint + .5)], .82 * lit);
    gl_FragColor = vec4(pigment * density, wet * a * .7) * uScale;
  }`;

const mistFragment = /* glsl */`
  ${common}
  uniform float uTime, uMist;
  void main() {
    float age = vT.x, drawn = vT.y;
    float L = vLen;
    float u = clamp(vQ.x / max(L, 1e-3), 0., 1.);
    float local = age - u * drawn;
    if (local < 0.) discard;
    float wet = exp(-local * uSlow / 3.) * (1. - uDry);
    vec2 c = vec2((vQ.x - L * .5) / (L * .5 + 1.), vQ.y / 1.3);
    vec2 p = vPage * vec2(.045, .16);
    float wisp = texture2D(uNoise, p + vec2(uTime * .006, vL.y)).r * .6
      + texture2D(uNoise, p * 2.7 - vec2(uTime * .011, vL.y * 3.)).g * .4;
    float a = smoothstep(1., .2, length(c) + (wisp - .5) * .8);
    float level = vT.z * (vT.w + vX.z * wet) * (.8 + .5 * uMist);
    gl_FragColor = vec4(0., 0., 0., min(.94, a * level * smoothstep(0., .4, local)));
  }`;

function ribbon() {
  const points = [], faces = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    points.push(i / SEGMENTS, -1, 0, i / SEGMENTS, 1, 0);
    if (i) faces.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
  }
  return { position: new THREE.Float32BufferAttribute(points, 3), index: faces };
}

function noiseTexture() {
  let seed = 9173;
  const data = Uint8Array.from({ length: 256 * 256 * 4 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  });
  const texture = new THREE.DataTexture(data, 256, 256, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

/** The ink: five instanced sheets from far to near, mist between the ink. */
export function createInk() {
  const scene = new THREE.Scene();
  const noise = noiseTexture();
  const ridges = new THREE.DataTexture(new Uint16Array(SAMPLES * ROWS), SAMPLES, ROWS, THREE.RedFormat, THREE.HalfFloatType);
  ridges.magFilter = ridges.minFilter = THREE.LinearFilter;
  const uniforms = {
    uStep: { value: 0 }, uSps: { value: 0.1 }, uTime: { value: 0 }, uDepth: { value: 80 },
    uSway: { value: 1 }, uWave: { value: 0 }, uSlow: { value: 1 }, uDry: { value: 0 },
    uNoise: { value: noise }, uRidge: { value: ridges }, uBase: { value: Array(ROWS).fill(0) },
    uPigment: { value: PIGMENTS.map((p) => new THREE.Vector3(...p)) },
    uFlood: { value: 0 }, uBleed: { value: 0.3 }, uWetGain: { value: 1 }, uAir: { value: 0 }, uMist: { value: 0 },
    uSun: { value: new THREE.Vector2(SUN.x, SUN.y) }, uScale: { value: 1 },
  };
  const shared = { uniforms, vertexShader: vertex, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending };
  const ink = new THREE.ShaderMaterial({ ...shared, fragmentShader: fragment,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // Clear water takes ink away and leaves the wetness of the sheet alone.
  const mist = new THREE.ShaderMaterial({ ...shared, fragmentShader: mistFragment,
    blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const shape = ribbon();
  let sheets = [];

  function clear() {
    for (const mesh of sheets) {
      scene.remove(mesh);
      mesh.geometry.dispose();
    }
    sheets = [];
  }

  return {
    scene, uniforms, noise,
    /** `packed` is pack()'s five buffers; `world` the land they were composed on. */
    load(packed, world) {
      clear();
      if (!packed) return;
      const table = profile(world);
      ridges.image.data.set(Array.from(table, (y) => THREE.DataUtils.toHalfFloat(y)));
      ridges.needsUpdate = true;
      uniforms.uBase.value = world.list.map((row) => row.base);
      packed.forEach(({ data, count }, order) => {
        if (!count) return;
        const geometry = new THREE.InstancedBufferGeometry();
        geometry.setAttribute("position", shape.position);
        geometry.setIndex(shape.index);
        const buffer = new THREE.InstancedInterleavedBuffer(data, STRIDE);
        ["aA", "aB", "aT", "aL", "aX"].forEach((name, i) =>
          geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
        geometry.instanceCount = count;
        const mesh = new THREE.Mesh(geometry, order % 2 ? mist : ink);
        mesh.frustumCulled = false;
        mesh.renderOrder = order;
        scene.add(mesh);
        sheets.push(mesh);
      });
    },
    dispose() {
      clear();
      ink.dispose();
      mist.dispose();
      noise.dispose();
      ridges.dispose();
    },
  };
}
