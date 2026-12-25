import * as THREE from "three";
import { dice, tau } from "./kit.js";

export const EMITTERS = 30;
const PER = 44; // sparks each emitter may have in the air
const DUSTS = 4;
const JETS = 8;

// Everything loose in the air of the hall. Nothing here keeps state from one
// frame to the next: a spark's position follows from how long ago its hammer
// landed, so a seek shows the right burst half-way through its flight.
export function createAir(scene, light) {
  const rng = dice(9127);
  const meshes = [];
  const share = { clock: light.clock, field: light.field, river: light.river };
  const pixels = { value: 720 };

  // Embers rise off the river and the moat all the time, more when it's loud.
  const lift = { value: 0 };
  {
    const count = 2600, at = [], seed = [];
    for (let i = 0; i < count; i++) {
      const pick = rng();
      if (pick < 0.3) {
        const a = rng() * tau, r = 10 + 2.6 * rng();
        at.push(r * Math.sin(a), 0, r * Math.cos(a));
      } else if (pick < 0.6) at.push((rng() - 0.5) * 7, 0, -32 + 104 * rng());
      else if (pick < 0.72) at.push((rng() - 0.5) * 30, 0, -44 + 10 * rng());
      else at.push((rng() - 0.5) * 76, 0, -40 + 100 * rng());
      seed.push(rng(), rng(), rng());
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
    geometry.setAttribute("seed", new THREE.Float32BufferAttribute(seed, 3));
    const material = new THREE.ShaderMaterial({
      uniforms: { ...share, lift, pixels },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec3 seed;
        uniform float clock, lift, pixels;
        uniform vec4 river;
        varying vec3 glow;
        void main() {
          float life = 9. + 14. * seed.x;
          float age = fract(clock / life + seed.y);
          float top = 6. + 30. * seed.z * seed.z;
          vec3 p = position;
          p.y = age * top;
          p.x += 1.6 * sin(clock * (.3 + seed.x) + seed.y * 40. + p.y * .21) * age + 2.4 * age * (seed.z - .5);
          p.z += 1.4 * cos(clock * (.25 + seed.z) + seed.x * 33. + p.y * .17) * age;
          vec4 mv = viewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          float flicker = .55 + .45 * sin(clock * (5. + 9. * seed.y) + seed.x * 90.);
          float heat = (1. - age) * (1. - age);
          gl_PointSize = max(1.2, pixels * (.035 + .06 * seed.z) * (.4 + heat) / -mv.z);
          // Show a few at rest and the whole swarm when the band is flat out.
          float shown = step(seed.y, .25 + .75 * lift);
          glow = mix(vec3(1.6, .28, .03), vec3(2.6, 1.3, .4), heat) * heat * flicker * shown * smoothstep(0., .03, age)
            * (.5 + 1.4 * lift + .6 * river.x);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 glow;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(glow * (1. - smoothstep(.2, 1., r)), 1.);
        }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    meshes.push(points);
  }

  // Sparks: streaks drawn from where each one was a moment ago to where it is.
  const sparkNow = { value: Array.from({ length: EMITTERS }, () => new THREE.Vector4(99, 99, 0, 0)) };
  const sparkAt = { value: Array.from({ length: EMITTERS }, () => new THREE.Vector3()) };
  const sparkAim = { value: Array.from({ length: EMITTERS }, () => new THREE.Vector4(0, 1, 0, 1)) };
  const sparkKind = { value: Array.from({ length: EMITTERS }, () => new THREE.Vector4(8, 1, 0, 0)) };
  const sparkHue = { value: Array.from({ length: EMITTERS }, () => new THREE.Vector3(1, 0.6, 0.3)) };
  {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry().copy(quad);
    quad.dispose();
    const total = EMITTERS * PER;
    const seed = new Float32Array(total * 4), who = new Float32Array(total);
    for (let i = 0; i < total; i++) {
      seed.set([rng(), rng(), rng(), rng()], i * 4);
      who[i] = Math.floor(i / PER) + (i % 2) * 0.5; // half answer to the last blow, half to the one before
    }
    geometry.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4));
    geometry.setAttribute("who", new THREE.InstancedBufferAttribute(who, 1));
    geometry.instanceCount = total; // copy() from a plain geometry leaves this unset
    const material = new THREE.ShaderMaterial({
      uniforms: { now: sparkNow, origin: sparkAt, aim: sparkAim, kind: sparkKind, hue: sparkHue, pixels, aspect: { value: 4 / 3 } },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        #define EMITTERS ${EMITTERS}
        attribute vec4 seed;
        attribute float who;
        uniform vec4 now[EMITTERS], aim[EMITTERS], kind[EMITTERS];
        uniform vec3 origin[EMITTERS], hue[EMITTERS];
        uniform float pixels, aspect;
        varying vec3 glow;
        varying float across;

        vec3 flight(vec3 from, vec3 dir, float speed, float t, float ground) {
          vec3 p = from + dir * speed * (1. - exp(-1.5 * t)) / 1.5 - vec3(0., 4.2 * t * t, 0.);
          // Skip once off the floor.
          p.y = ground + abs(p.y - ground) * (p.y < ground ? .3 : 1.);
          return p;
        }

        void main() {
          int e = int(who);
          float late = fract(who) * 2.;
          float age = mix(now[e].x, now[e].y, late);
          float power = mix(now[e].z, now[e].w, late);
          float life = kind[e].y * (.35 + .65 * seed.x);
          // Only some of an emitter's sparks fly on a soft blow.
          float flying = step(seed.w, .3 + .7 * power) * step(age, life) * step(0., age) * step(.001, power);
          vec3 wild = normalize(fract(seed.yzw * (7. + floor(kind[e].w) * 1.37) + kind[e].w * .173) * 2. - 1.);
          vec3 dir = normalize(aim[e].xyz + aim[e].w * wild);
          float speed = kind[e].x * (.25 + .95 * seed.x * seed.x + .3 * seed.z) * (.6 + .5 * power);
          float ground = kind[e].z;
          vec4 head = projectionMatrix * viewMatrix * vec4(flight(origin[e], dir, speed, age, ground), 1.);
          vec4 tail = projectionMatrix * viewMatrix * vec4(flight(origin[e], dir, speed, max(0., age - .055), ground), 1.);
          vec2 a = head.xy / head.w, b = tail.xy / tail.w;
          vec2 along = b - a;
          vec2 across2 = normalize(vec2(-along.y, along.x * aspect) + 1e-6);
          vec2 side = across2 / vec2(aspect, 1.);
          float width = max(1.1, pixels * .04 / max(.5, head.w)) / pixels;
          vec2 at = mix(a, b, position.x + .5) + side * position.y * width * 2.;
          across = position.y * 2.;
          float cool = 1. - age / life;
          glow = hue[e] * mix(vec3(1.4, .25, .03), vec3(3.2, 2.2, 1.2), cool * cool) * cool * (.6 + power) * 1.6;
          gl_Position = flying > .5 && head.w > .1 && tail.w > .1 ? vec4(at * head.w, head.z, head.w) : vec4(2., 2., 2., 1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 glow;
        varying float across;
        void main() {
          gl_FragColor = vec4(glow * (1. - across * across), 1.);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    meshes.push(mesh);
  }
  const sparkMaterial = meshes.at(-1).material;

  // Dust and grit shaken from the roof over each drop-hammer.
  const dustAt = { value: Array.from({ length: DUSTS }, () => new THREE.Vector3(0, -99, 0)) };
  const dustNow = { value: Array.from({ length: DUSTS }, () => new THREE.Vector2(99, 0)) };
  {
    const count = DUSTS * 190, seed = [], who = [];
    for (let i = 0; i < count; i++) {
      seed.push(rng(), rng(), rng());
      who.push(Math.floor(i / 190));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(seed, 3));
    geometry.setAttribute("who", new THREE.Float32BufferAttribute(who, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: { ...share, origin: dustAt, now: dustNow, pixels, daylight: light.daylight },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float who;
        uniform vec3 origin[${DUSTS}];
        uniform vec2 now[${DUSTS}];
        uniform vec4 river;
        uniform float pixels, clock;
        varying vec3 glow;
        void main() {
          int e = int(who);
          vec3 seed = position;
          float age = now[e].x - .25 * seed.z; // loosened over a quarter second
          float a = seed.x * 6.2832, r = 6.5 * sqrt(seed.y);
          vec3 p = origin[e] + vec3(r * cos(a), -2. * seed.z, r * sin(a));
          // Fine dust drifts; grit drops straight through it.
          float heavy = step(.72, seed.y);
          float fall = mix(3.2, 9., heavy) * (age - (1. - exp(-1.4 * age)) / 1.4);
          p.y -= fall;
          p.x += .5 * sin(age * 1.3 + seed.x * 30.) * (1. - heavy);
          vec4 mv = viewMatrix * vec4(p, 1.);
          gl_Position = projectionMatrix * mv;
          float life = mix(5.5, 3., heavy);
          float show = smoothstep(0., .25, age) * (1. - smoothstep(life * .5, life, age)) * step(0., age) * step(0., p.y);
          gl_PointSize = max(1., pixels * mix(.09, .035, heavy) * (.6 + seed.z) / -mv.z);
          vec3 lit = vec3(.55, .3, .16) * (.5 + river.x) * (1. - smoothstep(4., 26., p.y)) + vec3(.2, .23, .3) * smoothstep(12., 34., p.y);
          glow = lit * show * now[e].y * mix(.1, .28, heavy);
        }`,
      fragmentShader: /* glsl */`
        varying vec3 glow;
        void main() {
          float r = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(glow * (1. - smoothstep(.1, 1., r)), 1.);
        }`,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    meshes.push(points);
  }

  // Smoke under the roof, a red glow over the metal, and the steam jets.
  const jetAt = { value: Array.from({ length: JETS }, () => new THREE.Vector3(0, -99, 0)) };
  const jetNow = { value: Array.from({ length: JETS }, () => new THREE.Vector4(99, 99, 0, 0)) };
  {
    const quad = new THREE.PlaneGeometry(1, 1);
    const geometry = new THREE.InstancedBufferGeometry().copy(quad);
    quad.dispose();
    const home = [], kind = [];
    // Kind: (emitter or -1 for drifting smoke and -2 for glow, size, seed, half)
    for (let i = 0; i < 34; i++) {
      home.push((rng() - 0.5) * 70, 27 + 12 * rng(), -40 + 96 * rng());
      kind.push(-1, 13 + 12 * rng(), rng(), 0);
    }
    for (let i = 0; i < 40; i++) {
      const ring = i < 14, a = rng() * tau;
      home.push(ring ? 11.2 * Math.sin(a) : (rng() - 0.5) * (i % 5 ? 3 : 26), 1.2 + 2.5 * rng(), ring ? 11.2 * Math.cos(a) : i % 5 ? -30 + 100 * rng() : -42 + 7 * rng());
      kind.push(-2, 7 + 6 * rng(), rng(), 0);
    }
    for (let e = 0; e < JETS; e++) {
      for (let i = 0; i < 8; i++) {
        home.push(0, 0, 0);
        kind.push(e, 1, rng(), i % 2);
      }
    }
    geometry.setAttribute("home", new THREE.InstancedBufferAttribute(new Float32Array(home), 3));
    geometry.setAttribute("kind", new THREE.InstancedBufferAttribute(new Float32Array(kind), 4));
    geometry.instanceCount = kind.length / 4;
    const material = new THREE.ShaderMaterial({
      uniforms: { ...share, origin: jetAt, now: jetNow, daylight: light.daylight, glare: light.glare },
      transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        attribute vec3 home;
        attribute vec4 kind;
        uniform vec3 origin[${JETS}];
        uniform vec4 now[${JETS}];
        uniform vec4 river;
        uniform float clock, daylight, glare;
        varying vec2 st;
        varying vec4 tone; // colour and how much of what is behind it shows through
        varying float churn;
        void main() {
          st = uv;
          churn = kind.z;
          vec3 p = home;
          float size = kind.y, cover = 0.;
          vec3 colour = vec3(0.);
          if (kind.x > -.5) {
            // A burst of steam: fast out of the nozzle, then it hangs and thins.
            int e = int(kind.x);
            float age = mix(now[e].x, now[e].y, kind.w) - .05 * kind.z;
            float power = mix(now[e].z, now[e].w, kind.w);
            float rise = 5.5 * (1. - exp(-2.4 * age)) + .6 * age;
            p = origin[e] + vec3((kind.z - .5) * 1.6 * age, rise * (.6 + .8 * kind.z), (fract(kind.z * 7.) - .5) * 1.6 * age);
            size = .7 + 3.8 * (1. - exp(-1.8 * age));
            cover = .5 * power * step(0., age) * smoothstep(0., .06, age) * exp(-age * 1.9);
            colour = vec3(.5, .4, .34) * (.45 + river.x) + vec3(.12, .14, .18) * daylight;
          } else if (kind.x > -1.5) {
            p.x += 5. * sin(clock * .021 + kind.z * 40.);
            p.z += mod(clock * (.35 + .4 * kind.z), 20.) - 10.;
            cover = .2 * (1. - abs(mod(clock * (.35 + .4 * kind.z), 20.) - 10.) / 10.);
            colour = vec3(.055, .03, .02) * (.6 + 1.3 * river.x) + vec3(.012, .015, .02) * daylight + vec3(.3, .2, .12) * glare;
          } else {
            p.y += .7 * sin(clock * .2 + kind.z * 30.);
            colour = vec3(.5, .13, .02) * (.02 + .09 * river.x + .04 * river.z);
          }
          vec4 mv = viewMatrix * vec4(p, 1.);
          // A puff the lens is inside would fill the frame: let it thin out.
          float close = smoothstep(.6 * size, 1.6 * size, -mv.z);
          colour *= close;
          cover *= close;
          mv.xy += position.xy * size;
          tone = vec4(colour, cover);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        varying vec2 st;
        varying vec4 tone;
        varying float churn;
        uniform highp sampler3D field;
        uniform float clock;
        void main() {
          vec2 p = st * 2. - 1.;
          float billow = texture(field, vec3(st * .55 + churn * 9., clock * .03 + churn)).r
            + .5 * texture(field, vec3(st * 1.3 - churn * 5., clock * .05)).g;
          float puff = 1. - smoothstep(.15, 1., length(p) + .5 * (billow - .7));
          // Smoke hides what is behind it; the glow over the metal only adds.
          gl_FragColor = vec4(tone.rgb * puff * (tone.a > 0. ? tone.a : 1.), tone.a * puff);
        }`,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    meshes.push(mesh);
  }

  // Shafts of daylight from the holes in the roof.
  {
    const dir = light.shaftDir.value;
    const material = new THREE.ShaderMaterial({
      uniforms: { ...share, daylight: light.daylight },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        varying vec3 local, world, facing;
        varying float along;
        void main() {
          local = position;
          along = uv.y; // 0 at the floor, 1 at the roof
          vec4 at = modelMatrix * vec4(position, 1.);
          world = at.xyz;
          facing = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * at;
        }`,
      fragmentShader: /* glsl */`
        varying vec3 local, world, facing;
        varying float along;
        uniform highp sampler3D field;
        uniform float clock, daylight, power;
        void main() {
          vec3 V = normalize(cameraPosition - world);
          float thick = pow(abs(dot(normalize(facing), V)), 3.);
          float a = atan(local.x, local.z);
          float rays = texture(field, vec3(a * .9, clock * .012, .3)).r * .7 + texture(field, vec3(a * 2.7, .5, clock * .02)).g * .5;
          float motes = texture(field, vec3(world.xz * .12, world.y * .05 - clock * .03)).b;
          float reach = smoothstep(0., .22, along) * (.35 + .65 * along) * (1. - smoothstep(.93, 1., along));
          vec3 col = vec3(.6, .74, 1.) * .055 * power * thick * (.35 + rays) * (.55 + .9 * motes) * reach * daylight;
          gl_FragColor = vec4(col, 1.);
        }`,
    });
    material.uniforms.power = { value: 1 };
    light.shafts.value.forEach(({ x, y: z, z: radius, w: power }) => {
      const length = 50 / -dir.y;
      const cone = new THREE.CylinderGeometry(radius * 0.45, radius * 1.15, length, 28, 1, true);
      const own = material.clone();
      own.uniforms = { ...material.uniforms, power: { value: power } };
      const beam = new THREE.Mesh(cone, own);
      beam.position.set(x, 0, z).addScaledVector(dir, -length / 2);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      beam.scale.setScalar(1);
      beam.renderOrder = 1;
      beam.frustumCulled = false;
      meshes.push(beam);
    });
  }
  scene.add(...meshes);

  return {
    /** Tell the sparks where to come from: [{ at, aim, spread, speed, life, hue, ground }]. */
    emitters(list) {
      for (let i = 0; i < EMITTERS; i++) {
        const e = list[i];
        sparkNow.value[i].set(99, 99, 0, 0);
        if (!e) continue;
        sparkAt.value[i].copy(e.at);
        sparkAim.value[i].set(e.aim.x, e.aim.y, e.aim.z, e.spread);
        sparkKind.value[i].set(e.speed, e.life, e.ground ?? 0, 0);
        sparkHue.value[i].set(...(e.hue ?? [1, 0.7, 0.4]));
      }
    },
    /** A burst from emitter i: seconds since its last two blows, how hard, and which blow it was. */
    spark(i, since, prior, power, count, at) {
      if (i >= EMITTERS) return;
      const odd = count % 2 === 1;
      sparkNow.value[i].set(odd ? prior : since, odd ? since : prior, power, power);
      sparkKind.value[i].w = count;
      if (at) sparkAt.value[i].copy(at);
    },
    dust(i, at, since, power) {
      if (i >= DUSTS) return;
      dustAt.value[i].set(at.x, 37, at.z);
      dustNow.value[i].set(since, power);
    },
    steam(i, at, since, prior, power, count) {
      if (i >= JETS) return;
      const odd = count % 2 === 1;
      jetAt.value[i].copy(at);
      jetNow.value[i].set(odd ? prior : since, odd ? since : prior, power, power);
    },
    quiet() {
      for (const now of dustNow.value) now.set(99, 0);
      for (const now of jetNow.value) now.set(99, 99, 0, 0);
      for (const now of sparkNow.value) now.set(99, 99, 0, 0);
    },
    update({ energy, height, aspect }) {
      lift.value = energy;
      pixels.value = height;
      sparkMaterial.uniforms.aspect.value = aspect;
    },
    dispose() {
      for (const mesh of meshes) {
        scene.remove(mesh);
        mesh.geometry.dispose();
      }
      new Set(meshes.map((mesh) => mesh.material)).forEach((material) => material.dispose());
    },
  };
}
