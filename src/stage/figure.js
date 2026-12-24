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
import { V, aim, clamp, ease, facing, lathe, limb, matte, gloss, merged, mesh, once, pebble, reshape, rod, sheet, smooth, sphere, cylinder, box, ticks, torus, group, UP } from "./parts.js";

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

// ── The head ────────────────────────────────────────────────

const R = 0.118; // the head: half its depth
const WIDE = 0.95; // and how wide and how tall it is for that
const TALL = 1.07;

// Where a point on a ball (radius 1) goes to make the top and back of a head,
// `k` times as far out: hair is the same shape, further out
function scalp(point, k = 1) {
  return point.set(point.x * WIDE, point.y * TALL, point.z * (point.z < 0 ? 1.05 : 1)).multiplyScalar(k * R);
}
const jaw = (y) => 1 - 0.26 * smooth(-y, 0.05, 1);
const chin = (y, front) => 1 - (front ? 0.07 : 0.14) * smooth(-y, 0.25, 1);
// The same with a face: below the eyes a head narrows to the chin
function skull(point, k = 1) {
  point.x *= jaw(point.y);
  point.z *= chin(point.y, point.z > 0);
  return scalp(point, k);
}
/** How far forward the face is at (x, y) from the middle of the head. */
function faceAt(x, y) {
  const up = y / (TALL * R);
  const across = x / (WIDE * R * jaw(up));
  return Math.sqrt(Math.max(0, 1 - up * up - across * across)) * chin(up, true) * R;
}

const rounded = (t) => (t >= 1 ? 1 : Math.sqrt(1 - (1 - t) * (1 - t)));

/**
 * A piece of hair (or a hat): part of a shell round the head. Down from the
 * crown it runs from `from` to `to` (in half turns: 0.5 is level with the
 * ears), and round the head between the two angles in `around` (half turns
 * from the face; left out, it goes all the way round). `thick` is how far it
 * stands off the scalp, in head sizes. Its edges curl in under it within
 * `lip`, so it has no rim to see. `tip` leans it back, which lifts the
 * hairline off the forehead; `drop` lets it hang straight down that far past
 * its lower edge; `dip` starts it that much lower in the middle than at its
 * sides (a beard goes under the mouth); `face` has it follow the jaw.
 */
function hairPiece(shape) {
  const { from = 0, to = 0.5, around = null, thick = 0.07, tip = 0, lip = 0.22, drop = 0, dip = 0, face = false } = shape;
  return once(`hair:${JSON.stringify(shape)}`, () => {
    const [a0, a1] = around ? [around[0] * Math.PI, around[1] * Math.PI] : [-Math.PI, Math.PI];
    const longest = (to - from) * Math.PI + drop;
    const us = around ? ticks(a0, a1, 24, lip, "ab") : ticks(a0, a1, 40);
    const vs = ticks(0, 1, 14 + Math.round(drop * 5), lip / longest, from > 0 || dip ? "ab" : "b");
    const [cos, sin] = [Math.cos(tip), Math.sin(tip)];
    return sheet(us, vs, (u, v, point) => {
      const top = from + dip * Math.cos(((u - (a0 + a1) / 2) / (a1 - a0)) * Math.PI) ** 2;
      const span = (to - top) * Math.PI;
      const along = v * (span + drop);
      const down = top * Math.PI + Math.min(along, span);
      const hang = Math.max(0, along - span);
      const ring = Math.sin(down);
      const fromEnd = Math.min(top > 0 ? along : Infinity, span + drop - along);
      // Near the crown there are no sides to tuck in
      const fromSide = around ? Math.min(u - a0, a1 - u) * Math.max(0.4, ring) + lip * (1 - smooth(ring, 0.1, 0.55)) : Infinity;
      const k = 0.985 + (thick + 0.015) * rounded(fromEnd / lip) * rounded(fromSide / lip);
      point.set(ring * Math.sin(u), Math.cos(down), ring * Math.cos(u));
      point.set(point.x, point.y * cos + point.z * sin, point.z * cos - point.y * sin);
      if (hang > 0) {
        point.y -= hang;
        point.x *= 1 - 0.12 * (hang / drop);
      }
      (face ? skull : scalp)(point, k);
    });
  });
}

const headShape = () => once("head", () => reshape(new THREE.SphereGeometry(1, 44, 32), (point) => skull(point)));

function makeHead(look) {
  const skin = matte(look.skin, 0.7);
  const hair = matte(look.hair, 0.9);
  const dark = gloss(0x0c0c10, 0.25);
  const head = group([], { name: "head" });
  head.add(mesh(headShape(), skin));
  head.add(mesh(sphere(1, 16), skin, { at: [0, -0.016, faceAt(0, -0.016) + 0.004], scale: [0.018, 0.02, 0.019] })); // the nose
  for (const side of [-1, 1]) {
    head.add(mesh(sphere(0.0135, 14), dark, { at: [side * 0.041, 0.012, faceAt(0.041, 0.012) - 0.0035], shadow: false }));
    head.add(mesh(sphere(1, 14), skin, { at: [side * R * WIDE * 0.985, -0.006, -0.006], scale: [0.011, 0.025, 0.017], turn: [0, side * 0.25, 0] }));
  }
  const mouth = mesh(sphere(1, 14), dark, { at: [0, -0.056, faceAt(0, -0.056) - 0.004], scale: [0.02, 0.004, 0.012], shadow: false });
  head.add(mouth);

  const piece = (shape, material = hair) => mesh(hairPiece(shape), material);
  const { style } = look;
  // What hangs behind and beside the face, leaving the face clear
  const sides = [0.38, 1.62];
  if (style === "short" || style === "bun" || style === "tail") head.add(piece({ to: 0.5, thick: 0.075, tip: 0.42 }));
  if (style === "crop") head.add(piece({ to: 0.46, thick: 0.035, tip: 0.3, lip: 0.14 }));
  if (style === "bob" || style === "long") {
    // A fringe, and over it the rest: one sweep from the crown down the back and both sides
    head.add(piece({ to: 0.5, thick: 0.08, tip: 0.36 }));
    head.add(piece({ to: 0.5, around: sides, thick: 0.13, drop: style === "long" ? 1.9 : 0.72, lip: 0.26 }));
  }
  if (style === "bun") head.add(mesh(sphere(0.047, 20), hair, { at: [0, R * 0.98, -R * 0.5] }));
  if (style === "tail") {
    const tail = mesh(limb(0.032, 0.012, 0.2), hair, { at: [0, R * 0.58, -R * 1.0] });
    tail.rotation.x = -(Math.PI - 0.36); // down the back
    head.add(tail);
  }
  if (style === "afro") head.add(piece({ to: 0.53, thick: 0.4, tip: 0.42, lip: 0.62 }));
  if (style === "beanie" || style === "cap") {
    const cloth = matte(look.hat, 0.9);
    if (style === "beanie") {
      head.add(piece({ to: 0.5, thick: 0.1, tip: 0.3 }, cloth));
      head.add(piece({ from: 0.33, to: 0.51, thick: 0.135, tip: 0.3, lip: 0.1 }, cloth)); // its turned-up edge
    } else {
      head.add(piece({ to: 0.45, thick: 0.09, tip: 0.3 }, cloth));
      // The peak: a flat lens, bent down at its sides
      const peak = once("peak", () => reshape(pebble(0.08, 0.0045, 0.095, { square: 0.3, detail: 20 }), (point) => (point.y -= 1.9 * point.x * point.x)));
      head.add(mesh(peak, cloth, { at: [0, R * 0.5, R * 1.0], turn: [0.2, 0, 0] }));
      head.add(mesh(sphere(0.008, 10), cloth, { at: [0, R * TALL * 1.075, -R * 0.3] })); // and the button on top
    }
    head.add(piece({ from: 0.4, to: 0.68, around: [0.56, 1.44], thick: 0.05, lip: 0.16 })); // a little hair under it, behind the ears
  }
  if (look.beard) {
    // Round the jaw and under the mouth, and a moustache over it
    head.add(piece({ from: 0.545, to: 0.97, around: [-0.47, 0.47], thick: 0.05, lip: 0.17, dip: 0.165, face: true }));
    head.add(piece({ from: 0.568, to: 0.628, around: [-0.19, 0.19], thick: 0.045, lip: 0.08, face: true }));
  }
  if (look.glasses) {
    const frame = gloss(0x101014, 0.3);
    const front = faceAt(0.041, 0.012) + 0.011;
    for (const side of [-1, 1]) {
      head.add(mesh(torus(0.027, 0.0036), frame, { at: [side * 0.041, 0.012, front], shadow: false }));
      // An arm, out to the temple and back to the ear
      const arm = [[side * 0.066, 0.015, front], [side * 0.081, 0.015, front - 0.006], [side * 0.117, 0.01, 0.004]];
      for (let i = 0; i < 2; i++) {
        const part = rod(arm[i], arm[i + 1], 0.0027, frame, { sides: 6 });
        part.castShadow = false;
        head.add(part);
      }
    }
    head.add(mesh(box(0.03, 0.005, 0.005), frame, { at: [0, 0.018, front], shadow: false }));
  }
  if (look.headphones) {
    const shell = gloss(0x16171c, 0.35);
    head.add(mesh(torus(R * 1.1, 0.011, Math.PI), shell));
    for (const side of [-1, 1]) {
      head.add(mesh(cylinder(0.04, 0.04, 0.035, 24), shell, { at: [side * R * 1.02, -0.004, -0.002], turn: [0, 0, Math.PI / 2] }));
    }
  }
  head.scale.setScalar(0.96 + look.height * 0.06);
  return {
    head,
    mouth(open) {
      mouth.scale.set(0.02 + open * 0.006, 0.004 + open * 0.024, 0.012);
    },
  };
}

// ── A hand ──────────────────────────────────────────────────

// A hand lies along +y from the wrist, its palm facing -z and its thumb on
// the side it's told. The four fingers bend together at each of their three
// joints, so each row of finger bones is one shape, hinged where the joints line up.
const KNUCKLES = 0.09; // from the wrist to the knuckles
const BONES = [0.042, 0.025]; // from the knuckles to the next joints, and to the last ones
// Across the hand from the thumb's side: where each finger starts, how far
// back its knuckle is, how it fans out, how thick it is, and how long its end is
const FINGERS = [
  { x: 0.031, back: 0.005, fan: 0.075, thick: 0.0108, end: 0.022 },
  { x: 0.0104, back: 0, fan: 0.02, thick: 0.0112, end: 0.026 },
  { x: -0.0104, back: 0.004, fan: -0.045, thick: 0.0106, end: 0.022 },
  { x: -0.0305, back: 0.012, fan: -0.11, thick: 0.0095, end: 0.016 },
];

// Row `row` of the fingers' bones (0: from the knuckles), for the hand whose thumb is on `side`
function fingerBones(side, row) {
  return once(`fingers:${side}:${row}`, () =>
    merged(
      FINGERS.map((finger) => {
        const slope = Math.tan(finger.fan) * side;
        // Each bone runs from one line of joints to the next, along its finger
        const starts = [-finger.back, BONES[0], BONES[0] + BONES[1]];
        const ends = [BONES[0], BONES[0] + BONES[1], BONES[0] + BONES[1] + finger.end * Math.cos(finger.fan)];
        const length = (ends[row] - starts[row]) / Math.cos(finger.fan);
        const thin = [1, 0.94, 0.87, 0.76];
        const bone = limb(finger.thick * thin[row], finger.thick * thin[row + 1], length, 8).clone();
        bone.rotateZ(-finger.fan * side);
        // Measured from this row's own line of joints
        return bone.translate(finger.x * side + (starts[row] + finger.back) * slope, row === 0 ? -finger.back : 0, 0);
      }),
    ),
  );
}

function makeHand(look, side, eclipse) {
  const skin = eclipse ? gloss(0x25282e, 0.55) : matte(look.skin, 0.7);
  const hand = group([], { name: side > 0 ? "hand-L" : "hand-R" });
  // The palm, with the pad at the root of the thumb
  const palm = once(`palm:${side}`, () =>
    merged([
      pebble(0.043, 0.052, 0.016, { square: 0.5, taper: 0.24, detail: 16 }).translate(0, 0.046, 0),
      pebble(0.017, 0.03, 0.0135, { square: 0.1, detail: 12 }).rotateZ(-side * 0.3).translate(side * 0.021, 0.034, -0.007),
    ]),
  );
  hand.add(mesh(palm, skin));
  if (eclipse) {
    const pad = once("knuckle-pad", () => pebble(0.036, 0.023, 0.008, { square: 0.7, detail: 12 }));
    hand.add(mesh(pad, gloss(0x474442, 0.38), { at: [0, 0.061, 0.014], shadow: false }));
  }
  const tips = group([mesh(fingerBones(side, 2), skin, { shadow: false })], { at: [0, BONES[1], 0] });
  const middles = group([mesh(fingerBones(side, 1), skin, { shadow: false }), tips], { at: [0, BONES[0], 0] });
  const knuckles = group([mesh(fingerBones(side, 0), skin), middles], { at: [0, KNUCKLES, 0] });
  hand.add(knuckles);
  const thumbTip = group([mesh(limb(0.0112, 0.0093, 0.03, 8), skin, { shadow: false })], { at: [0, 0.04, 0] });
  const thumb = group([mesh(limb(0.0132, 0.0115, 0.04, 8), skin), thumbTip], { at: [side * 0.031, 0.022, -0.006] });
  hand.add(thumb);
  return { hand, knuckles, middles, tips, thumb, thumbTip };
}

// A shoe, from the ankle: its heel is behind and its toe 0.19 in front
function shoeShapes(ankle) {
  const key = Math.round(ankle * 1000);
  const floor = -ankle;
  const upper = once(`shoe:${key}`, () =>
    reshape(new THREE.SphereGeometry(1, 22, 16), (point) => {
      const along = Math.sign(point.z) * Math.abs(point.z) ** 0.8;
      const toe = smooth(along, -0.35, 0.95);
      const wide = 0.05 * (1 - 0.22 * smooth(-along, 0.1, 1)) * (1 - 0.1 * smooth(along, 0.6, 1));
      const high = 0.058 - 0.03 * toe;
      point.set(
        Math.sign(point.x) * Math.abs(point.x) ** 0.85 * wide,
        floor + 0.016 + (point.y > 0 ? point.y ** 0.75 * high : point.y * 0.01),
        0.064 + along * 0.127,
      );
    }),
  );
  const sole = once(`sole:${key}`, () =>
    reshape(new THREE.SphereGeometry(1, 22, 10), (point) => {
      const along = Math.sign(point.z) * Math.abs(point.z) ** 0.8;
      const wide = 0.0525 * (1 - 0.2 * smooth(-along, 0.1, 1)) * (1 - 0.1 * smooth(along, 0.6, 1));
      point.set(Math.sign(point.x) * Math.abs(point.x) ** 0.8 * wide, floor + 0.0105 + Math.sign(point.y) * Math.abs(point.y) ** 0.4 * 0.0105, 0.064 + along * 0.131);
    }),
  );
  return { upper, sole };
}

// Band and Eclipse dress the same joints, with a pair of limbs for each side.
function clothes(look, size) {
  const s = look.height;
  const wide = look.build;
  const skin = matte(look.skin, 0.7);
  const top = matte(look.top, 0.86);
  const bottom = matte(look.bottom, 0.9);
  const shoe = gloss(look.shoes, 0.5);
  const sole = matte(look.shoes === 0xa9a59c ? 0x6f6b64 : 0x17161a, 0.85);
  const sleeve = look.sleeves === "long" ? top : skin;

  const pelvis = mesh(sphere(1, 28), bottom, { at: [0, -0.01, 0], scale: [0.15 * wide * s, 0.12 * s, 0.108 * wide * s] });
  // The waist: where the shirt meets the trousers, and where the back bends
  const belly = mesh(sphere(1, 28), top, { scale: [0.132 * wide * s, 0.1 * s, 0.087 * wide * s] });
  // The trunk, turned like a vase and pressed flatter: narrow at the waist,
  // widest at the shoulders, closing in to the neck
  const chest = group();
  // (It comes down over the waist like a shirt, so the waist can bend inside it without a crease)
  const trunk = [[0.0, -0.085], [0.09, -0.083], [0.121, -0.07], [0.13, -0.04], [0.133, 0.0], [0.136, 0.05], [0.146, 0.12], [0.155, 0.165], [0.164, 0.205], [0.173, 0.24], [0.177, 0.265], [0.172, 0.288], [0.155, 0.306], [0.125, 0.32], [0.09, 0.33], [0.06, 0.337], [0.03, 0.341], [0, 0.342]];
  chest.add(mesh(lathe(trunk.map(([r, y]) => [r * s, y * s]), 40), top, { scale: [wide * 1.05, 1, 0.66 * wide] }));
  // The neck: from inside the shoulders to inside the head, so neither end shows however the head turns
  chest.add(mesh(limb(0.05 * s, 0.045 * s, 0.11 * s, 16), skin, { at: [0, size.neck - 0.03 * s, 0.002] }));

  return {
    pelvis, belly, chest,
    limbs(name) {
      const shapes = shoeShapes(size.ankle);
      return {
        upper: mesh(limb(0.052 * s, 0.041 * s, size.upper), top),
        fore: mesh(limb(0.0425 * s, 0.031 * s, size.fore), sleeve),
        thigh: mesh(limb(0.078 * s * wide, 0.058 * s, size.thigh), bottom),
        shin: mesh(limb(0.056 * s, 0.042 * s, size.shin), bottom),
        foot: group([mesh(shapes.upper, shoe), mesh(shapes.sole, sole)], { name: `foot-${name}` }),
      };
    },
  };
}

/**
 * Builds a figure. `look` is from makeLook().
 * Returns { group, head, chest, hands: { L, R }, size, pose(p, dt), neutral(p, seat), mouth(open) }.
 */
export function createFigure(look, eclipse = null) {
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

  const root = group([], { name: "figure" });
  const { pelvis, belly, chest, limbs } = eclipse ? eclipse.wardrobe(look) : clothes(look, size);
  const { head, mouth } = eclipse ? eclipse.makeHead(look) : makeHead(look);
  root.add(pelvis, belly, chest, head);

  const arms = {};
  const legs = {};
  const hands = {};
  for (const [name, side] of [["L", 1], ["R", -1]]) {
    const { upper, fore, thigh, shin, foot } = limbs(name, side);
    const made = makeHand(look, side, eclipse);
    hands[name] = made.hand;
    arms[name] = { side, upper, fore, ...made, elbow: V(), shoulder: V(), wrist: V() };
    legs[name] = { side, thigh, shin, foot, knee: V(), hip: V(), ankle: V() };
    root.add(upper, fore, made.hand, thigh, shin, foot);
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

  // Keep the two halves of a sleeve or trouser leg aligned around a common
  // axis. Otherwise the seams can spin as a limb passes through vertical.
  function fit(piece, start, end, axis) {
    if (!eclipse) return aim(piece, start, end);
    piece.position.copy(start);
    v.a.subVectors(end, start);
    facing(piece.quaternion, v.a, v.b.crossVectors(v.a, axis));
  }

  // Closes a hand: 0 is flat, about 0.4 the curve of fingers on a keyboard,
  // 0.75 is round a neck or a pipe, and 1 is a fist round a stick
  function curl(arm, grip) {
    const g = clamp(grip, 0, 1);
    const fist = smooth(g, 0.8, 1);
    arm.knuckles.rotation.x = -(0.9 * g + 0.5 * fist);
    arm.middles.rotation.x = -(0.8 * g + 0.85 * fist);
    arm.tips.rotation.x = -(0.5 * g + 0.45 * fist);
    // The thumb comes round to meet the fingers, and across them in a fist
    v.a.set(arm.side * (0.72 - 0.56 * g - 0.5 * fist), 0.7, -(0.12 + 0.58 * g));
    facing(arm.thumb.quaternion, v.a, v.b.set(arm.side * 0.4, 0, 1));
    arm.thumbTip.rotation.x = -(0.12 + 0.55 * g);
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
      v.c.crossVectors(v.a.subVectors(arm.elbow, arm.shoulder), v.b.subVectors(arm.wrist, arm.elbow)).normalize();
      fit(arm.upper, arm.shoulder, arm.elbow, v.c);
      fit(arm.fore, arm.elbow, arm.wrist, v.c);
      arm.hand.position.copy(arm.wrist);
      // A hand points where it's told, or carries on from the forearm
      const forward = want.dir ?? v.a.subVectors(arm.wrist, arm.elbow);
      if (want.palm) v.back.copy(want.palm).negate();
      else v.back.set(0, 1, 0);
      facing(arm.hand.quaternion, forward, v.back);
      curl(arm, want.grip ?? 0.25);

      const leg = legs[name];
      const foot = p[name === "L" ? "footL" : "footR"];
      leg.hip.set(leg.side * size.hipWide, -0.03, 0).applyQuaternion(qPelvis).add(p.hips);
      leg.ankle.copy(foot.at);
      v.pole.set(leg.side * 0.18, 0.25, 1).applyAxisAngle(UP, turn + (foot.splay ?? 0) * leg.side);
      bend(leg.hip, leg.ankle, size.thigh, size.shin, v.pole, leg.knee);
      // Orient the knee pads and calf seams towards the toes.
      const yaw = turn + (foot.yaw ?? leg.side * 0.16);
      v.c.set(1, 0, 0).applyAxisAngle(UP, yaw);
      fit(leg.thigh, leg.hip, leg.knee, v.c);
      fit(leg.shin, leg.knee, leg.ankle, v.c);
      leg.foot.position.copy(leg.ankle);
      // Toes forward and a little out; `tip` lifts the heel (a pedal going down)
      euler.set(foot.tip ?? 0, yaw, 0, "YXZ");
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
    eclipse: Boolean(eclipse),
    pose,
    neutral,
    mouth,
    /** Where a point in the head (x, y, z from its middle) is, in the figure's space. Call after pose(). */
    fromHead(x, y, z, out) {
      return out.set(x, y, z).applyQuaternion(head.quaternion).add(head.position);
    },
    /** Where a shoulder is. Call after pose(). */
    shoulder: (name) => arms[name].shoulder,
  };
}
