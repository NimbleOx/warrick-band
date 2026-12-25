import * as THREE from "three";
import { PETALS, PLATE, ROOF, SLAB, STONES, WALL } from "./hall.js";

const f = (x) => x.toFixed(4);

// One set of uniforms for every material: the sun, the sky, the shadow map
// and the monoliths (their inlays light the stone and sand around them).
export function createWorld(grain) {
  return {
    sunDir: { value: new THREE.Vector3(0, 1, 0) },
    sunColor: { value: new THREE.Color() },
    skyColor: { value: new THREE.Color() },
    bounceColor: { value: new THREE.Color() },
    hazeColor: { value: new THREE.Color() },
    shadowMap: { value: null },
    shadowMatrix: { value: new THREE.Matrix4() },
    shadowTexel: { value: 1 / 2048 },
    grain: { value: grain },
    clock: { value: 0 },
    dawn: { value: 1 },
    flood: { value: 0 },
    open: { value: 0 },
    slots: { value: new Float32Array(PETALS) },
    turn: { value: 0 },
    // xyz where a monolith's inlays are, w how brightly they burn.
    lamps: { value: Array.from({ length: STONES }, () => new THREE.Vector4()) },
    lampColors: { value: Array.from({ length: STONES }, () => new THREE.Color()) },
    // x lift, y level, z attack, w the seconds since its last note began.
    stones: { value: Array.from({ length: STONES }, () => new THREE.Vector4()) },
    // How faint each monolith is drawn because it stands before the sand.
    faint: { value: new Float32Array(STONES) },
    // x and z of its foot, y its height, w its turn about the vertical.
    feet: { value: Array.from({ length: STONES }, () => new THREE.Vector4()) },
  };
}

// The roof is a stone iris: twelve wedges with slots between them that slide
// open one by one, and the whole ring draws back at the climax. One function
// says where it is open, for the roof itself and for the shadow it casts.
// (`open` is declared with the light, or by the depth pass.)
export const roof = /* glsl */`
  uniform float slots[${PETALS}];
  uniform float turn;
  // > 0 inside an opening, in metres from its edge.
  float gap(vec2 p) {
    float r = length(p);
    float a = atan(p.x, p.y) - turn;
    float wedge = ${f(Math.PI * 2 / PETALS)};
    float k = floor(a / wedge + .5);
    float across = abs(a - k * wedge) * r;
    int i = int(mod(k, ${PETALS}.));
    float chip = .11 * sin(r * 2.9 + k * 4.1) + .07 * sin(r * 7.3 - k * 2.3);
    float wide = slots[i] * (.3 + .1 * sin(k * 5.7)) * (1. + chip);
    float along = min(r - (2.2 + .9 * sin(k * 3.3)), ${f(WALL - 5.6)} - r);
    float slot = min(wide - across, along);
    float eye = open * 11.4 * (1. + .035 * cos(a * ${PETALS}.)) - r - .02;
    return max(slot, eye);
  }`;

export const light = /* glsl */`
  uniform vec3 sunDir, sunColor, skyColor, bounceColor, hazeColor;
  uniform sampler2D shadowMap;
  uniform mat4 shadowMatrix;
  uniform float shadowTexel, clock, flood, open, dawn;
  uniform highp sampler3D grain;
  uniform vec4 lamps[${STONES}];
  uniform vec3 lampColors[${STONES}];

  float lit1(vec3 p, float bias) {
    vec3 c = (shadowMatrix * vec4(p, 1.)).xyz * .5 + .5;
    if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
    return step(c.z - bias, texture2D(shadowMap, c.xy).r);
  }
  // Five taps turned by a per-pixel angle: a soft edge without banding.
  float sunlight(vec3 p, vec3 n) {
    vec3 c = (shadowMatrix * vec4(p + n * .05, 1.)).xyz * .5 + .5;
    if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
    float turn = 6.2832 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
    vec2 e = shadowTexel * 1.6 * vec2(cos(turn), sin(turn));
    float bias = .0016;
    float sum = step(c.z - bias, texture2D(shadowMap, c.xy).r);
    sum += step(c.z - bias, texture2D(shadowMap, c.xy + e).r);
    sum += step(c.z - bias, texture2D(shadowMap, c.xy - e).r);
    sum += step(c.z - bias, texture2D(shadowMap, c.xy + e.yx * vec2(-1., 1.)).r);
    sum += step(c.z - bias, texture2D(shadowMap, c.xy - e.yx * vec2(-1., 1.)).r);
    return sum * .2;
  }
  // What reaches a surface without the sun: daylight between the piers,
  // sky through the opened roof and warm light off the lit sand.
  vec3 ambient(vec3 p, vec3 n) {
    float r = length(p.xz);
    vec3 outward = vec3(p.x, 0., p.z) / max(r, .001);
    float rim = smoothstep(${f(PLATE - 2)}, ${f(WALL)}, r);
    vec3 a = hazeColor * dawn * (.05 + .62 * rim * rim) * (.3 + .7 * max(0., dot(n, outward) * .8 + .2));
    a += skyColor * open * (.25 + .6 * max(0., n.y)) * (1. - .6 * rim);
    float under = .5 - .5 * n.y;
    a += bounceColor * flood * (.45 + .9 * under) * exp(-max(p.y, 0.) * .045);
    return a;
  }
  // The inlays of the ringing monoliths, as small coloured lamps.
  vec3 lamplight(vec3 p, vec3 n) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${STONES}; i++) {
      if (lamps[i].w < .004) continue;
      vec3 d = lamps[i].xyz - p;
      float far = dot(d, d);
      sum += lampColors[i] * lamps[i].w * (.3 + .7 * max(0., dot(n, d) * inversesqrt(far + .01))) / (1. + .5 * far + .04 * far * far);
    }
    return sum;
  }
  // Dust in the air takes the colour of the day with distance.
  vec3 haze(vec3 color, vec3 p) {
    float d = distance(cameraPosition, p);
    float inside = 1. - smoothstep(${f(WALL)}, ${f(WALL + 30)}, length(p.xz));
    float f = 1. - exp(-d * mix(.0058, .0022, inside));
    return mix(color, hazeColor * mix(1., .1 + .45 * flood, inside), f);
  }`;

export const ROOF_TOP = ROOF + SLAB;
