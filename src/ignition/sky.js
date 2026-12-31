import * as THREE from "three";
import { shadowChunk } from "./hull.js";

// Everything beyond the pad is one full-screen shader: the ground and coast
// under the floodlights, the cloud deck, the air from twilight to black, the
// planet's limb, the sun and the stars. It is drawn from the camera's height
// in kilometres, so the same picture carries the flight from the apron to orbit.
export const PLANET = 6371; // km
export const DECK = 6; // km, the cloud deck the vehicle breaks through

// Sunlight left after its path through the air to a point `h` km up, with
// the sun `mu` (a cosine) from the zenith there. The hull uses the same
// colours as the sky. Keep in step with sunlight() in the shader below.
const BR = [5.8e-3, 13.5e-3, 33.1e-3], BM = 4.4e-3, HR = 8.5, HM = 1.4;
const chapman = (mu) => 1.029 / (mu + 0.029);
export function sunlightAt(h, mu) {
  const r = PLANET + h;
  let dr = Math.exp(-h / HR) * HR, dm = Math.exp(-h / HM) * HM, shadow = 1;
  if (mu >= 0) {
    dr *= chapman(mu);
    dm *= chapman(mu);
  } else {
    const ht = r * Math.sqrt(Math.max(0, 1 - mu * mu)) - PLANET;
    shadow = THREE.MathUtils.smoothstep(ht, -1.5, 2.5);
    const low = Math.max(ht, 0);
    dr = 2 * Math.exp(-low / HR) * HR * chapman(0) - dr * chapman(-mu);
    dm = 2 * Math.exp(-low / HM) * HM * chapman(0) - dm * chapman(-mu);
  }
  return BR.map((b) => shadow * Math.exp(-(b * dr + BM * dm)));
}

export const atmosphere = /* glsl */`
  const float PLANET = 6371., AIR = 90., HR = 8.5, HM = 1.4, DECK = 6.;
  const vec3 BR = vec3(5.8e-3, 13.5e-3, 33.1e-3);
  const float BM = 4.4e-3;
  float chapman(float mu) { return 1.029 / (mu + .029); }
  vec3 sunlight(vec3 p, vec3 sun) {
    float r = length(p), mu = dot(p, sun) / r, h = max(r - PLANET, 0.);
    float dr = exp(-h / HR) * HR, dm = exp(-h / HM) * HM, shadow = 1.;
    if (mu >= 0.) {
      dr *= chapman(mu);
      dm *= chapman(mu);
    } else {
      float ht = r * sqrt(max(0., 1. - mu * mu)) - PLANET;
      shadow = smoothstep(-1.5, 2.5, ht);
      float low = max(ht, 0.);
      dr = 2. * exp(-low / HR) * HR * chapman(0.) - dr * chapman(-mu);
      dm = 2. * exp(-low / HM) * HM * chapman(0.) - dm * chapman(-mu);
    }
    return shadow * exp(-(BR * dr + BM * dm));
  }`;

export function createSky(noise, lights, mirror) {
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      view: { value: new THREE.Matrix3() },
      lens: { value: new THREE.Vector2(1, 1) },
      eye: { value: new THREE.Vector3() },
      sun: { value: new THREE.Vector3(1, 0, 0) },
      time: { value: 0 },
      spin: { value: 0 },
      grain: { value: noise },
      lamps: lights.uniforms.lamps,
      lampTint: lights.uniforms.lampTint,
      flare: lights.uniforms.flare,
      flareTint: lights.uniforms.flareTint,
      moon: lights.uniforms.moon,
      moonTint: lights.uniforms.moonTint,
      skyTint: lights.uniforms.skyTint,
      shadowMap: lights.uniforms.shadowMap,
      shadowMatrix: lights.uniforms.shadowMatrix,
      shadowKey: lights.uniforms.shadowKey,
      mirrorMap: { value: mirror.texture },
      mirrorMatrix: { value: mirror.matrix },
      padAt: { value: new THREE.Vector3() },
      flat2: { value: 0 },
      wet: { value: 1 },
      glow: { value: Array.from({ length: 4 }, () => new THREE.Color(0, 0, 0)) },
      mood: { value: new THREE.Vector3() },
      scorch: { value: 0 },
      dusk: { value: 0 },
      lights: { value: 0 },
    },
    vertexShader: /* glsl */`
      varying vec2 ndc;
      void main() {
        ndc = position.xy;
        gl_Position = vec4(position.xy, 1., 1.);
      }`,
    fragmentShader: /* glsl */`
      precision highp float;
      varying vec2 ndc;
      uniform mat3 view;
      uniform vec2 lens;
      uniform vec3 eye, sun, lampTint, flare, flareTint, mood, moon, moonTint, skyTint, padAt;
      uniform float time, spin, scorch, dusk, lights, flat2, wet;
      uniform sampler2D grain, mirrorMap;
      uniform mat4 mirrorMatrix;
      uniform vec4 lamps[4];
      uniform vec3 glow[4];
      ${shadowChunk}
      ${atmosphere}
      const float SUN = 22.;

      vec4 tile(vec2 p, float lod) { return textureLod(grain, p, lod); }
      // Smooth the lattice of the noise tile where it is seen up close.
      float value(vec2 p, float lod) {
        if (lod < 1.) {
          p += .5;
          vec2 f = fract(p);
          p = floor(p) + f * f * (3. - 2. * f) - .5;
        }
        return textureLod(grain, p / 256., lod).r;
      }
      // Sum octaves of the noise tile. 'pixel' is the footprint of a
      // pixel in the same units as p, so distant detail averages out.
      float fbm(vec2 p, float pixel, int octaves) {
        float sum = 0., weight = .5, total = 0.;
        mat2 turn = mat2(1.6, 1.2, -1.2, 1.6);
        for (int i = 0; i < 6; i++) {
          if (i >= octaves) break;
          sum += weight * value(p, log2(pixel));
          total += weight;
          weight *= .5;
          p = turn * p + 17.3;
          pixel *= 2.;
        }
        return sum / total;
      }

      // In-scattered sunlight between two distances along a ray from 'ro'
      // (planet-centred, km), and what the path lets through.
      vec3 scatter(vec3 ro, vec3 rd, float t0, float t1, float jitter, out vec3 through) {
        const int STEPS = 12;
        float dt = (t1 - t0) / float(STEPS);
        vec3 rayleigh = vec3(0.), mie = vec3(0.);
        float dr = 0., dm = 0.;
        for (int i = 0; i < STEPS; i++) {
          vec3 p = ro + rd * (t0 + (float(i) + jitter) * dt);
          float h = max(length(p) - PLANET, 0.);
          float r = exp(-h / HR) * dt, m = exp(-h / HM) * dt;
          dr += r;
          dm += m;
          vec3 light = sunlight(p, sun) * exp(-(BR * dr + BM * dm));
          rayleigh += light * r;
          mie += light * m;
        }
        through = exp(-(BR * dr + BM * dm));
        float mu = dot(rd, sun);
        float g = .78;
        float phaseM = .0796 * (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
        // A little light that has already been scattered once keeps the
        // twilight sky blue overhead instead of black.
        vec3 twice = BR * dr * vec3(.04, .07, .13) * .03 * smoothstep(-.34, .05, sun.y) * exp(-(BR * dr * .25)) * exp(-(length(ro) - PLANET) / 18.);
        return SUN * (rayleigh * BR * .0597 * (1. + mu * mu) + mie * BM * phaseM) + twice * SUN;
      }

      // The arch of light over a sun that is still below the horizon: red on
      // the limb, then gold, pale green and blue, by the height in km that a
      // sight line clears the ground. Drawn, not solved, so that it can lead.
      vec3 firstLight(vec3 d, float h, float r0) {
        float b = r0 * d.y;
        float e = b < 0. ? sqrt(max(r0 * r0 - b * b, 0.)) - PLANET : h + d.y * 62.;
        if (e < -4.) return vec3(0.);
        e = max(e, 0.);
        float round = max(dot(normalize(d.xz + 1e-5), normalize(sun.xz)), 0.);
        float gold = (e - 4.5) / 5.5, pale = (e - 13.) / 9., deep = (e - 21.) / 17.;
        vec3 c = vec3(1., .22, .035) * exp(-e / 3.2) * 1.1 + vec3(1., .54, .13) * exp(-gold * gold) * .72
          + vec3(.5, .62, .55) * exp(-pale * pale) * .26 + vec3(.05, .17, .62) * exp(-deep * deep) * .34;
        float near = pow(round, 5.);
        return dusk * c * (.045 + .3 * round * round + .85 * near);
      }

      float hash(vec3 p) {
        p = fract(p * vec3(.1031, .1030, .0973));
        p += dot(p, p.yzx + 33.33);
        return fract((p.x + p.y) * p.z);
      }
      // Two sizes of cell give a few bright stars among many faint ones.
      // Each star belongs to one of four classes that the voices light.
      vec3 stars(vec3 d) {
        float c = cos(spin), s = sin(spin);
        d = vec3(c * d.x - s * d.y, s * d.x + c * d.y, d.z);
        vec3 sum = vec3(0.);
        for (int layer = 0; layer < 2; layer++) {
          float scale = layer == 0 ? 68. : 170.;
          vec3 p = d * scale, id = floor(p);
          float seed = hash(id);
          vec3 at = id + .5 + .34 * (vec3(hash(id + 7.1), hash(id + 3.7), hash(id + 9.2)) - .5);
          float size = layer == 0 ? .11 : .075;
          float core = smoothstep(size, 0., length(p - at));
          float lit = step(layer == 0 ? .9 : .72, seed) * (layer == 0 ? 3.4 : .9) * (.35 + fract(seed * 91.7));
          int kind = int(fract(seed * 37.3) * 4.);
          vec3 voice = kind == 0 ? glow[0] : kind == 1 ? glow[1] : kind == 2 ? glow[2] : glow[3];
          float twinkle = .8 + .2 * sin(time * (2. + 5. * fract(seed * 13.)) + seed * 40.);
          vec3 tint = mix(vec3(1., .82, .66), vec3(.7, .84, 1.), fract(seed * 57.));
          sum += core * core * lit * twinkle * (tint * (1. + .5 * mood.z) + 5. * voice);
        }
        // The galaxy's band, faint.
        float off = dot(d, normalize(vec3(.3, .62, .72))) * 3.3;
        float band = exp(-off * off);
        vec3 pole = normalize(vec3(.3, .62, .72)), side = normalize(cross(pole, vec3(0., 0., 1.)));
        float lane = fbm(vec2(atan(dot(d, cross(pole, side)), dot(d, side)) * 9., off * 3.4), .004, 5);
        sum += band * (vec3(.022, .024, .036) * (.25 + 1.5 * lane * lane) + vec3(.02, .007, .012) * smoothstep(.55, .85, lane));
        return sum;
      }

      // Thin shells of airglow. The first is always there; the voices and
      // pads each light one of the next four.
      vec3 airglow(float r0, float b, float inside) {
        vec3 sum = vec3(0.);
        float nearest = sqrt(max(0., r0 * r0 - (b < 0. ? b * b : 0.)));
        for (int i = 0; i < 5; i++) {
          float shell = PLANET + 92. + 24. * float(i);
          if (nearest > shell + 9.) continue;
          // Path length through a shell 7 km thick, longest at its edge.
          float edge = sqrt(max(shell * shell - nearest * nearest, 0.));
          float inner = sqrt(max((shell - 4.) * (shell - 4.) - nearest * nearest, 0.));
          float path = (edge - inner) * (r0 > shell && b < 0. ? 2. : r0 > shell ? 0. : 1.);
          vec3 tint = i == 0 ? vec3(.004, .0095, .0045) * (1. + mood.y) : glow[i - 1] * .045;
          // Only seen edge on: from inside or below, a shell this thin is nothing.
          sum += tint * path * .017 * smoothstep(8., 34., r0 - shell);
        }
        return sum * inside;
      }

      // Aurora: curtains along the ridges of a drifting field, drawn out
      // into rays. The pads and voices lend it their colours.
      vec3 aurora(vec3 ro, vec3 rd, float r0, float b) {
        if (lights <= 0.) return vec3(0.);
        float shell = PLANET + 118.;
        float cc = r0 * r0 - shell * shell, dc = b * b - cc;
        if (dc <= 0.) return vec3(0.);
        float t = cc < 0. ? -b + sqrt(dc) : (b < 0. ? -b - sqrt(dc) : -1.);
        if (t < 0.) return vec3(0.);
        vec3 n = (ro + rd * t) / shell;
        vec2 P = vec2(eye.x + shell * atan(n.x, n.y), eye.z + shell * asin(clamp(n.z, -1., 1.)));
        float field = value(P / 420. + vec2(time * .003, 3.), 0.) + .22 * value(P / 130. + 7., 0.);
        float ridge = pow(clamp(1. - abs(field - .6) * 9., 0., 1.), 2.);
        float rays = .7 + .6 * value(P / 36. + time * .03, 0.);
        float zone = smoothstep(.4, .6, value(P / 1900. + 9., 0.));
        // Seen edge on near the limb the curtains pile up; from above they are ribbons.
        float slant = min(1. / max(abs(dot(rd, n)), .08), 9.);
        vec3 voice = glow[0] + glow[1] + glow[2] + glow[3];
        vec3 tint = mix(vec3(.06, 1., .4), vec3(.8, .16, .6), smoothstep(.5, 1., ridge) * .7) + .5 * voice;
        return tint * ridge * rays * zone * slant * lights * .014 * (1. + mood.y);
      }

      float coast(float z) { return .86 + .5 * sin(z * .7 + .4) + .22 * sin(z * 2.3 + 1.) + .07 * sin(z * 7.1); }

      void main() {
        vec3 rd = normalize(view * vec3(ndc * lens, -1.));
        float pixelAngle = 2. * lens.y / 620.;
        float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))));
        float h = max(eye.y, .0005), r0 = PLANET + h;
        vec3 ro = vec3(0., r0, 0.);
        float b = r0 * rd.y;
        float c = h * (2. * PLANET + h);
        float disc = b * b - c;
        bool ground = b < 0. && disc > 0.;
        float tGround = ground ? c / (-b + sqrt(disc)) : 1e9;

        // The stretch of the ray inside the air.
        float top = PLANET + AIR;
        float ct = r0 * r0 - top * top;
        float dt2 = b * b - ct;
        float t0 = 0., t1 = 0.;
        if (dt2 > 0.) {
          float root = sqrt(dt2);
          t0 = max(0., -b - root);
          t1 = min(-b + root, tGround);
          if (!ground && b < 0.) {
            // A grazing ray is dense only near its lowest point.
            t0 = max(t0, -b - 700.);
            t1 = min(t1, -b + 700.);
          }
        }
        vec3 through = vec3(1.);
        vec3 air = t1 > t0 ? scatter(ro, rd, t0, t1, jitter, through) : vec3(0.);

        vec3 col = vec3(0.);
        float day = 0.;
        if (ground) {
          vec3 n = (ro + rd * tGround) / PLANET;
          vec2 P = vec2(eye.x + PLANET * atan(n.x, n.y), eye.z + PLANET * asin(clamp(n.z, -1., 1.)));
          float pixel = tGround * pixelAngle / max(.08, -dot(rd, n));
          vec3 light = sunlight(n * PLANET, sun) * SUN * max(dot(n, sun) + .02, 0.) / 3.14;
          day = smoothstep(.0, 4., light.b);

          // Land to the west of the pad and open sea downrange, joined
          // to continents at the scale seen from orbit.
          float far = length(P);
          float shore = P.x + 110. * (fbm(P / 130. + 6.2, pixel / 130., 5) - .5) * smoothstep(14., 90., far);
          float macro = fbm(P / 720. + 3.1, pixel / 720., 5) - .5 - .6 * tanh(shore / 30.) * exp(-far * far / 62500.);
          float land = mix(smoothstep(.03, -.03, P.x - coast(P.y)), smoothstep(-.012, .012, macro), smoothstep(12., 60., far));
          float relief = fbm(P / 38., pixel / 38., 5);
          vec3 soil = mix(vec3(.06, .09, .035), vec3(.24, .19, .11), smoothstep(.35, .7, fbm(P / 260. + 9., pixel / 260., 4)));
          soil = mix(soil, vec3(.42, .4, .38), smoothstep(.62, .8, relief) * .5);
          vec3 sea = mix(vec3(.004, .018, .05), vec3(.01, .06, .1), smoothstep(-.06, .0, macro));
          vec3 albedo = mix(sea, soil * (.55 + .9 * relief), land);

          // The sea mirrors the sky near the horizon, and the sun as a glint.
          vec3 up = n;
          vec3 mirror = reflect(rd, up);
          float fresnel = .02 + .98 * pow(clamp(1. - dot(-rd, up), 0., 1.), 5.);
          float rough = .012 + .02 * tile(P * 3., log2(pixel * 3. * 256.)).b;
          float glint = exp(-(1. - max(dot(mirror, sun), 0.)) / rough) / rough * .06 * smoothstep(1.3, .25, pixel);
          vec3 sunBeam = sunlight(n * PLANET, sun) * SUN;
          vec3 glance2 = vec3(.9, .42, .2) * sunlight(vec3(0., PLANET + 14., 0.) + sun * 300., sun) * .5
            * pow(max(dot(normalize(mirror * vec3(1., 0., 1.)), normalize(sun * vec3(1., 0., 1.))), 0.), 6.);
          float ripple = tile(P * 3., log2(pixel * 3. * 256.)).g;
          vec3 high = normalize(mirror + vec3(0., .1 + .12 * ripple, 0.));
          vec3 reflection = (1. - land) * (fresnel * (glance2 + firstLight(high, 0., PLANET) * .8 + skyTint * .8 + vec3(.006, .012, .03) * day * 8.) + glint * sunBeam * .5
            + moonTint * .5 * exp(-(1. - max(dot(high, moon), 0.)) / .02));

          vec3 lit = albedo * (light + moonTint * moon.y * .5 + skyTint * .5 + vec3(.03, .05, .09) * day * 2.);

          // Towns on the night side: bright centres, streets thinning outwards,
          // and the highways that join them.
          if (day < .9) {
            float glowing = 0.;
            for (int k = 0; k < 3; k++) {
              float size = k == 0 ? 160. : k == 1 ? 61. : 23.;
              vec2 q = P / size + float(k) * 7.3, id = floor(q), f = fract(q);
              float seed = hash(vec3(id, float(k)));
              vec2 at = .5 + .36 * (vec2(hash(vec3(id, 3.1)), hash(vec3(id, 8.7))) - .5);
              float d = length((f - at) * (1. + .5 * (value(q * 9., 0.) - .5)));
              float spread = (.05 + .13 * seed * seed);
              glowing += step(k == 2 ? .72 : .56, seed) * (exp(-d * d / (spread * spread)) + .3 * exp(-d / spread * .8)) * smoothstep(.46, .2, d) * (k == 0 ? 1.3 : .8);
            }
            float block = value(P / .55, log2(pixel / .55)), street = value(P / 1.7 + 9., log2(pixel / 1.7));
            float sparkle = mix(pow(block, 3.) * 3.2 * (.4 + 1.2 * street), .8, smoothstep(.3, 2.2, pixel / 1.6));
            float road = 1. - abs(2. * fbm(P / 48. + 2.3, pixel / 48., 3) - 1.);
            float highway = smoothstep(.975 - .02 * min(pixel, 2.), .998, road) * .06 * smoothstep(1.3, .25, pixel);
            lit += land * (glowing * sparkle + highway) * mix(vec3(1., .56, .2), vec3(1., .84, .6), smoothstep(.4, 1.4, glowing)) * .4 * (1. - day) * smoothstep(8., 60., far) * (.25 + .75 * smoothstep(.34, .6, fbm(P / 420. + 2.2, pixel / 420., 2)));
          }

          // Close to the pad: the apron, the flame trench, the access
          // road and its lamps, lit by the floodlights and the engines.
          float near = 1. - smoothstep(2.5, 9., far);
          if (near > 0.) {
            vec2 m = P * 1000.;
            float metre = pixel * 1000.;
            float reach = length(m);
            float fine = tile(m / 9., log2(metre / 9. * 256.)).r;
            float coarse = tile(m / 140., log2(metre / 140. * 256.)).g;
            float apron = smoothstep(128., 122., reach);
            float road = smoothstep(7., 5.5, abs(m.y - 4. * sin(m.x * .004))) * step(m.x, -100.) * step(-2600., m.x);
            float ring = smoothstep(4., 3., abs(reach - 190.));
            vec3 surface = mix(vec3(.05, .055, .04) * (.5 + coarse), vec3(.2, .2, .2) * (.7 + .5 * fine), max(max(apron, road), ring * .8));
            // Slab joints, and the scorch that fans out along the trench.
            vec2 slab = abs(fract(m / 9.) - .5);
            float joints = smoothstep(.5 - .6 * metre / 9. - .012, .5 - .012, max(slab.x, slab.y)) * smoothstep(1.5, .3, metre);
            surface *= 1. - .45 * joints * apron;
            float trench = smoothstep(15., 11., abs(m.x)) * smoothstep(118., 96., abs(m.y)) * smoothstep(8., 14., abs(m.y));
            float burn = exp(-m.x * m.x / 484.) * smoothstep(140., 20., abs(m.y)) * (.5 + .5 * fine);
            surface = mix(surface, vec3(.02, .018, .016), max(trench * .85, burn * (.35 + .5 * scorch)));
            surface *= 1. - .7 * exp(-reach * reach / 400.);

            vec3 padLight = vec3(0.);
            vec3 at = vec3(m.x + padAt.x, padAt.y, m.y + padAt.z);
            float key = shadowKey < -.5 ? 1. : shadowAt(at + vec3(0., .05, 0.), shadowKey < .5 ? .00012 : .0012);
            vec3 heart = vec3(padAt.x, padAt.y + 42., padAt.z);
            for (int i = 0; i < 4; i++) {
              vec3 to = lamps[i].xyz - at;
              float d2 = dot(to, to);
              // Each bank is aimed at the vehicle, with spill behind it.
              vec3 aim = normalize(heart - lamps[i].xyz);
              float cone = smoothstep(.2, .85, dot(normalize(-to), aim));
              padLight += lampTint * lamps[i].w * (.12 + cone) * to.y / (d2 * sqrt(d2)) * 900. * (i == 0 && shadowKey > -.5 && shadowKey < .5 ? key : 1.);
            }
            vec3 fire = flare - at;
            float f2 = dot(fire, fire) + 60.;
            padLight += flareTint * max(fire.y, 4.) / (f2 * sqrt(f2)) * 5200.;
            padLight += moonTint * 1.6 * moon.y * (shadowKey > .5 && shadowKey < 1.5 ? key : 1.) + skyTint;
            // Sodium lamps along the road and around the ring.
            float posts = smoothstep(2.6, .6, length(vec2(fract(m.x / 46.) - .5, (abs(m.y - 4. * sin(m.x * .004)) - 8.5) / 46.) * 46.)) * step(m.x, -120.) * step(-2600., m.x);
            float angle = atan(m.y, m.x);
            posts += smoothstep(2.6, .6, length(vec2((fract(angle * 12. / 6.2832) - .5) * 99., reach - 196.)));
            vec3 local = surface * (padLight + light) + posts * vec3(1., .55, .16) * 1.1 * smoothstep(3., .4, metre)
              + surface * vec3(1., .6, .25) * .02 * (road + ring) ;
            // Damp concrete, with the deluge still standing in the low slabs:
            // the vehicle, the lamps and the fire upside down in it.
            float pool = smoothstep(.46, .6, value(m / 11. + 4., log2(metre / 11.)) * .6 + value(m / 3.7, log2(metre / 3.7)) * .25 + .15 * coarse) * apron;
            vec4 seen = mirrorMatrix * vec4(at, 1.);
            vec2 ripple = (vec2(tile(m / 700. + time * .004, 0.).r, tile(m / 700. - time * .003 + .5, 0.).g) - .5) * (.006 + .05 * (1. - pool));
            vec4 image = textureLod(mirrorMap, seen.xy / seen.w + ripple * vec2(1., 2.2), mix(4.2, .4, pool));
            float glance = .03 + .97 * pow(clamp(1. + rd.y, 0., 1.), 5.);
            vec3 over = image.rgb + (1. - image.a) * (skyTint * 1.4 + firstLight(vec3(rd.x, -rd.y, rd.z), h, r0));
            local = mix(local * (1. - .35 * pool), over, glance * mix(.3, .92, pool) * max(apron, .25 * road) * wet);
            lit = mix(lit, local, near * land);
            // The surf line catches the floodlights.
            float surf = smoothstep(.02, .0, abs(P.x - coast(P.y) - .012 * sin(time * .4 + P.y * 40.))) * near;
            lit += surf * (vec3(.004, .006, .01) + padLight * .05);
          }
          col = lit + reflection;
        } else {
          // Space, the stars and the sun's disc.
          float clear = 1. - smoothstep(.0, .18, dot(air, vec3(.3, .5, .2)));
          col = stars(rd) * clear;
          float away = acos(clamp(dot(rd, sun), -1., 1.));
          float disc2 = smoothstep(.0062, .0048, away);
          vec3 corona = vec3(1., .9, .76) * (.05 / (1. + pow(away / .006, 2.2)) + .000003 / (away * away + 2e-5));
          col += disc2 * 900. + corona * 260.;
          col += airglow(r0, b, 1.);
        }

        // The cloud deck, from below or from above.
        float shell = PLANET + DECK;
        float cc = r0 * r0 - shell * shell;
        float dc = b * b - cc;
        if (dc > 0.) {
          float tc = cc < 0. ? -b + sqrt(dc) : (b < 0. ? -b - sqrt(dc) : -1.);
          if (tc > 0. && tc < tGround) {
            vec3 n = (ro + rd * tc) / shell;
            vec2 P = vec2(eye.x + shell * atan(n.x, n.y), eye.z + shell * asin(clamp(n.z, -1., 1.)));
            float pixel = tc * pixelAngle / max(.06, abs(dot(rd, n)));
            // Weather by the thousand kilometres: fronts drawn out and wound up.
            vec2 warp = vec2(fbm(P / 1100. + 1.7, pixel / 1100., 3), fbm(P / 1100. + 8.1, pixel / 1100., 3)) - .5;
            vec2 q = P + warp * 1500.;
            float weather = fbm(q / vec2(620., 380.) + 4.4, pixel / 500., 5);
            float sheet = fbm(q / 60. + vec2(time * .0006, 0.), pixel / 60., 6);
            float cells = fbm(P / 5.2 + 31., pixel / 5.2, 5);
            float body = .62 * weather + .28 * sheet + .1 * cells;
            float cover = mix(smoothstep(.44, .6, body), smoothstep(.4, .54, body), smoothstep(60., 14., h));
            float thick = smoothstep(.46, .72, body);
            float below = step(cc, 0.);
            vec3 beam = sunlight(n * shell, sun) * SUN;
            float mu = max(dot(n, sun), 0.);
            // Relief: compare the cloud's height a little way towards the moon.
            vec2 moonward = normalize(moon.xz);
            float away2 = max(pixel * 1.5, 3.);
            vec2 q2 = q + moonward * away2;
            float rise = .62 * fbm(q2 / vec2(620., 380.) + 4.4, pixel / 500., 5) + .28 * fbm(q2 / 60. + vec2(time * .0006, 0.), pixel / 60., 5) + .1 * cells - body;
            float relief = clamp(.5 - rise * 26. / (1. + away2 * .06), 0., 1.);
            float round = max(dot(normalize(rd.xz + 1e-5), normalize(sun.xz)), 0.);
            vec3 topLight = beam * (.05 + .28 * mu + .3 * pow(max(dot(rd, sun), 0.), 4.) * (1. - thick)) + vec3(.05, .07, .1) * smoothstep(0., 3., beam.b)
              + moonTint * (.12 + 1.15 * relief * relief) + skyTint * .5 + dusk * vec3(.3, .12, .07) * relief * round * round * smoothstep(200., 2000., tc);
            vec3 underLight = skyTint * .6 + beam * .012 + dusk * vec3(.12, .035, .03) * pow(round, 3.) * smoothstep(5., 70., tc);
            vec3 cloud = mix(topLight * (.55 + .45 * thick), underLight * (1.2 - .7 * thick), below);
            // The engines light it from beneath, or from inside.
            vec2 from = P * 1000. - (flare.xz - padAt.xz);
            float under = DECK * 1000. - (flare.y - padAt.y);
            float f2 = dot(from, from) + under * under + 3e4;
            cloud += flareTint * (.25 + .75 * thick) * 5.5e4 / (f2 + 4e5);
            // Each pad or voice lights its own cells of the deck from inside.
            for (int i = 0; i < 4; i++) {
              vec4 cell = tile(P / 900. + float(i) * .37 + 1.9, log2(pixel / 900. * 256.));
              float patch2 = smoothstep(.55, .8, i == 0 ? cell.r : i == 1 ? cell.g : i == 2 ? cell.b : cell.a);
              cloud += glow[i] * patch2 * (.03 + .08 * thick) * smoothstep(240., 60., h);
            }
            float fade = smoothstep(1500., 250., tc) * .92 + .08;
            float alpha = cover * mix(.97, .7, below) * (cc < 0. ? fade : 1.);
            // Near at hand the marched cloud in volumes.js takes over.
            alpha *= max(flat2, smoothstep(24., 44., tc));
            // Past the deck's own haze the planet shows its weather instead.
            alpha *= cc < 0. ? 1. : mix(1., .8, smoothstep(40., 300., h));
            col = mix(col, cloud, alpha);
          }
        }
        if (ground) {
          // Near the ground distance dissolves into the light on the horizon.
          float haze = (1. - exp(-tGround / 16.)) * exp(-h / 5.);
          vec3 low = normalize(vec3(rd.x, .012, rd.z));
          col = mix(col, firstLight(low, h, r0) * .75 + skyTint * 1.3, haze * .92);
        }
        col = col * through + air;
        col += aurora(ro, rd, r0, b);
        if (!ground) col += firstLight(rd, h, r0) * mix(vec3(1.), through, .25);
        else col += firstLight(vec3(rd.x, 0., rd.z), 0., PLANET) * pow(smoothstep(500., 2300., tGround), 1.6) * .34;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}
