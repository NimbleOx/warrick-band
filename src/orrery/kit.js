import * as THREE from "three";

export const tau = Math.PI * 2;
export const { clamp, lerp, smoothstep, damp } = THREE.MathUtils;

// Keep the hall and the wear on the metal the same on every visit.
export function dice(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// A tile of independent noise channels. Filtered lookups at several scales
// give tarnish on the brass, courses in the stone and streaks in the shafts.
export function grainTexture() {
  const rng = dice(7717);
  const data = Uint8Array.from({ length: 48 ** 3 * 4 }, () => rng() * 256);
  const texture = new THREE.Data3DTexture(data, 48, 48, 48);
  texture.format = THREE.RGBAFormat;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipMapLinearFilter;
  texture.generateMipmaps = texture.needsUpdate = true;
  return texture;
}

/**
 * Metals share one shader. Wear is painted in each part's own space, so a
 * ring is polished in places and tarnished in others without any unwrapping
 * and the marks turn with it. `seat` moves the pattern for a different part.
 *   spark    instances carry a tint and a level that makes them shine
 *   quiver   "wire" bends in the middle, "rod" at the free end, with the level
 *   engrave  fine turned rings and waves, for the faces of the gears
 */
export function createMetals(grain, clock, motion) {
  const made = [];
  function metal({ color, roughness = 0.3, wear = 0.6, patina = 0x2b3a2e, spark = false, quiver = null, side = THREE.FrontSide, metalness = 1, flatShading = false, seat = 0, engrave = false }) {
    const material = new THREE.MeshStandardMaterial({ color, roughness, metalness, side, flatShading });
    material.onBeforeCompile = (shader) => {
      shader.uniforms.grain = { value: grain };
      shader.uniforms.clock = clock;
      shader.uniforms.motion = motion;
      shader.uniforms.seat = { value: new THREE.Vector3(seat, seat * 1.7, seat * 0.6) };
      shader.uniforms.wear = { value: wear };
      shader.uniforms.patina = { value: new THREE.Color(patina) };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", /* glsl */`#include <common>
          varying vec3 hallPosition;
          uniform float clock, motion;
          uniform vec3 seat;
          ${spark ? "attribute vec4 spark; varying vec4 shine;" : ""}`)
        .replace("#include <begin_vertex>", /* glsl */`#include <begin_vertex>
          ${quiver ? `transformed.x += ${quiver === "wire" ? "sin(position.y * 3.1416) * .05" : "position.y * position.y * .016"}
            * motion * min(1., spark.a * 1.6) * sin(clock * ${quiver === "wire" ? "64." : "83."} + float(gl_InstanceID) * 2.4);` : ""}`)
        .replace("#include <project_vertex>", /* glsl */`#include <project_vertex>
          vec4 placed = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            placed = instanceMatrix * placed;
          #endif
          hallPosition = placed.xyz + seat;
          ${spark ? "shine = spark;" : ""}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", /* glsl */`#include <common>
          varying vec3 hallPosition;
          uniform highp sampler3D grain;
          uniform float wear;
          uniform vec3 patina;
          float worn;
          ${spark ? "varying vec4 shine;" : ""}`)
        .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
          vec4 coarse = texture(grain, hallPosition * .083);
          vec4 fine = texture(grain, hallPosition * .61);
          worn = wear * smoothstep(.38, .7, coarse.r * .62 + fine.g * .38);
          diffuseColor.rgb = mix(diffuseColor.rgb, patina, worn * .82);
          ${engrave ? /* glsl */`
            // Engine turning: fine rings crossed by a wave, cut into the face.
            float span = length(hallPosition.xz), bearing = atan(hallPosition.x, hallPosition.z);
            float cut = smoothstep(.55, .95, sin(span * 41.) * sin(bearing * 72. + span * 7.));
            cut = max(cut, smoothstep(.9, 1., sin(span * 9.2)) * .8);
            diffuseColor.rgb *= 1. - .42 * cut;
            worn = max(worn, cut * .5);` : ""}`)
        .replace("#include <roughnessmap_fragment>", /* glsl */`#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + worn * .46 + (fine.b - .5) * .1, .05, 1.);`)
        .replace("#include <metalnessmap_fragment>", /* glsl */`#include <metalnessmap_fragment>
          metalnessFactor *= 1. - worn * .55;`)
        .replace("#include <emissivemap_fragment>", /* glsl */`#include <emissivemap_fragment>
          ${spark ? "totalEmissiveRadiance += shine.rgb * shine.a;" : ""}`)
        // A glint is welcome. A whole ring burnt white by the sun is not.
        .replace("#include <lights_fragment_end>", /* glsl */`#include <lights_fragment_end>
          reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(.85));`);
    };
    material.customProgramCacheKey = () => `orrery-${spark}-${quiver}-${engrave}`;
    made.push(material);
    return material;
  }
  return { metal, dispose: () => made.forEach((m) => m.dispose()) };
}

/** A flat gear in the XZ plane, teeth outwards, its top face at y = thickness. */
export function gearGeometry(inner, outer, teeth, depth, thickness, bevel = 0.012) {
  const shape = new THREE.Shape();
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * tau, step = tau / teeth;
    for (const [f, r] of [[0, outer], [0.14, outer + depth], [0.42, outer + depth], [0.56, outer]]) {
      const angle = a + f * step;
      shape[i || f ? "lineTo" : "moveTo"](r * Math.cos(angle), r * Math.sin(angle));
    }
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, inner, 0, tau, true);
  shape.holes.push(hole);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: thickness - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
    curveSegments: Math.max(48, Math.round(inner * 22)),
  });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, bevel, 0);
  return geometry;
}

/** Spin a profile of [radius, height] pairs about the vertical axis. */
export function lathe(profile, segments = 64) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

/** A square-section band in the XZ plane. */
export function band(radius, width, thickness, segments = 96) {
  const a = radius - width / 2, b = radius + width / 2, h = thickness / 2;
  return lathe([[a, -h], [b, -h], [b, h], [a, h], [a, -h]], segments);
}

/** Glows that always face the camera: a halo for every struck chime, jewel and lamp. */
export function createHalos(count) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 2, 3, 0]);
  const centre = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  const tone = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
  centre.setUsage(THREE.DynamicDrawUsage);
  tone.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("centre", centre);
  geometry.setAttribute("tone", tone);
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec3 centre;
      attribute vec4 tone;
      varying vec2 across;
      varying vec3 light;
      void main() {
        across = position.xy;
        light = tone.rgb;
        vec4 mv = modelViewMatrix * vec4(centre, 1.);
        // Draw a little nearer than the thing that glows.
        mv.xyz *= 1. - .35 / max(1., -mv.z);
        mv.xy += position.xy * tone.a;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 across;
      varying vec3 light;
      void main() {
        float r = length(across);
        float glow = pow(max(0., 1. - r), 2.6) + .5 * exp(-r * r * 38.);
        gl_FragColor = vec4(light * glow, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  let used = 0;
  return {
    mesh,
    /** Reserve one. set(x, y, z, colour, level, size) places and lights it. */
    add() {
      const i = used++;
      if (i >= count) return () => {};
      return (x, y, z, colour, level, size) => {
        centre.setXYZ(i, x, y, z);
        tone.setXYZW(i, colour.r * level, colour.g * level, colour.b * level, size);
      };
    },
    get used() {
      return used;
    },
    /** Give back all but the first `keep`. */
    reset(keep = 0) {
      used = keep;
      tone.array.fill(0, keep * 4);
    },
    flush() {
      centre.needsUpdate = tone.needsUpdate = true;
    },
  };
}
