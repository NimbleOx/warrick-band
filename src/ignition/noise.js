import * as THREE from "three";
import { dice } from "./build.js";

// Four independent channels of smooth, tiling value noise.
export function noiseTexture(size = 256) {
  const random = dice(7919);
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < data.length; i++) data[i] = random() * 256;
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// Distance to the nearest of one random point per cell, inverted so the
// cells read as rounded billows. `cells` is how many fit along the block.
function cellular(size, cells, rng) {
  const points = Float32Array.from({ length: cells ** 3 * 3 }, rng);
  const out = new Float32Array(size ** 3);
  const wrap = (i) => (i + cells) % cells;
  let n = 0;
  for (let k = 0; k < size; k++) {
    const z = (k + 0.5) / size * cells, cz = Math.floor(z);
    for (let j = 0; j < size; j++) {
      const y = (j + 0.5) / size * cells, cy = Math.floor(y);
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size * cells, cx = Math.floor(x);
        let nearest = 9;
        for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const p = 3 * (wrap(cx + dx) + cells * (wrap(cy + dy) + cells * wrap(cz + dz)));
          const ax = cx + dx + points[p] - x, ay = cy + dy + points[p + 1] - y, az = cz + dz + points[p + 2] - z;
          const d = ax * ax + ay * ay + az * az;
          if (d < nearest) nearest = d;
        }
        out[n++] = 1 - Math.min(1, Math.sqrt(nearest));
      }
    }
  }
  return out;
}

// Smooth value noise on a repeating lattice, 0 to 1.
function lattice(size, cells, rng) {
  const values = Float32Array.from({ length: cells ** 3 }, rng);
  const out = new Float32Array(size ** 3);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const at = (x, y, z) => values[(x % cells) + cells * ((y % cells) + cells * (z % cells))];
  const mix = (a, b, t) => a + (b - a) * t;
  let n = 0;
  for (let k = 0; k < size; k++) {
    const z = k / size * cells, cz = Math.floor(z), w = fade(z - cz);
    for (let j = 0; j < size; j++) {
      const y = j / size * cells, cy = Math.floor(y), v = fade(y - cy);
      for (let i = 0; i < size; i++) {
        const x = i / size * cells, cx = Math.floor(x), u = fade(x - cx);
        const near = mix(mix(at(cx, cy, cz), at(cx + 1, cy, cz), u), mix(at(cx, cy + 1, cz), at(cx + 1, cy + 1, cz), u), v);
        const far = mix(mix(at(cx, cy, cz + 1), at(cx + 1, cy, cz + 1), u), mix(at(cx, cy + 1, cz + 1), at(cx + 1, cy + 1, cz + 1), u), v);
        out[n++] = mix(near, far, w);
      }
    }
  }
  return out;
}

// A tiling block for smoke and cloud, baked once per visit:
//   r  billows: rounded cauliflower heads at three scales
//   g  finer cells that eat the edges into wisps
//   b  soft noise to push the shapes about
//   a  the largest heads alone
export function volumeTexture(size = 64) {
  const rng = dice(20261231);
  const [c4, c8, c16] = [4, 8, 16].map((cells) => cellular(size, cells, rng));
  const [s4, s8] = [4, 8].map((cells) => lattice(size, cells, rng));
  const data = new Uint8Array(size ** 3 * 4);
  const byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let i = 0; i < size ** 3; i++) {
    data[4 * i] = byte(0.6 * c4[i] + 0.27 * c8[i] + 0.13 * c16[i] + 0.12);
    data[4 * i + 1] = byte(0.62 * c8[i] + 0.38 * c16[i] + 0.1);
    data[4 * i + 2] = byte(0.65 * s4[i] + 0.35 * s8[i]);
    data[4 * i + 3] = byte(c4[i]);
  }
  const texture = new THREE.Data3DTexture(data, size, size, size);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}
