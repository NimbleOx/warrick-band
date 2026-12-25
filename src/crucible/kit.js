import * as THREE from "three";

export const tau = Math.PI * 2;
export const { smoothstep, lerp, clamp, damp } = THREE.MathUtils;
export const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Keep each visit repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A tile of independent noise channels. Filtered lookups at several scales
// give the rock its pores, the metal its slag and the smoke its billows.
export function noiseTexture() {
  const rng = dice(7741);
  const data = Uint8Array.from({ length: 64 ** 3 * 4 }, () => rng() * 256);
  const texture = new THREE.Data3DTexture(data, 64, 64, 64);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

const turn = new THREE.Matrix4();
const pose = new THREE.Object3D();
const normalMatrix = new THREE.Matrix3();
const point = new THREE.Vector3();

// Weld simple solids into one draw. Each vertex remembers which track owns
// it and how it glows: `heat` is (always, while sounding, on the attack) and
// `key` narrows the glow to one pitch for racks of bars and pipes.
export function forge() {
  const position = [], normal = [], owner = [], heat = [], key = [];
  const frames = [new THREE.Matrix4()];
  let paint = { owner: 0, heat: [0, 0, 0], key: 9 };

  const api = {
    /** Later solids are placed in this frame (position, rotation in radians, scale). */
    push(at = [0, 0, 0], rot = [0, 0, 0], scale = 1) {
      pose.position.set(...at);
      pose.rotation.set(...rot);
      pose.scale.setScalar(1).multiply(typeof scale === "number" ? point.setScalar(scale) : point.set(...scale));
      pose.updateMatrix();
      frames.push(frames.at(-1).clone().multiply(pose.matrix));
      return api;
    },
    pop() {
      frames.pop();
      return api;
    },
    paint(next) {
      paint = { ...paint, key: 9, heat: [0, 0, 0], ...next };
      return api;
    },
    add(geometry, at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1], extra = {}) {
      pose.position.set(...at);
      pose.rotation.set(...rot);
      pose.scale.set(...scale);
      pose.updateMatrix();
      turn.multiplyMatrices(frames.at(-1), pose.matrix);
      normalMatrix.getNormalMatrix(turn);
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      const p = flat.attributes.position, n = flat.attributes.normal;
      const mine = { ...paint, ...extra };
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i).applyMatrix4(turn);
        position.push(point.x, point.y, point.z);
        point.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
        normal.push(point.x, point.y, point.z);
        owner.push(mine.owner);
        heat.push(...mine.heat);
        key.push(mine.key);
      }
      if (flat !== geometry) flat.dispose();
      geometry.dispose();
      return api;
    },
    box(w, h, d, at, rot, extra) {
      return api.add(new THREE.BoxGeometry(w, h, d), at, rot, undefined, extra);
    },
    // A cylinder standing on `at` (not centred on it), `r1` at the top.
    post(r0, r1, h, at = [0, 0, 0], rot, sides = 10, extra, open = false) {
      const geo = new THREE.CylinderGeometry(r1, r0, h, sides, 1, open);
      geo.translate(0, h / 2, 0);
      return api.add(geo, at, rot, undefined, extra);
    },
    ring(radius, tube, at, rot, extra, arc = tau, sides = 20) {
      return api.add(new THREE.TorusGeometry(radius, tube, 6, sides, arc), at, rot, undefined, extra);
    },
    // A straight bar between two points.
    beam(a, b, w, d = w, extra) {
      const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
      const length = from.distanceTo(to);
      const geo = new THREE.BoxGeometry(w, length, d);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
      geo.applyQuaternion(q);
      const mid = from.add(to).multiplyScalar(0.5);
      return api.add(geo, [mid.x, mid.y, mid.z], undefined, undefined, extra);
    },
    get empty() {
      return !position.length;
    },
    build() {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      geo.setAttribute("owner", new THREE.Float32BufferAttribute(owner, 1));
      geo.setAttribute("heat", new THREE.Float32BufferAttribute(heat, 3));
      geo.setAttribute("key", new THREE.Float32BufferAttribute(key, 1));
      geo.computeBoundingSphere();
      return geo;
    },
  };
  return api;
}
