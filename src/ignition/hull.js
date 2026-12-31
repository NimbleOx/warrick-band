import * as THREE from "three";

// Light channels. The hull shader looks up each lit part of the vehicle and
// the pad in one small texture that the score rewrites every frame:
// rgb is colour times level, a is the pitch cursor (0 to 1 across the ring).
export const CHANNELS = 64;
export const CHANNEL = { band: 0, heat: 16, gantry: 24, beacon: 40, flood: 48, window: 49, jumbo: 50 };

// Surfaces without a light carry their finish in the same slot.
export const FINISH = { paint: -1, sheet: -2, foil: -3, cells: -4, quilt: -5, metal: -6, concrete: -7, steel: -8, decal: -9 };

// One set of uniforms lights the vehicle, everything that falls off it, the
// pad and the apron, so they stay in step with the sky.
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
      dawn: { value: new THREE.Vector3(1, 0, 0) }, // where on the horizon the light is coming from
      dawnTint: { value: new THREE.Color(0, 0, 0) },
      skyTint: { value: new THREE.Color(0.01, 0.014, 0.03) },
      moon: { value: new THREE.Vector3(-0.42, 0.6, -0.68).normalize() },
      moonTint: { value: new THREE.Color(0.06, 0.085, 0.14) },
      earthTint: { value: new THREE.Color(0.004, 0.005, 0.008) },
      lamps: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
      lampTint: { value: new THREE.Color(1, 0.86, 0.66) },
      flare: { value: new THREE.Vector3() },
      flareTint: { value: new THREE.Color(0, 0, 0) },
      haze: { value: new THREE.Vector4(0, 0, 0, 0) }, // colour, and density per metre
      channels: { value: channels },
      grain: { value: noise },
      decals: { value: null },
      frost: { value: 1 },
      scorched: { value: 0 },
      time: { value: 0 },
      shadowMap: { value: null },
      shadowMatrix: { value: new THREE.Matrix4() },
      shadowKey: { value: -1 },
    },
  };
}

// Soft comparison against the key light's depth map. 1 is lit.
export const shadowChunk = /* glsl */`
  uniform sampler2D shadowMap;
  uniform mat4 shadowMatrix;
  uniform float shadowKey;
  float shadowAt(vec3 at, float slack) {
    vec4 s = shadowMatrix * vec4(at, 1.);
    vec3 q = s.xyz / s.w;
    if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || q.z > 1. || s.w < 0.) return 1.;
    float spin = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
    float sum = 0.;
    for (int i = 0; i < 8; i++) {
      float a = spin + 2.4 * float(i), r = sqrt((float(i) + .5) / 8.) * 2.6 / 2048.;
      sum += step(q.z - slack, textureLod(shadowMap, q.xy + r * vec2(cos(a), sin(a)), 0.).r);
    }
    return sum / 8.;
  }`;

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
  uniform vec3 sun, sunTint, dawn, dawnTint, skyTint, earthTint, lampTint, flare, flareTint, moon, moonTint;
  uniform vec4 lamps[4];
  uniform vec4 haze;
  uniform sampler2D channels, grain, decals;
  uniform float frost, scorched, time;
  ${shadowChunk}

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  // Diffuse and a GGX highlight for one light.
  vec3 shade(vec3 n, vec3 v, vec3 l, vec3 albedo, vec3 f0, float metal, float rough) {
    float nl = clamp(dot(n, l), 0., 1.);
    if (nl <= 0.) return vec3(0.);
    vec3 h = normalize(l + v + 1e-5);
    float nh = clamp(dot(n, h), 0., 1.), nv = clamp(dot(n, v), .03, 1.);
    float a = max(rough * rough, .012), a2 = a * a;
    float lobe = nh * nh * (a2 - 1.) + 1.;
    float d = min(a2 / (3.1416 * lobe * lobe), 60.);
    float k = a * .5;
    float g = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k));
    vec3 f = f0 + (1. - f0) * pow(clamp(1. - dot(h, v), 0., 1.), 5.);
    return (albedo * (1. - metal) / 3.1416 + f * d * min(g, 12.) * .25) * nl;
  }

  // What a polished surface sees: the sky, the ground, the band of dawn on
  // the horizon, the floodlights and the fire. Rougher surfaces see it blurred.
  vec3 surroundings(vec3 d, float rough) {
    float soft = .06 + rough * .6;
    vec3 c = mix(earthTint, skyTint, smoothstep(-soft, soft, d.y)) * (1. + .6 * (1. - rough));
    float round = max(dot(normalize(d.xz + 1e-4), normalize(dawn.xz)), 0.);
    float rise = d.y / (soft + .05);
    c += dawnTint * exp(-rise * rise) * (.15 + .85 * pow(round, 3.)) * 1.5;
    vec3 fire = normalize(flare - place);
    float reach = distance(flare, place);
    c += flareTint * pow(clamp(dot(d, fire), 0., 1.), mix(40., 3., rough)) * 16. / (1. + reach * .12);
    for (int i = 0; i < 4; i++) {
      vec3 to = normalize(lamps[i].xyz - place);
      c += lampTint * lamps[i].w * pow(clamp(dot(d, to), 0., 1.), mix(320., 10., rough)) * mix(.5, .02, rough);
    }
    return c;
  }

  // Panels in staggered courses: x and y inside the panel in metres from its
  // nearest edge, z a number for each panel.
  vec3 panel(vec2 p, vec2 size) {
    float row = floor(p.y / size.y);
    float shift = hash(vec2(row, 3.)) * size.x;
    float width = size.x * (.7 + .8 * hash(vec2(row, 9.)));
    float x = (p.x + shift) / width;
    vec2 edge = (.5 - abs(vec2(fract(x), fract(p.y / size.y)) - .5)) * vec2(width, size.y);
    return vec3(edge, hash(vec2(floor(x), row)));
  }

  void main() {
    vec3 n = normalize(facing);
    vec3 toEye = cameraPosition - place;
    float range = length(toEye);
    vec3 v = toEye / range;
    float kind = finish.a;
    if (dot(n, v) < 0.) n = -n;
    vec3 albedo = paint;
    float metal = finish.x, rough = finish.y;
    vec3 dx = dFdx(place), dy = dFdy(place);
    float texel = max(length(dx), length(dy)); // metres a pixel covers
    float height = 0., shine = 1.;
    vec3 emit = vec3(0.);

    float grime = texture2D(grain, skin * vec2(.0098, .0007)).r;
    float speck = texture2D(grain, skin * .043).g;
    float blotch = texture2D(grain, skin * .0031 + .3).b;
    float close = smoothstep(.12, .015, texel);

    if (kind > -1.5 && kind < 23.5 || kind < -8.5) {
      // Painted skin: staggered panels, fasteners along the seams, weathering.
      vec3 cell = panel(skin, vec2(2.4, 3.1));
      float edge = min(cell.x, cell.y);
      float groove = smoothstep(.028 + texel, .006, edge);
      height -= .012 * groove * close;
      albedo *= 1. - .5 * groove * smoothstep(.2, .03, texel);
      vec2 stud = vec2(fract(skin.x / .16) - .5, fract(skin.y / .16) - .5) * .16;
      float beside = cell.y < cell.x ? length(vec2(stud.x, cell.y - .075)) : length(vec2(stud.y, cell.x - .075));
      float rivet = smoothstep(.017, .01, beside);
      height += .004 * rivet * close * close;
      albedo *= .9 + .16 * cell.z;
      rough = clamp(rough + .22 * (cell.z - .5) + .14 * (grime - .5), .1, 1.);
      // Soot and water streaks run down the hull.
      float streak = smoothstep(.55, .95, texture2D(grain, skin * vec2(.011, .00035) + .7).g);
      albedo *= 1. - .3 * streak * (1. - metal) - .16 * smoothstep(.5, .9, blotch);
      albedo *= .93 + .12 * speck;
    } else if (kind > -3.5 && kind < -2.5) {
      // Crumpled foil: flat facets at odd angles that each catch the light.
      vec2 q = skin * 2.6;
      float crease = 0.;
      for (int i = 0; i < 3; i++) {
        vec2 id = floor(q), at = fract(q);
        crease += abs(dot(at - .5, normalize(vec2(hash(id), hash(id + 7.)) - .5 + 1e-3))) / (1. + float(i));
        q = mat2(1.3, 1.1, -1.1, 1.3) * q + 3.7;
      }
      height += crease * .05;
      rough = .24 + .2 * speck;
      albedo *= .8 + .4 * hash(floor(skin * 1.7));
    } else if (kind > -4.5 && kind < -3.5) {
      // Solar cells: dark blue glass between silver lines.
      vec2 cell = abs(fract(skin / vec2(.36, .36)) - .5);
      float wire = smoothstep(.5 - .02 - texel, .5 - .02, max(cell.x, cell.y));
      float finger = smoothstep(.3, .5, abs(fract(skin.x / .045) - .5)) * smoothstep(.02, .006, texel);
      vec2 id = floor(skin / .36);
      albedo = mix(albedo * (.7 + .7 * hash(id)), vec3(.5, .5, .52), wire * .7 + finger * .08);
      rough = mix(.12 + .1 * hash(id + 3.), .4, wire);
      n = normalize(n + (vec3(hash(id), hash(id + 1.), hash(id + 2.)) - .5) * .035);
      metal = mix(.35, .9, wire);
    } else if (kind > -5.5 && kind < -4.5) {
      // Quilted blanket.
      vec2 q = abs(fract(skin / .55) - .5);
      height += .05 * (1. - smoothstep(.1, .5, max(q.x, q.y))) + .012 * speck;
      albedo *= .82 + .3 * grime;
      rough = .8;
    } else if (kind > -6.5 && kind < -5.5) {
      // Bare metal, turned: fine rings, and the blue and straw of old heat.
      float turned = texture2D(grain, vec2(.31, skin.y * .11)).r;
      rough = clamp(rough + .2 * (turned - .5), .1, 1.);
      height += .003 * turned * close;
      vec3 temper = .5 + .5 * cos(6.2832 * (vec3(.0, .12, .3) + skin.y * .21 + blotch * .3));
      albedo *= mix(vec3(1.), .55 + .8 * temper, .35);
    } else if (kind > -7.5 && kind < -6.5) {
      // Poured concrete, stained by the last launch.
      vec2 lift = abs(fract(skin / vec2(4.8, 2.4)) - .5);
      float joint = smoothstep(.5 - .006 - texel * .2, .5, max(lift.x, lift.y));
      albedo *= (.7 + .35 * grime + .25 * (speck - .5)) * (1. - .5 * joint);
      albedo = mix(albedo, vec3(.03, .027, .025), smoothstep(.45, .85, blotch) * .55 + .4 * scorched * smoothstep(8., 1., skin.y));
      height -= .02 * joint;
      rough = .85 - .35 * smoothstep(.4, .8, blotch);
    } else if (kind > -8.5 && kind < -7.5) {
      // Painted structural steel with rust at the edges.
      albedo = mix(albedo, vec3(.19, .075, .03), smoothstep(.55, .85, blotch * .6 + speck * .5) * .7);
      albedo *= .8 + .35 * grime;
      rough = clamp(rough + .3 * (speck - .5), .2, 1.);
    }
    if (kind < -8.5) {
      // Stencilled markings: a mask in the decal sheet, over the paint.
      float mask = texture2D(decals, vec2(finish.z, across)).a;
      if (mask < .02) discard;
      albedo = mix(albedo, paint * (.85 + .3 * grime), mask);
    }

    // Frost on the cold tanks: thick near the top, sparse lower down, and
    // gone in sheets once the engines shake it loose.
    float cold = kind < -8.5 ? 0. : finish.z * frost;
    if (cold > 0.) {
      float sheet = texture2D(grain, skin * vec2(.0021, .0012)).b * .62 + texture2D(grain, skin * .0085).a * .38;
      float ice = smoothstep(1. - cold, 1.16 - cold, sheet + .12);
      float rime = texture2D(grain, skin * .13).r * .6 + texture2D(grain, skin * .37).g * .4;
      albedo = mix(albedo, vec3(.8, .87, .95) * (.72 + .45 * rime), ice);
      metal *= 1. - ice;
      rough = mix(rough, .55 + .3 * rime, ice);
      height += ice * (.02 + .03 * rime) * close;
      shine += ice * 2. * step(.93, hash(floor(skin * 26.))) * close;
    }

    // Tilt the normal by the slope of the surface height across the screen.
    if (texel < .2) {
      vec3 r1 = cross(dy, n), r2 = cross(n, dx);
      float det = dot(dx, r1);
      vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2);
      vec3 bent = abs(det) * n - slope;
      if (dot(bent, bent) > 1e-16) n = normalize(mix(n, normalize(bent), .9));
    }

    vec3 f0 = mix(vec3(.045), albedo, metal);
    float key = shadowKey < -.5 ? 1. : shadowAt(place + n * .12, shadowKey < .5 ? .00025 : .0012);
    vec3 light = albedo * (1. - metal) * (mix(earthTint, skyTint, .5 + .5 * n.y)
      + dawnTint * .3 * pow(clamp(.5 + .5 * dot(n, dawn), 0., 1.), 2.));
    light += shade(n, v, sun, albedo, f0, metal, rough) * sunTint * (shadowKey > 1.5 ? key : 1.);
    light += shade(n, v, moon, albedo, f0, metal, rough) * moonTint * (shadowKey > .5 && shadowKey < 1.5 ? key : 1.) * 3.;
    // Dawn is a long low source: a soft rim on the side that faces it.
    float rim = pow(clamp(1. - dot(n, v), 0., 1.), 2.5);
    light += (albedo * .5 + f0) * dawnTint * rim * clamp(dot(n, dawn) + .35, 0., 1.) * 2.2;
    for (int i = 0; i < 4; i++) {
      vec3 to = lamps[i].xyz - place;
      float d2 = dot(to, to);
      light += shade(n, v, to / sqrt(d2), albedo, f0, metal, rough) * lampTint * lamps[i].w * 900. / (d2 + 40.) * (i == 0 && shadowKey > -.5 && shadowKey < .5 ? key : 1.);
    }
    // The exhaust is a long, wide source: it wraps round the hull from below.
    vec3 fire = flare - place;
    float f2 = dot(fire, fire);
    vec3 below = fire / sqrt(f2);
    float wrap = clamp((dot(n, below) + .7) / 1.7, 0., 1.);
    light += (albedo * (1. - metal) * wrap * wrap * .32 + shade(n, v, below, albedo, f0, metal, rough) * .7) * flareTint * 9000. / (f2 + 600.);
    // Reflections, stronger at a glancing angle.
    vec3 fres = f0 + (max(vec3(1. - rough), f0) - f0) * pow(clamp(1. - dot(n, v), 0., 1.), 5.);
    light += surroundings(reflect(-v, n), rough) * fres;
    light *= shine;

    // Lights built into the hull.
    if (kind > -.5) {
      vec4 lit = texelFetch(channels, ivec2(int(kind + .5), 0), 0);
      if (kind < 15.5) {
        // Slots of lamps let into the skin. The pitch is a bright slot among them.
        vec2 grid = vec2(skin.x / .52, across * 3.);
        vec2 lamp = abs(fract(grid) - .5);
        float slot = smoothstep(.41, .36, lamp.x) * smoothstep(.27, .2, lamp.y);
        float blur = smoothstep(.2, .7, max(fwidth(grid.x), fwidth(grid.y)));
        slot = mix(slot, .34, blur);
        float off = (across - .17 - .66 * lit.a) / .2;
        float cursor = exp(-off * off);
        float bead = 1. - .5 * dot(lamp, lamp) * 4.;
        light *= 1. - .85 * slot;
        emit = lit.rgb * slot * bead * (.2 + 2.6 * cursor) + lit.rgb * .05;
      } else if (kind < 23.5) {
        // The inside of a nozzle: cooling tubes, and heat rising to the throat.
        float tube = .75 + .25 * cos(skin.x * 40.);
        emit = lit.rgb * (.06 + 1.7 * across * across * across) * tube;
      } else {
        emit = lit.rgb;
      }
    }
    light += emit;
    light = mix(light, haze.rgb, 1. - exp(-range * haze.a));
    if (!(dot(light, vec3(1.)) < 1e6)) light = vec3(0.);
    gl_FragColor = vec4(light, 1.);
  }`;

export function hullMaterial(lights) {
  return new THREE.ShaderMaterial({ uniforms: lights.uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide });
}

// Generic stencils for the vehicle: its name, checks, arrows and data plates.
export const DECALS = { name: [0, 0.5, 1, 1], hazard: [0, 0.375, 1, 0.5], plate: [0, 0.125, 0.25, 0.375], roundel: [0.25, 0.125, 0.5, 0.375], numeral: [0.5, 0.125, 0.75, 0.375], arrows: [0.75, 0.125, 1, 0.375] };
export function decalTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1024;
  const g = canvas.getContext("2d");
  g.fillStyle = g.strokeStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.save();
  g.translate(1024, 262);
  g.font = "700 330px 'Avenir Next Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
  g.letterSpacing = "46px";
  g.fillText("IGNITION", 23, 0, 1980);
  g.restore();
  for (let x = -128; x < 2048; x += 128) {
    g.beginPath();
    g.moveTo(x, 640); g.lineTo(x + 64, 640); g.lineTo(x + 192, 512); g.lineTo(x + 128, 512);
    g.fill();
  }
  g.font = "600 30px 'Helvetica Neue', Arial, sans-serif";
  for (let i = 0; i < 7; i++) g.fillRect(40, 676 + i * 30, 200 + 200 * ((i * 37) % 11) / 11, i % 3 ? 7 : 14);
  g.lineWidth = 16;
  g.beginPath(); g.arc(768, 768, 100, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(768, 686); g.quadraticCurveTo(822, 770, 806, 838); g.lineTo(768, 806); g.lineTo(730, 838); g.quadraticCurveTo(714, 770, 768, 686); g.fill();
  g.font = "700 230px 'Avenir Next Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
  g.fillText("07", 1280, 776);
  for (let i = 0; i < 3; i++) {
    g.beginPath();
    g.moveTo(1590 + i * 130, 850); g.lineTo(1640 + i * 130, 690); g.lineTo(1690 + i * 130, 850); g.lineTo(1640 + i * 130, 810);
    g.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}
