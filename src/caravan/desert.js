import * as THREE from "three";
import { dice, inAir, SUN_AZIMUTH, TILE } from "./air.js";

// A sea of long dunes lying along the wind, with the city's road down the
// corridor between two of them. The field is baked once into a tile:
// height, slope and how high the sun must stand to clear the next crest.
const SIZE = 512;
const RIDGES = 7;
const { smoothstep } = THREE.MathUtils;

function lattice(cells, rng) {
  const values = Float32Array.from({ length: cells * cells }, rng);
  return (u, w) => {
    const x = u * cells, y = w * cells;
    const i = Math.floor(x), j = Math.floor(y);
    const fx = x - i, fy = y - j;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const at = (a, b) => values[(((b % cells) + cells) % cells) * cells + (((a % cells) + cells) % cells)];
    return (at(i, j) * (1 - sx) + at(i + 1, j) * sx) * (1 - sy) + (at(i, j + 1) * (1 - sx) + at(i + 1, j + 1) * sx) * sy;
  };
}

function bake() {
  const rng = dice(2203);
  const bend = lattice(3, rng), kink = lattice(8, rng), swell = lattice(6, rng);
  const barchans = lattice(26, rng), hummocks = lattice(44, rng), grain = lattice(120, rng);
  const height = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const u = i / SIZE, w = j / SIZE;
      const off = Math.abs(w > 0.5 ? w - 1 : w);
      // The city's own corridor runs straight. The rest meander.
      const free = smoothstep(off, 0.008, 0.075);
      const warp = free * (0.034 * (2 * bend(u, w) - 1) + 0.012 * (2 * kink(u, w) - 1));
      const phase = (w + warp) * RIDGES + 0.02;
      const cell = phase - Math.floor(phase);
      // A long windward slope and a short slip face meet in a sharp crest.
      const t = cell < 0.6 ? cell / 0.6 : (1 - cell) / 0.4;
      const rise = Math.max(0, (t - 0.24) / 0.76) ** 1.32;
      const size = 21 * (0.3 + 0.7 * swell(u, w + 0.37 * Math.floor(phase)));
      const flank = smoothstep(t, 0.2, 0.62) * (1 - smoothstep(t, 0.86, 1));
      const ridge = (n) => 1 - Math.abs(2 * n - 1);
      height[j * SIZE + i] = size * rise
        + 2.6 * ridge(barchans(u, w)) ** 1.6 * flank
        + 0.95 * ridge(hummocks(u, w)) ** 2 * (1 - smoothstep(t, 0.12, 0.5)) * (0.4 + 0.6 * free)
        + 0.2 * grain(u, w);
    }
  }

  // Slopes, and the tangent of the angle to the skyline towards the sun.
  const texel = TILE / SIZE;
  const at = (i, j) => height[(((j % SIZE) + SIZE) % SIZE) * SIZE + (((i % SIZE) + SIZE) % SIZE)];
  const data = new Float32Array(SIZE * SIZE * 4);
  const dx = Math.cos(SUN_AZIMUTH), dz = -Math.sin(SUN_AZIMUTH);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const k = (j * SIZE + i) * 4;
      const h = height[j * SIZE + i];
      data[k] = h;
      data[k + 1] = (at(i + 1, j) - at(i - 1, j)) / (2 * texel);
      data[k + 2] = (at(i, j + 1) - at(i, j - 1)) / (2 * texel);
      let skyline = 0;
      for (let s = 1.5, n = 0; n < 34; n++, s *= 1.16) {
        const x = i + dx * s, z = j + dz * s;
        const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
        const there = (at(x0, z0) * (1 - fx) + at(x0 + 1, z0) * fx) * (1 - fz) + (at(x0, z0 + 1) * (1 - fx) + at(x0 + 1, z0 + 1) * fx) * fz;
        skyline = Math.max(skyline, (there - h) / (s * texel));
      }
      data[k + 3] = skyline;
    }
  }

  const half = (floats) => Uint16Array.from(floats, THREE.DataUtils.toHalfFloat);
  const mipmaps = [];
  let level = data, size = SIZE;
  while (true) {
    mipmaps.push({ data: half(level), width: size, height: size });
    if (size === 1) break;
    const next = new Float32Array((size / 2) ** 2 * 4);
    for (let j = 0; j < size / 2; j++) {
      for (let i = 0; i < size / 2; i++) {
        for (let c = 0; c < 4; c++) {
          const a = (2 * j * size + 2 * i) * 4 + c;
          next[(j * size / 2 + i) * 4 + c] = (level[a] + level[a + 4] + level[a + size * 4] + level[a + size * 4 + 4]) / 4;
        }
      }
    }
    level = next;
    size /= 2;
  }
  const texture = new THREE.DataTexture(mipmaps[0].data, SIZE, SIZE, THREE.RGBAFormat, THREE.HalfFloatType);
  texture.mipmaps = mipmaps;
  texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.needsUpdate = true;

  /** Height of the sand at a place in the world (before the city's travel is taken off). */
  function heightAt(x, z) {
    const u = x / texel, w = z / texel;
    const i = Math.floor(u), j = Math.floor(w), fx = u - i, fz = w - j;
    return (at(i, j) * (1 - fx) + at(i + 1, j) * fx) * (1 - fz) + (at(i, j + 1) * (1 - fx) + at(i + 1, j + 1) * fx) * fz;
  }
  return { texture, heightAt };
}

// Rings around the camera: fine underfoot, a dune wide at the horizon.
function rings() {
  const spokes = 224, bands = 150, inner = 0.35, outer = 5200;
  const positions = [], grain = [], index = [];
  for (let b = 0; b <= bands; b++) {
    const r = b ? inner * (outer / inner) ** ((b - 1) / (bands - 1)) : 0;
    for (let s = 0; s < spokes; s++) {
      const a = (s + (b % 2) * 0.5) / spokes * Math.PI * 2;
      positions.push(r * Math.cos(a), 0, r * Math.sin(a));
      grain.push(Math.max(0, Math.log2(Math.max(1, r * 2 * Math.PI / spokes / (TILE / SIZE)))));
      if (!b) continue;
      const here = b * spokes + s, back = (b - 1) * spokes + s;
      const next = b * spokes + (s + 1) % spokes, backNext = (b - 1) * spokes + (s + 1) % spokes;
      index.push(back, next, here, back, backNext, next);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("grain", new THREE.Float32BufferAttribute(grain, 1));
  // The lighting takes its normal from the baked slopes; this one only keeps the shader's own sums finite.
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(positions.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), outer);
  return geometry;
}

export function createDesert(scene, air) {
  const dunes = bake();
  const uniforms = {
    dunes: { value: dunes.texture },
    ground: { value: new THREE.Vector4() }, // x, z: where the rings are centred, z: travel, w: clock
    gusts: { value: new THREE.Vector3() }, // x: wind in the streamers, y: tremor, z: sun's height as a tangent
  };
  const edit = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", /* glsl */`#include <common>
        attribute float grain;
        uniform sampler2D dunes;
        uniform vec4 ground;`)
      .replace("#include <begin_vertex>", /* glsl */`
        vec3 transformed = position;
        vec2 place = position.xz + ground.xy + vec2(ground.z, 0.);
        transformed.y = textureLod(dunes, place / ${TILE.toFixed(1)}, grain).r;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */`#include <common>
        uniform sampler2D dunes;
        uniform vec4 ground;
        uniform vec3 gusts;
        float sunlit;`)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        vec2 place = airPos.xz + vec2(ground.z, 0.);
        vec4 dune = texture2D(dunes, place / ${TILE.toFixed(1)});
        float away = length(airPos - cameraPosition);
        // Wind ripples at two sizes, each fading out before it would shimmer.
        // Measured along the slope, so a dune face seen square-on doesn't shimmer.
        vec3 pixel = fwidth(airPos);
        float span = max(pixel.x, max(pixel.y, pixel.z));
        vec2 drift = texture2D(airNoise, place * .013).rg + .5 * texture2D(airNoise, place * .061).ga;
        float coarse = place.x * 11. + place.y * 1.8 + 9. * drift.x;
        float fine = place.x * 47. - place.y * 6. + 12. * drift.y + 2. * sin(coarse);
        float nearby = 1. - smoothstep(.05, .3, span);
        float close = 1. - smoothstep(.012, .07, span);
        // Rippled sand comes in patches, with smooth sheets between.
        float patchy = .3 + .7 * smoothstep(.36, .62, texture2D(airNoise, place * .0043).a);
        nearby *= patchy;
        vec2 ripple = vec2(.2 * cos(coarse) * nearby + .16 * cos(fine) * close * patchy, .04 * cos(coarse) * nearby);
        float wave = .5 + .5 * sin(coarse);
        // Darker, coarser sand lies in the troughs and the corridor floors.
        float grit = texture2D(airNoise, place * .31).b;
        float streak = texture2D(airNoise, place * vec2(.0019, .011)).a;
        diffuseColor.rgb *= .84 + .16 * streak + .1 * (grit - .5) * close - .1 * (1. - wave) * nearby;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.78, .7, .66), (1. - smoothstep(0., 1.2, dune.r)) * .5);
        // Sand snakes: bright streamers running low with the wind.
        vec2 run = place * vec2(.021, .2) + vec2(-ground.w * .16, 0.);
        float snakes = texture2D(airNoise, run).g * texture2D(airNoise, run * vec2(.31, .5) + .37).r;
        snakes = smoothstep(.3, .62, snakes) * gusts.x * (1. - smoothstep(60., 320., away));
        diffuseColor.rgb += vec3(.34, .26, .17) * snakes;
        // The engine's tremor lifts a skin of dust off the sand round the city.
        float skin = texture2D(airNoise, place * .09 + vec2(ground.w * .9, -ground.w * .7)).r * texture2D(airNoise, place * .23 - ground.w * .5).g;
        diffuseColor.rgb += vec3(.3, .22, .14) * smoothstep(.2, .5, skin) * gusts.y * (1. - smoothstep(14., 46., length(airPos.xz)));
        sunlit = smoothstep(dune.a - .03, dune.a + .09, gusts.z);`)
      .replace("#include <normal_fragment_maps>", /* glsl */`
        vec3 lie = normalize(vec3(-dune.g - ripple.x, 1., -dune.b - ripple.y));
        normal = normalize((viewMatrix * vec4(lie, 0.)).xyz);`)
      .replace("#include <lights_fragment_end>", /* glsl */`#include <lights_fragment_end>
        // The next dune's shadow, and a cool fill where the sun doesn't reach.
        reflectedLight.directDiffuse *= sunlit;
        reflectedLight.directSpecular *= sunlit;
        vec3 toEye = normalize(cameraPosition - airPos);
        float glint = pow(max(dot(reflect(-sunDir, lie), toEye), 0.), 22.);
        float spark = step(.985, texture2D(airNoise, place * 2.7 + toEye.xz * .7).b) * close;
        reflectedLight.directSpecular *= .35;
        reflectedLight.directSpecular += sunColor * sunlit * (.02 * glint + .5 * spark * glint);`);
  };
  edit.tag = "sand";
  const sand = inAir(new THREE.MeshStandardMaterial({ color: new THREE.Color(0.6, 0.45, 0.31), roughness: 0.94, metalness: 0 }), air, edit);
  const mesh = new THREE.Mesh(rings(), sand);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    heightAt: dunes.heightAt,
    /** Sand height under a point given relative to the city. */
    under(x, z, travel) {
      return dunes.heightAt(x + travel, z);
    },
    update({ camera, travel, time, wind, tremor }) {
      mesh.position.set(camera.position.x, 0, camera.position.z);
      uniforms.ground.value.set(camera.position.x, camera.position.z, travel % TILE, time);
      uniforms.gusts.value.set(wind, tremor, Math.tan(Math.max(-0.2, Math.asin(air.uniforms.sunDir.value.y))));
    },
    dispose() {
      dunes.texture.dispose();
    },
  };
}
