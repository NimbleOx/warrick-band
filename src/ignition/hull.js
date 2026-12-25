import * as THREE from "three";

// Light channels. The hull shader looks up each lit part of the vehicle and
// the pad in one small texture that the score rewrites every frame:
// rgb is colour times level, a is the pitch cursor (0 to 1 across the ring).
export const CHANNELS = 64;
export const CHANNEL = { band: 0, heat: 16, gantry: 24, beacon: 40, flood: 48, window: 49 };

// One set of uniforms lights the vehicle, everything that falls off it and
// the pad, so they stay in step with the sky.
export function createLights(noise) {
  const data = new Float32Array(CHANNELS * 4);
  const channels = new THREE.DataTexture(data, CHANNELS, 1, THREE.RGBAFormat, THREE.FloatType);
  channels.needsUpdate = true;
  return {
    data,
    channels,
    uniforms: {
      sun: { value: new THREE.Vector3(1, 0, 0) },
      sunTint: { value: new THREE.Color(0, 0, 0) },
      skyTint: { value: new THREE.Color(0.01, 0.014, 0.03) },
      moon: { value: new THREE.Vector3(-0.34, 0.52, 0.78).normalize() },
      moonTint: { value: new THREE.Color(0.06, 0.085, 0.14) },
      earthTint: { value: new THREE.Color(0.004, 0.005, 0.008) },
      lamps: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
      lampTint: { value: new THREE.Color(1, 0.86, 0.66) },
      flare: { value: new THREE.Vector3() },
      flareTint: { value: new THREE.Color(0, 0, 0) },
      haze: { value: new THREE.Vector4(0, 0, 0, 0) }, // colour, and density per metre
      channels: { value: channels },
      grain: { value: noise },
      frost: { value: 1 },
      time: { value: 0 },
    },
  };
}

const vertexShader = /* glsl */`
  attribute vec3 tint;
  attribute vec4 surf;
  attribute vec2 coat;
  attribute float band;
  varying vec3 place, facing, paint;
  varying vec4 finish;
  varying vec2 skin;
  varying float across;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    place = world.xyz;
    facing = mat3(modelMatrix) * normal;
    paint = tint;
    finish = surf;
    skin = coat;
    across = band;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  varying vec3 place, facing, paint;
  varying vec4 finish;
  varying vec2 skin;
  varying float across;
  uniform vec3 sun, sunTint, skyTint, earthTint, lampTint, flare, flareTint, moon, moonTint;
  uniform vec4 lamps[4];
  uniform vec4 haze;
  uniform sampler2D channels, grain;
  uniform float frost, time;

  // Diffuse and a highlight for one light. Rough paint spreads the
  // highlight, bare metal keeps it tight and tinted.
  vec3 shade(vec3 n, vec3 v, vec3 l, vec3 albedo, float metal, float rough) {
    float nl = max(dot(n, l), 0.);
    vec3 h = normalize(l + v + 1e-5);
    float nh = max(dot(n, h), 0.);
    float a = rough * rough;
    float lobe = nh * nh * (a * a - 1.) + 1.;
    float d = a * a / (3.1416 * lobe * lobe);
    vec3 f0 = mix(vec3(.04), albedo, metal);
    vec3 f = f0 + (1. - f0) * pow(clamp(1. - dot(h, v), 0., 1.), 5.);
    return (albedo * (1. - metal) / 3.1416 + f * min(d, 30.) * .25) * nl;
  }

  void main() {
    vec3 n = normalize(facing);
    vec3 toEye = cameraPosition - place;
    float range = length(toEye);
    vec3 v = toEye / range;
    if (dot(n, v) < 0. && finish.a < -1.5) n = -n; // thin sheet seen from behind
    vec3 albedo = paint;
    float metal = finish.x, rough = finish.y;

    #ifdef LATTICE
      // Steelwork: chords along the edges of each bay and a cross between.
      vec2 bay = skin / 4.;
      vec2 cell = abs(fract(bay) - .5);
      vec2 wide = fwidth(bay);
      float chord = max(smoothstep(.5 - .055 - wide.x, .5 - .055, cell.x), smoothstep(.5 - .04 - wide.y, .5 - .04, cell.y));
      vec2 q = fract(bay) - .5;
      float brace = 1. - smoothstep(.03, .03 + (wide.x + wide.y) * .7, min(abs(q.x - q.y), abs(q.x + q.y)) * .7);
      float steel = max(chord, brace);
      // In the distance the bays merge into a grey of the right density.
      steel = mix(steel, .34, smoothstep(.25, .6, max(wide.x, wide.y)));
      if (steel < .02) discard;
      gl_FragColor.a = steel;
    #else
      gl_FragColor.a = 1.;
    #endif

    // Seams every few metres, worn paint and streaks down the hull.
    float grime = texture2D(grain, skin * vec2(.0098, .0007)).r;
    float speck = texture2D(grain, skin * .043).g;
    vec2 seam = abs(fract(skin / vec2(2.6, 3.4)) - .5);
    float line = smoothstep(.485, .5, max(seam.x, seam.y)) * smoothstep(60., 14., range * max(fwidth(skin.x), fwidth(skin.y)) * 20.);
    albedo *= .86 + .22 * grime - .1 * speck;
    // Each panel between the seams is a slightly different batch of paint.
    float batch = texture2D(grain, (floor(skin / vec2(2.6, 3.4)) + .5) / 256.).a;
    albedo *= .86 + .28 * batch;
    albedo *= 1. - .35 * line;
    rough = clamp(rough + .16 * (grime - .5), .08, 1.);

    // Frost on the cold tanks: thick near the top, sparse lower down, and
    // gone in sheets once the engines shake it loose.
    float cold = finish.z * frost;
    if (cold > 0.) {
      float sheet = texture2D(grain, skin * vec2(.0021, .0012)).b * .62 + texture2D(grain, skin * .0085).a * .38;
      float ice = smoothstep(1. - cold, 1.12 - cold, sheet + .12);
      albedo = mix(albedo, vec3(.82, .88, .94) * (.75 + .5 * speck), ice);
      metal *= 1. - ice;
      rough = mix(rough, .78, ice);
    }

    vec3 light = albedo * mix(earthTint, skyTint, .5 + .5 * n.y);
    light += shade(n, v, sun, albedo, metal, rough) * sunTint;
    light += shade(n, v, moon, albedo, metal, rough) * moonTint;
    for (int i = 0; i < 4; i++) {
      vec3 to = lamps[i].xyz - place;
      float d2 = dot(to, to);
      light += shade(n, v, to / sqrt(d2), albedo, metal, rough) * lampTint * lamps[i].w * 900. / (d2 + 40.);
    }
    vec3 fire = flare - place;
    float f2 = dot(fire, fire);
    // The exhaust is a long, wide source: it wraps round the hull from below.
    vec3 below = fire / sqrt(f2);
    float wrap = clamp((dot(n, below) + .8) / 1.8, 0., 1.);
    light += (albedo * wrap * wrap * .3 + shade(n, v, below, albedo, metal, rough) * .6) * flareTint * 9000. / (f2 + 600.);
    // Glancing reflection of the sky, or of the ground below.
    vec3 mirror = reflect(-v, n);
    float glance = pow(clamp(1. - dot(n, v), 0., 1.), 4.);
    light += mix(earthTint, skyTint, smoothstep(-.3, .3, mirror.y)) * (glance * (1. - rough) + metal * .6 * (1. - rough)) * 1.6;

    // Lights built into the hull.
    if (finish.a > -.5) {
      vec4 lit = texelFetch(channels, ivec2(int(finish.a + .5), 0), 0);
      float chan = finish.a;
      if (chan < 15.5) {
        // A ring of lamps. The pitch is a bright row within it.
        vec2 grid = vec2(skin.x / .7, across * 4.);
        vec2 lamp = fract(grid) - .5;
        float dots = smoothstep(.48, .24, max(abs(lamp.x), abs(lamp.y)));
        // Too far away to tell the lamps apart, the ring glows evenly.
        dots = mix(dots, .5, smoothstep(.15, .6, max(fwidth(grid.x), fwidth(grid.y))));
        float off = (across - lit.a) / .13;
        float cursor = exp(-off * off);
        light = light * .25 + lit.rgb * dots * (.16 + 2.4 * cursor) + lit.rgb * .05;
      } else if (chan < 23.5) {
        // The inside of a nozzle, hottest at the throat.
        light += lit.rgb * (.25 + 1.6 * across * across);
      } else {
        light += lit.rgb;
      }
    }

    light = mix(light, haze.rgb, 1. - exp(-range * haze.a));
    gl_FragColor.rgb = light;
  }`;

export function hullMaterial(lights, { lattice = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: lights.uniforms,
    vertexShader,
    fragmentShader,
    side: THREE.DoubleSide,
    defines: lattice ? { LATTICE: "" } : {},
    alphaToCoverage: lattice,
  });
}
