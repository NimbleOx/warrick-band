import * as THREE from "three";
import { tau, v3 } from "./gl.js";
import { BONE_COUNT, poseCamel } from "./camel.js";
import { forge, PAINT } from "./kit.js";
import { GRIP, HER } from "./lamplighter.js";
import { COARSE } from "./sculpt.js";
import { FIGURES } from "./studio.js";
import { KINDS } from "./townsfolk.js";

// Everyone in the story: the lamplighter with her flame, the beasts that
// carry her oil, the riders who walk beside the city, and the people at its
// rails. Metres; everybody is modelled facing +x with their feet at y = 0.
const P = { ...PAINT, straw: [0.42, 0.3, 0.14, 15], umber: [0.13, 0.09, 0.062, 5] };

// Nearer the lens than this they are carved finely, metres.
const CLOSE_BY = 11, MIDDLING = 48;
// What a robe's own dye is multiplied by, so that no two neighbours dress alike.
const DYES = [[1, 1, 1], [0.5, 0.9, 1.5], [0.8, 0.72, 0.66], [1, 1, 1], [0.42, 1.15, 1.1], [1.15, 1.05, 0.8], [0.6, 0.6, 0.64], [0.9, 0.62, 0.8]];

export function createPeople(solid, matter, city, walker) {
  const m = new THREE.Matrix4(), n = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = v3(), one = v3(1, 1, 1);
  // Her.
  const her = new THREE.Group();
  her.rotation.order = "YXZ";
  const mesh = (geometry) => { const made = new THREE.Mesh(geometry, matter); made.frustumCulled = false; return made; };
  const bones = {}, joints = {};
  for (const [name, parent, x, y, z] of HER) {
    const b = new THREE.Group(), o = joints[parent] ?? [0, 0, 0];
    joints[name] = [x, y, z];
    b.position.set(x - o[0], y - o[1], z - o[2]);
    (bones[parent] ?? her).add(b);
    bones[name] = b;
  }
  const { hips, torso } = bones, rest = hips.position.y, lampHook = new THREE.Group(), pole = new THREE.Group();
  bones.foreL.add(lampHook.add(mesh(FIGURES.lamplighter[1][1])));
  bones.foreR.add(pole.add(mesh(FIGURES.lamplighter[2][1])));
  lampHook.position.set(0.006, -GRIP, 0.02);
  pole.position.set(0.006, -GRIP, -0.02);
  const figure = new THREE.SkinnedMesh(FIGURES.lamplighter[0][1], matter);
  figure.frustumCulled = false;
  figure.bind(new THREE.Skeleton(HER.map(([name]) => bones[name]), HER.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z))), new THREE.Matrix4());
  solid.add(figure);
  solid.add(her);

  // The beasts: hers, bent by their bones, and the train that keeps pace with
  // the city, each in stiff pieces.
  const CLOSE = 3, TRAIN = 20, herd = (geometry, count) => { const made = new THREE.InstancedMesh(geometry, matter, count); made.frustumCulled = false; made.instanceMatrix.setUsage(THREE.DynamicDrawUsage); solid.add(made); return made; };
  const sculpted = FIGURES.camel[0][1];
  const near = Array.from({ length: CLOSE }, () => {
    const made = new THREE.SkinnedMesh(sculpted, matter), bones = Array.from({ length: BONE_COUNT }, () => new THREE.Bone());
    made.frustumCulled = false;
    made.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    solid.add(made);
    return made;
  });
  const stiff = FIGURES.camels.map(([bone, geometry]) => [bone, herd(geometry, TRAIN)]);
  const posed = Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4()), stand = new THREE.Matrix4();
  // Lead ropes, each a chain of short lengths.
  const LINKS = 12, cord = forge();
  cord.paint(P.rope).line(v3(0, -0.5, 0), v3(0, 0.5, 0), 0.011);
  const links = herd(cord.geometry(), LINKS * 4);

  // Townsfolk, on the hull; and a few on foot with the train.
  const DROVERS = 14;
  const crowd = Array.from({ length: KINDS }, (_, which) => {
    const mine = city.stands.filter((s) => s[4] === which), tint = mine.map(([x, , z]) => new THREE.Color(...DYES[Math.abs(Math.round(x * 7 + z * 13)) % DYES.length]));
    const at = mine.map(([x, y, z, yaw]) => new THREE.Matrix4().compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw - Math.PI / 2, 0)), one));
    const made = [[FIGURES[`folk${which}`][0], 4], ...COARSE.map((_, i) => [FIGURES.crowd[which + i * KINDS], [26, at.length][i]])].map(([[, geometry], count]) => {
      const made = new THREE.InstancedMesh(geometry, matter, count);
      made.frustumCulled = false;
      made.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      walker.root.add(made);
      return { mesh: made, most: count };
    });
    return { at, made, tint };
  });
  const drovers = herd(crowd[1].made[1].mesh.geometry, DROVERS);

  // The basket she is hauled up in, and its rope.
  const wicker = forge();
  wicker.paint(P.timber).lathe([[0, 0], [1.05, 0], [1.2, 0.5], [1.22, 1.05], [1.28, 1.1], [1.12, 1.1], [1.02, 0.1], [0, 0.1]], 16);
  for (let k = 0; k < 14; k++) { const a = k / 14 * tau; wicker.paint(k % 2 ? P.umber : P.straw).bar(v3(1.08 * Math.cos(a), 0, 1.08 * Math.sin(a)), v3(1.26 * Math.cos(a), 1.08, 1.26 * Math.sin(a)), 0.07); }
  for (let k = 0; k < 4; k++) { const a = (k + 0.5) / 4 * tau; wicker.paint(P.rope).line(v3(1.2 * Math.cos(a), 1.1, 1.2 * Math.sin(a)), v3(0, 3.6, 0), 0.025); }
  const basket = mesh(wicker.geometry()), fall = forge();
  fall.paint(P.rope).line(v3(), v3(0, 1, 0), 0.035);
  const rope = mesh(fall.geometry());
  solid.add(basket, rope);

  const flame = v3(), turned = new THREE.Quaternion(), tilt = new THREE.Quaternion(), down = v3(0, -1, 0), rise = v3(0, 1, 0);
  const soft = (x, a, b) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const spot = v3(), target = v3(), reach = v3(), side = v3(), first = v3(), second = v3();
  /** Two bones from the shoulder so that the hand comes to `at`, elbow down and out. */
  function bendArm(which, at, out) {
    const arm = bones[`arm${which}`], fore = bones[`fore${which}`], a = 0.28, c = GRIP;
    target.set(at[0], at[1] - joints.torso[1], at[2]).sub(arm.position);
    const d = Math.min(target.length(), a + c - 0.004);
    reach.copy(target).normalize();
    const along = (a * a + d * d - c * c) / (2 * d), off = Math.sqrt(Math.max(0, a * a - along * along));
    side.set(-0.35, -1, 0.55 * out);
    side.addScaledVector(reach, -side.dot(reach)).normalize();
    first.copy(reach).multiplyScalar(along).addScaledVector(side, off);
    second.copy(reach).multiplyScalar(d).sub(first).normalize();
    arm.quaternion.setFromUnitVectors(down, first.normalize());
    fore.quaternion.copy(arm.quaternion).invert().multiply(tilt.setFromUnitVectors(down, second));
  }
  let beasts = 0, train = 0, walkers = 0, ropes = 0;
  function begin(time = 0) {
    hour = time;
    beasts = train = walkers = ropes = touching = 0;
    for (const made of near) made.visible = false;
    her.visible = figure.visible = basket.visible = rope.visible = false;
  }
  /**
   * Put her somewhere. `stride` is metres walked (it drives her legs),
   * `pose`: walk, stand, raise (the lamp held high), climb, shelter (bent
   * round the flame), offer (the flame put to the wick). `tilt` leans her
   * with the ground. `base`, if given, is a frame she stands in.
   */
  function place({ at, yaw = 0, stride = 0, pose = "walk", lift = 1, time = 0, base = null, wind = 0, under = null }) {
    her.visible = figure.visible = true;
    her.position.set(...(at.isVector3 ? at.toArray() : at));
    her.rotation.set(0, yaw, 0);
    if (base) {
      her.updateMatrix();
      m.multiplyMatrices(base, her.matrix).decompose(her.position, her.quaternion, p);
    }
    const going = pose === "walk" || pose === "climb";
    const climb = pose === "climb" ? 1 : 0, raise = pose === "raise" ? lift : 0, offer = pose === "offer" ? lift : 0, shelter = pose === "shelter" ? lift : 0;
    // One cycle is two steps. Each foot comes down on its heel, stays where
    // it is while she passes over it, and leaves by the toe.
    const WALK = climb ? 1.1 : 1.3, STANCE = 0.6, phase = stride / WALK, a = phase * tau, s = Math.sin(a), b = bones, step = going ? 0.5 : 0;
    const low = going ? -0.042 + 0.014 * Math.cos(a * 2) : -0.008 - 0.055 * shelter - 0.012 * raise;
    hips.position.set(0, rest + low, going ? 0.014 * Math.sin(a + 0.4) : 0.008);
    hips.rotation.set(going ? 0.03 * Math.sin(a + 0.4) : 0, going ? 0.1 * Math.cos(a) : 0, -0.02 * climb);
    if (under && !base) her.updateMatrixWorld();
    for (const [k, sign, off] of [["L", -1, 0], ["R", 1, 0.5]]) {
      const t = (((phase + off) % 1) + 1) % 1, half = WALK * STANCE / 2, air = Math.max(0, (t - STANCE) / (1 - STANCE)), foot = joints[`foot${k}`], top = joints[`thigh${k}`];
      let fore, up = 0, roll = 0, ground = 0;
      if (going) {
        const land = soft(air, 0.72, 1) - soft(t, 0, 0.1) * (t < STANCE ? 1 : 0), push = t < STANCE ? soft(t / STANCE, 0.6, 1) : 1 - soft(air, 0.05, 0.6);
        fore = t < STANCE ? half * (1 - 2 * t / STANCE) : half * (2 * air * air * (3 - 2 * air) - 1);
        roll = 0.34 * Math.max(0, t < STANCE ? 1 - soft(t, 0, 0.1) : land) - 0.75 * push;
        up = (climb ? 0.17 : 0.055) * Math.sin(Math.PI * air) ** 1.4 + 0.085 * push * push + climb * 0.34 * fore;
        fore += 0.035 * push;
      } else {
        // Weight on one leg, the other a little ahead and turned out.
        fore = (sign > 0 ? 0.055 : -0.05) + (sign > 0 ? 0.13 : -0.1) * shelter + (sign > 0 ? 0.05 : -0.06) * raise;
      }
      if (under && !base) { spot.set(fore, 0, foot[2]).applyMatrix4(her.matrixWorld); ground = Math.max(-0.12, Math.min(0.16, under(spot.x, spot.z) - spot.y)); }
      // From the hip to the ankle, knee forward.
      const thigh = top[1] - joints[`shin${k}`][1], shin = joints[`shin${k}`][1] - foot[1], dx = fore - hips.position.x, dy = foot[1] + up + ground - (hips.position.y + top[1] - rest);
      const d = Math.min(Math.hypot(dx, dy), (thigh + shin) * 0.9992), line = Math.atan2(dx, -dy), bend = Math.acos(Math.max(-1, Math.min(1, (thigh * thigh + d * d - shin * shin) / (2 * thigh * d))));
      const hip = line + bend, kx = thigh * Math.sin(hip), ky = -thigh * Math.cos(hip), lower = Math.atan2(d * Math.sin(line) - kx, -(-d * Math.cos(line) - ky));
      b[`thigh${k}`].rotation.set(0, going ? -hips.rotation.y : -0.14 * sign, hip - hips.rotation.z);
      b[`shin${k}`].rotation.z = lower - hip;
      b[`foot${k}`].rotation.set(-hips.rotation.x, 0, roll - lower);
    }
    const breath = 0.008 * Math.sin(time * 1.7);
    torso.rotation.set(-0.7 * hips.rotation.x, -1.7 * hips.rotation.y, -0.035 - 0.1 * climb - 0.24 * shelter - 0.12 * offer - 0.05 * wind + 0.04 * raise + breath);
    b.head.rotation.set(0.05 * Math.sin(time * 0.6), 0.1 * Math.sin(time * 0.37) * (1 - shelter) + 0.7 * hips.rotation.y, 0.02 + 0.26 * raise - 0.22 * shelter + 0.16 * offer + 0.1 * climb);
    // Where each hand is, in the frame of her chest: ahead, up, and out. The
    // lamp is always in her left; her right has the pole, or shields the flame.
    const mixed = (rest, up, mid, near) => rest.map((v, i) => v + (up[i] - v) * raise + (mid[i] - v) * offer + (near[i] - v) * shelter);
    const swing = 0.06 * s * step;
    bendArm("L", mixed([0.27 + 0.1 * climb + swing, 1.0 + 0.14 * climb, -0.25], [0.3, 1.86, -0.2], [0.5, 1.42, -0.09], [0.31, 1.2, -0.05]), -1);
    bendArm("R", mixed([0.31 - swing, 1.14 + 0.06 * climb, 0.27], [0.28, 1.16, 0.27], [0.36, 1.2, 0.12], [0.41, 1.0, 0.085]), 1);
    pole.visible = pose !== "shelter" && pose !== "offer";
    // Pole and lamp hang and stand true, whatever her arms are doing.
    torso.updateWorldMatrix(true, true);
    her.getWorldQuaternion(q);
    pole.quaternion.copy(b.foreR.getWorldQuaternion(turned).invert()).multiply(q).multiply(tilt.setFromEuler(e.set(-0.03, 0, -0.06 + 0.12 * s * step)));
    lampHook.quaternion.copy(b.foreL.getWorldQuaternion(turned).invert()).multiply(q).multiply(tilt.setFromEuler(e.set(0.05 * Math.sin(time * 2.3), 0, 0.14 * s * step + 0.2 * wind * Math.sin(time * 5.1))));
    her.updateMatrixWorld(true);
    if (!base) {
      for (const k of ["L", "R"]) contact(ankle.set(0.05, 0, 0).applyMatrix4(b[`foot${k}`].matrixWorld), 0.17);
      contact(ankle.set(0, -0.36, 0).applyMatrix4(hips.matrixWorld), 0.36);
    }
    hitch.set(-0.24, -0.14, 0.128).applyMatrix4(torso.matrixWorld);
    return flame.set(0, -0.256, 0).applyMatrix4(lampHook.matrixWorld);
  }

  // Where the last beast can be led from and followed by, and where a rope is made fast to her.
  const swayed = v3(), nose = v3(), croup = v3(), hitch = v3(), ankle = v3(), sole = v3();
  let hour = 0;
  /**
   * A beast at a place, walking or standing; returns where its lamp hangs.
   * `gone` is metres walked. Those in front of the lens are `close`.
   */
  function lead(x, y, z, yaw, gone, seed = 0, pitch = 0, under = null, close = false) {
    close &&= beasts < CLOSE;
    if (!close && train >= TRAIN) return swayed;
    stand.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, pitch, "YZX")), one);
    const bones = close ? near[beasts].skeleton.bones.map((b) => b.matrixWorld) : posed;
    poseCamel(bones, stand, gone, seed, hour, under);
    if (close) {
      near[beasts++].visible = true;
      for (let k = 0; k < 4; k++) contact(ankle.set(k < 2 ? 0.63 : -0.7, 0.1, k & 1 ? -0.2 : 0.2).applyMatrix4(bones[9 + k * 4]), 0.24);
      contact(ankle.set(0.4, 1.15, 0).applyMatrix4(bones[0]), 0.85);
      contact(ankle.set(-0.5, 1.15, 0).applyMatrix4(bones[0]), 0.85);
    }
    else {
      for (const [bone, mesh] of stiff) mesh.setMatrixAt(train, bones[bone]);
      train++;
    }
    nose.set(2.0, 2.2, 0).applyMatrix4(bones[3]);
    croup.set(-0.56, 2.0, 0).applyMatrix4(bones[0]);
    return swayed.set(-0.44, 2.88, 0).applyMatrix4(bones[0]);
  }
  /** A slack rope between two places. */
  function tether(from, to, sag = 0.22) {
    if (ropes >= 4) return;
    for (let k = 0; k < LINKS; k++) {
      const at = (u, out) => { out.lerpVectors(from, to, u); out.y -= 4 * sag * u * (1 - u); return out; };
      at(k / LINKS, ankle); at((k + 1) / LINKS, sole);
      const long = ankle.distanceTo(sole);
      target.copy(sole).sub(ankle).normalize();
      links.setMatrixAt(ropes * LINKS + k, m.compose(p.copy(ankle).add(sole).multiplyScalar(0.5), q.setFromUnitVectors(rise, target), reach.set(1, long * 1.06, 1)));
    }
    ropes++;
  }
  function drover(x, y, z, yaw) {
    if (walkers < DROVERS) drovers.setMatrixAt(walkers++, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), one));
  }
  // What stands over the sand near the lens, for the shade under it.
  const { uContact, uContactZone } = matter.uniforms;
  let touching = 0;
  const contact = (at, size) => { if (touching < uContact.value.length) uContact.value[touching++].set(at.x, at.y, at.z, size); };
  function finish(eye) {
    // Whoever is near the lens is carved finely; everybody else is not.
    spot.copy(eye).applyMatrix4(m.copy(walker.root.matrixWorld).invert());
    for (const { at, made, tint } of crowd) {
      for (const { mesh } of made) mesh.count = 0;
      for (const [i, where] of at.entries()) {
        const away = Math.hypot(where.elements[12] - spot.x, where.elements[13] - spot.y, where.elements[14] - spot.z);
        let k = away < CLOSE_BY ? 0 : away < MIDDLING ? 1 : 2;
        while (made[k].mesh.count >= made[k].most) k++;
        made[k].mesh.setColorAt(made[k].mesh.count, tint[i]);
        made[k].mesh.setMatrixAt(made[k].mesh.count++, where);
      }
      for (const { mesh } of made) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }
    }
    const middle = uContactZone.value.set(0, 0, 0, 0);
    for (let i = 0; i < touching; i++) middle.add(uContact.value[i]);
    middle.divideScalar(Math.max(1, touching));
    let far = 0;
    for (let i = 0; i < touching; i++) far = Math.max(far, Math.hypot(uContact.value[i].x - middle.x, uContact.value[i].y - middle.y, uContact.value[i].z - middle.z));
    middle.w = touching ? far + 5 : 0;
    for (let i = touching; i < uContact.value.length; i++) uContact.value[i].set(0, -1e4, 0, 0);
    for (const [, mesh] of stiff) mesh.count = train, mesh.instanceMatrix.needsUpdate = true;
    links.count = ropes * LINKS;
    drovers.count = walkers;
    for (const made of [links, drovers]) made.instanceMatrix.needsUpdate = true;
  }
  /** The basket hanging at p from a rope that goes up to y = `to`. */
  function hang(p, to) {
    basket.visible = rope.visible = true;
    basket.position.set(p.x, p.y, p.z);
    rope.position.set(p.x, p.y + 3.6, p.z);
    rope.scale.set(1, Math.max(0.1, to - p.y - 3.6), 1);
  }
  return { hang, begin, place, lead, tether, drover, finish, nose, croup, hitch };
}
