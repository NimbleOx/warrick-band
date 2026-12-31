import * as THREE from "three";
import { dice, tau, v3 } from "./build.js";
import { overChunk } from "./film.js";

// The small things the rhythm section plays on the vehicle:
//   lamps    strobes for hats and shakers, amber beacons for toms and congas
//   jets     thruster puffs for snares and claps
//   collars  rings of vapour thrown off by cymbals and risers
//   ice      frost shaken loose by the loudest snares, and a steady fall on the pad
//   vapour   cold boil-off drifting from the tanks
const LAMPS = 24, JETS = 8, COLLARS = 3, FLAKES = 540, WISPS = 84, BURSTS = 6;

export function createEffects(noise, lights, over) {
  const group = new THREE.Group(); // in the world
  const riding = new THREE.Group(); // moves with the vehicle
  const random = dice(977);
  const viewport = { value: 600 };

  // ── Lamps ──
  const lampGeometry = new THREE.BufferGeometry();
  const lampPlace = new THREE.Float32BufferAttribute(new Float32Array(LAMPS * 3), 3);
  const lampLight = new THREE.Float32BufferAttribute(new Float32Array(LAMPS * 4), 4);
  lampGeometry.setAttribute("position", lampPlace);
  lampGeometry.setAttribute("light", lampLight);
  const lampMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    uniforms: { viewport, ...over },
    vertexShader: /* glsl */`
      attribute vec4 light;
      varying vec4 lit;
      uniform float viewport;
      void main() {
        vec4 mv = viewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        lit = light;
        gl_PointSize = clamp(light.a * viewport * projectionMatrix[1][1] / -mv.z, 3., 220.);
      }`,
    fragmentShader: /* glsl */`${overChunk}
      varying vec4 lit;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = smoothstep(.16, 0., r);
        float halo = pow(max(0., 1. - r), 3.);
        gl_FragColor = vec4(lit.rgb * (core * 16. + halo * .7) * seen(.05), 1.);
      }`,
  });
  const lamps = new THREE.Points(lampGeometry, lampMaterial);
  lamps.frustumCulled = false;
  lamps.renderOrder = 6;

  // ── Thruster jets ──
  const cone = new THREE.ConeGeometry(0.5, 1, 14, 1, true);
  cone.translate(0, -0.5, 0);
  cone.rotateX(Math.PI); // apex at the origin, opening along +y
  const jetMaterial = new THREE.ShaderMaterial({
    uniforms: { ...over },
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 tint, facing, toEye;
      varying float along;
      void main() {
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.);
        facing = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        toEye = cameraPosition - world.xyz;
        along = position.y;
        tint = instanceColor;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`${overChunk}
      varying vec3 tint, facing, toEye;
      varying float along;
      void main() {
        float edge = pow(clamp(abs(dot(normalize(facing), normalize(toEye))), 0., 1.), 3.2);
        float fade = pow(clamp(1. - along, 0., 1.), 2.6) * smoothstep(0., .05, along);
        gl_FragColor = vec4(tint * edge * fade * seen(.4), 1.);
      }`,
  });
  const jets = new THREE.InstancedMesh(cone, jetMaterial, JETS);
  jets.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  jets.setColorAt(0, new THREE.Color(0, 0, 0));
  jets.frustumCulled = false;
  jets.renderOrder = 6;

  // ── Vapour collars ──
  const hoop = new THREE.CylinderGeometry(1, 1.08, 1, 48, 1, true);
  const collars = Array.from({ length: COLLARS }, () => {
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { tint: { value: new THREE.Color(0, 0, 0) }, grain: { value: noise }, time: lights.uniforms.time, ...over },
      vertexShader: /* glsl */`
        varying vec3 facing, toEye;
        varying vec2 at;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.);
          facing = normalize(mat3(modelMatrix) * normal);
          toEye = cameraPosition - world.xyz;
          at = uv;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */`${overChunk}
        varying vec3 facing, toEye;
        varying vec2 at;
        uniform vec3 tint;
        uniform sampler2D grain;
        uniform float time;
        void main() {
          // A sheet of condensation rather than a hoop: densest face on,
          // torn into streaks, and soft at its upper and lower edges.
          float sheet = .3 + .7 * abs(dot(normalize(facing), normalize(toEye)));
          float mist = smoothstep(.3, .8, texture2D(grain, vec2(at.x * .09, at.y * .012 + time * .015)).r);
          gl_FragColor = vec4(tint * sheet * mist * pow(sin(clamp(at.y, 0., 1.) * 3.1416), 2.) * seen(4.), 1.);
        }`,
    });
    const mesh = new THREE.Mesh(hoop, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 5;
    riding.add(mesh);
    return mesh;
  });

  // ── Ice ──
  const iceGeometry = new THREE.BufferGeometry();
  const seeds = new Float32Array(FLAKES * 4);
  for (let i = 0; i < FLAKES; i++) seeds.set([random() * tau, random(), random(), random()], i * 4);
  iceGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(FLAKES * 3), 3));
  iceGeometry.setAttribute("seed", new THREE.Float32BufferAttribute(seeds, 4));
  const iceUniforms = {
    ...over, viewport, bursts: { value: Array.from({ length: BURSTS }, () => new THREE.Vector2(99, 0)) },
    fall: { value: new THREE.Vector3(0, 0.5, 0) }, // trickle, relative wind, time
    tint: { value: new THREE.Color(1, 1, 1) },
  };
  const iceMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: iceUniforms,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform vec2 bursts[${BURSTS}];
      uniform vec3 fall;
      uniform float viewport;
      varying float alpha;
      void main() {
        int slot = int(mod(float(gl_VertexID), ${BURSTS + 2}.));
        float age, power;
        if (slot >= ${BURSTS}) {
          // A slow, steady fall while the vehicle stands fuelled.
          age = fract(fall.z * .13 + seed.w) * 6.;
          power = fall.x * .55;
        } else {
          age = bursts[slot].x + seed.w * .25;
          power = bursts[slot].y;
        }
        float y = mix(19., 43.5, seed.y);
        vec3 out2 = vec3(cos(seed.x), 0., sin(seed.x));
        vec3 p = out2 * 3.32 + vec3(0., y, 0.);
        p += out2 * (.5 + 2.2 * seed.z) * age / (1. + .7 * age);
        p.y -= (1.2 + 3. * seed.z + fall.y * 34.) * age + (3.2 + fall.y * 22.) * age * age;
        p.xz += vec2(sin(age * 3. + seed.w * 40.), cos(age * 2.3 + seed.z * 40.)) * .25 * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        alpha = power * smoothstep(0., .06, age) * exp(-age * .75) * step(age, 7.);
        gl_PointSize = clamp((.16 + .3 * seed.z * seed.w) * viewport * projectionMatrix[1][1] / -mv.z, 1.4, 14.);
      }`,
    fragmentShader: /* glsl */`${overChunk}
      varying float alpha;
      uniform vec3 tint;
      void main() {
        vec2 q = gl_PointCoord - .5;
        float chip = smoothstep(.5, .1, abs(q.x) + abs(q.y) * 1.6);
        gl_FragColor = vec4(tint * chip * alpha * seen(.2), 1.);
      }`,
  });
  const ice = new THREE.Points(iceGeometry, iceMaterial);
  ice.frustumCulled = false;
  ice.renderOrder = 6;
  riding.add(ice);

  // ── Vapour ──
  const wispGeometry = new THREE.BufferGeometry();
  const ports = new Float32Array(WISPS * 4);
  const heights = [18.2, 18.6, 30.5, 43.4, 43.7, 57.6, 12, 26];
  for (let i = 0; i < WISPS; i++) ports.set([random() * tau, heights[i % heights.length], random(), random()], i * 4);
  wispGeometry.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(WISPS * 3), 3));
  wispGeometry.setAttribute("seed", new THREE.Float32BufferAttribute(ports, 4));
  const wispUniforms = {
    ...over, viewport, grain: { value: noise }, tint: { value: new THREE.Color(1, 1, 1) },
    flow: { value: new THREE.Vector4(0, 0, 0, 0) }, // level, relative wind, time, how much sits above the upper stage
  };
  const wispMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, uniforms: wispUniforms, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec4 seed;
      uniform vec4 flow;
      uniform float viewport;
      varying vec2 look;
      void main() {
        float life = 3.2 + 2.5 * seed.z;
        float age = fract(flow.z / life + seed.w) * life;
        vec3 out2 = vec3(cos(seed.x), 0., sin(seed.x));
        float radius = seed.y > 46. ? 2.95 : 3.3;
        vec3 p = out2 * (radius + .4 + 1.3 * age) + vec3(0., seed.y, 0.);
        // Cold vapour sinks and drifts downwind; in flight it is torn away.
        p += vec3(.9, 0., 1.5) * age * (1. - flow.y);
        p.y -= .35 * age * age + flow.y * (30. * age + 30. * age * age);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        float size = 1.6 + 2.4 * age;
        gl_PointSize = clamp(size * viewport * projectionMatrix[1][1] / -mv.z, 2., 380.);
        look = vec2(flow.x * smoothstep(0., .5, age) * (1. - age / life) * (.5 + .5 * seed.z), seed.w * 9. + age * .05);
      }`,
    fragmentShader: /* glsl */`${overChunk}
      varying vec2 look;
      uniform sampler2D grain;
      uniform vec3 tint;
      void main() {
        vec2 q = gl_PointCoord - .5;
        float r = length(q) * 2.;
        float puff = smoothstep(1., .05, r + (texture2D(grain, q * .018 + look.y).r - .5) * .7);
        float alpha = puff * puff * look.x * .13;
        alpha *= seen(2.2);
        gl_FragColor = vec4(tint * alpha, alpha);
      }`,
  });
  const wisps = new THREE.Points(wispGeometry, wispMaterial);
  wisps.frustumCulled = false;
  wisps.renderOrder = 5;
  riding.add(wisps);
  group.add(lamps, jets);

  const point = v3(), aim = v3(), matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), size = v3(), color = new THREE.Color();
  const Y = v3(0, 1, 0);

  /**
   * strobes, beacons: [{ color, level }] by slot. jets: [{ color, level }].
   * collars: [{ color, level, age }]. bursts: [age, power] pairs.
   */
  function update({ root, anchors, height, strobes, beacons, jets: puffs, collars: rings, bursts, trickle, wind, vapour, time, tint, pad }) {
    viewport.value = height / 2;
    riding.position.copy(root.position);
    riding.quaternion.copy(root.quaternion);
    let n = 0;
    const lamp = (anchor, sizeM, source) => {
      if (!anchor || !source || source.level < 0.004) return;
      point.copy(anchor.position).addScaledVector(anchor.out, 0.25).applyQuaternion(root.quaternion);
      lampPlace.setXYZ(n, point.x, point.y, point.z);
      lampLight.setXYZW(n, source.color[0] * source.level, source.color[1] * source.level, source.color[2] * source.level, sizeM);
      n++;
    };
    for (let i = 0; i < strobes.length; i++) lamp(anchors.strobes[i], 1.5, strobes[i]);
    for (let i = 0; i < beacons.length; i++) lamp(anchors.beacons[i], 2.1, beacons[i]);
    lampGeometry.setDrawRange(0, n);
    lampPlace.needsUpdate = lampLight.needsUpdate = true;

    for (let i = 0; i < JETS; i++) {
      const puff = puffs[i], anchor = anchors.jets[i];
      const level = puff?.level ?? 0;
      point.copy(anchor.position).applyQuaternion(root.quaternion);
      aim.copy(anchor.out).applyQuaternion(root.quaternion);
      turn.setFromUnitVectors(Y, aim);
      // On the pad the same valves vent cold vapour, slower and wider.
      const reach = (1.2 + 5.5 * level) * (1 + pad * 1.4);
      matrix.compose(point, turn, size.set(reach * (0.42 + 0.3 * pad), reach, reach * (0.42 + 0.3 * pad)));
      jets.setMatrixAt(i, matrix);
      if (puff) color.setRGB(puff.color[0], puff.color[1], puff.color[2]).multiplyScalar(level * (2.2 - 1.8 * pad));
      else color.setRGB(0, 0, 0);
      jets.setColorAt(i, color);
    }
    jets.instanceMatrix.needsUpdate = true;
    jets.instanceColor.needsUpdate = true;

    collars.forEach((mesh, i) => {
      const ring = rings[i];
      mesh.visible = !!ring && ring.level > 0.01;
      if (!mesh.visible) return;
      const swell = anchors.collar.radius * (1 + 1.5 * Math.min(ring.age, 2.5) + 0.25 * i);
      mesh.position.set(0, anchors.collar.y - 3 * i - 5 * Math.min(ring.age, 2.5), 0);
      mesh.scale.set(swell, anchors.collar.radius * (0.8 + 0.9 * ring.age), swell);
      mesh.material.uniforms.tint.value.setRGB(ring.color[0], ring.color[1], ring.color[2]).multiplyScalar(ring.level * 0.2);
    });

    ice.visible = trickle > 0.01 || bursts.some((value, i) => i % 2 && value > 0.01);
    for (let i = 0; i < BURSTS; i++) iceUniforms.bursts.value[i].set(bursts[i * 2], bursts[i * 2 + 1]);
    iceUniforms.fall.value.set(trickle, wind, time);
    iceUniforms.tint.value.copy(tint).multiplyScalar(2.4);
    wisps.visible = vapour > 0.01;
    wispUniforms.flow.value.set(vapour, wind, time, 0);
    wispUniforms.tint.value.copy(tint);
  }

  function dispose() {
    for (const geometry of [lampGeometry, cone, hoop, iceGeometry, wispGeometry]) geometry.dispose();
    for (const material of [lampMaterial, jetMaterial, iceMaterial, wispMaterial]) material.dispose();
    for (const mesh of collars) mesh.material.dispose();
    jets.dispose();
  }
  return { group, riding, update, dispose };
}
