import * as THREE from "three";
import { at, createBuilder, dice, tau, v3 } from "./build.js";
import { overChunk } from "./film.js";
import { CHANNEL, FINISH, hullMaterial } from "./hull.js";

// The pad: a launch table over a flame trench, an open steel service tower
// with three swing arms, floodlight banks, lightning masts and the tank farm.
// Heights are metres above the vehicle's engine plane; the apron is 12 m below.
export const GROUND = -12;
export const LAMPS = [[74, 30, -58], [-78, 26, -70], [86, 26, 64], [-66, 26, 80]].map(([x, y, z]) => v3(x, y, z));
const STEEL = [0.36, 0.37, 0.39], RED = [0.42, 0.09, 0.045], GREY = [0.3, 0.31, 0.32], DARK = [0.03, 0.03, 0.034], WHITE = [0.68, 0.69, 0.7], YELLOW = [0.7, 0.42, 0.03];
const concrete = { color: [0.34, 0.33, 0.31], rough: 0.85, chan: FINISH.concrete };
const steel = (color, rough = 0.5) => ({ color, metal: 0.35, rough, chan: FINISH.steel });
const pipework = { color: [0.6, 0.61, 0.62], metal: 0.9, rough: 0.32, chan: FINISH.metal };
const TOWER = v3(-18.5, 0, 0), HALF = 4.3;
const ARMS = [[17.5, 10.7], [45.8, 10.9], [62, 10.3]]; // height, and reach to the hull
export const MASTS = [75, 195, 315].map((degrees) => v3(60 * Math.cos(degrees * tau / 360), 0, 60 * Math.sin(degrees * tau / 360)));

function railing(b, corners, y, paint) {
  for (let i = 0; i < corners.length; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % corners.length];
    for (const h of [0.55, 1.1]) b.strut(v3(ax, y + h, az), v3(bx, y + h, bz), 0.03, paint, 4);
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 2));
    for (let k = 0; k < n; k++) b.strut(v3(ax + (bx - ax) * k / n, y, az + (bz - az) * k / n), v3(ax + (bx - ax) * k / n, y + 1.1, az + (bz - az) * k / n), 0.03, paint, 4);
  }
}

function tableGeometry() {
  const b = createBuilder();
  // Launch table with its exhaust opening, on four piers.
  b.lathe([[6.9, -5.6], [11.2, -5.6], [11.2, -2.9], [10.9, -2.6], [6.9, -2.6], [6.9, -5.6]], { ...steel(GREY, 0.6), segments: 8, matrix: at(0, 0, 0, tau / 16) });
  for (let i = 0; i < 16; i++) {
    const a = i * tau / 16;
    b.box([0.3, 2.7, 0.5], at(10.75 * Math.cos(a), -4.2, 10.75 * Math.sin(a), -a), steel(GREY, 0.6));
  }
  for (const x of [-9, 9]) for (const z of [-6.6, 6.6]) {
    b.box([3.6, 6.4, 3.6], at(x, -8.8, z), concrete);
    b.box([4.2, 0.5, 4.2], at(x, -5.8, z), steel(GREY, 0.6));
  }
  // Hold-down arms, tail service masts, hoses and the deluge nozzles.
  for (let i = 0; i < 6; i++) {
    const a = i * tau / 6 + 0.5, c = Math.cos(a), s = Math.sin(a);
    b.box([1.5, 1.4, 1], at(6.6 * c, -1.9, 6.6 * s, -a), steel(YELLOW, 0.5));
    b.box([1.9, 0.45, 0.6], at(5.4 * c, -1.15, 5.4 * s, -a, 0, 0.35), steel(YELLOW, 0.5));
    b.strut(v3(7.1 * c, -2.5, 7.1 * s), v3(5.1 * c, -1.2, 5.1 * s), 0.14, pipework, 8);
  }
  for (const [x, z] of [[8.6, 4.4], [8.6, -4.4], [-8.4, 5.6], [-8.4, -5.6], [2, 9.4], [2, -9.4]]) {
    b.pipe([v3(x, -2.6, z), v3(x, -0.6, z), v3(x * 0.86, 0.2, z * 0.86)], 0.24, { color: WHITE, rough: 0.5 }, 12);
    b.lathe([[0.24, 0], [0.5, 0.5]], { segments: 14, matrix: at(x * 0.86, 0.1, z * 0.86, 0, 0, 0), ...pipework });
  }
  for (const z of [-2.4, 2.4]) {
    b.box([1.8, 6.4, 1.8], at(-8.1, 0.4, z), { color: WHITE, rough: 0.55 });
    b.pipe([v3(-7.2, 2.6, z), v3(-5.6, 2.2, z * 0.7), v3(-3.4, 1.4, z * 0.45)], 0.2, { color: WHITE, rough: 0.5, frost: 1 }, 10);
  }
  railing(b, Array.from({ length: 8 }, (_, i) => [10.7 * Math.cos((i + 0.5) * tau / 8), 10.7 * Math.sin((i + 0.5) * tau / 8)]), -2.6, steel(YELLOW, 0.5));
  // The deflector turns the exhaust along the trench, both ways.
  for (const side of [-1, 1]) b.box([12.4, 0.9, 9.5], at(0, -9.4, side * 3.6, 0, side * 0.62), { color: DARK, metal: 0.6, rough: 0.6, chan: FINISH.concrete });
  for (const x of [-15.6, 15.6]) {
    b.box([1.3, 2.4, 208], at(x, -10.9, 0), concrete);
    for (let z = -100; z <= 100; z += 12.5) b.box([1.8, 2.8, 0.9], at(x, -10.7, z), concrete);
  }
  return b.geometry();
}

function towerGeometry() {
  const b = createBuilder(), red = steel(RED, 0.5), grey = steel(GREY, 0.55);
  b.truss({ x: TOWER.x, z: 0, from: GROUND, to: 96, width: HALF * 2, bay: 6.4, post: 0.34, brace: 0.15, paint: red });
  b.truss({ x: TOWER.x - 1.6, z: 0, from: GROUND, to: 94, width: 2.7, bay: 3.2, post: 0.12, brace: 0.06, paint: grey });
  const rim = [[TOWER.x - HALF - 0.7, -HALF - 0.7], [TOWER.x + HALF + 0.7, -HALF - 0.7], [TOWER.x + HALF + 0.7, HALF + 0.7], [TOWER.x - HALF - 0.7, HALF + 0.7]];
  for (let level = 0; level < 16; level++) {
    const y = -5.6 + level * 6.4;
    // Grated decks with a well for the lift, edge beams and handrails.
    for (const z of [-3.4, 3.4]) b.box([10, 0.16, 3.2], at(TOWER.x, y, z), grey);
    b.box([4.6, 0.16, 3.6], at(TOWER.x + 2.7, y, 0), grey);
    for (const z of [-5, 5]) b.box([10, 0.42, 0.22], at(TOWER.x, y - 0.2, z), red);
    for (const x of [-5, 5]) b.box([0.22, 0.42, 10], at(TOWER.x + x, y - 0.2, 0), red);
    railing(b, rim, y + 0.1, steel(YELLOW, 0.5));
    for (const z of [-3.6, 3.6]) {
      b.box([0.16, 0.3, 1.1], at(TOWER.x + 4.95, y + 3.3, z), { color: DARK, chan: CHANNEL.gantry + level });
      b.box([0.3, 0.12, 1.3], at(TOWER.x + 4.85, y + 3.52, z), grey);
    }
    b.box([1.1, 0.22, 0.16], at(TOWER.x - 2.4, y + 3.3, 4.7), { color: DARK, chan: CHANNEL.window });
    // Stairs zigzag up the far side.
    const flip = level % 2 ? 1 : -1;
    b.box([0.9, 0.12, 7.6], at(TOWER.x - 5.6, y + 3.2, 0, 0, flip * 0.71), grey);
    if (level % 3 === 1) b.box([2.6, 2.4, 2], at(TOWER.x + 1.6, y + 1.3, -3.4), { color: WHITE, rough: 0.6 });
    if (level % 4 === 2) b.box([1.8, 1.9, 1.6], at(TOWER.x + 2.4, y + 1, 3.4), { color: [0.2, 0.26, 0.3], rough: 0.6 });
  }
  // Risers and cable trays climb the face beside the vehicle.
  for (const [z, r, frost] of [[-2.2, 0.26, 0.9], [-1.5, 0.2, 0.9], [1.4, 0.16, 0], [1.9, 0.12, 0], [2.4, 0.12, 0]]) {
    b.strut(v3(TOWER.x + 4.75, GROUND + 0.8, z), v3(TOWER.x + 4.75, z < 0 ? 62 : 90, z), r, frost ? { color: WHITE, rough: 0.5, frost } : pipework, 12);
  }
  b.box([0.3, 100, 0.8], at(TOWER.x + 4.7, 40, 0.2), grey);
  // The crane on the roof, and the lightning rod.
  b.truss({ x: TOWER.x, z: 0, from: 96, to: 104, width: 3, bay: 4, post: 0.16, brace: 0.08, paint: steel(YELLOW, 0.5) });
  for (const z of [-0.8, 0.8]) for (const y of [102.6, 104]) b.strut(v3(TOWER.x - 9, y, z), v3(TOWER.x + 19, y, z), 0.11, steel(YELLOW, 0.5), 6);
  for (let i = 0; i < 14; i++) for (const z of [-0.8, 0.8]) b.strut(v3(TOWER.x - 9 + i * 2, i % 2 ? 104 : 102.6, z), v3(TOWER.x - 7 + i * 2, i % 2 ? 102.6 : 104, z), 0.05, steel(YELLOW, 0.5), 5);
  b.box([3, 2, 2.4], at(TOWER.x - 8, 102.2, 0), concrete);
  b.strut(v3(TOWER.x, 104, 0), v3(TOWER.x, 122, 0), 0.16, { color: WHITE, rough: 0.6 });
  b.ball(v3(TOWER.x, 122.2, 0), 0.3, { color: DARK, chan: CHANNEL.beacon });
  b.ball(v3(TOWER.x + 19, 104.5, 0), 0.26, { color: DARK, chan: CHANNEL.beacon + 1 });
  return b.geometry();
}

function groundsGeometry() {
  const b = createBuilder(), random = dice(51);
  MASTS.forEach((mast, i) => {
    b.truss({ x: mast.x, z: mast.z, from: GROUND, to: 100, width: 3.4, bay: 4.4, post: 0.15, brace: 0.065, paint: steel(WHITE, 0.5), turn: 0.3, taper: 0.55 });
    b.strut(v3(mast.x, 100, mast.z), v3(mast.x, 126, mast.z), 0.14, { color: WHITE, rough: 0.6 });
    b.box([6, 1.2, 6], at(mast.x, GROUND + 0.6, mast.z, 0.3), concrete);
    b.ball(v3(mast.x, 100.6, mast.z), 0.34, { color: DARK, chan: CHANNEL.beacon + 2 + i });
    b.ball(v3(mast.x + 1.6, 44, mast.z), 0.28, { color: DARK, chan: CHANNEL.beacon + 5 + i });
  });
  // Catenary wires join the masts over the vehicle.
  for (let i = 0; i < 3; i++) {
    const a = MASTS[i], c = MASTS[(i + 1) % 3];
    const sag = Array.from({ length: 13 }, (_, k) => v3(a.x + (c.x - a.x) * k / 12, 122 - 10 * Math.sin(k / 12 * Math.PI), a.z + (c.z - a.z) * k / 12));
    b.pipe(sag, 0.05, steel(GREY), 5);
  }
  // Floodlight banks, each turned to face the vehicle.
  for (const lamp of LAMPS) {
    const turn = Math.atan2(lamp.x, lamp.z) + Math.PI;
    b.truss({ x: lamp.x, z: lamp.z, from: GROUND, to: lamp.y - 2.4, width: 2.4, bay: 2.6, post: 0.13, brace: 0.06, paint: steel(GREY), turn: turn, taper: 0.3 });
    b.box([4, 1, 4], at(lamp.x, GROUND + 0.5, lamp.z, turn), concrete);
    const face = at(lamp.x, lamp.y, lamp.z, turn, 0.1);
    for (const y of [-2.1, -0.7, 0.7, 2.1]) b.strut(v3(-4, y, 0).applyMatrix4(face), v3(4, y, 0).applyMatrix4(face), 0.09, steel(GREY), 6);
    for (const x of [-3.9, 0, 3.9]) b.strut(v3(x, -2.6, -0.1).applyMatrix4(face), v3(x, 2.5, -0.1).applyMatrix4(face), 0.1, steel(GREY), 6);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
      const can = face.clone().multiply(at(-3.25 + i * 1.3, -1.4 + j * 1.4, 0, 0, tau / 4));
      b.lathe([[0.2, -0.5], [0.5, 0], [0.55, 0.25]], { segments: 14, matrix: can, ...steel(DARK) });
      b.lathe([[0, 0.12], [0.5, 0.16]], { segments: 14, matrix: can, color: DARK, chan: CHANNEL.flood });
    }
  }
  // Tank farm: oxidiser spheres, fuel bullets, the deluge water tower.
  for (const [x, z] of [[-178, -36], [-206, -58]]) {
    b.ball(v3(x, 0, z), 9.4, { color: WHITE, rough: 0.45, frost: 0.45 }, 22);
    b.torus(9.42, 0, 0.16, steel(GREY), 48);
    for (let i = 0; i < 8; i++) b.strut(v3(x + 8.6 * Math.cos(i * tau / 8), GROUND, z + 8.6 * Math.sin(i * tau / 8)), v3(x + 9 * Math.cos(i * tau / 8), 0, z + 9 * Math.sin(i * tau / 8)), 0.3, steel(WHITE), 10);
  }
  for (const z of [10, 20, 30]) {
    b.lathe([[0, 0], [2.4, 0.5], [3.4, 2], [3.4, 28], [2.4, 29.5], [0, 30]], { smooth: true, segments: 32, matrix: at(-176, -7.4, z, 0, 0, tau / 4), color: WHITE, rough: 0.45 });
    for (const x of [-182, -200]) b.box([1, 2.4, 6], at(x, GROUND + 1.2, z), concrete);
  }
  b.lathe([[2.4, GROUND], [1.3, GROUND + 6], [1.3, 15], [4, 18]], { segments: 28, matrix: at(118, 0, -150), color: WHITE, rough: 0.55 });
  b.lathe(Array.from({ length: 13 }, (_, i) => [9 * Math.sin(i / 12 * Math.PI), 22 - 6 * Math.cos(i / 12 * Math.PI)]), { smooth: true, segments: 40, matrix: at(118, 0, -150), color: WHITE, rough: 0.45 });
  b.lathe([[9.02, 21.2], [9.02, 22.8]], { segments: 40, matrix: at(118, 0, -150), color: RED, rough: 0.5 });
  // Blockhouses with lit windows, and the great hall out along the crawlerway.
  for (const [x, z, w, h, d] of [[-110, -165, 22, 7, 12], [-120, 165, 14, 5, 22], [-40, -200, 30, 6, 14], [150, 140, 12, 5, 12], [-84, 118, 10, 4, 8]]) {
    b.box([w, h, d], at(x, GROUND + h / 2, z), concrete);
    b.box([w + 0.8, 0.4, d + 0.8], at(x, GROUND + h, z), concrete);
    for (let i = 0; i < w / 4; i++) if (random() > 0.3) b.box([1.6, 1, 0.1], at(x - w / 2 + 2 + i * 4, GROUND + h * 0.6, z + (z > 0 ? -1 : 1) * (d / 2 + 0.04)), { color: DARK, chan: CHANNEL.window });
    b.box([2, 1.4, 2], at(x + w * 0.2, GROUND + h + 0.8, z), steel(GREY));
  }
  b.box([110, 118, 90], at(-1500, GROUND + 59, 210), concrete);
  b.box([44, 66, 90], at(-1424, GROUND + 33, 210), concrete);
  for (const z of [186, 210, 234]) b.box([1, 96, 12], at(-1444.4, GROUND + 50, z), { color: DARK, chan: CHANNEL.window });
  // Pipe runs from the farm and the water tower, on sleepers.
  const run = (from, to, r, paint = pipework) => {
    b.strut(from, to, r, paint, 14);
    const n = Math.round(from.distanceTo(to) / 9);
    for (let i = 1; i < n; i++) { const p = from.clone().lerp(to, i / n); b.box([1.2, from.y - GROUND - r, 1.2], at(p.x, GROUND + (from.y - GROUND - r) / 2, p.z), concrete); }
  };
  run(v3(-168, -10.6, -34), v3(-24, -10.6, 7.6), 0.42, { color: WHITE, rough: 0.5, frost: 0.8 });
  run(v3(-168, -10.6, -32.4), v3(-24, -10.6, 9), 0.3);
  run(v3(-172, -10.8, 20), v3(-24, -10.8, -8), 0.36);
  run(v3(116, -10.4, -146), v3(18.5, -10.4, -10), 0.75, { color: [0.2, 0.36, 0.34], rough: 0.5 });
  b.pipe([v3(18.5, -10.4, -10), v3(12, -10.4, -7), v3(11, -4, -5)], 0.6, { color: [0.2, 0.36, 0.34], rough: 0.5 }, 16);
  // Clutter that gives the apron its scale: vans, a tanker, light stands, cones.
  for (const [x, z, turn, w] of [[-58, 34, 0.4, 5.4], [-66, 30, 0.5, 5.4], [-52, -42, 2.6, 9], [44, 52, 1, 5.4]]) {
    b.box([w, 2, 2.1], at(x, GROUND + 1.6, z, turn), { color: WHITE, rough: 0.4 });
    b.box([1.6, 1.5, 2], at(x + (w / 2 + 0.7) * Math.cos(turn), GROUND + 1.35, z - (w / 2 + 0.7) * Math.sin(turn), turn), { color: WHITE, rough: 0.4 });
    b.box([w + 1.6, 0.6, 1.8], at(x, GROUND + 0.5, z, turn), steel(DARK));
  }
  return b.geometry();
}

function armGeometry(reach) {
  const b = createBuilder(), red = steel(RED, 0.5);
  for (const y of [-1.2, 1.2]) for (const z of [-1.1, 1.1]) b.strut(v3(0, y, z), v3(reach - 0.6, y * 0.8, z * 0.8), 0.14, red, 8);
  const bays = Math.round(reach / 1.8);
  for (let i = 0; i <= bays; i++) {
    const x = i / bays * (reach - 0.6), k = 1 - 0.2 * i / bays, next = (i + 1) / bays * (reach - 0.6), kn = 1 - 0.2 * (i + 1) / bays;
    for (const z of [-1.1, 1.1]) b.strut(v3(x, -1.2 * k, z * k), v3(x, 1.2 * k, z * k), 0.07, red, 6);
    for (const y of [-1.2, 1.2]) b.strut(v3(x, y * k, -1.1 * k), v3(x, y * k, 1.1 * k), 0.07, red, 6);
    if (i < bays) for (const z of [-1.1, 1.1]) b.strut(v3(x, (i % 2 ? 1.2 : -1.2) * k, z * k), v3(next, (i % 2 ? -1.2 : 1.2) * kn, z * kn), 0.07, red, 6);
  }
  b.box([reach - 0.6, 0.1, 1.7], at(reach / 2, -1.1, 0), steel(GREY));
  b.box([0.5, 2.2, 2.2], at(reach - 0.4, 0, 0), steel(YELLOW, 0.45));
  b.box([0.3, 1.6, 1.6], at(reach - 0.06, 0, 0), { color: DARK, rough: 0.7, chan: FINISH.quilt });
  // Hoses droop between the tower and the plate.
  for (const [z, r, frost] of [[0.55, 0.15, 0], [-0.1, 0.19, 1], [-0.6, 0.19, 1]]) {
    const hose = Array.from({ length: 9 }, (_, i) => v3(0.4 + (reach - 1) * i / 8, 0.7 - 0.55 * Math.sin(i / 8 * Math.PI), z));
    b.pipe(hose, r, frost ? { color: WHITE, rough: 0.5, frost } : { color: DARK, rough: 0.5 }, 10);
  }
  return b.geometry();
}

// A shaft of floodlight in the damp air: a cone that fades along its
// length and towards its edge, and thickens where mist drifts through.
function beamMaterial(lights, over) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { grain: lights.uniforms.grain, time: lights.uniforms.time, tint: lights.uniforms.lampTint, power: { value: 1 }, ...over },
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
    fragmentShader: /* glsl */`${overChunk}
      varying vec3 place, facing;
      varying float along;
      uniform sampler2D grain;
      uniform vec3 tint;
      uniform float time, power;
      void main() {
        vec3 v = normalize(cameraPosition - place);
        float edge = pow(clamp(abs(dot(normalize(facing), v)), 0., 1.), 2.4);
        float mist = .5 + texture2D(grain, place.xz * .0007 + vec2(time * .0016, place.y * .0009)).r;
        float far = clamp(1. - along, 0., 1.); // 0 at the lamp
        float reach = (1. - far) * (1. - far) * smoothstep(0., .02, far);
        gl_FragColor = vec4(tint * power * edge * mist * reach * .0045 * seen(12.), 1.);
      }`,
  });
}

export function createPad(lights, over) {
  const root = new THREE.Group();
  const material = hullMaterial(lights);
  const mesh = (geometry, skin) => {
    const made = new THREE.Mesh(geometry, skin);
    made.frustumCulled = false;
    return made;
  };
  root.add(mesh(tableGeometry(), material), mesh(towerGeometry(), material), mesh(groundsGeometry(), material));
  const arms = ARMS.map(([y, reach]) => {
    const arm = new THREE.Group();
    arm.position.set(TOWER.x + 4.6, y, 0);
    arm.add(mesh(armGeometry(reach), material));
    root.add(arm);
    return arm;
  });
  // Light in the air is drawn apart from the steelwork, so it casts no shadow.
  const air = new THREE.Group();
  const beam = beamMaterial(lights, over);
  for (const lamp of LAMPS) {
    const target = v3(0, 30, 0);
    const length = lamp.distanceTo(target) * 1.3;
    const cone = new THREE.CylinderGeometry(2.6, 17, length, 40, 1, true);
    cone.translate(0, -length / 2, 0);
    const shaft = mesh(cone, beam);
    shaft.position.copy(lamp);
    shaft.quaternion.setFromUnitVectors(v3(0, -1, 0), target.sub(lamp).normalize());
    air.add(shaft);
  }
  // Two searchlights cross above the vehicle and wander slowly.
  const sweeps = [v3(150, GROUND, 170), v3(-190, GROUND, 230)].map((from) => {
    const cone = new THREE.CylinderGeometry(0.8, 11, 620, 28, 1, true);
    cone.translate(0, -310, 0);
    const shaft = mesh(cone, beam);
    shaft.position.copy(from);
    air.add(shaft);
    return shaft;
  });
  const aim = v3(), down = v3(0, -1, 0);

  /** Place the pad under the vehicle and swing the arms clear before liftoff. */
  function update(state, power) {
    root.position.set(-state.down * 1000, -state.alt * 1000, 0);
    air.position.copy(root.position);
    root.visible = air.visible = state.alt < 9;
    arms.forEach((arm, i) => {
      // The top arm lets go first.
      const swing = THREE.MathUtils.smoothstep(state.arms, 0.12 * (2 - i), 0.72 + 0.14 * (2 - i));
      arm.rotation.y = (i === 1 ? -1 : 1) * swing * 1.72;
    });
    beam.uniforms.power.value = power;
    const t = lights.uniforms.time.value;
    sweeps.forEach((shaft, i) => {
      aim.set(40 * Math.sin(t * 0.11 + i * 2), 190 + 40 * Math.sin(t * 0.07 + i), 40 * Math.cos(t * 0.09 + i * 3)).sub(shaft.position).normalize();
      shaft.quaternion.setFromUnitVectors(down, aim);
    });
    for (let i = 0; i < 4; i++) {
      // The first bank is the key light; the others fill.
      lights.uniforms.lamps.value[i].set(root.position.x + LAMPS[i].x, root.position.y + LAMPS[i].y, root.position.z + LAMPS[i].z, power * [1.7, 0.4, 0.45, 0.5][i]);
    }
  }

  function dispose() {
    material.dispose();
    beam.dispose();
    for (const group of [root, air]) group.traverse((node) => node.geometry?.dispose());
  }
  return { root, air, update, dispose };
}
