// Paper lanterns as solid things. From across the river a lantern is a
// painted card (lanterns.js, lamps.js); once it is more than a few dozen
// pixels tall it becomes one of these: ribbed paper over bamboo, a frame, a
// tassel and a flame you can see through the open foot. The CPU works out
// which are close enough each frame, from the same flight path the cards use.
import * as THREE from "three";
import { lanternAt } from "./flight.js";
import { COMMON } from "./gl.js";
import { mould } from "./mould.js";
import { SEEN } from "./props.js";

const SKIN = 0, FRAME = 1, FLAME = 2;
const TAU = Math.PI * 2;

// One lantern of each shape, in the cards' own units (see `paper` in gl.js).
export function lantern(shape, detail = 0) {
  const m = mould();
  // Paper pulled over `n` hoops: it bows out between them.
  const ribbed = (radius, y0, y1, n, sides = 20, wide = 1) => {
    m.ink(SKIN);
    const rows = n * (detail ? 2 : 4);
    if (detail) sides = 10;
    m.sheet(sides, rows, (u, v) => {
      const y = y0 + (y1 - y0) * v;
      const between = Math.sin(((v * n) % 1) * Math.PI);
      const r = radius(v) * (0.955 + 0.045 * between);
      return [Math.cos(u * TAU) * r * wide, y, Math.sin(u * TAU) * r];
    }, { round: true, open: (u, v) => 0.55 + 0.45 * Math.min(1, Math.sin(((v * n) % 1) * Math.PI) * 2.2) });
  };
  const ring = (r, y0, y1, sides = 16) => detail ? m.ink(FRAME, 0.4).lathe([[r, y0], [r, y1], [r * 0.8, y1]], 8) : m.ink(FRAME, 0.4).lathe([[r * 0.8, y0], [r, y0], [r, y0], [r, y1], [r, y1], [r * 0.8, y1]], sides);
  const tassel = (y) => {
    if (detail) return void m.ink(FRAME, 0.9).lathe([[0, y - 0.3], [0.035, y - 0.26], [0.02, y]], 3);
    m.ink(FRAME, 0.9).lathe([[0, y - 0.09], [0.028, y - 0.07], [0.03, y - 0.04], [0.012, y], [0, y]], 7);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      m.tube([[0, y - 0.07, 0], [Math.cos(a) * 0.03, y - 0.17, Math.sin(a) * 0.03], [Math.cos(a) * 0.04, y - 0.32, Math.sin(a) * 0.04]], 0.007, 3);
    }
  };
  // Flat paper panels between bamboo edges.
  const facets = (rows, sides, turn = 0) => {
    const at = ([r, y], i) => [Math.cos(turn + (i / sides) * TAU) * r, y, Math.sin(turn + (i / sides) * TAU) * r];
    for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < sides; i++) {
      const [a, b, c, d] = [at(rows[k], i), at(rows[k], i + 1), at(rows[k + 1], i + 1), at(rows[k + 1], i)];
      // Split each panel so the light can fall away across it.
      m.ink(SKIN).sheet(detail ? 2 : 4, detail ? 3 : 4, (u, v) => [0, 1, 2].map((q) => (a[q] * (1 - u) + b[q] * u) * (1 - v) + (d[q] * (1 - u) + c[q] * u) * v),
        { open: (u, v) => 0.62 + 0.38 * Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 7) });
      m.ink(FRAME, 0.3).tube([a, d], 0.014, 3);
      if (detail) continue;
      if (rows[k][0] > 0.02) m.tube([a, b], 0.014, 4);
      if (k === rows.length - 2 && rows[k + 1][0] > 0.02) m.tube([d, c], 0.014, 4);
    }
  };
  const flame = (y, size = 1) => detail ? m.ink(FLAME).lathe([[0, y], [0.045 * size, y + 0.06], [0, y + 0.2]], 4) : m.ink(FLAME).lathe([[0, 0], [0.035, 0.02], [0.05, 0.06], [0.036, 0.13], [0.012, 0.2], [0, 0.23]].map(([r, h]) => [r * size, h * size]), 8, { y });

  if (shape === 0) {
    // A sky lantern: a paper balloon, wider at the crown, open at the foot.
    const R = (v) => [0.27, 0.3, 0.325, 0.345, 0.362, 0.374, 0.378, 0.365, 0.32, 0.225, 0.02];
    const rows = R();
    m.ink(SKIN);
    m.sheet(detail ? 12 : 24, detail ? 10 : 20, (u, v) => {
      const p = v * 10, i = Math.min(9, Math.floor(p)), t = p - i;
      const r = rows[i] + (rows[i + 1] - rows[i]) * t;
      const a = u * TAU;
      // Four soft corners, and creases running up from the hoop.
      const square = 1 + 0.055 * Math.cos(a * 4) * (1 - v * 0.6) + 0.012 * Math.cos(a * 12 + 1) * (1 - v);
      return [Math.cos(a) * r * square, -0.56 + (v < 0.8 ? v * 1.2 : 0.96 + 0.16 * Math.sin((v - 0.8) / 0.2 * 1.57)), Math.sin(a) * r * square];
    }, { round: true, open: (u, v) => 0.82 + 0.18 * Math.cos(u * TAU * 12 + 1) * (1 - v) });
    ring(0.285, -0.58, -0.55, 20);
    m.ink(FRAME, 0.4).tube([[-0.27, -0.565, 0], [0.27, -0.565, 0]], 0.008, 4).tube([[0, -0.565, -0.27], [0, -0.565, 0.27]], 0.008, 4);
    flame(-0.55, 1.3);
  } else if (shape === 1) {
    ribbed((v) => 0.15 + 0.32 * Math.sin(Math.PI * (0.09 + 0.82 * v)), -0.44, 0.44, 11);
    ring(0.2, 0.43, 0.53); ring(0.2, -0.53, -0.43);
    tassel(-0.53); flame(-0.38);
  } else if (shape === 2) {
    ribbed((v) => 0.4 + 0.2 * Math.sin(Math.PI * v) ** 0.6, -0.37, 0.37, 9, 24);
    ring(0.42, 0.36, 0.43, 22); ring(0.42, -0.43, -0.36, 22);
    tassel(-0.42); flame(-0.33, 1.2);
  } else if (shape === 3) {
    facets([[0.13, -0.56], [0.42, -0.28], [0.42, 0.28], [0.13, 0.56]], 6);
    ring(0.15, 0.55, 0.61, 6); tassel(-0.55); flame(-0.42);
  } else if (shape === 4) {
    ribbed((v) => (v < 0.45 ? 0.46 * Math.sin(0.35 + (v / 0.45) * 1.22) : 0.46 - 0.3 * ((v - 0.45) / 0.55) ** 1.1), -0.54, 0.6, 12);
    ring(0.17, 0.59, 0.66); ring(0.18, -0.58, -0.53); tassel(-0.57); flame(-0.46);
  } else if (shape === 5) {
    facets([[0.04, -0.6], [0.5, 0], [0.04, 0.6]], 6);
    tassel(-0.59); flame(-0.34);
  } else if (shape === 6) {
    ribbed((v) => 0.13 + 0.09 * Math.min(1, Math.sin(Math.PI * v) * 3), -0.56, 0.56, 14, 16);
    ring(0.14, 0.55, 0.62, 12); ring(0.14, -0.62, -0.55, 12); tassel(-0.61); flame(-0.5, 0.9);
  } else if (shape === 7) {
    facets([[0.55, -0.4], [0.55, 0.4]], 4, Math.PI / 4);
    m.ink(SKIN).quad([-0.38, 0.4, -0.38], [0.38, 0.4, -0.38], [0.38, 0.4, 0.38], [-0.38, 0.4, 0.38]);
    tassel(-0.36); flame(-0.38);
  } else if (shape === 8) {
    ribbed((v) => 0.2 + 0.24 * (1 - v) ** 1.5 + 0.1 * Math.sin(Math.PI * Math.min(1, v * 1.02)) , -0.46, 0.46, 9, 20);
    ring(0.21, 0.45, 0.52); ring(0.45, -0.48, -0.45, 22); flame(-0.42);
  } else {
    // A lotus on the water: two rings of petals round a candle.
    for (const [n, tilt, size, turn] of [[9, 0.35, 0.52, 0], [8, 0.95, 0.42, 0.35]]) {
      for (let i = 0; i < n; i++) {
        const a = turn + (i / n) * TAU;
        m.ink(SKIN).sheet(4, 5, (u, v) => {
          const wide = 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.88)) ** 0.7 * (u * 2 - 1);
          const lift = tilt * (0.3 + 0.7 * v), out = 0.09 + Math.cos(lift) * size * v;
          const cup = Math.abs(u * 2 - 1) ** 2 * 0.05;
          return [Math.cos(a) * out - Math.sin(a) * wide, -0.28 + Math.sin(lift) * size * v + cup, Math.sin(a) * out + Math.cos(a) * wide];
        }, { open: (u, v) => 0.7 + 0.3 * v });
      }
    }
    m.ink(FRAME, 0.7).lathe([[0, -0.3], [0.17, -0.29], [0.13, -0.24], [0, -0.23]], 10);
    flame(-0.22, 1.1);
  }
  return m;
}

const MOST = [90, 420]; // of each shape, close up and in the middle distance
const CLOSE = 105; // pixels across for the full model
const STAND = 25; // pixels across at which a card gives way to the real thing

export function createPapers(shared) {
  const material = new THREE.ShaderMaterial({
    uniforms: shared,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${COMMON}
      attribute vec4 paint;
      attribute vec4 place; // xyz and size
      attribute vec4 tone; // rgb and heat
      attribute vec4 pose; // lean x, lean z, turn, seed
      varying vec3 world, norm, inside;
      varying vec4 hue;
      varying float part, open, pixels, seed;
      void main() {
        vec3 p = position, n = normal;
        float c = cos(pose.z), s = sin(pose.z);
        p.xz = mat2(c, s, -s, c) * p.xz;
        n.xz = mat2(c, s, -s, c) * n.xz;
        // Whichever way a sheet was laid, its normal looks out of the lantern.
        if (paint.x < .002 && dot(n, p) < 0.) n = -n;
        // Tassels and foot trail behind the swing.
        p.xz += pose.xy * p.y;
        inside = position;
        part = paint.x * 255.;
        if (part > 1.5) p.y += .012 * sin(clock * 23. + pose.w * 90.) * (1. - still) * (position.y + .5);
        open = paint.w;
        seed = pose.w;
        world = place.xyz + p * place.w;
        norm = n;
        hue = tone;
        vec4 view = viewMatrix * vec4(world, 1.);
        vec4 middle = viewMatrix * vec4(place.xyz, 1.);
        pixels = place.w * projectionMatrix[1][1] * frame.y / max(-middle.z, .1);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      varying vec3 world, norm, inside;
      varying vec4 hue;
      varying float part, open, pixels, seed;
      void main() {
        if (pixels < papers) discard;
        vec3 ray = world - cameraPosition;
        float dist = length(ray);
        vec3 view = -ray / dist;
        // Dissolve instead of blocking the lens.
        float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        if (smoothstep(1.6, 4.5, dist) < grain) discard;
        vec3 n = normalize(norm);
        bool lining = dot(n, view) < 0.;
        if (lining) n = -n;
        float heat = pow(min(hue.a, 1.7), .72) * 1.12;
        vec3 tinted = hue.rgb * mix(vec3(1., .7, .56), vec3(1.), smoothstep(.1, 1.1, hue.a));
        vec3 toFlame = inside - vec3(0., -.36, 0.);
        float near = 1. / (1. + dot(toFlame, toFlame) * 5.2);
        float face = abs(dot(n, view));
        vec3 color;
        vec3 warm = mix(tinted, vec3(1., .72, .38), .3);
        if (part < .5) {
          // Light soaks through the paper: whitest by the flame, deepest in
          // its own dye where the paper turns away and the path is longest.
          float fibre = .88 + .24 * noise(vec2(atan(inside.z, inside.x) * 9., inside.y * 34.) + seed * 40.);
          vec3 soaked = mix(tinted * mix(tinted, vec3(1.), .25), warm, clamp(near * 1.25 * face, 0., 1.));
          color = soaked * (.2 + 2.3 * near * near + .75 * near) * (.5 + .5 * face) * open * open * fibre * heat;
          color += vec3(1., .78, .5) * pow(near, 5.) * .7 * heat;
          // Looking up through the open foot, the whole inside is alight.
          color *= 1.6;
          if (lining) color += warm * vec3(1., .86, .6) * .9 * heat;
          color += hue.rgb * vec3(.016, .022, .04) * (.5 + .5 * n.y);
        } else if (part < 1.5) {
          color = vec3(.05, .028, .018) * (.3 + 1.6 * near * heat) + hue.rgb * .09 * near * heat;
          color += tinted * warm * .34 * heat * smoothstep(.55, 1., view.y * -1.);
        } else color = vec3(1., .62, .24) * (2.2 + 4.5 * smoothstep(-.3, -.55, inside.y)) * min(1., heat);
        // The rest of the festival, and the moon on the shoulder.
        color += hue.rgb * vec3(.5, .62, .95) * .05 * max(dot(n, moonDir), 0.);
        for (int i = 0; i < 4; i++) {
          vec3 d = flashAt[i].xyz - world;
          color += hue.rgb * flashHue[i] * flashAt[i].w * .05 / (1. + dot(d, d) * .0007);
        }
        gl_FragColor = vec4(mist(color, world), 1.);
      }`,
  });
  const group = new THREE.Group();
  const shapes = Array.from({ length: 20 }, (unused, i) => {
    const detail = i >= 10 ? 1 : 0;
    const geometry = lantern(i % 10, detail).geometry(new THREE.InstancedBufferGeometry());
    const data = new THREE.InstancedInterleavedBuffer(new Float32Array(MOST[detail] * 12), 12);
    data.setUsage(THREE.DynamicDrawUsage);
    ["place", "tone", "pose"].forEach((name, i) => geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(data, 4, i * 4)));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.layers.set(SEEN);
    group.add(mesh);
    return { mesh, geometry, data, count: 0 };
  });

  const found = [];
  let used = 0;
  function add(shape, size, pixels, x, y, z, color, heat, leanX, leanZ, turn, seed) {
    const f = found[used] ??= {};
    used++;
    f.shape = shape; f.size = size; f.pixels = pixels; f.x = x; f.y = y; f.z = z; f.color = color; f.heat = heat;
    f.leanX = leanX; f.leanZ = leanZ; f.turn = turn; f.seed = seed;
  }

  return {
    group,
    // Collect every lantern big enough on screen. `reach` turns metres and
    // distance into pixels: projection scale times the picture's height.
    choose({ eye, ahead, reach, now, span, released, lanterns, lamps }) {
      used = 0;
      const clock = shared.clock.value, still = shared.still.value, outro = shared.outro.value;
      const glow = shared.glow.value, bass = shared.bass.value;
      const look = (x, y, z, size) => {
        const front = (x - eye.x) * ahead.x + (y - eye.y) * ahead.y + (z - eye.z) * ahead.z;
        return front < 0.7 ? 0 : (size * reach) / front;
      };
      // The same path, sway and flicker as the card's vertex shader.
      for (let i = 0; i < released; i++) {
        const l = lanterns[i];
        const at = lanternAt(l, now, span, outro);
        const age = now - l.start;
        const live = (1 - still) * (0.35 + 0.65 * Math.exp(-age / 14));
        const swing = Math.sin(clock * (0.7 + 0.5 * l.seed) + l.seed * 60);
        const cross = Math.sin(clock * (0.55 + 0.4 * l.seed) + l.seed * 23);
        const x = at.x + 0.5 * swing * live, z = at.z + 0.5 * cross * live;
        const y = at.y + 0.22 * Math.sin(clock * 1.1 + l.seed * 91) * live;
        const open = Math.min(1, age / 0.5);
        const size = l.size * (0.35 + 0.65 * open * open * (3 - 2 * open)) * (1 - 0.3 * outro);
        const pixels = look(x, y, z, size);
        if (pixels > STAND) add(l.shape, size, pixels, x, y, z, l.color, at.glow * l.bright * 1.5, -0.16 * swing * live, -0.12 * cross * live, l.seed * 6.28 + clock * 0.12 * (l.seed - 0.5) * (1 - still), l.seed);
      }
      for (const list of lamps) for (const l of list) {
        if (l.kind === 3) continue;
        let { x, y } = l;
        let heat = l.level ?? 1;
        const shape = l.kind >= 4 ? l.kind - 4 : l.kind === 1 ? 9 : l.kind === 0 ? 0 : 1;
        if (l.kind === 1) {
          x = ((((x + clock * (0.45 + 0.3 * l.seed) * (1 - 0.8 * still) + 420) % 980) + 980) % 980) - 420;
          y += 0.05 * Math.sin(clock * 1.3 + l.seed * 40) * (1 - still);
          heat = 0.55 + 1.5 * bass;
        } else if (l.kind === 2) {
          x += 0.05 * Math.sin(clock * 0.9 + l.seed * 50) * (1 - still);
          heat = 0.8 + 0.5 * glow;
        } else if (l.kind === 0) heat = 0.95 + 0.45 * glow;
        const pixels = look(x, y, l.z, l.size);
        if (pixels > STAND) add(shape, l.size, pixels, x, y, l.z, l.color, heat * 1.3, l.kind === 2 ? 0.05 * Math.sin(clock * 0.9 + l.seed * 50) * (1 - still) : 0, 0, l.seed * 6.28, l.seed);
      }
      // When there are too many, only the largest: the shaders hide a card
      // exactly where a solid lantern takes over, so both read one number.
      const counts = new Array(20).fill(0);
      const nearest = found.slice(0, used).sort((a, b) => b.pixels - a.pixels);
      let limit = STAND;
      for (const f of nearest) {
        f.model = f.shape + (f.pixels > CLOSE && counts[f.shape] < MOST[0] ? 0 : 10);
        if (++counts[f.model] > MOST[f.model >= 10 ? 1 : 0]) {
          limit = f.pixels * 1.0001;
          break;
        }
      }
      shared.papers.value = limit;
      for (const s of shapes) s.count = 0;
      for (const f of nearest) {
        if (f.pixels < limit) break;
        const s = shapes[f.model];
        s.data.array.set([f.x, f.y, f.z, f.size, f.color[0], f.color[1], f.color[2], f.heat, f.leanX, f.leanZ, f.turn, f.seed], s.count++ * 12);
      }
      for (const s of shapes) {
        s.geometry.instanceCount = s.count;
        s.mesh.visible = s.count > 0;
        s.data.clearUpdateRanges();
        s.data.addUpdateRange(0, s.count * 12);
        if (s.count) s.data.needsUpdate = true;
      }
    },
    get count() { return shapes.reduce((sum, s) => sum + s.count, 0); },
  };
}
