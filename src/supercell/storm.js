import * as THREE from "three";
import { bakeNoise } from "./noise.js";
import { MACRO, SUN } from "./world.js";

export const LIGHTS = 8, RINGS = 2, SHEETS = 6;

const screen = /* glsl */`
  out vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 1., 1.);
  }`;

// The sky behind everything, shared by the cloud march and the full-size
// picture (which adds the stars, too fine for the half-size cloud buffer).
export const SKY = /* glsl */`
  const vec3 sunward = vec3(${SUN.map((x) => x.toFixed(5)).join(",")});
  vec3 dusk(vec3 d) {
    // The sun has just gone: an amber band on the western horizon, rose
    // above it, and indigo night overhead and to the east.
    float facing = clamp(dot(normalize(d.xz + 1e-5), normalize(sunward.xz)) * .5 + .5, 0., 1.);
    float up = max(d.y, 0.);
    vec3 c = mix(vec3(.0035, .005, .017), vec3(.02, .024, .075), exp(-up * 2.6));
    c += vec3(.26, .07, .12) * exp(-up * 4.4) * (.1 + .9 * pow(facing, 1.6));
    c += vec3(1.05, .33, .075) * exp(-up * 9.5) * pow(facing, 3.2);
    c += vec3(.05, .035, .1) * exp(-up * 7.) * (1. - facing);
    float glare = max(dot(d, normalize(vec3(sunward.x, -.02, sunward.z))), 0.);
    c += vec3(.8, .25, .06) * pow(glare, 60.) * exp(-up * 6.);
    return c;
  }`;

const march = /* glsl */`
  precision highp sampler3D;
  uniform sampler3D noise;
  uniform mat4 viewInverse, projectionInverse;
  uniform vec3 eye, ship;
  uniform float time, swell, veil, shipRange, mood, cone;
  uniform vec4 lights[${LIGHTS}];
  uniform vec3 glow[${LIGHTS}];
  uniform vec4 rings[${RINGS}];
  uniform vec3 ringGlow[${RINGS}];
  uniform vec4 churn;
  uniform vec4 sheetPlace[${SHEETS}];
  uniform vec4 sheetShape[${SHEETS}];
  uniform vec3 sheetGlow[${SHEETS}];
  in vec2 st;
  layout(location = 0) out highp vec4 colour;
  layout(location = 1) out highp vec4 depths;
  ${MACRO}
  ${SKY}
  float sq(float x) { return x * x; }

  // Cover with the music in it: the deck heaves with the sub, a shock ring
  // shoves the vapour outwards and the mid bass folds the nearest wall.
  float cover(vec3 p) {
    for (int i = 0; i < ${RINGS}; i++) {
      if (ringGlow[i].x <= 0.) continue;
      vec3 v = p - rings[i].xyz;
      float d = length(v);
      float band = exp(-sq((d - rings[i].w) / .42));
      p -= v / max(d, .01) * band * .34 * min(1., dot(ringGlow[i], vec3(.04)));
    }
    if (churn.w > 0.) {
      vec3 c = p - churn.xyz;
      float folding = churn.w * exp(-dot(c, c) / 14.);
      p += folding * .3 * sin(p.yzx * vec3(2.3, 1.9, 2.6) + time * vec3(2.9, -2.3, 2.6));
    }
    p.y -= ss(3.2, 0., p.y) * swell * (.3 + .26 * sin(p.x * .31 - time * .7) * sin(p.z * .27 + time * .5));
    return macro(p);
  }
  vec3 wind() { return time * vec3(.0035, -.011, .0021); }
  // Three scales of billow, so a ten-kilometre wall is built of small
  // heads. Cloud stands wherever the noise rises above what the cover leaves
  // bare. Far away the fine scales are read from coarser levels of the volume.
  float grain(vec3 p, float t) {
    return textureLod(noise, p * .66 + wind() * 3.4, log2(1. + t * cone * 42.)).g;
  }
  float body(vec3 p, float m, float t, float fine) {
    float base = textureLod(noise, p * .118 + wind(), log2(1. + t * cone * 7.5)).r;
    float heads = textureLod(noise, p.zxy * .33 + wind() * 2.1, log2(1. + t * cone * 21.)).r;
    float near = ss(40., 8., t);
    base = mix(base, heads, .3 * ss(60., 12., t)) + .16 * (fine - .5) * near;
    float d = clamp((base - (1. - m) * 1.02) * 5.5, 0., 1.);
    return clamp(d - (1. - fine) * .62 * (1. - d * .85) * near, 0., 1.);
  }
  float coarse(vec3 p) {
    float m = macro(p);
    if (m < .004) return 0.;
    return clamp((textureLod(noise, p * .118 + wind(), 1.).r - (1. - m) * 1.02) * 5.5, 0., 1.);
  }

  // One luminous sheet per pad or voice: where does this ray cross it, and
  // how brightly? The Gaussian thickness is integrated along the ray.
  vec4 sheet(int i, vec3 ro, vec3 rd) {
    vec3 tint = sheetGlow[i];
    if (tint.x + tint.y + tint.z < .0005) return vec4(0., 0., 0., 1e9);
    vec4 place = sheetPlace[i], shape = sheetShape[i];
    vec2 along = shape.xy, across = vec2(-along.y, along.x);
    float s0 = dot(ro.xz - place.xy, across), s1 = dot(rd.xz, across);
    float t = -s0 / (abs(s1) < 1e-4 ? 1e-4 : s1);
    for (int k = 0; k < 2; k++) {
      // The sheet hangs in folds.
      float u = dot(ro.xz + rd.xz * t - place.xy, along);
      t = -(s0 + .34 * sin(u * 1.25 + shape.w * 6.) + .12 * sin(u * 3.1 - time * .21)) / (abs(s1) < 1e-4 ? 1e-4 : s1);
    }
    if (t < .05) return vec4(0., 0., 0., 1e9);
    vec3 p = ro + rd * t;
    float u = dot(p.xz - place.xy, along);
    float h = (p.y - place.z) / (place.w - place.z);
    if (h < 0. || h > 1.) return vec4(0., 0., 0., 1e9);
    float thick = min(.9, .13 / max(abs(s1), .03));
    float reach = shape.w > 2.5 ? ss(1.7, .5, abs(u)) : ss(3.4, 1.6, abs(u));
    float pitch = shape.z;
    vec3 c;
    if (shape.w > 2.5) {
      // Rain: streaks fall from the cloud base and thin out below it.
      float streak = texture(noise, vec3(u * 2.3 + p.y * .2, p.y * .11 + time * .09, shape.w)).b;
      streak = .22 + .9 * ss(.36, .78, streak);
      float band = .3 + exp(-sq((h - mix(.2, .9, pitch)) / .2));
      c = tint * streak * band * ss(0., .12, h) * ss(1., .7, h);
    } else {
      // Aurora: fine rays, a hard lower hem, and a second colour above it.
      float rays = texture(noise, vec3(u * .55, .37 + shape.w, time * .013)).b;
      rays = .25 + 1.9 * pow(clamp(rays * 1.5 - .25, 0., 1.), 2.);
      float hem = mix(.06, .5, pitch);
      float fall = ss(hem - .07, hem, h) * exp(-(h - hem) * 3.2);
      c = mix(tint, tint.brg * vec3(1.2, .5, 1.3), ss(hem, hem + .5, h)) * rays * fall * 1.6;
    }
    return vec4(c * thick * reach, t);
  }

  void main() {
    vec4 corner = projectionInverse * vec4(st * 2. - 1., 1., 1.);
    vec3 rd = normalize((viewInverse * vec4(corner.xyz / corner.w, 0.)).xyz);
    vec3 ro = eye;
    vec3 back = dusk(rd);
    vec3 haze = dusk(normalize(vec3(rd.x, .035, rd.z))) * .4;
    float toward = dot(rd, sunward);
    // Cloud scatters forwards: edges between us and the afterglow burn.
    float phase = .34 + .3 * (toward * .5 + .5) + 1.7 * pow(max(toward, 0.), 5.);

    vec4 sheets[${SHEETS}];
    for (int i = 0; i < ${SHEETS}; i++) sheets[i] = sheet(i, ro, rd);
    vec3 before0 = vec3(sheets[0].w, sheets[1].w, sheets[2].w);
    vec3 before1 = vec3(sheets[3].w, sheets[4].w, sheets[5].w);
    vec3 clear0 = vec3(1.), clear1 = vec3(1.);

    float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float t = .03 + .1 * jitter;
    float T = 1., Tship = 1.;
    vec3 col = vec3(0.);
    float fog = veil * veil;
    float last = 0., stride = 0.;
    int close = 0;
    bool outside = true;
    for (int i = 0; i < 96; i++) {
      vec3 p = ro + rd * t;
      if (t > 75. || T < .012 || p.y > 14.5 && rd.y > 0. || p.y < -1.8) break;
      float m = cover(p);
      float d = 0., fine = .5, inCloud = 1.;
      float dt = max(.26, .06 * t);
      if (m > .004) {
        dt = max(.055, .019 * t);
        fine = grain(p, t);
        d = body(p, m, t, fine);
      }
      // A long stride that lands inside cloud goes back and takes the same
      // ground in four, so the surface is found at the same depth for every
      // pixel and does not speckle.
      if (d > .01 && outside && last > .12) {
        outside = false;
        t -= last * (1. - .25 * jitter);
        close = 4;
        stride = last * .27;
        last = 0.;
        continue;
      }
      outside = d <= .01 && close == 0;
      if (close > 0) {
        close--;
        dt = min(dt, stride);
      }
      last = dt;
      if (fog > .001) {
        // Inside the veil the ship keeps a pocket of thinner air round it.
        float pocket = ss(.25, 1.1, length(p - ship) / max(shipRange, .2));
        float mist = texture(noise, p * .45 + vec3(time * .05, time * .02, 0.)).b;
        float murk = fog * mix(.28, 1., pocket) * (.5 + 1.1 * mist);
        inCloud = d / max(d + murk, 1e-4);
        d += murk;
        dt = min(dt, max(.06, .05 * t));
      }
      if (d > .002) {
        // Short looks towards the afterglow and straight up for self-shadow,
        // two long ones for the shadow of the whole tower.
        float thick = coarse(p + sunward * .22) * .35 + coarse(p + sunward * .8) * .9;
        float roof = coarse(p + vec3(0., .32, 0.));
        float shade = 0.;
        for (int k = 0; k < 4; k++) shade = max(shade, macro(p + sunward * (1.7 + 2.15 * float(k) + .35 * float(k * k))));
        // Nothing inside the tower sees the low sun, the eye least of all.
        shade = max(shade, ss(5.4, 4.2, length(p.xz)) * ss(11.2, 9.6, p.y));
        shade = 1. - .96 * shade;
        // The small heads catch the light on the side towards it.
        float relief = clamp(1. + 1.9 * (fine - grain(p + normalize(sunward + vec3(0., .8, 0.)) * .1, t)), .35, 1.7);
        float lit = max(exp(-thick * 4.6), .07 * exp(-thick * .8)) * shade;
        // The earth's shadow has climbed the storm: the deck is in dusk,
        // the tower reddens and only the anvil still holds gold.
        float high = ss(.5, 10.5, p.y);
        vec3 sunlight = mix(vec3(1.7, .22, .14), vec3(3.7, 1.25, .34), high) * (.06 + .94 * high) * mood;
        vec3 ambient = mix(vec3(.008, .008, .022), vec3(.042, .044, .115), ss(-.5, 11.5, p.y));
        ambient *= (.35 + .65 * exp(-roof * 2.6)) * (1. - .5 * d) * mood;
        vec3 inside = vec3(0.);
        for (int k = 0; k < ${LIGHTS}; k++) {
          if (glow[k].x + glow[k].y + glow[k].z <= 0.) continue;
          vec3 v = p - lights[k].xyz;
          float r2 = dot(v, v) / (lights[k].w * lights[k].w);
          inside += glow[k] / (1. + r2 * (3. + 2. * r2));
        }
        for (int k = 0; k < ${RINGS}; k++) {
          if (ringGlow[k].x <= 0.) continue;
          float away = length(p - rings[k].xyz);
          inside += ringGlow[k] * exp(-sq((away - rings[k].w) / .3)) / (1. + away * away * .3);
        }
        // Deep in the veil only the lightning reaches us.
        vec3 light = (sunlight * lit * phase * inCloud * mix(1., .1, fog) + ambient * mix(1.7, 1., inCloud)) * mix(1., relief, ss(30., 6., t)) + inside;
        light = mix(light, haze, 1. - exp(-t * .03));
        float through = exp(-d * dt * 6.5);
        col += T * light * (1. - through);
        T *= through;
      }
      if (t < shipRange) Tship = T;
      clear0 = mix(clear0, vec3(T), step(vec3(t), before0));
      clear1 = mix(clear1, vec3(T), step(vec3(t), before1));
      t += dt;
    }
    if (shipRange > t) Tship = T;
    clear0 = mix(clear0, vec3(T), step(vec3(t), before0));
    clear1 = mix(clear1, vec3(T), step(vec3(t), before1));
    for (int i = 0; i < 3; i++) {
      col += sheets[i].rgb * clear0[i] + sheets[i + 3].rgb * clear1[i];
    }
    col += T * back;
    colour = vec4(col, 1.);
    depths = vec4(T, Tship, 0., 1.);
  }`;

// Lay the half-size clouds behind the scene, softened across their coarse
// pixels, and prick the stars through whatever sky is left.
const backdrop = /* glsl */`
  uniform sampler2D clouds, depths;
  uniform mat4 viewInverse, projectionInverse;
  uniform float time, twinkle;
  in vec2 st;
  out highp vec4 colour;
  void main() {
    vec2 px = 1. / vec2(textureSize(clouds, 0));
    vec3 c = .32 * texture(clouds, st).rgb + .17 * (texture(clouds, st + px).rgb + texture(clouds, st - px).rgb
      + texture(clouds, st + px * vec2(1., -1.)).rgb + texture(clouds, st - px * vec2(1., -1.)).rgb);
    vec4 corner = projectionInverse * vec4(st * 2. - 1., 1., 1.);
    vec3 rd = normalize((viewInverse * vec4(corner.xyz / corner.w, 0.)).xyz);
    vec3 cell = rd * 190.;
    vec3 id = floor(cell);
    float h = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
    float size = fract(h * 91.7);
    float star = step(.9936, h) * (1. - smoothstep(0., .3 + .2 * size, length(fract(cell) - .5)));
    star *= (.25 + 2.6 * size * size) * (1. + twinkle * .6 * sin(time * (2. + 5. * size) + h * 90.));
    vec3 tint = mix(vec3(1., .78, .6), vec3(.7, .82, 1.), fract(h * 17.3));
    float open = texture(depths, st).r * smoothstep(-.02, .3, rd.y);
    c += star * tint * open * 1.5;
    colour = vec4(c, 1.);
  }`;

export function createStorm(renderer) {
  const hdr = renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float");
  const size = 64;
  const noise = new THREE.Data3DTexture(bakeNoise(size), size, size, size);
  noise.format = THREE.RGBAFormat;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.magFilter = THREE.LinearFilter;
  noise.minFilter = THREE.LinearMipmapLinearFilter;
  noise.generateMipmaps = true;
  noise.needsUpdate = true;

  const target = new THREE.WebGLRenderTarget(4, 4, {
    count: 2, type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false,
  });
  const vectors = (n, make) => Array.from({ length: n }, make);
  const uniforms = {
    noise: { value: noise },
    viewInverse: { value: new THREE.Matrix4() },
    projectionInverse: { value: new THREE.Matrix4() },
    eye: { value: new THREE.Vector3() },
    ship: { value: new THREE.Vector3() },
    shipRange: { value: 1 },
    time: { value: 0 },
    swell: { value: 0 },
    veil: { value: 0 },
    mood: { value: 1 },
    cone: { value: 0.004 },
    lights: { value: vectors(LIGHTS, () => new THREE.Vector4(0, 0, 0, 1)) },
    glow: { value: vectors(LIGHTS, () => new THREE.Vector3()) },
    rings: { value: vectors(RINGS, () => new THREE.Vector4()) },
    ringGlow: { value: vectors(RINGS, () => new THREE.Vector3()) },
    churn: { value: new THREE.Vector4() },
    sheetPlace: { value: vectors(SHEETS, () => new THREE.Vector4(0, 0, 0, 1)) },
    sheetShape: { value: vectors(SHEETS, () => new THREE.Vector4(1, 0, 0, 0)) },
    sheetGlow: { value: vectors(SHEETS, () => new THREE.Vector3()) },
  };
  const plane = new THREE.PlaneGeometry(2, 2);
  const options = { depthTest: false, depthWrite: false, glslVersion: THREE.GLSL3, vertexShader: screen };
  const clouds = new THREE.Mesh(plane, new THREE.ShaderMaterial({ ...options, uniforms, fragmentShader: march }));
  clouds.frustumCulled = false;
  // The backdrop sits in the main scene, behind the ship.
  const sky = new THREE.Mesh(plane, new THREE.ShaderMaterial({
    ...options, fragmentShader: backdrop,
    uniforms: {
      clouds: { value: target.textures[0] }, depths: { value: target.textures[1] },
      viewInverse: uniforms.viewInverse, projectionInverse: uniforms.projectionInverse,
      time: { value: 0 }, twinkle: { value: 1 },
    },
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -10;

  return {
    uniforms, sky, target,
    render(camera, width, height) {
      // A quarter of the pixels: clouds are soft, and this is the costly pass.
      const w = Math.ceil(width / 2), h = Math.ceil(height / 2);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      uniforms.viewInverse.value.copy(camera.matrixWorld);
      uniforms.projectionInverse.value.copy(camera.projectionMatrixInverse);
      uniforms.eye.value.setFromMatrixPosition(camera.matrixWorld);
      uniforms.cone.value = 2 * Math.tan(camera.fov * Math.PI / 360) / h;
      renderer.setRenderTarget(target);
      renderer.render(clouds, camera);
    },
    dispose() {
      noise.dispose();
      target.dispose();
      plane.dispose();
      clouds.material.dispose();
      sky.material.dispose();
    },
  };
}
