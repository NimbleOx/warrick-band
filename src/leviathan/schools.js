import * as THREE from "three";
import { dice, surfaces, tau, v } from "./geometry.js";

const { sin, cos } = Math;
const up = v(0, 1, 0);
const history = 23;
const interval = 0.052;

// Three currents curl round the expedition at different depths. Each is
// a guide for a school, with room for its neighbours and its melody.
const currents = [
  {
    color: 0x31dfed, count: 38, speed: 2.25, size: 0.56,
    path: [[-2,-0.8,7], [1,-3.2,10], [7,-4.2,9], [12,-1,5], [14,7,-5],
      [2,8,-8], [-14,3,-9], [-15,-5,0], [-10,-3,6], [-6,0,8]],
  },
  {
    color: 0xff8052, count: 26, speed: 2.45, size: 0.51,
    path: [[-3.2,-4.3,11], [-7,-2,8], [-11,-1,3], [-9,5.4,3], [-1,6.6,4],
      [9,3.2,6], [11,-2,6], [8,-5.7,6], [0,-5.5,11]],
  },
  {
    color: 0xc996ff, count: 35, speed: 2.85, size: 0.59,
    path: [[0,5.5,-3], [-7,8,-4], [-13,6,-3], [-16,-1,-4], [-11,-6,0],
      [0,-6.7,4], [16,-5,0], [17,8,-6], [10,8,-4], [6,5,-1]],
  },
];

// A spindle body, two lobes of a tail and a pair of rippling fins.
// The first channel is light; the last drives the undulation in the shader.
function minnow() {
  const { sheet, geometry } = surfaces();
  sheet(11, 7, (u, a) => {
    const r = 0.126 * sin(Math.PI * u) ** 0.58 * (1.25 - u);
    const side = cos(tau * a);
    return [v(0.5 - 0.73 * u, r * sin(tau * a), 0.73 * r * side),
      (u < 0.34 ? 2.2 : 0.34) + 2.3 * side ** 10, 1, u * u * 0.058];
  });
  for (const s of [-1, 1]) {
    sheet(4, 4, (u, t) => [
      v(-0.18 - t * (0.16 + 0.24 * u), s * (0.016 + u * t * 0.21), 0),
      0.68 + u + 0.32 * t, 1, 0.06 + t * 0.12,
    ]);
    sheet(6, 4, (u, t) => [
      v(0.3 - u * 0.42 - t * (0.31 - 0.16 * u), 0.12 * t, s * t * 0.39 * (1 - u)),
      0.36 + (1 - u) ** 4, 1, -t * (1 - u),
    ]);
  }
  return geometry();
}

function school(scene, spec, seed) {
  const rng = dice(seed);
  const { count, speed, size } = spec;
  const curve = new THREE.CatmullRomCurve3(spec.path.map((p) => v(...p)), true);
  const length = curve.getLength();
  const shoal = [];
  const uniforms = {
    tint: { value: new THREE.Color(spec.color) },
    clock: { value: 0 }, power: { value: 0 },
  };
  const body = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */`
      uniform float clock;
      attribute vec3 paint;
      varying float glow;
      void main() {
        vec3 p = position;
        float f = float(gl_InstanceID);
        float wave = sin(clock * (9. + 1.4 * sin(f)) + f * 14. + p.x * 4.);
        p.z += max(paint.b, 0.) * wave;
        p.y += min(paint.b, 0.) * .27 * wave;
        glow = paint.r * (.73 + .26 * sin(f + clock * 1.9));
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying float glow;
      uniform vec3 tint;
      uniform float power;
      void main() {
        gl_FragColor = vec4(tint * glow * (1.2 + power * 1.09), 1.);
      }`,
  });
  const fish = new THREE.InstancedMesh(minnow(), body, count);
  fish.frustumCulled = false;
  fish.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(fish);

  // Keep an actual history of each tail in world space. Expand each strip
  // perpendicular to its projected motion, preserving depth occlusion.
  const data = new Float32Array(count * history * 2 * 3);
  const trail = new THREE.BufferGeometry();
  const indices = [], edge = [];
  for (let i = 0; i < count; i++) {
    for (let j = 0; j < history; j++) {
      const k = (history * i + j) * 2;
      const age = j / (history - 1);
      edge.push(age, -1, age, 1);
      if (j) indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    }
  }
  trail.setIndex(indices);
  trail.setAttribute("uv", new THREE.Float32BufferAttribute(edge, 2));
  trail.setAttribute("position", new THREE.BufferAttribute(data, 3).setUsage(THREE.DynamicDrawUsage));
  const wake = new THREE.Mesh(trail, new THREE.ShaderMaterial({
    uniforms, side: THREE.DoubleSide, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      varying vec2 strip;
      void main() {
        strip = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 tint;
      uniform float power;
      varying vec2 strip;
      void main() {
        float width = 1. - strip.x;
        float fade = width * width * (1. - abs(strip.y));
        gl_FragColor = vec4(tint, (.51 + power * .46) * fade);
      }`,
  }));
  wake.material.forceSinglePass = true;
  wake.frustumCulled = false;
  scene.add(wake);

  function current(f, distance, out) {
    curve.getPointAt(((distance - f.lag) / length % 1 + 1) % 1, out);
    out.y += f.y + 0.25 * sin(f.phase + distance * 0.57);
    out.z += f.z + 0.55 * sin(f.phase + distance * 0.31);
    return out;
  }
  for (let i = 0; i < count; i++) {
    const spread = 0.42 + 1.16 * sin(i / count * Math.PI);
    const f = {
      lag: i / count * 10 + rng() * 0.49,
      phase: rng() * tau, y: (rng() - 0.5) * spread, z: (rng() - 0.5) * spread * 2.5,
      size: (0.53 + rng() ** 2) * size,
    };
    f.tail = Array.from({ length: history }, (_, j) => current(f, -j * interval * speed, v()));
    f.p = f.tail[0].clone();
    f.vel = v().subVectors(f.p, f.tail[1]).normalize().multiplyScalar(speed);
    shoal.push(f);
  }

  const transform = new THREE.Matrix4();
  const goal = v(), force = v(), diff = v(), towards = v(), side = v(), temp = v();
  let distance = 0, recorded = 0, pitch = 0;
  return function swim({ time, playing, calm, camera, dt }, voice) {
    const delta = calm ? 0 : dt * (playing ? 1 : 0.44);
    const accent = playing ? voice.level + voice.attack * 0.85 : 0;
    uniforms.clock.value = time;
    uniforms.power.value = THREE.MathUtils.damp(uniforms.power.value, accent, calm ? 2 : 16, dt);
    pitch = THREE.MathUtils.damp(pitch, playing ? voice.pitch : 0, 6, delta);
    distance += delta * speed * (1 + 0.45 * accent);
    recorded += delta;
    const write = recorded >= interval;
    if (write) recorded %= interval;
    for (let i = 0; i < count; i++) {
      const f = shoal[i];
      if (delta > 0) {
        current(f, distance, goal);
        goal.y += pitch * (1.45 - 0.058 * f.lag);
        force.subVectors(goal, f.p).multiplyScalar(12).addScaledVector(f.vel, -3.65);
        // Separation, alignment and cohesion within a local neighbourhood.
        for (const other of shoal) {
          if (other === f) continue;
          const d = diff.subVectors(f.p, other.p).lengthSq();
          if (d > 2.6) continue;
          if (d < 0.41) force.addScaledVector(diff, 3.2 * (0.41 - d) / (d + 0.02));
          else force.addScaledVector(diff, -0.084);
          force.addScaledVector(other.vel, 0.13).addScaledVector(f.vel, -0.13);
        }
        f.vel.addScaledVector(force, delta).clampLength(0, 5.7);
        f.p.addScaledVector(f.vel, delta);
      }
      // Bank in the turn without rolling over when heading left.
      towards.copy(f.vel).normalize();
      side.crossVectors(towards, up).normalize();
      side.applyAxisAngle(towards, 0.44 * sin(time * 1.35 + f.phase));
      transform.makeBasis(towards, temp.crossVectors(side, towards), side);
      transform.scale(temp.setScalar(f.size)).setPosition(f.p);
      fish.setMatrixAt(i, transform);
      if (write) f.tail.unshift(f.tail.pop());
      f.tail[0].copy(f.p).addScaledVector(towards, -0.27 * f.size);
      for (let j = 0; j < history; j++) {
        const p = f.tail[j];
        towards.subVectors(f.tail[Math.max(j - 1, 0)], f.tail[Math.min(history - 1, j + 1)]);
        side.crossVectors(towards, diff.subVectors(camera.position, p)).normalize();
        side.multiplyScalar(f.size * (0.103 + accent * 0.042) * (1 - j / history));
        const k = (i * history + j) * 6;
        temp.subVectors(p, side).toArray(data, k);
        temp.addVectors(p, side).toArray(data, k + 3);
      }
    }
    fish.instanceMatrix.needsUpdate = true;
    trail.attributes.position.needsUpdate = true;
  };
}

export function createSchools(scene) {
  const groups = currents.map((spec, i) => school(scene, spec, i + 71));
  return (state, voices) => groups.forEach((swim, i) => swim(state, voices[i]));
}
