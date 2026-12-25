import * as THREE from "three";
import { BRANCH, BRANCHES, MAIN, fork } from "./bolts.js";
import { VEIL } from "./airship.js";

// A line with a width in pixels: each point is drawn twice and pushed apart
// across the direction to its neighbour on screen. Lightning and the kites'
// trails are both ribbons.
function ribbon(points, veil) {
  const geometry = new THREE.BufferGeometry();
  const attribute = (size) => {
    const a = new THREE.Float32BufferAttribute(new Float32Array(points * 2 * size), size);
    a.setUsage(THREE.DynamicDrawUsage);
    return a;
  };
  const position = attribute(3), toward = attribute(3), side = attribute(2);
  geometry.setAttribute("position", position);
  geometry.setAttribute("toward", toward);
  geometry.setAttribute("side", side); // which edge, and how bright
  const index = [];
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { ...veil, tint: { value: new THREE.Vector3() }, width: { value: 2 }, fogged: { value: 0 } },
    vertexShader: /* glsl */`
      attribute vec3 toward;
      attribute vec2 side;
      uniform vec2 resolution;
      uniform float width;
      varying float vShade, vEdge;
      void main() {
        vec4 a = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        vec4 b = projectionMatrix * modelViewMatrix * vec4(toward, 1.);
        vec2 along = (b.xy / max(b.w, 1e-4) - a.xy / max(a.w, 1e-4)) * resolution;
        along = normalize(along + vec2(1e-5, 0.)) * sign(side.x);
        vShade = side.y;
        vEdge = abs(side.x) > 1.5 ? 1. : -1.;
        a.xy += vec2(-along.y, along.x) * vEdge * width * (.35 + .65 * min(1., side.y)) / resolution * a.w;
        gl_Position = a;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 tint;
      uniform float fogged;
      varying float vShade, vEdge;
      ${VEIL}
      void main() {
        float core = 1. - abs(vEdge);
        gl_FragColor = vec4(tint * vShade * (.25 + .75 * core * core) * mix(1., clearAir(), fogged), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let used = 0, indexed = -1;
  return {
    mesh, material,
    begin() {
      used = 0;
      index.length = 0;
    },
    /** One polyline: points [[x, y, z]], shade(i) → brightness along it. */
    stroke(line, shade) {
      const n = line.length;
      for (let i = 0; i < n; i++) {
        const p = line[i], forward = i < n - 1;
        const q = forward ? line[i + 1] : line[i - 1];
        for (const edge of [1, 2]) {
          const v = used * 2 + edge - 1;
          position.setXYZ(v, p[0], p[1], p[2]);
          toward.setXYZ(v, q[0], q[1], q[2]);
          // |x| picks the edge; the sign says whether `toward` lies ahead.
          side.setXY(v, edge * (forward ? 1 : -1), shade(i / (n - 1)));
        }
        if (i) {
          const k = used * 2;
          index.push(k - 2, k - 1, k, k, k - 1, k + 1);
        }
        used++;
      }
    },
    end() {
      // Strokes have fixed lengths, so the triangles only change with their number.
      if (index.length !== indexed) geometry.setIndex(index.slice());
      indexed = index.length;
      position.needsUpdate = toward.needsUpdate = side.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Three lightning forks, one per snare or clap part. */
export function createBolts(scene, veil) {
  const bolts = Array.from({ length: 3 }, () => {
    const line = ribbon(MAIN + BRANCH * BRANCHES, veil);
    line.mesh.visible = false;
    line.mesh.renderOrder = 2;
    scene.add(line.mesh);
    return { line, seed: null };
  });
  return {
    /** Draw fork `slot` for strike `seed` from a to b, at this brightness. */
    show(slot, seed, a, b, tint, power) {
      const bolt = bolts[slot];
      bolt.line.mesh.visible = power > 0.015;
      if (!bolt.line.mesh.visible) return;
      if (bolt.seed !== seed) {
        bolt.seed = seed;
        bolt.line.begin();
        for (const { points, weight } of fork(seed, a, b)) {
          // Both ends are inside cloud: fade the channel into the glow there.
          bolt.line.stroke(points, (t) => weight * Math.min(1, 5 * t + 0.15) * (weight < 1 ? 1 - t * 0.85 : Math.min(1, (1 - t) * 6 + 0.2)));
        }
        bolt.line.end();
      }
      bolt.line.material.uniforms.tint.value.copy(tint).multiplyScalar(power);
      bolt.line.material.uniforms.width.value = 2.2 + 2.4 * Math.min(1, power / 12);
    },
    hide(slot) {
      bolts[slot].line.mesh.visible = false;
      bolts[slot].seed = null;
    },
    dispose() {
      for (const { line } of bolts) line.dispose();
    },
  };
}

const KITES = [[0.4, 1, 0.82], [1, 0.46, 0.8], [1, 0.88, 0.38]];
const TRAIL = 26;

/** Lit kites flown from the stern: each draws its tune as a trail. */
export function createKites(root, veil) {
  const anchor = [-1.02, 0.34, 0];
  const kites = KITES.map((hue, slot) => {
    const trail = ribbon(TRAIL, veil);
    const tether = ribbon(8, veil);
    trail.material.uniforms.fogged.value = tether.material.uniforms.fogged.value = 1;
    trail.material.uniforms.width.value = 5;
    tether.material.uniforms.width.value = 1.1;
    trail.mesh.visible = tether.mesh.visible = false;
    root.add(trail.mesh, tether.mesh);
    return { hue, slot, trail, tether, seen: 0 };
  });
  return {
    /** trace(k) → { pitch, level } for the line k trail steps ago. */
    update(slot, trace, time, calm) {
      const kite = kites[slot];
      const points = [], levels = [];
      let loudest = 0;
      for (let k = 0; k < TRAIL; k++) {
        const { pitch, level } = trace(k);
        loudest = Math.max(loudest, level);
        levels.push(level);
        const drift = calm ? 0 : 0.06 * Math.sin(time * 1.3 + k * 0.35 + slot * 2);
        points.push([-1.2 - 0.22 * slot - k * 0.055, 0.66 + 0.2 * slot + 1.15 * (pitch - 0.5) + drift, (slot - 1) * 0.55 + 0.3 * drift]);
      }
      // The kite is reeled in once its whole trail has gone quiet.
      kite.seen = Math.min(1, loudest * 4);
      const show = kite.seen > 0.02;
      kite.trail.mesh.visible = kite.tether.mesh.visible = show;
      if (!show) return;
      const [r, g, b] = kite.hue;
      kite.trail.begin();
      kite.trail.stroke(points, (t) => {
        const k = Math.min(TRAIL - 1, Math.round(t * (TRAIL - 1)));
        return (k === 0 ? 3 : 1) * (0.14 + 1.8 * levels[k]) * (1 - t) ** 1.2;
      });
      kite.trail.end();
      kite.trail.material.uniforms.tint.value.set(r, g, b).multiplyScalar(5 * kite.seen);
      const head = points[0];
      kite.tether.begin();
      kite.tether.stroke(Array.from({ length: 8 }, (_, i) => {
        const t = i / 7;
        return [anchor[0] + (head[0] - anchor[0]) * t, anchor[1] + (head[1] - anchor[1]) * t - 0.25 * Math.sin(Math.PI * t), head[2] * t];
      }), () => 1);
      kite.tether.end();
      kite.tether.material.uniforms.tint.value.set(r, g, b).multiplyScalar(0.2 * kite.seen);
    },
    hide(slot) {
      kites[slot].seen = 0;
      kites[slot].trail.mesh.visible = kites[slot].tether.mesh.visible = false;
    },
    dispose() {
      for (const { trail, tether } of kites) {
        trail.dispose();
        tether.dispose();
      }
    },
  };
}

/**
 * Rain and hail in a box that travels with the camera. Each streak is two
 * vertices, wrapped back into the box as it falls out of it.
 */
export function createRain(scene) {
  const DROPS = 5200, STONES = 700;
  const count = DROPS + STONES;
  const seed = new Float32Array(count * 2 * 4);
  let random = 7;
  const rng = () => ((random = (Math.imul(random, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    const s = [rng(), rng(), rng(), rng()];
    seed.set(s, i * 8);
    seed.set(s, i * 8 + 4);
  }
  const end = new Float32Array(count * 2 * 2);
  for (let i = 0; i < count; i++) {
    end.set([0, i < DROPS ? 0 : 1, 1, i < DROPS ? 0 : 1], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(count * 6), 3));
  geometry.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 4));
  geometry.setAttribute("end", new THREE.Float32BufferAttribute(end, 2));
  const uniforms = {
    time: { value: 0 },
    fall: { value: new THREE.Vector3(0, -1, 0) },
    amount: { value: 0 },
    gust: { value: new THREE.Vector4() }, // two gust parts: level, level
    hail: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // four hail parts: level and strike seed each
    light: { value: new THREE.Vector3() },
    flash: { value: new THREE.Vector3() },
  };
  const rain = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      attribute vec2 end;
      uniform float time, amount;
      uniform vec3 fall;
      uniform vec4 gust, hail[2];
      varying float vLight;
      varying float vStone;
      varying vec3 vTint;
      const float box = .42;
      void main() {
        float stone = end.y;
        float speed = mix(.5 + .35 * seed.w, 1.5 + .5 * seed.w, stone);
        vec3 p = seed.xyz * box + fall * (time * speed + end.x * mix(.013, .007, stone));
        p = (fract((p - cameraPosition) / box) - .5) * box;
        float range = length(p);
        vec4 eye = viewMatrix * vec4(p + cameraPosition, 1.);
        gl_Position = projectionMatrix * eye;
        // Gusts cross the frame as bands of brighter, denser rain.
        float sweep = sin(dot(p, vec3(9., 3., 5.)) - time * 6.);
        float gusts = gust.x * smoothstep(-.2, 1., sweep) + gust.y * smoothstep(-.2, 1., -sweep);
        float falling = step(seed.w, amount + .3 * gusts) * (.16 + .9 * gusts);
        // Hail: a different handful of stones lights up at every strike.
        float mine = floor(seed.w * 4.);
        vec4 pair = hail[int(mine) / 2];
        vec2 part = mod(mine, 2.) < .5 ? pair.xy : pair.zw;
        float chosen = step(.55, fract(seed.x * 37. + part.y * .618));
        float struck = part.x * chosen;
        vTint = mine < .5 ? vec3(.8, .9, 1.) : mine < 1.5 ? vec3(1., .86, .6) : mine < 2.5 ? vec3(.62, 1., .82) : vec3(1., .7, .86);
        vStone = stone;
        vLight = mix(falling, 3. * struck, stone) * (1. - smoothstep(box * .32, box * .5, range)) * smoothstep(.02, .07, range) * (1. - .55 * end.x);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 light, flash;
      varying float vLight, vStone;
      varying vec3 vTint;
      void main() {
        vec3 c = mix(light + flash, vTint * (.3 + dot(flash, vec3(.3))) + light, vStone);
        gl_FragColor = vec4(c * vLight, 1.);
      }`,
  }));
  rain.frustumCulled = false;
  rain.renderOrder = 3;
  scene.add(rain);
  return {
    uniforms,
    dispose() {
      geometry.dispose();
      rain.material.dispose();
    },
  };
}
