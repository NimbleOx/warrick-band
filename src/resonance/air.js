import * as THREE from "three";
import { PLATE, ROOF, STEP, STONES, WALL, dice, tau } from "./hall.js";
import { relief } from "./floor.js";

const f = (x) => x.toFixed(3);

// Is this point in the sun? (One tap: these are specks.)
const sunlit = /* glsl */`
  uniform sampler2D shadowMap;
  uniform mat4 shadowMatrix;
  float sunAt(vec3 p) {
    vec3 c = (shadowMatrix * vec4(p, 1.)).xyz * .5 + .5;
    if (c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1. || c.z > 1.) return 1.;
    return step(c.z - .0015, texture2D(shadowMap, c.xy).r);
  }`;

const speck = /* glsl */`
  varying vec4 tint;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    gl_FragColor = vec4(tint.rgb, tint.a * (1. - smoothstep(SOFT, 1., r)));
  }`;

function cloud(count, fill, vertexShader, uniforms, { soft = 0.1, additive = true } = {}) {
  const position = new Float32Array(count * 3), seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) fill(i, position, seed);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("seed", new THREE.BufferAttribute(seed, 4));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader: speck, defines: { SOFT: soft.toFixed(2) },
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  }));
  points.frustumCulled = false;
  return points;
}

/**
 * Everything loose in the hall: motes turning in the shafts, grains leaping
 * off the ridges when the kick lands, the ring of dust a snare throws, and
 * what each note shakes off its monolith. All of it is drawn from the age
 * of the strike that raised it, so nothing has to be remembered.
 */
export function createAir(world, plate) {
  const rng = dice(1618);
  const own = {
    ...world,
    tall: { value: 600 },
    // The floor's own uniforms: the grains ride the same surface.
    sand: plate.sand, jolt: plate.jolt, tremor: plate.tremor, wave: plate.wave,
    kicks: { value: new THREE.Vector4(99, 0, 99, 0) },
    snares: { value: new THREE.Vector4(99, 0, 99, 0) },
    ticks: { value: new THREE.Vector4(99, 0, 99, 0) },
    struck: { value: Array.from({ length: STONES }, () => new THREE.Vector4(99, 0, 99, 0)) },
  };

  const motes = cloud(7000, (i, p, s) => {
    const r = Math.sqrt(rng()) * (WALL - 1), a = rng() * tau;
    p.set([Math.sin(a) * r, rng() * ROOF, Math.cos(a) * r], i * 3);
    s.set([rng(), rng(), rng(), rng()], i * 4);
  }, /* glsl */`
    ${sunlit}
    attribute vec4 seed;
    uniform vec3 sunColor, skyColor;
    uniform float clock, tall, flood;
    varying vec4 tint;
    void main() {
      vec3 p = position;
      p.y = mod(p.y + clock * (.03 + .09 * seed.w) * (seed.x > .35 ? 1. : -1.), ${f(ROOF)});
      p.xz += .7 * vec2(sin(clock * .13 + seed.y * 40.), cos(clock * .11 + seed.z * 40.));
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      float close = 1. - smoothstep(1.5, 7., -mv.z);
      gl_PointSize = max(1.2, tall * (.0045 + .02 * close) * (.5 + seed.w) / max(.6, -mv.z));
      float twinkle = .6 + .4 * sin(clock * (1. + 3. * seed.x) + seed.y * 60.);
      vec3 c = sunColor * sunAt(p) * .16 + skyColor * (.004 + .02 * flood);
      tint = vec4(c * twinkle * (.25 + .75 * seed.w * seed.w), 1. - .85 * close);
    }`, own, { soft: 0.1 });

  // Grains sit on the sand and show only while they are in the air.
  const grains = cloud(30000, (i, p, s) => {
    const r = Math.sqrt(rng()) * (PLATE - 0.1), a = rng() * tau;
    p.set([Math.sin(a) * r, 0, Math.cos(a) * r], i * 3);
    s.set([rng(), rng(), rng(), rng()], i * 4);
  }, /* glsl */`
    ${sunlit}
    ${relief}
    attribute vec4 seed;
    uniform vec3 sunColor, skyColor, bounceColor;
    uniform vec4 kicks, ticks;
    uniform float tall, flood, clock;
    varying vec4 tint;
    float hop(float age, float speed) {
      float t = age * speed;
      return max(0., 4. * t * (1. - t));
    }
    void main() {
      vec3 p = position;
      float depth = depthAt(p.xz);
      float quick = 2.1 + 2.2 * seed.x;
      // Every grain answers the kick; one in three shivers with the hats.
      float leap = max(kicks.y * hop(kicks.x, quick), kicks.w * hop(kicks.z, quick));
      float shiver = step(.66, seed.y) * max(ticks.y * hop(ticks.x, quick * 3.), ticks.w * hop(ticks.z, quick * 3.));
      float up = leap * (.1 + .42 * seed.w * seed.w) + shiver * .06;
      vec2 fling = (seed.yz - .5) * .5 * leap;
      p.xz += fling;
      p.y = surface(position.xz) + .012 + up;
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = max(1.6, tall * .012 * (.6 + seed.w) / max(.6, -mv.z));
      vec3 c = vec3(.9, .74, .52) * (sunColor * sunAt(p) * .7 + skyColor * (.05 + .3 * flood) + bounceColor * flood);
      tint = vec4(c, smoothstep(.1, .7, depth) * smoothstep(0., .1, leap + shiver));
    }`, own, { soft: 0.45, additive: false });

  // The snare's ring: odd and even puffs follow the last strike and the one
  // before it, so a fast roll never wipes the dust already in the air.
  const ring = cloud(3600, (i, p, s) => {
    p.set([rng() * tau, rng(), rng()], i * 3);
    s.set([rng(), rng(), rng(), i % 2], i * 4);
  }, /* glsl */`
    ${sunlit}
    attribute vec4 seed;
    uniform vec3 sunColor, skyColor, bounceColor;
    uniform vec4 snares;
    uniform float tall, flood;
    varying vec4 tint;
    void main() {
      float age = seed.w < .5 ? snares.x : snares.z;
      float force = seed.w < .5 ? snares.y : snares.w;
      float out_ = 1. - exp(-age * (2. + .8 * position.y));
      float r = .5 + ${f(PLATE - 0.8)} * out_ * (.9 + .2 * position.z);
      float a = position.x + .25 * age * (seed.x - .5);
      float y = .08 + (.2 + 1.3 * seed.y * seed.y) * force * (1. - exp(-age * 2.6)) - .12 * age * age;
      vec3 p = vec3(sin(a) * r, max(.03, y), cos(a) * r);
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = max(1.5, tall * (.03 + .12 * age) * (.5 + seed.z) / max(.8, -mv.z));
      float fade = force * smoothstep(0., .05, age) * exp(-age * 1.9);
      vec3 c = vec3(.9, .75, .55) * (sunColor * sunAt(p) * .5 + skyColor * (.04 + .12 * flood) + bounceColor * flood * .6);
      tint = vec4(c * fade * .11, 1.);
    }`, own, { soft: 0. });

  // Dust off the monoliths. Rebuilt with each cast.
  let shed = null;
  const shedShader = /* glsl */`
    ${sunlit}
    attribute vec4 seed;
    uniform vec3 sunColor, skyColor, bounceColor;
    uniform vec3 lampColors[${STONES}];
    uniform vec4 stones[${STONES}];
    uniform vec4 struck[${STONES}];
    uniform float tall, flood;
    varying vec4 tint;
    void main() {
      int id = int(seed.x + .5);
      vec4 hit = struck[id];
      float age = seed.w < .5 ? hit.x : hit.z;
      float force = seed.w < .5 ? hit.y : hit.w;
      vec3 p = position;
      p.y += stones[id].x;
      // It leaves the face it was on, hangs, then sifts down.
      vec2 away = normalize(seed.yz - .5 + 1e-3);
      p.xz += away * (.25 + .5 * seed.y) * (1. - exp(-age * 1.5));
      p.y -= (.5 + .9 * seed.z) * age * age * .5 + .12 * age;
      p.y = max(p.y, ${f(STEP + 0.04)});
      vec4 mv = viewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = max(1.5, tall * (.014 + .05 * age) * (.5 + seed.y) / max(.8, -mv.z));
      float fade = force * smoothstep(0., .04, age) * exp(-age * 1.5);
      vec3 c = vec3(.9, .75, .55) * (sunColor * sunAt(p) * .5 + skyColor * (.05 + .1 * flood) + bounceColor * flood * .5)
        + lampColors[id] * .5 * exp(-age * 5.);
      tint = vec4(c * fade * .2, 1.);
    }`;

  const group = new THREE.Group();
  group.add(motes, grains, ring);

  return {
    group,
    uniforms: own,
    /** Give each monolith its dust: `standing` is stones.standing. */
    cast(standing) {
      if (shed) {
        group.remove(shed);
        shed.geometry.dispose();
        shed.material.dispose();
        shed = null;
      }
      if (!standing.length) return;
      const each = 70;
      shed = cloud(standing.length * each, (i, p, s) => {
        const id = Math.floor(i / each);
        const { foot, high, size, angle } = standing[id];
        const across = (rng() - 0.5) * 2 * size, deep = (rng() - 0.5) * 0.9 * size;
        p.set([
          foot.x + Math.cos(angle) * across + Math.sin(angle) * deep,
          foot.y + high * (0.15 + 0.85 * rng()),
          foot.z - Math.sin(angle) * across + Math.cos(angle) * deep,
        ], i * 3);
        s.set([id, rng(), rng(), i % 2], i * 4);
      }, shedShader, own, { soft: 0 });
      group.add(shed);
    },
    dispose() {
      for (const points of group.children) {
        points.geometry.dispose();
        points.material.dispose();
      }
    },
  };
}
