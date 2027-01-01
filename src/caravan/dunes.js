import * as THREE from "three";
import { CONTACTS, AIR, GROUND, TILE } from "./air.js";
import { createPasses } from "./gl.js";
import { SUN_AZIMUTH } from "./light.js";

// A sea of long dunes lying along the wind, a kilometre from crest to crest,
// with smaller ones riding on their flanks. The field is drawn once into two
// textures: exact heights, and the slope and skyline of every place on it.
// The crossing slides over it, so any shot can be staged on any piece of it.
const SIZE = 2048;
const TEXEL = TILE / SIZE;
const GRID = 32; // quads along a block
const REACH = 128; // quads from the middle of a level to its edge

const swell = (x, z) => 1 + 0.2 * Math.sin(x * 0.00071 + 1.3) * Math.sin(z * 0.00093 + 0.4) + 0.1 * Math.sin(x * 0.00031 - z * 0.00043);

const FIELD = /* glsl */`
  float roll(ivec2 i, int n, uint seed) {
    i = ((i % n) + n) % n;
    uvec2 q = uvec2(i) * uvec2(1597334673u, 3812015801u);
    uint h = (q.x ^ q.y ^ seed) * 1597334673u;
    h ^= h >> 15; h *= 2246822519u; h ^= h >> 13;
    return float(h) / 4294967295.;
  }
  // Noise that repeats n times across the tile.
  float pn(vec2 u, int n, uint seed) {
    vec2 p = u * float(n), f = fract(p);
    ivec2 i = ivec2(floor(p));
    f = f * f * f * (f * (f * 6. - 15.) + 10.);
    return mix(mix(roll(i, n, seed), roll(i + ivec2(1, 0), n, seed), f.x),
      mix(roll(i + ivec2(0, 1), n, seed), roll(i + ivec2(1), n, seed), f.x), f.y);
  }
  // One dune across its cell, with its crest at a: the wide side hollow, the
  // narrow one a straight slope of falling sand.
  float dune(float c, float a) {
    float wide = c < a ? a : 1. - a, d = c < a ? (a - c) / a : (c - a) / (1. - a);
    return pow(max(1. - d, 0.), mix(1.12, 1.75, smoothstep(.2, .72, wide)));
  }
  float field(vec2 u) {
    // The great ridges run along x and wander; the steep side changes over
    // from one flank to the other, which bends each crest into an S.
    float warp = (pn(u, 3, 11u) - .5) * .19 + (pn(u, 7, 23u) - .5) * .085 + (pn(u, 17, 5u) - .5) * .018;
    float w = u.y * 4. + warp * 4. * .62;
    float row = floor(w), c = fract(w);
    vec2 along = vec2(u.x + row * .37, row * .25);
    float a = .5 + .31 * sin(6.2831853 * (pn(vec2(u.x, row * .25 + .125), 4, 71u) * 1.6 + .25 * row));
    float side = c < a ? a : 1. - a, d = abs(c - a) / side;
    float tall = 128. * (.42 + .58 * pn(vec2(u.x, row * .25 + .06), 5, 37u)) * (.86 + .14 * pn(vec2(u.x, row * .25), 13, 97u));
    float h = tall * dune(c, a);
    // Dunes a hundred metres long march down the wind over the gentle sides
    // and the floors between.
    float gentle = mix(1., smoothstep(.24, .5, side) * smoothstep(.03, .3, d), 1. - smoothstep(.72, .97, d));
    float v = u.x * 34. + (pn(u, 9, 41u) - .5) * 2.5 + (pn(u, 31, 43u) - .5) * .8 + sin(u.y * 6.2831853 * 3.) * .5;
    float small = dune(fract(v), .76) * (.25 + .75 * smoothstep(.3, .75, pn(u, 23, 47u)));
    h += 8.5 * small * mix(.35, 1., gentle) * smoothstep(0., .12, d);
    float v2 = u.x * 150. + (pn(u, 37, 53u) - .5) * 3.6 + (pn(u, 110, 59u) - .5) * 1.1;
    h += .8 * dune(fract(v2), .74) * smoothstep(.3, .7, pn(u, 61, 61u)) * gentle;
    h += 5. * pn(u, 12, 67u) + 1.1 * pn(u, 48, 73u);
    return h;
  }
`;

const VERTEX = /* glsl */`
  attribute vec4 block; // where its corner stands, metres to a quad, and which level
  attribute vec2 middle; // the middle of its level
  ${GROUND}
  varying vec3 vWorld;
  float exact(vec2 p) {
    vec2 q = p / ${TEXEL.toFixed(4)} - .5, f = fract(q);
    ivec2 i = ivec2(floor(q));
    vec4 wx = vec4((1. - f.x) * (1. - f.x) * (1. - f.x), 4. - 6. * f.x * f.x + 3. * f.x * f.x * f.x, 1. + 3. * f.x + 3. * f.x * f.x - 3. * f.x * f.x * f.x, f.x * f.x * f.x) / 6.;
    vec4 wz = vec4((1. - f.y) * (1. - f.y) * (1. - f.y), 4. - 6. * f.y * f.y + 3. * f.y * f.y * f.y, 1. + 3. * f.y + 3. * f.y * f.y - 3. * f.y * f.y * f.y, f.y * f.y * f.y) / 6.;
    float sum = 0.;
    for (int k = 0; k < 4; k++) for (int j = 0; j < 4; j++) {
      ivec2 t = i + ivec2(j - 1, k - 1);
      sum += wx[j] * wz[k] * texelFetch(uHeight, ((t % ${SIZE}) + ${SIZE}) % ${SIZE}, 0).r;
    }
    return sum;
  }
  void main() {
    float s = block.z;
    vec2 cell = position.xz;
    vec2 at = block.xy + cell * s;
    vec2 off = abs(at - middle) / (s * ${REACH.toFixed(1)});
    // Towards its edge each level slides into the shape of the next one out.
    float give = smoothstep(.66, .93, max(off.x, off.y));
    at -= max(fract((at - middle) / (2. * s) + .01) - .01, 0.) * 2. * s * give;
    vec2 q = at + uGround.xy;
    float lod = log2(s / ${TEXEL.toFixed(1)}) + give, h;
    if (lod <= 0.) h = exact(q);
    else {
      h = textureLod(uDunes, q / ${TILE.toFixed(1)}, lod).w;
      if (lod < 1.) h = mix(exact(q), h, lod);
    }
    vWorld = vec3(at.x, h * swell(q), at.y);
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
  }`;

const FRAGMENT = /* glsl */`
  ${AIR}
  uniform vec2 uWind; // how hard it blows along the sand, and how much the ground shakes
  uniform vec4 uContact[${CONTACTS}], uContactZone;
  varying vec3 vWorld;
  // What feet, bellies and hems keep of the sky from the sand beneath them.
  float openTo(vec3 w, vec3 n) {
    if (distance(w, uContactZone.xyz) > uContactZone.w) return 1.;
    float open = 1.;
    for (int i = 0; i < ${CONTACTS}; i++) {
      vec3 to = uContact[i].xyz - w;
      float far = dot(to, to), r = uContact[i].w * uContact[i].w;
      open *= 1. - .92 * clamp(r * max(dot(n, to), 0.) / (far * sqrt(far) + 1e-4), 0., 1.);
    }
    return open;
  }
  void main() {
    vec2 q = vWorld.xz + uGround.xy;
    vec4 d = texture2D(uDunes, q / ${TILE.toFixed(1)}) * swell(q);
    vec3 view = cameraPosition - vWorld;
    float dist = length(view);
    view /= dist;
    float steep = length(d.xy);
    // Metres of sand to a pixel, along the slope.
    vec3 px = fwidth(vWorld);
    float grain = max(px.x, max(px.y, px.z));

    // Ripples stand across the wind, bend round the slopes and fork. They
    // slide off faces steeper than sand can stand at.
    float held = 1. - smoothstep(.42, .56, steep);
    vec2 bend = vec2(noise2(q * .11) + .5 * noise2(q * .43), noise2(q * .07 + 9.));
    float patchy = .25 + .75 * smoothstep(.3, .62, noise2(q * .023 + 3.) * .7 + noise2(q * .17) * .3);
    float a1 = q.x * 42. + d.w * 9. + bend.x * 26. + q.y * 3.5, a2 = q.x * 7.4 + q.y * 1.3 + bend.x * 13. + bend.y * 8.;
    float near1 = (1. - smoothstep(.018, .07, grain)) * held * patchy, near2 = (1. - smoothstep(.1, .42, grain)) * held * (.4 + .6 * patchy);
    // Sharper on one side than the other, as wind leaves them.
    float w1 = sin(a1 + .55 * sin(a1)), w2 = sin(a2 + .5 * sin(a2));
    vec2 slope = d.xy;
    slope += vec2(1., .09) * cos(a1 + .55 * sin(a1)) * .24 * near1;
    slope += vec2(1., .17) * cos(a2 + .5 * sin(a2)) * .13 * near2;
    // Tongues of sand run down the steep faces.
    float falls = smoothstep(.46, .62, steep) * (1. - smoothstep(.25, 1.2, grain));
    vec2 down = d.xy / max(steep, .001);
    float run = noise2(vec2(dot(q, vec2(-down.y, down.x)) * .55, dot(q, down) * .045)) - .5;
    slope += vec2(-down.y, down.x) * run * .3 * falls;
    vec3 n = normalize(vec3(-slope.x, 1., -slope.y));

    // Coarse dark grains gather in the troughs, pale fine ones on the crests.
    float broad = fbm(q * .0036 + 5.), fleck = noise2(q * 31.) * .5 + noise2(q * 73.) * .5;
    vec3 albedo = mix(vec3(.5, .3, .175), vec3(.66, .445, .28), clamp(.5 + .9 * (broad - .5) + .0025 * d.w, 0., 1.));
    albedo *= 1. + .13 * w1 * near1 + .1 * w2 * near2;
    albedo *= .94 + .12 * fleck * (1. - smoothstep(.01, .05, grain));
    albedo = mix(albedo, albedo * vec3(.8, .74, .72), (1. - smoothstep(0., 9., d.w)) * .5);
    // Sand on the move, low and fast, in long threads.
    vec2 r = vec2(q.x - uHaze.w * 9., q.y + 2. * sin(q.x * .02));
    float snake = noise2(r * vec2(.035, .6)) * noise2(r * vec2(.012, .19) + 31.) * 1.7;
    snake = smoothstep(.42, .95, snake) * uWind.x * (1. - smoothstep(180., 900., dist));
    // The tremor of the engines lifts a skin of dust.
    float skin = noise2(q * 1.1 + uHaze.w * 3.) * noise2(q * .37 - uHaze.w * 2.2);
    snake += smoothstep(.2, .5, skin) * uWind.y * (1. - smoothstep(60., 260., length(vWorld.xz)));

    float sunny = sunlit(vWorld);
    float face = dot(n, uSun), eye = max(dot(n, view), 0.);
    // Rough ground stays bright at a grazing angle, looking away from the sun.
    float flat_ = max(face, 0.) * (1. + .55 * (1. - eye) * max(-dot(view, uSun) * -1., 0.));
    float open = openTo(vWorld, vec3(0., 1., 0.));
    vec3 col = albedo * (skylight(n) * open + (uLight * flat_ * sunny + lamplight(vWorld, n) * open) * .3183);
    // Looking into the light, every grain on the near side of a crest shines.
    float into = max(dot(-view, uSun), 0.);
    float sheen = pow(clamp(1. - eye, 0., 1.), 4.) * into * into * into;
    col += uLight * vec3(1., .82, .6) * sheen * .16 * sunny * smoothstep(-.02, .06, face);
    // Mica.
    if (grain < .02) {
      vec2 cell = floor(q * 160.);
      vec4 g = textureLod(uNoise, (cell + .5) / 256., 0.);
      vec3 facet = normalize(vec3(g.x - .5, .75, g.y - .5));
      float spark = pow(max(dot(facet, normalize(view + uSun)), 0.), 420.) * step(.55, g.z);
      col += uLight * spark * 5. * sunny * (1. - smoothstep(.006, .02, grain));
    }
    col = mix(col, vec3(.66, .5, .34) * (skylight(vec3(0., 1., 0.)) + uLight * .25 * sunny * (.3 + into)) * .9, clamp(snake, 0., .75));
    gl_FragColor = vec4(col, 1.);
  }`;

export function createDunes(renderer, air) {
  const passes = createPasses(renderer);
  const linear = renderer.extensions.has("OES_texture_float_linear");
  const height = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    format: THREE.RedFormat, type: THREE.FloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: linear ? THREE.LinearFilter : THREE.NearestFilter, magFilter: linear ? THREE.LinearFilter : THREE.NearestFilter,
  });
  const slopes = new THREE.WebGLRenderTarget(SIZE, SIZE, {
    type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8,
  });
  const lay = passes.make({}, `varying vec2 st;\n${FIELD}\nvoid main() { gl_FragColor = vec4(field(st), 0., 0., 1.); }`);
  const survey = passes.make({ map: { value: height.texture } }, /* glsl */`
    varying vec2 st;
    uniform highp sampler2D map;
    float h(vec2 u) { return textureLod(map, u, 0.).r; }
    void main() {
      const float t = 1. / ${SIZE.toFixed(1)};
      float here = h(st);
      vec2 slope = vec2(h(st + vec2(t, 0.)) - h(st - vec2(t, 0.)), h(st + vec2(0., t)) - h(st - vec2(0., t))) / ${(2 * TEXEL).toFixed(4)};
      vec2 to = vec2(${Math.cos(SUN_AZIMUTH).toFixed(6)}, ${(-Math.sin(SUN_AZIMUTH)).toFixed(6)}) / ${TILE.toFixed(1)};
      float skyline = -.2, far = 5.;
      for (int i = 0; i < 90; i++) {
        skyline = max(skyline, (h(st + to * far) - here) / far);
        far *= 1.058;
      }
      gl_FragColor = vec4(slope, skyline, here);
    }`);
  let heights = null;
  const cubic = (f) => [(1 - f) ** 3 / 6, (4 - 6 * f * f + 3 * f ** 3) / 6, (1 + 3 * f + 3 * f * f - 3 * f ** 3) / 6, f ** 3 / 6];

  function bake() {
    passes.draw(lay, height);
    passes.draw(survey, slopes);
    heights ??= new Float32Array(SIZE * SIZE);
    renderer.readRenderTargetPixels(height, 0, 0, SIZE, SIZE, heights);
    air.uHeight.value = height.texture;
    air.uDunes.value = slopes.texture;
    renderer.setRenderTarget(null);
  }

  /** Height of the sand at a place on the field itself, smoothed as the near ground is drawn. */
  function heightAt(x, z) {
    const u = x / TEXEL - 0.5, w = z / TEXEL - 0.5;
    const i = Math.floor(u), j = Math.floor(w);
    const wx = cubic(u - i), wz = cubic(w - j);
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const row = (((j + k - 1) % SIZE) + SIZE) % SIZE * SIZE;
      for (let m = 0; m < 4; m++) sum += wx[m] * wz[k] * heights[row + ((((i + m - 1) % SIZE) + SIZE) % SIZE)];
    }
    return sum * swell(x, z);
  }

  // The ground is squares of 32 by 32 quads. Each level round the camera is
  // twice as coarse as the last, and stays put on the field as we pass over.
  const square = new THREE.InstancedBufferGeometry();
  const points = [], index = [];
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) points.push(i, 0, j);
  for (let j = 0; j < GRID; j++) {
    for (let i = 0; i < GRID; i++) {
      const a = j * (GRID + 1) + i;
      index.push(a, a + GRID + 1, a + 1, a + 1, a + GRID + 1, a + GRID + 2);
    }
  }
  square.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  square.setIndex(index);
  const MOST = 700;
  const block = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const middle = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 2), 2).setUsage(THREE.DynamicDrawUsage);
  square.setAttribute("block", block);
  square.setAttribute("middle", middle);
  const uWind = { value: new THREE.Vector2() };
  const mesh = new THREE.Mesh(square, new THREE.ShaderMaterial({ uniforms: { ...air, uWind }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
  mesh.frustumCulled = false;
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), box = new THREE.Box3();

  return {
    mesh, bake, heightAt, slopes: slopes.texture,
    /** `at`: what to add to x and z to stand on the field. */
    update(camera, at, wind, tremor) {
      uWind.value.set(wind, tremor);
      frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const { x, y, z } = camera.position;
      const first = Math.max(0, Math.floor(Math.log2(Math.max(1, (y - heightAt(x + at.x, z + at.y)) / 30))));
      let count = 0, inner = null;
      for (let level = first; level < 10; level++) {
        const s = 0.25 * 2 ** level, snap = 2 * s, half = REACH * s;
        const cx = Math.round((x + at.x) / snap) * snap - at.x, cz = Math.round((z + at.y) / snap) * snap - at.y;
        for (let j = -4; j < 4; j++) {
          for (let i = -4; i < 4; i++) {
            const bx = cx + i * GRID * s, bz = cz + j * GRID * s, side = GRID * s;
            // Skip what the finer level inside already covers.
            if (inner && bx >= inner[0] && bz >= inner[1] && bx + side <= inner[2] && bz + side <= inner[3]) continue;
            box.min.set(bx, -10, bz);
            box.max.set(bx + side, 200, bz + side);
            if (count >= MOST || !frustum.intersectsBox(box)) continue;
            block.setXYZW(count, bx, bz, s, level);
            middle.setXY(count, cx, cz);
            count++;
          }
        }
        inner = [cx - half, cz - half, cx + half, cz + half];
      }
      square.instanceCount = count;
      block.needsUpdate = middle.needsUpdate = true;
    },
    dispose() {
      passes.dispose();
      height.dispose();
      slopes.dispose();
      square.dispose();
      mesh.material.dispose();
    },
  };
}
