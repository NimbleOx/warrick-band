import * as THREE from "three";
import { EYE, FIELD, HORIZON, LAYERS, LENS } from "./land.js";

// A study in 3D for the painter to work from. Each sheet of depth is
// ray-marched once per song at a modest size: colour and coverage in one
// target, and in the other the way the surface runs (a brush follows it),
// how much is going on there, and how far away it is. Nobody sees the study;
// the strokes take their colour and direction from it.
export const STUDY = { w: 1024, h: 768 };

const vertexShader = /* glsl */`
  out vec2 st;
  void main() { st = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const common = /* glsl */`
  precision highp float;
  layout(location = 0) out vec4 oColour;
  layout(location = 1) out vec4 oRun;
  in vec2 st;
  uniform vec3 uOff;
  uniform float uSide, uNight;
  uniform vec3 uSun;
  uniform vec3 cTop, cMid, cLow, cSun, cGlow, cCloudLit, cCloudShade, cRockLit, cRockMid, cRockShade,
    cGreenLit, cGreenShade, cEarth, cMist, cDeep, cShallow;
  const float HORIZON = ${HORIZON.toFixed(3)}, EYE = ${EYE.toFixed(3)}, LENS = ${LENS.toFixed(4)};
  const vec2 FIELD = vec2(${FIELD.x.toFixed(2)}, ${FIELD.y.toFixed(2)});

  float hash(vec3 p) {
    p = fract(p * .3183099 + .1);
    p *= 17.;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x);
    f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) {
    float a = .5, s = 0.;
    for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.3; a *= .5; }
    return s;
  }
  float ridged(vec3 p) {
    float a = .55, s = 0.;
    for (int i = 0; i < 4; i++) { s += a * (1. - abs(2. * noise(p) - 1.)); p = p * 2.13 + 9.1; a *= .48; }
    return s;
  }
  vec2 pageOf(vec2 uv) { return (uv * 2. - 1.) * FIELD; }
  vec4 pack(vec2 run, float busy, float depth) {
    float l = length(run);
    return vec4((l > 1e-5 ? run / l : vec2(1., 0.)) * .5 + .5, clamp(busy, 0., 1.), clamp(depth, 0., 1.));
  }
`;

const sky = /* glsl */`
  ${common}
  // Banks of cloud, each a billowing crest that dissolves downwards.
  void bank(vec2 p, float level, float size, float amount, float seed, inout vec3 col, inout vec2 run, inout float busy) {
    vec2 q = vec2(p.x / size, p.y);
    float swell = fbm(vec3(q.x * .55, seed, uOff.x)) * 1.5 + fbm(vec3(q.x * 1.6 + 5., seed + 3., uOff.y)) * .7;
    float puff = fbm(vec3(q.x * 1.9, p.y * 1.5, seed + 9.)) - .5;
    float top = level + (swell - 1.05) * size * .9 + puff * .55 * size;
    float d = (top - p.y) / size;
    float body = smoothstep(0., .1, d) * (1. - smoothstep(.45, 1.55, d + puff * .7));
    vec2 to = normalize(uSun.xy - p);
    float near = exp(-length(uSun.xy - p) * .23);
    float fold = fbm(vec3(q * vec2(2.1, 3.4) + puff * 1.6, seed + 20.));
    float lit = smoothstep(.62, 0., d + (fold - .5) * .95) * (.55 + .6 * near);
    vec3 c = mix(cCloudShade, cCloudLit, clamp(lit + .1, 0., 1.));
    c = mix(c, cGlow, .4 * near * (1. - lit));
    c = mix(c, cLow, .25 * smoothstep(.4, 1.4, d));
    col = mix(col, c, body * amount);
    if (body * amount > .3) {
      float slope = (fbm(vec3((q.x + .05) * .55, seed, uOff.x)) - fbm(vec3((q.x - .05) * .55, seed, uOff.x))) * 12.;
      run = normalize(vec2(1., clamp(slope * exp(-d * 2.) + (fold - .5) * 1.4, -1.2, 1.2)));
      busy = max(busy, .25 + .5 * smoothstep(.5, 0., abs(d)));
    }
  }
  void main() {
    vec2 p = pageOf(st);
    float t = (p.y - HORIZON) / (FIELD.y - HORIZON);
    float drift = (fbm(vec3(p * vec2(.16, .5), uOff.z)) - .5) * .28;
    vec3 col = mix(cLow, cMid, smoothstep(.02, .42, t + drift));
    col = mix(col, cTop, smoothstep(.3, .98, t + drift * 1.2));
    float r = length(p - uSun.xy);
    col = mix(col, cGlow, .62 * exp(-r * r * .16) * (1. - .45 * uNight));
    col = mix(col, cSun, .85 * exp(-r * r * .75));
    vec2 run = normalize(vec2(1., .28 * sin(p.x * .4 + p.y) + drift));
    float busy = .12;
    bank(p, 4.9, 1.5, .8, 1., col, run, busy);
    bank(p, 3.5, 1.2, .72, 2., col, run, busy);
    float disc = smoothstep(uSun.z + .025, uSun.z - .025, r);
    col = mix(col, cSun, disc);
    if (r < uSun.z * 1.5) { run = normalize(vec2(-(p - uSun.xy).y, (p - uSun.xy).x) + 1e-4); busy = .7; }
    bank(p, 1.75, 1.05, .85, 3., col, run, busy);
    bank(p, .35, .95, .9, 4., col, run, busy);
    col = mix(col, cMist, .75 * smoothstep(1.2, -1.2, p.y));
    if (uNight > .5) {
      vec2 g = p * 5.; vec2 id = floor(g);
      float h = hash(vec3(id, 3.));
      float star = step(.86, h) * smoothstep(.12, .03, length(fract(g) - .5 - (vec2(hash(vec3(id, 5.)), hash(vec3(id, 7.))) - .5) * .7));
      col += star * smoothstep(1., 4., p.y) * .8 * vec3(1., .95, .8) * step(1.6, r);
    }
    oColour = vec4(col, 1.);
    oRun = pack(run, busy, 1.);
  }`;

const terrain = (count) => /* glsl */`
  ${common}
  uniform vec4 uTower[${count}];   // x, z, height, radius
  uniform float uLean[${count}];
  uniform vec2 uReach;             // nearest and furthest distance of this sheet
  uniform float uKind;             // 1 far ranges, 2 great peaks, 3 shore, 4 our own bank
  uniform vec3 uFall;              // the waterfall: tower x, z, offset

  float smin(float a, float b, float k) {
    float h = max(k - abs(a - b), 0.) / k;
    return min(a, b) - h * h * k * .25;
  }

  // A pillar of rock: sheer sides split by vertical joints, stepped by
  // ledges, tapering to a broken crown.
  float towers(vec3 p) {
    float d = 1e5;
    for (int i = 0; i < ${count}; i++) {
      vec4 t = uTower[i];
      vec2 c = p.xz - t.xy;
      c.x -= uLean[i] * p.y;
      float far_ = length(c) - t.w * 2.2;
      if (far_ > max(d, 1.)) continue;
      float u = clamp(p.y / t.z, 0., 1.4);
      float k = t.w;
      vec3 q = vec3(c.x / k, p.y / k, c.y / k) + uOff + float(i) * 7.7;
      float joint = ridged(q * vec3(1.7, .24, 1.7));
      float block = noise(q * vec3(2.6, 1.3, 2.6));
      float ledge = abs(fract(q.y * .55 + noise(q * vec3(.6, .3, .6)) * 1.4) - .5);
      float shape = pow(max(0., 1. - u), .42) * (.62 + .5 * (1. - u)) + .16 * smoothstep(.35, 0., u);
      float mass = noise(q * vec3(.95, .5, .95) + 31.) - .5;
      float r = k * (shape * (1. + .5 * mass) + (joint - .62) * .56 * (.35 + shape) + (block - .5) * .2 - (.25 - ledge) * .14);
      r = r * (1. - .6 * smoothstep(.9, 1.1, u)) - k * .3 * smoothstep(.95, 1.06, u);
      float side = length(c * vec2(1., .82)) - r;
      // The crown is broken into separate teeth.
      float cap = p.y - t.z * (.98 + (noise(vec3(q.x * 2.1, 3., q.z * 2.1)) - .5) * .34 + (joint - .6) * .12);
      d = smin(d, max(side, cap), k * .22);
    }
    return d;
  }
  float ground(vec3 p) {
    if (uKind < 1.5) return p.y - (fbm(vec3(p.xz * .012, uOff.x)) * 70. - 16.);
    if (uKind < 2.5) {
      // Wooded shoulders gather round the feet of the towers.
      float h = fbm(vec3(p.xz * .035, uOff.y)) * 34. - 13. + 2.4 * noise(vec3(p.xz * .35, 2.));
      return p.y - h;
    }
    if (uKind < 3.5) {
      float px = uSide * p.x / (p.z * LENS);
      // The great peak's side comes down to the water; a low spit answers it.
      float rise = smoothstep(.6, 6.5, px) * 6.8 + smoothstep(-3.4, -7.5, px) * 4.6;
      float open = smoothstep(1.9, .2, px) * smoothstep(-3.9, -2.2, px);
      float h = rise + fbm(vec3(p.xz * .085, uOff.z)) * 6.2 - 3.4 - open * 6.;
      h += (noise(vec3(p.xz * .8, 4.)) - .5) * .7;
      h -= smoothstep(16., 0., p.z - uReach.x) * 3.2;
      return p.y - h;
    }
    float px = uSide * p.x / (p.z * LENS);
    float left = smoothstep(-2.2, -7., px + (noise(vec3(p.z * .5, 1., uOff.x)) - .5) * 1.6) * 2.5;
    float right = smoothstep(4.4, 8.4, px) * 1.15;
    float h = left + right - .5 + (fbm(vec3(p.xz * .5, uOff.x)) - .5) * 1.2;
    return p.y - h;
  }
  float map(vec3 p) {
    float g = ground(p) * .72;
    if (uKind > 3.5) {
      // Boulders on our bank.
      float px = uSide * p.x / (p.z * LENS);
      vec3 q = p * .62 + uOff;
      float stone = (noise(q * vec3(.8, 1.1, .8)) - .63) * 3.4 * smoothstep(1.5, 4.5, abs(px + .8));
      g -= max(0., stone) * smoothstep(2.6, .2, p.y) + .12 * ridged(q * vec3(2.4, 1.6, 2.4));
      return g;
    }
    if (uKind > 2.5) return g;
    return smin(g, towers(p) * .62, uKind < 1.5 ? 9. : 3.5);
  }
  vec3 normalAt(vec3 p, float e) {
    vec2 k = vec2(1., -1.);
    return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));
  }

  void main() {
    vec2 page = pageOf(st);
    vec3 ro = vec3(0., EYE, 0.), rd = vec3(page.x * LENS, (page.y - HORIZON) * LENS, 1.);
    float scale = length(rd);
    float t = uReach.x, hit = -1.;
    for (int i = 0; i < 260; i++) {
      vec3 p = ro + rd * t;
      float d = map(p) / scale;
      if (d < .00055 * t) { hit = t; break; }
      t += max(d * .8, .0009 * t);
      if (t > uReach.y || (rd.y < 0. && p.y < -.2)) break;
    }
    if (hit < 0. || (ro + rd * hit).y < 0.) { oColour = vec4(cMist, 0.); oRun = pack(vec2(1., 0.), 0., 1.); return; }

    vec3 p = ro + rd * hit;
    float e = .0016 * hit;
    vec3 n = normalAt(p, e), broad = normalAt(p, e * 7.);
    vec3 sun = normalize(vec3(uSun.x * .16, .55, -.2 - .25 * uNight));
    float key = clamp(dot(n, sun) * .8 + .28, 0., 1.);
    float shade = 1.;
    for (int i = 1; i < 14; i++) {
      float s = float(i) * float(i) * .0032 * hit;
      shade = min(shade, .5 + 7. * map(p + sun * s) / s);
    }
    key *= .3 + .7 * clamp(shade, 0., 1.);
    float open = clamp(.45 + map(p + n * .02 * hit) / (.02 * hit) * .75, 0., 1.);
    float up = broad.y;

    vec3 q = p / hit * 90. + uOff;
    float grain = fbm(q * vec3(1.5, .6, 1.5));
    // Azurite in the shadows and the deep joints, pale stone where the
    // light lies, malachite wherever anything can take root.
    vec3 rock = mix(cRockShade * .82, cRockMid, smoothstep(.16, .58, key * open + (grain - .5) * .35));
    rock = mix(rock, cRockLit, smoothstep(.56, .98, key + (grain - .5) * .4) * (.4 + .6 * open));
    rock = mix(rock, cEarth, .5 * smoothstep(.5, .72, fbm(q * .55 + 3.)) * smoothstep(.2, .7, key));
    float tufts = noise(q * 3.1) * .6 + noise(q * 6.7) * .4;
    vec3 green = mix(cGreenShade, cGreenLit, smoothstep(.25, .85, key * .85 + (tufts - .5) * .95));
    green = mix(green, cRockShade, .45 * (1. - open));
    float rooted = smoothstep(.36, .62, up + (grain - .5) * .55);
    if (uKind > 2.5) rooted = smoothstep(.2, .5, up + (grain - .5) * .7);
    if (uKind > 3.5) rooted = smoothstep(.55, .85, up + (grain - .5) * .6);
    vec3 col = mix(rock, green, rooted);
    col = mix(col, cGlow, .3 * pow(clamp(dot(n, normalize(vec3(uSun.x * .3, .3, .5))), 0., 1.), 2.));
    if (uKind > 2.5) {
      // Wet stones and pale sand along the waterline.
      float shoreline = smoothstep(uKind > 3.5 ? .35 : .9, .05, p.y);
      col = mix(col, mix(cEarth, cLow, .35) * (.55 + .5 * key), shoreline * .75);
    }
    if (uKind > 3.5) {
      // Our bank lies in the shade of the great tree, with light breaking through.
      float dapple = smoothstep(.5, .68, noise(vec3(page * vec2(1.1, 2.6), 6.)));
      float worn = smoothstep(.56, .7, fbm(vec3(p.xz * .42, 8.)));
      col = mix(col, cEarth * (.4 + .55 * key), worn * .7 * smoothstep(.3, .8, up));
      col = mix(col * mix(vec3(.4, .46, .58), vec3(1.), dapple * .75), cGreenShade * .45, .28 * (1. - dapple));
    } else if (uKind > 2.5) {
      col = mix(col, cGreenShade * .8, .3 * smoothstep(.55, .3, noise(vec3(p.xz * .16, 12.))));
      col = mix(col, cMist, .34 * smoothstep(50., 90., hit));
    }

    // The air between us and it, thickest over the valley floor.
    float haze = 1. - exp(-max(0., hit - 60.) * (uKind < 1.5 ? .00125 : .0012));
    float valley = uKind > 2.5 ? 0. : exp(-max(0., p.y - 1.) / (hit * (uKind < 1.5 ? .13 : .085)));
    if (uKind < 1.5) col = mix(col, mix(cRockMid, cRockShade, .3 + .3 * (1. - key)), .72);
    vec3 air = mix(cMist, cGlow, .35 * exp(-length(page - uSun.xy) * .3) * (1. - uNight));
    col = mix(col, air, clamp(haze + valley * .86 * (1. - haze), 0., .95));

    vec2 run = vec2(0.);
    // Strokes fall the way water would, bent round the form.
    vec3 fall = normalize(vec3(0., -1., 0.) + n * n.y + 1e-4);
    vec3 there = p + fall * hit * .01;
    run = vec2(there.x, there.y - EYE) / there.z - vec2(p.x, p.y - EYE) / p.z;
    if (up > .75) run = mix(run, vec2(length(run) + .001, run.y * .3), smoothstep(.75, .95, up));
    float busy = clamp(.25 + .55 * abs(grain - .5) * 2. + .5 * (1. - open), 0., 1.) * (1. - valley * .85) * (1. - haze * .5);

    // The waterfall: a white thread down a joint in the great peak.
    if (uKind > 1.5 && uKind < 2.5) {
      float fx = uFall.x / (uFall.y * LENS) + uFall.z;
      float wander = (noise(vec3(page.y * 1.3, 4., uOff.x)) - .5) * .22;
      float top = 2.35, foot = -.95;
      float w = mix(.075, .19, smoothstep(top, foot, page.y));
      float d = abs(page.x - fx - wander) / w;
      float fallen = smoothstep(1., .35, d) * smoothstep(top + .1, top - .15, page.y) * smoothstep(foot - .4, foot + .1, page.y);
      float strands = .6 + .4 * noise(vec3(page.x * 38., page.y * 2.2, 1.));
      if (hit < uFall.y + 6.) {
        col = mix(col, mix(cMist, vec3(1.), .75), min(1., fallen * strands * 1.35));
        if (fallen > .3) { run = vec2(wander * .1, -1.); busy = .9; }
      }
    }
    oColour = vec4(col, 1.);
    oRun = pack(run, busy, (hit - uReach.x) / (uReach.y - uReach.x));
  }`;

const lake = /* glsl */`
  ${common}
  uniform sampler2D uSky, uFar, uPeaks, uShore;
  vec4 back(sampler2D tex, vec2 p, float z) {
    float y = 2. * HORIZON - p.y - 2. * EYE / (z * LENS);
    vec2 uv = vec2(p.x, y) / FIELD * .5 + .5;
    // Smeared straight down, as still water does.
    vec4 sum = vec4(0.);
    for (int i = -2; i <= 2; i++) sum += texture(tex, clamp(uv + vec2(0., float(i) * .006), .002, .998));
    return sum / 5.;
  }
  void main() {
    vec2 p = pageOf(st);
    float down = HORIZON - p.y;
    float z = EYE / (max(down, .03) * LENS);
    vec2 w = vec2(p.x * z * LENS, z);
    float chop = fbm(vec3(w.x * .32, w.y * .9 / (1. + z * .02), uOff.x)) - .5;
    float fine = noise(vec3(p.x * 2.4, p.y * 22., uOff.y)) - .5;
    vec2 q = p + vec2(chop * .5 + fine * .09, chop * .16);
    vec3 sky_ = back(uSky, q, 900.).rgb;
    vec3 col = mix(sky_, cShallow, .12);
    vec4 a = back(uFar, q, 430.); col = mix(col, a.rgb, a.a * .8);
    a = back(uPeaks, q, 150.); col = mix(col, a.rgb, a.a * .85);
    a = back(uShore, q, 62.); col = mix(col, a.rgb * .86, a.a * .9);
    float near = smoothstep(.6, 5.2, down);
    col = mix(col, cDeep, .16 + .5 * near + .22 * chop);
    col = mix(col, cShallow, .3 * smoothstep(.1, .4, chop + fine * .5) * (1. - near * .3));
    // The sun's road, and mist lying on the far water.
    float road = exp(-abs(p.x - uSun.x) / (.28 + down * .22)) * smoothstep(.1, .5, fine + chop + .32);
    col = mix(col, mix(cSun, cGlow, .25), road * (.85 - .5 * near));
    col = mix(col, cMist, .7 * exp(-down * 2.6));
    float on = smoothstep(-.02, .02, down);
    oColour = vec4(col, on);
    oRun = pack(vec2(1., chop * .3), .3 + .45 * abs(fine) + .4 * road, clamp(z / 300., 0., 1.));
  }`;

const KIND = { far: 1, peaks: 2, shore: 3, near: 4 };
const REACH = { far: [270, 640], peaks: [96, 262], shore: [34, 95], near: [2.6, 27] };

/** Paint the study and read it back: one { colour, run } pair of byte arrays per sheet. */
export async function drawStudy(renderer, land, wanted = () => true) {
  const options = { count: 2, type: THREE.UnsignedByteType, depthBuffer: false, minFilter: THREE.LinearFilter };
  const targets = Object.fromEntries(LAYERS.map((id) => [id, new THREE.WebGLRenderTarget(STUDY.w, STUDY.h, options)]));
  const plane = new THREE.PlaneGeometry(2, 2), camera = new THREE.Camera();
  const colours = {};
  for (const key of ["top", "mid", "low", "sun", "glow", "cloudLit", "cloudShade", "rockLit", "rockMid", "rockShade",
    "greenLit", "greenShade", "earth", "mist", "deep", "shallow"]) {
    colours[`c${key[0].toUpperCase()}${key.slice(1)}`] = { value: new THREE.Vector3(...land.palette[key]) };
  }
  const base = {
    ...colours, uOff: { value: new THREE.Vector3(...land.offset) }, uSide: { value: land.side }, uNight: { value: land.night ? 1 : 0 },
    uSun: { value: new THREE.Vector3(land.sun.x, land.sun.y, land.sun.r) },
  };
  const materials = [];
  const sheet = (fragmentShader, uniforms = {}) => {
    const material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader,
      uniforms: { ...base, ...uniforms }, depthTest: false, depthWrite: false });
    materials.push(material);
    const mesh = new THREE.Mesh(plane, material);
    mesh.frustumCulled = false;
    return mesh;
  };
  const range = (id) => {
    const list = id === "far" ? land.far : land.peaks;
    const great = land.peaks[land.fall.tower];
    return sheet(terrain(list.length), {
      uTower: { value: list.map((t) => new THREE.Vector4(t.x, t.z, t.h, t.r)) }, uLean: { value: list.map((t) => t.lean) },
      uReach: { value: new THREE.Vector2(...REACH[id]) }, uKind: { value: KIND[id] },
      uFall: { value: new THREE.Vector3(great.x, great.z, land.side * land.fall.offset) },
    });
  };
  const jobs = [["sky", () => sheet(sky)], ["far", () => range("far")], ["peaks", () => range("peaks")],
    ["shore", () => range("shore")], ["near", () => range("near")],
    ["lake", () => sheet(lake, { uSky: { value: targets.sky.texture }, uFar: { value: targets.far.texture },
      uPeaks: { value: targets.peaks.texture }, uShore: { value: targets.shore.texture } })]];
  const fields = {};
  try {
    for (const [id, make] of jobs) {
      const mesh = make(), target = targets[id];
      // In bands, a few to a frame, so a slow GPU never stalls the page.
      const bands = id === "sky" || id === "lake" ? 2 : 8;
      for (let b = 0; b < bands; b++) {
        const y = Math.floor((b * STUDY.h) / bands), y1 = Math.floor(((b + 1) * STUDY.h) / bands);
        target.scissorTest = true;
        target.scissor.set(0, y, STUDY.w, y1 - y);
        const before = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        renderer.render(mesh, camera);
        renderer.setRenderTarget(before);
        if (b % 4 === 3) await new Promise((done) => setTimeout(done));
        if (!wanted()) return null;
      }
      const colour = new Uint8Array(STUDY.w * STUDY.h * 4), run = new Uint8Array(STUDY.w * STUDY.h * 4);
      await renderer.readRenderTargetPixelsAsync(target, 0, 0, STUDY.w, STUDY.h, colour, undefined, 0);
      if (!wanted()) return null;
      await renderer.readRenderTargetPixelsAsync(target, 0, 0, STUDY.w, STUDY.h, run, undefined, 1);
      if (!wanted()) return null;
      fields[id] = { colour, run };
    }
    return { w: STUDY.w, h: STUDY.h, layers: fields };
  } finally {
    plane.dispose();
    for (const m of materials) m.dispose();
    for (const t of Object.values(targets)) t.dispose();
  }
}
