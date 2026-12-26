import * as THREE from "three";
import { PLATE } from "./hall.js";
import { light } from "./glsl.js";
import { EXTENT } from "./sand.js";

const SPAN = (2 * PLATE * EXTENT).toFixed(3);

// How high a depth of sand stands, shared with the grains that jump off it.
export const relief = /* glsl */`
  uniform sampler2D sand;
  uniform float jolt, tremor;
  uniform vec3 wave; // the snare's ring: radius, width, height
  float depthAt(vec2 xz) { return texture2D(sand, .5 + xz / ${SPAN}).r; }
  float pile(float h) { return .042 * h / (1. + .07 * h); }
  float flex(vec2 xz) {
    float r = length(xz) / ${PLATE.toFixed(1)};
    return jolt * .07 * (1. - r * r) + wave.z * exp(-pow((r * ${PLATE.toFixed(1)} - wave.x) / wave.y, 2.));
  }
  float surface(vec2 xz) {
    float h = depthAt(xz);
    return pile(h) * (1. + .5 * jolt) + flex(xz);
  }`;

// The plate under the sand is dark stone inlaid with bronze: rings, spokes
// and a band of script. Where the sand has danced away it shows through.
const fragmentShader = /* glsl */`
  ${light}
  ${relief}
  uniform sampler2D glyphs;
  uniform float cell, sparkle;
  varying vec3 world;

  float line(float x, float w) { return 1. - smoothstep(w, w * 1.8 + fwidth(x) * 1.5, abs(x)); }
  vec4 inlay(vec2 xz) {
    float r = length(xz);
    float a = atan(xz.x, xz.y);
    float rings = max(max(line(r - 1.2, .02), line(r - 3.1, .016)), max(line(r - 6.05, .025), line(r - 9.72, .035)));
    rings = max(rings, max(line(r - 8.1, .012), line(r - 9.3, .012)));
    float spokes = line(sin(a * 12.) * r * .083, .012) * step(3.1, r) * step(r, 6.05);
    float rays = line(sin(a * 36.) * r * .0278, .007) * step(6.05, r) * step(r, 8.1);
    vec2 g = vec2(a * 48. / 6.2832, (r - 8.22) / 0.96);
    float script = 0.;
    if (g.y > 0. && g.y < 1.) {
      vec2 id = floor(g);
      float which = floor(fract(sin(id.x * 37.7) * 4375.5) * 64.);
      vec2 uv = (vec2(mod(which, 8.), floor(which / 8.)) + vec2(fract(g.x), 1. - g.y) * .86 + .07) / 8.;
      script = smoothstep(.3, .6, texture2D(glyphs, uv).r);
    }
    float petals = line(abs(sin(a * 3.)) * 1.15 - (r - 1.2) * .62, .016) * step(1.2, r) * step(r, 3.1);
    return vec4(vec3(.25, .155, .06), max(max(rings, spokes), max(max(rays, script), petals)));
  }

  void main() {
    vec2 xz = world.xz;
    float r = length(xz);
    if (r > ${(PLATE + 0.06).toFixed(2)}) discard;
    float h = depthAt(xz);
    vec2 e = vec2(cell, 0.);
    float hx0 = surface(xz - e), hx1 = surface(xz + e), hz0 = surface(xz - e.yx), hz1 = surface(xz + e.yx);
    vec3 n = normalize(vec3(hx0 - hx1, 2. * cell, hz0 - hz1));
    float cover = smoothstep(.1, .55, h);
    // Grains: two scales of noise tilt the surface and catch the sun.
    vec3 fine = texture(grain, vec3(xz * 2.7, .3)).xyz + .7 * texture(grain, vec3(xz * 9.1, .7)).xyz - .85;
    // Hats and shakers set the grains on the ridges quivering.
    vec3 quiver = texture(grain, vec3(xz * 5.3, clock * 2.3)).xyz - .5;
    vec3 ns = normalize(n + vec3(fine.x, 0., fine.y) * (.1 + .3 * cover) + vec3(quiver.x, 0., quiver.y) * tremor * .6 * cover);

    // The ridges throw their own shadows: walk towards the sun over the
    // height field and see whether anything stands in the way.
    vec2 toSun = normalize(sunDir.xz);
    float climb = sunDir.y / max(.05, length(sunDir.xz));
    float y0 = surface(xz) + .004;
    float shade = 1.;
    for (int i = 1; i <= 7; i++) {
      float d = cell * 1.1 * float(i);
      shade = min(shade, 1. - smoothstep(0., .05, surface(xz + toSun * d) - (y0 + d * climb)));
    }
    // Hollows between ridges see less of the hall.
    float hollow = clamp(1. - 5. * (.25 * (hx0 + hx1 + hz0 + hz1) - y0), .5, 1.15) * (.65 + .35 * n.y * n.y);

    vec3 view = normalize(cameraPosition - world);
    float sun = sunlight(world, n) * shade;
    vec3 direct = sunColor * sun;
    // Light in the shade leans from the sun's side of the roof, which gives
    // the ridges a lit flank and a dark one even out of the shafts.
    vec3 lean = normalize(vec3(sunDir.x, .45, sunDir.z));
    vec3 around = ambient(world, ns) * hollow * (.72 + .8 * max(0., dot(ns, lean))) + lamplight(world, ns);

    vec4 metal = inlay(xz);
    vec3 basalt = vec3(.026, .028, .034) * (.7 + .6 * texture(grain, vec3(xz * .37, .1)).r);
    vec3 halfway = normalize(view + sunDir);
    float gloss = pow(max(0., dot(ns, halfway)), 90.);
    float fresnel = pow(1. - max(0., dot(n, view)), 4.);
    vec3 stone = mix(basalt, metal.rgb, metal.a) * (direct * max(0., dot(ns, sunDir)) * mix(.45, .3, metal.a) + around)
      + direct * gloss * mix(.02, .22, metal.a)
      + (skyColor * (.03 + .12 * open) + bounceColor * flood * .2) * fresnel * mix(.35, 1., metal.a);

    vec3 tint = mix(vec3(.9, .74, .52), vec3(1., .88, .67), smoothstep(.3, 2.5, h));
    tint *= .86 + .28 * texture(grain, vec3(xz * .9, .5)).g;
    float wrap = max(0., dot(ns, sunDir) * .85 + .15);
    float sheen = pow(1. - max(0., dot(ns, view)), 3.);
    vec3 grains = tint * (direct * wrap * .36 + around * mix(2.1, .95, open)) * (1. + .45 * sheen);
    float glint = step(.965 - .02 * sparkle, texture(grain, vec3(xz * 9.7, .2)).b)
      * pow(max(0., dot(reflect(-view, ns), sunDir)), 24.);
    grains += direct * glint * 2.4;

    vec3 color = mix(stone, grains, cover);
    gl_FragColor = vec4(haze(color, world), 1.);
  }`;

export function createFloor(world, sand, glyphs) {
  const uniforms = {
    ...world,
    sand: { value: null }, glyphs: { value: glyphs },
    jolt: { value: 0 }, tremor: { value: 0 }, sparkle: { value: 0 },
    wave: { value: new THREE.Vector3(0, 1, 0) },
    cell: { value: 0.05 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */`
      ${relief}
      varying vec3 world;
      void main() {
        vec3 p = position;
        p.y = surface(p.xz);
        world = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader,
  });
  const geometry = new THREE.PlaneGeometry(2 * PLATE + 0.2, 2 * PLATE + 0.2, 288, 288).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return {
    mesh,
    uniforms,
    update() {
      uniforms.sand.value = sand.texture;
      uniforms.cell.value = (2 * PLATE * EXTENT) / sand.size;
    },
  };
}
