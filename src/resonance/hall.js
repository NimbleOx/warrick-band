import * as THREE from "three";

// The hall in metres. The plate is the sand floor; the monoliths stand on a
// step around it, then a ring of columns and the outer piers.
export const PLATE = 10;
export const STEP = 0.36;
export const RING = 11.8;
export const COLUMNS = 15.4;
export const WALL = 20.4;
export const ROOF = 15;
export const SLAB = 0.9; // how thick the roof is
export const PETALS = 12;
export const STONES = 24; // the most monoliths a shader is told about

export const tau = Math.PI * 2;
export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** A point on the floor at angle `a` from the entrance (+z) and radius r. */
export const polar = (a, r, y = 0) => v3(Math.sin(a) * r, y, Math.cos(a) * r);

// The same temple every visit.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/**
 * Collects quads into one geometry. Besides position and normal a vertex
 * carries `face` (where it is on a carved panel, in glyph cells) and `data`:
 * occlusion, what it is (0 stone, 1 engraved panel, 2 inlaid panel that
 * lights), which monolith owns it (-1 for the building) and how far up that
 * monolith it is.
 */
export function mason() {
  const position = [], normal = [], face = [], data = [], index = [];
  const style = { ao: 1, kind: 0, owner: -1, shade: null, height: null };

  function vert(p, n, uv, ao = 1) {
    const occlusion = style.ao * ao * (style.shade ? style.shade(p, n) : 1);
    position.push(p.x, p.y, p.z);
    normal.push(n.x, n.y, n.z);
    face.push(uv?.[0] ?? 0, uv?.[1] ?? 0);
    data.push(occlusion, style.kind, style.owner, style.height ? style.height(p) : 0);
    return position.length / 3 - 1;
  }

  const ab = v3(), ac = v3();
  /** a, b, c, d anticlockwise seen from outside. `uv` is [u0, v0, u1, v1]. */
  function quad(a, b, c, d, uv, aos) {
    const n = ab.subVectors(b, a).cross(ac.subVectors(d, a)).normalize().clone();
    if (!n.lengthSq()) n.copy(ab.subVectors(c, b).cross(ac.subVectors(d, b)).normalize());
    const [u0, v0, u1, v1] = uv ?? [0, 0, 0, 0];
    const i = vert(a, n, [u0, v0], aos?.[0]);
    vert(b, n, [u1, v0], aos?.[1]);
    vert(c, n, [u1, v1], aos?.[2]);
    vert(d, n, [u0, v1], aos?.[3]);
    index.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  /**
   * Skin a stack of rings (each a closed loop of points, anticlockwise seen
   * from above). `smooth` shares vertices round the ring for a turned
   * surface; otherwise every facet is flat and can carry a panel:
   * panel(j, i) → [u0, u1], the glyph cells across facet j of course i, or
   * nothing for plain stone; `rows` is how many cells the whole height is.
   */
  function loft(rings, { smooth = false, caps = "top", panel = null, rows = 0, kind = style.kind } = {}) {
    const count = rings[0].length;
    const was = style.kind;
    if (smooth) {
      const grid = rings.map((ring, i) => ring.map((p, j) => {
        const up = rings[Math.min(rings.length - 1, i + 1)][j], down = rings[Math.max(0, i - 1)][j];
        const next = ring[(j + 1) % count], prev = ring[(j + count - 1) % count];
        const n = v3().subVectors(next, prev).cross(v3().subVectors(up, down)).normalize();
        return vert(p, n);
      }));
      for (let i = 0; i + 1 < rings.length; i++) {
        for (let j = 0; j < count; j++) {
          const k = (j + 1) % count;
          index.push(grid[i][j], grid[i][k], grid[i + 1][k], grid[i][j], grid[i + 1][k], grid[i + 1][j]);
        }
      }
    } else {
      // Panel rows are measured up the stack, so signs keep their shape
      // whatever the spacing of the loops.
      const mean = rings.map((ring) => ring.reduce((sum, p) => sum + p.y, 0) / count);
      const rise = mean.at(-1) - mean[0];
      const along = mean.map((y, i) => (Math.abs(rise) > 1e-3 ? (y - mean[0]) / rise : i / (rings.length - 1)));
      for (let i = 0; i + 1 < rings.length; i++) {
        for (let j = 0; j < count; j++) {
          const k = (j + 1) % count;
          const span = panel?.(j, i);
          style.kind = span ? kind : was;
          const v0 = rows * along[i], v1 = rows * along[i + 1];
          quad(rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j], span ? [span[0], v0, span[1], v1] : null);
        }
      }
      style.kind = was;
    }
    for (const [which, ring, sign] of [["top", rings.at(-1), 1], ["bottom", rings[0], -1]]) {
      if (caps !== which && caps !== "both") continue;
      const centre = ring.reduce((sum, p) => sum.add(p), v3()).divideScalar(count);
      const n = v3(0, sign, 0);
      const c = vert(centre, n);
      const rim = ring.map((p) => vert(p, n));
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count;
        if (sign > 0) index.push(c, rim[j], rim[k]);
        else index.push(c, rim[k], rim[j]);
      }
    }
  }

  /** A block: centre of its base, size, and a turn about the vertical. */
  function block(base, size, turn = 0, options = {}) {
    const corner = (sx, sz, y) => v3(sx * size.x / 2, y, sz * size.z / 2)
      .applyAxisAngle(v3(0, 1, 0), turn).add(base);
    const ring = (y) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) => corner(sx, sz, y));
    loft([ring(0), ring(size.y)], { caps: "both", ...options });
  }

  /** Turn a profile of [radius, height] round the vertical through `centre`. */
  function lathe(centre, profile, segments, options = {}, flute = null) {
    loft(profile.map(([r, y]) => Array.from({ length: segments }, (_, j) => {
      const a = (tau * j) / segments;
      const radius = r * (flute ? flute(a, y) : 1);
      return v3(centre.x + Math.sin(a) * radius, centre.y + y, centre.z + Math.cos(a) * radius);
    })), { caps: "none", ...options });
  }

  function geometry() {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
    geo.setAttribute("face", new THREE.Float32BufferAttribute(face, 2));
    geo.setAttribute("data", new THREE.Float32BufferAttribute(data, 4));
    geo.setIndex(index);
    return geo;
  }
  return { style, vert, quad, loft, lathe, block, geometry };
}

// A tile of independent noise channels for stone, dust and dunes.
export function noiseTexture() {
  const rng = dice(7717);
  const data = Uint8Array.from({ length: 64 ** 3 * 4 }, () => rng() * 256);
  const texture = new THREE.Data3DTexture(data, 64, 64, 64);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

/**
 * An invented script: each sign is a few strokes between points of a small
 * lattice, mirrored left to right, drawn white on black. An 8 by 8 sheet.
 */
export function glyphTexture() {
  const size = 1024, cell = size / 8;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = ctx.fillStyle = "#fff";
  ctx.lineCap = ctx.lineJoin = "round";
  const rng = dice(2024);
  const pick = (n) => Math.floor(rng() * n);
  for (let g = 0; g < 64; g++) {
    const ox = (g % 8) * cell, oy = Math.floor(g / 8) * cell;
    const at = (i, j) => [ox + cell * (0.5 + (i - 1) * 0.27), oy + cell * (0.16 + j * 0.227)];
    ctx.lineWidth = cell * 0.085;
    const strokes = 2 + pick(3);
    for (let s = 0; s < strokes; s++) {
      const kind = pick(5);
      const i = pick(2), j = pick(4);
      const k = pick(3), l = pick(4);
      for (const mirror of [false, true]) {
        const m = (x) => (mirror ? 2 - x : x);
        ctx.beginPath();
        if (kind === 0) {
          const [x, y] = at(m(i), j);
          ctx.arc(x, y, cell * 0.05, 0, tau);
          ctx.fill();
          continue;
        }
        if (kind === 1) {
          const [x, y] = at(1, Math.min(2, j) + 0.5);
          ctx.arc(x, y, cell * (0.12 + 0.07 * (s % 2)), mirror ? Math.PI : 0, mirror ? tau : Math.PI);
        } else {
          const [x0, y0] = at(m(i), j), [x1, y1] = at(m(k), kind === 2 ? j : l);
          ctx.moveTo(x0, y0);
          if (kind === 4) ctx.quadraticCurveTo(...at(m(i), l), x1, y1);
          else ctx.lineTo(x1, y1);
        }
        ctx.stroke();
      }
    }
  }
  // Soften the strokes: a threshold on the blurred sheet then stays a clean
  // edge however close the camera comes.
  const soft = document.createElement("canvas");
  soft.width = soft.height = size;
  const blur = soft.getContext("2d");
  blur.filter = "blur(4px)";
  blur.drawImage(canvas, 0, 0);
  const texture = new THREE.CanvasTexture(soft);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}
