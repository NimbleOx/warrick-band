import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Shapes for building rolling stock. Vehicles are drawn in their own frame:
// `x` to the right of travel, `y` above the rails and `a` towards the front
// (the scene's −z), so a drawing reads like a works diagram.
const plain = (geometry) => {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
  if (g !== geometry) geometry.dispose();
  return g;
};

export function box(w, h, d, x, y, a) {
  return plain(new THREE.BoxGeometry(w, h, d).translate(x, y, -a));
}

/** A cylinder from `from` to `to` along the `a`, `x` or `y` axis. */
export function rod(radius, from, to, { x = 0, y = 0, a = 0, axis = "a", sides = 20, end = radius, open = false } = {}) {
  const g = new THREE.CylinderGeometry(end, radius, to - from, sides, 1, open);
  g.translate(0, (from + to) / 2, 0);
  if (axis === "a") g.rotateX(-Math.PI / 2);
  if (axis === "x") g.rotateZ(-Math.PI / 2);
  return plain(g.translate(x, y, -a));
}

/** Turned about the `a` axis (a boiler) from [radius, a] pairs, or about `y` (a chimney) from [radius, y]. */
export function turned(profile, { x = 0, y = 0, a = 0, axis = "a", sides = 40 } = {}) {
  const g = new THREE.LatheGeometry(profile.map(([r, along]) => new THREE.Vector2(r, along)), sides);
  if (axis === "a") g.rotateX(-Math.PI / 2);
  if (axis === "x") g.rotateZ(-Math.PI / 2);
  return plain(g.translate(x, y, -a));
}

/** A plate cut from a side elevation of [a, y] points, `thick` across, centred on `x`. */
export function plate(outline, thick, x, holes = []) {
  const shape = new THREE.Shape(outline.map(([a, y]) => new THREE.Vector2(a, y)));
  for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([a, y]) => new THREE.Vector2(a, y))));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  return plain(g.rotateY(Math.PI / 2).translate(x - thick / 2, 0, 0));
}

/** A section of [x, y] points run from a0 to a1 (a carriage body, a roof). */
export function section(outline, a0, a1, { closed = true, holes = [] } = {}) {
  if (closed) {
    const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const hole of holes) shape.holes.push(new THREE.Path(hole.map(([x, y]) => new THREE.Vector2(x, y))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: a1 - a0, bevelEnabled: false, curveSegments: 12 });
    return plain(g.translate(0, 0, -a1));
  }
  // An open skin with smooth shading across the section.
  const position = [], index = [];
  outline.forEach(([x, y]) => position.push(x, y, -a0, x, y, -a1));
  for (let i = 0; i < outline.length - 1; i++) index.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(position.flatMap((_, i) => i % 3 === 0 ? [0, 0] : []), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return plain(g);
}

/** A pipe through [x, y, a] points. */
export function pipe(points, radius, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, a]) => new THREE.Vector3(x, y, -a)), false, "catmullrom", 0.2);
  return plain(new THREE.TubeGeometry(curve, Math.max(8, points.length * 6), radius, sides));
}

export function ball(radius, x, y, a, squash = 1) {
  return plain(new THREE.SphereGeometry(radius, 20, 12).scale(1, squash, 1).translate(x, y, -a));
}

/** Both sides of the vehicle from one drawing. */
export const pair = (make) => [make(1), make(-1)];

export function weld(list) {
  const flat = list.flat(Infinity);
  const merged = mergeGeometries(flat);
  for (const g of flat) g.dispose();
  return merged;
}
