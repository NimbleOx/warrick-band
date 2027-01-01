import * as THREE from "three";
import { dice, tau, v3 } from "./gl.js";
import { all, ball, block, cut, drape, join, rod, skin } from "./clay.js";
import { BONE_COUNT, farCamel, fineCamel, poseCamel } from "./camel.js";
import { forge, PAINT, shaded } from "./kit.js";
import { GRIP, HER, lamplighter, lantern, staff } from "./lamplighter.js";

// Everyone in the story: the lamplighter with her flame, the beasts that
// carry her oil, the riders who walk beside the city, and the people at its
// rails. Metres; everybody is modelled facing +x with their feet at y = 0.
const P = {
  ...PAINT,
  skin: [0.33, 0.175, 0.105, 10], coat: [0.075, 0.1, 0.135, 5], cape: [0.3, 0.215, 0.14, 5], scarf: [0.4, 0.075, 0.04, 5], wool: [0.34, 0.2, 0.09, 5], umber: [0.13, 0.09, 0.062, 5], umberCloth: [0.24, 0.15, 0.09, 5],
  straw: [0.42, 0.3, 0.14, 15], boot: [0.085, 0.05, 0.03, 10], belt: [0.11, 0.06, 0.034, 10], satchel: [0.2, 0.105, 0.05, 10], copper: [0.5, 0.24, 0.11, 4],
  hide: [0.4, 0.265, 0.15, 12], dark: [0.055, 0.036, 0.026, 12],
};

const { sin, cos, max, min, hypot, PI } = Math;
/** A geometry from one build. */
const part = (build) => { const f = forge(); build(f); return f.geometry(); };
/** Folds that hang from `top` and deepen on the way down. */
const hang = (n, deep, top, long, phase = 0) => (a, y) => {
  const t = max(0, min(1, (top - y) / long));
  return deep * t * (0.6 * sin(a * n + phase + 1.3 * sin(a * 2 + phase)) + 0.4 * sin(a * (n * 1.7) - phase * 2 + y * 3));
};

// ── Townsfolk ──
// Seven of them: hands on the rail, arms folded, pointing, a child on a hip,
// one old and bent on a stick, one with a jar, one small.
function folk(which) {
  const rng = dice(17 + which * 31);
  const robe = [P.madder, P.indigo, P.linen, P.saffron, P.moss, P.plum, P.linen][which], wrap = [P.linen, P.saffron, P.madder, P.linen, P.umberCloth, P.indigo, P.madder][which];
  const tall = [1, 1.05, 0.96, 0.94, 0.9, 1, 0.66][which], bent = which === 4 ? 0.16 : 0.02;
  return part((f) => f.at(0, 0, 0, 0, () => {
    const lean = (y) => bent * max(0, y - 0.8) ** 1.3;
    const gown = drape([[0.03, 0, 0, 0.225, 0.25], [0.4, 0.01, 0, 0.185, 0.205], [0.82, 0.005, 0, 0.148, 0.18], [1, lean(1), 0, 0.128, 0.165], [1.22, lean(1.22), 0, 0.13, 0.205], [1.36, lean(1.36), 0, 0.105, 0.17], [1.45, lean(1.45), 0, 0.06, 0.07]], hang(8 + which % 3, 0.03, 1.02, 0.9, which * 1.7));
    f.paint(shaded(robe, 0.9 + 0.3 * rng()));
    const sx = lean(1.34);
    // Shoulder, elbow, hand for each arm.
    const reach = {
      rail: [[0.05, 1.08, 0.255], [0.3, 1.06, 0.2]], fold: [[0.03, 1.09, 0.25], [0.18, 1.12, -0.05]], point: [[0.2, 1.24, 0.26], [0.5, 1.4, 0.2]], down: [[-0.02, 1.07, 0.24], [0.04, 0.82, 0.22]],
      hip: [[0.04, 1.06, 0.27], [0.21, 1.04, 0.13]], stick: [[0.12, 1.02, 0.25], [0.34, 0.98, 0.2]], head: [[0.1, 1.52, 0.31], [0.02, 1.82, 0.15]],
    };
    const arms = [["rail", "rail"], ["fold", "fold"], ["point", "down"], ["hip", "down"], ["stick", "down"], ["head", "down"], ["rail", "down"]][which];
    const sleeves = arms.map((name, i) => { const s = i ? -1 : 1, [e, h] = reach[name]; return all(0.05, rod(sx, 1.33, 0.165 * s, e[0] + sx, e[1], e[2] * s, 0.068, 0.056), rod(e[0] + sx, e[1], e[2] * s, h[0] + sx, h[1], h[2] * s, 0.056, 0.062)); });
    skin(f, (x, y, z) => join(join(gown(x, y, z), sleeves[0](x, y, z), 0.05), sleeves[1](x, y, z), 0.05) - 0.003 * sin(y * 40 + z * 23), [-0.36, -0.02, -0.4, 0.66, which === 5 ? 1.94 : 1.52, 0.42], 0.024, (x, y) => max(0, 0.9 - y) * 0.7);
    f.paint(P.skin);
    arms.forEach((name, i) => { const s = i ? -1 : 1, h = reach[name][1]; skin(f, all(0.02, ball(h[0] + sx + 0.03, h[1] - 0.005, h[2] * s, 0.05, 0.026, 0.034), rod(h[0] + sx + 0.05, h[1] - 0.01, h[2] * s, h[0] + sx + 0.1, h[1] - 0.02, h[2] * s, 0.017, 0.012)), [h[0] + sx - 0.05, h[1] - 0.06, h[2] * s - 0.06, h[0] + sx + 0.14, h[1] + 0.05, h[2] * s + 0.06], 0.013); });
    const hx = lean(1.55) + 0.02, hy = 1.56;
    skin(f, (x, y, z) => { const s = Math.abs(z); return all(0.03, ball(hx - 0.005, hy + 0.025, 0, 0.092, 0.108, 0.076), ball(hx + 0.03, hy - 0.04, 0, 0.062, 0.062, 0.052), rod(hx + 0.088, hy + 0.012, 0, hx + 0.108, hy - 0.025, 0, 0.008, 0.012), rod(hx - 0.02, hy - 0.03, 0, sx, 1.42, 0, 0.048, 0.05))(x, y, z) + 0.012 * max(0, 1 - hypot((x - hx - 0.09) * 30, (y - hy - 0.008) * 60, (s - 0.03) * 45)); }, [hx - 0.13, 1.36, -0.11, hx + 0.15, hy + 0.16, 0.11], 0.0135);
    // Head cloths: a shawl over head and shoulders, a turban, a cap.
    f.paint(shaded(wrap, 0.9 + 0.3 * rng()));
    if (which % 3 === 1) {
      skin(f, (x, y, z) => { const a = Math.atan2(z, x - hx), r = hypot(x - hx + 0.012, z * 1.1), t = (y - hy - 0.075 + 0.05 * (x - hx)) ; return join(hypot(r - 0.084 + 0.006 * sin(a * 3 + y * 90), t) - 0.043, ball(hx - 0.012, hy + 0.095, 0, 0.085, 0.052, 0.077)(x, y, z), 0.02) - 0.004 * sin(y * 150 + a * 2); }, [hx - 0.18, hy - 0.02, -0.17, hx + 0.16, hy + 0.2, 0.17], 0.0125);
      skin(f, all(0.03, rod(sx - 0.03, 1.4, -0.12, sx + 0.02, 1.42, 0.12, 0.05), rod(sx - 0.09, 1.4, 0.06, sx - 0.17, 1.08, 0.09, 0.045, 0.05)), [sx - 0.27, 0.98, -0.2, sx + 0.12, 1.52, 0.2], 0.018);
    } else {
      const shawl = drape([[1.02, sx - 0.09, 0, 0.15, 0.225], [1.2, sx - 0.05, 0, 0.17, 0.245], [1.34, sx - 0.02, 0, 0.14, 0.2], [1.44, hx - 0.03, 0, 0.112, 0.125], [1.55, hx - 0.018, 0, 0.114, 0.1], [1.64, hx - 0.015, 0, 0.108, 0.092], [1.69, hx - 0.018, 0, 0.07, 0.06]], hang(6, 0.022, 1.5, 0.5, which));
      skin(f, (x, y, z) => cut(shawl(x, y, z), ball(hx + 0.12, hy - 0.01, 0, 0.1, 0.105, 0.066)(x, y, z), 0.025), [sx - 0.32, 0.95, -0.3, hx + 0.2, 1.76, 0.3], 0.018, (x, y) => max(0, 1.2 - y) * 1.4);
    }
    if (which === 3) {
      // The child on her hip.
      f.paint(P.saffron);
      skin(f, all(0.05, ball(0.13, 1.1, 0.2, 0.085, 0.14, 0.08), rod(0.15, 1.18, 0.17, 0.06, 1.3, 0.1, 0.035), rod(0.14, 1, 0.23, 0.2, 0.86, 0.26, 0.045, 0.035)), [-0.02, 0.78, 0.02, 0.3, 1.4, 0.34], 0.018);
      f.paint(P.skin);
      skin(f, all(0.02, ball(0.15, 1.33, 0.2, 0.068, 0.078, 0.064), ball(0.17, 1.3, 0.2, 0.05, 0.045, 0.045)), [0.05, 1.22, 0.1, 0.26, 1.44, 0.3], 0.013);
      f.paint(P.dark);
      skin(f, (x, y, z) => max(ball(0.145, 1.34, 0.2, 0.075, 0.083, 0.07)(x, y, z), x - 0.17 - (y - 1.34) * 0.7), [0.05, 1.22, 0.1, 0.26, 1.46, 0.3], 0.013);
    } else if (which === 4) f.paint(P.timber).tube([v3(0.42, 0, 0.21), v3(0.41, 0.6, 0.205), v3(0.4, 1.12, 0.2), v3(0.36, 1.17, 0.2)], 0.017, 8);
    else if (which === 5) f.paint(P.rose).at(hx - 0.01, hy + 0.13, 0.02, 0, () => f.lathe([[0, 0], [0.07, 0.004], [0.13, 0.09], [0.15, 0.17], [0.12, 0.27], [0.06, 0.33], [0.055, 0.37], [0.08, 0.4], [0.05, 0.4]], 20));
  }, 0, 0, tall));
}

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
  bones.foreL.add(lampHook.add(mesh(lantern())));
  bones.foreR.add(pole.add(mesh(staff())));
  lampHook.position.set(0.006, -GRIP, 0.02);
  pole.position.set(0.006, -GRIP, -0.02);
  const figure = new THREE.SkinnedMesh(lamplighter(), matter);
  figure.frustumCulled = false;
  figure.bind(new THREE.Skeleton(HER.map(([name]) => bones[name]), HER.map(([, , x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z))), new THREE.Matrix4());
  solid.add(figure);
  solid.add(her);

  // The beasts: hers, bent by their bones, and the train that keeps pace with
  // the city, each in stiff pieces.
  const CLOSE = 3, TRAIN = 20, herd = (geometry, count) => { const made = new THREE.InstancedMesh(geometry, matter, count); made.frustumCulled = false; made.instanceMatrix.setUsage(THREE.DynamicDrawUsage); solid.add(made); return made; };
  const sculpted = fineCamel();
  const near = Array.from({ length: CLOSE }, () => {
    const made = new THREE.SkinnedMesh(sculpted, matter), bones = Array.from({ length: BONE_COUNT }, () => new THREE.Bone());
    made.frustumCulled = false;
    made.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    solid.add(made);
    return made;
  });
  const stiff = farCamel().map(([bone, geometry]) => [bone, herd(geometry, TRAIN)]);
  const posed = Array.from({ length: BONE_COUNT }, () => new THREE.Matrix4()), stand = new THREE.Matrix4();
  // Lead ropes, each a chain of short lengths.
  const LINKS = 12, cord = forge();
  cord.paint(P.rope).line(v3(0, -0.5, 0), v3(0, 0.5, 0), 0.011);
  const links = herd(cord.geometry(), LINKS * 4);

  // Townsfolk, on the hull; and a few on foot with the train.
  const KINDS = 7, DROVERS = 14;
  const crowd = Array.from({ length: KINDS }, (_, which) => {
    const at = city.stands.filter((_, i) => i % KINDS === which);
    const made = new THREE.InstancedMesh(folk(which), matter, at.length);
    at.forEach(([x, y, z, yaw], i) => made.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(0, yaw - Math.PI / 2, 0)), one)));
    made.frustumCulled = false;
    walker.root.add(made);
    return made;
  });
  const drovers = herd(folk(1), DROVERS);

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
  function finish() {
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
