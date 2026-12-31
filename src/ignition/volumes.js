import * as THREE from "three";
import { clamp, dice, smoothstep, v3 } from "./build.js";
import { GROUND } from "./pad.js";

// Cloud and smoke, marched at half resolution and laid over the picture by
// film.js. Two volumes share one target:
//   deck   the cloud the vehicle breaks through, 4.7 to 6.5 km up
//   smoke  the bank rolling out of the flame trench, and the column that
//          stands along the flight path behind the vehicle
// The second attachment holds how much of either lies in front of the
// vehicle, so flames and lamps can be dimmed by it.
export const PATH = 96;
const TOP = 16000; // metres: above this the exhaust is too thin to stand
const WRAP = 1331200; // metres after which every cloud pattern repeats

const common = /* glsl */`
  precision highp float;
  precision highp sampler3D;
  layout(location = 0) out highp vec4 colour;
  layout(location = 1) out highp vec4 ahead;
  in vec2 ndc;
  uniform mat3 view;
  uniform vec2 lens, nearFar;
  uniform vec3 eye, pad, moon, moonTint, skyTint, earthTint, dawn, dawnTint, flare, flareTint, lampTint;
  uniform vec4 lamps[4];
  uniform float time, altitude;
  uniform sampler2D depthMap, grain;
  uniform sampler3D puffs;
  const float R2 = 2. * 6371000.;
  float phase(float mu, float g) { return (1. - g * g) / (12.566 * pow(max(1. + g * g - 2. * g * mu, 1e-3), 1.5)); }
  float jitterAt() { return fract(52.9829 * fract(dot(gl_FragCoord.xy + 5.588238 * floor(mod(time * 60., 32.)), vec2(.06711056, .00583715)))); }
  // Distance along the ray to whatever solid thing the picture has there.
  float sceneAt(vec3 rd) {
    float d = textureLod(depthMap, ndc * .5 + .5, 0.).r;
    if (d >= 1.) return 1e7;
    float z = nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x));
    return z / max(dot(rd, -view[2]), .05);
  }`;

const deckShader = /* glsl */`${common}
  uniform vec2 drift;
  uniform vec3 glow[4];
  uniform vec4 punch; // the hole: x, z, radius, how torn
  uniform float reach;
  const float BASE = 4700., CEIL = 6500.;
  float value(vec2 p) {
    p += .5;
    vec2 f = fract(p);
    p = floor(p) + f * f * (3. - 2. * f);
    return textureLod(grain, p / 256., 0.).r;
  }
  float height(vec3 p) { return altitude + p.y + dot(p.xz, p.xz) / R2; }
  float density(vec3 p, float lod, bool rough) {
    float h = (height(p) - BASE) / (CEIL - BASE);
    if (h <= 0. || h >= 1.) return 0.;
    vec2 q = p.xz + drift;
    float cover = .55 * value(q / 5200.) + .45 * value(q / 2600. + 31.);
    // There is always cloud where the vehicle comes through.
    vec2 gate = p.xz - punch.xy;
    cover = max(cover, .74 * exp(-dot(gate, gate) / 5.5e6));
    // Towers where the cover is thickest, a flat floor everywhere.
    float tall = mix(.42, 1., smoothstep(.35, .75, cover));
    float shape = smoothstep(0., .1, h) * smoothstep(tall, tall * .35, h);
    vec4 big = textureLod(puffs, vec3(q.x, p.y + altitude, q.y) / 5200. + vec3(0., time * .0006, 0.), max(lod - 1., 0.));
    float d = shape * (.35 + .95 * big.r) - (1. - smoothstep(.12, .62, cover)) * .62 - .22;
    if (d <= 0.) return 0.;
    if (!rough) {
      float fine = textureLod(puffs, vec3(q.x, p.y + altitude, q.y) / 1300. + vec3(time * .002, 0., 0.), lod).g;
      d -= (1. - fine) * .42 * (1. - .7 * d);
      if (lod < .6) d -= (1. - textureLod(puffs, vec3(q.x, p.y + altitude - time * 3., q.y) / 325., 0.).r) * .3 * (1. - d) * (1. - lod / .6);
    }
    // The vehicle tears a hole on its way through and drags the rim up.
    vec2 away = p.xz - punch.xy;
    float torn = length(away) + 60. * (value(p.xz / 45.) - .5);
    d *= mix(1., smoothstep(punch.z * .55, punch.z * 1.25, torn), punch.w);
    return clamp(d * 3.6, 0., 1.);
  }
  // Where the ray meets a level above the curved ground.
  vec2 level(float target, float y, float up) {
    float a = max(1. - up * up, 1e-5) / R2, c = y - target;
    float disc = up * up - 4. * a * c;
    if (disc < 0.) return vec2(1e9, -1e9);
    float s = sqrt(disc);
    return vec2(-up - s, -up + s) / (2. * a);
  }
  void main() {
    vec3 rd = normalize(view * vec3(ndc * lens, -1.));
    float y = height(eye), top = level(CEIL, y, rd.y).y, t0, t1;
    vec2 ceil2 = level(CEIL, y, rd.y), base2 = level(BASE, y, rd.y), soil = level(0., y, rd.y);
    if (y > CEIL) {
      if (ceil2.x > 1e8 || ceil2.x < 0.) discard;
      t0 = ceil2.x;
      t1 = base2.x > 0. && base2.x < 1e8 ? base2.x : ceil2.y;
    } else if (y < BASE) {
      if (soil.x > 0. && soil.x < 1e8) discard;
      t0 = base2.y;
      t1 = ceil2.y;
    } else {
      t0 = 0.;
      t1 = base2.x > 0. && base2.x < 1e8 ? base2.x : ceil2.y;
    }
    float solid = sceneAt(rd);
    float far = 52000.;
    t1 = min(min(t1, solid), t0 + 26000.);
    if (t1 <= t0 || t0 > far) discard;
    float axis = max(dot(-eye, rd), 1.);
    float jitter = jitterAt(), through = 1., front = 1.;
    vec3 sum = vec3(0.);
    float mu = dot(rd, moon), sunward = dot(rd, dawn);
    float moonPhase = .6 * phase(mu, .55) + .5 * phase(mu, -.2) + .05;
    float dawnPhase = phase(sunward, .6) + .09;
    // Long strides through clear air, short ones in cloud, both growing with
    // distance. Going in, step back so the edge is not missed.
    float t = t0, clear = 1.;
    for (int i = 0; i < 88; i++) {
      float fine = 16. + t * .011;
      float dt = clear > .5 ? fine * 3.4 : fine;
      t += i == 0 ? dt * jitter : dt;
      if (t > t1) break;
      vec3 p = eye + rd * t;
      float lod = clamp(log2(t / 9000.) + 1., 0., 4.);
      float d = density(p, lod, clear > .5);
      if (d <= .004) { clear = min(clear + .34, 1.); if (t < axis) front = through; continue; }
      if (clear > .5) { clear = 0.; t -= dt * (.55 + .4 * jitter); continue; }
      clear = 0.;
      float thick = density(p + moon * 110., lod, true) * 110. + density(p + moon * 330., lod + 1., true) * 260. + density(p + moon * 800., lod + 1., true) * 500.;
      float h = clamp((height(p) - BASE) / (CEIL - BASE), 0., 1.);
      float shade = exp(-thick * .013) + .2 * exp(-thick * .0022);
      vec3 light = moonTint * shade * moonPhase * 6.8 * (1. - .35 * exp(-d * 5.));
      light += mix(earthTint * .7, skyTint * 1.1, h) * (.35 + .75 * h) * (1. - .55 * d);
      // Dawn comes in flat along the tops and catches every head.
      float along = density(p + dawn * 260., lod + 1., true);
      light += dawnTint * dawnPhase * 1.5 * exp(-along * 3.4) * h * h;
      vec3 to = flare - p;
      float d2 = dot(to, to);
      float mask = density(p + to * min(1., 160. / sqrt(d2)), lod, true);
      light += flareTint * vec3(1., .8, .5) * ((1.1e5 / (d2 + 9000.)) * exp(-mask * vec3(.9, 1.3, 1.9)) + 4.5e4 / (d2 + 6e5));
      // Pads and voices light their own cells of the deck from inside.
      vec4 cell = textureLod(grain, (p.xz + drift) / 1331200. + .19, 0.);
      vec2 q2 = (p.xz + drift) / 5200.;
      for (int k = 0; k < 4; k++) {
        float at = value(q2 * .5 + float(k) * 13.7);
        light += glow[k] * smoothstep(.62, .9, at) * d * .34;
      }
      float a = 1. - exp(-d * dt * .02);
      a *= smoothstep(far, far * .55, t);
      sum += through * a * light;
      through *= 1. - a;
      if (t < axis) front = through;
      if (through < .02) break;
    }
    float a = (1. - through) * reach;
    colour = vec4(sum * reach, a);
    ahead = vec4(0., 0., 0., (1. - front) * reach);
  }`;

const smokeShader = /* glsl */`${common}
  uniform sampler2D path;
  uniform vec4 bank;   // half width, half length, height, seconds since ignition
  uniform float head, under, warm;
  uniform vec4 floods; // tint and strength of the pad lights, together
  // Where the exhaust stands at a height: x offset, age, radius, z offset.
  vec4 pathAt(float h) {
    float s = clamp(log(1. + max(h, 0.) / 20.) / ${Math.log(1 + TOP / 20).toFixed(5)}, 0., 1.) * ${PATH - 1}.;
    int i = int(s);
    return mix(texelFetch(path, ivec2(i, 0), 0), texelFetch(path, ivec2(min(i + 1, ${PATH - 1}), 0), 0), fract(s));
  }
  // Density at a point above the pad, and a safe distance to step when empty.
  float density(vec3 q, bool rough, out float empty) {
    float best = 0.;
    empty = 1e5;
    float grow = pow(26. / (26. + bank.x), .55);
    // The bank: low by the table, rearing into a rolling front at the edge.
    vec2 e = q.xz / bank.xy;
    float r = length(e);
    float wobble = textureLod(puffs, vec3(q.x, 0., q.z) * grow / 210. + .37, 1.).a;
    float tall = bank.z * (.16 + 1.1 * smoothstep(.05, .82, r)) * sqrt(max(0., 1. - pow(min(r, 1.), 5.))) * (.5 + .95 * wobble);
    float outside = max((r - 1.) * bank.x * .8, q.y - tall * 1.15);
    empty = outside;
    if (outside < 0. && bank.w > 0.) {
      float edge = min(1. - q.y / max(tall * 1.15, 1.), (1. - r) * 3.2);
      vec3 at = vec3(q.x * grow, q.y * .8 - bank.w * 1.6, q.z * grow) / 92.;
      float big = textureLod(puffs, at, 0.).r;
      best = clamp(edge * 2.4, 0., 1.) - (1. - big) * 1.25 + .16;
      if (!rough) best -= (1. - textureLod(puffs, at * 3.7 + vec3(0., bank.w * .02, 0.), 0.).g) * .62;
      best *= smoothstep(0., .06, bank.w * .1);
    }
    if (q.y < head + 40. && q.y < ${TOP}.) {
      vec4 s = pathAt(q.y);
      vec2 off = q.xz - s.xw;
      float d = length(off);
      empty = min(empty, max((d - s.z * 1.25) * .7, q.y - head));
      if (s.y > 0. && d < s.z * 1.3 && q.y < head) {
        float k = pow(9. / s.z, .6);
        vec3 at = vec3(off * k, q.y * k * .85 + s.y * 2.2 * k) / 58.;
        float big = textureLod(puffs, at, 0.).r;
        float body = clamp((1. - d / (s.z * 1.3)) * 2.2, 0., 1.) - (1. - big) * 1.15 + .12;
        if (!rough) body -= (1. - textureLod(puffs, at * 3.3, 0.).g) * .55;
        body *= exp(-s.y / (75. + q.y * .012)) * smoothstep(${TOP}., ${TOP * 0.55}., q.y) * smoothstep(0., .5, s.y);
        best = max(best, body);
      }
    }
    return clamp(best * 5.5, 0., 1.);
  }
  void main() {
    vec3 rd = normalize(view * vec3(ndc * lens, -1.));
    vec3 q0 = eye - pad;
    float solid = sceneAt(rd);
    float t1 = solid;
    if (rd.y < -1e-4) t1 = min(t1, -q0.y / rd.y); // the ground
    if (rd.y > 1e-4) t1 = min(t1, (max(head, bank.z * 1.7) + 40. - q0.y) / rd.y);
    // Nothing stands outside a cylinder about the line from the pad to the vehicle.
    vec2 mid = -pad.xz * .5;
    float wide = length(mid) + max(bank.y, 900. * smoothstep(400., 6000., head)) + 200.;
    vec2 oc = q0.xz - mid;
    float qa = dot(rd.xz, rd.xz) + 1e-9, qb = dot(oc, rd.xz), qc = dot(oc, oc) - wide * wide;
    float qd = qb * qb - qa * qc;
    if (qd < 0.) discard;
    float t = max(0., (-qb - sqrt(qd)) / qa);
    t1 = min(t1, (-qb + sqrt(qd)) / qa);
    if (t1 <= t) discard;
    float axis = max(dot(-eye, rd), 1.);
    float jitter = jitterAt(), through = 1., front = 1.;
    vec3 sum = vec3(0.);
    float moonPhase = .7 * phase(dot(rd, moon), .4) + .06;
    float dawnPhase = phase(dot(rd, dawn), .55) + .05;
    float hop = 0.;
    for (int i = 0; i < 84; i++) {
      if (t > t1 || through < .015) break;
      vec3 q = q0 + rd * t;
      float gap, least = max(1.6, t * .011);
      float d = density(q, false, gap);
      if (gap > 0.) {
        t += max(gap * .8, least) * (i == 0 ? .3 + .7 * jitter : 1.);
        if (t < axis) front = through;
        continue;
      }
      hop = least * (1.15 - .5 * d) + (i == 0 ? least * jitter : 0.);
      if (hop > 0. && i == 1) hop *= .4 + jitter;
      if (d > .004) {
        vec3 p = q + pad;
        float g;
        float up = density(q + moon * 14., true, g) + density(q + moon * 42., true, g);
        vec3 light = moonTint * exp(-up * 1.9) * moonPhase * 6.;
        light += mix(earthTint, skyTint, .35 + .65 * clamp(q.y / 90., 0., 1.)) * .7 * (1. - .75 * d);
        light += dawnTint * dawnPhase * 1.1 * exp(-(density(q + dawn * 10., true, g) + density(q + dawn * 34., true, g)) * 2.);
        vec3 lamp = lamps[0].xyz - p;
        float l2 = dot(lamp, lamp);
        light += lampTint * lamps[0].w * 34. / (l2 + 500.) * exp(-density(q + lamp / sqrt(l2) * 12., true, g) * 2.);
        light += floods.rgb * floods.a;
        // Fire from inside: each metre of smoke takes the blue first, so the
        // light goes from white to orange to a deep red as it comes out.
        vec3 to = flare - p;
        float f2 = dot(to, to), f1 = sqrt(f2);
        vec3 aim = to / f1;
        float near = density(q + aim * min(9., f1), true, g), more = density(q + aim * min(30., f1), true, g);
        float tau = near * 1.3 + more * 2.6;
        light += flareTint * vec3(.95, 1.05, .62) * (3900. / (f2 + 1500.)) * exp(-tau * vec3(1., 1.12, 1.34));
        light += flareTint * vec3(1., .55, .25) * (520. / (f2 + 5200.)) * exp(-more * 2.) * (1. - .7 * d)
          + flareTint * vec3(1., .72, .3) * 430. / (f2 + 2400.);
        float a = 1. - exp(-d * hop * .13);
        sum += through * a * light * .85;
        through *= 1. - a;
      }
      if (t < axis) front = through;
      t += hop;
    }
    float a = 1. - through;
    if (a < .002) discard;
    // Seen through the deck, only a glow of it is left.
    colour = vec4(sum, a) * (1. - under);
    ahead = vec4(0., 0., 0., (1. - front) * (1. - under));
  }`;

export function createVolumes(noise, puffs, lights) {
  const L = lights.uniforms;
  const pathData = new Float32Array(PATH * 4);
  const path = new THREE.DataTexture(pathData, PATH, 1, THREE.RGBAFormat, THREE.FloatType);
  path.needsUpdate = true;
  const shared = {
    view: { value: new THREE.Matrix3() }, lens: { value: new THREE.Vector2(1, 1) }, nearFar: { value: new THREE.Vector2(1, 1000) },
    eye: { value: v3() }, pad: { value: v3() }, moon: L.moon, moonTint: L.moonTint, skyTint: L.skyTint, earthTint: L.earthTint,
    dawn: L.dawn, dawnTint: L.dawnTint, flare: L.flare, flareTint: L.flareTint, lampTint: L.lampTint, lamps: L.lamps,
    time: L.time, altitude: { value: 0 }, depthMap: { value: null }, grain: { value: noise }, puffs: { value: puffs },
  };
  const quad = new THREE.PlaneGeometry(2, 2);
  const layer = (fragmentShader, uniforms) => {
    const mesh = new THREE.Mesh(quad, new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms: { ...shared, ...uniforms }, fragmentShader,
      vertexShader: "out vec2 ndc; void main() { ndc = position.xy; gl_Position = vec4(position.xy, 0., 1.); }",
      depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    }));
    mesh.frustumCulled = false;
    return mesh;
  };
  const deck = layer(deckShader, {
    drift: { value: new THREE.Vector2() }, glow: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
    punch: { value: new THREE.Vector4(0, 0, 1, 0) }, reach: { value: 0 },
  });
  const smoke = layer(smokeShader, {
    path: { value: path }, bank: { value: new THREE.Vector4(1, 1, 1, 0) }, head: { value: 0 }, under: { value: 0 }, warm: { value: 0 },
    floods: { value: new THREE.Vector4() },
  });
  const scene = new THREE.Scene();
  deck.renderOrder = 0;
  smoke.renderOrder = 1;
  scene.add(deck, smoke);

  // Fixed for the visit: how each stretch of the column is thrown about.
  const random = dice(4421);
  const puffsAt = Array.from({ length: PATH }, (_, i) => ({ height: 20 * (Math.exp(i / (PATH - 1) * Math.log(1 + TOP / 20)) - 1), seed: random(), sway: random() - 0.5, bar: 0, down: 0 }));
  let flight = null;
  function setFlight(next) {
    flight = next;
    for (const puff of puffsAt) {
      puff.bar = next.passed(Math.max(puff.height - 6, 1) / 1000);
      puff.down = next.downrange(puff.bar) * 1000;
    }
  }

  function update({ state, view, camera, lens, padPoint, glow, padNear, lampPower }) {
    shared.view.value.copy(view);
    shared.lens.value.copy(lens);
    shared.nearFar.value.set(camera.near, camera.far);
    shared.eye.value.copy(camera.position);
    shared.pad.value.set(padPoint.x, padPoint.y + GROUND, padPoint.z);
    const altitude = state.alt * 1000;
    shared.altitude.value = altitude;
    const eyeAlt = altitude + camera.position.y;

    const D = deck.material.uniforms;
    D.reach.value = 1 - smoothstep(eyeAlt, 15000, 26000);
    deck.visible = D.reach.value > 0.01;
    D.drift.value.set((state.down * 1000) % WRAP, 0);
    for (let i = 0; i < 4; i++) D.glow.value[i].copy(glow[i]);
    const since = Math.max(0, state.since.cloud + 1);
    const crossing = flight.downrange(flight.cloud) * 1000 - state.down * 1000;
    D.punch.value.set(crossing, 0, 70 + 60 * Math.sqrt(since), state.alt > 4.4 ? Math.exp(-since / 60) : 0);

    const S = smoke.material.uniforms;
    const age = state.since.ignite;
    smoke.visible = age > 0 && state.alt < 22 && eyeAlt < 40000 && state.bar < flight.outro;
    if (!smoke.visible) return scene;
    const out = 1 - Math.exp(-age * 0.15);
    S.bank.value.set(24 + 150 * out + 1.1 * age, 44 + 270 * out + 1.6 * age, 7 + 66 * (1 - Math.exp(-age * 0.08)) + 0.35 * age, age);
    S.head.value = Math.max(0, altitude - GROUND - 5.5 - Math.min(26, 4 + age * 3) * smoothstep(altitude, 5, 60));
    S.under.value = eyeAlt > 6000 ? 0.85 * smoothstep(eyeAlt, 6100, 7000) * (1 - smoothstep(altitude, 5500, 9000)) : 0;
    S.floods.value.set(1, 0.86, 0.66, lampPower * 0.0008 * padNear);
    for (let i = 0; i < PATH; i++) {
      const puff = puffsAt[i], h = puff.height;
      const t = (state.bar - puff.bar) * flight.spb;
      const wind = 1.4 + 9 * Math.sin(h / 2600 + 1) + 4 * Math.sin(h / 900);
      const still = smoothstep(h, 30, 900);
      pathData[i * 4] = puff.down + (wind * (0.25 + 0.75 * still) * Math.max(0, t) * 0.5) + puff.sway * 5 * Math.min(1, Math.max(0, t));
      pathData[i * 4 + 1] = t;
      pathData[i * 4 + 2] = (7 + 5 * puff.seed) * (1 + h / 6000) * (1 + 1.05 * clamp(t, 0, 90) ** 0.62 * (0.55 + 0.45 * still));
      pathData[i * 4 + 3] = (0.8 + 5 * Math.cos(h / 3400 + 2)) * Math.max(0, t) * 0.4 * still;
    }
    path.needsUpdate = true;
    return scene;
  }
  return {
    scene, deck, smoke, setFlight, update, shared,
    dispose() {
      quad.dispose();
      deck.material.dispose();
      smoke.material.dispose();
      path.dispose();
    },
  };
}
