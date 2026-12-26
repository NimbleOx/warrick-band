import * as THREE from "three";
import { COLUMNS, PLATE, ROOF, SLAB, STEP, STONES, WALL, dice, mason, polar, tau, v3 } from "./hall.js";
import { light, roof } from "./glsl.js";

const f = (x) => x.toFixed(3);

// Sandstone, for the building and the monoliths alike. The rock is drawn
// from one tile of noise: bedding in bands, blotches, a grain that catches
// the light, courses of blocks, and windblown sand lying on whatever faces
// up. Carved panels take signs from the script sheet; on a monolith they
// are inlaid and light up with its notes.
const stoneVertex = /* glsl */`
  attribute vec2 face;
  attribute vec4 data;
  uniform vec4 stones[${STONES}];
  uniform vec4 feet[${STONES}];
  uniform float clock;
  varying vec3 world, facing;
  varying vec2 panel;
  varying vec4 info;
  void main() {
    vec3 p = position, n = normal;
    if (data.z > -.5) {
      // A struck stone lifts off its base, shivers about its own axis and
      // leans a hair, and settles as the note dies.
      int id = int(data.z + .5);
      vec4 s = stones[id];
      vec4 foot = feet[id];
      float ring = s.z * exp(-s.w * 1.6);
      float a = ring * .028 * sin(clock * 37. + float(id) * 1.7);
      mat2 spin = mat2(cos(a), sin(a), -sin(a), cos(a));
      p.xz = foot.xz + spin * (p.xz - foot.xz);
      n.xz = spin * n.xz;
      p.y += s.x + ring * .02 * sin(clock * 53. + float(id));
    }
    world = p;
    facing = n;
    panel = face;
    info = data;
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
  }`;

const stoneFragment = /* glsl */`
  ${light}
  uniform sampler2D glyphs;
  uniform vec4 stones[${STONES}];
  uniform float faint[${STONES}];
  varying vec3 world, facing;
  varying vec2 panel;
  varying vec4 info;

  float glyph(vec2 cell, float seed, float lod) {
    vec2 id = floor(cell);
    float which = floor(fract(sin(dot(id, vec2(12.9898, 78.233)) + seed * 3.7) * 43758.5453) * 64.);
    vec2 uv = (vec2(mod(which, 8.), floor(which / 8.)) + vec2(fract(cell.x), 1. - fract(cell.y)) * .8 + .1) / 8.;
    return textureLod(glyphs, uv, lod).r;
  }

  void main() {
    vec3 n = normalize(facing);
    float owner = info.z;
    if (owner > -.5) {
      float grid = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837))));
      if (grid < faint[int(owner + .5)]) discard;
    }
    // Monoliths carry their rock with them as they rise.
    vec3 q = world;
    if (owner > -.5) q.y -= stones[int(owner + .5)].x;
    float coarse = texture(grain, q * .061).r;
    float fine = texture(grain, q * .43).g;
    float bedding = .65 * texture(grain, vec3(.13, q.y * .011 + coarse * .02, .71)).b + .35 * texture(grain, vec3(.4, q.y * .047 + coarse * .03, .2)).b;
    vec3 rock = mix(vec3(.6, .33, .16), vec3(.86, .58, .33), smoothstep(.3, .7, bedding));
    rock = mix(rock, vec3(.7, .4, .2), smoothstep(.55, .8, coarse) * .5);
    rock *= .78 + .44 * fine;
    if (owner > -.5) rock = mix(rock, vec3(.3, .2, .16), .6); // a darker, harder stone
    vec3 bump = texture(grain, q * .83).xyz + .5 * texture(grain, q * 2.9).xyz - .75;
    float upward = smoothstep(.7, .98, n.y);
    float wallness = 1. - smoothstep(.2, .5, abs(n.y));

    // Courses of blocks on the walls, slabs on the paving.
    float seam = 0.;
    if (owner < -.5) {
      float course = q.y / 1.22;
      float along = atan(q.x, q.z) * length(q.xz) / 2.6 + floor(course) * .5;
      vec2 brick = abs(fract(vec2(along, course)) - .5);
      float r = length(q.xz);
      vec2 slab = abs(fract(vec2(atan(q.x, q.z) * floor(r / 1.5 + 1.) * 2.2 + floor(r / 1.5) * .37, r / 1.5)) - .5);
      vec2 joint = mix(slab, brick, wallness);
      seam = smoothstep(.47, .497, max(joint.x, joint.y)) * (.5 + .5 * fine);
      rock *= 1. - .5 * seam;
    }
    n = normalize(n + bump * (.3 + .25 * seam));

    // Carving.
    float cut = 0., glow = 0.;
    if (info.y > .5) {
      float sharp = glyph(panel, owner + 2., 0.);
      float soft = clamp(fwidth(sharp) * 1.2, .03, .2);
      cut = smoothstep(.42 - soft, .42 + soft, sharp);
      vec2 edge = fract(panel);
      cut *= step(.04, min(edge.x, edge.y));
      rock *= 1. - (info.y > 1.5 ? .7 : .42) * cut;
      if (info.y > 1.5) glow = cut * (.55 + .9 * smoothstep(.45, .95, sharp)) + .3 * smoothstep(.02, .5, glyph(panel, owner + 2., 2.5));
    }

    // Sand and dust settle on anything that faces the sky.
    float drift = upward * smoothstep(.42, .7, texture(grain, q * .035 + .3).a + .12 * fine - .15 * (1. - info.x));
    rock = mix(rock, vec3(.84, .68, .47) * (.9 + .2 * fine), drift * .42);

    float sun = sunlight(world, facing);
    vec3 lightIn = sunColor * sun * max(0., dot(n, sunDir));
    lightIn += (ambient(world, n) + lamplight(world, n)) * info.x;
    vec3 color = rock * lightIn;
    // Outside, the film is held back as it is for the dunes: the desert
    // stays bright through the gaps without burning out.
    color *= mix(1., .5, smoothstep(${f(WALL + 0.6)}, ${f(WALL + 2.4)}, length(world.xz)));

    if (glow > 0.) {
      vec4 s = stones[int(owner + .5)];
      vec3 tint = lampColors[int(owner + .5)];
      // Each note sends a pulse of light up the inlay from the foot.
      float pulse = s.z * exp(-pow((info.w - s.w * 2.6) * 3.2, 2.)) * 6.;
      float level = .035 + 1.5 * s.y + 3.2 * s.z * exp(-s.w * 5.) + pulse;
      // The inlay burns towards white at its core when it is struck.
      color += mix(tint, vec3(1.), .35 * smoothstep(1.5, 6., level * glow)) * glow * level;
    }
    gl_FragColor = vec4(haze(color, world), 1.);
  }`;

// For the shadow map: the same moving vertices, nothing else.
const depthFragment = /* glsl */`void main() { gl_FragColor = vec4(1.); }`;

export function stoneMaterials(world, glyphs) {
  const uniforms = { ...world, glyphs: { value: glyphs } };
  return {
    color: new THREE.ShaderMaterial({ uniforms, vertexShader: stoneVertex, fragmentShader: stoneFragment }),
    depth: new THREE.ShaderMaterial({ uniforms, vertexShader: stoneVertex, fragmentShader: depthFragment, side: THREE.DoubleSide }),
  };
}

// Rolling dunes: long crescents across the wind with smaller ones riding
// them, flat where the hall stands.
export function duneHeight(x, z) {
  const r = Math.hypot(x, z);
  const u = x * 0.8 + z * 0.6, w = z * 0.8 - x * 0.6;
  const bend = Math.sin(w * 0.013) * 22 + Math.sin(w * 0.031 + 1.7) * 9;
  const ridge = (t) => { const s = t - Math.floor(t); return s < 0.72 ? s / 0.72 : (1 - s) / 0.28; };
  let h = 13 * ridge((u + bend) / 96) ** 1.6 + 4.2 * ridge((u * 0.9 - w * 0.3 + bend * 0.4) / 37 + 0.3) ** 1.4;
  h += 0.9 * Math.sin(u * 0.19 + Math.sin(w * 0.07) * 2);
  const near = Math.min(1, Math.max(0, (r - WALL - 3) / 46));
  return STEP - 0.25 + h * near * near * (3 - 2 * near) + 0.02 * Math.max(0, r - WALL);
}

const skyChunk = /* glsl */`
  vec3 skyAt(vec3 d, vec3 sunDir, vec3 sunColor, vec3 skyColor, vec3 hazeColor) {
    float up = max(0., d.y);
    vec3 sky = mix(hazeColor * .78, skyColor * vec3(.45, .85, 1.7), pow(up, .38));
    float toSun = max(0., dot(d, sunDir));
    sky += sunColor * (.03 * pow(toSun, 6.) + .3 * pow(toSun, 90.) + 12. * smoothstep(.9993, .9998, toSun));
    return sky;
  }
  // High cirrus, combed by the wind, thinning towards the zenith.
  vec3 cirrus(vec3 sky, vec3 d, highp sampler3D grain, vec3 sunColor, float clock) {
    if (d.y < .02) return sky;
    vec2 p = d.xz / (d.y + .25);
    float streak = texture(grain, vec3(p.x * .05 + clock * .0004, p.y * .22, .37)).r;
    float body = texture(grain, vec3(p * .035 + vec2(clock * .0003, 0.), .61)).g;
    float cloud = smoothstep(.52, .8, .6 * streak + .55 * body) * smoothstep(.02, .2, d.y) * (1. - .5 * d.y);
    return mix(sky, sunColor * .2 + sky * .45, cloud * .55);
  }`;

export function createTemple(world, glyphs, materials) {
  const rng = dice(90210);
  const m = mason();
  const up = v3(0, 1, 0);

  // Darker where walls meet the floor and under the roof.
  m.style.shade = (p, n) => {
    if (Math.abs(n.y) > 0.6) return n.y < 0 ? 0.6 : 1;
    const foot = Math.min(1, 0.5 + (p.y - STEP) / 1.6);
    const head = Math.min(1, 0.55 + (ROOF - p.y) / 5);
    return Math.max(0.35, foot * head);
  };

  // The kerb round the plate, the step the monoliths stand on and the
  // paving out past the piers. (Profiles run with the solid on their left.)
  m.lathe(v3(), [
    [WALL + 3.4, -1.5], [WALL + 3.4, STEP], [PLATE + 0.34, STEP], [PLATE + 0.34, 0.13],
    [PLATE + 0.02, 0.13], [PLATE + 0.02, -0.05],
  ], 120);

  // Sixteen fluted columns carry a ring beam under the roof.
  const shaft = ROOF - 1.3;
  for (let k = 0; k < 16; k++) {
    const at = polar((tau * (k + 0.5)) / 16, COLUMNS, STEP);
    m.block(at, v3(2.7, 0.5, 2.7), (tau * (k + 0.5)) / 16);
    const lean = 0.9 + 0.06 * rng();
    m.lathe(at, [
      [1.22, 0.5], [1.26, 0.72], [1.1, 0.9], [1.14, 1.08], [0.98 * lean, 1.25],
      [0.97 * lean, 3.2], [0.93 * lean, 6.5], [0.86 * lean, 10], [0.8 * lean, shaft - 2.1],
      [0.84, shaft - 1.95], [0.84, shaft - 1.75], [0.95, shaft - 1.5], [1.28, shaft - 0.75], [1.42, shaft - 0.55],
    ], 64, { smooth: true }, (a, y) => (y > 1.2 && y < shaft - 2 ? 1 - 0.05 * Math.abs(Math.cos(a * 8)) ** 0.6 : 1));
    // A carved collar at eye level.
    m.lathe(at, [[1.03 * lean, 2.2], [1.03 * lean, 3.3]], 24, { kind: 1, rows: 2, panel: (j) => [j / 2, (j + 1) / 2] });
    m.block(v3(at.x, STEP + shaft - 0.55, at.z), v3(2.9, 0.55, 2.9), (tau * (k + 0.5)) / 16);
  }
  const beam = STEP + shaft;
  m.lathe(v3(), [[COLUMNS + 1.3, beam], [COLUMNS + 1.3, ROOF], [COLUMNS - 1.3, ROOF]], 96);
  m.lathe(v3(), [[COLUMNS - 1.3, ROOF], [COLUMNS - 1.3, beam]], 96,
    { kind: 1, rows: 2, panel: (j) => [j * 1.4, (j + 1) * 1.4] });
  m.lathe(v3(), [[COLUMNS - 1.3, beam], [COLUMNS + 1.3, beam]], 96);

  // Fourteen battered piers and a lintel ring close the hall; the gaps
  // between them look out on the desert.
  const tall = 12.2;
  for (let k = 0; k < 14; k++) {
    const a = (tau * (k + 0.5)) / 14;
    const height = tall - STEP;
    const base = polar(a, WALL, STEP);
    const ring = (y, grow) => [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([sx, sz]) =>
      v3(sx * 1.95 * grow, y, sz * 1.35 * grow).applyAxisAngle(up, a).add(base));
    const top = 0.88;
    m.loft([ring(0, 1.06), ring(1.1, 1.04), ring(height, top)], { caps: "top" });
    // One column of signs down the face that looks into the hall.
    const sign = (x, y) => v3(x, y, -1.35 * (1.04 + (top - 1.04) * ((y - 1.1) / (height - 1.1))) - 0.012).applyAxisAngle(up, a).add(base);
    m.style.kind = 1;
    m.quad(sign(0.55, 2.2), sign(-0.55, 2.2), sign(-0.55, 9.9), sign(0.55, 9.9), [k * 3, 0, k * 3 + 1, 7]);
    m.style.kind = 0;
  }
  const lintel = tall;
  m.lathe(v3(), [
    [WALL - 1.5, lintel], [WALL + 1.6, lintel], [WALL + 1.75, ROOF + SLAB + 0.5], [WALL - 1.5, ROOF + SLAB + 0.5],
  ], 112);
  m.lathe(v3(), [[WALL - 1.5, ROOF + SLAB + 0.5], [WALL - 1.5, lintel]], 112);
  m.lathe(v3(), [[WALL - 1.52, lintel + 1.9], [WALL - 1.52, lintel + 0.5]], 112,
    { kind: 1, rows: 2, panel: (j) => [j * 1.5, (j + 1) * 1.5] });

  // What has come down over the centuries lies where it fell.
  m.style.shade = (p) => Math.min(1, 0.55 + (p.y - STEP) / 0.9);
  for (let i = 0; i < 46; i++) {
    const a = rng() * tau, inside = rng() < 0.6;
    const r = inside ? COLUMNS + 1.9 + rng() * 2.6 : WALL + 2.5 + rng() * 9;
    const size = 0.25 + 1.1 * rng() ** 2;
    const at = polar(a, r, inside ? STEP - 0.06 : duneHeight(Math.sin(a) * r, Math.cos(a) * r) - 0.1);
    if (i % 7 === 3) {
      // A drum of a column on its side.
      const axis = v3(Math.cos(a * 3), 0, Math.sin(a * 3));
      const side = v3().crossVectors(axis, up);
      m.loft([-0.6, 0.6].map((t) => Array.from({ length: 14 }, (_, j) => {
        const b = (tau * j) / 14;
        return at.clone().addScaledVector(axis, t).addScaledVector(side, Math.sin(b) * 0.92)
          .addScaledVector(up, 0.86 + Math.cos(b) * 0.92);
      })), { caps: "both" });
    } else m.block(at, v3(size * (0.8 + rng()), size * (0.4 + 0.7 * rng()), size * (0.7 + rng())), rng() * tau);
  }
  // Stumps of an avenue that once led here, out among the dunes.
  m.style.shade = null;
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1, z = 36 + 13 * (i >> 1) + 5 * rng();
    const x = side * (9 + 2 * rng());
    const high = 3 + 10 * rng() ** 1.5;
    m.lathe(v3(x, duneHeight(x, z) - 0.6, z), [[1.5, 0], [1.4, 0.9], [1.15, 1], [1.02, high], [0.7 + 0.5 * rng(), high + 0.5 * rng()]],
      14, { smooth: true, caps: "top" });
  }

  const building = new THREE.Mesh(m.geometry(), materials.color);
  const buildingShadow = new THREE.Mesh(building.geometry, materials.depth);

  // The roof, from below. Where the view passes through a slot it is cut
  // away; where it enters a slot but hits the far side of the cut, the
  // thickness of the slab shows, lit if it faces the sun.
  const roofUniforms = { ...world };
  const lid = new THREE.CircleGeometry(WALL + 1.2, 96).rotateX(Math.PI / 2).translate(0, ROOF, 0);
  const roofMaterial = new THREE.ShaderMaterial({
    uniforms: roofUniforms,
    vertexShader: /* glsl */`
      varying vec3 world;
      void main() {
        world = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${light}
      ${roof}
      varying vec3 world;
      void main() {
        vec3 ray = normalize(world - cameraPosition);
        vec2 top = world.xz + ray.xz * (${f(SLAB)} / max(ray.y, .08));
        float under = gap(world.xz), over = gap(top);
        if (under > 0. && over > 0.) discard;
        vec3 p = world, n = vec3(0., -1., 0.);
        float cutFace = 0.;
        if (under > 0.) {
          float t = under / (under - over);
          vec2 hit = mix(world.xz, top, t);
          vec2 e = vec2(.06, 0.);
          vec2 slope = vec2(gap(hit + e) - gap(hit - e), gap(hit + e.yx) - gap(hit - e.yx));
          n = normalize(vec3(slope.x, 0., slope.y));
          p = vec3(hit.x, ${f(ROOF)} + ${f(SLAB)} * t, hit.y);
          cutFace = 1.;
        }
        float coarse = texture(grain, p * .061).r, fine = texture(grain, p * .43).g;
        vec3 rock = mix(vec3(.55, .31, .16), vec3(.8, .54, .31), coarse) * (.78 + .44 * fine);
        float occlusion = 1.;
        if (cutFace < .5) {
          // Coffers between ribs, and the seams of the wedges.
          float r = length(p.xz), a = atan(p.x, p.z) - turn;
          float rib = smoothstep(.36, .5, abs(fract(a * 24. / 6.2832) - .5)) + smoothstep(.38, .5, abs(fract(r / 2.3) - .5));
          occlusion = .5 + .5 * clamp(rib, 0., 1.);
          occlusion *= .55 + .45 * smoothstep(0., 1.2, -under);
          n = normalize(n + (texture(grain, p * .83).xyz - .5) * .3);
        }
        float sun = cutFace * step(0., dot(n, sunDir)) * max(0., dot(n, sunDir));
        vec3 color = rock * (sunColor * sun + (ambient(p, n) + lamplight(p, n)) * occlusion);
        gl_FragColor = vec4(haze(color, p), 1.);
      }`,
  });
  const ceiling = new THREE.Mesh(lid, roofMaterial);
  const roofDepth = new THREE.ShaderMaterial({
    uniforms: { slots: world.slots, turn: world.turn, open: world.open, sunDir: world.sunDir },
    side: THREE.DoubleSide,
    vertexShader: roofMaterial.vertexShader,
    fragmentShader: /* glsl */`
      uniform float open;
      uniform vec3 sunDir;
      ${roof}
      varying vec3 world;
      void main() {
        vec2 top = world.xz + sunDir.xz * (${f(SLAB)} / max(sunDir.y, .1));
        if (gap(world.xz) > 0. && gap(top) > 0.) discard;
        gl_FragColor = vec4(1.);
      }`,
  });
  const ceilingShadow = new THREE.Mesh(lid, roofDepth);

  // The desert: a dish of dunes to the horizon under a hard sky.
  const dunes = new THREE.BufferGeometry();
  {
    const position = [], index = [];
    const rings = 70, spokes = 180;
    for (let i = 0; i <= rings; i++) {
      const r = WALL + 2.6 + 700 * (i / rings) ** 2.6;
      for (let j = 0; j < spokes; j++) {
        const a = (tau * j) / spokes;
        const x = Math.sin(a) * r, z = Math.cos(a) * r;
        position.push(x, duneHeight(x, z), z);
        if (i) {
          const p = (i - 1) * spokes, q = i * spokes, k = (j + 1) % spokes;
          index.push(p + j, p + k, q + k, p + j, q + k, q + j);
        }
      }
    }
    dunes.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    dunes.setIndex(index);
    dunes.computeVertexNormals();
  }
  const desert = new THREE.Mesh(dunes, new THREE.ShaderMaterial({
    uniforms: world,
    vertexShader: /* glsl */`
      varying vec3 world, facing;
      void main() {
        world = position;
        facing = normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${light}
      ${skyChunk}
      varying vec3 world, facing;
      void main() {
        vec3 n = normalize(facing);
        // Wind ripples across the slopes, finer than the mesh.
        float d = distance(cameraPosition, world);
        vec2 across = vec2(.8, .6);
        float wave = sin(dot(world.xz, across) * 5.5 + 3. * texture(grain, world * .02).r) * exp(-d * .012);
        n = normalize(n + vec3(across.x, 0., across.y) * wave * .16 + (texture(grain, world * .3).xyz - .5) * .08);
        vec3 sand = vec3(.9, .52, .24) * (.85 + .3 * texture(grain, world * .05).g);
        float lit = max(0., dot(n, sunDir));
        vec3 color = sand * (sunColor * lit + skyColor * (.35 + .25 * n.y) + sunColor * .06) * .24 * (.55 + .45 * dawn);
        vec3 far = skyAt(normalize(vec3(world.x - cameraPosition.x, 6., world.z - cameraPosition.z)), sunDir, sunColor, skyColor, hazeColor) * (.55 + .45 * dawn);
        gl_FragColor = vec4(mix(color, far, 1. - exp(-d * .0022)), 1.);
      }`,
  }));
  const sky = new THREE.Mesh(new THREE.SphereGeometry(850, 32, 16), new THREE.ShaderMaterial({
    uniforms: world,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */`
      varying vec3 away;
      void main() {
        away = position;
        gl_Position = (projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.)).xyww;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 sunDir, sunColor, skyColor, hazeColor;
      uniform highp sampler3D grain;
      uniform float dawn, clock;
      ${skyChunk}
      varying vec3 away;
      void main() {
        vec3 d = normalize(away);
        vec3 sky = cirrus(skyAt(d, sunDir, sunColor, skyColor, hazeColor), d, grain, sunColor, clock);
        gl_FragColor = vec4(sky * (.55 + .45 * dawn), 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -1;

  return {
    objects: [sky, desert, building, ceiling],
    shadows: [buildingShadow, ceilingShadow],
    ceiling,
  };
}
