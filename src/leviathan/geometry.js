import * as THREE from "three";

export const v = (x, y, z) => new THREE.Vector3(x, y, z);
export const tau = Math.PI * 2;
export const { smoothstep, lerp, clamp } = THREE.MathUtils;

// Keep each dive repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// Loft a collection of parametric surfaces into a single draw. 'paint' holds
// per-vertex properties such as embedded light, occlusion and flexibility.
export function surfaces() {
  const points = [], paint = [], faces = [];
  function sheet(cols, rows, sample) {
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const [p, a = 0, b = 1, c = 0] = sample(i / cols, j / rows);
        const n = points.length / 3;
        points.push(p.x, p.y, p.z);
        paint.push(a, b, c);
        if (i && j) faces.push(n - cols - 2, n - cols - 1, n, n, n - 1, n - cols - 2);
      }
    }
  }

  function spine(path, radius, tint, segments = 18, sides = 7) {
    const line = new THREE.CatmullRomCurve3(path);
    const { normals, binormals } = line.computeFrenetFrames(segments, false);
    sheet(sides, segments, (s, t) => {
      const j = Math.round(t * segments);
      const r = radius(t);
      const p = line.getPointAt(t)
        .addScaledVector(normals[j], Math.cos(s * tau) * r)
        .addScaledVector(binormals[j], Math.sin(s * tau) * r);
      return [p, ...tint(t, s)];
    });
  }

  function geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geo.setAttribute("paint", new THREE.Float32BufferAttribute(paint, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    return geo;
  }
  return { sheet, spine, geometry };
}

// A tile of independent noise channels. Filtered lookups at different
// scales give the skin and reef fine pores and larger marbled markings.
export function noiseTexture() {
  const rng = dice(9991);
  const data = Uint8Array.from({ length: 64 ** 3 * 4 }, () => rng() * 256);
  const texture = new THREE.Data3DTexture(data, 64, 64, 64);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}
