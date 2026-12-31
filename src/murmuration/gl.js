import * as THREE from "three";

export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
export const tau = Math.PI * 2;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Keep every evening repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// One tile of four independent noise channels, smoothed by the lookups.
export function noiseTexture(size = 256) {
  const rng = dice(20261);
  const data = Uint8Array.from({ length: size * size * 4 }, () => rng() * 256);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

// For cut-out materials: their alpha is only for coverage, and must not reach
// the frame, where it says how much of a pixel is birds (see lens.js).
export const CUTOUT = {
  alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};

const VERTEX = /* glsl */`
  varying vec2 st;
  void main() {
    st = uv;
    gl_Position = vec4(position.xy, 0., 1.);
  }`;

/** Full-screen passes that share one quad. draw(pass, target, layer) runs one. */
export function createPasses(renderer) {
  const plane = new THREE.PlaneGeometry(2, 2);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const made = [];
  return {
    make(uniforms, fragmentShader) {
      const quad = new THREE.Mesh(plane, new THREE.ShaderMaterial({
        uniforms, fragmentShader, vertexShader: VERTEX, depthTest: false, depthWrite: false,
      }));
      quad.frustumCulled = false;
      made.push(quad);
      return quad;
    },
    draw(quad, target, layer = 0) {
      renderer.setRenderTarget(target, layer);
      renderer.render(quad, camera);
    },
    dispose() {
      plane.dispose();
      for (const quad of made) quad.material.dispose();
    },
  };
}

/** Gather quads and triangles into one flat-shaded or smooth geometry with named extras. */
export function mould(extras = {}) {
  const points = [], normals = [], more = Object.fromEntries(Object.keys(extras).map((key) => [key, []]));
  const zero = Object.fromEntries(Object.entries(extras).map(([key, size]) => [key, size > 1 ? Array(size).fill(0) : 0]));
  const a = v3(), b = v3(), n = v3();
  function triangle(p, q, r, attributes = {}, ns = null) {
    if (!ns) n.crossVectors(a.subVectors(q, p), b.subVectors(r, p)).normalize();
    [p, q, r].forEach((at, i) => {
      points.push(at.x, at.y, at.z);
      const m = ns ? ns[i] : n;
      normals.push(m.x, m.y, m.z);
      for (const key in more) {
        const value = attributes[key] ?? zero[key];
        if (typeof value === "number") more[key].push(value);
        else more[key].push(...(Array.isArray(value[0]) ? value[i] : value));
      }
    });
  }
  return {
    triangle,
    /** Corners in order round the face; an attribute is one value, or four lists, one per corner. */
    quad(p, q, r, s, attributes = {}, ns = null) {
      const pick = (order) => Object.fromEntries(Object.entries(attributes).map(([key, value]) =>
        [key, Array.isArray(value?.[0]) ? order.map((i) => value[i]) : value]));
      triangle(p, q, r, pick([0, 1, 2]), ns && [ns[0], ns[1], ns[2]]);
      triangle(p, r, s, pick([0, 2, 3]), ns && [ns[0], ns[2], ns[3]]);
    },
    get size() { return points.length / 9; },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
      geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
      for (const key in more) geometry.setAttribute(key, new THREE.Float32BufferAttribute(more[key], extras[key]));
      return geometry;
    },
  };
}
