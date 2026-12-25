import * as THREE from "three";
import { clamp, dice, smoothstep, v3 } from "./build.js";
import { GROUND } from "./pad.js";
import { sunlightAt } from "./sky.js";

// The exhaust the vehicle leaves behind. Each puff of the column belongs to
// a height on the flight path and appears when the vehicle has passed it, so
// the column is the same after a seek as after playing up to it. The steam
// from the trench rolls out from the moment of ignition in the same way.
const COLUMN = 170, STEAM = 64, COUNT = COLUMN + STEAM;
const LOW = 14, HIGH = 64000; // metres above the pad

export function createSmoke(noise, lights) {
  const random = dice(4421);
  const quad = new THREE.InstancedBufferGeometry();
  quad.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3));
  quad.setIndex([0, 1, 2, 1, 3, 2]);
  const place = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4); // position, radius
  const look = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4); // sunlight, opacity
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2); // seed, fire glow
  for (const attribute of [place, look, kind]) attribute.setUsage(THREE.DynamicDrawUsage);
  quad.setAttribute("place", place);
  quad.setAttribute("look", look);
  quad.setAttribute("kind", kind);
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      grain: { value: noise }, sun: lights.uniforms.sun, skyTint: lights.uniforms.skyTint, earthTint: lights.uniforms.earthTint,
      moon: lights.uniforms.moon, moonTint: lights.uniforms.moonTint,
      flare: lights.uniforms.flare, flareTint: lights.uniforms.flareTint, lamps: lights.uniforms.lamps, lampTint: lights.uniforms.lampTint,
      time: lights.uniforms.time,
    },
    vertexShader: /* glsl */`
      attribute vec4 place, look;
      attribute vec2 kind;
      varying vec2 disc;
      varying vec3 sunlit, glow;
      varying vec4 misc;
      varying vec3 toSun, toMoon;
      uniform vec3 sun, moon, flare, flareTint, lampTint;
      uniform vec4 lamps[4];
      void main() {
        disc = position.xy;
        vec4 centre = viewMatrix * vec4(place.xyz, 1.);
        gl_Position = projectionMatrix * (centre + vec4(position.xy * place.w, 0., 0.));
        sunlit = look.rgb;
        // Lit from inside by the engines, and near the pad by the floods.
        vec3 fire = flare - place.xyz;
        float f2 = dot(fire, fire) + place.w * place.w * .6;
        glow = flareTint * 330. / f2 * (.25 + kind.y);
        for (int i = 0; i < 4; i++) {
          vec3 to = lamps[i].xyz - place.xyz;
          glow += lampTint * lamps[i].w * 220. / (dot(to, to) + 400.);
        }
        toSun = mat3(viewMatrix) * sun;
        toMoon = mat3(viewMatrix) * moon;
        misc = vec4(kind.x, look.a, place.w, 0.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 disc;
      varying vec3 sunlit, glow, toSun, toMoon;
      varying vec4 misc;
      uniform sampler2D grain;
      uniform vec3 skyTint, earthTint, moonTint;
      uniform float time;
      void main() {
        float r = length(disc);
        if (r > 1.) discard;
        // Billow: a round puff eaten away by two scales of noise.
        vec2 at = disc * .011 + misc.x * 7.3;
        float lumps = texture2D(grain, at + vec2(0., time * .0006)).r * .6 + texture2D(grain, at * 2.7 + misc.x).g * .4;
        float body = smoothstep(1., .12, r + (lumps - .5) * 1.1) * smoothstep(1., .7, r);
        float alpha = body * misc.y;
        if (alpha < .003) discard;
        vec3 n = normalize(vec3(disc + (lumps - .5) * .8, sqrt(max(0., 1. - r * r)) + .25));
        float facing = .5 + .5 * dot(n, normalize(toSun));
        vec3 light = mix(earthTint, skyTint, .5 + .5 * n.y) * 2.2 + moonTint * (.3 + .7 * max(dot(n, normalize(toMoon)), 0.)) * .5
          + sunlit * (.12 + .88 * facing * facing) * .32
          + glow * (.35 + .65 * (1. - r)) * (.6 + .8 * lumps);
        gl_FragColor = vec4(vec3(.82, .8, .78) * light * alpha, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(quad, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  // Fixed for the session: where each puff sits and how the wind takes it.
  const puffs = [];
  for (let k = 0; k < COLUMN; k++) {
    const height = LOW * (HIGH / LOW) ** (k / (COLUMN - 1));
    puffs.push({ height, seed: random(), drift: [random() - 0.5, random() - 0.5], bar: 0, down: 0 });
  }
  const steam = Array.from({ length: STEAM }, (_, j) => ({
    side: j % 2 ? -1 : 1, born: 0.05 + Math.floor(j / 2) * 0.16, seed: random(), sway: random() - 0.5, lift: random(),
  }));
  let flight = null;
  const order = Array.from({ length: COUNT }, (_, i) => i);
  const data = Array.from({ length: COUNT }, () => ({ x: 0, y: 0, z: 0, size: 0, alpha: 0, light: [0, 0, 0], seed: 0, fire: 0, far: 0 }));
  const eye = v3();

  function setFlight(next) {
    flight = next;
    for (const puff of puffs) {
      // Flame first: the smoke forms a little way below the nozzles.
      puff.bar = next.passed((puff.height + 30) / 1000);
      puff.down = next.downrange(puff.bar) * 1000;
    }
  }

  function update(state, pad, camera, sunY, calm) {
    if (!flight) return;
    const seconds = state.since.ignite;
    mesh.visible = seconds > 0 && state.alt < 200;
    if (!mesh.visible) return;
    eye.copy(camera.position);
    const sunBase = 22;
    for (let k = 0; k < COLUMN; k++) {
      const puff = puffs[k], d = data[k];
      const age = (state.bar - puff.bar) * flight.spb;
      d.alpha = 0;
      if (age <= 0 || state.bar > flight.outro) continue;
      const h = puff.height;
      // Thin air lets the exhaust swell; winds aloft shear the column.
      const thin = 1 + h / 5000 + (h / 21000) ** 2.2;
      const size = (9 + 10 * puff.seed) * thin * (1 + 1.5 * Math.min(age, 80) ** 0.55 * (0.4 + 0.6 * smoothstep(h, 0, 900)));
      const wind = 3 + 16 * Math.sin(h / 2600 + 1) + 9 * Math.sin(h / 900);
      d.x = pad.x + puff.down + wind * age * 0.55 + puff.drift[0] * size * 0.7;
      d.y = pad.y + GROUND + h + 14 + Math.min(age, 30) * 1.1 * Math.exp(-h / 800);
      d.z = pad.z + (2 + 10 * Math.cos(h / 3400 + 2)) * age * 0.5 + puff.drift[1] * size * 0.7;
      d.size = size;
      const fade = Math.exp(-age / (70 + h / 500)) * smoothstep(age, 0, 0.5) * (1 - smoothstep(h, 36000, HIGH));
      d.alpha = clamp(fade * (0.78 - 0.3 * smoothstep(h, 4000, 30000)), 0, 1);
      const beam = sunlightAt((h + 14 - GROUND) / 1000 + state.alt * 0, sunY);
      d.light[0] = beam[0] * sunBase;
      d.light[1] = beam[1] * sunBase;
      d.light[2] = beam[2] * sunBase;
      d.seed = puff.seed;
      d.fire = Math.exp(-age * 0.8);
    }
    for (let j = 0; j < STEAM; j++) {
      const puff = steam[j], d = data[COLUMN + j];
      const age = seconds - puff.born;
      d.alpha = 0;
      if (age <= 0) continue;
      // Thrown along the trench, then slowing, rising and spreading.
      const run = 30 + 150 * (1 - Math.exp(-age * 0.34)) + 4 * age;
      d.x = pad.x + puff.sway * (16 + 3 * age) + 2.5 * age;
      d.y = pad.y + GROUND + 5 + (4 + 14 * puff.lift) * (1 - Math.exp(-age * 0.22)) + 0.8 * age;
      d.z = pad.z + puff.side * run * (0.55 + 0.45 * puff.lift);
      d.size = 11 + 24 * (1 - Math.exp(-age * 0.3)) + 1.2 * age;
      d.alpha = clamp(smoothstep(age, 0, 0.6) * Math.exp(-age / 60) * 0.62, 0, 1);
      d.light[0] = d.light[1] = d.light[2] = 0;
      d.seed = puff.seed;
      d.fire = 0.6 * Math.exp(-age * 0.25);
    }
    // Furthest first, so nearer smoke covers what is behind it.
    for (const d of data) d.far = d.alpha > 0 ? (d.x - eye.x) ** 2 + (d.y - eye.y) ** 2 + (d.z - eye.z) ** 2 : -1;
    order.sort((a, b) => data[b].far - data[a].far);
    let n = 0;
    for (const i of order) {
      const d = data[i];
      if (d.alpha <= 0) continue;
      place.setXYZW(n, d.x, d.y, d.z, d.size);
      look.setXYZW(n, d.light[0], d.light[1], d.light[2], d.alpha);
      kind.setXY(n, d.seed + (calm ? 0 : 0), d.fire);
      n++;
    }
    quad.instanceCount = n;
    place.needsUpdate = look.needsUpdate = kind.needsUpdate = true;
  }

  function dispose() {
    quad.dispose();
    material.dispose();
  }
  return { mesh, setFlight, update, dispose };
}
