import * as THREE from "three";

// One atmosphere for everything in the picture. The sky, the sand, the city
// and the dust all fade into the same haze and vanish behind the same wall
// of the storm, so nothing has an edge the air does not explain.
const rgb = (r, g, b) => new THREE.Vector3(r, g, b);

export const TILE = 768; // the dune field repeats after this many units
export const SUN_AZIMUTH = 0.3; // radians off the city's heading

// Keep each crossing repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Four channels of soft tiling noise: billows (r), a second field (g),
// fine grain (b) and broad drifts (a).
function noiseTexture() {
  const size = 256;
  const rng = dice(7717);
  const data = new Uint8Array(size * size * 4);
  const fields = [[4, 5], [6, 4], [48, 2], [2, 3]];
  fields.forEach(([base, octaves], channel) => {
    const sum = new Float32Array(size * size);
    let weight = 0;
    for (let o = 0; o < octaves; o++) {
      const cells = base << o, gain = 0.5 ** o;
      const lattice = Float32Array.from({ length: cells * cells }, rng);
      weight += gain;
      for (let y = 0; y < size; y++) {
        const v = y / size * cells, j = Math.floor(v), fy = v - j, sy = fy * fy * (3 - 2 * fy);
        for (let x = 0; x < size; x++) {
          const u = x / size * cells, i = Math.floor(u), fx = u - i, sx = fx * fx * (3 - 2 * fx);
          const at = (a, b) => lattice[(b % cells) * cells + (a % cells)];
          sum[y * size + x] += gain * ((at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy)
            + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy);
        }
      }
    }
    for (let k = 0; k < sum.length; k++) data[k * 4 + channel] = 255 * sum[k] / weight;
  });
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

export const airGLSL = /* glsl */`
  uniform vec3 sunDir, sunColor, zenith, horizon, glowColor, stormLit, stormDark;
  uniform vec4 front;    // x: where the wall stands, y: its height, z: density, w: time
  uniform vec3 hazeAir;  // x: density, y: fall-off with height, z: how much of the wall is lit
  uniform sampler2D airNoise;

  // The sky without its sun, clouds or stars. The haze takes its colour
  // from the horizon in the same direction.
  vec3 skyColour(vec3 d) {
    float h = max(d.y, 0.);
    float toSun = max(dot(d, sunDir), 0.);
    vec2 flat_ = normalize(d.xz + 1e-5);
    float az = .5 + .5 * dot(flat_, normalize(sunDir.xz));
    vec3 c = mix(horizon, zenith, pow(h, .42));
    c = mix(c, horizon * .62 + zenith * .3, (1. - az) * exp(-h * 5.) * .55);
    c += glowColor * (.55 * pow(toSun, 20.) + .34 * pow(az, 4.) * exp(-h * 7.));
    return c;
  }

  // Rounded lobes, creased where they meet, rolling slowly down the face.
  float billow(vec2 p) {
    float t = front.w;
    float n = texture2D(airNoise, p * .0017 + vec2(.004, .011) * t).r;
    float m = texture2D(airNoise, p * .0052 + vec2(-.008, .026) * t).g;
    float f = texture2D(airNoise, p * .017 + vec2(.012, .05) * t).r;
    return .56 * n + .3 * (1. - abs(2. * m - 1.)) + .14 * (1. - abs(2. * f - 1.));
  }

  // The storm is everything behind a billowing front that stands across
  // the city's path. Returns its colour and how much of the ray it hides;
  // wallAt is how far along the ray its face is.
  float wallAt;
  vec4 wall(vec3 ro, vec3 d, float far, float thin) {
    wallAt = 0.;
    if (front.z <= 0.) return vec4(0.);
    float reach = 110.;
    float here = front.x + reach * (billow(ro.zy) - .5);
    bool within = ro.x < here;
    float t = 0.;
    vec3 q = ro;
    if (!within) {
      if (d.x > -1e-4) return vec4(0.);
      t = (front.x - ro.x) / d.x;
      q = ro + d * t;
      float first = billow(q.zy);
      t = max(0., (front.x + reach * (first - .5) - ro.x) / d.x);
      q = ro + d * t;
    }
    wallAt = t;
    float depth = within ? (d.x > 1e-4 ? min(far, (here - ro.x) / d.x + 30.) : far) : far - t;
    if (depth <= 0.) return vec4(0.);
    float b = billow(q.zy);
    float crest = front.y * (.62 + .6 * texture2D(airNoise, vec2(q.z * .0009, .37)).a);
    float tall = clamp(q.y / max(1., crest), 0., 1.);
    float mask = within ? 1. : 1. - smoothstep(crest - 26., crest, q.y + 90. * (.5 - b));
    float alpha = (1. - exp(-front.z * thin * depth)) * mask;
    if (alpha <= 0.) return vec4(0.);
    // Lobes catch the low sun, their undersides and the creases between
    // them stay dark, and the foot of the wall is in its own shadow.
    float lobe = smoothstep(.2, .85, b);
    float under = billow(q.zy + vec2(0., 8.)) - b;
    float top = clamp(.5 - 9. * under, 0., 1.);
    float lit = (.16 + .5 * pow(tall, .8) + .34 * lobe) * (.6 + .4 * top) * mix(.5, 1., smoothstep(0., .22, tall));
    vec3 c = mix(stormDark, stormLit, lit * hazeAir.z);
    c += stormLit * .25 * smoothstep(.72, 1., tall) * lobe * hazeAir.z;
    if (within) c = mix(stormDark, stormLit, .22 + .2 * b) * (.7 + .3 * hazeAir.z);
    return vec4(c, alpha);
  }

  float hazeOver(vec3 ro, vec3 d, float far) {
    float k = hazeAir.y;
    float drop = k * d.y * far;
    float fall = abs(drop) > 1e-3 ? (1. - exp(-drop)) / drop : 1.;
    return 1. - exp(-hazeAir.x * far * exp(-k * max(ro.y, 0.)) * fall);
  }

  // Everything solid is seen through the haze and, if it stands in the
  // storm, through the dust. Lamps carry further than walls: 'thin' < 1.
  vec3 throughAir(vec3 colour, vec3 pos, float thin) {
    vec3 ray = pos - cameraPosition;
    float far = length(ray);
    vec3 d = ray / far;
    vec3 fog = .8 * skyColour(normalize(vec3(d.x, .02 + .25 * max(d.y, 0.), d.z)));
    vec4 dust = wall(cameraPosition, d, far, thin);
    float carry = mix(1., .55, 1. - thin);
    colour = mix(colour, fog, hazeOver(cameraPosition, d, far) * carry);
    vec3 face = mix(dust.rgb, fog, hazeOver(cameraPosition, d, min(far, wallAt)) * carry);
    return mix(colour, face, dust.a);
  }
`;

// The hours of the crossing, as colours: golden hour, sunset, twilight, night.
const hours = [
  { at: 0, zenith: rgb(0.07, 0.09, 0.3), horizon: rgb(0.6, 0.36, 0.24), glow: rgb(0.62, 0.34, 0.14), sun: rgb(3.5, 2.5, 1.5), lift: 0.15 },
  { at: 0.45, zenith: rgb(0.085, 0.06, 0.26), horizon: rgb(0.62, 0.27, 0.15), glow: rgb(0.74, 0.27, 0.08), sun: rgb(3.3, 1.6, 0.66), lift: 0.075 },
  { at: 0.7, zenith: rgb(0.055, 0.038, 0.2), horizon: rgb(0.5, 0.17, 0.13), glow: rgb(0.68, 0.19, 0.06), sun: rgb(2, 0.62, 0.2), lift: 0.02 },
  { at: 0.84, zenith: rgb(0.028, 0.024, 0.13), horizon: rgb(0.23, 0.09, 0.14), glow: rgb(0.4, 0.11, 0.07), sun: rgb(0, 0, 0), lift: -0.035 },
  { at: 1, zenith: rgb(0.007, 0.009, 0.042), horizon: rgb(0.045, 0.034, 0.09), glow: rgb(0.11, 0.035, 0.05), sun: rgb(0, 0, 0), lift: -0.12 },
];
const sulfur = { zenith: rgb(0.26, 0.19, 0.09), horizon: rgb(0.6, 0.41, 0.14), glow: rgb(0.62, 0.4, 0.12) };

export function createAir() {
  const uniforms = {
    sunDir: { value: rgb(1, 0.2, 0) }, sunColor: { value: rgb(1, 1, 1) },
    zenith: { value: rgb(0, 0, 0) }, horizon: { value: rgb(0, 0, 0) }, glowColor: { value: rgb(0, 0, 0) },
    stormLit: { value: rgb(0, 0, 0) }, stormDark: { value: rgb(0, 0, 0) },
    front: { value: new THREE.Vector4(-2000, 240, 0, 0) },
    hazeAir: { value: rgb(0.002, 0.03, 1) },
    airNoise: { value: noiseTexture() },
  };
  const state = { lift: 0.2, sky: rgb(0, 0, 0), ground: rgb(0, 0, 0) };

  /** dusk 0-1, dust 0-1 (yellow still air), storm 0-1, wall position, clock. */
  function update({ dusk, dust, storm, wall, time, flash = 0 }) {
    const i = Math.max(1, hours.findIndex((h) => h.at >= dusk));
    const a = hours[i - 1], b = hours[i];
    const f = THREE.MathUtils.clamp((dusk - a.at) / (b.at - a.at), 0, 1);
    for (const [name, key] of [["zenith", "zenith"], ["horizon", "horizon"], ["glowColor", "glow"], ["sunColor", "sun"]]) {
      uniforms[name].value.lerpVectors(a[key], b[key], f);
    }
    state.lift = a.lift + (b.lift - a.lift) * f;
    // Dust in the air: the light goes yellow and flat, the sun is a coin.
    uniforms.zenith.value.lerp(sulfur.zenith, 0.8 * dust);
    uniforms.horizon.value.lerp(sulfur.horizon, 0.72 * dust);
    uniforms.glowColor.value.lerp(sulfur.glow, 0.6 * dust);
    uniforms.sunColor.value.multiplyScalar(1 - 0.5 * dust).multiply(rgb(1, 1 - 0.06 * dust, 1 - 0.3 * dust));
    const night = 1 - 0.75 * THREE.MathUtils.smoothstep(dusk, 0.7, 1);
    for (const key of ["zenith", "horizon", "glowColor"]) uniforms[key].value.multiplyScalar(1 + 0.2 * flash);
    const cos = Math.cos(state.lift);
    uniforms.sunDir.value.set(Math.cos(SUN_AZIMUTH) * cos, Math.sin(state.lift), -Math.sin(SUN_AZIMUTH) * cos);
    uniforms.hazeAir.value.set(0.00105 + 0.0052 * dust, 0.021 - 0.009 * dust,
      THREE.MathUtils.clamp(uniforms.sunColor.value.x / 2.4, 0.12, 1));
    uniforms.front.value.set(wall, 210, storm > 0 ? 0.085 * storm : 0, time);
    uniforms.stormLit.value.set(1.45, 0.74, 0.3).multiplyScalar(night).lerp(uniforms.horizon.value, 0.2);
    uniforms.stormDark.value.set(0.13, 0.066, 0.045).multiplyScalar(night).lerp(uniforms.zenith.value, 0.2);
    // What the hemisphere light should be: the sky overhead, and the sand's own bounce.
    state.sky.copy(uniforms.zenith.value).lerp(uniforms.horizon.value, 0.3);
    state.ground.copy(uniforms.horizon.value).multiply(rgb(0.6, 0.42, 0.3)).addScaledVector(uniforms.sunColor.value, 0.05);
    return state;
  }

  function dispose() {
    uniforms.airNoise.value.dispose();
  }
  return { uniforms, update, state, dispose };
}

/**
 * Put a standard material in the shared air. `extra` can add its own
 * uniforms and edit the shader further: extra(shader).
 */
export function inAir(material, air, extra = null, thin = 1) {
  material.fog = false;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, air.uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 airPos;")
      .replace("#include <project_vertex>", /* glsl */`#include <project_vertex>
        vec4 airPoint = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          airPoint = instanceMatrix * airPoint;
        #endif
        airPos = (modelMatrix * airPoint).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 airPos;\n${airGLSL}`)
      .replace("#include <opaque_fragment>", /* glsl */`
        outgoingLight = throughAir(outgoingLight, airPos, ${thin.toFixed(2)});
        #include <opaque_fragment>`);
    extra?.(shader);
  };
  // Materials that edit the shader differently must not share a program.
  material.customProgramCacheKey = () => `caravan:${thin}:${extra ? extra.tag ?? extra.toString().length : ""}`;
  return material;
}

/**
 * Years in the desert, for inAir's `extra`: stains and streaks that stay
 * with the surface, sand lying on anything flat, and the sky along edges
 * seen side-on.
 */
export function weathered(shader) {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 grainAt;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\ngrainAt = position;");
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 grainAt;")
    .replace("#include <normal_fragment_maps>", /* glsl */`#include <normal_fragment_maps>
      vec3 upward = inverseTransformDirection(normal, viewMatrix);
      float blotch = texture2D(airNoise, grainAt.xy * .13 + grainAt.z * .071).r;
      float streak = texture2D(airNoise, vec2(grainAt.x * .83 + grainAt.z * .69, grainAt.y * .055)).g;
      float pitted = texture2D(airNoise, grainAt.xz * 1.7 + grainAt.y * 1.3).b;
      diffuseColor.rgb *= (.74 + .46 * blotch) * (.8 + .34 * streak) * (.9 + .2 * pitted);
      float lying = smoothstep(.5, .95, upward.y) * (.3 + .6 * blotch);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.6, .45, .31), lying * .6);
      roughnessFactor = mix(roughnessFactor, 1., lying);`)
    .replace("#include <lights_fragment_end>", /* glsl */`#include <lights_fragment_end>
      float rim = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 3.5);
      reflectedLight.indirectSpecular += mix(horizon, zenith, .35) * rim * .3;`);
}
weathered.tag = "weathered";
