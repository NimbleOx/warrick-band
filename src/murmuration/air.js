import * as THREE from "three";

export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;

// Keep every evening repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// One tile of four independent noise channels. Smoothed lookups at several
// scales give the cirrus, the ripples on the water and the drifts of mist.
export function noiseTexture() {
  const rng = dice(20261);
  const size = 256;
  const data = Uint8Array.from({ length: size * size * 4 }, () => rng() * 256);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

/** The light and the air, shared by every material in the scene. */
export function createAir() {
  const noise = noiseTexture();
  const uniforms = {
    uSun: { value: new THREE.Vector3(0, 0.1, -1) },
    uLight: { value: new THREE.Color() },
    uZenith: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uAmbient: { value: new THREE.Color() },
    // Haze per metre, ground mist per metre, how fast the mist thins with
    // height, and the clock that drifts it.
    uMist: { value: new THREE.Vector4(0.0011, 0.006, 0.11, 0) },
    uDisc: { value: 1 },
    uMirror: { value: 0 },
    uNoise: { value: noise },
  };
  return { uniforms, dispose: () => noise.dispose() };
}

// Everything that fades with distance fades to the same colour the sky has
// at the horizon in that direction, so far reeds and trees sink into it.
export const AIR = /* glsl */`
  uniform vec3 uSun, uLight, uZenith, uHorizon, uHaze, uGlow, uAmbient;
  uniform vec4 uMist;
  uniform float uDisc, uMirror;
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
  vec3 hazeColour(vec3 dir) {
    vec2 flat_ = normalize(dir.xz + 1e-5);
    float toward = max(dot(flat_, normalize(uSun.xz)), 0.);
    float near = max(dot(dir, uSun), 0.);
    return uHaze * (.8 + .25 * toward) + uGlow * (.16 * pow(toward, 6.) + .5 * pow(near, 26.));
  }
  // An even haze plus a mist that lies on the water, integrated along the ray.
  float mistAmount(vec3 from, vec3 to) {
    vec3 ray = to - from;
    float dist = length(ray);
    float a = exp(-uMist.z * max(from.y, 0.)), b = exp(-uMist.z * max(to.y, 0.));
    float column = abs(ray.y) > .02 ? (a - b) / (uMist.z * ray.y) : a;
    return 1. - exp(-dist * (uMist.x + uMist.y * column));
  }
  vec3 inMist(vec3 colour, vec3 world) {
    return mix(colour, hazeColour(normalize(world - cameraPosition)), mistAmount(cameraPosition, world));
  }
  vec3 skyColour(vec3 dir, float clouds) {
    float h = max(dir.y, 0.);
    float near = max(dot(dir, uSun), 0.);
    vec3 col = mix(uHorizon, uZenith, 1. - exp(-3.4 * h));
    // The cooler, pink-edged side of the sky away from the sun.
    float away = max(-dot(normalize(dir.xz + 1e-5), normalize(uSun.xz)), 0.);
    col = mix(col, uZenith * 1.25 + vec3(.2, .08, .12) * uHorizon.r, .5 * away * exp(-5. * h));
    col += uGlow * (.2 * pow(near, 6.) + .45 * pow(near, 44.) + 1.5 * pow(near, 420.));

    // Two decks of cloud: long bars low across the sun, lit from beneath,
    // and high cirrus that keeps the light after the marsh has lost it.
    vec2 flat_ = normalize(dir.xz + 1e-5);
    float bearing = atan(flat_.x, -flat_.y);
    float drift = uMist.w * .0016;
    float bars = fbm(vec2(bearing * 3.1 + drift, h * 34. + 3. * noise2(vec2(bearing * 1.3, 4.))));
    bars = smoothstep(.5, .78, bars) * smoothstep(.0, .05, h) * (1. - smoothstep(.16, .34, h));
    float under = fbm(vec2(bearing * 3.1 + drift, (h - .012) * 34. + 3. * noise2(vec2(bearing * 1.3, 4.))));
    vec3 barColour = mix(uZenith * .55 + uHaze * .22, uGlow * (.5 + 1.1 * pow(near, 3.)), smoothstep(.0, .22, bars - smoothstep(.5, .78, under) + .04));
    vec2 sheet = dir.xz / (dir.y + .12);
    float cirrus = fbm(vec2(sheet.x * .9 + sheet.y * .5, sheet.y * 2.6 - sheet.x * .4) * .8 + drift * 4.);
    float wisps = smoothstep(.46, .82, cirrus + .12 * fbm(sheet * 6.)) * smoothstep(.04, .3, h);
    vec3 cirrusColour = mix(uHorizon * vec3(.7, .5, .66) + uZenith * .6, uGlow * .7 + uHorizon * .35, .2 + .8 * pow(near, 2.));
    col = mix(col, cirrusColour, clouds * .62 * wisps);
    col = mix(col, barColour, clouds * .88 * bars);

    // The disc is larger than life, as a long lens would have it. It
    // reddens and flattens into the haze as it goes down.
    vec3 offset = dir - uSun;
    float disc = 1. - smoothstep(.019, .0235, length(offset * vec3(1., 1. + 1.2 * exp(-18. * max(uSun.y, 0.)), 1.)));
    float extinct = smoothstep(-.012, .05, dir.y);
    col += uDisc * disc * extinct * (1. - .82 * clouds * bars) * uGlow * vec3(26., 22., 15.);
    return mix(col, hazeColour(dir), exp(-15. * h));
  }
`;

/** The dome of the sky. It follows the camera, so the mirrored pass sees the same evening upside down. */
export function createSky(air) {
  const material = new THREE.ShaderMaterial({
    uniforms: air.uniforms,
    depthWrite: false, depthTest: false, side: THREE.BackSide,
    vertexShader: /* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 ray;
      void main() {
        vec3 dir = normalize(ray);
        gl_FragColor = vec4(skyColour(dir, 1.), 1.);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 3), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}
