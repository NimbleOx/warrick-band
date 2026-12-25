import * as THREE from "three";
import { at, createBuilder, tau, v3 } from "./build.js";
import { CHANNEL, hullMaterial } from "./hull.js";

// The pad: a launch table over a flame trench, a service tower with three
// swing arms, floodlight masts, lightning masts and the tank farm. Heights
// are metres above the vehicle's engine plane; the apron is 12 m below it.
export const GROUND = -12;
export const LAMPS = [[82, 26, 66], [-76, 26, 72], [84, 26, -62], [-70, 26, -78]].map(([x, y, z]) => v3(x, y, z));
const CONCRETE = [0.2, 0.2, 0.19], STEEL = [0.2, 0.2, 0.21], RUST = [0.16, 0.1, 0.07], DARK = [0.03, 0.03, 0.034];
const WHITE = [0.6, 0.61, 0.62], RED = [0.42, 0.07, 0.04];
const TOWER = v3(-18.5, 0, 0);
const ARMS = [[17.5, 10.7], [45.8, 10.9], [62, 10.3]]; // height, and reach to the hull
export const MASTS = [75, 195, 315].map((degrees) => v3(60 * Math.cos(degrees * tau / 360), 0, 60 * Math.sin(degrees * tau / 360)));

function solids() {
  const b = createBuilder();
  const concrete = { color: CONCRETE, rough: 0.92 };
  // Launch table with its exhaust opening, on four piers.
  b.lathe([[6.7, -5.5], [10.6, -5.5], [10.6, -2.5], [6.7, -2.5], [6.7, -5.5]], { ...concrete, segments: 8, matrix: at(0, 0, 0, tau / 16) });
  for (const x of [-9, 9]) for (const z of [-6.2, 6.2]) b.box([3.4, 6.6, 3.4], at(x, -8.8, z), concrete);
  for (const { x, z } of Array.from({ length: 6 }, (_, i) => ({ x: 4.4 * Math.cos(i * tau / 6 + 0.5), z: 4.4 * Math.sin(i * tau / 6 + 0.5) }))) {
    b.box([0.9, 1.5, 0.9], at(x * 1.5, -1.9, z * 1.5), { color: STEEL, metal: 0.7, rough: 0.5 });
  }
  // The deflector turns the exhaust along the trench, both ways.
  for (const side of [-1, 1]) b.box([12.4, 0.9, 9.5], at(0, -9.4, side * 3.6, 0, side * 0.62), { color: DARK, metal: 0.6, rough: 0.7 });
  for (const x of [-15.6, 15.6]) b.box([1.3, 2.4, 228], at(x, -10.9, 0), concrete);
  // Tower core, level decks and the lights on each level that face the vehicle.
  b.box([3.6, 102, 3.6], at(TOWER.x - 1.6, 39, 0), { color: [0.09, 0.09, 0.1], rough: 0.8 });
  for (let level = 0; level < 16; level++) {
    const y = -7 + level * 6.4;
    b.box([9.6, 0.3, 9.6], at(TOWER.x, y, 0), { color: STEEL, metal: 0.5, rough: 0.7 });
    for (const z of [-3.6, 3.6]) {
      b.box([0.3, 0.5, 0.9], at(TOWER.x + 4.75, y + 2.6, z), { color: DARK, chan: CHANNEL.gantry + level });
    }
    b.box([0.25, 1.1, 0.5], at(TOWER.x - 3.4, y + 2.2, 4.76), { color: DARK, chan: CHANNEL.window });
  }
  b.strut(v3(TOWER.x, 91, 0), v3(TOWER.x, 118, 0), 0.35, { color: RED, rough: 0.6 });
  b.box([0.7, 0.7, 0.7], at(TOWER.x, 118.3, 0), { color: DARK, chan: CHANNEL.beacon });
  b.box([0.6, 0.6, 0.6], at(TOWER.x + 4.4, 92, 4.4), { color: DARK, chan: CHANNEL.beacon + 1 });
  MASTS.forEach((mast, i) => {
    b.strut(v3(mast.x, 96, mast.z), v3(mast.x, 126, mast.z), 0.22, { color: WHITE, rough: 0.6 });
    b.box([0.7, 0.7, 0.7], at(mast.x, 96.4, mast.z), { color: DARK, chan: CHANNEL.beacon + 2 + i });
    b.box([0.6, 0.6, 0.6], at(mast.x, 44, mast.z), { color: DARK, chan: CHANNEL.beacon + 5 + i });
  });
  // Floodlight banks, each turned to face the vehicle.
  for (const lamp of LAMPS) {
    const turn = Math.atan2(lamp.x, lamp.z) + Math.PI;
    b.box([7, 4, 0.9], at(lamp.x, lamp.y, lamp.z, turn, 0.1), { color: DARK, rough: 0.6 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      const face = at(lamp.x, lamp.y, lamp.z, turn, 0.1).multiply(at(-2.4 + i * 1.6, -0.85 + j * 1.7, 0.5));
      b.box([1.2, 1.2, 0.12], face, { color: DARK, chan: CHANNEL.flood });
    }
  }
  // Tank farm: an oxidiser sphere, two fuel tanks, the deluge water tower.
  const ball = (radius) => [0, 0.12, 0.25, 0.38, 0.5, 0.62, 0.75, 0.88, 1].map((t) => [radius * Math.sin(t * Math.PI), -radius * Math.cos(t * Math.PI)]);
  b.lathe(ball(9), { smooth: true, segments: 28, matrix: at(-178, 0, -36), color: WHITE, rough: 0.5, frost: 0.5 });
  for (let i = 0; i < 6; i++) b.strut(v3(-178 + 7 * Math.cos(i), GROUND, -36 + 7 * Math.sin(i)), v3(-178 + 7.6 * Math.cos(i), -2, -36 + 7.6 * Math.sin(i)), 0.3, { color: STEEL, metal: 0.6 });
  for (const z of [10, 24]) {
    const lying = at(-176, -7.4, z, 0, 0, tau / 4);
    b.lathe([[0, 0], [3.4, 0.6], [3.4, 27.4], [0, 28]], { segments: 20, matrix: lying, color: WHITE, rough: 0.55 });
  }
  b.strut(v3(72, GROUND, -98), v3(72, 16, -98), 1.3, { color: WHITE, rough: 0.6 });
  b.lathe(ball(8).map(([r, y]) => [r, y * 0.62]), { smooth: true, segments: 24, matrix: at(72, 20, -98), color: WHITE, rough: 0.5 });
  b.lathe([[8.02, -0.7], [8.02, 0.7]], { segments: 24, matrix: at(72, 20, -98), color: RED, rough: 0.5 });
  for (const [x, z, w, h, d] of [[-110, -165, 22, 7, 12], [-120, 165, 14, 5, 22], [-40, -200, 30, 6, 14], [130, 130, 12, 5, 12]]) {
    b.box([w, h, d], at(x, GROUND + h / 2, z), { color: [0.13, 0.13, 0.13], rough: 0.9 });
    b.box([w * 0.5, 0.8, 0.2], at(x, GROUND + h * 0.6, z + d / 2 + 0.05), { color: DARK, chan: CHANNEL.window });
  }
  // Pipe runs from the farm and the water tower to the table.
  const pipe = { color: STEEL, metal: 0.75, rough: 0.4 };
  b.strut(v3(-170, -11.2, -34), v3(-22, -11.2, 7), 0.42, pipe);
  b.strut(v3(-22, -11.2, 7), v3(-17, -4, 5.5), 0.42, pipe);
  b.strut(v3(-176, -11.2, 17), v3(-24, -11.2, -6), 0.36, pipe);
  b.strut(v3(72, -11.2, -92), v3(17.5, -11.2, -10), 0.6, pipe);
  b.strut(v3(17.5, -11.2, -10), v3(11, -6, -6), 0.6, pipe);
  return b.geometry();
}

function steelwork() {
  const b = createBuilder();
  const paint = { color: RUST, metal: 0.5, rough: 0.6, chan: -2 };
  b.box([9, 104, 9], at(TOWER.x, 40, 0), paint);
  for (const lamp of LAMPS) b.box([2.4, lamp.y - GROUND - 2, 2.4], at(lamp.x, (lamp.y + GROUND - 2) / 2, lamp.z, 0.6), { ...paint, color: STEEL });
  for (const mast of MASTS) b.box([3, 108, 3], at(mast.x, GROUND + 54, mast.z, 0.3), { ...paint, color: WHITE, grid: 0.8 });
  return b.geometry();
}

function armGeometry(reach) {
  const b = createBuilder();
  b.box([reach, 2.6, 2.6], at(reach / 2, 0, 0), { color: RUST, metal: 0.5, rough: 0.6, chan: -2, grid: 1.6 });
  return b.geometry();
}

function armTip(reach) {
  const b = createBuilder();
  b.box([0.7, 2.2, 2.2], at(reach - 0.3, 0, 0), { color: DARK, metal: 0.6, rough: 0.5 });
  b.box([reach - 1, 0.25, 1.6], at(reach / 2, -1.25, 0), { color: STEEL, metal: 0.5, rough: 0.7 });
  b.strut(v3(1, 0.6, 0.9), v3(reach - 0.6, 0.2, 0.9), 0.16, { color: DARK, rough: 0.5 });
  b.strut(v3(1, 0.6, -0.9), v3(reach - 0.6, 0.2, -0.9), 0.2, { color: WHITE, rough: 0.5, frost: 1 });
  return b.geometry();
}

// A shaft of floodlight in the damp air: a cone that fades along its
// length and towards its edge, and thickens where mist drifts through.
function beamMaterial(lights) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { grain: lights.uniforms.grain, time: lights.uniforms.time, tint: lights.uniforms.lampTint, power: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec3 place, facing;
      varying float along;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        place = world.xyz;
        facing = mat3(modelMatrix) * normal;
        along = uv.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 place, facing;
      varying float along;
      uniform sampler2D grain;
      uniform vec3 tint;
      uniform float time, power;
      void main() {
        vec3 v = normalize(cameraPosition - place);
        float edge = pow(abs(dot(normalize(facing), v)), 2.2);
        float mist = .55 + .9 * texture2D(grain, place.xz * .0007 + vec2(time * .0016, place.y * .0009)).r;
        float far = 1. - along; // 0 at the lamp
        float reach = (1. - far) * (1. - far) * smoothstep(0., .02, far);
        gl_FragColor = vec4(tint * power * edge * mist * reach * .006, 1.);
      }`,
  });
}

export function createPad(lights) {
  const root = new THREE.Group();
  const material = hullMaterial(lights);
  const lattice = hullMaterial(lights, { lattice: true });
  const mesh = (geometry, skin) => {
    const made = new THREE.Mesh(geometry, skin);
    made.frustumCulled = false;
    return made;
  };
  root.add(mesh(solids(), material), mesh(steelwork(), lattice));
  const arms = ARMS.map(([y, reach]) => {
    const arm = new THREE.Group();
    arm.position.set(TOWER.x + 4.6, y, 0);
    arm.add(mesh(armGeometry(reach), lattice), mesh(armTip(reach), material));
    root.add(arm);
    return arm;
  });
  const beam = beamMaterial(lights);
  for (const lamp of LAMPS) {
    const target = v3(0, 30, 0);
    const length = lamp.distanceTo(target) * 1.25;
    const cone = new THREE.CylinderGeometry(1.4, 15, length, 28, 1, true);
    cone.translate(0, -length / 2, 0);
    const shaft = mesh(cone, beam);
    shaft.position.copy(lamp);
    shaft.quaternion.setFromUnitVectors(v3(0, -1, 0), target.sub(lamp).normalize());
    root.add(shaft);
  }

  // Two searchlights cross above the vehicle and wander slowly.
  const sweeps = [v3(150, GROUND, 170), v3(-190, GROUND, -130)].map((from) => {
    const cone = new THREE.CylinderGeometry(0.8, 9, 460, 20, 1, true);
    cone.translate(0, -230, 0);
    const shaft = mesh(cone, beam);
    shaft.position.copy(from);
    root.add(shaft);
    return shaft;
  });
  const aim = v3(), down = v3(0, -1, 0);

  /** Place the pad under the vehicle and swing the arms clear before liftoff. */
  function update(state, power) {
    root.position.set(-state.down * 1000, -state.alt * 1000, 0);
    root.visible = state.alt < 9;
    arms.forEach((arm, i) => {
      // The top arm lets go first.
      const swing = THREE.MathUtils.smoothstep(state.arms, 0.12 * (2 - i), 0.72 + 0.14 * (2 - i));
      arm.rotation.y = (i === 1 ? -1 : 1) * swing * 1.72;
    });
    beam.uniforms.power.value = power;
    const t = lights.uniforms.time.value;
    sweeps.forEach((shaft, i) => {
      aim.set(30 * Math.sin(t * 0.11 + i * 2), 130 + 30 * Math.sin(t * 0.07 + i), 30 * Math.cos(t * 0.09 + i * 3)).sub(shaft.position).normalize();
      shaft.quaternion.setFromUnitVectors(down, aim);
    });
    for (let i = 0; i < 4; i++) {
      lights.uniforms.lamps.value[i].set(root.position.x + LAMPS[i].x, root.position.y + LAMPS[i].y, root.position.z + LAMPS[i].z, power);
    }
  }

  function dispose() {
    material.dispose();
    lattice.dispose();
    beam.dispose();
    root.traverse((node) => node.geometry?.dispose());
  }
  return { root, update, dispose };
}
