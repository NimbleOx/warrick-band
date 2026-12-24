// Shapes and materials the stage is built from. Everything is made in code:
// there are no model files.
//
// Space is in metres, y up. A musician faces +z (the audience), so their
// left hand is on +x and their right on -x.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** 0 below `lo`, 1 above `hi`, and an S-curve between. */
export const smooth = (x, lo = 0, hi = 1) => {
  const t = clamp((x - lo) / (hi - lo));
  return t * t * (3 - 2 * t);
};
/** Moves `from` towards `to`, covering most of the way in `seconds`, whatever the frame rate. */
export const ease = (from, to, dt, seconds) => from + (to - from) * (1 - Math.exp(-dt / Math.max(1e-4, seconds / 3)));

// The site's colours
export const ACCENT = 0xf2a65a;
export const BLUE = 0x8fb4e0;
export const CREAM = 0xfff1d6;
export const NIGHT = 0x15161c;

// ── Materials ───────────────────────────────────────────────

// One material for everything of a colour and finish, kept from song to song.
// (A band is thrown away when the song changes; these aren't: see dispose.)
const kept = new Map();
function shared(key, make) {
  if (!kept.has(key)) {
    const made = make();
    made.userData.shared = true;
    kept.set(key, made);
  }
  return kept.get(key);
}

/** Cloth, skin, painted wood: no shine. */
export const matte = (color, roughness = 0.82) =>
  shared(`matte:${color}:${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }));
/** Lacquer, plastic, polished wood. */
export const gloss = (color, roughness = 0.28) =>
  shared(`gloss:${color}:${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.08 }));
/** Brass, chrome, cymbals. */
export const metal = (color, roughness = 0.3) =>
  shared(`metal:${color}:${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness, metalness: 1 }));
/**
 * Something that lights up when it's played (a key, a drum head, a string).
 * Each has its own material, so each can glow by itself: set `.glow` from 0 to 1.
 */
export function lit(color, { base = 0x111114, roughness = 0.5, strength = 2.4, metalness = 0 } = {}) {
  const material = new THREE.MeshStandardMaterial({ color: base, roughness, metalness, emissive: color, emissiveIntensity: 0 });
  Object.defineProperty(material, "glow", {
    set(level) {
      this.emissiveIntensity = level * strength;
    },
  });
  return material;
}

export const BRASS = 0xd9a441;
export const SILVER = 0xc9ccd3;
export const CHROME = 0xa9aeb8;
export const BLACK = 0x121216;
export const WOOD = { maple: 0xc98f4e, walnut: 0x5a3521, spruce: 0xd9a05b, rosewood: 0x3b2216, ebony: 0x17120f, cherry: 0x8a3a22 };

// ── Geometry ────────────────────────────────────────────────

const geometries = new Map();
function sharedGeometry(key, make) {
  if (!geometries.has(key)) {
    const made = make();
    made.userData.shared = true;
    geometries.set(key, made);
  }
  return geometries.get(key);
}

const r3 = (n) => Math.round(n * 1000) / 1000;
export const sphere = (radius = 1, detail = 20) =>
  sharedGeometry(`sphere:${r3(radius)}:${detail}`, () => new THREE.SphereGeometry(radius, detail, Math.round(detail * 0.7)));
export const cylinder = (top, bottom, height, sides = 24, open = false) =>
  sharedGeometry(`cyl:${r3(top)}:${r3(bottom)}:${r3(height)}:${sides}:${open}`, () => new THREE.CylinderGeometry(top, bottom, height, sides, 1, open));
export const box = (w, h, d, round = 0) =>
  sharedGeometry(`box:${r3(w)}:${r3(h)}:${r3(d)}:${r3(round)}`, () =>
    round > 0 ? new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d));
export const torus = (radius, tube, arc = Math.PI * 2, sides = 32) =>
  sharedGeometry(`torus:${r3(radius)}:${r3(tube)}:${r3(arc)}:${sides}`, () => new THREE.TorusGeometry(radius, tube, 10, sides, arc));

/**
 * A limb: a tapered rod with rounded ends, from the origin up +y for `length`.
 * Its ends are half spheres centred on the joints, so two limbs meeting at a
 * joint overlap into a ball whichever way they bend.
 */
export const limb = (r0, r1, length, sides = 14) =>
  sharedGeometry(`limb:${r3(r0)}:${r3(r1)}:${r3(length)}:${sides}`, () => {
    const profile = [];
    const cap = 5;
    for (let i = 0; i <= cap; i++) {
      const a = (-Math.PI / 2) * (1 - i / cap);
      profile.push(new THREE.Vector2(Math.cos(a) * r0, Math.sin(a) * r0));
    }
    for (let i = 0; i <= cap; i++) {
      const a = (Math.PI / 2) * (i / cap);
      profile.push(new THREE.Vector2(Math.cos(a) * r1, length + Math.sin(a) * r1));
    }
    return new THREE.LatheGeometry(profile, sides);
  });

/** A shape turned on a lathe: `profile` is [[radius, height], ...] from the bottom up. */
export const lathe = (profile, sides = 32) => new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), sides);

/** A pipe through `points` ([[x, y, z], ...]), smoothly curved. */
export function pipe(points, radius, { closed = false, steps = 6, sides = 10 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => (p.isVector3 ? p : V(...p))), closed, "catmullrom", 0.5);
  return new THREE.TubeGeometry(curve, Math.max(2, points.length * steps), radius, sides, closed);
}

/** A flat outline ([[x, y], ...], smoothed through the points) given a thickness, centred on z. */
export function slab(outline, depth, { bevel = 0.006, curved = true } = {}) {
  const shape = new THREE.Shape();
  const points = outline.map(([x, y]) => new THREE.Vector2(x, y));
  if (curved) shape.splineThru([...points, points[0]]);
  else shape.setFromPoints(points);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2 + bevel);
  return geometry;
}

/** A mesh that casts and takes shadows, placed in one go. */
export function mesh(geometry, material, { at, turn, scale, shadow = true, receive = true, name } = {}) {
  const made = new THREE.Mesh(geometry, material);
  if (at) made.position.set(...at);
  if (turn) made.rotation.set(...turn);
  if (scale) typeof scale === "number" ? made.scale.setScalar(scale) : made.scale.set(...scale);
  made.castShadow = shadow;
  made.receiveShadow = receive;
  if (name) made.name = name;
  return made;
}

export function group(children = [], { at, turn, name } = {}) {
  const made = new THREE.Group();
  if (at) made.position.set(...at);
  if (turn) made.rotation.set(...turn);
  if (name) made.name = name;
  for (const child of children) if (child) made.add(child);
  return made;
}

/** A rod of `radius` from a to b ([x, y, z] each). */
export function rod(a, b, radius, material, { sides = 10, radiusB = radius } = {}) {
  const from = V(...a);
  const to = V(...b);
  const length = from.distanceTo(to);
  const made = mesh(cylinder(radiusB, radius, length, sides), material);
  made.position.copy(from).add(to).multiplyScalar(0.5);
  made.quaternion.setFromUnitVectors(UP, to.sub(from).normalize());
  return made;
}

export const UP = V(0, 1, 0);
const tmp = { a: V(), b: V(), c: V(), m: new THREE.Matrix4() };

/** Turns an object so its +y runs from `a` to `b`, and puts it at `a`. */
export function aim(object, a, b) {
  object.position.copy(a);
  tmp.a.subVectors(b, a);
  const length = tmp.a.length();
  if (length > 1e-6) object.quaternion.setFromUnitVectors(UP, tmp.a.divideScalar(length));
  return length;
}

/**
 * A rotation from two directions: +y along `forward`, +z as near to `back`
 * as that allows. (How a hand, a foot or anything else that isn't round is
 * pointed.)
 */
export function facing(quaternion, forward, back) {
  const y = tmp.a.copy(forward).normalize();
  const x = tmp.b.crossVectors(y, back);
  if (x.lengthSq() < 1e-8) x.crossVectors(y, Math.abs(y.x) < 0.9 ? V(1, 0, 0) : V(0, 0, 1));
  x.normalize();
  const z = tmp.c.crossVectors(x, y);
  return quaternion.setFromRotationMatrix(tmp.m.makeBasis(x, y, z));
}

/** Frees what a band was made of (not the shapes and materials kept between songs). */
export function dispose(object) {
  object.traverse((node) => {
    if (node.geometry && !node.geometry.userData.shared) node.geometry.dispose();
    for (const material of [node.material].flat()) {
      if (!material || material.userData.shared) continue;
      for (const value of Object.values(material)) if (value?.isTexture && !value.userData.shared) value.dispose();
      material.dispose();
    }
  });
}

// ── Painted textures ────────────────────────────────────────

/** A texture drawn on a canvas: `paint(ctx, size)`. */
export function painted(size, paint, { shared: keep = false } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.userData.shared = keep;
  return texture;
}

/** A number from 0 to 1 that depends only on the text: the same song always gets the same band. */
export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** A repeatable run of random numbers, started from some text. */
export function dice(text) {
  let state = Math.floor(hash(text) * 4294967296) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
