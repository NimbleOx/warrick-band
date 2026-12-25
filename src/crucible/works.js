import * as THREE from "three";
import { HALL } from "./cast.js";
import { clamp, damp, forge, tau } from "./kit.js";
import { lighting } from "./light.js";

const { sin, cos, exp, min, max, PI } = Math;
const smooth = (x, a = 0, b = 1) => (x = clamp((x - a) / (b - a), 0, 1)) * x * (3 - 2 * x);

// Warm colours only, but a different warmth for each family: brass pours
// gold, strings draw rose wire, mallets ring pale yellow, pads burn deep red.
const HUES = {
  ladle: [[1, 0.8, 0.46], [1, 0.68, 0.34], [1, 0.88, 0.6]],
  wire: [[1, 0.6, 0.5], [1, 0.74, 0.62], [1, 0.5, 0.42]],
  ingots: [[1, 0.93, 0.74], [1, 0.84, 0.56], [0.96, 0.96, 0.86]],
  furnace: [[1, 0.4, 0.2], [1, 0.5, 0.3], [0.95, 0.33, 0.24]],
  flue: [[0.86, 0.92, 1], [1, 0.9, 0.74], [0.8, 0.95, 0.95]],
  tap: [[1, 0.7, 0.42], [1, 0.58, 0.28], [1, 0.78, 0.5]],
  fall: [[1, 0.76, 0.5], [1, 0.66, 0.42]],
  wheel: [[1, 0.6, 0.34], [1, 0.7, 0.44]],
  hammer: [[1, 0.8, 0.55], [1, 0.72, 0.5]],
  anvil: [[1, 0.9, 0.74], [1, 0.82, 0.66]],
  chain: [[1, 0.76, 0.5], [1, 0.84, 0.6]],
  valve: [[1, 0.86, 0.72], [0.95, 0.9, 0.84]],
  rivet: [[0.88, 0.94, 1], [1, 0.92, 0.8]],
};

// Molten metal in the air: every pour in the hall is one instance of a
// tube bent along the path a falling stream takes.
function createStreams(light, capacity) {
  const tube = new THREE.CylinderGeometry(1, 1, 1, 9, 22, true).translate(0, 0.5, 0);
  const geometry = new THREE.InstancedBufferGeometry().copy(tube);
  tube.dispose();
  const from = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const flow = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const form = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("from", from).setAttribute("flow", flow).setAttribute("form", form);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: light,
    vertexShader: /* glsl */`
      attribute vec3 from;
      attribute vec4 flow, form; // (vx, vz, drop, width) and (owner, flatness, amount, glow)
      varying vec3 world, hue;
      varying vec2 along;
      varying float amount;
      #define TRACKS ${light.signal.value.length}
      uniform vec4 signal[TRACKS];
      uniform vec3 tint[TRACKS];
      uniform float clock;
      void main() {
        vec4 s = signal[int(form.x)];
        float t = position.y;
        float span = sqrt(2. * flow.z / 16.);
        float fell = t * span;
        vec3 centre = from + vec3(flow.x, 0., flow.y) * fell - vec3(0., 8. * fell * fell, 0.);
        // The stream necks down as it speeds up and each new note sends a
        // swell down it.
        float pulse = exp(-pow((t - fract(clock * .9 + form.x * .37)) * 5., 2.));
        float w = flow.w * form.z * (1. - .5 * t) * (1. + .45 * s.y * pulse + .12 * sin(t * 31. - clock * 17.));
        vec2 side = normalize(vec2(flow.x, flow.y) + vec2(1e-3, 0.));
        vec3 across = vec3(-side.y, 0., side.x) * form.y, ahead = vec3(side.x, 0., side.y);
        world = centre + (across * position.x + ahead * position.z) * w;
        hue = tint[int(form.x)];
        along = vec2(t * flow.z, atan(position.x, position.z));
        amount = form.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 world, hue;
      varying vec2 along;
      varying float amount;
      ${lighting}
      void main() {
        float streak = texture(field, vec3(along.y * .4, along.x * .11 - clock * 1.9, clock * .05)).r;
        float t = .52 + .2 * amount + .2 * streak;
        gl_FragColor = vec4(haze(hue * fire(t) * (.7 + .4 * amount), world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let count = 0;
  return {
    mesh,
    begin() { count = 0; },
    /** A pour from `at`, moving sideways at (vx, vz), falling `drop` metres. */
    pour(at, vx, vz, drop, width, owner, amount, flat = 1) {
      if (count >= capacity || amount < 0.004 || drop <= 0) return;
      from.setXYZ(count, at.x, at.y, at.z);
      flow.setXYZW(count, vx, vz, drop, width);
      form.setXYZW(count, owner, flat, min(1, 0.25 + amount), amount);
      count++;
    },
    end() {
      geometry.instanceCount = count;
      from.needsUpdate = flow.needsUpdate = form.needsUpdate = true;
    },
  };
}

// Burning gas over the stacks: a teardrop that leans and flickers.
function createFlames(light, capacity) {
  const cone = new THREE.CylinderGeometry(1, 1, 1, 10, 12, true).translate(0, 0.5, 0);
  const geometry = new THREE.InstancedBufferGeometry().copy(cone);
  cone.dispose();
  const base = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const size = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("base", base).setAttribute("size", size);
  geometry.instanceCount = 0;
  const material = new THREE.ShaderMaterial({
    uniforms: light,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 base, size; // (x, y, z, seed) and (height, width, owner, power)
      varying vec3 hue;
      varying vec2 where;
      varying float power, rim;
      #define TRACKS ${light.signal.value.length}
      uniform vec3 tint[TRACKS];
      uniform highp sampler3D field;
      uniform float clock;
      void main() {
        float t = position.y;
        // Fat just above the lip, drawn out to a point.
        float girth = size.y * (.35 + 1.5 * t) * pow(max(1e-4, 1. - t), 1.25) * 2.2;
        vec3 sway = texture(field, vec3(base.w * 7.3, t * .6 - clock * 1.6, clock * .21)).rgb - .5;
        vec3 at = base.xyz + vec3(position.x * girth, t * size.x, position.z * girth) + vec3(sway.x, 0., sway.z) * t * t * size.x * .5;
        hue = tint[int(size.z)];
        where = vec2(t, base.w);
        power = size.w;
        vec3 n = normalize(mat3(viewMatrix) * vec3(position.x, .3, position.z));
        rim = abs(n.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 hue;
      varying vec2 where;
      varying float power, rim;
      uniform highp sampler3D field;
      uniform float clock;
      void main() {
        float t = where.x;
        float lick = texture(field, vec3(where.y * 3.1 + gl_FragCoord.x * .004, t * 1.3 - clock * 2.3, clock * .3)).g;
        float body = pow(max(rim, 1e-4), 1.6) * (1. - smoothstep(.25, 1., t + .45 * lick)) * smoothstep(0., .05, t);
        // Blue where the gas leaves the pipe, then yellow, then red at the tip.
        vec3 col = mix(vec3(.2, .45, 1.5), mix(vec3(2., .95, .22), vec3(1.5, .26, .03), smoothstep(.2, .9, t)), smoothstep(.02, .2, t));
        gl_FragColor = vec4(col * hue * body * (.2 + .7 * power), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  let count = 0;
  return {
    mesh,
    begin() { count = 0; },
    burn(at, height, width, owner, power, seed) {
      if (count >= capacity || height < 0.03) return;
      base.setXYZW(count, at.x, at.y, at.z, seed);
      size.setXYZW(count, height, width, owner, power);
      count++;
    },
    end() {
      geometry.instanceCount = count;
      base.needsUpdate = size.needsUpdate = true;
    },
  };
}

// How far a ram is lifted between two blows: up smartly after the last one,
// then let go in time to land exactly on the next.
export function stroke(since, until, height, rise = 0.5, gravity = 60) {
  const up = height * smooth(since, 0.04, 0.04 + rise);
  const down = 0.5 * gravity * until * until;
  return min(up, down, height);
}

const Y = new THREE.Vector3(0, 1, 0);
const SMALLER = new Set(["ladle", "tap", "wire", "ingots", "furnace", "flue", "hammer", "anvil"]);
// A fire's light is redder than the fire looks.
const HOT_LIGHT = new THREE.Vector3(1, 0.5, 0.2);

export function createWorks(scene, light, iron) {
  const root = new THREE.Group();
  scene.add(root);
  const streams = createStreams(light, 72);
  const flames = createFlames(light, 96);
  scene.add(streams.mesh, flames.mesh);
  let machines = [];

  function clear() {
    for (const node of [...root.children]) {
      node.traverse((child) => child.geometry?.dispose());
      root.remove(node);
    }
    machines = [];
    streams.begin();
    streams.end();
    flames.begin();
    flames.end();
  }

  /** Build one machine per placement from cast.js. */
  function cast(places) {
    clear();
    const f = forge(); // everything that never moves, in one draw
    for (const place of places) {
      if (!place) continue;
      const { index, family, slot } = place;
      const owner = min(index, light.signal.value.length - 1);
      const hue = HUES[family][slot % HUES[family].length];
      light.tint.value[owner].set(...hue);
      const yaw = place.yaw;
      const site = new THREE.Vector3(place.x, place.y, place.z);
      // The terrace machines are drawn a little under life size so the bell
      // stays the biggest thing in the hall.
      const S = SMALLER.has(family) ? 0.8 : 1;
      const group = new THREE.Group();
      group.position.copy(site);
      group.rotation.y = yaw;
      group.scale.setScalar(S);
      root.add(group);
      const toWorld = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).multiplyScalar(S).applyAxisAngle(Y, yaw).add(site);
      const part = (build) => {
        const m = forge().paint({ owner });
        build(m);
        const mesh = new THREE.Mesh(m.build(), iron);
        group.add(mesh);
        return mesh;
      };
      const machine = {
        place, family, owner, hue, name: place.name, group, toWorld,
        anchor: toWorld(0, 4, 0), radius: 3, reach: 18, lamp: [0.1, 1, 0.8],
        level: 0, attack: 0, pitch: 0, sparks: null, dust: null, steam: null, foot: null,
        update() {},
      };
      f.push([site.x, site.y, site.z], [0, yaw, 0], S).paint({ owner });
      BUILD[family]({ f, part, machine, place, toWorld, owner, streams, flames, S });
      f.pop();
      machines.push(machine);
    }
    if (!f.empty) root.add(new THREE.Mesh(f.build(), iron));
    return machines;
  }

  // A tub at the foot of the terrace catches the pour and feeds the runner.
  function basin({ f, machine, toWorld, place, S }, z = 0) {
    // How far below this machine's lip the next floor is.
    const tier = HALL.tiers[place.tier];
    const step = tier ? tier.y - (place.tier ? HALL.tiers[place.tier - 1].y : 0) : place.y - HALL.tiers[2].y;
    const down = -step / S;
    f.post(1.25, 1.45, 0.55, [1.5, down, z], undefined, 14);
    f.add(new THREE.CircleGeometry(1.25, 14).rotateX(-PI / 2), [1.5, down + 0.57, z], undefined, undefined, { heat: [0.1, 0.65, 0.5] });
    machine.foot = toWorld(1.5, 0, z);
    return down + 0.5;
  }
  // The gallery stations stand on an iron deck bracketed off the wall.
  function deck({ f, place }) {
    if (place.tier < 3) return;
    f.box(9.5, 0.35, 7.4, [-3.5, -0.18, 0]);
    for (const z of [-3.2, 3.2]) f.beam([0.8, -0.3, z], [-7.5, -5.5, z], 0.3);
    for (let z = -3.5; z <= 3.5; z += 1.4) f.box(0.08, 1.1, 0.08, [1.2, 0.55, z]);
    f.box(0.1, 0.1, 7.2, [1.2, 1.1, 0]);
  }

  const BUILD = {
    // Brass: a ladle on a travelling hoist. Pitch sets how high it hangs,
    // and so how far the metal falls.
    ladle(ctx) {
      const { f, part, machine, toWorld, owner, S } = ctx;
      deck(ctx);
      for (const z of [-2.5, 2.5]) {
        f.post(0.3, 0.24, 13.6, [-3.2, 0, z], undefined, 8);
        f.beam([-3.2, 9.5, z], [-3.2, 13.5, z * 0.3], 0.22);
        f.beam([-3.2, 0, z], [-5.4, 6, z], 0.24);
      }
      f.box(0.6, 0.7, 5.8, [-3.2, 13.7, 0]);
      f.beam([-5, 14.2, 0], [2.4, 14.2, 0], 0.55, 0.75);
      f.beam([-5, 14.2, 0], [-6.2, 0, 0], 0.28);
      f.box(1.1, 0.6, 1.7, [1.35, 13.75, 0]);
      const floor = basin(ctx);
      const rods = part((m) => {
        for (const z of [-1.5, 1.5]) m.box(0.11, 1, 0.11, [0, -0.5, z]);
      });
      rods.position.set(1.35, 13.5, 0);
      const ladle = part((m) => {
        m.post(1.02, 1.42, 2.4, [0, -1.25, 0], undefined, 16);
        m.ring(1.42, 0.11, [0, 1.15, 0], [PI / 2, 0, 0]);
        m.ring(1.2, 0.09, [0, -0.3, 0], [PI / 2, 0, 0]);
        m.box(0.2, 0.2, 3.3, [0, 0, 0]);
        m.box(0.75, 0.2, 0.7, [1.5, 1.08, 0], [0, 0, -0.2]);
        m.add(new THREE.CircleGeometry(1.36, 16).rotateX(-PI / 2), [0, 1.17, 0], undefined, undefined, { heat: [0.2, 0.5, 0.4] });
      });
      const lip = new THREE.Vector3();
      machine.radius = 5;
      machine.reach = 20;
      machine.update = (s) => {
        const height = 5.2 + 3.4 * s.pitch;
        ladle.position.set(1.35, height, 0);
        ladle.rotation.z = -(0.1 + 0.62 * min(1, s.level * 1.3));
        rods.scale.y = 13.5 - height;
        lip.set(1.35 + 1.75 * cos(ladle.rotation.z), height + 1.05 + 1.75 * sin(ladle.rotation.z), 0);
        toWorld(lip.x, lip.y, lip.z, machine.anchor);
        streams.pour(machine.anchor, cos(machine.group.rotation.y) * 0.9, -sin(machine.group.rotation.y) * 0.9,
          (lip.y - floor) * S, 0.3 * S, owner, s.level);
      };
    },

    // Lead synths: a spout on a mast. The carriage climbs with the tune.
    tap(ctx) {
      const { f, part, machine, toWorld, owner, S } = ctx;
      deck(ctx);
      for (const [x, z] of [[-1.3, -0.4], [-1.3, 0.4], [-0.5, -0.4], [-0.5, 0.4]]) f.box(0.16, 15, 0.16, [x, 7.5, z]);
      for (let y = 1; y < 15; y += 1.75) f.box(0.95, 0.1, 0.95, [-0.9, y, 0]);
      f.ring(0.7, 0.12, [-0.9, 15.3, 0], [0, 0, 0]);
      f.post(1.7, 1.7, 6.2, [-5, 0, 0], undefined, 16);
      f.post(1.7, 0.5, 1, [-5, 6.2, 0], undefined, 16);
      for (const y of [1.5, 3.5, 5.5]) f.ring(1.72, 0.09, [-5, y, 0], [PI / 2, 0, 0]);
      f.beam([-5, 5, 0], [-1.3, 3, 0], 0.3);
      const floor = basin(ctx);
      const carriage = part((m) => {
        m.box(1.5, 1, 1.5, [0, 0, 0]);
        m.beam([0, 0.1, 0], [3.3, 0.1, 0], 0.32);
        m.beam([0, 1.6, 0], [3.1, 0.25, 0], 0.12);
        m.post(0.34, 0.16, 0.7, [3.3, -0.55, 0], undefined, 10);
        m.post(0.17, 0.17, 0.12, [3.3, -0.66, 0], undefined, 10, { heat: [0.25, 0.9, 0.9] });
        m.box(0.7, 1.3, 0.7, [-1.3, -0.3, 0]);
      });
      machine.radius = 4;
      machine.update = (s) => {
        const height = 6.6 + 4.4 * s.pitch;
        carriage.position.set(-0.9, height, 0);
        toWorld(2.4, height - 0.62, 0, machine.anchor);
        streams.pour(machine.anchor, cos(machine.group.rotation.y) * 0.25, -sin(machine.group.rotation.y) * 0.25,
          (height - 0.62 - floor) * S, 0.17 * S, owner, s.level);
      };
    },

    // Strings: wire drawn white-hot out of a pot. The crosshead rises with
    // the pitch, so a high note is a long wire.
    wire(ctx) {
      const { f, part, machine, toWorld } = ctx;
      deck(ctx);
      for (const z of [-1.9, 1.9]) {
        f.post(0.26, 0.2, 16.4, [-1.4, 0, z], undefined, 8);
        f.beam([-1.4, 0, z], [-3.6, 7, z], 0.2);
      }
      for (let y = 2.6; y < 15; y += 4.2) {
        f.beam([-1.4, y, -1.9], [-1.4, y + 4.2, 1.9], 0.1);
        f.beam([-1.4, y, 1.9], [-1.4, y + 4.2, -1.9], 0.1);
      }
      f.box(0.6, 0.6, 4.6, [-1.4, 16.5, 0]);
      f.add(new THREE.CylinderGeometry(0.75, 0.75, 2.8, 14).rotateX(PI / 2), [-1.4, 17.2, 0]);
      f.post(1.75, 1.55, 1.7, [-1.4, 0, 0], undefined, 16);
      f.add(new THREE.CircleGeometry(1.5, 16).rotateX(-PI / 2), [-1.4, 1.72, 0], undefined, undefined, { heat: [0.25, 0.7, 0.6] });
      basin(ctx);
      f.beam([-0.2, 1.1, 0], [1.5, -0.9, 0], 0.28, 0.5, { heat: [0.1, 0.7, 0.4] });
      const head = part((m) => {
        m.box(0.55, 0.5, 4.3, [0, 0, 0]);
        for (const z of [-1.2, -0.6, 0, 0.6, 1.2]) m.box(0.2, 0.34, 0.2, [0, -0.36, z]);
      });
      const wires = part((m) => {
        m.paint({ heat: [0.1, 0.62, 0.55] });
        for (const z of [-1.2, -0.6, 0, 0.6, 1.2]) m.post(0.05, 0.05, 1, [0, 0, z], undefined, 5);
      });
      wires.position.set(-1.4, 1.7, 0);
      machine.radius = 5;
      machine.lamp = [0.1, 1.1, 1];
      machine.update = (s) => {
        const height = 9.6 + 5.2 * s.pitch;
        head.position.set(-1.4, height, 0);
        wires.scale.y = height - 2.2;
        toWorld(-1.4, 1.7 + 0.5 * (height - 2.2), 0, machine.anchor);
      };
    },

    // Mallets and keyboards: a rack of ingot moulds, long ones for low notes.
    // The pour moves along the rack to whichever bar is struck.
    ingots(ctx) {
      const { f, part, machine, toWorld, owner, S } = ctx;
      deck(ctx);
      f.box(2, 0.9, 7.4, [-1.7, 0.45, 0]);
      const tall = (k) => 5.9 - 0.47 * k;
      for (let k = 0; k < 9; k++) {
        const z = -2.9 + k * 0.725, key = -1 + k * 0.25;
        f.box(1.05, tall(k), 0.56, [-1.7, 0.9 + tall(k) / 2, z]);
        f.box(0.8, 0.2, 0.36, [-1.7, 0.9 + tall(k) + 0.03, z], undefined, { heat: [0.06, 0.55, 1.1], key });
        f.box(0.08, tall(k) - 0.6, 0.3, [-1.15, 0.9 + tall(k) / 2, z], undefined, { heat: [0.03, 0.6, 1.1], key });
      }
      for (const z of [-3.9, 3.9]) f.post(0.2, 0.2, 9.6, [-1.7, 0, z], undefined, 8);
      f.box(0.7, 0.5, 8.2, [-1.7, 9.6, 0]);
      f.box(0.36, 0.16, 8, [-1.7, 9.9, 0], undefined, { heat: [0.12, 0.5, 0.3] });
      basin(ctx);
      const spout = part((m) => {
        m.box(1, 0.6, 0.8, [0, 0, 0]);
        m.post(0.2, 0.12, 0.5, [0, -0.75, 0], undefined, 8, { heat: [0.2, 0.8, 0.8] });
      });
      machine.radius = 5;
      machine.lamp = [0.1, 0.9, 1.2];
      machine.update = (s) => {
        const z = 2.9 * s.pitch;
        spout.position.set(-1.7, 9.25, z);
        const top = 0.9 + tall((s.pitch + 1) * 4);
        toWorld(-1.7, top + 0.4, z, machine.anchor);
        streams.pour(toWorld(-1.7, 8.5, z), 0, 0, (8.4 - top) * S, 0.13 * S, owner, min(1, s.level + 0.6 * s.attack));
      };
    },

    // Pads and organs: a furnace. The door lifts with the pitch and the fire
    // behind it breathes with the chord.
    furnace(ctx) {
      const { f, part, machine, toWorld } = ctx;
      deck(ctx);
      for (const z of [-2.55, 2.55]) f.box(5.2, 7.6, 1.5, [-5.6, 3.8, z]);
      f.box(5.2, 2.7, 3.6, [-5.6, 6.25, 0]);
      f.box(0.8, 7.6, 3.6, [-7.8, 3.8, 0]);
      f.box(5.2, 0.7, 3.6, [-5.6, 0.35, 0]);
      f.box(3.6, 4.2, 3.6, [-5.4, 2.8, 0], undefined, { heat: [0.34, 0.75, 0.35] });
      for (const z of [-1.95, 1.95]) f.box(0.5, 5.3, 0.4, [-2.9, 2.65, z]);
      f.box(0.5, 0.5, 4.3, [-2.9, 5.2, 0]);
      for (const y of [1.6, 4.2, 6.9]) f.box(5.4, 0.3, 6.8, [-5.6, y, 0]);
      f.post(1.2, 0.9, 11, [-6.2, 7.6, 0], undefined, 12);
      for (const y of [10, 13, 16]) f.ring(1.12 - (y - 7.6) * 0.025, 0.1, [-6.2, y, 0], [PI / 2, 0, 0]);
      basin(ctx);
      f.beam([-2.6, 0.75, 0], [1.4, -0.85, 0], 0.5, 0.3, { heat: [0.12, 0.85, 0.3] });
      const door = part((m) => {
        m.box(0.28, 4.5, 3.5, [0, 0, 0]);
        for (const y of [-1.4, 0, 1.4]) m.box(0.34, 0.25, 3.6, [0, y, 0]);
        m.beam([0, 2.2, -1.2], [0, 7.5, -1.2], 0.07);
        m.beam([0, 2.2, 1.2], [0, 7.5, 1.2], 0.07);
      });
      let open = 0;
      machine.radius = 6;
      machine.reach = 24;
      machine.lamp = [0.1, 1.5, 0.5];
      machine.update = (s, dt) => {
        open = damp(open, min(1, 0.08 + s.level * (0.6 + 0.4 * (0.5 + 0.5 * s.pitch)) * 1.25), 5, dt);
        door.position.set(-2.75, 2.9 + 3.9 * open, 0);
        toWorld(-2.6, 2.9, 0, machine.anchor);
      };
    },

    // Voices and winds: gas stacks. Breath becomes flame, and the pitch
    // decides which pipes burn tallest.
    flue(ctx) {
      const { f, machine, toWorld, owner, place, S } = ctx;
      deck(ctx);
      f.box(1.7, 1.3, 7.2, [-1.8, 0.65, 0]);
      f.add(new THREE.CylinderGeometry(0.5, 0.5, 7.6, 12).rotateX(PI / 2), [-3.2, 1, 0]);
      const heights = [6.2, 8, 9.8, 10.8, 9, 7.2];
      const tips = heights.map((h, k) => {
        const z = -2.75 + k * 1.1;
        f.post(0.4, 0.34, h, [-1.8, 1.3, z], undefined, 10);
        f.post(0.34, 0.52, 0.5, [-1.8, 1.3 + h, z], undefined, 10, { heat: [0.05, 0.6, 0.5], key: -1 + k * 0.4 }, true);
        f.ring(0.43, 0.06, [-1.8, 1.3 + h * 0.6, z], [PI / 2, 0, 0]);
        return toWorld(-1.8, 1.8 + h, z);
      });
      machine.radius = 6;
      machine.lamp = [0.1, 1.2, 0.8];
      toWorld(-1.8, 10, 0, machine.anchor);
      machine.update = (s) => {
        tips.forEach((tip, k) => {
          const match = exp(-(((s.pitch - (-1 + k * 0.4)) / 0.6) ** 2));
          flames.burn(tip, S * (0.35 + s.level * (1 + 5 * match) + 1.2 * s.attack * match), 0.42 * S, owner,
            0.15 + s.level * (0.4 + 0.6 * match), place.index * 7.1 + k);
        });
      };
    },

    // Kick and toms: a drop-hammer. The ram is let go in time to land on
    // the note; sparks fly from the billet and dust falls from the roof.
    hammer(ctx) {
      const { f, part, machine, toWorld } = ctx;
      for (const z of [-2.6, 2.6]) {
        f.box(1, 14.4, 1, [-3.2, 7.2, z]);
        f.beam([-3.2, 6, z], [-6.4, 0, z], 0.4);
        f.box(1.5, 0.6, 1.5, [-3.2, 0.3, z]);
      }
      f.box(1.7, 1.9, 6.6, [-3.2, 15.2, 0]);
      f.post(0.95, 0.95, 2.6, [-3.2, 16.1, 0], undefined, 14);
      f.ring(0.98, 0.1, [-3.2, 17.6, 0], [PI / 2, 0, 0]);
      f.box(3, 1.7, 3.6, [-3.2, 0.85, 0]);
      f.box(3.6, 0.5, 4.2, [-3.2, 0.25, 0]);
      f.box(1.5, 0.36, 2.2, [-3.2, 1.88, 0], undefined, { heat: [0.3, 0, 1.3] });
      const ram = part((m) => {
        m.box(2.4, 3.2, 3.9, [0, 1.6, 0]);
        m.box(1.8, 0.5, 2.8, [0, -0.1, 0]);
        m.post(0.26, 0.26, 9.5, [0, 3.2, 0], undefined, 8);
        for (const z of [-2.1, 2.1]) m.box(0.7, 1, 0.4, [0, 1.6, z]);
      });
      machine.radius = 6;
      machine.lamp = [0.1, 0, 2.6];
      machine.reach = 26;
      toWorld(-3.2, 2.1, 0, machine.anchor);
      machine.sparks = { at: toWorld(-3.2, 2.2, 0), aim: toWorld(0.3, 0.55, 0).sub(machine.group.position).normalize(), spread: 1.25, speed: 11, life: 1.1, share: 3 };
      machine.dust = toWorld(-3.2, 0, 0);
      machine.update = (s, dt, calm) => {
        ram.position.set(-3.2, 2.42 + (calm ? 3 : stroke(s.since, s.until, 7.4)), 0);
      };
    },

    // Snare and claps: a trip hammer. The helve is tripped by the wheel
    // behind it and every blow throws sparks into the nave.
    anvil(ctx) {
      const { f, part, machine, toWorld } = ctx;
      for (const z of [-1, 1]) {
        f.beam([-4.8, 3.4, z], [-3.6, 0, z], 0.4);
        f.beam([-4.8, 3.4, z], [-6, 0, z], 0.4);
      }
      f.box(2.2, 1.6, 2.2, [-0.9, 0.8, 0]);
      f.box(2.8, 0.4, 2.8, [-0.9, 0.2, 0]);
      f.box(0.9, 0.3, 1.4, [-0.9, 1.75, 0], undefined, { heat: [0.26, 0, 1.3] });
      f.box(1.2, 2.6, 0.5, [-7.4, 1.3, -1.9]);
      f.box(1.2, 2.6, 0.5, [-7.4, 1.3, 1.9]);
      const helve = part((m) => {
        m.box(6.4, 0.55, 0.7, [1.2, 0, 0]);
        m.box(1.15, 1.7, 1.2, [3.9, -0.45, 0]);
        m.box(0.9, 0.9, 1.1, [-1.9, 0, 0]);
        m.add(new THREE.CylinderGeometry(0.3, 0.3, 2.6, 10).rotateX(PI / 2), [0, 0, 0]);
      });
      helve.position.set(-4.8, 3.4, 0);
      const wheel = part((m) => {
        m.add(new THREE.TorusGeometry(2.3, 0.2, 6, 28), [0, 0, 0]);
        m.add(new THREE.CylinderGeometry(0.4, 0.4, 4.4, 10).rotateX(PI / 2), [0, 0, 0]);
        for (let i = 0; i < 6; i++) m.box(0.16, 4.5, 0.16, [0, 0, 0], [0, 0, i * PI / 6]);
        for (let i = 0; i < 4; i++) m.box(0.5, 0.5, 0.6, [1.5 * cos(i * PI / 2), 1.5 * sin(i * PI / 2), 0.5]);
      });
      wheel.position.set(-7.4, 2.9, -1);
      machine.radius = 4;
      machine.lamp = [0.09, 0, 2.2];
      machine.reach = 22;
      toWorld(-0.9, 2, 0, machine.anchor);
      machine.sparks = { at: toWorld(-0.9, 2, 0), aim: toWorld(0.85, 0.5, 0).sub(machine.group.position).normalize(), spread: 0.75, speed: 13, life: 0.95, share: 3 };
      machine.update = (s, dt, calm) => {
        helve.rotation.z = calm ? 0.2 : 0.046 * stroke(s.since, s.until, 9, 0.3, 90);
        wheel.rotation.z = -1.1 * s.spin - 0.5 * s.count;
      };
    },

    // Hats: a fire pot on a chain from the roof. Each tick pays out a link
    // and jolts the pot.
    chain(ctx) {
      const { f, part, machine, toWorld, place } = ctx;
      const low = 6.2 + 1.4 * (place.slot % 3);
      f.box(0.07, 40 - low, 0.07, [0, (46 + low + 6) / 2, 0]);
      const chain = part((m) => {
        for (let i = 0; i < 20; i++) m.box(0.2, 0.44, 0.07, [0, i * 0.34, 0], [0, i % 2 ? PI / 2 : 0, 0]);
      });
      const pot = part((m) => {
        m.ring(0.2, 0.05, [0, 0.2, 0], [0, 0, 0]);
        for (const a of [0, 2.1, 4.2]) m.beam([0, 0.1, 0], [0.42 * cos(a), -0.4, 0.42 * sin(a)], 0.04);
        m.post(0.34, 0.5, 0.75, [0, -1.15, 0], undefined, 10);
        m.add(new THREE.CircleGeometry(0.46, 10).rotateX(-PI / 2), [0, -0.42, 0], undefined, undefined, { heat: [0.36, 0, 1.2] });
      });
      machine.radius = 2.5;
      machine.reach = 10;
      machine.lamp = [0.08, 0, 1.1];
      machine.sparks = { at: toWorld(0, low, 0), aim: new THREE.Vector3(0, -1, 0), spread: 0.9, speed: 2.6, life: 0.8, share: 1 };
      machine.update = (s, dt, calm) => {
        const jolt = calm ? 0 : exp(-s.since / 0.1) * s.velocity;
        const paid = calm ? 0 : 0.68 * smooth(s.since, 0, 0.09);
        const hang = low - 0.3 * jolt;
        chain.position.set(0, hang + 0.3 + 0.68 - paid, 0);
        pot.position.set(0, hang, 0);
        pot.rotation.z = calm ? 0 : 0.14 * exp(-s.since / 0.5) * sin(s.since * 14);
        toWorld(0, hang - 0.4, 0, machine.anchor);
        machine.sparks.at.copy(machine.anchor);
      };
    },

    // Cymbals and shakers: a steam valve. The wheel is cracked open a notch
    // and a jet goes up.
    valve(ctx) {
      const { f, part, machine, toWorld } = ctx;
      f.post(0.36, 0.36, 7.6, [0, 0, 0], undefined, 12);
      for (const y of [0.3, 2.6, 5]) f.ring(0.42, 0.08, [0, y, 0], [PI / 2, 0, 0]);
      f.add(new THREE.CylinderGeometry(0.26, 0.26, 1.7, 10).rotateZ(PI / 2), [0.8, 6.4, 0]);
      f.post(0.26, 0.16, 1.1, [1.6, 6.4, 0], undefined, 10);
      f.add(new THREE.CylinderGeometry(0.2, 0.2, 0.9, 8).rotateZ(PI / 2), [0.7, 2.6, 0]);
      f.add(new THREE.CircleGeometry(0.33, 12).rotateY(PI / 2), [0.53, 4.1, 0], undefined, undefined, { heat: [0.16, 0.8, 1.1] });
      f.ring(0.36, 0.05, [0.52, 4.1, 0], [0, PI / 2, 0]);
      const wheel = part((m) => {
        m.add(new THREE.TorusGeometry(0.85, 0.08, 6, 20).rotateY(PI / 2), [0, 0, 0]);
        for (let i = 0; i < 3; i++) m.box(0.07, 1.7, 0.07, [0, 0, 0], [i * PI / 3, 0, 0]);
      });
      wheel.position.set(1.15, 2.6, 0);
      machine.radius = 2.5;
      machine.reach = 8;
      machine.lamp = [0.03, 0.5, 0.9]; // a reversed cymbal swells the gauge before the jet
      toWorld(0.6, 4.1, 0, machine.anchor);
      machine.steam = toWorld(1.6, 7.6, 0);
      machine.update = (s, dt, calm) => {
        wheel.rotation.x = calm ? 0 : 0.55 * (s.count - 1 + smooth(s.since, 0, 0.16));
      };
    },

    // Small percussion: a riveter on the plates round the foot of the mould.
    rivet(ctx) {
      const { f, part, machine, toWorld } = ctx;
      // Here +x points away from the bell and the plate leans back on the steps.
      f.box(0.5, 0.22, 3.4, [0.1, -0.5, 0]);
      for (const z of [-1.6, 1.6]) f.box(0.3, 0.5, 0.2, [0.1, -0.36, z]);
      for (let k = 0; k < 6; k++) {
        f.box(0.24, 0.16, 0.24, [0.1, -0.34, -1.25 + k * 0.5], undefined, { heat: [0.05, 0, 1.4], key: -1 + k * 0.4 });
      }
      const gun = part((m) => {
        m.box(0.26, 0.9, 0.26, [0, 0.45, 0]);
        m.box(0.5, 0.3, 0.4, [0, 0.95, 0]);
        m.beam([0, 0.9, 0], [0.9, 0.2, 0], 0.1);
      });
      machine.radius = 2;
      machine.reach = 9;
      machine.lamp = [0, 0, 1.6];
      machine.custom = (s) => -1 + 0.4 * (s.count % 6);
      machine.sparks = { at: toWorld(0.1, -0.25, 0), aim: toWorld(0.6, 0.8, 0).sub(machine.group.position).normalize(), spread: 0.9, speed: 5, life: 0.5, share: 1 };
      machine.update = (s, dt, calm) => {
        const z = -1.25 + 0.5 * (s.count % 6);
        gun.position.set(0.1, -0.2 + (calm ? 0.25 : 0.3 * exp(-s.since / 0.07)), z);
        toWorld(0.1, -0.25, z, machine.anchor);
        machine.sparks.at.copy(machine.anchor);
      };
    },

    // Sub bass: a fall of metal from a furnace mouth high on the back wall.
    fall(ctx) {
      const { f, machine, toWorld, owner } = ctx;
      // Built looking down the hall: +x here is across it, towards the bell is +z.
      const group = machine.group;
      group.rotation.y = 0;
      f.pop().push([group.position.x, group.position.y, group.position.z]);
      f.box(5.4, 5.6, 1.2, [0, 2.2, -0.4]);
      f.box(3.6, 3.6, 1.3, [0, 2.2, -0.3], undefined, { heat: [0.4, 0.7, 0.3] });
      for (const x of [-2.2, 2.2]) f.box(0.6, 5.8, 1.6, [x, 2.2, 0.1]);
      f.box(5, 0.7, 1.6, [0, 4.6, 0.1]);
      f.box(3.4, 0.5, 4.6, [0, 0.1, 2.2], [0.14, 0, 0]);
      for (const x of [-1.8, 1.8]) f.box(0.3, 1.1, 4.6, [x, 0.5, 2.2], [0.14, 0, 0]);
      f.box(3.1, 0.12, 4.4, [0, 0.42, 2.2], [0.14, 0, 0], { heat: [0.3, 0.8, 0.4] });
      for (const x of [-2.4, 2.4]) f.beam([x, -0.2, 3.8], [x, -5, 0], 0.3);
      const lip = new THREE.Vector3(group.position.x, group.position.y - 0.25, group.position.z + 4.4);
      machine.anchor.copy(lip);
      machine.radius = 9;
      machine.reach = 34;
      machine.lamp = [0.12, 1.6, 0.6];
      machine.update = (s) => {
        streams.pour(lip, 0, 3.2, lip.y + 0.6, 0.34 + 0.2 * s.level, owner, 0.12 + 0.88 * s.level, 5.5);
      };
    },

    // Mid bass: a paddle wheel astride the moat that churns it while the line plays.
    wheel(ctx) {
      const { f, part, machine, toWorld } = ctx;
      // The axle lies along +x, across the moat.
      for (const x of [-2.6, 2.6]) {
        f.beam([x, 2, 0], [x, 0, -2.1], 0.36);
        f.beam([x, 2, 0], [x, 0, 2.1], 0.36);
        f.box(0.7, 0.6, 0.8, [x, 2, 0]);
      }
      const wheel = part((m) => {
        m.add(new THREE.CylinderGeometry(0.3, 0.3, 5.6, 10).rotateZ(PI / 2), [0, 0, 0]);
        for (const x of [-1.05, 1.05]) {
          m.add(new THREE.TorusGeometry(3.3, 0.14, 6, 36).rotateY(PI / 2), [x, 0, 0]);
          for (let i = 0; i < 5; i++) m.box(0.12, 6.6, 0.12, [x, 0, 0], [i * PI / 5, 0, 0]);
        }
        for (let i = 0; i < 12; i++) {
          const a = i * tau / 12;
          m.box(2.3, 1.05, 0.1, [0, 3.05 * cos(a), 3.05 * sin(a)], [a, 0, 0], { heat: [0, 0.1, 0.22] });
        }
      });
      wheel.position.set(0, 2, 0);
      machine.radius = 5;
      machine.reach = 20;
      machine.lamp = [0.05, 1.2, 0.9];
      toWorld(0, 2.4, 0, machine.anchor);
      machine.sparks = { at: toWorld(0, -0.4, 2.6), aim: toWorld(0, 0.9, 0.5).sub(machine.group.position).normalize(), spread: 0.8, speed: 7, life: 0.9, share: 2 };
      machine.update = (s, dt, calm) => {
        wheel.rotation.x = calm ? 0.2 : 0.75 * s.spin + 0.15 * (s.count + smooth(s.since, 0, 0.3));
      };
    },
  };

  /**
   * Move every machine to where the score says it is. `parts` is the
   * score's reading per track, `lamps` the slots from 1 this module may use.
   */
  function update(parts, { dt, calm, playing, focus }) {
    streams.begin();
    flames.begin();
    let slot = 1;
    const lamps = light.lampAt.value.length;
    for (const machine of machines) {
      const note = parts[machine.place.index];
      if (!note) continue;
      const level = playing ? Math.sqrt(note.level) : 0;
      machine.level = damp(machine.level, level, calm ? 3 : level > machine.level ? 30 : 9, dt);
      machine.attack = playing && !calm ? max(note.attack, machine.attack * exp(-dt * 9)) : 0;
      machine.pitch = damp(machine.pitch, calm ? 0 : note.pitch, 9, dt);
      const s = { ...note, level: machine.level, attack: machine.attack, pitch: machine.pitch };
      if (!playing) {
        s.since = s.prior = 1e4;
        s.until = 1e4;
      }
      machine.update(s, dt, calm);
      const pitch = machine.custom ? machine.custom(s) : machine.pitch;
      light.signal.value[machine.owner].set(machine.level, machine.attack, pitch, focus === machine ? 1 : 0);
      if (slot < lamps) {
        const [idle, held, struck] = machine.lamp;
        const power = (idle + held * machine.level + struck * machine.attack ** 2) * 13;
        light.lampAt.value[slot].set(machine.anchor.x, machine.anchor.y, machine.anchor.z, machine.reach);
        light.lampHue.value[slot].set(...machine.hue).multiply(HOT_LIGHT).multiplyScalar(power);
        slot++;
      }
    }
    for (; slot < lamps; slot++) light.lampHue.value[slot].setScalar(0);
    streams.end();
    flames.end();
  }

  return {
    cast, update,
    get machines() { return machines; },
    dispose() {
      clear();
      streams.mesh.geometry.dispose();
      streams.mesh.material.dispose();
      flames.mesh.geometry.dispose();
      flames.mesh.material.dispose();
    },
  };
}
