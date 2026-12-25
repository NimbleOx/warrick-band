import * as THREE from "three";
import { FAMILIES, LIMITS } from "./cast.js";
import { screenTriangle, skyVertex, weather } from "./glsl.js";
import { lerp } from "./shape.js";

const SLOTS = LIMITS.ribbons;
const TRACE = 160; // samples along a ribbon
export const SPAN = 7.5; // seconds for a fold to cross the sky

// The hour as colours, in linear light. Blue hour keeps a band of the sun's
// last warmth low in the north-west. By night the sky is the aurora's alone.
export function hour(u, night) {
  const mix = (a, b) => a.map((x, i) => lerp(x, b[i], night));
  u.zenith.value.setRGB(...mix([0.022, 0.06, 0.16], [0.003, 0.006, 0.018]));
  u.horizon.value.setRGB(...mix([0.2, 0.3, 0.42], [0.012, 0.024, 0.045]));
  u.dusk.value.setRGB(...mix([0.7, 0.26, 0.2], [0.0, 0.0, 0.0]));
}

export function createSky(u) {
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    depthWrite: false,
    depthTest: false,
    vertexShader: skyVertex,
    fragmentShader: /* glsl */`
      ${weather}
      varying vec3 ray;
      float star(vec3 d, float scale, float rare) {
        vec3 p = d * scale;
        vec3 cell = floor(p);
        vec4 r = texture(grain, (cell + .5) / 64.);
        vec3 offset = fract(p) - .5 - (r.xyz - .5) * .6;
        float twinkle = .7 + .3 * sin(clock * (1. + 3. * r.y) + r.z * 40.);
        return step(rare, r.a) * smoothstep(.16, 0., length(offset)) * (.3 + 3. * r.x * r.x) * twinkle;
      }
      void main() {
        vec3 d = normalize(ray);
        float h = max(d.y, 0.);
        vec3 col = mix(horizon, zenith, pow(smoothstep(0., .62, h), .5));
        float west = max(0., dot(normalize(d.xz), normalize(vec2(-.5, -.86))));
        col += dusk * (pow(west, 4.) * exp(-h * 10.) + .25 * exp(-h * 22.));
        // The aurora lights the haze above the ice before a ribbon shows.
        col += aurora * (.05 + .1 * exp(-h * 5.));
        float stars = star(d, 190., .972) + .6 * star(d.zxy, 310., .96);
        col += stars * vec3(.75, .86, 1.) * smoothstep(.02, .3, h) * (.07 + .93 * night);
        col = mix(col, mist, .85 * exp(-h * 16.) * haze);
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const dome = new THREE.Mesh(screenTriangle(), material);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  return dome;
}

/**
 * One curtain per ribbon slot. The picture is drawn from a small texture
 * the score fills each frame: along a ribbon, what that instrument was
 * playing up to SPAN seconds ago.
 */
export function createAurora(u) {
  const NU = 220, NV = 7;
  const at = [], faces = [];
  for (let k = 0; k < SLOTS; k++) {
    const first = at.length / 3;
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) at.push(i / NU, j / NV, k);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) {
      const a = first + j * (NU + 1) + i, b = a + NU + 1;
      faces.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  geo.setIndex(faces);
  const data = new Uint8Array(TRACE * SLOTS * 4);
  const trace = new THREE.DataTexture(data, TRACE, SLOTS);
  trace.magFilter = trace.minFilter = THREE.LinearFilter;
  trace.wrapS = trace.wrapT = THREE.ClampToEdgeWrapping;
  const uniforms = {
    ...u,
    trace: { value: trace },
    lanes: { value: Array.from({ length: SLOTS }, () => new THREE.Vector4()) },
    feet: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) },
    crowns: { value: Array.from({ length: SLOTS }, () => new THREE.Color()) },
    fill: { value: 0 },
    still: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${weather}
      uniform sampler2D trace;
      uniform vec4 lanes[${SLOTS}];
      uniform vec3 feet[${SLOTS}], crowns[${SLOTS}];
      uniform float fill, still;
      varying vec3 foot, crown;
      varying vec4 play;
      varying vec3 place;
      void main() {
        int k = int(position.z + .5);
        vec4 lane = lanes[k];
        float u = position.x, v = position.y;
        play = texture2D(trace, vec2((u * ${TRACE - 1}. + .5) / ${TRACE}., (position.z + .5) / ${SLOTS}.));
        foot = feet[k];
        crown = crowns[k];
        // u = 0 is now. Alternate ribbons run the other way across the sky.
        float span = (u * 2. - 1.) * lane.y;
        float seed = position.z * 2.39;
        float x = span * 760.;
        // Seen from below, the bends in a curtain stack up into bright folds.
        float meander = 70. * sin(span * 3.1 + clock * .035 + seed) + 34. * sin(span * 7.7 - clock * .06 + seed * 1.7)
          + 12. * sin(span * 19. + clock * .11 + seed * 3.1);
        float z = mix(-700., -230., lane.x) - 170. * span * span + meander;
        float y = mix(100., 250., lane.x) - 50. * span * span + (play.r - .5) * 56.
          + 26. * sin(span * 2.3 + seed * 1.3 + clock * .02) + 20. * sin(seed * 5.7);
        // An attack kinks the curtain towards us as it passes.
        z += 26. * play.b * sin(u * 150. + seed);
        float tall = mix(70., 120., lane.x) * (.55 + .45 * play.g + .3 * fill + .25 * play.b);
        vec3 p = vec3(x, y + v * tall, z + v * tall * .16);
        place = vec3(u, v, seed);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        if (lane.z < .5 || (mirror > .5 && p.y < 0.)) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      uniform float fill, still;
      varying vec3 foot, crown;
      varying vec4 play;
      varying vec3 place;
      void main() {
        float u = place.x, v = place.y;
        // Rays in three sizes: bundles, rays and fine striations. A low glow
        // hugs the foot of the curtain and the bright rays stand tall out of
        // it, so the sky above isn't filled in like a hillside.
        float bundle = texture(grain, vec3(u * 11. + place.z, .03, place.z * .37 + clock * .008)).r;
        float line = texture(grain, vec3(u * 53., .01 * v, place.z * .11 - clock * .016)).g;
        float hair = texture(grain, vec3(u * 190., .5, place.z * .23 + clock * .02)).b;
        float ray = clamp(bundle * bundle * (.3 + 1.2 * line) * (.65 + .7 * hair) * 1.25, 0., 1.);
        float border = smoothstep(0., .02 + .05 * (1. - line), v);
        float fade = clamp(1. - v, 0., 1.);
        float glow = (.1 + .45 * bundle) * exp(-v * 9.);
        float streaks = 2.3 * ray * exp(-v * mix(8., 1.9, ray));
        // Where nobody is playing the curtain thins to patches.
        float broken = smoothstep(.3, .62, texture(grain, vec3(u * 1.7 + place.z, .5, place.z * .7 + clock * .004)).b);
        float ends = smoothstep(0., .035, u) * pow(clamp(1. - u, 0., 1.), 1.2);
        float lit = (.34 + .4 * still) * fill * (.12 + .88 * broken) + 1.05 * play.g * play.g * (.5 + .5 * broken);
        float fold = play.b * (1.1 * exp(-v * 7.) + .25 * fade);
        vec3 col = mix(foot, crown, smoothstep(.06, .62, v)) * (lit * (glow + streaks) * fade + fold) * border;
        // The foot of a struck fold burns nearly white.
        col += vec3(.7, 1., .9) * play.b * play.b * border * exp(-v * 22.) * .6;
        gl_FragColor = vec4(col * ends, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -5;
  const glow = new THREE.Color();
  let ribbons = [];

  return {
    mesh,
    cast(parts) {
      ribbons = parts;
      for (let k = 0; k < SLOTS; k++) uniforms.lanes.value[k].set(0.5, 1, 0, 0);
      for (const r of parts) {
        const { foot, crown } = FAMILIES[r.family];
        const lean = Math.min(0.5, 0.22 * r.shade);
        uniforms.lanes.value[r.slot].set(r.lane, r.flow, 1, r.shade);
        uniforms.feet.value[r.slot].setRGB(...foot.map((c, i) => lerp(c, crown[i], lean)));
        uniforms.crowns.value[r.slot].setRGB(...crown);
      }
      data.fill(0);
      trace.needsUpdate = true;
    },
    /** Fill the trace from the contours and return the light the sky throws. */
    update(step, sps, view, quiet) {
      data.fill(0);
      glow.setRGB(0, 0, 0);
      const sample = SPAN / (TRACE - 1) / sps;
      for (const r of ribbons) {
        const row = r.slot * TRACE * 4;
        let sum = 0;
        for (let i = 0; i < TRACE; i++) {
          const at = step - i * sample;
          const level = r.line.level(at);
          const fold = Math.max(r.line.attack(at), 0.8 * r.line.attack(at - sample * 0.4), 0.8 * r.line.attack(at + sample * 0.4));
          const o = row + i * 4;
          // Ribbons that share a slot keep whichever is louder at each point.
          if (level * 255 >= data[o + 1]) data[o] = r.line.pitch(at) * 255;
          data[o + 1] = Math.max(data[o + 1], level * 255);
          data[o + 2] = Math.max(data[o + 2], fold * 255 * (quiet ? 0.4 : 1));
          if (i < TRACE / 3) sum += level * level;
        }
        const { foot } = FAMILIES[r.family];
        const power = 0.16 * sum / (TRACE / 3);
        glow.r += foot[0] * power;
        glow.g += foot[1] * power;
        glow.b += foot[2] * power;
      }
      trace.needsUpdate = true;
      uniforms.fill.value = view.fill;
      uniforms.still.value = view.still;
      // With nobody playing, the night sky still has its own green wash.
      const rest = 0.02 * view.fill * (1 + 2 * view.still);
      return glow.setRGB(glow.r * 0.5 + 0.2 * rest, glow.g * 0.5 + rest, glow.b * 0.5 + 0.55 * rest);
    },
    dispose() {
      geo.dispose();
      material.dispose();
      trace.dispose();
    },
  };
}
