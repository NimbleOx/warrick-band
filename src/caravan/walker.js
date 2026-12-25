import * as THREE from "three";
import { dice, inAir, weathered } from "./air.js";
import { aim, PAINT, yard } from "./build.js";
import { LIGHTS, seating, SITES } from "./cast.js";
import { LEGS } from "./gait.js";

// The walker: a long keel slung between twelve legs that stand over it like
// buttresses, knees higher than the deck. It heads +x; the hull's own
// frame has the sand near y = 0 and the keel a little over 3.
const { clamp } = THREE.MathUtils;
export const LENGTH = 12.5; // half the hull
const UPPER = 4.4, LOWER = 8.7, REACH = 8.6, LIFT = 1.9;
export const FEET = REACH;

/** The hull's lines at a place along it: half width, keel and deck heights. */
export function lines(x) {
  const s = x / LENGTH, fore = Math.max(0, s), aft = Math.max(0, -s);
  return {
    beam: 3.5 * (1 - 0.9 * fore ** 2.6 - 0.3 * aft ** 3),
    keel: 3.6 + 1.7 * fore ** 2.4 + 0.9 * aft ** 3,
    deck: 5.8 + 1.1 * fore ** 2.5 + 0.5 * aft ** 3,
  };
}
export const hipOf = (leg) => {
  const x = -10 + 4 * (leg >> 1), side = leg & 1 ? -1 : 1;
  return [x, 4.7, side * (lines(x).beam + 0.36), side];
};

function hullGeometry() {
  const rng = dice(301);
  const stations = 38;
  const ring = (x) => {
    const { beam, keel, deck } = lines(x);
    const depth = deck - keel;
    const half = [[keel, 0], [keel + 0.2 * depth, 0.6 * beam], [keel + 0.56 * depth, 0.94 * beam],
      [deck - 0.42, beam], [deck - 0.05, 1.03 * beam], [deck, 0.96 * beam], [deck - 0.02, 0]];
    return [...half.map(([y, z]) => [x, y, -z]).reverse(), ...half.slice(1).map(([y, z]) => [x, y, z])];
  };
  const positions = [], colours = [];
  const paints = [PAINT.iron, PAINT.rust, PAINT.iron, PAINT.brass, PAINT.timber, PAINT.timber];
  const quad = (a, b, c, d, paint, shade) => {
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < 6; i++) colours.push(paint[0] * shade, paint[1] * shade, paint[2] * shade);
  };
  let before = ring(-LENGTH);
  for (let i = 1; i <= stations; i++) {
    const here = ring(-LENGTH + 2 * LENGTH * i / stations);
    for (let k = 0; k + 1 < here.length; k++) {
      const strake = Math.min(k, here.length - 2 - k);
      // Plates of different ages, and a darker one now and then.
      const shade = (0.72 + 0.5 * rng()) * (rng() < 0.12 ? 0.55 : 1);
      quad(before[k], before[k + 1], here[k + 1], here[k], paints[strake], strake === 3 ? 0.8 + 0.3 * rng() : shade);
    }
    before = here;
  }
  // The transom closes the stern.
  const stern = ring(-LENGTH), mid = [-LENGTH, (stern[0][1] + lines(-LENGTH).keel) / 2 + 0.6, 0];
  for (let k = 0; k + 1 < stern.length; k++) {
    positions.push(...stern[k + 1], ...stern[k], ...mid);
    for (let i = 0; i < 3; i++) colours.push(...PAINT.rust.map((c) => c * 0.8));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// The places the rhythm section works, in the hull's frame: [x, y, z, side].
function stations() {
  const flank = (xs, height, out) => xs.flatMap((x) => [1, -1].map((side) => {
    const { beam, deck, keel } = lines(x);
    return [x, height(deck, keel), side * (beam + out), side];
  }));
  return {
    piston: [...flank([-8, -4, 0, 4, 8], (deck) => deck - 1.12, 0.12), [-12.65, 5.4, 1.1, 1], [-12.65, 5.4, -1.1, -1]],
    hammer: flank([7.4, 8.6, 9.8, -11.6, -10.4], (deck) => deck + 0.02, -0.34),
    wheel: flank([-7, -3, 1, 5, 9], (deck) => deck - 0.52, 0.16),
    chime: flank([-9, -5, -1, 3, 7], (deck) => deck + 0.1, 0.62),
  };
}

export function createWalker(scene, air) {
  const root = new THREE.Group();
  scene.add(root);
  const metal = inAir(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.35 }), air, weathered);
  const glow = (thin = 0.4) => inAir(new THREE.MeshBasicMaterial({ vertexColors: false }), air, null, thin);
  const places = stations();

  // ── The hull and everything bolted to it ──
  const keel = yard();
  keel.pieces.push(hullGeometry());
  for (let i = 0; i <= 16; i++) {
    // Ribs outside the plating, like a ship turned inside out.
    const x = -11.6 + i * 1.44, { beam, keel: low, deck } = lines(x);
    for (const side of [1, -1]) {
      keel.spar([x, low + 0.02, side * 0.2], [x, low + 0.24 * (deck - low), side * 0.66 * beam], 0.09, PAINT.iron, 1, 4);
      keel.spar([x, low + 0.22 * (deck - low), side * 0.64 * beam], [x, deck - 0.4, side * 1.04 * beam], 0.09, PAINT.iron, 1, 4);
    }
  }
  for (let leg = 0; leg < LEGS; leg++) {
    const [x, y, z, side] = hipOf(leg);
    keel.drum(0.62, 0.62, 0.9, PAINT.iron, [x - 0.45, y, z - side * 0.1], [0, 0, -Math.PI / 2], 14);
    keel.drum(0.38, 0.38, 1.1, PAINT.brass, [x - 0.55, y, z - side * 0.1], [0, 0, -Math.PI / 2], 12, 0.7);
    keel.box(1.2, 1.1, 0.5, PAINT.rust, [x, y + 0.1, z - side * 0.5], null, 0.8);
  }
  for (const [x, y, z, side] of places.piston) {
    const aft = x < -LENGTH;
    const turn = aft ? [0, 0, Math.PI / 2] : [side * Math.PI / 2, 0, 0];
    const at = aft ? [x + 0.5, y, z] : [x, y, z - side * 0.55];
    keel.drum(0.27, 0.27, 0.62, PAINT.brass, at, turn, 10, 0.8);
    keel.drum(0.33, 0.33, 0.1, PAINT.iron, aft ? [x + 0.02, y, z] : [x, y, z + side * 0.02], turn, 10);
    // The vent above each piston.
    keel.spar([x + 0.3, y + 0.1, z - side * 0.2], [x + 0.36, y + 0.82, z + side * 0.3], 0.085, PAINT.soot, 1.25, 6);
  }
  for (const [x, y, z, side] of places.hammer) {
    keel.box(0.14, 0.82, 0.14, PAINT.timber, [x - 0.5, y + 0.41, z]);
    keel.box(0.42, 0.2, 0.36, PAINT.iron, [x + 0.52, y + 0.1, z]);
    keel.box(0.2, 0.1, 0.2, PAINT.brass, [x + 0.52, y + 0.25, z], null, 0.6 + side * 0.1);
  }
  for (const [x, y, z, side] of places.wheel) keel.drum(0.13, 0.13, 0.34, PAINT.iron, [x, y, z - side * 0.2], [side * Math.PI / 2, 0, 0], 8);
  for (const [x, y, z, side] of places.chime) {
    keel.spar([x, y - 0.1, z - side * 0.7], [x, y + 0.72, z], 0.035, PAINT.timber, 1, 4);
    keel.spar([x - 0.3, y + 0.7, z], [x + 0.3, y + 0.7, z], 0.03, PAINT.timber, 1, 4);
  }
  // Bars over the furnace mouths along the keel, and the bilge keels.
  const mouths = [-7.2, -4.6, -2, 0.6, 3.2, 5.8];
  for (const x of mouths) {
    const low = lines(x).keel;
    for (let k = -3; k <= 3; k++) keel.box(0.07, 0.1, 0.84, PAINT.soot, [x + k * 0.24, low - 0.03, 0]);
    keel.box(1.84, 0.12, 0.1, PAINT.iron, [x, low - 0.02, 0.42]);
    keel.box(1.84, 0.12, 0.1, PAINT.iron, [x, low - 0.02, -0.42]);
  }
  const hull = new THREE.Mesh(keel.fuse(), metal);
  hull.castShadow = hull.receiveShadow = true;
  root.add(hull);

  // The furnace: a fire behind each grille, and its light on the sand.
  const fires = mouths.map((x, i) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.06, 0.8), glow(0.5));
    mesh.position.set(x, lines(x).keel + 0.08, 0);
    root.add(mesh);
    return { mesh, site: Math.floor(i * SITES.furnace / mouths.length) };
  });
  const hearth = new THREE.PointLight(0xff5a1e, 0, 34, 1.7);
  hearth.position.set(-0.7, 2.7, 0);
  root.add(hearth);

  // ── Legs ──
  const upper = yard();
  // An open girder: two chords and their bracing, and the ram that lifts it.
  for (const x of [-0.34, 0.34]) upper.spar([x, 0, 0], [x * 0.7, UPPER, 0], 0.1, PAINT.iron, 0.8, 6);
  for (let k = 0; k < 5; k++) {
    const y = 0.5 + k * 0.82, w = 0.34 - 0.02 * k;
    upper.spar([-w, y, 0], [w, y + 0.7, 0], 0.045, PAINT.rust, 1, 4);
    upper.spar([w, y, 0], [-w, y + 0.7, 0], 0.045, PAINT.rust, 1, 4);
  }
  for (const y of [0.25, UPPER - 0.25]) upper.box(0.92, 0.16, 0.3, PAINT.brass, [0, y, 0], null, 0.62);
  upper.spar([0, 0.4, 0.4], [0, 2.6, 0.3], 0.12, PAINT.rust, 1, 6);
  upper.spar([0, 2.4, 0.31], [0, 3.9, 0.22], 0.06, PAINT.chalk, 1, 6, 0.6);
  const lower = yard();
  lower.add(new THREE.CylinderGeometry(0.15, 0.3, LOWER, 6).translate(0, LOWER / 2, 0), PAINT.iron, [0, 0, 0]);
  lower.box(0.07, 4.4, 0.6, PAINT.rust, [0, 2.8, -0.3], null, 0.8);
  for (const y of [0.6, 2.9, 5.6, 8]) lower.drum(0.3 - 0.016 * y, 0.32 - 0.016 * y, 0.14, PAINT.brass, [0, y, 0], null, 8, 0.6);
  lower.spar([0, 0.5, 0.36], [0, 3, 0.26], 0.09, PAINT.rust, 1, 6);
  const foot = yard();
  foot.drum(0.95, 1.22, 0.3, PAINT.iron, [0, -0.24, 0], null, 12);
  foot.drum(0.26, 0.6, 0.55, PAINT.rust, [0, 0.05, 0], null, 8);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2;
    foot.box(0.8, 0.1, 0.4, PAINT.brass, [1.08 * Math.cos(a), -0.2, 1.08 * Math.sin(a)], [0, -a, -0.16], 0.55);
  }
  const knee = yard();
  knee.drum(0.46, 0.46, 0.84, PAINT.iron, [-0.42, 0, 0], [0, 0, -Math.PI / 2], 12);
  knee.drum(0.26, 0.26, 1.04, PAINT.brass, [-0.52, 0, 0], [0, 0, -Math.PI / 2], 10, 0.7);
  const limb = (y) => {
    const mesh = new THREE.InstancedMesh(y.fuse(), metal, LEGS);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
  };
  const limbs = { upper: limb(upper), lower: limb(lower), foot: limb(foot), knee: limb(knee) };
  // A ring of light in each joint for the mid basses, and a lamp at each knee for the kick.
  const rings = new THREE.InstancedMesh(new THREE.TorusGeometry(0.56, 0.05, 6, 20).rotateY(Math.PI / 2), glow(0.4), LEGS * 2);
  const lamps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), glow(0.3), LEGS);
  for (const mesh of [rings, lamps]) {
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }

  // ── The works: what the snares, toms, hats and bells set moving ──
  const rod = yard();
  rod.drum(0.12, 0.12, 0.95, PAINT.chalk, [0, -0.5, 0], null, 8, 0.7);
  rod.drum(0.3, 0.3, 0.12, PAINT.brass, [0, 0.42, 0], null, 10);
  const beam = yard();
  beam.box(1.2, 0.13, 0.13, PAINT.timber, [0.5, 0, 0]);
  beam.box(0.3, 0.34, 0.3, PAINT.iron, [1.02, -0.1, 0]);
  const wheel = yard();
  wheel.add(new THREE.TorusGeometry(0.56, 0.075, 5, 16), PAINT.brass, [0, 0, 0], null, null, 0.7);
  for (let k = 0; k < 4; k++) wheel.box(1.1, 0.07, 0.05, PAINT.iron, [0, 0, 0], [0, 0, k * Math.PI / 4]);
  for (let k = 0; k < 8; k++) wheel.box(0.16, 0.14, 0.1, PAINT.brass, [0.66 * Math.cos(k * Math.PI / 4), 0.66 * Math.sin(k * Math.PI / 4), 0], [0, 0, k * Math.PI / 4], 0.6);
  wheel.box(0.16, 0.16, 0.16, PAINT.chalk, [0.4, 0, 0.06]);
  const bell = yard();
  bell.spar([0, 0, 0], [0, -0.42, 0], 0.012, PAINT.soot, 1, 3);
  bell.drum(0.05, 0.17, 0.28, PAINT.brass, [0, -0.7, 0], null, 8);
  bell.box(0.02, 0.36, 0.2, PAINT.cloth, [0, -0.98, 0]);
  const moving = (y, count) => {
    const mesh = new THREE.InstancedMesh(y.fuse(), metal, count);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(mesh);
    return mesh;
  };
  const works = { piston: moving(rod, SITES.piston), hammer: moving(beam, SITES.hammer), wheel: moving(wheel, SITES.wheel), chime: moving(bell, SITES.chime) };

  let seats = {};
  const units = {}; // per family and site: { hit, age, count } this frame
  for (const family of Object.keys(works)) units[family] = Array.from({ length: SITES[family] }, () => ({ hit: 0, age: 9, count: 0, swing: 0 }));
  const steam = []; // puffs for the dust to draw: { at: Vector3, out: Vector3, age, power, seed }
  const feet = Array.from({ length: LEGS }, () => ({ at: new THREE.Vector3(), before: new THREE.Vector3(), pad: new THREE.Vector3() }));

  function assign(cast) {
    seats = {};
    for (const family of ["piston", "hammer", "wheel", "chime", "furnace", "joint", "kick"]) seats[family] = seating(cast, family);
  }

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3(), hip = new THREE.Vector3(), ankle = new THREE.Vector3(), bend = new THREE.Vector3();
  const along = new THREE.Vector3(), pole = new THREE.Vector3(), axis = new THREE.Vector3(), side3 = new THREE.Vector3();
  const colour = new THREE.Color(), basis = new THREE.Matrix4();
  const frameOf = (target, origin, y, x) => {
    side3.crossVectors(x, y).normalize();
    axis.crossVectors(y, side3).normalize();
    return target.makeBasis(axis, y, side3).setPosition(origin);
  };

  function update(state) {
    const { travel, legs, parts, cast, desert, time, calm, score, step, gait } = state;
    // The keel rides the sand under it and sags as each foot takes the weight.
    let ground = 0;
    for (const x of [-10, -5, 0, 5, 10]) ground += desert.under(x, 0, travel) / 5;
    let sag = 0, lean = 0, nod = 0;
    gait.recent(step, 2.4, (age, fall) => {
      const weight = fall.weight * fall.legs.length / 4 * Math.exp(-age / 0.5);
      sag += weight * Math.cos(age * 4.6);
      for (const leg of fall.legs) {
        lean += (leg & 1 ? -1 : 1) * weight / fall.legs.length * Math.cos(age * 3.4);
        nod += ((leg >> 1) - 2.5) / 2.5 * weight / fall.legs.length * Math.cos(age * 3.4);
      }
    });
    const ease = calm ? 0.35 : 1;
    root.position.set(0, ground - 0.2 - 0.17 * sag * ease + (calm ? 0 : 0.02 * state.bass * Math.sin(time * 38)), 0);
    root.rotation.set(0.011 * lean * ease + 0.004 * Math.sin(time * 0.5), 0, -0.005 * nod * ease + 0.003 * Math.sin(time * 0.37));
    root.updateMatrixWorld(true);

    // Rhythm: spread each track's hits over the sites it was given.
    steam.length = 0;
    for (const family of Object.keys(works)) {
      const list = units[family];
      for (const unit of list) unit.hit = 0, unit.age = 9, unit.count = 0, unit.swing = 0;
      (seats[family] ?? []).forEach((tracks, site) => {
        for (const [track, turn, turns] of tracks) {
          const unit = list[site];
          const part = parts[track];
          if (!part) continue;
          unit.count += Math.floor((part.count + turns - 1 - turn) / turns);
          score.recent(track, step, family === "chime" ? 3 : 1.4, (age, velocity, ordinal) => {
            if (((ordinal % turns) + turns) % turns !== turn) return;
            unit.hit = Math.max(unit.hit, velocity * Math.exp(-age / 0.13));
            unit.age = Math.min(unit.age, age);
            unit.swing += velocity * Math.exp(-age / 0.7) * Math.sin(age * 9.5);
            if (family === "piston") {
              const [x, y, z, side] = places.piston[site];
              steam.push({ at: p.set(x + 0.36, y + 0.84, z + side * 0.3).applyMatrix4(root.matrixWorld).clone(), side, age, power: velocity, seed: ordinal * 7 + site });
            }
          });
          // Show the hit on this track's row of lamps too.
          part.slots[turn] = Math.max(part.slots[turn], unit.hit);
        }
      });
    }
    places.piston.forEach(([x, y, z, side], i) => {
      const { hit } = units.piston[i];
      const aft = x < -LENGTH;
      const out = 0.12 + 0.62 * hit;
      if (aft) m.compose(p.set(x - out, y, z), q.setFromEuler(e.set(0, 0, Math.PI / 2)), one);
      else m.compose(p.set(x, y, z + side * out), q.setFromEuler(e.set(side * Math.PI / 2, 0, 0)), one);
      works.piston.setMatrixAt(i, m);
    });
    places.hammer.forEach(([x, y, z], i) => {
      const { hit } = units.hammer[i];
      works.hammer.setMatrixAt(i, m.compose(p.set(x - 0.5, y + 0.8, z), q.setFromEuler(e.set(0, 0, 0.9 * (1 - hit) - 0.42)), one));
    });
    places.wheel.forEach(([x, y, z, side], i) => {
      const { count, age } = units.wheel[i];
      const turnBy = (count - Math.exp(-age / 0.06)) * Math.PI / 4;
      works.wheel.setMatrixAt(i, m.compose(p.set(x, y, z + side * 0.16), q.setFromEuler(e.set(0, 0, -side * turnBy)), one));
    });
    places.chime.forEach(([x, y, z], i) => {
      const { swing } = units.chime[i];
      for (let k = 0; k < 1; k++) works.chime.setMatrixAt(i, m.compose(p.set(x, y + 0.7, z), q.setFromEuler(e.set(clamp(0.5 * swing, -1.1, 1.1) + 0.05 * Math.sin(time * 1.3 + i), 0, 0.03 * Math.sin(time + i))), one));
    });
    for (const mesh of Object.values(works)) mesh.instanceMatrix.needsUpdate = true;

    // Bass: the fire in the hull, by site, and the joints.
    const level = (family, site) => {
      let sum = 0;
      for (const [track] of seats[family]?.[site] ?? []) sum = Math.max(sum, parts[track]?.level ?? 0);
      return sum;
    };
    const tint = (family, site) => {
      const track = seats[family]?.[site]?.[0]?.[0];
      return track == null ? LIGHTS[family][0] : cast[track].colour;
    };
    let fire = 0;
    for (const { mesh, site } of fires) {
      const heat = Math.max(level("furnace", site), 0.6 * state.bass, 0.55 * state.journey.blaze);
      const [r, g, b] = tint("furnace", site);
      const flicker = 0.85 + 0.15 * Math.sin(time * 17 + site * 2) * Math.sin(time * 7.3 + site);
      mesh.material.color.setRGB(r, g, b).multiplyScalar((0.22 + 7.5 * heat * heat) * flicker);
      fire = Math.max(fire, heat);
    }
    hearth.color.setRGB(...tint("furnace", 0));
    hearth.intensity = 16 + 420 * fire * fire;

    // Legs: two bones from the hip to the planted foot, knee up and out.
    for (let leg = 0; leg < LEGS; leg++) {
      const [hx, hy, hz, side] = hipOf(leg);
      const { x, lift, age, weight, beforeAt } = legs[leg];
      hip.set(hx, hy, hz).applyMatrix4(root.matrixWorld);
      const fx = hx + x, fz = side * REACH;
      const sand = desert.under(fx, fz, travel);
      const sink = 0.2 * weight * (1 - Math.exp(-age / 0.1)) * (lift > 0 ? 0 : 1);
      p.set(fx, sand + 0.36 + LIFT * lift * (0.75 + 0.25 * weight) - sink, fz);
      feet[leg].at.set(fx, sand, fz);
      feet[leg].pad.copy(p);
      feet[leg].before.set(hx + beforeAt, desert.under(hx + beforeAt, fz, travel), fz);
      ankle.copy(p).setY(p.y + 0.5);
      along.subVectors(ankle, hip);
      const d = clamp(along.length(), LOWER - UPPER + 0.4, UPPER + LOWER - 0.3);
      along.normalize();
      const cos = (UPPER * UPPER + d * d - LOWER * LOWER) / (2 * UPPER * d);
      pole.set(0, 1, side * 0.8).normalize();
      pole.addScaledVector(along, -pole.dot(along)).normalize();
      bend.copy(hip).addScaledVector(along, UPPER * cos).addScaledVector(pole, UPPER * Math.sqrt(Math.max(0, 1 - cos * cos)));
      axis.crossVectors(pole, along).normalize(); // the hinge, roughly fore and aft
      const hinge = axis.clone();
      limbs.upper.setMatrixAt(leg, frameOf(basis, hip, pole.subVectors(bend, hip).normalize(), hinge));
      limbs.lower.setMatrixAt(leg, frameOf(basis, bend, pole.subVectors(ankle, bend).normalize(), hinge));
      limbs.knee.setMatrixAt(leg, frameOf(basis, bend, pole.set(0, 1, 0), hinge));
      // The pad stays level and settles a little off true.
      limbs.foot.setMatrixAt(leg, m.compose(p, q.setFromEuler(e.set(0.05 * Math.sin(leg * 2.1), leg * 0.7, 0.05 * Math.cos(leg * 1.3))), one));

      const site = leg % SITES.joint;
      const work = Math.max(level("joint", site), 0.25 * Math.exp(-age / 0.3) * weight, 0.7 * state.journey.blaze);
      colour.setRGB(...tint("joint", site)).multiplyScalar(0.04 + 2.2 * work * work);
      rings.setMatrixAt(leg * 2, frameOf(basis, bend, pole.set(0, 1, 0), hinge));
      rings.setColorAt(leg * 2, colour);
      rings.setMatrixAt(leg * 2 + 1, frameOf(basis, hip, pole.set(0, 1, 0), hinge));
      rings.setColorAt(leg * 2 + 1, colour.multiplyScalar(0.7));
      // The knee lamp flashes as its own foot comes down.
      const kickTrack = seats.kick?.[0]?.[leg % Math.max(1, seats.kick[0].length)];
      const beat = Math.max(Math.exp(-age / 0.28) * weight, kickTrack ? 0.5 * (parts[kickTrack[0]]?.attack ?? 0) : 0, 0.6 * state.journey.blaze);
      colour.setRGB(...LIGHTS.kick[0]).multiplyScalar(0.25 + 4.5 * beat);
      lamps.setMatrixAt(leg, m.compose(p.copy(bend).setY(bend.y + 0.64), q.identity(), one));
      lamps.setColorAt(leg, colour);
    }
    for (const mesh of [...Object.values(limbs), rings, lamps]) mesh.instanceMatrix.needsUpdate = true;
    rings.instanceColor.needsUpdate = lamps.instanceColor.needsUpdate = true;
    return fire;
  }

  return { root, places, feet, steam, assign, update, dispose() {} };
}
