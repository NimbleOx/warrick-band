// What hangs in the air: smoke left behind by the shells, lit by the next
// ones to burst; petals from the trees and stray embers drifting past the
// camera; and, on the ground, the long shadows the street lamps throw behind
// everyone on the quays.
import * as THREE from "three";
import { COMMON } from "./gl.js";
import { QUAY, RIVER } from "./plan.js";
import { after } from "./score.js";

const corner = () => new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
const over = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, transparent: true };

const LINGER = 7.5; // seconds a shell's smoke takes to clear
const PUFFS = 5, SHELLS = 26;

export function createSmoke(shared) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", corner());
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new THREE.InstancedInterleavedBuffer(new Float32Array(PUFFS * SHELLS * 8), 8);
  data.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("centre", new THREE.InterleavedBufferAttribute(data, 4, 0)); // xyz and age
  geometry.setAttribute("form", new THREE.InterleavedBufferAttribute(data, 4, 4)); // radius, seed, strength
  geometry.instanceCount = 0;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: shared, ...over,
    vertexShader: /* glsl */`
      ${COMMON}
      attribute vec4 centre, form;
      varying vec2 q;
      varying vec3 light;
      varying float cover, seed;
      void main() {
        float age = centre.w;
        seed = form.y;
        vec3 way = vec3(hash(vec2(seed, 1.)), hash(vec2(seed, 2.)), hash(vec2(seed, 3.))) - .5;
        // Thrown out with the sparks, then carried up the river on the breeze.
        vec3 p = centre.xyz + way * form.x * 1.5 * (1. - exp(-age * 1.6)) + vec3(-2.4 * age, -.32 * age, .3 * way.z * age);
        float size = form.x * (.42 + .55 * (1. - exp(-age * .7)) + .04 * age);
        cover = form.z * smoothstep(0., .35, age) * pow(max(1. - age / ${LINGER.toFixed(1)}, 0.), 1.6);
        vec3 to = normalize(p - eyeAt());
        light = vec3(.03, .034, .05) + vec3(.13, .065, .03) * (.3 + glow) + vec3(.4, .5, .72) * .12 * pow(max(dot(to, moonDir), 0.), 8.);
        for (int i = 0; i < 4; i++) {
          vec3 d = flashAt[i].xyz - p;
          light += flashHue[i] * min(flashAt[i].w, 1.4) * .1 / (1. + dot(d, d) * .006);
        }
        q = position.xy;
        p.y *= flip;
        vec4 view = viewMatrix * vec4(p, 1.);
        view.xy += position.xy * vec2(1., flip) * size;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec2 q;
      varying vec3 light;
      varying float cover, seed;
      void main() {
        float r = length(q);
        vec2 p = q * 1.7 + seed * 50. + clock * .03;
        float body = noise(p) * .55 + noise(p * 2.3 + 4.) * .3 + noise(p * 5.1) * .15;
        float a = cover * smoothstep(.25, .75, body + .42 * (1. - r)) * (1. - smoothstep(.55, 1., r));
        gl_FragColor = vec4(light * (.75 + .5 * body) * a, a);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  let list = [], span = 0, loop = false;
  return {
    mesh,
    load(score) {
      list = score.fireworks.shell;
      ({ span, loop } = score);
    },
    update(now, calm) {
      let count = 0;
      // On a loop, the last bars' smoke still hangs over the first.
      for (const seconds of loop ? [now, now + span] : [now]) for (let i = after(list, seconds) - 1; i >= 0 && count < SHELLS * PUFFS; i--) {
        const b = list[i], age = seconds - b.start;
        if (age >= LINGER) break;
        for (let k = 0; k < PUFFS; k++) {
          data.array.set([b.x, b.y, b.z, age, b.radius * (0.75 + 0.1 * k), (b.seed * 7.3 + k * 0.37) % 1, (calm ? 0.1 : 0.17) * b.velocity, 0], count++ * 8);
        }
      }
      geometry.instanceCount = count;
      mesh.visible = count > 0;
      data.clearUpdateRanges();
      data.addUpdateRange(0, count * 8);
      if (count) data.needsUpdate = true;
    },
  };
}

// Petals and embers fill a box that travels with the camera: each one has a
// fixed place in a lattice that repeats, so they stream past and never run out.
export function createMotes(shared, count = 620) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", corner());
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  let seed = 5150;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const mote = Float32Array.from({ length: count * 4 }, rng);
  geometry.setAttribute("mote", new THREE.InstancedBufferAttribute(mote, 4));
  geometry.instanceCount = count;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: shared, ...over,
    vertexShader: /* glsl */`
      ${COMMON}
      attribute vec4 mote;
      varying vec2 q;
      varying vec4 hue;
      varying float ember;
      void main() {
        const vec3 BOX = vec3(44., 15., 44.);
        float s = mote.w;
        ember = step(.72, s);
        float t = clock * (1. - .7 * still);
        vec3 p = mote.xyz * BOX;
        p.x -= t * (1.1 + .8 * s);
        p.y += ember > .5 ? t * (.35 + .5 * mote.x) : -t * (.32 + .35 * mote.x);
        p += vec3(sin(t * .7 + s * 40.), .5 * sin(t * 1.1 + s * 70.), cos(t * .6 + s * 90.)) * .7;
        vec3 from = vec3(cameraPosition.x, 0., cameraPosition.z) - vec3(BOX.x * .5, -.2, BOX.z * .5);
        p = mod(p - from, BOX) + from;
        vec3 d = p - cameraPosition;
        float dist = length(d);
        // A petal tumbles; an ember is a point.
        float a = t * (1.4 + 2. * mote.y) + s * 60., b = t * (.9 + mote.z) + s * 25.;
        vec3 u = vec3(cos(a), sin(a) * .6, sin(a) * .8), v = normalize(cross(u, vec3(sin(b), cos(b), .3)));
        float size = ember > .5 ? .014 + .012 * mote.y : .042 + .022 * mote.y;
        size *= smoothstep(1.2, 3., dist);
        float reach = size * projectionMatrix[1][1] * frame.y / max(dist, .1);
        float grow = max(1., 1.6 / reach);
        vec4 view = viewMatrix * vec4(ember > .5 ? p : p + (u * position.x * .62 + v * position.y) * size * grow, 1.);
        if (ember > .5) view.xy += position.xy * size * grow;
        float fade = smoothstep(21., 12., dist) / (grow * grow);
        float nearBank = smoothstep(4., 12., abs(p.z));
        vec3 lit = vec3(.05, .06, .1) + vec3(1., .55, .25) * (.3 + .3 * glow) * exp(-max(p.y - 6., 0.) * .2) + auraAt(p.xz) * 1.2;
        hue = ember > .5 ? vec4(vec3(1., .45, .14) * (1.6 + 2. * sin(t * (3. + 4. * mote.x) + s * 80.) * .5 + 1.) * (.3 + .9 * glow), 0.) * fade
          : vec4(vec3(.62, .38, .42) * lit, 1.) * fade * nearBank;
        q = position.xy;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 q;
      varying vec4 hue;
      varying float ember;
      void main() {
        float r = length(vec2(q.x * (1. + .5 * q.y * step(ember, .5)), q.y));
        gl_FragColor = hue * (ember > .5 ? exp(-r * r * 4.) * smoothstep(1., .7, r) : smoothstep(1., .75, r));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  return mesh;
}

// One long soft shape on the paving for each person and each of the two
// lamps nearest them. Nobody walks about, so they are laid once.
export function createShadows(shared, people) {
  const P = [], S = [], I = [];
  for (const p of people) {
    if (Math.abs(p.z) < RIVER || Math.abs(p.y - QUAY) > 0.01) continue;
    const side = Math.sign(p.z);
    const home = (Math.floor(p.x / 9) + 0.5) * 9;
    for (const lx of [home, home + (p.x > home ? 9 : -9)]) {
      const dx = p.x - lx, dz = p.z - side * (RIVER + 0.8);
      const away = Math.hypot(dx, dz) || 1;
      const tall = 1.62 * p.scale, long = Math.min(7, (away * tall) / (4.05 - tall));
      const ux = dx / away, uz = dz / away;
      const strength = 0.62 / (1 + away * away * 0.022);
      const first = P.length / 3;
      for (const [along, across] of [[-0.12, -1], [-0.12, 1], [long, 1], [long, -1]]) {
        const wide = (0.27 + 0.05 * Math.max(0, along)) * across;
        let z = p.z + uz * along + ux * wide;
        z = side * Math.min(33.4, Math.max(RIVER + 0.1, Math.abs(z)));
        P.push(p.x + ux * along - uz * wide, QUAY + 0.014, z);
        S.push(across, along / long, strength);
      }
      I.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  geometry.setAttribute("st", new THREE.Float32BufferAttribute(S, 3));
  geometry.setIndex(I);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: shared, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      ${COMMON}
      attribute vec3 st;
      varying vec3 at;
      void main() {
        at = st;
        gl_Position = projectionMatrix * viewMatrix * vec4(position.x, position.y * flip, position.z, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 at;
      void main() {
        float soft = mix(.25, .85, max(at.y, 0.));
        float body = smoothstep(1., 1. - soft, abs(at.x)) * smoothstep(1., .35, at.y) * smoothstep(-.03, .02, at.y);
        // The head and shoulders at the far end are narrower.
        body *= mix(1., smoothstep(.75, .3, abs(at.x)), smoothstep(.72, .86, at.y));
        gl_FragColor = vec4(0., 0., 0., body * at.z);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  return mesh;
}
