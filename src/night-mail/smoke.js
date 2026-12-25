import * as THREE from "three";
import { AIR } from "./air.js";
import { CHIMNEY, COCKS, WHISTLE, VALVES } from "./locomotive.js";
import { AXLES } from "./gear.js";

// Smoke, steam and sparks. Nothing here is simulated: where a puff is now
// follows from when it left the engine, and how strong it is from what the
// drums were doing at that moment. A seek fills the whole trail at once.
const LIFE = 26; // seconds a puff of exhaust stays in the air
const ROWS = 16, SPAN = 256;
const ROW = { kick: 0, sway: 1, energy: 2, pads: 3, jets: 4, sparks: 13 };

// Steam: where it leaves the engine, which way, how hard and how it spreads.
// [x, y, a], [direction], speed, spread, life, size, growth, darkness
const JETS = [
  [[COCKS[0] + 0.1, COCKS[1], COCKS[2]], [0.9, -0.05, 0.5], 12, 0.26, 1.1, 0.22, 2.5, 0],
  [[-COCKS[0] - 0.1, COCKS[1], COCKS[2]], [-0.9, -0.05, 0.5], 12, 0.26, 1.1, 0.22, 2.5, 0],
  [[1.36, 0.95, -5.5], [1, -0.45, -0.15], 7, 0.3, 0.9, 0.16, 1.9, 0],
  [[-1.36, 0.95, -5.5], [-1, -0.45, -0.15], 7, 0.3, 0.9, 0.16, 1.9, 0],
  [[WHISTLE[0], WHISTLE[1] + 0.1, WHISTLE[2]], [0, 1, -0.12], 13, 0.1, 1.3, 0.12, 1.7, 0],
  [[VALVES[0], VALVES[1] + 0.1, VALVES[2]], [0, 1, 0.02], 17, 0.08, 1.5, 0.16, 2, 0],
  [[1.02, 0.22, AXLES[1]], [0.5, 0.3, -0.8], 4.5, 0.6, 1, 0.3, 2.6, 0.7],
  [[-1.02, 0.22, AXLES[1]], [-0.5, 0.3, -0.8], 4.5, 0.6, 1, 0.3, 2.6, 0.7],
  [[0, 0.7, 4.7], [0, 0.2, -1], 1.5, 1.2, 1.6, 0.4, 1.4, 0],
];
// Which jets each drum sets off, in the order its tracks appear.
const TURNS = { blast: [0, 1, 2, 3], whistle: [4, 5], exhaust: [null, 6, 7] };
// Sparks: [x, y, a], [velocity], spread, gravity, life
const SPARKS = [
  ...AXLES.map((a) => [[0.76, 0.03, a - 0.2], [1.6, 2.2, -7], 2.6, 9.8, 0.55]),
  ...AXLES.map((a) => [[-0.76, 0.03, a - 0.2], [-1.6, 2.2, -7], 2.6, 9.8, 0.55]),
  [[CHIMNEY[0], CHIMNEY[1], CHIMNEY[2]], [0, 7, -2], 1.6, 1.5, 1.5],
];

const quad = () => {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 2, 3, 0]);
  return g;
};

const PAST = /* glsl */`
  uniform sampler2D history;
  uniform float going, speed, pace;
  uniform vec3 forward;
  float past(float row, float age) {
    return texture2D(history, vec2(sqrt(clamp(age / ${LIFE.toFixed(1)}, 0., 1.)), (row + .5) / ${ROWS.toFixed(1)})).r;
  }
  vec4 rand4(float n) {
    return fract(sin(vec4(n, n + 17.13, n + 41.7, n + 73.9) * vec4(12.9898, 78.233, 39.346, 26.651)) * 43758.5453);
  }`;

// How a puff of vapour is drawn: a ragged ball lit by the moon, the fire
// beneath it and the windows it drifts over.
const VAPOUR = /* glsl */`
  varying vec2 corner;
  varying vec3 world, tone, warm;
  varying vec4 puff; // opacity, seed, age, darkness
  void main() {
    float r = length(corner);
    vec4 n = soft(corner * 2.1 + puff.y * vec2(31., 77.));
    vec4 fine = soft(corner * 6. + puff.y * vec2(93., 17.));
    float shape = smoothstep(1., .15, r + (n.r - .5) * .8 + (fine.g - .5) * .4);
    float alpha = puff.x * shape * (.7 + .6 * n.b);
    if (alpha < .003) discard;
    vec3 v = normalize(cameraPosition - world);
    // A normal as if the puff were a lumpy sphere, in the camera's frame.
    vec3 right = normalize(cross(vec3(0., 1., 0.), v)), top = cross(v, right);
    vec2 bump = corner + (n.rg - .5) * .9;
    vec3 normal = normalize(right * bump.x + top * bump.y + v * sqrt(max(.05, 1. - r * r)));
    float open = openSky(world);
    float moonlit = max(0., dot(normal, moonDir)) * .8 + .2;
    // Looking towards the moon, thin edges shine through.
    float through = pow(max(0., dot(-v, moonDir)), 5.) * (1. - shape * .75) * 2.4;
    vec3 col = tone * (skyLight * 2.2 + moonLight * (moonlit + through)) * open;
    col += tone * warm * (.35 + .65 * max(0., -normal.y + .25));
    col += tone * (trainGlow(world, normal) * .9 + lampGlow(world, normal));
    // Pads and voices colour the trail from within.
    col += (pads[0] + pads[1] + pads[2]) * (.5 + .5 * shape) * smoothstep(.3, 3., puff.z);
    gl_FragColor = vec4(airFog(col, world) * alpha, alpha);
  }`;

export function createSmoke(air) {
  const group = new THREE.Group();
  const data = new Float32Array(ROWS * SPAN);
  const history = new THREE.DataTexture(data, SPAN, ROWS, THREE.RedFormat, THREE.FloatType);
  history.magFilter = history.minFilter = THREE.LinearFilter;
  history.wrapS = history.wrapT = THREE.ClampToEdgeWrapping;
  const shared = {
    ...air.uniforms, history: { value: history }, going: { value: 0 }, speed: { value: 12 }, pace: { value: 8 },
    forward: { value: new THREE.Vector3(0, 0, -1) }, stack: { value: new THREE.Vector3() },
  };
  const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

  // The exhaust: one instance per puff, always in order of age.
  const PUFFS = 440;
  const plumeGeometry = quad();
  plumeGeometry.setAttribute("rank", new THREE.InstancedBufferAttribute(Float32Array.from({ length: PUFFS }, (_, i) => i), 1));
  const plume = new THREE.Mesh(plumeGeometry, new THREE.ShaderMaterial({
    ...blend,
    uniforms: { ...shared, flip: { value: 0 }, calm: { value: 0 } },
    vertexShader: /* glsl */`
      ${AIR}
      ${PAST}
      attribute float rank;
      uniform vec3 stack;
      uniform float flip, calm;
      varying vec2 corner;
      varying vec3 world, tone, warm;
      varying vec4 puff;
      void main() {
        const float count = ${PUFFS.toFixed(1)};
        float k = mix(rank, count - 1. - rank, flip);
        float beat = clock * count / ${LIFE.toFixed(1)};
        float age = (k + fract(beat)) * ${LIFE.toFixed(1)} / count;
        vec4 h = rand4(floor(beat) - k);
        float kick = past(0., age), sway = past(1., age), busy = past(2., age);
        // Four beats of exhaust to a turn of the wheels, on the sixteenths.
        float phase = fract(pace - age * speed / 1.5708);
        float chuff = mix(.75, .22 + .78 * exp(-phase * 3.2), going);

        // Where the chimney was when this puff left it.
        float back = speed * going * age;
        float z = stack.z + back * inversesqrt(1. + pow(trackSlope(-stack.z), 2.));
        vec3 p = vec3(mix(stack.x, trackX(-z), smoothstep(0., 12., back)), stack.y, z);
        float blast = (4.6 + 3.2 * kick + 1.2 * h.y) * (1. - exp(-age / .5));
        p.y += blast * .5 + (.5 + .3 * h.z) * age;
        // Mid basses whip the column from side to side as it leaves.
        float lash = sway * (1. - exp(-age / 1.3)) * (1. - calm);
        float swing = sin((pace - age * speed / 1.5708) * .7854 + 1.3 * sin(pace * .05));
        p.x += lash * swing * 6.5 + (.5 + .3 * h.x) * age * .35;
        p.y += lash * 2.2 * abs(swing);
        p += (h.xyz - .5) * (.5 + .26 * age) * vec3(1., .5, 1.);
        p.x += sin(age * .7 + h.w * 6.3) * (.2 + .08 * age);
        // Under a tunnel roof the smoke flattens and rolls along the crown.
        float roofed = covered(-p.z, 4.);
        p.y = mix(p.y, min(p.y, 6.3 - 1.4 * h.y), roofed);
        p.x = mix(p.x, trackX(-p.z) + (h.x - .5) * 6.4, roofed * smoothstep(1., 5., age));

        float size = (.42 + 1.2 * sqrt(age) + .06 * age) * (.75 + .5 * h.w) * (1. + .35 * kick);
        size = mix(size, min(size, 2.6), roofed);
        float thin = 1. / (1. + .55 * age);
        float alpha = (.25 + .75 * busy) * chuff * (.55 + .65 * kick) * (.2 + .8 * thin) * .62;
        alpha *= smoothstep(0., .05, age) * (1. - smoothstep(.7, 1., age / ${LIFE.toFixed(1)}));
        puff = vec4(min(alpha, .8), h.x + h.y, age, 0.);
        // Sooty at the chimney, paler as the steam cools into cloud.
        tone = mix(vec3(.2, .19, .19), vec3(.74, .77, .82), smoothstep(.1, 5., age));
        warm = fireGlow(p, vec3(0., -1., 0.)) * 5. + vec3(1., .4, .1) * (.5 + 2.5 * kick) * exp(-age * 5.) * going;
        corner = position.xy;
        float spin = h.z * 6.283 + age * (h.x - .5) * .5;
        vec2 turned = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * position.xy;
        world = p;
        vec4 mv = viewMatrix * vec4(p, 1.);
        mv.xy += turned * size;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${VAPOUR}`,
  }));
  plumeGeometry.instanceCount = PUFFS;
  plume.frustumCulled = false;
  plume.renderOrder = 5;

  // Steam from the cocks, the whistle and the safety valves.
  const EACH = 34;
  const jetGeometry = quad();
  const which = [], seeds = [];
  JETS.forEach((_, e) => {
    for (let i = 0; i < EACH; i++) {
      which.push(e);
      seeds.push((i + 0.5) / EACH, Math.random(), Math.random(), Math.random());
    }
  });
  jetGeometry.setAttribute("emitter", new THREE.InstancedBufferAttribute(new Float32Array(which), 1));
  jetGeometry.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 4));
  jetGeometry.instanceCount = which.length;
  const jetUniforms = {
    ...shared,
    emitAt: { value: JETS.map(() => new THREE.Vector3()) }, emitDir: { value: JETS.map(() => new THREE.Vector3()) },
    emitHow: { value: JETS.map((j) => new THREE.Vector4(j[2], j[3], j[4], j[5])) },
    emitMore: { value: JETS.map((j) => new THREE.Vector2(j[6], j[7])) },
  };
  const jets = new THREE.Mesh(jetGeometry, new THREE.ShaderMaterial({
    ...blend,
    uniforms: jetUniforms,
    vertexShader: /* glsl */`
      ${AIR}
      ${PAST}
      attribute float emitter;
      attribute vec4 seed;
      uniform vec3 emitAt[${JETS.length}], emitDir[${JETS.length}];
      uniform vec4 emitHow[${JETS.length}];
      uniform vec2 emitMore[${JETS.length}];
      varying vec2 corner;
      varying vec3 world, tone, warm;
      varying vec4 puff;
      void main() {
        int e = int(emitter + .5);
        vec4 how = emitHow[e];
        float life = how.z * (.7 + .6 * seed.y);
        float age = fract(clock / life + seed.x) * life;
        float strength = past(${ROW.jets.toFixed(1)} + emitter, age);
        vec3 dir = normalize(emitDir[e] + (seed.yzw - .5) * 2. * how.y);
        vec3 fling = forward * speed * going + dir * how.x * (.55 + .9 * seed.z);
        float drag = .3;
        vec3 p = emitAt[e] - forward * speed * going * age + fling * drag * (1. - exp(-age / drag));
        p.y += .8 * age * age + .3 * age;
        p.y = max(p.y, .1 + .2 * seed.w);
        float size = how.w + emitMore[e].x * age * (.7 + .6 * seed.w);
        float alpha = strength * strength * smoothstep(0., .05, age) * pow(1. - age / life, 1.4) * .6;
        puff = vec4(alpha, seed.z + seed.w, age, emitMore[e].y);
        tone = mix(vec3(.8, .83, .88), vec3(.24, .22, .2), emitMore[e].y);
        warm = fireGlow(p, vec3(0., -1., 0.)) * 3.;
        corner = position.xy;
        world = p;
        vec4 mv = viewMatrix * vec4(p, 1.);
        mv.xy += position.xy * size;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${VAPOUR}`,
  }));
  jets.frustumCulled = false;
  jets.renderOrder = 6;

  // Sparks, drawn as short streaks along the way they are flying.
  const FLECKS = 30;
  const sparkGeometry = quad();
  const from = [], grit = [];
  SPARKS.forEach((_, e) => {
    const many = e === SPARKS.length - 1 ? FLECKS * 3 : FLECKS;
    for (let i = 0; i < many; i++) {
      from.push(e);
      grit.push((i + Math.random()) / many, Math.random(), Math.random(), Math.random());
    }
  });
  sparkGeometry.setAttribute("emitter", new THREE.InstancedBufferAttribute(new Float32Array(from), 1));
  sparkGeometry.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(grit), 4));
  sparkGeometry.instanceCount = from.length;
  const sparkUniforms = {
    ...shared, aspect: { value: 1 },
    emitAt: { value: SPARKS.map(() => new THREE.Vector3()) }, emitDir: { value: SPARKS.map(() => new THREE.Vector3()) },
    emitHow: { value: SPARKS.map((s) => new THREE.Vector3(s[2], s[3], s[4])) },
  };
  const sparks = new THREE.Mesh(sparkGeometry, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: sparkUniforms,
    vertexShader: /* glsl */`
      ${AIR}
      ${PAST}
      attribute float emitter;
      attribute vec4 seed;
      uniform vec3 emitAt[${SPARKS.length}], emitDir[${SPARKS.length}], emitHow[${SPARKS.length}];
      uniform float aspect;
      varying vec3 colour;
      varying vec2 corner;
      vec3 flight(int e, float age, vec3 fling) {
        vec3 p = emitAt[e] - forward * speed * going * age + fling * age;
        p.y -= .5 * emitHow[e].y * age * age;
        // Bounce off the ballast.
        return vec3(p.x, abs(p.y - .02) + .02, p.z);
      }
      void main() {
        int e = int(emitter + .5);
        float chimney = step(${(SPARKS.length - 1.5).toFixed(1)}, emitter);
        float life = emitHow[e].z * (.5 + seed.y);
        float age = fract(clock / life + seed.x) * life;
        float row = chimney > .5 ? 0. : ${ROW.sparks.toFixed(1)} + step(2.5, emitter);
        float strength = past(row, age) * mix(1., .25 + .75 * past(1., age), chimney);
        vec3 fling = forward * speed * going * mix(1., .45, chimney) + emitDir[e] + (seed.yzw - .5) * 2. * emitHow[e].x * vec3(1., 1.2, 1.4);
        vec3 p = flight(e, age, fling), q = flight(e, age - .028, fling);
        vec4 a = projectionMatrix * viewMatrix * vec4(p, 1.), b = projectionMatrix * viewMatrix * vec4(q, 1.);
        vec2 along = (a.xy / a.w - b.xy / b.w) * vec2(aspect, 1.);
        float len = max(length(along), 1e-4);
        vec2 dir = along / len, side = vec2(-dir.y, dir.x);
        vec4 at = mix(b, a, position.x * .5 + .5);
        at.xy += side * position.y * .0022 * at.w / vec2(aspect, 1.) * (1. + 1.5 * seed.w);
        gl_Position = at;
        corner = position.xy;
        float cool = age / life;
        colour = mix(vec3(1., .78, .4), vec3(1., .22, .03), cool) * strength * strength * (1. - cool * cool) * 26. * airClear(p);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 colour;
      varying vec2 corner;
      void main() {
        float core = (1. - abs(corner.y)) * smoothstep(-1., .4, corner.x);
        gl_FragColor = vec4(colour * core, 1.);
      }`,
  }));
  sparks.frustumCulled = false;
  sparks.renderOrder = 7;
  group.add(plume, jets, sparks);

  const p = new THREE.Vector3(), q = new THREE.Vector3();
  function update(state, consist, engine) {
    const { step, sps, going, score, camera, calm } = state;
    const track = (i, age) => {
      const at = step - age / sps;
      return at < 0 && !state.route.loop ? 0 : score.parts[i]?.attack(at) ?? 0;
    };
    const bySlot = (slot) => consist.engine.filter((e) => e.slot === slot);
    const fill = (row, idle, read) => {
      for (let i = 0; i < SPAN; i++) {
        const age = LIFE * (i / (SPAN - 1)) ** 2;
        data[row * SPAN + i] = going * read(age) + (1 - going) * idle;
      }
    };
    const most = (list, age, read = track) => list.reduce((m, e) => Math.max(m, read(e.track, age)), 0);
    const held = (i, age) => score.parts[i]?.level(Math.max(0, step - age / sps)) ?? 0;
    const kicks = bySlot("exhaust"), basses = [...bySlot("plume"), ...(bySlot("plume").length ? [] : bySlot("fire"))];
    fill(ROW.kick, 0.12, (age) => most(kicks, age));
    fill(ROW.sway, 0, (age) => most(basses, age, held));
    fill(ROW.energy, 0.3, (age) => score.energy(Math.max(0, step - age / sps)));
    fill(ROW.pads, 0, (age) => most(bySlot("sky"), age, held));
    JETS.forEach((_, j) => {
      const mine = [];
      for (const [slot, turns] of Object.entries(TURNS)) {
        for (const e of bySlot(slot)) if (turns[e.variant % turns.length] === j) mine.push(e);
      }
      // The glands always leak a little.
      fill(ROW.jets + j, j === 8 ? 0.5 : j < 2 ? 0.16 : 0, (age) => Math.max(j === 8 ? 0.45 : j < 2 ? 0.2 : 0, most(mine, age)));
    });
    const claps = bySlot("sparks"), snares = bySlot("blast");
    for (const side of [0, 1]) {
      const mine = claps.filter((e) => claps.length < 2 || e.variant % 2 === side);
      fill(ROW.sparks + side, 0, (age) => Math.max(most(mine, age), 0.7 * most(snares, age)) * (calm ? 0.4 : 1));
    }
    history.needsUpdate = true;

    const world = engine.matrixWorld;
    shared.going.value = going;
    shared.speed.value = state.speed;
    shared.pace.value = step;
    shared.forward.value.set(0, 0, -1).transformDirection(world);
    shared.stack.value.set(CHIMNEY[0], CHIMNEY[1], -CHIMNEY[2]).applyMatrix4(world);
    JETS.forEach(([at, dir], j) => {
      jetUniforms.emitAt.value[j].set(at[0], at[1], -at[2]).applyMatrix4(world);
      jetUniforms.emitDir.value[j].set(dir[0], dir[1], -dir[2]).transformDirection(world);
    });
    SPARKS.forEach(([at, dir], j) => {
      sparkUniforms.emitAt.value[j].set(at[0], at[1], -at[2]).applyMatrix4(world);
      const fling = sparkUniforms.emitDir.value[j].set(dir[0], dir[1], -dir[2]);
      const hard = fling.length();
      fling.transformDirection(world).multiplyScalar(hard);
    });
    sparkUniforms.aspect.value = camera.aspect;
    // Paint the far end of the trail first.
    p.copy(shared.stack.value);
    q.copy(p).addScaledVector(shared.forward.value, -state.speed * going * 9).setY(p.y + 8);
    plume.material.uniforms.flip.value = camera.position.distanceToSquared(p) < camera.position.distanceToSquared(q) ? 1 : 0;
    plume.material.uniforms.calm.value = calm ? 1 : 0;
  }

  return {
    group, update,
    dispose() { history.dispose(); },
  };
}
