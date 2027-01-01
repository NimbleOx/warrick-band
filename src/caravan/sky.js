import * as THREE from "three";
import { DOME, NOISE } from "./air.js";
import { createPasses } from "./gl.js";
import { ATMOSPHERE, SUNSHINE } from "./light.js";

// The sky is three things. A small map of the clear air, scattered from the
// sun's light as it is each frame. A large map of the clouds, marched through
// a block of noise a strip at a time, since clouds take minutes to change.
// And the dome that puts them together with the sun, the moon and the stars.

const VOLUME = 96; // texels along the block of cloud noise
const STRIPS = 24; // frames to redraw the clouds

const f = (x) => (Number.isInteger(x) ? x + ".0" : String(x));
const vec = (list) => `vec3(${list.map(f).join(", ")})`;
const A = ATMOSPHERE;

// Sums of the air along a line, in kilometres.
const SCATTER = /* glsl */`
  const float GROUND = ${f(A.ground)}, TOP = ${f(A.top)};
  const vec3 RAYLEIGH = ${vec(A.rayleigh)}, OZONE = ${vec(A.ozone)};
  const float MIE = ${f(A.mie)};
  float exitAt(float r, float mu) { return -r * mu + sqrt(max(r * r * (mu * mu - 1.) + TOP * TOP, 0.)); }
  vec3 air(float h) {
    return vec3(exp(-max(h, 0.) / ${f(A.rayleighHeight)}), exp(-max(h, 0.) / ${f(A.mieHeight)}), max(0., 1. - abs(h - 25.) / 15.));
  }
  vec3 loss(vec3 d) { return exp(-(RAYLEIGH * d.x + MIE * ${f(A.mieLoss)} * d.y + OZONE * d.z)); }
  // The sun's light at height h, with the shadow of the earth given a soft edge.
  vec3 sunAt(float h, float mu) {
    float r = GROUND + max(h, 0.) + .002;
    float dip = -sqrt(max(0., 1. - (GROUND / r) * (GROUND / r)));
    float over = smoothstep(dip - .009, dip + .006, mu);
    if (over <= 0.) return vec3(0.);
    float far = exitAt(r, mu);
    vec3 d = vec3(0.);
    for (int i = 0; i < 14; i++) {
      float a = float(i) / 14., b = float(i + 1) / 14.;
      a = far * a * a; b = far * b * b;
      float t = .5 * (a + b);
      d += air(sqrt(r * r + t * t + 2. * r * mu * t) - GROUND) * (b - a);
    }
    return loss(d) * over;
  }
`;

export function createSky(renderer, air, noise) {
  const passes = createPasses(renderer);
  const type = THREE.HalfFloatType;
  const volume = new THREE.WebGL3DRenderTarget(VOLUME, VOLUME, VOLUME, { depthBuffer: false });
  volume.texture.wrapS = volume.texture.wrapT = volume.texture.wrapR = THREE.RepeatWrapping;
  volume.texture.minFilter = volume.texture.magFilter = THREE.LinearFilter;
  const clear = new THREE.WebGLRenderTarget(256, 128, {
    type, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping,
  });
  const size = [3072, 768];
  const banks = [0, 1].map(() => new THREE.WebGLRenderTarget(...size, { type, depthBuffer: false, wrapS: THREE.RepeatWrapping }));
  air.uAir.value = clear.texture;

  // The block: soft lumps carved with cells, then two finer sets of cells for
  // the edges, then plain lumps. It repeats in every direction.
  const block = passes.make({ slice: { value: 0 } }, /* glsl */`
    varying vec2 st;
    uniform float slice;
    vec3 hash3(vec3 p, float n) {
      p = mod(p, n);
      uvec3 q = uvec3(ivec3(p) + 7) * uvec3(1597334673u, 3812015801u, 2798796415u);
      uint m = (q.x ^ q.y ^ q.z);
      return vec3(m * uvec3(1597334673u, 3812015801u, 2798796415u)) / 4294967295.;
    }
    float cells(vec3 p, float n) {
      p *= n;
      vec3 i = floor(p), w = fract(p);
      float d = 1.;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(x, y, z), r = o + hash3(i + o, n) - w;
        d = min(d, dot(r, r));
      }
      return 1. - sqrt(d);
    }
    float lumps(vec3 p, float n) {
      p *= n;
      vec3 i = floor(p), w = fract(p), u = w * w * w * (w * (w * 6. - 15.) + 10.);
      float sum = 0.;
      for (int k = 0; k < 8; k++) {
        vec3 o = vec3(k & 1, (k >> 1) & 1, k >> 2);
        vec3 g = hash3(i + o, n) * 2. - 1.;
        vec3 m = mix(1. - u, u, o);
        sum += m.x * m.y * m.z * dot(g, w - o);
      }
      return sum;
    }
    void main() {
      vec3 p = vec3(st, slice);
      float soft = lumps(p, 4.) + .5 * lumps(p, 8.) + .25 * lumps(p, 16.) + .125 * lumps(p, 32.);
      float carved = .625 * cells(p, 4.) + .25 * cells(p, 8.) + .125 * cells(p, 16.);
      float body = clamp(.5 + .62 * soft, 0., 1.);
      gl_FragColor = vec4(clamp(mix(carved - .12, 1., body * .62), 0., 1.),
        .625 * cells(p, 8.) + .25 * cells(p, 16.) + .125 * cells(p, 24.),
        .65 * cells(p, 20.) + .35 * cells(p, 32.), body);
    }`);

  const scatter = passes.make({ uSun: air.uSun }, /* glsl */`
    varying vec2 st;
    uniform vec3 uSun;
    ${SCATTER}
    void main() {
      float e = st.y * st.y * 1.57079633, a = (st.x - .5) * 6.28318531;
      vec3 dir = vec3(sin(a) * cos(e), sin(e), -cos(a) * cos(e));
      float mu = dir.y, r = GROUND + .002, far = exitAt(r, mu), cosine = dot(dir, uSun);
      float around = .0596831 * (1. + cosine * cosine);
      const float g = .78;
      float ahead = .1193662 * (1. - g * g) * (1. + cosine * cosine) / ((2. + g * g) * pow(max(1. + g * g - 2. * g * cosine, 1e-4), 1.5));
      vec3 sum = vec3(0.), depth = vec3(0.);
      for (int i = 0; i < 28; i++) {
        float p = float(i) / 28., q = float(i + 1) / 28.;
        p = far * p * p; q = far * q * q;
        float t = .5 * (p + q), step_ = q - p;
        float ht = sqrt(r * r + t * t + 2. * r * mu * t), h = ht - GROUND;
        vec3 d = air(h);
        depth += d * step_ * .5;
        // The sun stands lower or higher from there than from here.
        vec3 at = (vec3(0., r, 0.) + dir * t) / ht;
        vec3 sun = sunAt(h, dot(at, uSun));
        vec3 seen = loss(depth);
        sum += seen * step_ * (sun * (RAYLEIGH * d.x * around + MIE * d.y * ahead)
          // Light that has already bounced comes from everywhere.
          + (sun * .055 + sunAt(h + 14., dot(at, uSun)) * vec3(.022, .034, .05)) * (RAYLEIGH * d.x + MIE * .5 * d.y));
        depth += d * step_ * .5;
      }
      sum *= ${f(SUNSHINE)};
      // The faint glow of the night itself.
      gl_FragColor = vec4(sum + vec3(.0018, .003, .0072) * (1.2 - .5 * mu), 1.);
    }`);

  // The cloud map runs right round, but most of it is spent on the part of
  // the sky the camera faces.
  const WRAP = /* glsl */`
    float bearingAt(float x) { float t = x * 2. - 1.; return 3.14159265 * (.42 * t + .58 * t * t * t); }
    float acrossAt(float a) {
      float q = -a / (3.14159265 * .58) * .5, p = .42 / .58 / 3.;
      float s = sqrt(q * q + p * p * p);
      float t = sign(-q + s) * pow(abs(-q + s), 1. / 3.) + sign(-q - s) * pow(abs(-q - s), 1. / 3.);
      return .5 + .5 * t;
    }`;
  const clouds = passes.make({
    uVolume: { value: volume.texture }, uNoise: { value: noise }, uAir: air.uAir, uSun: air.uSun, uLight: air.uLight,
    before: { value: null }, keep: { value: 0 }, drift: { value: 0 }, turn: { value: 0 },
    uWeather: { value: new THREE.Vector3(0.5, 0.5, 0) }, // how much cloud, how tall the towers, how high the veil
  }, /* glsl */`
    varying vec2 st;
    precision highp sampler3D;
    uniform sampler3D uVolume;
    uniform sampler2D before;
    uniform float keep, drift, turn;
    uniform vec3 uWeather;
    ${NOISE}
    ${DOME}
    ${SCATTER}
    ${WRAP}
    // Where the towers stand: bearing, kilometres away, width, height.
    const vec4 TOWERS[6] = vec4[6](
      vec4(.3, 31., 7.5, 9.4), vec4(.62, 40., 9., 7.6), vec4(-.98, 37., 8., 7.8),
      vec4(-1.75, 30., 9., 8.6), vec4(1.6, 34., 10., 8.), vec4(2.75, 36., 10., 9.));
    // x: how much of the cell is cloud, y: how high it goes.
    vec2 weather(vec2 p) {
      float dist = length(p), bearing = atan(p.y, p.x);
      vec2 q = p + vec2(drift * 1.6, drift * .5);
      float field = fbm(q * .055 + 3.), fine = fbm(q * .21 + 17.);
      float cover = smoothstep(.5 - .2 * uWeather.x, .86 - .16 * uWeather.x, field * .74 + fine * .3);
      float top = 2.1 + 1.9 * fine;
      // A window is left open round the sun.
      float off = bearing - atan(uSun.z, uSun.x);
      cover *= 1. - .92 * exp(-off * off * 11.);
      for (int i = 0; i < 6; i++) {
        vec4 t = TOWERS[i];
        vec2 d = p - vec2(cos(t.x), sin(t.x)) * t.y;
        float in_ = exp(-dot(d, d) / (t.z * t.z)) * uWeather.y;
        in_ *= .72 + .56 * fine;
        cover = max(cover, smoothstep(.12, .62, in_));
        top = max(top, t.w * smoothstep(.05, .82, in_));
      }
      return vec2(cover, top);
    }
    float density(vec3 p, float h, vec2 w, bool full) {
      const float base = 1.15;
      if (h < base || h > w.y + .2 || w.x < .01) return 0.;
      float up = (h - base) / max(w.y - base, .3);
      // Flat below, billowing above, and narrower the higher it goes.
      float profile = smoothstep(0., .09, up) * (1. - smoothstep(.55, 1.06, up)) * mix(1., .78, up);
      vec3 q = vec3(p.x + drift * 1.6, h, p.z + drift * .5);
      vec4 n = texture(uVolume, q * vec3(.105, .135, .105));
      float d = n.r - (1. - w.x * profile);
      if (d <= 0.) return 0.;
      d /= max(w.x * profile, .12);
      if (full) {
        vec4 m = texture(uVolume, q * .41 + n.a * .12);
        float edge = mix(m.g, 1. - m.g, smoothstep(0., .35, up)) * .62 + m.b * .3;
        vec4 f = texture(uVolume, q * 1.27 + m.a * .2);
        edge = edge * .72 + mix(f.g, 1. - f.g, smoothstep(0., .5, up)) * .34;
        d -= edge * .62 * (1. - smoothstep(.25, 1.05, d));
      }
      return clamp(d * 2.1, 0., 1.);
    }
    float lobe(float c, float g) { return .0795775 * (1. - g * g) / pow(max(1. + g * g - 2. * g * c, 1e-3), 1.5); }
    float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
    void main() {
      float e = st.y * st.y * 1.57079633, a = bearingAt(st.x);
      vec3 dir = vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e));
      float cosine = dot(dir, uSun);
      vec3 horizon = clearSky(normalize(vec3(dir.x, .06, dir.z)), 2.), zenith = clearSky(vec3(0., 1., 0.), 5.), clear_ = clearSky(dir, 0.);
      float s = (-dir.y + sqrt(dir.y * dir.y + 2. * 1.15 / GROUND)) * GROUND;
      float end = min(95., (-dir.y + sqrt(dir.y * dir.y + 2. * 9.8 / GROUND)) * GROUND);
      vec3 sum = vec3(0.);
      float seen = 1.;
      float jitter = grain(gl_FragCoord.xy + turn * 5.588238);
      s += (.16 + .009 * s) * jitter;
      // The sun's light is worked out at three heights and read between.
      vec3 sunLow = sunAt(1., uSun.y), sunMid = sunAt(4., uSun.y), sunHigh = sunAt(9., uSun.y);
      for (int i = 0; i < 150; i++) {
        if (s > end || seen < .015) break;
        float pace = .13 + .0085 * s;
        vec3 p = dir * s;
        float h = p.y + dot(p.xz, p.xz) / (2. * GROUND);
        vec2 w = weather(p.xz);
        if (w.x < .02 || h > w.y + .3) { s += pace * 2.2; continue; }
        float d = density(p, h, w, true);
        if (d > .002) {
          // Towards the sun: long strides, since at this hour it shines
          // through the clouds from the side.
          float block_ = 0., far = .12;
          for (int k = 0; k < 6; k++) {
            float stride = .16 * pow(1.75, float(k));
            vec3 q = p + uSun * (far + stride * .5);
            float hq = q.y + dot(q.xz, q.xz) / (2. * GROUND);
            block_ += density(q, hq, weather(q.xz), k < 2) * stride;
            far += stride;
          }
          float thick = block_ * 5.2;
          vec3 sun = h < 4. ? mix(sunLow, sunMid, clamp((h - 1.) / 3., 0., 1.)) : mix(sunMid, sunHigh, clamp((h - 4.) / 5., 0., 1.));
          // Light that has bounced once, twice and three times inside goes
          // further and less straight each time.
          float glow = exp(-thick) * mix(lobe(cosine, .82), lobe(cosine, -.12), .42)
            + .55 * exp(-thick * .34) * mix(lobe(cosine, .42), lobe(cosine, -.06), .5)
            + .34 * exp(-thick * .1) * .0795775;
          float powder = 1. - .55 * exp(-d * 5.) * (.5 - .5 * cosine);
          float high = clamp((h - 1.15) / max(w.y - 1.15, .5), 0., 1.);
          vec3 around = mix(horizon * .5, zenith * 1.5 + horizon * .12, .22 + .78 * high) * (.34 + .66 * high);
          vec3 light = sun * ${f(SUNSHINE)} * glow * powder * 3.1 + around * .62;
          float gone = 1. - exp(-d * pace * 5.2);
          // Far clouds sink into the haze.
          float veil = 1. - exp(-s * (.0095 + .012 * exp(-h * .7)));
          sum += seen * gone * mix(light, mix(horizon, clear_, .4), veil);
          seen *= 1. - gone;
        }
        s += pace * (d > .002 ? 1. : 1.5);
      }
      // High ice cloud, combed out by the wind, which holds the light longest.
      if (seen > .02 && dir.y > .015) {
        float reach = (-dir.y + sqrt(dir.y * dir.y + 2. * 9. / GROUND)) * GROUND;
        vec2 p = dir.xz * reach + vec2(drift * 2.6, drift);
        p = mat2(.86, -.5, .5, .86) * p;
        float bend = fbm(p * .012 + 40.);
        float comb = fbm(vec2(p.x * .022 + bend * 2.2, p.y * .11 + bend * 1.4));
        float fine = fbm(vec2(p.x * .09, p.y * .52) + bend * 5.);
        float veil = smoothstep(.5 - .14 * uWeather.z, .95, comb * .74 + fine * .34) * smoothstep(.015, .12, dir.y);
        // Rows of small puffs where it thickens.
        float puffs = smoothstep(.45, .8, fbm(p * vec2(.32, .5) + bend * 3.)) * smoothstep(.52, .74, fbm(p * .02 + 71.));
        float thin = clamp(veil * .62 + puffs * .5 * uWeather.z, 0., .8);
        vec3 light = sunHigh * ${f(SUNSHINE)} * (.4 * lobe(cosine, .72) + .06) * 1.25 + zenith * .5 + horizon * .06;
        sum += seen * thin * mix(light, clear_, 1. - exp(-reach * .004));
        seen *= 1. - thin;
      }
      vec4 now = vec4(sum, 1. - seen);
      if (!(dot(now, vec4(1.)) < 1e6)) now = vec4(0.);
      gl_FragColor = mix(now, texture2D(before, st), keep);
    }`);

  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 4), new THREE.ShaderMaterial({
    uniforms: {
      ...air, uClouds: { value: banks[0].texture }, uSunAbove: { value: new THREE.Color() },
      uMoon: { value: new THREE.Vector3() }, uNight: { value: 0 },
    },
    depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      ${NOISE}
      ${DOME}
      ${WRAP}
      uniform sampler2D uClouds;
      uniform vec3 uMoon, uSunAbove;
      uniform float uNight;
      uniform vec4 uStorm, uGloom;
      varying vec3 ray;
      void main() {
        vec3 dir = normalize(ray);
        float level = max(dir.y, 0.);
        vec3 col = clearSky(dir, 0.);
        // Stars, each held to a cell of the dome so that none swims.
        if (uNight > .01) {
          vec2 grid = vec2(atan(dir.x, -dir.z) * cos(asin(level)), asin(level)) * 92.;
          for (int k = 0; k < 2; k++) {
            vec2 cell = floor(grid), at = fract(grid) - .5;
            vec4 r = textureLod(uNoise, (cell + .5 + float(k) * 71.) / 256., 0.);
            float size2 = .022 + .034 * r.b * r.b;
            float star = (1. - smoothstep(0., size2, length(at - (r.rg - .5) * .7))) * step(.62, r.a) * pow(r.b, 5.);
            col += star * mix(vec3(.7, .8, 1.), vec3(1., .85, .65), r.g) * .5 * uNight * smoothstep(.03, .3, level) * 1.;
            grid = grid * 1.83 + 31.;
          }
        }
        // A young moon following the sun down, its dark side lit by the earth.
        vec3 mx = normalize(cross(uMoon, vec3(0., 1., 0.))), my = cross(mx, uMoon);
        vec2 m = vec2(dot(dir, mx), dot(dir, my)) / .0105;
        float r2 = dot(m, m);
        if (r2 < 1. && dot(dir, uMoon) > 0.) {
          vec3 ball = vec3(m, sqrt(1. - r2));
          vec3 from = normalize(vec3(dot(uSun, mx), dot(uSun, my), -.42));
          float day = smoothstep(-.04, .22, dot(ball, from));
          float seas = .72 + .4 * noise2(m * 2.6 + 9.) - .16 * noise2(m * 7.);
          col += (vec3(.98, .93, .84) * day * .5 + vec3(.012, .015, .02)) * seas * (1. - smoothstep(.93, 1., r2)) * (.35 + .65 * uNight);
        }
        // The sun, wider than life, as a long lens would have it.
        float off = acos(clamp(dot(dir, uSun), -1., 1.));
        float rim = clamp(off / .0125, 0., 1.);
        float disc = (1. - smoothstep(.0119, .0131, off)) * smoothstep(-.004, .003, dir.y);
        vec3 burn = min(uSunAbove * 260., vec3(420.));
        col += disc * burn * pow(max(1. - rim * rim, .02), .35);

        // Break the edges of the cloud map up finer than its texels.
        vec2 at = vec2(acrossAt(atan(dir.z, dir.x)), sqrt(asin(level) / 1.57079633));
        vec2 fray = vec2(noise2(at * vec2(1700., 450.)) + noise2(at * vec2(3900., 1050.)) * .5, noise2(at * vec2(1600., 500.) + 40.) + noise2(at * vec2(3700., 1150.) + 9.) * .5) - .75;
        vec4 bank = texture2D(uClouds, at);
        float ragged = bank.a * (1. - bank.a) * 4. * smoothstep(.1, .45, bank.a);
        bank = texture2D(uClouds, at + fray * ragged * vec2(.0011, .0024));
        col = col * (1. - bank.a) + bank.rgb;
        // Where the storm will stand in front of it, let it go dark, or it
        // glows round the edge of everything between.
        if (uStorm.z > .001) {
          float top = uStorm.y * .7 / max(cameraPosition.x - uStorm.x, 60.) * max(-dir.x, 0.);
          col *= 1. - .92 * (1. - smoothstep(top - .06, top + .02, dir.y)) * smoothstep(0., .12, -dir.x);
          col = mix(col, uGloom.rgb, uGloom.w);
        }
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -10;

  let blank = true, front = 0, strip = 0, turn = 0;
  const was = new THREE.Vector4(9, 9, 9, 9);

  function march(from, to, keep) {
    const target = banks[1 - front], u = clouds.material.uniforms;
    u.before.value = banks[front].texture;
    u.keep.value = keep;
    u.turn.value = turn % 32;
    target.scissorTest = true;
    target.scissor.set(from, 0, to - from, size[1]);
    passes.draw(clouds, target);
    target.scissorTest = false;
  }
  function flip() {
    front = 1 - front;
    turn++;
    dome.material.uniforms.uClouds.value = banks[front].texture;
  }

  return {
    dome, volume: volume.texture,
    /** Everything has to be drawn again (a new context, or a jump in the song). */
    reset() { blank = true; },
    /** `weather` is [cover, towers, veil]; `drift` is how far the wind has carried the clouds, in km. */
    update({ sunAbove, moon, night, weather, drift }) {
      if (blank) {
        for (let k = 0; k < VOLUME; k++) {
          block.material.uniforms.slice.value = (k + 0.5) / VOLUME;
          passes.draw(block, volume, k);
        }
      }
      passes.draw(scatter, clear);
      const u = clouds.material.uniforms;
      u.uWeather.value.fromArray(weather);
      u.drift.value = drift;
      dome.material.uniforms.uSunAbove.value.copy(sunAbove);
      dome.material.uniforms.uMoon.value.copy(moon);
      dome.material.uniforms.uNight.value = night;
      // A seek is a different sky: redraw it in one go. Otherwise a strip.
      const { x, y, z, w } = was;
      const jump = Math.abs(air.uSun.value.y - x) > 0.004 || Math.abs(drift - y) > 0.6 || Math.abs(weather[1] - z) > 0.08 || Math.abs(weather[0] - w) > 0.08;
      if (blank || jump) {
        for (let k = 0; k < 3; k++) {
          march(0, size[0], k ? 0.6 : 0);
          flip();
        }
        strip = 0;
        was.set(air.uSun.value.y, drift, weather[1], weather[0]);
        blank = false;
        return;
      }
      march(Math.floor(size[0] * strip / STRIPS), Math.floor(size[0] * (strip + 1) / STRIPS), 0.55);
      if (++strip === STRIPS) {
        flip();
        strip = 0;
        was.set(air.uSun.value.y, drift, weather[1], weather[0]);
      }
    },
    dispose() {
      passes.dispose();
      volume.dispose();
      clear.dispose();
      for (const bank of banks) bank.dispose();
    },
  };
}
