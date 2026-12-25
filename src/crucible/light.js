import * as THREE from "three";

// Everything in the hall is lit the same way: by the river and the moat from
// below, by each machine's own fire, by the bell, and by pale shafts from the
// roof. One set of uniforms is shared by every material.
export const LAMPS = 32;
export const TRACKS = 48;

export function createLight(field) {
  return {
    field: { value: field },
    clock: { value: 0 },
    lampAt: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -99, 0, 1)) },
    lampHue: { value: Array.from({ length: LAMPS }, () => new THREE.Vector3()) },
    // What each track is doing: level, attack, pitch, and whether it is picked out.
    signal: { value: Array.from({ length: TRACKS }, () => new THREE.Vector4(0, 0, 0, 0)) },
    tint: { value: Array.from({ length: TRACKS }, () => new THREE.Vector3(1, 0.5, 0.2)) },
    river: { value: new THREE.Vector4(0.3, 0, 0, 0) }, // heat, churn, surge, level
    shafts: { value: [new THREE.Vector4(1.5, -1, 7, 1), new THREE.Vector4(-27, -6, 5, 0.75), new THREE.Vector4(22, 12, 4.5, 0.7)] },
    shaftDir: { value: new THREE.Vector3(0.2, -1, 0.12).normalize() },
    daylight: { value: 1 },
    glare: { value: 0 }, // the flash when the mould breaks
    murk: { value: 1 },
  };
}

export const lighting = /* glsl */`
  #define LAMPS ${LAMPS}
  #define TRACKS ${TRACKS}
  uniform highp sampler3D field;
  uniform float clock, daylight, glare, murk;
  uniform vec4 lampAt[LAMPS];
  uniform vec3 lampHue[LAMPS];
  uniform vec4 signal[TRACKS];
  uniform vec3 tint[TRACKS];
  uniform vec4 river;
  uniform vec4 shafts[3];
  uniform vec3 shaftDir;

  // Black-body colour: dull red, orange, yellow, then white.
  vec3 fire(float t) {
    t = max(t, 0.);
    vec3 c = vec3(2.3 * pow(t, 1.35), 1.45 * pow(t, 2.9), pow(t, 5.6));
    c.b = min(c.b, .72 * c.g);
    return c;
  }

  vec3 riverGlow() {
    return fire(.5 + .3 * river.x) * (.45 + 1.1 * river.x);
  }

  // Signed distance to the molten channel on the floor: the river down the
  // nave, the moat round the bell and the pool under the falls.
  float channel(vec2 q) {
    float r = length(q);
    float strip = r > 11.2 ? abs(q.x) - (3.2 + .5 * sin(q.y * .21)) : 1e3;
    // The pool under the falls: a wide basin against the back wall.
    vec2 pool = abs(q - vec2(0., -38.5)) - vec2(15., 5.5);
    float basin = length(max(pool, 0.)) + min(max(pool.x, pool.y), 0.) - 2.;
    float moat = abs(r - 11.25) - 1.75;
    return min(min(strip, basin), moat);
  }

  float shaft(vec3 p, int i) {
    vec3 q = p - vec3(shafts[i].x, 0., shafts[i].y);
    vec3 off = q - shaftDir * dot(q, shaftDir);
    return shafts[i].w * exp(-dot(off, off) / (shafts[i].z * shafts[i].z));
  }

  // Direct light on a surface. 'gloss' is the strength of the highlight,
  // 'shine' its tightness.
  vec3 illuminate(vec3 p, vec3 N, vec3 V, vec3 albedo, float gloss, float shine) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < LAMPS; i++) {
      vec3 L = lampAt[i].xyz - p;
      float d2 = dot(L, L), r2 = lampAt[i].w * lampAt[i].w;
      if (d2 > r2 || lampHue[i].r <= 0.) continue;
      L *= inversesqrt(d2);
      float window = 1. - d2 / r2;
      float fall = window * window / (1. + d2 * .11);
      float facing = max(0., dot(N, L));
      float spec = pow(max(0., dot(N, normalize(L + V))), shine) * gloss * step(0., dot(N, L));
      sum += lampHue[i] * fall * (albedo * facing + spec);
    }

    // The river is a line of light and the moat a ring. Both are wide enough
    // to wrap a little round whatever stands over them.
    vec3 glow = riverGlow();
    vec3 a = vec3(0., -.4, clamp(p.z, -42., 82.)) - p;
    vec2 dir = normalize(p.xz + vec2(1e-4, 0.));
    vec3 b = vec3(dir.x * 11.25, -.4, dir.y * 11.25) - p;
    float da = length(a), db = length(b);
    float wa = max(0., dot(N, a / da) * .75 + .25), wb = max(0., dot(N, b / db) * .75 + .25);
    float la = step(11.2, length(p.xz + a.xz)) / (1. + da * .18 + da * da * .005);
    float lb = 1.25 / (1. + db * .2 + db * db * .014);
    vec3 Ha = normalize(a / da + V), Hb = normalize(b / db + V);
    sum += glow * (albedo * (wa * la + wb * lb) * 1.15
      + gloss * (.5 * la * pow(max(0., dot(N, Ha)), shine * .35) + .5 * lb * pow(max(0., dot(N, Hb)), shine * .35)));

    // Daylight through the roof, grey-blue against all that orange.
    float sun = max(0., dot(N, -shaftDir));
    vec3 day = vec3(.62, .78, 1.) * daylight;
    for (int i = 0; i < 3; i++) {
      sum += day * shaft(p, i) * (albedo * sun * 2.6 + gloss * 1.2 * pow(max(0., dot(N, normalize(V - shaftDir))), shine));
    }

    // What is left when everything else is out, plus the flash of the break.
    vec3 bounce = mix(glow * .075, vec3(.018, .028, .048) * daylight, N.y * .5 + .5);
    sum += albedo * (bounce + vec3(1., .78, .5) * glare * (1.6 / (1. + .004 * dot(p, p))));
    return sum;
  }

  // Smoke hangs under the roof and the heat haze lies along the floor. Both
  // take their colour from the metal below.
  vec3 haze(vec3 col, vec3 p) {
    vec3 ray = p - cameraPosition;
    float d = length(ray);
    float k = .085;
    float dy = ray.y;
    float low = exp(-k * cameraPosition.y) * (abs(dy) > 1e-3 ? (1. - exp(-k * dy)) / (k * dy) : 1.);
    float f = 1. - exp(-d * murk * (.0016 + .0052 * low));
    float up = ray.y / max(d, 1e-3);
    vec3 glow = riverGlow();
    vec3 ember = vec3(.034, .011, .0045) + glow * vec3(.05, .04, .034);
    vec3 soot = vec3(.004, .0045, .006) + vec3(.014, .024, .042) * daylight;
    vec3 fog = mix(ember, soot, smoothstep(-.12, .5, up + p.y * .012));
    fog += vec3(1., .7, .42) * glare * .25;
    return mix(col, fog, f);
  }
`;

// A world-space varying for every material that uses the chunk above.
export const worldVertex = /* glsl */`
  varying vec3 world, facing;
  void main() {
    vec4 at = modelMatrix * vec4(position, 1.);
    world = at.xyz;
    facing = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`;
