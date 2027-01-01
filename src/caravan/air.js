import * as THREE from "three";
import { v3 } from "./gl.js";

export const LAMPS = 8;
export const TILE = 4096; // metres before the dune field repeats

/** The light and the air, shared by every material in the scene. Distances are metres. */
export const CONTACTS = 24;
export function createAir(noise) {
  return {
    uSun: { value: v3(1, 0.1, 0) },
    uLight: { value: new THREE.Color() }, // sunlight on a surface facing it
    uAir: { value: null }, // the clear sky, all the way round (sky.js)
    // Haze per metre, blown dust per metre, how fast the dust thins with height, and the clock.
    uHaze: { value: new THREE.Vector4(0.00012, 0.0004, 0.03, 0) },
    // The sandstorm: where its front stands (x), how high, how thick, and how
    // brightly it flickers inside.
    uStorm: { value: new THREE.Vector4(-1e5, 900, 0, 0) },
    uGloom: { value: new THREE.Vector4(0, 0, 0, 0) }, // colour of the light inside the storm, and how far everything is in it
    uNoise: { value: noise },
    uHeight: { value: null }, uDunes: { value: null }, // dunes.js
    uGround: { value: new THREE.Vector4() }, // what to add to x and z to stand on the baked field; the sun's height as a tangent (w)
    uShadow: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() },
    uCloseShadow: { value: null }, uCloseMatrix: { value: new THREE.Matrix4() }, uShaded: { value: 0 },
    uContact: { value: Array.from({ length: CONTACTS }, () => new THREE.Vector4(0, -1e4, 0, 0)) }, // what stands close over the sand: where, and how big
    uContactZone: { value: new THREE.Vector4(0, -1e4, 0, 0) },
    uLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, // where, and how far it carries
    uLampLight: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
    uPixel: { value: 800 }, // pixels per metre, one metre away
  };
}

export const NOISE = /* glsl */`
  uniform sampler2D uNoise;
  float hash11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float dot12(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p), w = f * f * (3. - 2. * f);
    vec2 a = i.xy + i.z * vec2(37., 17.), b = a + vec2(37., 17.);
    vec4 lo = vec4(dot12(a), dot12(a + vec2(1., 0.)), dot12(a + vec2(0., 1.)), dot12(a + 1.)), hi = vec4(dot12(b), dot12(b + vec2(1., 0.)), dot12(b + vec2(0., 1.)), dot12(b + 1.));
    vec4 m = mix(lo, hi, w.z);
    return mix(mix(m.x, m.y, w.x), mix(m.z, m.w, w.x), w.y);
  }
  float noise2(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return textureLod(uNoise, (i + f + .5) / 256., 0.).r;
  }
  float fbm(vec2 p) {
    float sum = 0., amp = .5;
    for (int i = 0; i < 4; i++) {
      sum += amp * noise2(p);
      p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3;
      amp *= .5;
    }
    return sum / .9375;
  }
`;
// The map of the clear sky covers the dome, with more of itself given to the
// horizon. Ambient light and distance haze are both read out of it, so what
// is far away fades into exactly the sky behind it.
export const DOME = /* glsl */`
  uniform sampler2D uAir;
  uniform vec3 uSun, uLight;
  vec2 airAt(vec3 dir) {
    return vec2(atan(dir.x, -dir.z) / 6.28318531 + .5, sqrt(clamp(asin(clamp(dir.y, 0., 1.)) / 1.57079633, 0., 1.)));
  }
  vec3 clearSky(vec3 dir, float blur) { return textureLod(uAir, airAt(dir), blur).rgb; }
`;
export const GROUND = /* glsl */`
  uniform highp sampler2D uHeight;
  uniform sampler2D uDunes;
  uniform vec4 uGround;
  // The field repeats, but no two repeats are quite as high.
  float swell(vec2 q) { return 1. + .2 * sin(q.x * .00071 + 1.3) * sin(q.y * .00093 + .4) + .1 * sin(q.x * .00031 - q.y * .00043); }
  // Slopes along x and z, the tangent of the skyline towards the sun, and height.
  vec4 duneAt(vec2 p, float lod) { vec2 q = p + uGround.xy; return textureLod(uDunes, q / ${TILE.toFixed(1)}, lod) * swell(q); }
`;
export const AIR = /* glsl */`
  ${NOISE}
  ${DOME}
  ${GROUND}
  uniform vec4 uHaze, uStorm, uGloom;
  uniform float uShaded, uPixel;
  uniform highp sampler2D uShadow, uCloseShadow;
  uniform mat4 uShadowMatrix, uCloseMatrix;
  uniform vec4 uLampAt[${LAMPS}];
  uniform vec3 uLampLight[${LAMPS}];

  // How deep in the storm a place is, in metres behind its front.
  float inStorm(vec3 w) {
    float ragged = (noise2(w.zy * .011 + vec2(0., uHaze.w * .02)) - .5) * 90. + (noise2(w.zy * .034 + vec2(uHaze.w * .05, 0.)) - .5) * 34.;
    return max(0., uStorm.x + ragged - w.x) * step(1e-6, uStorm.z);
  }
  vec3 hazeColour(vec3 dir) {
    vec3 c = clearSky(normalize(vec3(dir.x, max(dir.y, 0.) * .6 + .018, dir.z)), 1.5);
    return mix(c, uGloom.rgb, uGloom.w);
  }
  float hazeAmount(vec3 from, vec3 to) {
    float dist = distance(from, to), k = .0011;
    float y = k * (to.y - from.y);
    float column = abs(y) > 1e-3 ? (1. - exp(-y)) / y : 1.;
    return 1. - exp(-dist * uHaze.x * exp(-k * max(from.y, 0.)) * column);
  }
  // For what is drawn after the air has been put in (dust, glows).
  vec3 inHaze(vec3 colour, vec3 world) {
    return mix(colour, hazeColour(normalize(world - cameraPosition)), hazeAmount(cameraPosition, world));
  }

  // How much of a light gets here through the storm. Lamps carry further in
  // it than walls do.
  float carried(vec3 w) {
    if (uStorm.z < .001) return 1.;
    float dist = distance(w, cameraPosition), a = uStorm.x + 90. - w.x, b = uStorm.x + 90. - cameraPosition.x;
    float share = a > 0. && b > 0. ? 1. : a > 0. ? a / max(a - b, 1e-3) : b > 0. ? b / max(b - a, 1e-3) : 0.;
    return exp(-dist * share * uStorm.z * .3);
  }

  // The next dune's shadow. Something standing above the sand comes out of
  // it that much sooner.
  float overDunes(vec3 w) {
    vec4 d = duneAt(w.xz, 0.);
    float skyline = d.z - max(0., w.y - d.w) / 330.;
    return smoothstep(skyline - .006, skyline + .014, uGround.w);
  }
  float tap(highp sampler2D map, vec3 at, float bias, float texel) {
    float sum = 0.;
    for (int i = 0; i < 9; i++) {
      vec2 o = vec2(float(i % 3) - 1., float(i / 3) - 1.) * texel;
      sum += step(at.z - bias, textureLod(map, at.xy + o, 0.).r);
    }
    return sum / 9.;
  }
  float underCity(vec3 w) {
    if (uShaded < .5) return 1.;
    vec3 near = (uCloseMatrix * vec4(w, 1.)).xyz;
    vec2 edge = abs(near.xy - .5);
    float s = 1.;
    if (max(edge.x, edge.y) < .49 && near.z < 1.) s = tap(uCloseShadow, near, .00006, 1. / 1024.);
    vec3 at = (uShadowMatrix * vec4(w, 1.)).xyz;
    edge = abs(at.xy - .5);
    if (max(edge.x, edge.y) < .496 && at.z < 1.) s = min(s, tap(uShadow, at, .00022, .8 / 3072.));
    return s;
  }
  float sunlit(vec3 w) {
    return overDunes(w) * underCity(w) * exp(-inStorm(w) * .012);
  }
  // Light from all of the sky, by which way a surface faces.
  vec3 skylight(vec3 n) {
    vec3 up = textureLod(uAir, vec2(.5, .72), 6.).rgb;
    vec3 side = textureLod(uAir, vec2(atan(n.x, -n.z) / 6.28318531 + .5, .2), 4.5).rgb;
    vec3 c = mix(side * .55, up, .5 + .5 * n.y) * (.66 + .34 * n.y);
    // The lit sand below throws some of it back up.
    c += uLight * vec3(.62, .43, .28) * .055 * max(uSun.y * 4. + .2, 0.) * (.5 - .5 * n.y);
    return mix(c, uGloom.rgb * (.75 + .25 * n.y), uGloom.w);
  }
  vec3 lamplight(vec3 w, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 to = uLampAt[i].xyz - w;
      float d2 = dot(to, to), reach = uLampAt[i].w;
      if (d2 > reach * reach) continue;
      sum += uLampLight[i] * (.25 + .75 * max(dot(n, to) / sqrt(d2 + .0001), 0.)) / (d2 + reach * reach * (reach > 500. ? .0021 : .0012)) * (1. - smoothstep(reach * .5, reach, sqrt(d2)));
    }
    return sum;
  }
  // A matt surface. 'through' is how much light a thin one passes from behind.
  vec3 lit(vec3 albedo, vec3 n, vec3 w, float through, float sunny) {
    float face = dot(n, uSun);
    float sun = max(face, 0.) + through * max(-face, 0.);
    return albedo * (skylight(n) + (uLight * sun * sunny + lamplight(w, n)) * .3183);
  }
`;
