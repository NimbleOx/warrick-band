// The lights that stay put: lamp posts, strings of paper lanterns over the
// streets, lamps on the boats, far villages, and the lotus lamps floating
// down the river (which swell with the bass). One instanced quad each,
// facing the camera.
import * as THREE from "three";
import { COMMON } from "./gl.js";
import { RIVER } from "./plan.js";

const VERTEX = /* glsl */`
  ${COMMON}
  attribute vec4 place; // xyz and size in metres
  attribute vec4 tone; // rgb and kind: 0 lamp, 1 afloat, 2 string, 3 far away, 4+ a part's waiting lanterns
  attribute vec2 spark; // seed and level
  varying vec2 q;
  varying vec4 hue;
  varying float px, level;
  void main() {
    vec3 p = place.xyz;
    float kind = tone.a, seed = spark.x;
    float size = place.w;
    level = spark.y;
    if (kind > .5 && kind < 1.5) {
      // Carried downstream, bobbing, and wrapped back to the top of the reach.
      p.x = mod(p.x + clock * (.45 + .3 * seed) * (1. - .8 * still) + 420., 980.) - 420.;
      p.y += .05 * sin(clock * 1.3 + seed * 40.) * (1. - still);
      level = (.55 + 1.5 * bass) * smoothstep(-420., -360., p.x) * smoothstep(560., 480., p.x);
    } else if (kind > 1.5 && kind < 2.5) {
      p.x += .05 * sin(clock * .9 + seed * 50.) * (1. - still);
      level = .8 + .5 * glow + .12 * sin(clock * (2. + seed * 3.) + seed * 70.) * (1. - still);
    } else if (kind < .5) {
      level = .95 + .45 * glow;
    } else if (kind < 3.5) {
      level = .5 + .3 * sin(clock * (.7 + seed) + seed * 40.) * (1. - still);
    }
    p.y *= flip;
    vec4 view = viewMatrix * vec4(p, 1.);
    // Never smaller than a couple of pixels: shrink the light instead.
    float pixels = size * projectionMatrix[1][1] * frame.y / max(-view.z, .1);
    if (flip > 0. && pixels >= papers && (kind < 2.5 || kind > 3.5)) size = 0.;
    float least = kind > 2.5 && kind < 3.5 ? 1.6 : 2.4;
    float grow = max(1., least / pixels);
    level /= grow * grow;
    px = 1. / (pixels * grow);
    q = position.xy * 1.6;
    hue = tone;
    view.xy += position.xy * vec2(1., flip) * size * 1.6 * grow;
    gl_Position = projectionMatrix * view;
  }`;
const FRAGMENT = /* glsl */`
  ${COMMON}
  varying vec2 q;
  varying vec4 hue;
  varying float px, level;
  void main() {
    float kind = hue.a;
    float shape = kind > 3.5 ? kind - 4. : kind > .5 && kind < 1.5 ? 9. : kind < .5 ? 0. : 1.;
    vec4 color;
    if (kind > 2.5 && kind < 3.5) color = vec4(hue.rgb * exp(-dot(q, q) * 5.) * 1.4, 0.);
    else color = lit(q, paper(q, shape), hue.rgb, shape, px * 1.6, level * 1.3);
    gl_FragColor = kind > 2.5 && kind < 3.5 ? vec4(color.rgb * level, 0.) : color;
  }`;

export function createLamps(shared, list, dynamic = false) {
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const place = new Float32Array(list.length * 4), tone = new Float32Array(list.length * 4), spark = new Float32Array(list.length * 2);
  list.forEach((l, i) => {
    place.set([l.x, l.y, l.z, l.size], i * 4);
    tone.set([...l.color, l.kind], i * 4);
    spark.set([l.seed ?? 0, l.level ?? 1], i * 2);
  });
  geometry.setAttribute("place", new THREE.InstancedBufferAttribute(place, 4));
  geometry.setAttribute("tone", new THREE.InstancedBufferAttribute(tone, 4));
  const levels = new THREE.InstancedBufferAttribute(spark, 2);
  if (dynamic) levels.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("spark", levels);
  geometry.instanceCount = list.length;
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: shared, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    depthWrite: false, transparent: true,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return { mesh, levels };
}

// A few hundred lotus lamps set on the water upstream, thickest near the banks.
export function afloat(count = 760) {
  let seed = 90210;
  const rng = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colors = [[1, 0.56, 0.2], [1, 0.7, 0.36], [1, 0.36, 0.3], [1, 0.82, 0.55]];
  return Array.from({ length: count }, () => {
    const bank = rng() < 0.5 ? -1 : 1;
    const out = rng() ** 1.7;
    return {
      x: -420 + rng() * 980, y: 0.2, z: bank * (RIVER - 1.5 - out * (RIVER - 2.5)), size: 0.42 + 0.2 * rng(),
      color: colors[Math.floor(rng() * colors.length)], kind: 1, seed: rng(),
    };
  });
}
