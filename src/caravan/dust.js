import * as THREE from "three";
import { AIR } from "./air.js";
import { LEGS } from "./gait.js";
import { dice, hash, tau, v3 } from "./gl.js";
import { FEET } from "./walker.js";

// Everything that hangs in the air near us: the plume each foot throws up,
// the wake it leaves, sand pouring off it, sand smoking from the crests of
// the dunes, steam from the pistons, and the smoke the pads colour; then the
// birds, and the prints the feet leave. A puff's place is worked out from
// its age, so a seek finds it mid-air.
const MOST = 900;

export function createDust({ scene, over, air, depth, DEPTH, walker, city }) {
  const quad = new THREE.PlaneGeometry(2, 2);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.attributes.position);
  const row = (name, size) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  };
  const centre = row("centre", 4), shape = row("shape", 4), shade = row("shade", 4);
  const puffs = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: { ...air, ...depth }, transparent: true, depthWrite: false, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      ${AIR}
      attribute vec4 centre, shape, shade; // place and stretch; size, turn, seed, opacity; colour and glow
      varying vec2 vUv;
      varying vec3 vWorld, vTone, vSun;
      varying vec4 vForm;
      varying float vGlow, vLit;
      void main() {
        vUv = position.xy;
        vForm = shape;
        vTone = shade.rgb;
        vGlow = shade.a;
        vWorld = centre.xyz;
        vLit = sunlit(centre.xyz);
        vec4 view = viewMatrix * vec4(centre.xyz, 1.);
        if (centre.w > 1.01) {
          // Drawn out along the wind.
          vec3 along = (viewMatrix * vec4(1., 0., 0., 0.)).xyz;
          vec2 a = normalize(along.xy + 1e-4);
          float long_ = mix(1., centre.w, length(along.xy));
          view.xy += (a * position.x * long_ + vec2(-a.y, a.x) * position.y) * shape.x;
        } else {
          float c = cos(shape.y), s = sin(shape.y);
          view.xy += mat2(c, s, -s, c) * position.xy * shape.x;
        }
        vSun = (viewMatrix * vec4(uSun, 0.)).xyz;
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${DEPTH}
      varying vec2 vUv;
      varying vec3 vWorld, vTone, vSun;
      varying vec4 vForm;
      varying float vGlow, vLit;
      void main() {
        float r = length(vUv);
        if (r > 1.) discard;
        // Ragged and billowed, different for every puff.
        vec2 q = vUv * 1.6 + vForm.z * vec2(37., 71.);
        float n = fbm(q * 1.4), m = fbm(q * 3.1 + n * 1.5);
        float body = clamp(1. - r - .75 * (n - .42), 0., 1.);
        body = body * body * (.4 + 1.5 * m);
        float z = 1. / gl_FragCoord.w, behind = farAt(gl_FragCoord.xy / uSize), size = vForm.x;
        // Soft where it meets the ground, and thin right on the lens.
        float soft = clamp((behind - z) / (size * .55) + .12, 0., 1.) * smoothstep(size * .25, size * 1.4 + 1., z);
        float alpha = clamp(body * vForm.w * soft * 1.5, 0., 1.);
        if (alpha < .002) discard;
        vec3 view = normalize(cameraPosition - vWorld);
        float ahead = max(dot(-view, uSun), 0.), side = dot(vUv, normalize(vSun.xy + 1e-4)) * .5 + .5;
        float e = .12, relief = clamp(.5 + 2.2 * (n - fbm((q + normalize(vSun.xy + 1e-4) * e) * 1.4)) / e * .35, 0., 1.);
        vec3 sun = uLight * vLit * (.05 + .13 * side * relief + .5 * ahead * ahead * ahead * ahead * (1. - .75 * alpha));
        vec3 c = vTone * (sun + skylight(vec3(0., 1., 0.)) * (.4 + .35 * vUv.y * .5 + .2 * relief) + lamplight(vWorld, view) * .22) + vTone * vGlow;
        c = inHaze(c, vWorld);
        alpha *= carried(vWorld);
        gl_FragColor = vec4(c * alpha, alpha);
      }`,
  }));
  puffs.frustumCulled = false;
  puffs.renderOrder = -1;
  over.add(puffs);

  const list = [];
  let used = 0;
  const puff = (x, y, z, size, turn, seed, opacity, r, g, b, glow = 0, stretch = 1) => {
    if (!(opacity > 0.004) || used >= MOST) return;
    Object.assign(list[used++] ??= {}, { x, y, z, size, turn, seed, opacity, r, g, b, glow, stretch });
  };

  // ── Birds: a pair of wings each, wheeling about the tower ──
  const rng = dice(41), BIRDS = 46;
  const wing = new THREE.BufferGeometry();
  wing.setAttribute("position", new THREE.Float32BufferAttribute([0.35, 0, 0, -0.3, 0, 0, -0.1, 0.05, 0.75, -0.3, 0, 0, -0.42, 0.02, 0.62, -0.1, 0.05, 0.75, -0.1, 0.05, 0.75, -0.42, 0.02, 0.62, -0.5, -0.02, 1.6], 3));
  const birds = new THREE.InstancedMesh(wing, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: air,
    vertexShader: "varying vec3 w; void main() { vec4 p = modelMatrix * instanceMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
    fragmentShader: `varying vec3 w;\n${AIR}\nvoid main() { gl_FragColor = vec4(vec3(.035, .028, .025) * (skylight(vec3(0., 1., 0.)) + uLight * .15) + lamplight(w, vec3(0., 1., 0.)) * .02, 1.); }`,
  }), BIRDS * 2);
  birds.frustumCulled = false;
  scene.add(birds);
  const flock = Array.from({ length: BIRDS }, () => ({ phase: rng() * tau, radius: 26 + 90 * rng(), height: 130 + 95 * rng(), speed: 0.16 + 0.12 * rng(), flap: 5 + 4 * rng(), size: 1 + 0.5 * rng() }));

  // ── Prints ──
  const PRINTS = LEGS * 5 + 160;
  const prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: air, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = position.xz;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        float r = length(vUv) + .1 * (noise2(vWorld.xz * .7 + uGround.xy * .7) - .5);
        // The wall of the dish nearest the sun is in shadow; the far one catches it.
        float bank = smoothstep(.5, .78, r) * (1. - smoothstep(.8, .98, r));
        float facing = dot(normalize(vUv + 1e-4), normalize(uSun.xz));
        float sunny = sunlit(vWorld + vec3(0., .1, 0.)) * min(1., uLight.r * .4);
        float dark = .16 * (1. - smoothstep(.45, .9, r)) + .62 * bank * max(facing, 0.) * sunny;
        vec3 light = uLight * vec3(.6, .42, .27) * .22 * bank * max(-facing, 0.) * sunny;
        gl_FragColor = vec4(light, clamp(dark, 0., 1.));
      }`,
  }), PRINTS);
  prints.frustumCulled = false;
  prints.renderOrder = 1;
  scene.add(prints);

  // Where along the crests in view the sand is smoking, found once a shot.
  let crests = [], found = "";
  function survey(under, eye, look, cut) {
    if (found === cut) return;
    found = cut;
    crests = [];
    const dir = v3(look.x - eye.x, 0, look.z - eye.z).normalize();
    for (let i = 0; i < 90; i++) {
      const far = 25 + 1300 * hash(i + 3) ** 1.6, wide = (hash(i * 7 + 1) - 0.5) * 1.1 * far;
      let x = eye.x + dir.x * far - dir.z * wide, z = eye.z + dir.z * far + dir.x * wide;
      // Climb to the ridge.
      for (let s = 40; s > 1.5; s *= 0.62) for (let k = 0; k < 6; k++) {
        const up = under(x, z + s) > under(x, z - s) ? 1 : -1;
        if (under(x, z + up * s) <= under(x, z)) break;
        z += up * s;
      }
      const y = under(x, z), drop = y - Math.min(under(x, z - 30), under(x, z + 30));
      if (drop > 5) crests.push([x, y, z, 0.35 + 0.65 * hash(i * 13)]);
    }
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = v3(), s = v3();
  let moving = 0;
  const sand = [0.74, 0.52, 0.34];

  function update(state) {
    const { legs, time, journey, calm, camera, under, dt, walked, look, tracks = [] } = state;
    used = 0;
    moving = THREE.MathUtils.damp(moving, calm ? 0 : Math.min(1.4, state.gait.pace(state.step)), 1.5, dt);
    const gust = (1 - 0.85 * journey.still) + 1.4 * journey.engulfed;
    const drift = 6 * gust + 7 * moving;

    // Footfalls: a ring that rolls outward and a column that climbs.
    for (let leg = 0; leg < LEGS; leg++) {
      const { age, weight, beforeAge, beforeWeight, lift, ordinal, swing } = legs[leg];
      const { at, before, pad } = walker.feet[leg];
      if (lift > 0 && swing < 0.8) {
        for (let k = 0; k < 6; k++) {
          const seed = hash(ordinal * 3.3 + leg + k), fall = (time * 0.9 + seed) % 1, a = seed * 40;
          puff(pad.x + Math.cos(a) * 9, pad.y - 2 - fall * Math.max(2, pad.y - at.y) * 0.95, pad.z + Math.sin(a) * 9, 2.4 + 5 * fall, a, seed, 0.4 * (1 - swing / 0.8) * (1 - fall), ...sand);
        }
      }
      for (const [since, power, where, id] of [[age, weight, at, ordinal], [beforeAge, beforeWeight, before, ordinal - 1000]]) {
        if (!(since < 9) || (since === age && lift > 0)) continue;
        const fade = Math.min(1, since / 0.09) * Math.exp(-since / 2.9);
        for (let k = 0; k < 13; k++) {
          const seed = hash(id * 13.7 + leg * 3.1 + k), a = (k / 13 + seed) * tau, low = k < 9;
          const spread = (low ? 12 : 4) + (low ? 24 : 7) * (1 - Math.exp(-since / 0.9)) * (0.7 + 0.6 * seed);
          const rise = (low ? 3 + 8 * seed : 12 + 24 * seed) * (1 - Math.exp(-since / 1.5)) * (0.6 + 0.7 * power);
          const size = (6 + 19 * (1 - Math.exp(-since / 1.4))) * (0.7 + 0.5 * power);
          puff(where.x + Math.cos(a) * spread + 0.4 * drift * since, where.y + 0.3 * size + rise, where.z + Math.sin(a) * spread, size, a + 0.12 * since, seed, 0.5 * power * fade, ...sand);
        }
      }
    }
    // The wake: low dust left along both lines of feet, thinning astern.
    const gap = 30, first = Math.floor(walked / gap);
    for (let k = 2; k < 24; k++) {
      const id = first - k, behind = walked - id * gap, far = Math.min(1, behind / 720);
      for (const side of [1, -1]) {
        const seed = hash(id * 5.3 + side), size = 22 + 60 * far, z = side * (FEET + (seed - 0.5) * 44 + 40 * far * (seed - 0.3));
        puff(-behind + 80, under(-behind + 80, z) + 0.36 * size + 4 * seed, z, size, seed * tau + 0.04 * time, seed, 0.2 * Math.min(1, moving * 1.3) * Math.min(1, k / 4) * (1 - far) ** 1.5, ...sand);
      }
    }
    // Sand smoking off the crests, all one way.
    survey(under, camera.position, look, journey.cut + journey.shot);
    for (let i = 0; i < crests.length; i++) {
      const [x, y, z, power] = crests[i];
      for (let k = 0; k < 2; k++) {
        const seed = hash(i * 3.7 + k), t = (time * (0.3 + 0.2 * seed) + seed + k / 2) % 1;
        const size = 2.4 + 8 * t;
        puff(x - walked + t * 34 * (0.6 + gust), y + 0.6 + 5 * t * seed, z + (seed - 0.5) * 8, size, 0, seed, 0.34 * power * Math.min(1, gust) * Math.min(1, t * 6) * (1 - t) ** 1.3, 0.8, 0.58, 0.4, 0, 3.6);
      }
    }
    // Steam: a hard white jet that slows and spreads.
    for (const { at, side, age, power, seed } of walker.steam) {
      for (let k = 0; k < 4; k++) {
        const r = hash(seed + k * 1.7), t = age + k * 0.05, out = 17 * (1 - Math.exp(-t / 0.3)) * (0.7 + 0.5 * r);
        puff(at.x - 4 * t, at.y + out * 0.8 + 5 * t, at.z + side * out * 0.55, 1.8 + 9 * (1 - Math.exp(-t / 0.45)), r * tau, r, 0.75 * power * Math.exp(-t / 0.55), 0.95, 0.9, 0.86, 0.02);
      }
    }
    // Smoke: a long trail from each funnel, in the colour of its pad.
    const every = 0.42, born = Math.floor(time / every);
    for (let site = 0; site < city.stacks.length; site++) {
      const { at, colour, level } = city.stacks[site];
      p.copy(at).applyMatrix4(walker.root.matrixWorld);
      for (let k = 0; k < 26; k++) {
        const age = Math.max(0, time - (born - k) * every), seed = hash((born - k) * 2.3 + site * 19);
        const tint = Math.min(1, level * 1.7) * Math.exp(-age / 3.5), grey = 0.16 + 0.1 * seed;
        puff(p.x + (gust * 5 - moving * 8) * age + (1.6 * gust) * age * age * 0.2, p.y + 1 + 17 * age ** 0.72 * (0.8 + 0.5 * seed), p.z + (seed - 0.5) * 4 * age, 3.4 + 4.6 * age, seed * tau + 0.15 * age, seed,
          0.62 * Math.min(1, age / 0.25) * Math.exp(-age / 5), grey + (colour[0] - grey) * tint, grey + (colour[1] - grey) * tint, grey + (colour[2] - grey) * tint, 0.35 * tint * state.gain);
      }
    }

    // The farthest first.
    const { x: ex, y: ey, z: ez } = camera.position;
    const drawn = list.slice(0, used);
    for (const item of drawn) item.far = (item.x - ex) ** 2 + (item.y - ey) ** 2 + (item.z - ez) ** 2;
    drawn.sort((a, b) => b.far - a.far);
    drawn.forEach((item, i) => {
      centre.setXYZW(i, item.x, item.y, item.z, item.stretch);
      shape.setXYZW(i, item.size, item.turn, item.seed, item.opacity);
      shade.setXYZW(i, item.r, item.g, item.b, item.glow);
    });
    geometry.instanceCount = used;
    centre.needsUpdate = shape.needsUpdate = shade.needsUpdate = true;

    // Birds keep to the tower; they leave before the storm and at nightfall.
    const aloft = (1 - THREE.MathUtils.smoothstep(journey.storm, 0.3, 0.8)) * (1 - journey.stars);
    birds.visible = aloft > 0.01;
    for (let i = 0; i < BIRDS; i++) {
      const bird = flock[i], a = bird.phase + time * bird.speed * (calm ? 0.3 : 1);
      const r = bird.radius * (1 + 0.2 * Math.sin(a * 2.3 + i));
      p.set(-60 + r * Math.cos(a), bird.height + 14 * Math.sin(a * 1.7 + i), r * Math.sin(a) * 0.8);
      const glide = Math.max(0, Math.sin(a * 5 + i)), beat = Math.sin(time * bird.flap + i) * 0.7 * glide + 0.18;
      for (const side of [0, 1]) {
        q.setFromEuler(e.set(side ? beat : -beat, -a - Math.PI / 2, 0, "YXZ"));
        birds.setMatrixAt(i * 2 + side, m.compose(p, q, s.set(1, 1, side ? -1 : 1).multiplyScalar(aloft * bird.size * 1.5)));
      }
    }
    birds.instanceMatrix.needsUpdate = true;

    // Prints: where each foot has stood, and any trail the shot asks for.
    let laid = 0;
    const lay = (x, z, size, yaw = 0, long = 1) => {
      if (laid >= PRINTS) return;
      const y = under(x, z), d = size * 0.7;
      const nx = (under(x - d, z) - under(x + d, z)) / (2 * d), nz = (under(x, z - d) - under(x, z + d)) / (2 * d);
      q.setFromUnitVectors(p.set(0, 1, 0), s.set(nx, 1, nz).normalize());
      if (yaw || long !== 1) q.multiply(new THREE.Quaternion().setFromAxisAngle(p, yaw));
      prints.setMatrixAt(laid++, m.compose(p.set(x, y + 0.02 + size * 0.012, z), q, s.set(size * long, 1, size)));
    };
    for (let leg = 0; leg < LEGS; leg++) {
      const { x, lift, trail, beforeAt } = legs[leg], side = leg & 1 ? -1 : 1, hip = -100 + 40 * (leg >> 1);
      for (const ahead of [lift > 0 ? NaN : x, beforeAt, ...trail]) if (Number.isFinite(ahead) && hip + ahead > -900) lay(hip + ahead, side * FEET, 15.5);
    }
    for (const [x, z, size, yaw, long] of tracks) lay(x, z, size, yaw, long);
    prints.count = laid;
    prints.instanceMatrix.needsUpdate = true;
  }

  return {
    update,
    reset() { found = ""; },
    dispose() { quad.dispose(); },
  };
}
