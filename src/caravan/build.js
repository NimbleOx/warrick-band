import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Small shipwright's kit: pieces are collected with a place and a paint,
// then fused into one geometry so the whole city is a handful of draws.
const matrix = new THREE.Matrix4(), quaternion = new THREE.Quaternion(), scale = new THREE.Vector3();
const up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), to = new THREE.Vector3();

export const PAINT = {
  iron: [0.1, 0.085, 0.08], rust: [0.25, 0.12, 0.07], brass: [0.52, 0.34, 0.12], soot: [0.045, 0.04, 0.045],
  plaster: [0.74, 0.58, 0.42], clay: [0.6, 0.38, 0.25], chalk: [0.86, 0.76, 0.62], timber: [0.26, 0.16, 0.1],
  ochre: [0.72, 0.46, 0.2], cloth: [0.62, 0.2, 0.12], indigo: [0.12, 0.14, 0.3], canvas: [0.8, 0.66, 0.46], tanbark: [0.4, 0.15, 0.075],
};

export function yard() {
  const pieces = [];
  /** Add a geometry at a place: position, optional Euler rotation and scale. */
  function add(geometry, paint, [x, y, z], rotation = null, size = null, shade = 1) {
    if (geometry.index) geometry = geometry.toNonIndexed();
    quaternion.identity();
    if (rotation) quaternion.setFromEuler(new THREE.Euler(...rotation));
    scale.set(1, 1, 1);
    if (size) scale.set(...size);
    // Darker towards its foot, as if the street below kept the light off it.
    geometry.computeBoundingBox();
    const low = geometry.boundingBox.min.y, high = geometry.boundingBox.max.y;
    const local = geometry.attributes.position.array.slice();
    geometry.applyMatrix4(matrix.compose(new THREE.Vector3(x, y, z), quaternion, scale));
    const n = geometry.attributes.position.count;
    const colours = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const lift = high > low ? (local[i * 3 + 1] - low) / (high - low) : 1;
      const s = shade * (0.66 + 0.34 * lift);
      colours.set([paint[0] * s, paint[1] * s, paint[2] * s], i * 3);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    geometry.deleteAttribute("uv");
    pieces.push(geometry);
    return geometry;
  }
  const box = (w, h, d, paint, at, rotation, shade) => add(new THREE.BoxGeometry(w, h, d), paint, at, rotation, null, shade);
  /** A round bar or tapered drum standing on `at`, or lying along an axis with `rotation`. */
  const drum = (top, bottom, height, paint, at, rotation, sides = 10, shade) =>
    add(new THREE.CylinderGeometry(top, bottom, height, sides).translate(0, height / 2, 0), paint, at, rotation, null, shade);
  const dome = (radius, paint, at, squash = 1, shade) =>
    add(new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), paint, at, null, [1, squash, 1], shade);
  /** A bar from one point to another. */
  function spar(a, b, thick, paint, taper = 1, sides = 6, shade) {
    from.set(...a);
    to.set(...b);
    const length = from.distanceTo(to);
    const geometry = new THREE.CylinderGeometry(thick * taper, thick, length, sides).translate(0, length / 2, 0);
    quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
    geometry.applyQuaternion(quaternion);
    return add(geometry, paint, a, null, null, shade);
  }
  function fuse() {
    const geometry = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    return geometry;
  }
  return { add, box, drum, dome, spar, fuse, pieces };
}

/** Aim a unit piece (built along +y from the origin) from a to b. */
export function aim(target, a, b, width, depth = width) {
  to.copy(b).sub(a);
  const length = to.length();
  quaternion.setFromUnitVectors(up, to.divideScalar(length || 1));
  return target.compose(a, quaternion, scale.set(width, length, depth));
}
