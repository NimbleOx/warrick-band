import * as THREE from "three";

export const tau = Math.PI * 2;
export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Keep each flight repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Collect lathed and boxed parts into a single draw. Besides position and
// normal, each vertex carries what the hull shader needs:
//   tint   base colour
//   surf   metalness, roughness, how much frost it can hold, light channel
//   coat   a surface coordinate in metres, for seams, lattice and grime
//   band   0 to 1 across a ring of lights (the pitch cursor runs along it)
export function createBuilder() {
  const position = [], normal = [], tint = [], surf = [], coat = [], band = [], index = [];
  const p = v3(), n = v3();
  const value = (option, ...at) => (typeof option === "function" ? option(...at) : option);

  function push(point, direction, matrix, paint, uv, across) {
    p.copy(point);
    n.copy(direction);
    if (matrix) {
      p.applyMatrix4(matrix);
      n.transformDirection(matrix);
    }
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    const { color = [0.5, 0.5, 0.5], metal = 0, rough = 0.6, frost = 0, chan = -1, grid = 1 } = paint;
    tint.push(color[0], color[1], color[2]);
    surf.push(metal, rough, frost, chan);
    coat.push(uv[0] * grid, uv[1] * grid);
    band.push(across);
    return position.length / 3 - 1;
  }

  /**
   * Turn a profile of [radius, height] points about the y axis. Options:
   * segments, arc [from, to], smooth (round the profile's corners), inside
   * (face inward), matrix, and the paint: color, metal, rough, frost, chan.
   * Paint values may be functions of (angle, height).
   */
  function lathe(profile, options = {}) {
    const { segments = 40, arc = [0, tau], smooth = false, inside = false, matrix = null, lights = null } = options;
    const flip = inside ? -1 : 1;
    const facing = [];
    for (let i = 0; i < profile.length - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1];
      const length = Math.hypot(dr, dy) || 1;
      facing.push([dy / length, -dr / length]);
    }
    const blend = (a, b) => {
      const x = a[0] + b[0], y = a[1] + b[1], length = Math.hypot(x, y) || 1;
      return [x / length, y / length];
    };
    for (let i = 0; i < profile.length - 1; i++) {
      const ends = [
        smooth && i > 0 ? blend(facing[i - 1], facing[i]) : facing[i],
        smooth && i < facing.length - 1 ? blend(facing[i], facing[i + 1]) : facing[i],
      ];
      const first = position.length / 3;
      for (let end = 0; end < 2; end++) {
        const [r, y] = profile[i + end];
        const [nr, ny] = ends[end];
        for (let s = 0; s <= segments; s++) {
          const angle = arc[0] + (arc[1] - arc[0]) * s / segments;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          const paint = {
            color: value(options.color, angle, y), metal: value(options.metal, angle, y),
            rough: value(options.rough, angle, y), frost: value(options.frost, angle, y), chan: options.chan,
            grid: options.grid,
          };
          const across = lights ? (y - lights[0]) / (lights[1] - lights[0]) : -1;
          push(v3(r * cos, y, r * sin), v3(nr * cos * flip, ny * flip, nr * sin * flip), matrix, paint,
            [angle * Math.max(r, profile[i][0], 0.5), y], across);
        }
      }
      for (let s = 0; s < segments; s++) {
        const a = first + s, b = a + 1, c = a + segments + 1, d = c + 1;
        if (inside) index.push(a, b, c, b, d, c);
        else index.push(a, c, b, b, c, d);
      }
    }
  }

  /** A box of the given size, centred on the matrix's origin. */
  function box(size, matrix, paint = {}) {
    const [w, h, d] = size.map((s) => s / 2);
    const faces = [
      [[1, 0, 0], [0, 0, -1], [0, 1, 0], w, d, h], [[-1, 0, 0], [0, 0, 1], [0, 1, 0], w, d, h],
      [[0, 1, 0], [1, 0, 0], [0, 0, -1], h, w, d], [[0, -1, 0], [1, 0, 0], [0, 0, 1], h, w, d],
      [[0, 0, 1], [1, 0, 0], [0, 1, 0], d, w, h], [[0, 0, -1], [-1, 0, 0], [0, 1, 0], d, w, h],
    ];
    for (const [out, right, up, depth, across, tall] of faces) {
      const first = position.length / 3;
      for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const point = v3(
          out[0] * depth + right[0] * across * x + up[0] * tall * y,
          out[1] * depth + right[1] * across * x + up[1] * tall * y,
          out[2] * depth + right[2] * across * x + up[2] * tall * y);
        push(point, v3(...out), matrix, paint, [across * (x + 1), tall * (y + 1)], (y + 1) / 2);
      }
      index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2);
    }
  }

  /** A round member between two points. */
  function strut(from, to, radius, paint = {}, segments = 8) {
    const length = from.distanceTo(to);
    const matrix = new THREE.Matrix4().compose(from,
      new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), to.clone().sub(from).normalize()), v3(1, 1, 1));
    lathe([[radius, 0], [radius, length]], { ...paint, segments, matrix });
  }

  function geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3));
    geo.setAttribute("surf", new THREE.Float32BufferAttribute(surf, 4));
    geo.setAttribute("coat", new THREE.Float32BufferAttribute(coat, 2));
    geo.setAttribute("band", new THREE.Float32BufferAttribute(band, 1));
    geo.setIndex(index);
    return geo;
  }
  return { lathe, box, strut, geometry };
}

export const at = (x, y, z, turn = 0, tilt = 0, roll = 0) =>
  new THREE.Matrix4().compose(v3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, turn, roll, "YXZ")), v3(1, 1, 1));
