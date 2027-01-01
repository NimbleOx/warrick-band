import * as THREE from "three";

export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
export const tau = Math.PI * 2;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// Keep every crossing repeatable, including after changing views.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// One tile of four independent noise channels, smoothed by the lookups.
export function noiseTexture(size = 256) {
  const rng = dice(41017);
  const data = Uint8Array.from({ length: size * size * 4 }, () => rng() * 256);
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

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
