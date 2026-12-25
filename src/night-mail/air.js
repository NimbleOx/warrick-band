import * as THREE from "three";
import { HILLS } from "./route.js";

// Keep each run repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Four channels of independent noise for clouds, rock, brick and smoke.
function noiseTexture() {
  const rng = dice(7717);
  const size = 256;
  const data = Uint8Array.from({ length: size * size * 4 }, () => rng() * 256);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

export const STRIP = 256; // texels of light along the train

/**
 * Everything the scene's shaders share: the moon, the mist, the shape of
 * the line and the land, and the light the train throws around itself.
 */
export function createAir() {
  const profile = new THREE.DataTexture(new Float32Array(8), 2, 1, THREE.RGBAFormat, THREE.FloatType);
  const strip = new THREE.DataTexture(new Float32Array(STRIP * 4), STRIP, 1, THREE.RGBAFormat, THREE.FloatType);
  strip.magFilter = strip.minFilter = THREE.LinearFilter;
  const uniforms = {
    clock: { value: 0 },
    moonDir: { value: new THREE.Vector3(-0.62, 0.34, -0.71).normalize() },
    moonLight: { value: new THREE.Color(0.3, 0.42, 0.68) },
    skyLight: { value: new THREE.Color(0.02, 0.03, 0.058) },
    zenith: { value: new THREE.Color(0.004, 0.008, 0.022) },
    haze: { value: new THREE.Color(0.02, 0.032, 0.058) },
    fogDensity: { value: 0.0021 },
    mist: { value: new THREE.Vector3(-1, 3, 0.02) }, // base height, scale height, density
    dawn: { value: 0 },
    murk: { value: new THREE.Color(0.012, 0.009, 0.008) }, // smoke held in a tunnel
    curveA: { value: new THREE.Vector3() },
    curveB: { value: new THREE.Vector3() },
    profile: { value: profile },
    profileRange: { value: new THREE.Vector2(0, 1) },
    tunnels: { value: Array.from({ length: 6 }, () => new THREE.Vector2(1e6, 1e6)) },
    viaduct: { value: new THREE.Vector2(1e6, 1e6) },
    strip: { value: strip },
    stripRange: { value: new THREE.Vector2(0, 1 / 250) },
    lamp: { value: new THREE.Vector3() },
    lampDir: { value: new THREE.Vector3(0, 0, -1) },
    lampPower: { value: 1 },
    fire: { value: new THREE.Vector3() },
    fireLight: { value: new THREE.Color() },
    grain: { value: noiseTexture() },
    hills: { value: HILLS },
    pads: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    // Rows of standing lamps (a platform, a tunnel wall, a yard): first and
    // last place on the map, spacing and side, then colour and height.
    rows: { value: [new THREE.Vector4(1e6, 1e6, 10, 0), new THREE.Vector4(1e6, 1e6, 10, 0)] },
    rowGlow: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    glint: { value: 0 },
  };

  function setRoute(route) {
    const { a1, k1, p1, a2, k2, p2 } = route.curve;
    uniforms.curveA.value.set(a1, k1, p1);
    uniforms.curveB.value.set(a2, k2, p2);
    profile.dispose();
    const { data, width, from, span } = route.profile;
    const next = new THREE.DataTexture(data, width, 1, THREE.RGBAFormat, THREE.FloatType);
    next.magFilter = next.minFilter = THREE.LinearFilter;
    next.needsUpdate = true;
    uniforms.profile.value = next;
    uniforms.profileRange.value.set(from, 1 / span);
    uniforms.tunnels.value.forEach((range, i) => {
      const [a, b] = route.tunnels[i] ?? [1e6, 1e6];
      range.set(a, b);
    });
    const [a, b] = route.viaduct ?? [1e6, 1e6];
    uniforms.viaduct.value.set(a, b);
  }

  // Standard materials on the train take the same fog as the land.
  function weather(material) {
    const before = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      before?.(shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 airWorld;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nairWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz + cameraPosition;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 airWorld;\n${AIR}`)
        .replace("#include <fog_fragment>", "gl_FragColor.rgb = airFog(gl_FragColor.rgb, airWorld);");
    };
    material.customProgramCacheKey = () => "night-mail-air";
    return material;
  }

  function dispose() {
    uniforms.profile.value.dispose();
    strip.dispose();
    uniforms.grain.value.dispose();
  }
  return { uniforms, setRoute, weather, strip, dispose };
}

// The line, the land and the light, for any shader that includes it. The
// land's height mirrors `height` in route.js.
export const AIR = /* glsl */`
  uniform float clock, fogDensity, dawn, lampPower, glint;
  uniform vec3 moonDir, moonLight, skyLight, zenith, haze, mist, murk;
  uniform vec3 curveA, curveB;
  uniform sampler2D profile, strip, grain;
  uniform vec2 profileRange, stripRange, viaduct;
  uniform vec2 tunnels[6];
  uniform vec3 lamp, lampDir, fire, fireLight;
  uniform float hills[20];
  uniform vec3 pads[3];
  uniform vec4 rows[2], rowGlow[2];

  // Value noise with eased interpolation; p is in texels of the grain.
  vec4 soft(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    return texture2D(grain, (i + f * f * (3. - 2. * f) + .5) / 256.);
  }
  float trackX(float f) {
    return curveA.x * sin(curveA.y * f + curveA.z) + curveB.x * sin(curveB.y * f + curveB.z);
  }
  float trackSlope(float f) {
    return curveA.x * curveA.y * cos(curveA.y * f + curveA.z) + curveB.x * curveB.y * cos(curveB.y * f + curveB.z);
  }
  float ease01(float x) {
    x = clamp(x, 0., 1.);
    return x * x * (3. - 2. * x);
  }
  float within(vec2 range, float f, float edge) {
    return ease01((f - range.x) / edge) * ease01((range.y - f) / edge);
  }
  float covered(float f, float edge) {
    float c = 0.;
    for (int i = 0; i < 6; i++) c = max(c, within(tunnels[i], f, edge));
    return c;
  }
  vec4 landAt(float f) {
    return texture2D(profile, vec2((f - profileRange.x) * profileRange.y, .5));
  }
  float landHeight(vec2 p, out vec4 land) {
    float f = -p.y, u = p.x - trackX(f);
    land = landAt(f);
    float waves = 0., total = 0.;
    for (int i = 0; i < 5; i++) {
      waves += hills[i * 4 + 3] * sin(hills[i * 4] * p.x + hills[i * 4 + 1] * p.y + hills[i * 4 + 2]);
      total += hills[i * 4 + 3];
    }
    float away = abs(u);
    float far = land.x + land.y * (14. * waves / total + 24. * ease01((away - 40.) / 560.));
    far -= land.w * 6.5 * ease01((u - 14.) / 46.) * (1. - ease01((u - 330.) / 260.));
    float shoulder = 3.6, toe = shoulder + 3. + .5 * abs(land.x);
    float h = -.62 + (far + .62) * ease01((away - shoulder) / (toe - shoulder));
    h += (far - h) * within(viaduct, f, 10.);
    return h + (max(far, 11.) - h) * covered(f, 3.);
  }

  // No moon or sky reaches into a tunnel's bore.
  float openSky(vec3 p) {
    float f = -p.z;
    return 1. - covered(f, 5.) * step(abs(p.x - trackX(f)), 6.5) * step(p.y, 9.5);
  }
  vec3 nightLight(vec3 p, vec3 n) {
    return openSky(p) * (skyLight * (.62 + .38 * n.y) + moonLight * max(0., dot(n, moonDir)));
  }
  // Lit windows, the firebox and the lamps, read from a strip along the train.
  vec3 trainGlow(vec3 p, vec3 n) {
    float t = (p.z - stripRange.x) * stripRange.y;
    if (t < -.04 || t > 1.04) return vec3(0.);
    float u = p.x - trackX(-p.z);
    float side = abs(u) - 1.42;
    vec3 to = vec3(-sign(u) * max(side, .05), 2.5 - p.y, 0.);
    float d2 = dot(to, to) + .5;
    float blur = clamp(sqrt(d2) * .0045, .003, .035);
    vec3 c = texture2D(strip, vec2(t, .5)).rgb * .5 + texture2D(strip, vec2(t - blur, .5)).rgb * .25
      + texture2D(strip, vec2(t + blur, .5)).rgb * .25;
    float facing = .3 + .7 * max(0., dot(n, normalize(to)));
    return c * facing * smoothstep(-.5, .2, side) / d2;
  }
  vec3 lampGlow(vec3 p, vec3 n) {
    vec3 ray = p - lamp;
    float d = length(ray);
    ray /= d;
    float axis = dot(ray, lampDir);
    float cone = smoothstep(.9, .992, axis) + .05 * smoothstep(.2, .9, axis);
    return vec3(1., .84, .6) * lampPower * cone * max(0., dot(n, -ray)) * 90. / (d * d + 60.);
  }
  vec3 fireGlow(vec3 p, vec3 n) {
    vec3 to = fire - p;
    float d2 = dot(to, to);
    return fireLight * (.3 + .7 * max(0., dot(n, to * inversesqrt(d2)))) / (d2 + 1.5);
  }
  vec3 rowLamp(int i, float k) {
    float f = rows[i].x + k * rows[i].z, m = trackSlope(f), w = rows[i].w * inversesqrt(1. + m * m);
    return vec3(trackX(f) + w, rowGlow[i].a, -f + w * m);
  }
  vec3 standLight(vec3 p, vec3 n, vec3 v, float gloss, float wet) {
    vec3 sum = vec3(0.);
    float f = -p.z;
    for (int i = 0; i < 2; i++) {
      if (f < rows[i].x - 45. || f > rows[i].y + 45.) continue;
      float last = floor((rows[i].y - rows[i].x) / rows[i].z);
      float k = floor((f - rows[i].x) / rows[i].z + .5);
      for (float j = -1.; j <= 1.; j++) {
        if (k + j < 0. || k + j > last) continue;
        vec3 to = rowLamp(i, k + j) - p;
        float d2 = dot(to, to);
        to *= inversesqrt(d2);
        sum += rowGlow[i].rgb * (max(0., dot(n, to)) + wet * 14. * pow(max(0., dot(n, normalize(to + v))), gloss)) / (d2 + 4.);
      }
    }
    return sum;
  }
  vec3 allLight(vec3 p, vec3 n) {
    return nightLight(p, n) + trainGlow(p, n) + lampGlow(p, n) + fireGlow(p, n) + standLight(p, n, n, 1., 0.);
  }
  // A wet surface catching the moon, the lamp and the fire.
  vec3 wetShine(vec3 p, vec3 n, vec3 v, float gloss) {
    vec3 h = normalize(moonDir + v);
    vec3 shine = openSky(p) * moonLight * 3. * pow(max(0., dot(n, h)), gloss);
    vec3 toLamp = lamp - p;
    float d = length(toLamp);
    toLamp /= d;
    float cone = smoothstep(.86, .99, dot(-toLamp, lampDir));
    shine += vec3(1., .84, .6) * lampPower * cone * pow(max(0., dot(n, normalize(toLamp + v))), gloss) * 220. / (d * d + 60.);
    vec3 toFire = fire - p;
    float df = length(toFire);
    shine += fireLight * pow(max(0., dot(n, normalize(toFire / df + v))), gloss * .5) * 2. / (df * df + 2.);
    return shine;
  }

  // The colour of distance: moonlit towards the moon, and warm ahead as
  // the night ends.
  vec3 hazeColor(vec3 dir) {
    float m = max(0., dot(dir, moonDir));
    vec3 c = haze * (1. + 2.2 * pow(m, 10.) + .35 * m * m);
    float ahead = smoothstep(-.35, 1., -dir.z) * exp(-5. * abs(dir.y));
    c += dawn * (vec3(.03, .05, .1) + ahead * vec3(1.1, .38, .12) * (.4 + .6 * dawn));
    return c;
  }
  float airClear(vec3 p) {
    vec3 ray = p - cameraPosition;
    float d = length(ray);
    // Mist lies on the low ground: by the rails, on the water, down in a gorge.
    float base = min(mist.x, landAt(-p.z).x + 1.5);
    float gorge = smoothstep(-10., -60., base);
    float deep = 1. + gorge * 3.;
    float a = max(-2., (cameraPosition.y - base) / (mist.y * deep)), b = max(-2., (p.y - base) / (mist.y * deep));
    float column = abs(b - a) > .001 ? (exp(-a) - exp(-b)) / (b - a) : exp(-a);
    return exp(-d * (fogDensity + mist.z * (1. - .72 * gorge) * column));
  }
  vec3 airFog(vec3 color, vec3 p) {
    vec3 dir = normalize(p - cameraPosition);
    vec3 far = mix(murk + fireLight * .003, hazeColor(dir), openSky(p));
    return mix(far, color, airClear(p));
  }
`;
