import * as THREE from "three";
import { v3 } from "./gl.js";

export const LAMPS = 2;

/** The light and the air, shared by every material in the scene. */
export function createAir(noise) {
  return {
    uSun: { value: v3(0, 0.1, -1) },
    uLight: { value: new THREE.Color() }, // sunlight on a surface facing it
    uAir: { value: null }, // the clear sky, all the way round (sky.js)
    // Haze per metre, mist per metre, how fast the mist thins with height,
    // and the clock that drifts it.
    uMist: { value: new THREE.Vector4(0.0002, 0.002, 0.2, 0) },
    uMirror: { value: 0 },
    uNoise: { value: noise },
    uShadow: { value: null }, uShadowMatrix: { value: new THREE.Matrix4() }, uShaded: { value: 0 },
    uLampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4()) }, // where, and how far it carries
    uLampLight: { value: Array.from({ length: LAMPS }, () => new THREE.Color(0, 0, 0)) },
    uPixel: { value: 800 }, // pixels per metre, one metre away
  };
}

// The map of the clear sky covers the dome, with more of itself given to the
// horizon. Ambient light and distance haze are both read out of it, so what
// is far away fades into exactly the sky behind it.
export const NOISE = /* glsl */`
  uniform sampler2D uNoise;
  float hash11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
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
export const DOME = /* glsl */`
  uniform sampler2D uAir;
  uniform vec3 uSun, uLight;
  vec2 airAt(vec3 dir) {
    return vec2(atan(dir.x, -dir.z) / 6.28318531 + .5, sqrt(clamp(asin(clamp(dir.y, 0., 1.)) / 1.57079633, 0., 1.)));
  }
  vec3 clearSky(vec3 dir, float blur) { return textureLod(uAir, airAt(dir), blur).rgb; }
`;
export const AIR = /* glsl */`
  ${NOISE}
  ${DOME}
  uniform vec4 uMist;
  uniform float uMirror, uShaded;
  uniform sampler2D uShadow;
  uniform mat4 uShadowMatrix;
  uniform vec4 uLampAt[${LAMPS}];
  uniform vec3 uLampLight[${LAMPS}];

  vec3 hazeColour(vec3 dir) {
    return clearSky(normalize(vec3(dir.x, max(dir.y, 0.) * .6 + .02, dir.z)), 1.5);
  }
  // An even haze plus a mist that lies on the water, summed along the ray.
  // The main view adds its near mist as a volume (lens.js) and asks for the
  // haze alone; the mirrored view has only this.
  float mistAmount(vec3 from, vec3 to) {
    vec3 ray = to - from;
    float dist = length(ray);
    float a = exp(-uMist.z * max(from.y, 0.)), b = exp(-uMist.z * max(to.y, 0.));
    float column = abs(ray.y) > .02 ? (a - b) / (uMist.z * ray.y) : a;
    float far = max(0., dist - 620.) / max(dist, 1.);
    return 1. - exp(-dist * (uMist.x + uMist.y * column * mix(far, 1., uMirror)));
  }
  vec3 inMist(vec3 colour, vec3 world) {
    return mix(colour, hazeColour(normalize(world - cameraPosition)), mistAmount(cameraPosition, world));
  }
  // How much sun gets past the drifting clouds, and past the abbey and trees.
  float cloudlight(vec2 p) {
    return mix(.3, 1., smoothstep(.34, .56, fbm(p * .0052 + vec2(uMist.w * .006, uMist.w * .002))));
  }
  float shadowed(vec3 world, float open) {
    if (uShaded < .5) return open;
    vec3 at = (uShadowMatrix * vec4(world, 1.)).xyz;
    vec2 edge = abs(at.xy - .5);
    if (max(edge.x, edge.y) > .495 || at.z > 1.) return open;
    float sum = 0.;
    for (int i = 0; i < 4; i++) {
      vec2 o = (vec2(float(i & 1), float(i >> 1)) - .5) * 1.4 / 2048.;
      sum += step(at.z - .0012, textureLod(uShadow, at.xy + o, 0.).r);
    }
    return open * sum * .25;
  }
  float sunlit(vec3 world) { return shadowed(world, cloudlight(world.xz)); }
  // Light from all of the sky, by which way a surface faces.
  vec3 skylight(vec3 n) {
    vec3 up = textureLod(uAir, vec2(.5, .72), 6.).rgb;
    vec3 side = textureLod(uAir, vec2(atan(n.x, -n.z) / 6.28318531 + .5, .2), 4.5).rgb;
    return mix(side * .55, up, .5 + .5 * n.y) * (.62 + .38 * n.y);
  }
  vec3 lamplight(vec3 world, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${LAMPS}; i++) {
      vec3 to = uLampAt[i].xyz - world;
      float d2 = dot(to, to), reach = uLampAt[i].w;
      sum += uLampLight[i] * (.35 + .65 * max(dot(n, to) / sqrt(d2 + .01), 0.)) / (d2 + .25) * smoothstep(reach * reach, 0., d2);
    }
    return sum;
  }
  // A matt surface. \`through\` is how much light a thin one passes from behind.
  // \`sunny\` is sunlit(world), which is worth working out only once.
  vec3 lit(vec3 albedo, vec3 n, vec3 world, float through, float sunny) {
    float face = dot(n, uSun);
    float sun = max(face, 0.) + through * max(-face, 0.);
    return albedo * (skylight(n) + (uLight * sun * sunny + lamplight(world, n)) * .3183);
  }
`;
