import * as THREE from "three";
import { splashAfter } from "./calve.js";
import { strike, surfaceAt } from "./fracture.js";
import { weather } from "./glsl.js";
import { dice, faceZ, tau } from "./shape.js";

const BUDGET = 46000; // points

/**
 * Ice dust shaken loose by the hats and the spray a slab throws up. Like
 * the cracks, every grain is made once with the step it is born on, and the
 * shader works out where it has got to.
 */
export function createDust(u) {
  const uniforms = { ...u, now: { value: 0 }, sps: { value: 0.1 }, height: { value: 600 }, calm: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */`
      ${weather}
      attribute vec3 drift;
      attribute vec4 life;  // step born, seconds it lasts, size, how hard gravity pulls
      uniform float now, sps, height, calm;
      varying vec3 colour;
      varying float soft;
      void main() {
        float born = (now - life.x) * sps;
        float age = clamp(born, 0., life.y);
        float t = age / life.y;
        float seed = fract(sin(dot(drift.xy, vec2(12.9898, 78.233))) * 43758.5453);
        // Air takes the speed out of it; gravity doesn't let go.
        vec3 p = position + drift * (1. - exp(-age * 1.1)) / 1.1;
        p.y -= .5 * life.w * age * age;
        p.x += .35 * sin(age * 2.3 + seed * 30.) * (1. - calm);
        vec4 view = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        float big = step(1., life.z);
        gl_PointSize = max(1.6, life.z * (1. + 1.6 * t * big) * height / max(1., -view.z));
        soft = big;
        float show = smoothstep(0., .06, t) * (1. - smoothstep(.55, 1., t));
        float twinkle = mix(.35 + .65 * step(.6, fract(seed * 7. + age * (2.5 + 4. * seed))), 1., big);
        vec3 lit = skyLight(vec3(0., 1., 0.)) * 2.2 + LAMP * lampPower * lampFree * 2.5 * beamAt(p);
        colour = lit * show * twinkle * mix(1.6, .012, big);
        if (born < 0. || born > life.y || (mirror > .5 && p.y < 0.) || p.y < -.2) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 colour;
      varying float soft;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float shape = mix(1. - smoothstep(.2, 1., r), pow(max(0., 1. - r), 2.), soft);
        gl_FragColor = vec4(colour * shape, 1.);
      }`,
  });
  const points = new THREE.Points(new THREE.BufferGeometry(), material);
  points.frustumCulled = false;
  points.renderOrder = 4;

  function build({ glitters, slabs, opened, focusAt, sps }) {
    const position = [], drift = [], life = [];
    const add = (x, y, z, vx, vy, vz, born, lasts, size, gravity) => {
      position.push(x, y, z);
      drift.push(vx, vy, vz);
      life.push(born, lasts, size, gravity);
    };
    for (const slab of slabs) {
      const rng = dice(Math.round(slab.x * 31 + slab.step));
      const front = slab.z + slab.d;
      const splash = slab.step + splashAfter(slab) / sps;
      const force = Math.sqrt(slab.w * slab.h / 150);
      // Crumbs off the top as it lets go.
      for (let i = 0; i < 60; i++) {
        add(slab.x + (rng() - 0.5) * slab.w, slab.y + slab.h * (0.3 + 0.7 * rng()), front + 0.5,
          (rng() - 0.5) * 3, -1 - 3 * rng(), 1 + 3 * rng(), slab.step + rng() * 0.5 / sps, 2 + 2 * rng(), 0.1 + 0.25 * rng(), 5);
      }
      // The splash: a fan of droplets, then mist that hangs.
      for (let i = 0; i < 300; i++) {
        const angle = rng() * tau, speed = (5 + 17 * rng() * rng()) * force;
        add(slab.x + (rng() - 0.5) * slab.w, 0.3, front + 2 + (rng() - 0.3) * slab.d,
          Math.cos(angle) * speed * 0.5, speed * (0.7 + 0.6 * rng()), Math.abs(Math.sin(angle)) * speed * 0.45 + 2,
          splash + rng() * 0.3 / sps, 2 + 2.5 * rng(), 0.14 + 0.5 * rng() * rng(), 9.8);
      }
      for (let i = 0; i < 40; i++) {
        add(slab.x + (rng() - 0.5) * slab.w * 1.6, 1 + 3 * rng(), front + 3 + rng() * slab.d,
          (rng() - 0.5) * 6, 2.5 + 5 * rng() * force, 1 + 3 * rng(),
          splash + rng() * 0.5 / sps, 4 + 4 * rng(), 7 + 9 * rng(), 0);
      }
    }
    const ticks = glitters.reduce((n, p) => n + p.line.events.length, 0);
    const each = Math.max(1, Math.min(7, Math.floor((BUDGET - position.length / 3) / Math.max(1, ticks))));
    for (const part of glitters) {
      part.line.events.forEach((e, i) => {
        if (e.reverse) return;
        const seed = part.track * 6151 + i * 17 + 3;
        const rng = dice(seed);
        const { x, y } = strike(seed, focusAt(e.start), part.across, 0.72, 0.22);
        const on = surfaceAt(x, y, e.start, slabs, opened);
        if (!on) return;
        const count = Math.max(1, Math.round(each * (0.4 + 0.6 * e.velocity)));
        for (let k = 0; k < count; k++) {
          add(x + (rng() - 0.5) * 2.4, y + (rng() - 0.5) * 2.4, on.z + 0.4,
            (rng() - 0.5) * 2.2, -0.4 - 1.6 * rng(), 0.9 + 2.2 * rng(),
            e.start + rng() * 0.12 / sps, 1.8 + 2 * rng(), 0.07 + 0.2 * rng() * rng(), 2.6);
        }
      });
    }
    points.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute("drift", new THREE.Float32BufferAttribute(drift, 3));
    geo.setAttribute("life", new THREE.Float32BufferAttribute(life, 4));
    points.geometry = geo;
    uniforms.sps.value = sps;
    return position.length / 3;
  }

  return {
    points,
    uniforms,
    build,
    dispose() {
      points.geometry.dispose();
      material.dispose();
    },
  };
}

/** Sea mist: long low sheets of it drifting between the camera and the wall. */
export function createMist(u) {
  const rng = dice(3301);
  const sheets = 22;
  const position = [], uv = [], seed = [], index = [];
  for (let i = 0; i < sheets; i++) {
    const out = 4 + 190 * (i / sheets) ** 1.6 + 6 * rng();
    const x = (rng() * 2 - 1) * 240, wide = 150 + 190 * rng(), tall = 9 + 16 * rng() + 0.05 * out;
    const z = Math.max(faceZ(x, 1), faceZ(x - 40, 1), faceZ(x + 40, 1)) + out;
    const first = position.length / 3;
    for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      position.push(x + a * wide, b * tall - 0.5, z);
      uv.push(a, b);
      seed.push(rng() * 7 + i, 0.6 + 0.8 * rng());
    }
    index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 2));
  geo.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: u,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec2 seed;
      varying vec3 wp;
      varying vec2 st, id;
      void main() {
        wp = position;
        st = uv;
        id = seed;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      varying vec3 wp;
      varying vec2 st, id;
      void main() {
        if (mirror > .5 && wp.y < 0.) discard;
        vec3 q = vec3(wp.x * .006 + clock * .006 * id.y, wp.y * .03, id.x * .37 + clock * .004);
        float cloud = texture(grain, q).r * .6 + texture(grain, q * 2.7 + .3).g * .3 + texture(grain, q * 7.1).b * .14;
        float body = smoothstep(.36, .7, cloud);
        float shape = (1. - st.x * st.x) * smoothstep(0., .12, st.y) * pow(clamp(1. - st.y, 0., 1.), 1.5);
        float range = length(wp - vec3(cameraPosition.x, abs(cameraPosition.y), cameraPosition.z));
        float alpha = body * shape * shape * .5 * haze * smoothstep(6., 45., range);
        // Mist is lit by the sky, and by the lamp where the beam cuts it.
        vec3 col = mist * 1.5 + aurora * .08 + LAMP * lampPower * lampFree * 3.2 * beamAt(wp);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const mesh = new THREE.Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** Diamond dust: ice crystals hanging in the air, catching the sky and the lamp. */
export function createCrystals(u) {
  const rng = dice(7717);
  const count = 3200, box = [220, 70, 220];
  const position = new Float32Array(count * 3);
  for (let i = 0; i < count * 3; i++) position[i] = rng() * box[i % 3];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(position, 3));
  const uniforms = { ...u, height: { value: 600 }, calm: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */`
      ${weather}
      uniform float height, calm;
      varying vec3 colour;
      void main() {
        float seed = fract(sin(dot(position.xz, vec2(12.9898, 78.233))) * 43758.5453);
        // The cloud of crystals travels with the camera and wraps round it.
        vec3 size = vec3(${box.map((b) => b.toFixed(1)).join(", ")});
        vec3 drift = vec3(.6 + .5 * seed, -.35 - .5 * seed, .3) * clock * (1. - .7 * calm);
        vec3 p = mod(position + drift - cameraPosition + .5 * size, size) - .5 * size + cameraPosition;
        p.y = mod(position.y + drift.y, size.y) + .3;
        vec4 view = viewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(height * (.035 + .05 * seed) / max(1., -view.z), 1.2, 3.5);
        float twinkle = pow(.5 + .5 * sin(clock * (1.5 + 3. * seed) + seed * 60.), 6.);
        float range = smoothstep(4., 14., -view.z) * smoothstep(110., 50., -view.z);
        colour = (skyLight(vec3(0., 1., 0.)) * (.25 + 2.2 * twinkle) + LAMP * lampPower * lampFree * 4. * beamAt(p)) * range;
        if (mirror > .5) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 colour;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(colour * (1. - smoothstep(.3, 1., r)), 1.);
      }`,
  });
  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  points.renderOrder = 4;
  return { points, uniforms };
}
