import * as THREE from "three";
import { AIR, STRIP } from "./air.js";
import { CONSIST, carAt, trainLength } from "./cast.js";
import { createLocomotive, LAMP, FIREBOX, ASHPAN } from "./locomotive.js";
import { createCarriages, windowAt } from "./carriages.js";
import { createLamps } from "./lamps.js";

const SIGNALS = [[0.2, 1, 0.55], [1, 0.16, 0.1], [1, 0.62, 0.12], [0.62, 0.8, 1], [0.8, 0.4, 1]];
const MOST_LAMPS = 96;

function createMaterials(air) {
  const physical = (options) => air.weather(new THREE.MeshPhysicalMaterial(options));
  const standard = (options) => air.weather(new THREE.MeshStandardMaterial(options));
  return {
    // Wet black iron: a hard clear film over a dull metal.
    iron: physical({ color: 0x0c0d10, metalness: 0.62, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.09 }),
    soot: standard({ color: 0x09090b, metalness: 0.3, roughness: 0.68 }),
    brass: standard({ color: 0xd6a54c, metalness: 1, roughness: 0.23 }),
    copper: standard({ color: 0xcf7742, metalness: 1, roughness: 0.27 }),
    steel: standard({ color: 0xc6cbd3, metalness: 1, roughness: 0.2 }),
    red: physical({ color: 0x86100f, metalness: 0.1, roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.15 }),
    coal: standard({ color: 0x060607, metalness: 0.55, roughness: 0.34, flatShading: true }),
    coach: physical({ color: 0x40090f, metalness: 0.2, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.07 }),
    roof: standard({ color: 0x101216, metalness: 0.25, roughness: 0.46 }),
  };
}

// The headlamp's beam through the mist: a cone that is brightest where we
// look through most of it.
function createBeam(air) {
  const reach = 70;
  const cone = new THREE.ConeGeometry(8.5, reach, 40, 16, true);
  cone.translate(0, -reach / 2, 0).rotateX(Math.PI / 2); // apex at the lamp, opening ahead
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, power: { value: 1 } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 world, norm;
      varying float along;
      void main() {
        along = -position.z / ${reach.toFixed(1)};
        world = (modelMatrix * vec4(position, 1.)).xyz;
        norm = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform float power;
      varying vec3 world, norm;
      varying float along;
      void main() {
        vec3 v = normalize(cameraPosition - world);
        float through = pow(abs(dot(normalize(norm), v)), 1.6);
        float motes = .8 + .4 * (texture2D(grain, world.xz * .012 + vec2(0., clock * .01)).r - .5);
        float fall = (1. - smoothstep(.2, 1., along)) / (1. + 30. * along * along) * smoothstep(0., .01, along);
        vec3 col = vec3(1., .86, .64) * power * through * through * motes * fall * .5;
        gl_FragColor = vec4(col * airClear(world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(cone, material);
  mesh.position.set(LAMP[0], LAMP[1], -LAMP[2] - 0.05);
  mesh.rotation.x = -0.035;
  mesh.frustumCulled = false;
  return mesh;
}

export function createTrain(air) {
  const materials = createMaterials(air);
  const group = new THREE.Group();
  const loco = createLocomotive(materials);
  const cars = createCarriages(materials, air);
  const lamps = createLamps(air, MOST_LAMPS);
  const beam = createBeam(air);
  loco.group.add(beam);
  // The fire lights the cab, the tender front and the smoke above.
  const fire = new THREE.PointLight(0xff6a1c, 0, 26, 1.6);
  fire.position.set(0, 2.9, 5.75);
  loco.group.add(fire);
  // The lens of the headlamp and the mouth of the firebox.
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(60, 50, 34) }));
  lens.position.set(LAMP[0], LAMP[1], -LAMP[2] - 0.022);
  lens.rotation.y = Math.PI;
  const door = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshBasicMaterial({ color: 0xff7a22 }));
  door.scale.set(1.2, 0.8, 1);
  door.position.set(0, 2.75, 5.09);
  const pan = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), new THREE.MeshBasicMaterial({ color: 0xff5a14 }));
  pan.rotation.x = Math.PI / 2;
  pan.position.set(0, 0.675, 3.95);
  loco.group.add(lens, door, pan);
  group.add(loco.group, cars.group, lamps.points);

  let consist = { cars: [], engine: [] };
  const strip = air.strip.image.data;
  const levels = new Float32Array(CONSIST.windows);
  const pose = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  const seeds = Float32Array.from({ length: 1024 }, (_, i) => (Math.sin(i * 12.9898) * 43758.5453) % 1).map(Math.abs);

  function stand(route, front, back, target) {
    const pa = route.place(front), pb = route.place(back);
    a.set(pa.x, 0, pa.z);
    b.set(pb.x, 0, pb.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    quaternion.setFromAxisAngle(up, yaw);
    return target.compose(p.copy(a).add(b).multiplyScalar(0.5), quaternion, one);
  }

  function update(state) {
    const { route, score, step, sps, front, going, calm, time } = state;
    const u = air.uniforms;
    const length = trainLength(consist.cars.length);
    const part = (slot, read = "level", at = step) => {
      let most = 0;
      for (const e of consist.engine) if (e.slot === slot) most = Math.max(most, score.parts[e.track]?.[read](at) ?? 0);
      return most;
    };

    // Engine and tender ride as one, on the leading bogie and the tender's middle.
    const head = front - CONSIST.axle;
    stand(route, head + 5.35, head - 10.45, pose);
    loco.group.matrix.copy(pose);
    loco.group.matrix.decompose(loco.group.position, loco.group.quaternion, loco.group.scale);
    loco.group.translateZ(-2.55); // from the midpoint of those two to the main axle
    loco.group.updateMatrixWorld(true);
    loco.turn(step);

    // The fire breathes with the lowest notes and with what is heard.
    const stoked = Math.max(part("fire"), 0.75 * score.low(step), 0.6 * part("plume"));
    const glow = going * Math.min(1.4, 0.22 + 1.1 * Math.max(stoked, 0.85 * state.low)) + (1 - going) * 0.2;
    const flicker = 0.9 + 0.1 * Math.sin(time * 17) * Math.sin(time * 7.3);
    fire.intensity = (calm ? 22 : 9 + 52 * glow) * flicker;
    door.material.color.setRGB(30 * glow + 4, 9 * glow + 0.8, 1.6 * glow * glow);
    pan.material.color.setRGB(16 * glow * glow + 0.6, 3.6 * glow * glow + 0.1, 0.5 * glow * glow);
    u.fire.value.set(...ASHPAN).setZ(-ASHPAN[2]).applyMatrix4(loco.group.matrixWorld);
    u.fireLight.value.setRGB(1, 0.36, 0.08).multiplyScalar(4 + 46 * glow * glow);
    u.lamp.value.set(LAMP[0], LAMP[1], -LAMP[2]).applyMatrix4(loco.group.matrixWorld);
    u.lampDir.value.set(0, -0.035, -1).transformDirection(loco.group.matrixWorld);
    state.fire = glow;

    // The light along the train, for the land beside it.
    strip.fill(0);
    const zFront = route.place(front).z, zTail = route.place(front - length - 3).z;
    u.stripRange.value.set(zFront, 1 / (zTail - zFront));
    const shine = (z, r, g, bl, k) => {
      const at = ((z - zFront) / (zTail - zFront)) * STRIP - 0.5;
      const i = Math.floor(at), t = at - i;
      for (const [j, w] of [[i, 1 - t], [i + 1, t]]) {
        if (j < 0 || j >= STRIP) continue;
        strip[j * 4] += r * k * w;
        strip[j * 4 + 1] += g * k * w;
        strip[j * 4 + 2] += bl * k * w;
      }
    };
    shine(u.fire.value.z, 1, 0.34, 0.07, 6 + 60 * glow * glow);

    lamps.begin();
    const mark = (x, y, z, matrix, r, g, bl, size) => lamps.add(p.set(x, y, z).applyMatrix4(matrix), r, g, bl, size);
    const lit = u.lampPower.value;
    mark(LAMP[0], LAMP[1], -LAMP[2] - 0.06, loco.group.matrixWorld, 8 * lit, 6.6 * lit, 4.4 * lit, 1.1);
    for (const s of [1, -1]) mark(s * 0.86, 1.92, -7.9, loco.group.matrixWorld, 2.4, 2, 1.4, 0.3);

    // Carriages, their windows and the lamps between them.
    const signals = consist.engine.filter((e) => e.slot === "lamps");
    consist.cars.forEach((car, i) => {
      const centre = front - carAt(i);
      stand(route, centre + 6.9, centre - 6.9, pose);
      cars.place(i, pose);
      levels.fill(0);
      for (const { track, from, to } of car.parts) score.parts[track]?.windows(step, levels, from, to);
      const [r, g, bl] = car.color;
      const rest = car.kind === "coach" ? 0.11 : 0.02;
      let sum = 0;
      for (let w = 0; w < CONSIST.windows; w++) {
        const shuttered = car.kind !== "coach" && w % 3 !== 1;
        const level = shuttered ? 0 : rest + (calm ? 0.5 : 1) * 5.2 * levels[w] ** 1.5;
        sum += levels[w];
        for (const side of [0, 1]) {
          const k = ((i * CONSIST.windows + w) * 2 + side) * 4;
          cars.glow[k] = r * level;
          cars.glow[k + 1] = g * level;
          cars.glow[k + 2] = bl * level;
          cars.glow[k + 3] = seeds[(i * 37 + w * 2 + side) % 1024];
        }
        if (level > 0.02) shine(p.set(0, 0, -windowAt(w)).applyMatrix4(pose).z, r, g, bl, level * 2.6);
      }
      // A marker lamp on the roof shows whose carriage this is from far off.
      if (car.kind === "coach") mark(0, 4.16, -9.4, pose, r * (0.25 + 5 * sum), g * (0.25 + 5 * sum), bl * (0.25 + 5 * sum), 0.34);
      // Hand lamps on the gangway, flashed by the small percussion in turn.
      const signal = signals.length ? signals[i % signals.length] : null;
      const hit = signal ? score.parts[signal.track].attack(step - i * 0.35) : 0;
      const [sr, sg, sb] = signal ? SIGNALS[signal.variant % SIGNALS.length] : [1, 0.6, 0.25];
      const flash = signal ? 0.05 + 9 * hit * hit : 0.12;
      for (const s of [1, -1]) mark(s * 1.2, 2.5, -10.25, pose, sr * flash, sg * flash, sb * flash, 0.26 + 0.3 * hit);
      if (signal && hit > 0.05) shine(p.set(0, 0, -10.25).applyMatrix4(pose).z, sr, sg, sb, 5 * hit * hit);
      if (car.kind === "brake") {
        mark(0, 1.5, 10.3, pose, 9, 0.5, 0.3, 0.42);
        for (const s of [1, -1]) mark(s * 1.25, 2.9, 10.1, pose, 3.2, 0.2, 0.12, 0.26);
        shine(p.set(0, 0, 10.3).applyMatrix4(pose).z, 1, 0.06, 0.03, 2.4);
      }
    });
    cars.commit(consist.cars.length);
    lamps.commit(state.pixels ?? 720);

    // Rail joints: each hi-hat sends a ring back along the rails (a second
    // hat sends its own forward from the tail).
    const joints = consist.engine.filter((e) => e.slot === "joints");
    if (joints.length && going > 0.01) {
      for (let i = 0; i < STRIP; i++) {
        const behind = (i / STRIP) * length;
        let ring = 0;
        joints.forEach(({ track, variant }) => {
          const run = variant % 2 ? length - behind : behind;
          ring = Math.max(ring, score.parts[track].attack(step - run / 240 / sps));
        });
        // Brightest at the wheels: bogies sit either side of each coupling.
        const wheel = 0.3 + 0.7 * Math.max(0, Math.cos(((behind - CONSIST.first + CONSIST.pitch / 2) / CONSIST.pitch) * 6.2832)) ** 2;
        strip[i * 4 + 3] = going * ring * ring * wheel * (calm ? 0.4 : 1);
      }
    }
    air.strip.needsUpdate = true;
    beam.material.uniforms.power.value = lit * (0.55 + 0.9 * (state.murk ?? 0));
  }

  return {
    group, loco,
    board(next) { consist = next; },
    update,
    dispose() { cars.dispose(); },
  };
}
