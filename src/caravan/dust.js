import * as THREE from "three";
import { airGLSL, dice, inAir } from "./air.js";
import { LEGS } from "./gait.js";
import { FEET } from "./walker.js";

// Everything that hangs in the air: the plume each foot throws up, the wake
// along the city's road, steam from the pistons, the smoke the pads colour,
// and for scale the birds round the spire and the outriders on the sand.
// A puff's place is worked out from its age, so a seek finds it mid-air.
const MAX = 720;
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

export function createDust(scene, air, walker, city) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  const centre = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const shape = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const shade = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("centre", centre);
  geometry.setAttribute("shape", shape);
  geometry.setAttribute("shade", shade);
  const material = new THREE.ShaderMaterial({
    uniforms: air.uniforms, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec3 centre;
      attribute vec4 shape, shade; // size, turn, seed, opacity; colour and how much it glows of itself
      varying vec2 st;
      varying vec3 airPos, tone;
      varying vec4 form;
      varying float glow;
      void main() {
        st = position.xy;
        form = shape;
        tone = shade.rgb;
        glow = shade.a;
        airPos = centre;
        float c = cos(shape.y), s = sin(shape.y);
        vec4 view = viewMatrix * vec4(centre, 1.);
        view.xy += mat2(c, s, -s, c) * position.xy * shape.x;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      varying vec3 airPos, tone;
      varying vec4 form;
      varying float glow;
      ${airGLSL}
      void main() {
        float r = length(st);
        if (r > 1.) discard;
        // A ragged, billowed edge, different for every puff.
        vec2 n = texture2D(airNoise, st * .21 + form.z * vec2(3.1, 7.7)).rg;
        float body = pow(1. - smoothstep(0., 1., r + .45 * (n.x - .5)), 1.6) * (.35 + 1.1 * n.y);
        // Nothing hangs right on the lens.
        float away = length(cameraPosition - airPos);
        float alpha = clamp(body * form.w, 0., 1.) * smoothstep(.6, 4.5, away - form.x * .5);
        // Lit on the side the sun is on, and glowing when the sun is behind it.
        vec3 toEye = normalize(cameraPosition - airPos);
        vec3 sunView = (viewMatrix * vec4(sunDir, 0.)).xyz;
        float side = .5 + .5 * dot(normalize(st + 1e-4), normalize(sunView.xy + 1e-4)) * r;
        float through = pow(max(dot(-toEye, sunDir), 0.), 5.);
        // Low dust is in the dunes' shadow once the sun is nearly down.
        float reach = smoothstep(-.01, .09, sunDir.y + airPos.y * .004);
        vec3 lit = sunColor * reach * (.1 + .17 * side + .26 * through * (1. - .6 * body));
        vec3 dim = mix(zenith, horizon, .45) * .55;
        vec3 c = tone * (lit + dim) + tone * glow;
        c = throughAir(c, airPos, .8);
        gl_FragColor = vec4(c * alpha, alpha);
      }`,
  });
  const puffs = new THREE.Mesh(geometry, material);
  puffs.frustumCulled = false;
  puffs.renderOrder = 3;
  scene.add(puffs);

  const list = [];
  let used = 0;
  const puff = (x, y, z, size, turn, seed, opacity, r, g, b, glow = 0) => {
    if (!(opacity > 0.004) || used >= MAX) return;
    const item = list[used++] ??= {};
    Object.assign(item, { x, y, z, size, turn, seed, opacity, r, g, b, glow });
  };

  // ── Birds: two wings each, wheeling round the spire ──
  const rng = dice(41);
  const BIRDS = 34;
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.05, 0, 0, -0.07, 0.34, 0, -0.04], 3));
  wing.computeVertexNormals();
  const birds = new THREE.InstancedMesh(wing, inAir(new THREE.MeshBasicMaterial({ color: 0x0c0a0d, side: THREE.DoubleSide }), air), BIRDS * 2);
  birds.frustumCulled = false;
  scene.add(birds);
  const flock = Array.from({ length: BIRDS }, () => ({ phase: rng() * 6.283, radius: 5 + 11 * rng(), height: 13 + 9 * rng(), speed: 0.24 + 0.2 * rng(), flap: 6 + 5 * rng() }));

  // ── Outriders walking beside the city, each with a lamp on a pole ──
  const RIDERS = 16;
  const body = new THREE.BoxGeometry(0.09, 0.3, 0.09).translate(0, 0.15, 0);
  const riders = new THREE.InstancedMesh(body, inAir(new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 1 }), air), RIDERS * 2);
  riders.castShadow = true;
  riders.frustumCulled = false;
  const lampGeometry = new THREE.SphereGeometry(0.045, 6, 4);
  const riderLamps = new THREE.InstancedMesh(lampGeometry, inAir(new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3.6, 1.2) }), air, null, 0.3), RIDERS);
  riderLamps.frustumCulled = false;
  scene.add(riders, riderLamps);
  const train = Array.from({ length: RIDERS }, (_, i) => ({ x: -16 + 34 * rng(), z: (i % 2 ? -1 : 1) * (10.5 + 5 * rng()), pace: rng() * 6.283, tall: 0.85 + 0.3 * rng() }));

  // ── The prints the feet leave: shallow dishes, dark on the sunward side ──
  const PRINTS = LEGS * 5;
  const dish = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
  const prints = new THREE.InstancedMesh(dish, new THREE.ShaderMaterial({
    uniforms: air.uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: /* glsl */`
      varying vec2 st;
      varying vec3 airPos;
      void main() {
        st = position.xz;
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
        airPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 st;
      varying vec3 airPos;
      ${airGLSL}
      void main() {
        float r = length(st);
        // The wall of the dish nearest the sun is in shadow, the far one catches it.
        float wall_ = smoothstep(.45, .8, r) * (1. - smoothstep(.8, 1., r));
        float facing = dot(normalize(st + 1e-4), normalize(sunDir.xz));
        float shade = (.3 * (1. - smoothstep(.5, .95, r)) + .5 * wall_ * max(facing, 0.)) * min(1., sunColor.g + .35);
        float catchLight = .16 * wall_ * max(-facing, 0.) * min(1., sunColor.g);
        vec3 c = throughAir(sunColor * vec3(.5, .36, .24) * catchLight, airPos, 1.);
        gl_FragColor = vec4(c * step(r, 1.), shade * step(r, 1.));
      }`,
  }), PRINTS);
  prints.frustumCulled = false;
  prints.renderOrder = 1;
  scene.add(prints);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const view = new THREE.Vector3();
  let moving = 0;

  function update(state) {
    const { legs, travel, time, journey, calm, camera, desert, dt, seconds } = state;
    used = 0;
    moving = THREE.MathUtils.damp(moving, Math.min(1.4, state.pace), 1.5, dt);
    const sand = [0.86, 0.6, 0.38];
    const still = journey.still;
    const drift = (0.5 + moving) * (1 - 0.9 * still);

    // Footfalls: a ring that rolls outward and a column that climbs.
    for (let leg = 0; leg < LEGS; leg++) {
      const { age, weight, beforeAge, beforeWeight, lift, ordinal, swing } = legs[leg];
      const { at, before, pad } = walker.feet[leg];
      // Sand pours off a foot as it comes up.
      if (lift > 0 && swing < 0.75) {
        for (let k = 0; k < 4; k++) {
          const seed = hash(ordinal * 3.3 + leg + k);
          const fall = ((time * 1.3 + seed) % 1);
          puff(pad.x + (seed - 0.5) * 1.6, pad.y - 0.3 - fall * Math.max(0.2, pad.y - at.y) * 0.9, pad.z + (hash(seed * 9) - 0.5) * 1.6,
            0.35 + 0.5 * fall, seed * 6.283, seed, 0.4 * (1 - swing / 0.75) * (1 - fall), ...sand);
        }
      }
      for (const [since, power, where, id] of [[age, weight, at, ordinal], [beforeAge, beforeWeight, before, ordinal - 1000]]) {
        if (!(since < 7) || (since === age && lift > 0)) continue;
        const fade = Math.min(1, since / 0.07) * Math.exp(-since / 2.3);
        for (let k = 0; k < 11; k++) {
          const seed = hash(id * 13.7 + leg * 3.1 + k);
          const a = (k / 11 + seed) * 6.283, out = k < 7 ? 1 : 0.35;
          const spread = out * (1.1 + 2.6 * (1 - Math.exp(-since / 0.8))) * (0.7 + 0.6 * seed);
          const rise = (k < 7 ? 0.25 + 0.9 * seed : 1.2 + 2.2 * seed) * (1 - Math.exp(-since / 1.3)) * (0.6 + 0.7 * power);
          const size = (1.1 + 2.1 * (1 - Math.exp(-since / 1.1))) * (0.7 + 0.5 * power);
          puff(where.x + Math.cos(a) * spread - 0.35 * drift * since, where.y + 0.5 * size + rise, where.z + Math.sin(a) * spread,
            size, seed * 6.283 + 0.1 * since, seed, 0.34 * power * fade, ...sand);
        }
      }
    }
    // The wake: low dust left along both lines of feet, thinning astern.
    {
      const gap = 2.6;
      const first = Math.floor(travel / gap);
      for (let k = 2; k < 26; k++) {
        const id = first - k, behind = travel - id * gap;
        for (const side of [1, -1]) {
          const seed = hash(id * 5.3 + side);
          const far = Math.min(1, behind / 62);
          const size = (3 + 6.5 * far) * (1 + 0.25 * state.bass);
          puff(-behind + 8, desert.under(-behind + 8, side * FEET, travel) + 0.55 * size + 1.4 * far + 0.5 * seed, side * (FEET + (seed - 0.5) * 4 + 3 * far * (seed - 0.3)),
            size, seed * 6.283 + 0.05 * time, seed, 0.2 * Math.min(1, moving * 1.3) * Math.min(1, k / 4) * (1 - far) ** 1.5, ...sand);
        }
      }
    }
    // Steam: a hard white jet that slows and spreads.
    for (const { at, side, age, power, seed } of walker.steam) {
      for (let k = 0; k < 3; k++) {
        const r = hash(seed + k * 1.7);
        const t = age + k * 0.045;
        const out = 1.5 * (1 - Math.exp(-t / 0.28)) * (0.7 + 0.5 * r);
        puff(at.x - drift * 0.5 * t, at.y + out * 0.85 + 0.5 * t, at.z + side * out * 0.5,
          0.2 + 0.95 * (1 - Math.exp(-t / 0.4)), r * 6.283, r, 0.6 * power * Math.exp(-t / 0.42), 1, 0.93, 0.86, 0.05);
      }
    }
    // Smoke: a long trail from each funnel, in the colour of its pad.
    const gapS = 0.42;
    const born = Math.floor(time / gapS);
    for (let site = 0; site < city.stacks.length; site++) {
      const { at, colour, level } = city.stacks[site];
      p.copy(at).applyMatrix4(walker.root.matrixWorld);
      for (let k = 0; k < 24; k++) {
        const age = Math.max(0, time - (born - k) * gapS);
        const seed = hash((born - k) * 2.3 + site * 19);
        const rise = 2.1 * age ** 0.75 * (0.8 + 0.5 * seed);
        const back = drift * (0.9 * age + 0.12 * age * age);
        const tint = Math.min(1, level * 1.7) * Math.exp(-age / 3.5);
        const grey = 0.2 + 0.1 * seed;
        puff(p.x - back - 0.2 * age, p.y + 0.2 + rise, p.z + (seed - 0.5) * 0.5 * age,
          0.45 + 0.55 * age, seed * 6.283 + 0.15 * age, seed, 0.6 * Math.min(1, age / 0.25) * Math.exp(-age / 4.2),
          grey + (colour[0] - grey) * tint, grey + (colour[1] - grey) * tint, grey * 1.05 + (colour[2] - grey) * tint, 0.9 * tint);
      }
    }

    // Prints: where each foot stands, and the last four places it stood.
    for (let leg = 0; leg < LEGS; leg++) {
      const { x, lift, trail, beforeAt } = legs[leg];
      const side = leg & 1 ? -1 : 1, hip = -10 + 4 * (leg >> 1);
      [lift > 0 ? NaN : x, beforeAt, ...trail].forEach((ahead, k) => {
        const there = hip + ahead, shown = Number.isFinite(ahead) && there > -90;
        const y = shown ? desert.under(there, side * FEET, travel) : -50;
        prints.setMatrixAt(leg * 5 + k, m.compose(p.set(shown ? there : 0, y + 0.03, side * FEET), q.identity(), s.setScalar(shown ? 1.45 : 0.001)));
      });
    }
    prints.instanceMatrix.needsUpdate = true;

    // Draw the farthest first.
    view.copy(camera.position);
    const drawn = list.slice(0, used);
    for (const item of drawn) item.depth = (item.x - view.x) ** 2 + (item.y - view.y) ** 2 + (item.z - view.z) ** 2;
    drawn.sort((a, b) => b.depth - a.depth);
    drawn.forEach((item, i) => {
      centre.setXYZ(i, item.x, item.y, item.z);
      shape.setXYZW(i, item.size, item.turn, item.seed, item.opacity);
      shade.setXYZW(i, item.r, item.g, item.b, item.glow);
    });
    geometry.instanceCount = used;
    centre.needsUpdate = shape.needsUpdate = shade.needsUpdate = true;

    // Birds keep to the towers; they leave before the storm and at nightfall.
    const aloft = (1 - THREE.MathUtils.smoothstep(journey.dust, 0.25, 0.7)) * (1 - journey.stars);
    for (let i = 0; i < BIRDS; i++) {
      const bird = flock[i];
      const a = bird.phase + time * bird.speed * (calm ? 0.3 : 1);
      const r = bird.radius * (1 + 0.2 * Math.sin(a * 2.3 + i));
      p.set(-4 + r * Math.cos(a), bird.height + 1.6 * Math.sin(a * 1.7 + i), r * Math.sin(a) * 0.8);
      const beat = Math.sin(time * bird.flap + i) * 0.75;
      for (const side of [0, 1]) {
        e.set(side ? beat : -beat, -a - Math.PI / 2, 0, "YXZ");
        q.setFromEuler(e);
        birds.setMatrixAt(i * 2 + side, m.compose(p, q, s.set(side ? 1 : -1, 1, 1).multiplyScalar(aloft * 1.25)));
      }
    }
    birds.instanceMatrix.needsUpdate = true;

    // Outriders keep station, stride for stride.
    for (let i = 0; i < RIDERS; i++) {
      const rider = train[i];
      const x = rider.x + 1.5 * Math.sin(time * 0.05 + rider.pace);
      const y = desert.under(x, rider.z, travel);
      const bob = 0.02 * Math.abs(Math.sin(seconds * 3 * Math.min(1, moving) + rider.pace));
      riders.setMatrixAt(i * 2, m.compose(p.set(x, y + bob, rider.z), q.identity(), s.set(1, rider.tall, 1)));
      riders.setMatrixAt(i * 2 + 1, m.compose(p.set(x + 0.12, y, rider.z), q.identity(), s.set(0.25, 1.9 * rider.tall, 0.25)));
      riderLamps.setMatrixAt(i, m.compose(p.set(x + 0.12, y + 0.6 * rider.tall, rider.z), q.identity(), s.set(1, 1, 1)));
    }
    riders.instanceMatrix.needsUpdate = riderLamps.instanceMatrix.needsUpdate = true;
  }

  return {
    update,
    dispose() {
      quad.dispose();
    },
  };
}
