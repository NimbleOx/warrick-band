// A tiling block of cloud noise, baked once per visit:
//   r  billows: Perlin noise swollen by cellular noise, for the cloud's body
//   g  finer cellular noise that erodes the edges into wisps
//   b  soft Perlin noise for rain streaks, aurora rays and mist
// Every octave repeats over the block, so the storm never shows a seam.
function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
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
        for (let dz = -1; dz <= 1; dz++) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const p = 3 * (wrap(cx + dx) + cells * (wrap(cy + dy) + cells * wrap(cz + dz)));
              const ax = cx + dx + points[p] - x, ay = cy + dy + points[p + 1] - y, az = cz + dz + points[p + 2] - z;
              nearest = Math.min(nearest, ax * ax + ay * ay + az * az);
            }
          }
        }
        out[n++] = 1 - Math.min(1, Math.sqrt(nearest));
      }
    }
  }
  return out;
}

// Gradient noise on a repeating lattice, about -0.7 to 0.7.
function gradient(size, cells, rng) {
  const slopes = Float32Array.from({ length: cells ** 3 * 3 }, () => rng() * 2 - 1);
  const out = new Float32Array(size ** 3);
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const dot = (cx, cy, cz, x, y, z) => {
    const p = 3 * ((cx % cells) + cells * ((cy % cells) + cells * (cz % cells)));
    return slopes[p] * (x - cx) + slopes[p + 1] * (y - cy) + slopes[p + 2] * (z - cz);
  };
  let n = 0;
  for (let k = 0; k < size; k++) {
    const z = (k + 0.5) / size * cells, cz = Math.floor(z), w = fade(z - cz);
    for (let j = 0; j < size; j++) {
      const y = (j + 0.5) / size * cells, cy = Math.floor(y), v = fade(y - cy);
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size * cells, cx = Math.floor(x), u = fade(x - cx);
        const near = (a, b) => a + (b - a) * u;
        const low = near(dot(cx, cy, cz, x, y, z), dot(cx + 1, cy, cz, x, y, z));
        const high = near(dot(cx, cy + 1, cz, x, y, z), dot(cx + 1, cy + 1, cz, x, y, z));
        const far0 = near(dot(cx, cy, cz + 1, x, y, z), dot(cx + 1, cy, cz + 1, x, y, z));
        const far1 = near(dot(cx, cy + 1, cz + 1, x, y, z), dot(cx + 1, cy + 1, cz + 1, x, y, z));
        const front = low + (high - low) * v;
        out[n++] = front + (far0 + (far1 - far0) * v - front) * w;
      }
    }
  }
  return out;
}

/** RGBA bytes for a size³ volume. */
export function bakeNoise(size = 64) {
  const rng = dice(20261224);
  const [c4, c8, c16, c24] = [4, 8, 16, 24].map((cells) => cellular(size, cells, rng));
  const [g4, g8, g16] = [4, 8, 16].map((cells) => gradient(size, cells, rng));
  const data = new Uint8Array(size ** 3 * 4);
  const byte = (x) => Math.max(0, Math.min(255, Math.round(x * 255)));
  for (let i = 0; i < size ** 3; i++) {
    const perlin = 0.5 + 0.72 * (g4[i] + 0.5 * g8[i] + 0.25 * g16[i]);
    const billow = 0.625 * c4[i] + 0.25 * c8[i] + 0.125 * c16[i];
    const fine = 0.625 * c8[i] + 0.25 * c16[i] + 0.125 * c24[i];
    // Swell the Perlin shape with the billows, then let finer cells bite in.
    const body = billow + perlin * (1 - billow);
    data[4 * i] = byte((body - (1 - fine) * 0.42) / (1 - (1 - fine) * 0.42));
    data[4 * i + 1] = byte(fine);
    data[4 * i + 2] = byte(0.5 + 0.9 * (g8[i] + 0.5 * g16[i]));
    data[4 * i + 3] = byte(c4[i]);
  }
  return data;
}
