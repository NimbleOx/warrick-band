// A person: a body of rounded parts that is posed afresh every frame.
//
// A musician says where the hips are, how the back leans and turns, and where
// each wrist and ankle should be; pose() works out the elbows and knees (the
// way a puppet's joints follow its hands) and puts every part in place. The
// parts are only as attached to each other as the arithmetic makes them, which
// keeps posing simple: nothing here is a skeleton to be animated.
//
// A figure faces +z. Its left is +x.
import * as THREE from "three";
import { V, aim, clamp, ease, facing, lathe, limb, matte, gloss, mesh, sphere, cylinder, box, torus, group, UP } from "./parts.js";

const SKIN = [0xf1c9a5, 0xe0ac7e, 0xc68a5c, 0xa66d45, 0x7c4a2c, 0x54321f];
const HAIR = [0x17120f, 0x2c1d14, 0x4a2f1c, 0x7a4a26, 0xb07a3c, 0x8d8d92, 0xd8c8a4, 0x7b2d26];
const TOPS = [0xf2a65a, 0xe9e2d2, 0x2f6f73, 0x34425e, 0x7a2e3a, 0x55633a, 0x2a2b33, 0xc9b458, 0xb86f6a, 0x8fb4e0, 0x4a3b63, 0xd96b3f];
const BOTTOMS = [0x1c1d24, 0x26303f, 0x2f2a26, 0x3a3f4d, 0x4a3a2c];
const SHOES = [0x111114, 0xa9a59c, 0x5a3521, 0x7a2e3a];
const STYLES = ["short", "crop", "bob", "long", "bun", "tail", "afro", "bald", "beanie", "cap"];

/** Who somebody is: made from a run of random numbers, so a song's band is the same each time. */
export function makeLook(random) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const style = pick(STYLES);
  const hair = pick(HAIR);
  return {
    skin: pick(SKIN),
    hair,
    style,
    top: pick(TOPS),
    sleeves: random() < 0.55 ? "long" : "short",
    bottom: pick(BOTTOMS),
    shoes: pick(SHOES),
    hat: pick(TOPS),
    height: 0.95 + random() * 0.11,
    build: 0.92 + random() * 0.2,
    glasses: random() < 0.22,
    beard: (style === "bald" || style === "crop" || style === "short" || style === "beanie") && random() < 0.3,
    headphones: false,
  };
}

const R = 0.118; // the head

function makeHead(look) {
  const skin = matte(look.skin, 0.7);
  const hair = matte(look.hair, 0.9);
  const dark = gloss(0x0c0c10, 0.25);
  const head = group();
  head.add(mesh(sphere(1, 28), skin, { scale: [R * 0.95, R * 1.07, R] }));
  head.add(mesh(sphere(0.019, 10), skin, { at: [0, -0.014, R * 0.97] })); // the nose
  for (const side of [-1, 1]) {
    head.add(mesh(sphere(0.0135, 10), dark, { at: [side * 0.041, 0.012, R * 0.9], shadow: false }));
    head.add(mesh(sphere(0.023, 10), skin, { at: [side * R * 0.92, -0.004, -0.004], scale: [0.5, 1, 0.75] }));
  }
  const mouth = mesh(sphere(1, 10), dark, { at: [0, -0.056, R * 0.865], scale: [0.02, 0.004, 0.012], shadow: false });
  head.add(mouth);

  // Hair: a cap tipped back so the hairline is high at the front, plus whatever the style adds
  const cap = (radius, reach, tip, material = hair) => {
    const made = mesh(new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI * reach), material);
    made.rotation.x = -tip;
    return made;
  };
  // What hangs behind and beside the face, leaving the face clear
  const drape = (radius, top, bottom, material = hair) =>
    mesh(new THREE.SphereGeometry(radius, 20, 10, Math.PI * 0.9, Math.PI * 1.2, Math.PI * top, Math.PI * (bottom - top)), material);
  const { style } = look;
  if (style === "short" || style === "bun" || style === "tail") head.add(cap(R * 1.07, 0.5, 0.42));
  if (style === "crop") head.add(cap(R * 1.045, 0.43, 0.3));
  if (style === "bob" || style === "long") {
    head.add(cap(R * 1.09, 0.5, 0.36));
    const sides = drape(R * 1.1, 0.3, style === "long" ? 0.93 : 0.8);
    sides.scale.set(1.04, style === "long" ? 1.75 : 1.12, 1.06);
    sides.position.set(0, style === "long" ? -0.07 : -0.012, -0.012);
    head.add(sides);
  }
  if (style === "bun") head.add(mesh(sphere(0.047, 14), hair, { at: [0, R * 0.98, -R * 0.42] }));
  if (style === "tail") {
    const tail = mesh(limb(0.03, 0.014, 0.2), hair, { at: [0, R * 0.42, -R * 0.98] });
    tail.rotation.x = Math.PI - 0.5;
    head.add(tail);
  }
  if (style === "afro") {
    const afro = cap(R * 1.42, 0.62, 0.5);
    afro.position.set(0, 0.03, -0.022);
    head.add(afro);
  }
  if (style === "beanie" || style === "cap") {
    const cloth = matte(look.hat, 0.9);
    head.add(cap(R * 1.09, style === "cap" ? 0.44 : 0.5, 0.3, cloth));
    if (style === "beanie") {
      const rim = mesh(torus(R * 1.05, 0.016), cloth, { at: [0, R * 0.16, -0.012] });
      rim.rotation.x = Math.PI / 2 - 0.3;
      head.add(rim);
    } else {
      head.add(mesh(cylinder(0.075, 0.075, 0.008, 20), cloth, { at: [0, R * 0.5, R * 1.02], turn: [0.18, 0, 0], scale: [1, 1, 1.15] }));
    }
    head.add(drape(R * 1.045, 0.42, 0.72)); // a little hair under it
  }
  if (look.beard) {
    const beard = mesh(new THREE.SphereGeometry(R * 1.02, 20, 8, Math.PI * 0.08, Math.PI * 0.84, Math.PI * 0.6, Math.PI * 0.34), hair);
    beard.scale.set(0.97, 1.1, 1.02);
    head.add(beard);
  }
  if (look.glasses) {
    const frame = gloss(0x101014, 0.3);
    for (const side of [-1, 1]) head.add(mesh(torus(0.027, 0.004), frame, { at: [side * 0.041, 0.012, R * 0.955], shadow: false }));
    head.add(mesh(box(0.03, 0.005, 0.005), frame, { at: [0, 0.016, R * 0.97], shadow: false }));
  }
  if (look.headphones) {
    const shell = gloss(0x16171c, 0.35);
    head.add(mesh(torus(R * 1.1, 0.011, Math.PI), shell));
    for (const side of [-1, 1]) {
      head.add(mesh(cylinder(0.04, 0.04, 0.035, 18), shell, { at: [side * R * 1.02, -0.004, -0.002], turn: [0, 0, Math.PI / 2] }));
    }
  }
  return { head, mouth };
}

function makeHand(look, side) {
  const skin = matte(look.skin, 0.7);
  const hand = group();
  hand.add(mesh(box(0.082, 0.1, 0.032, 0.014), skin, { at: [0, 0.05, 0] }));
  // The four fingers as one piece, hinged at the knuckles
  const fingers = group([mesh(box(0.078, 0.088, 0.026, 0.012), skin, { at: [0, 0.04, 0] })], { at: [0, 0.095, 0] });
  hand.add(fingers);
  const thumb = mesh(limb(0.014, 0.011, 0.055, 8), skin, { at: [side * 0.036, 0.03, -0.006] });
  thumb.rotation.set(-0.3, 0, -side * 0.75);
  hand.add(thumb);
  return { hand, fingers };
}

/**
 * Builds a figure. `look` is from makeLook().
 * Returns { group, head, chest, hands: { L, R }, size, pose(p, dt), neutral(p, seat), mouth(open) }.
 */
export function createFigure(look) {
  const s = look.height;
  const wide = look.build;
  const size = {
    hip: 0.92 * s, // how high the hips are, standing straight
    thigh: 0.42 * s,
    shin: 0.42 * s,
    ankle: 0.08 * s,
    upper: 0.285 * s,
    fore: 0.255 * s,
    hand: 0.17,
    shoulder: 0.185 * s * (0.92 + wide * 0.08),
    hipWide: 0.092 * s,
    waist: 0.11 * s,
    chest: 0.11 * s, // waist to the bottom of the ribs
    shoulderUp: 0.27 * s, // from there to the shoulders
    neck: 0.32 * s, // and to the base of the neck
    headUp: 0.155 * s,
    /** How high the eyes are, standing. */
    get eye() {
      return this.hip + this.waist + this.chest + this.neck + this.headUp;
    },
    /** How far a wrist reaches from the shoulder. */
    get reach() {
      return this.upper + this.fore;
    },
  };

  const skin = matte(look.skin, 0.7);
  const top = matte(look.top, 0.86);
  const bottom = matte(look.bottom, 0.9);
  const shoe = gloss(look.shoes, 0.5);
  const sleeve = look.sleeves === "long" ? top : skin;
  const root = group([], { name: "figure" });

  const pelvis = mesh(sphere(1, 22), bottom, { at: [0, -0.01, 0], scale: [0.15 * wide * s, 0.12 * s, 0.108 * wide * s] });
  // The waist: where the shirt meets the trousers, and where the back bends
  const belly = mesh(sphere(1, 22), top, { scale: [0.138 * wide * s, 0.1 * s, 0.098 * wide * s] });
  // The trunk, turned like a vase and pressed flatter: narrow at the waist,
  // widest at the shoulders, closing in to the neck
  const chest = group();
  const trunk = [[0.0, -0.06], [0.11, -0.055], [0.128, -0.02], [0.134, 0.04], [0.146, 0.12], [0.163, 0.2], [0.176, 0.255], [0.168, 0.292], [0.13, 0.318], [0.075, 0.332], [0.05, 0.34], [0, 0.342]];
  chest.add(mesh(lathe(trunk.map(([r, y]) => [r * s, y * s]), 28), top, { scale: [wide * 1.05, 1, 0.66 * wide] }));
  chest.add(mesh(cylinder(0.042 * s, 0.05 * s, 0.1 * s, 14), skin, { at: [0, size.neck + 0.035, 0.004] }));
  const { head, mouth } = makeHead(look);
  head.scale.setScalar(0.96 + s * 0.06);
  root.add(pelvis, belly, chest, head);

  const arms = {};
  const legs = {};
  const hands = {};
  for (const [name, side] of [["L", 1], ["R", -1]]) {
    const { hand, fingers } = makeHand(look, side);
    hands[name] = hand;
    arms[name] = {
      side,
      upper: mesh(limb(0.052 * s, 0.041 * s, size.upper), top),
      fore: mesh(limb(0.0425 * s, 0.031 * s, size.fore), sleeve),
      hand,
      fingers,
      elbow: V(),
      shoulder: V(),
      wrist: V(),
    };
    const foot = group([mesh(box(0.098, 0.072, 0.25, 0.03), shoe, { at: [0, -size.ankle + 0.036, 0.065] })]);
    legs[name] = {
      side,
      thigh: mesh(limb(0.078 * s * wide, 0.058 * s, size.thigh), bottom),
      shin: mesh(limb(0.056 * s, 0.042 * s, size.shin), bottom),
      foot,
      knee: V(),
      hip: V(),
      ankle: V(),
    };
    root.add(arms[name].upper, arms[name].fore, hand, legs[name].thigh, legs[name].shin, foot);
  }

  // Working space, reused every frame
  const qPelvis = new THREE.Quaternion();
  const qChest = new THREE.Quaternion();
  const qMid = new THREE.Quaternion();
  const qHead = new THREE.Quaternion();
  const qTmp = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const v = { a: V(), b: V(), c: V(), d: V(), pole: V(), waist: V(), base: V(), back: V() };
  let look3 = { yaw: 0, pitch: 0, roll: 0 }; // the head, smoothed

  // Where the middle joint of a two-part limb goes: `a` and `b` are the parts'
  // lengths, and the joint bends towards `pole`. `end` is moved in if it's out
  // of reach.
  function bend(root, end, a, b, pole, mid) {
    const dir = v.c.subVectors(end, root);
    const far = dir.length();
    const d = clamp(far, Math.abs(a - b) + 0.004, a + b - 0.002);
    if (far > 1e-6) dir.divideScalar(far);
    else dir.set(0, -1, 0);
    end.copy(root).addScaledVector(dir, d);
    const along = (a * a + d * d - b * b) / (2 * d);
    const out = Math.sqrt(Math.max(0, a * a - along * along));
    const side = v.d.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (side.lengthSq() < 1e-8) side.set(dir.z, 0, -dir.x).addScaledVector(dir, 0);
    side.normalize();
    mid.copy(root).addScaledVector(dir, along).addScaledVector(side, out);
  }

  /**
   * Puts the body where `p` says (see neutral() for what's in it). `dt` is the
   * time since the last frame, for the head, which turns at its own pace.
   */
  function pose(p, dt = 0.016) {
    const turn = p.turn ?? 0;
    euler.set((p.lean ?? 0) * 0.35, turn, -(p.sway ?? 0) * 0.35, "YXZ");
    qPelvis.setFromEuler(euler);
    euler.set(p.lean ?? 0, turn + (p.twist ?? 0), -(p.sway ?? 0), "YXZ");
    qChest.setFromEuler(euler);
    qMid.copy(qPelvis).slerp(qChest, 0.5);

    pelvis.position.copy(p.hips);
    pelvis.quaternion.copy(qPelvis);
    v.waist.set(0, size.waist, 0).applyQuaternion(qPelvis).add(p.hips);
    belly.position.copy(v.waist);
    belly.quaternion.copy(qMid);
    v.base.set(0, size.chest, 0).applyQuaternion(qMid).add(v.waist);
    chest.position.copy(v.base);
    chest.quaternion.copy(qChest);

    // The head turns towards where it was told to look, not all at once
    const want = p.head ?? {};
    look3.yaw = ease(look3.yaw, clamp(want.yaw ?? 0, -1.2, 1.2), dt, 0.28);
    look3.pitch = ease(look3.pitch, clamp(want.pitch ?? 0, -0.7, 0.8), dt, 0.22);
    look3.roll = ease(look3.roll, clamp(want.roll ?? 0, -0.4, 0.4), dt, 0.3);
    euler.set(look3.pitch, look3.yaw, look3.roll, "YXZ");
    qHead.copy(qChest).multiply(qTmp.setFromEuler(euler));
    head.quaternion.copy(qHead);
    head.position.set(0, size.neck + 0.035, 0.004).applyQuaternion(qChest).add(v.base);
    head.position.add(v.a.set(0, size.headUp - 0.035, 0.012).applyQuaternion(qHead));

    for (const name of ["L", "R"]) {
      const arm = arms[name];
      const want = p[name];
      arm.shoulder.set(arm.side * size.shoulder, size.shoulderUp + (p.shrug ?? 0), 0).applyQuaternion(qChest).add(v.base);
      arm.wrist.copy(want.at);
      // Elbows hang down and out, and a little back
      if (want.elbow) v.pole.copy(want.elbow);
      else v.pole.set(arm.side * 0.55, -1, -0.45).applyQuaternion(qChest);
      bend(arm.shoulder, arm.wrist, size.upper, size.fore, v.pole, arm.elbow);
      aim(arm.upper, arm.shoulder, arm.elbow);
      aim(arm.fore, arm.elbow, arm.wrist);
      arm.hand.position.copy(arm.wrist);
      // A hand points where it's told, or carries on from the forearm
      const forward = want.dir ?? v.a.subVectors(arm.wrist, arm.elbow);
      if (want.palm) v.back.copy(want.palm).negate();
      else v.back.set(0, 1, 0);
      facing(arm.hand.quaternion, forward, v.back);
      arm.fingers.rotation.x = -(want.grip ?? 0.25) * 1.5;

      const leg = legs[name];
      const foot = p[name === "L" ? "footL" : "footR"];
      leg.hip.set(leg.side * size.hipWide, -0.03, 0).applyQuaternion(qPelvis).add(p.hips);
      leg.ankle.copy(foot.at);
      v.pole.set(leg.side * 0.18, 0.25, 1).applyAxisAngle(UP, turn + (foot.splay ?? 0) * leg.side);
      bend(leg.hip, leg.ankle, size.thigh, size.shin, v.pole, leg.knee);
      aim(leg.thigh, leg.hip, leg.knee);
      aim(leg.shin, leg.knee, leg.ankle);
      leg.foot.position.copy(leg.ankle);
      // Toes forward and a little out; `tip` lifts the heel (a pedal going down)
      euler.set(foot.tip ?? 0, turn + (foot.yaw ?? leg.side * 0.16), 0, "YXZ");
      leg.foot.quaternion.setFromEuler(euler);
    }
  }

  /**
   * Fills `p` with somebody at ease, for a musician to change: standing, or
   * sitting on something `seat` high, arms by their sides. Returns it.
   */
  function neutral(p = {}, seat = 0) {
    const sitting = seat > 0;
    p.hips ??= V();
    p.hips.set(0, sitting ? seat + 0.085 * s : size.hip - 0.012, 0);
    p.turn = p.lean = p.sway = p.twist = p.shrug = 0;
    p.head ??= {};
    p.head.yaw = p.head.pitch = p.head.roll = 0;
    for (const [name, side] of [["L", 1], ["R", -1]]) {
      const hand = (p[name] ??= { at: V(), dir: V(), palm: V() });
      if (sitting) {
        hand.at.set(side * 0.2, seat + 0.2, 0.3);
        hand.dir.set(-side * 0.25, -0.2, 1);
      } else {
        hand.at.set(side * (size.shoulder + 0.07), size.hip - 0.06, 0.04);
        hand.dir.set(0, -1, 0.12);
      }
      hand.palm.set(-side, 0, 0);
      if (sitting) hand.palm.set(0, -1, 0);
      hand.grip = 0.3;
      hand.elbow = null;
      const foot = (p[name === "L" ? "footL" : "footR"] ??= { at: V() });
      foot.at.set(side * (sitting ? 0.17 : 0.105), size.ankle, sitting ? 0.4 : 0.01);
      foot.tip = 0;
      foot.yaw = side * (sitting ? 0.12 : 0.18);
      foot.splay = sitting ? 0.35 : 0;
    }
    return p;
  }

  return {
    group: root,
    head,
    chest,
    hands,
    arms,
    size,
    pose,
    neutral,
    /** Opens the mouth: 0 shut, 1 singing out. */
    mouth(open) {
      mouth.scale.set(0.02 + open * 0.006, 0.004 + open * 0.024, 0.012);
    },
    /** Where a point in the head (x, y, z from its middle) is, in the figure's space. Call after pose(). */
    fromHead(x, y, z, out) {
      return out.set(x, y, z).applyQuaternion(head.quaternion).add(head.position);
    },
    /** Where a shoulder is. Call after pose(). */
    shoulder: (name) => arms[name].shoulder,
  };
}
