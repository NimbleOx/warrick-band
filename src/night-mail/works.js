import * as THREE from "three";
import { AIR } from "./air.js";
import { box, plate, rod, section, turned, weld } from "./forge.js";
import { createLamps } from "./lamps.js";

// What the railway built: the station it leaves, the tunnels, the viaduct,
// and the poles and signals beside the line. All of it is placed from the
// route, so it stands where the song's sections put it.
const BORE = 4.2; // half-width of a tunnel, and the radius of its arch

const STONE = /* glsl */`
  // Coursed blocks on any face: along the wall and up it, or across a floor.
  vec3 blocks(vec3 p, vec3 n, vec2 size, out float joint) {
    vec2 uv = abs(n.y) > .6 ? p.xz : vec2(dot(p.xz, normalize(vec2(-n.z, n.x) + 1e-5)), p.y);
    float course = floor(uv.y / size.y);
    float x = uv.x / size.x + .5 * mod(course, 2.);
    vec2 cell = vec2(floor(x), course), in_ = vec2(fract(x), fract(uv.y / size.y));
    vec2 edge = min(in_, 1. - in_) * size;
    joint = smoothstep(.0, .018, min(edge.x, edge.y));
    vec4 h = texture2D(grain, (cell + .5) / 256.);
    return vec3(h.r, h.g, joint);
  }`;

function masonry(air, kind) {
  return new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, kind: { value: kind } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 world, norm;
      void main() {
        world = (modelMatrix * vec4(position, 1.)).xyz;
        norm = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${STONE}
      uniform float kind;
      varying vec3 world, norm;
      void main() {
        vec3 n = normalize(norm) * (gl_FrontFacing ? 1. : -1.);
        vec3 v = normalize(cameraPosition - world);
        float joint;
        vec4 stain = soft(vec2(world.x + world.z, world.y * .35) * .9);
        vec3 tint;
        float wet = .05, gloss = 30.;
        if (kind < .5) {
          // Ashlar, weathered and streaked below every ledge.
          vec3 b = blocks(world, n, vec2(1.1, .46), joint);
          tint = mix(vec3(.085, .08, .076), vec3(.19, .18, .165), b.x) * (.45 + .55 * joint) * (.55 + .7 * stain.r);
        } else if (kind < 1.5) {
          vec3 b = blocks(world, n, vec2(.46, .15), joint);
          tint = mix(vec3(.07, .03, .022), vec3(.14, .06, .04), b.x) * (.4 + .6 * joint) * (.5 + .7 * stain.g);
        } else if (kind < 2.5) {
          // Wet flagstones with a pale line near the platform's edge.
          vec3 b = blocks(world, n, vec2(.9, .6), joint);
          tint = mix(vec3(.035, .035, .038), vec3(.075, .074, .076), b.x) * (.45 + .55 * joint) * (.6 + .6 * stain.r);
          float u = world.x - trackX(-world.z);
          tint = mix(tint, vec3(.34, .33, .3), step(.6, n.y) * smoothstep(.07, .05, abs(u - 2.15)) * (.5 + .5 * b.y));
          wet = .55 * (.4 + .6 * stain.b);
          gloss = 120.;
        } else {
          // Painted iron and timber.
          tint = vec3(.028, .032, .03) * (.6 + .8 * stain.r);
          wet = .25;
          gloss = 60.;
        }
        vec3 col = tint * (allLight(world, n)) + (wetShine(world, n, v, gloss) + standLight(world, n, v, gloss, 1.) * .5) * wet;
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
}

// The lining travels with the camera and is clipped to the tunnel nearest it.
function createLiner(air) {
  const outline = [[BORE, -0.72], [0, -0.72], [-BORE, -0.72], [-BORE, 1.2], [-BORE, 3]];
  for (let i = 1; i < 16; i++) outline.push([-BORE * Math.cos((i / 16) * Math.PI), 3 + BORE * Math.sin((i / 16) * Math.PI)]);
  outline.push([BORE, 3], [BORE, 1.2], [BORE, -0.72]);
  let run = 0;
  const lengths = outline.map((p, i) => (run += i ? Math.hypot(p[0] - outline[i - 1][0], p[1] - outline[i - 1][1]) : 0));
  const position = [], index = [];
  const rows = 121, spacing = 4;
  for (let j = 0; j < rows; j++) outline.forEach(([u, y], i) => position.push(u, y, (j - (rows - 1) / 2) * spacing, lengths[i]));
  for (let j = 0; j < rows - 1; j++) {
    for (let i = 0; i < outline.length - 1; i++) {
      const a = j * outline.length + i;
      index.push(a, a + 1, a + outline.length, a + 1, a + outline.length + 1, a + outline.length);
    }
  }
  const geometry = new THREE.BufferGeometry();
  const packed = new THREE.InterleavedBuffer(new Float32Array(position), 4);
  geometry.setAttribute("position", new THREE.InterleavedBufferAttribute(packed, 3, 0));
  geometry.setAttribute("girth", new THREE.InterleavedBufferAttribute(packed, 1, 3));
  geometry.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 }, bore: { value: new THREE.Vector2(1e6, 1e6) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${AIR}
      uniform float origin;
      uniform vec2 bore;
      attribute float girth;
      varying vec3 world, norm;
      varying vec2 wall;
      void main() {
        float f = clamp(-(origin + position.z), bore.x, bore.y);
        float m = trackSlope(f), k = inversesqrt(1. + m * m);
        world = vec3(trackX(f) + position.x * k, position.y, -f + position.x * m * k);
        vec2 inward = position.y > 3. ? -normalize(vec2(position.x, position.y - 3.)) : position.y < -.7 ? vec2(0., 1.) : vec2(-sign(position.x), 0.);
        norm = vec3(inward.x * k, inward.y, inward.x * m * k);
        wall = vec2(f, girth);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform vec2 bore;
      varying vec3 world, norm;
      varying vec2 wall;
      void main() {
        vec3 n = normalize(norm);
        vec3 v = normalize(cameraPosition - world);
        // Brick in rings, black with a century of smoke along the crown.
        float course = floor(wall.y / .085);
        float x = wall.x / .24 + .5 * mod(course, 2.);
        vec2 in_ = vec2(fract(x), fract(wall.y / .085));
        vec2 edge = min(in_, 1. - in_) * vec2(.24, .085);
        float joint = smoothstep(.0, .012, min(edge.x, edge.y));
        vec4 h = texture2D(grain, (vec2(floor(x), course) + .5) / 256.);
        vec4 damp = soft(wall * vec2(.09, 1.3));
        float soot = smoothstep(2.5, 6.8, world.y);
        vec3 tint = mix(vec3(.075, .034, .024), vec3(.16, .075, .05), h.r) * (.4 + .6 * joint) * (1. - .8 * soot);
        tint *= .55 + .7 * damp.r;
        n = normalize(n + (h.rgb - .5) * .12 * joint);
        float wet = .05 + .16 * smoothstep(.5, .8, damp.g);
        // Night comes a little way in at each mouth.
        float mouth = exp(-min(wall.x - bore.x, bore.y - wall.x) / 14.);
        vec3 light = trainGlow(world, n) * 2.4 + lampGlow(world, n) * .4 + fireGlow(world, n) * 1.6 + standLight(world, n, v, 50., wet)
          + (skyLight * 1.5 + moonLight * .1) * mouth + vec3(.03, .02, .013);
        // Damp brick catches the fire as it passes.
        vec3 toFire = fire - world;
        float df = length(toFire);
        vec3 col = tint * light + fireLight * wet * pow(max(0., dot(n, normalize(toFire / df + v))), 24.) * 3. / (df * df + 4.);
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}

// Telegraph poles by the line, one every 55 metres wherever it runs in the open.
function createPoles(air) {
  const pole = weld([
    rod(0.11, -0.8, 8.6, { axis: "y", end: 0.075, sides: 7 }),
    box(1.9, 0.09, 0.09, 0, 7.9, 0), box(1.9, 0.09, 0.09, 0, 7.3, 0), box(1.5, 0.09, 0.09, 0, 6.7, 0),
    ...[-0.8, -0.45, 0.45, 0.8].flatMap((x) => [rod(0.035, 7.95, 8.1, { axis: "y", x, sides: 5 }), rod(0.035, 7.35, 7.5, { axis: "y", x, sides: 5 })]),
  ]);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute("position", pole.getAttribute("position"));
  geometry.setAttribute("normal", pole.getAttribute("normal"));
  const span = 24;
  geometry.setAttribute("slot", new THREE.InstancedBufferAttribute(Float32Array.from({ length: span * 2 }, (_, i) => i - span), 1));
  geometry.instanceCount = span * 2;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 } },
    vertexShader: /* glsl */`
      ${AIR}
      uniform float origin;
      attribute float slot;
      varying vec3 world, norm;
      void main() {
        float f = -(floor(origin / 55. + .5) + slot) * 55.;
        float m = trackSlope(f), k = inversesqrt(1. + m * m);
        vec4 land = landAt(f);
        float show = step(.02, land.z) * (1. - step(.01, covered(f, 30.))) * (1. - step(.01, within(viaduct, f, 30.)));
        vec2 across = vec2(k, m * k);
        vec3 q = position * show;
        float lean = .03 * sin(f * .37);
        q.x += q.y * lean;
        world = vec3(trackX(f) - 6.4 * k, -.5, -f - 6.4 * m * k) + vec3(across.x * q.x + across.y * q.z, q.y, across.y * q.x - across.x * q.z);
        norm = vec3(across.x * normal.x + across.y * normal.z, normal.y, across.y * normal.x - across.x * normal.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 world, norm;
      void main() {
        vec3 n = normalize(norm);
        vec3 v = normalize(cameraPosition - world);
        vec3 col = vec3(.035, .028, .022) * allLight(world, n) + wetShine(world, n, v, 20.) * .04;
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  pole.dispose();
  return mesh;
}

export function createWorks(air) {
  const group = new THREE.Group();
  const stone = masonry(air, 0), brick = masonry(air, 1), flags = masonry(air, 2), iron = masonry(air, 3);
  const liner = createLiner(air);
  const poles = createPoles(air);
  const lamps = createLamps(air, 220);
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.7) });
  air.weather(lit);
  const built = new THREE.Group(), depot = new THREE.Group();
  group.add(liner, poles, built, depot, lamps.points);
  // Four lights serve every standing lamp: each takes whichever of its
  // share is nearest the engine, so the iron picks up the lamps it passes.
  const lights = Array.from({ length: 4 }, () => new THREE.PointLight(0xffc27a, 0, 34, 1.7));
  group.add(...lights);
  let route, standing = [];
  let stationRow = null, tunnelRows = [];

  /** A point `side` metres right of the line at map distance f. */
  function beside(f, side, up) {
    const m = route.slope(f), k = 1 / Math.sqrt(1 + m * m);
    return new THREE.Vector3(route.x(f) + side * k, up, -f + side * m * k);
  }
  /** A frame standing on the line at f, facing along it. */
  function frame(f, side = 0, up = 0) {
    const m = route.slope(f);
    return new THREE.Matrix4().makeRotationY(-Math.atan(m)).setPosition(beside(f, side, up));
  }
  const put = (geometry, f, side, up) => geometry.applyMatrix4(frame(f, side, up));

  // A long section that follows the curve: each [u0, y0, u1, y1] edge
  // becomes a strip of flat faces.
  function ribbon(edges, from, to, step = 4) {
    const position = [];
    const count = Math.max(1, Math.round((to - from) / step));
    for (const [u0, y0, u1, y1] of edges) {
      for (let j = 0; j < count; j++) {
        const fa = from + ((to - from) * j) / count, fb = from + ((to - from) * (j + 1)) / count;
        const a = beside(fa, u0, y0), b = beside(fa, u1, y1), c = beside(fb, u0, y0), d = beside(fb, u1, y1);
        for (const v of [a, b, c, c, b, d]) position.push(v.x, v.y, v.z);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    g.computeVertexNormals();
    return g;
  }
  const add = (list, material, where = built) => {
    if (list.length) where.add(new THREE.Mesh(weld(list), material));
  };

  function portal(f, facing) {
    // A stone face with wing walls and a ring of voussoirs round the mouth.
    const mouth = [[-BORE, -0.75], [BORE, -0.75], [BORE, 3]];
    for (let i = 1; i < 16; i++) mouth.push([BORE * Math.cos((i / 16) * Math.PI), 3 + BORE * Math.sin((i / 16) * Math.PI)]);
    mouth.push([-BORE, 3]);
    const ring = mouth.map(([x, y]) => [x * 1.16, y < 0 ? y : 3 + (y - 3) * 1.16]);
    const wall = [[-9.5, -0.8], [9.5, -0.8], [9.5, 9.6], [6, 10.9], [-6, 10.9], [-9.5, 9.6]];
    const parts = [
      section(wall, -0.2, 1.3, { holes: [mouth] }), section(ring, -0.42, 0.2, { holes: [mouth] }),
      box(13.4, 0.5, 2, 0, 11.1, 0.5), box(1.7, 11, 1.2, 8.4, 4.6, -0.5), box(1.7, 11, 1.2, -8.4, 4.6, -0.5),
      box(0.9, 0.9, 0.5, 0, 7.75, -0.4),
    ];
    return parts.map((g) => put(facing > 0 ? g : g.rotateY(Math.PI), f, 0, 0));
  }

  function viaduct([from, to]) {
    const stoneWork = [];
    const spans = Math.max(2, Math.round((to - from) / 16.5));
    const pitch = (to - from) / spans, pier = 1.45, rise = (pitch - 2 * pier) / 2;
    const spring = -2.6 - rise;
    const arch = [[0, spring - 1], [pier, spring - 1], [pier, spring]];
    for (let i = 1; i < 20; i++) arch.push([pitch / 2 - rise * Math.cos((i / 20) * Math.PI), spring + rise * Math.sin((i / 20) * Math.PI)]);
    arch.push([pitch - pier, spring], [pitch - pier, spring - 1], [pitch, spring - 1], [pitch, -0.72], [0, -0.72]);
    for (let i = 0; i < spans; i++) {
      const f = from + i * pitch;
      // The span is drawn from one pier's centre to the next: `a` runs forward.
      stoneWork.push(put(plate(arch, 7.6, 0), f, 0, 0));
      for (const s of [1, -1]) {
        stoneWork.push(put(box(0.42, 1.25, pitch, s * 3.72, -0.1, pitch / 2), f, 0, 0));
        stoneWork.push(put(box(0.6, 0.24, pitch, s * 3.86, -0.86, pitch / 2), f, 0, 0));
        stoneWork.push(put(box(0.6, 0.16, pitch, s * 3.74, 0.58, pitch / 2), f, 0, 0));
        stoneWork.push(put(box(0.8, 3.2, 1.5, s * 3.9, -1.0, 0), f, 0, 0));
      }
    }
    for (let i = 0; i <= spans; i++) {
      const f = from + i * pitch;
      const foot = Math.min(route.height(route.x(f), -f), route.height(route.x(f) + 4, -f), route.height(route.x(f) - 4, -f)) - 2.5;
      const tall = spring - 1 - foot;
      if (tall <= 0) continue;
      // Piers batter outwards towards the foot.
      const shaft = new THREE.BoxGeometry(7.6, tall, 2 * pier, 1, 1, 1).translate(0, foot + tall / 2, 0);
      const p = shaft.getAttribute("position");
      for (let v = 0; v < p.count; v++) {
        const down = (spring - 1 - p.getY(v)) / 60;
        p.setX(v, p.getX(v) * (1 + 0.5 * down));
        p.setZ(v, p.getZ(v) * (1 + 1.1 * down));
      }
      shaft.computeVertexNormals();
      const plain = shaft.toNonIndexed();
      shaft.dispose();
      stoneWork.push(put(plain, f, 0, 0), put(box(8.1, 0.5, 2 * pier + 0.5, 0, spring - 1.05, 0), f, 0, 0));
    }
    add(stoneWork, stone);
  }

  function station([from, to]) {
    const start = from - 150, end = Math.min(to - 60, from + 300);
    const roofEnd = Math.min(end - 30, from + 190);
    const stoneWork = [], floor = [], ironWork = [], glass = [];
    // The platform, its face and the canopy over it.
    floor.push(ribbon([[1.68, 0.95, 8.4, 0.95]], start, end));
    stoneWork.push(ribbon([[1.74, -0.7, 1.68, 0.95], [8.4, 0.95, 8.4, -0.7]], start, end));
    for (const f of [start, end]) stoneWork.push(put(section([[1.68, -0.7], [8.4, -0.7], [8.4, 0.95], [1.68, 0.95]], -0.2, 0.2), f, 0, 0));
    ironWork.push(ribbon([[1.5, 5.25, 8.6, 4.5], [1.5, 5.25, 1.5, 4.75], [8.6, 4.5, 8.6, 4.1]], start + 10, roofEnd, 3));
    for (let f = start + 12; f < roofEnd; f += 9) {
      ironWork.push(put(weld([
        rod(0.12, 0.95, 4.5, { axis: "y", sides: 8, end: 0.085 }), rod(0.2, 0.95, 1.5, { axis: "y", sides: 8, end: 0.13 }),
        box(4.9, 0.14, 0.1, -2.3, 4.72, 0).rotateZ(-0.105), box(1.9, 0.12, 0.1, 1.0, 4.42, 0).rotateZ(-0.105),
        plate([[0, 3.7], [0, 4.5], [0.8, 4.5]], 0.05, 0).rotateY(Math.PI / 2), plate([[0, 3.7], [0, 4.5], [-0.8, 4.5]], 0.05, 0).rotateY(Math.PI / 2),
      ]), f, 6.7, 0));
    }
    // Lamps hang under the canopy and stand on posts beyond it.
    const spacing = 18, side = 4.7, height = 4.05;
    const first = start + 16, last = first + Math.floor((end - 8 - first) / spacing) * spacing;
    stationRow = { range: [from - 150, to], row: [first, last, spacing, side], glow: [22, 13.5, 5.6, height] };
    for (let f = first; f <= last + 1; f += spacing) {
      standing.push({ at: beside(f, side, height), tint: [1, 0.66, 0.32], power: 30, size: 0.5 });
      const shade = turned([[0.34, height + 0.05], [0.2, height + 0.2], [0.05, height + 0.3], [0.03, height + 0.7]], { axis: "y", sides: 10 });
      ironWork.push(put(shade, f, side, 0));
      if (f > roofEnd) ironWork.push(put(weld([rod(0.07, 0.95, height + 0.9, { axis: "y", x: 1.5, sides: 6 }), box(1.5, 0.06, 0.06, 0.75, height + 0.82, 0)]), f, side, 0));
    }
    // The station building, its windows lit, and the mail waiting on barrows.
    const hall = [from - 110, from - 30];
    stoneWork.push(ribbon([[8.4, 0.95, 8.4, 8.2], [8.4, 8.2, 17, 8.2], [17, 8.2, 17, -0.5]], hall[0], hall[1], 5));
    stoneWork.push(put(section([[8.4, -0.5], [17, -0.5], [17, 8.2], [8.4, 8.2]], -0.4, 0), hall[0], 0, 0), put(section([[8.4, -0.5], [17, -0.5], [17, 8.2], [8.4, 8.2]], 0, 0.4), hall[1], 0, 0));
    ironWork.push(ribbon([[8.0, 8.2, 12.7, 11.4], [12.7, 11.4, 17.4, 8.2]], hall[0] - 0.6, hall[1] + 0.6, 5));
    for (let f = hall[0] + 5; f < hall[1] - 3; f += 5.2) {
      const tall = (f - hall[0]) % 15.6 < 5.2;
      glass.push(put(new THREE.PlaneGeometry(1.5, tall ? 3.3 : 2.4).rotateY(-Math.PI / 2).translate(8.36, tall ? 2.7 : 3.4, 0).toNonIndexed(), f, 0, 0));
      ironWork.push(put(weld([box(0.06, tall ? 3.3 : 2.4, 0.06, 8.33, tall ? 2.7 : 3.4, 0), box(0.06, 0.06, 1.5, 8.33, 3.5, 0), box(0.14, 0.14, 1.9, 8.3, tall ? 4.42 : 4.66, 0)]), f, 0, 0));
    }
    for (const [f, n] of [[from - 70, 4], [from - 22, 3], [from + 30, 5]]) {
      const sacks = [box(1.1, 0.12, 2.2, 0, 1.45, 0), rod(0.22, -0.6, 0.6, { axis: "x", y: 1.17, a: 0.8, sides: 10 }), rod(0.22, -0.6, 0.6, { axis: "x", y: 1.17, a: -0.8, sides: 10 })];
      for (let i = 0; i < n; i++) sacks.push(new THREE.SphereGeometry(0.34, 8, 6).scale(1, 0.62, 1.25).translate((i % 2) * 0.45 - 0.2, 1.72 + Math.floor(i / 2) * 0.36, (i % 3) * 0.55 - 0.6).toNonIndexed());
      for (const g of sacks) for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      ironWork.push(put(weld(sacks), f, 6.2, 0));
    }
    // Across the line: a siding of vans under tall yard lamps, a water
    // tower and a gantry of signals at the platform's end.
    for (const s of [-0.7525, 0.7525]) ironWork.push(ribbon([[-5.2 + s - 0.035, -0.02, -5.2 + s + 0.035, -0.02], [-5.2 + s - 0.035, -0.02, -5.2 + s - 0.035, -0.2]], start - 40, end + 60));
    stoneWork.push(ribbon([[-7.3, -0.6, -6.6, -0.2], [-6.6, -0.2, -3.9, -0.2]], start - 40, end + 60));
    for (let i = 0; i < 6; i++) {
      const f = from - 128 + i * 11.2;
      if (i === 3) continue;
      const roof = Array.from({ length: 9 }, (_, k) => [1.3 * Math.cos((k / 8) * Math.PI), 3.3 + 0.45 * Math.sin((k / 8) * Math.PI)]);
      ironWork.push(put(weld([
        section([[1.28, 1.05], [1.28, 3.3], ...roof.slice(1, -1), [-1.28, 3.3], [-1.28, 1.05]], -4.6, 4.6),
        box(2.5, 0.25, 9.6, 0, 0.92, 0), ...[-3, 3].flatMap((a) => [rod(0.5, -0.82, -0.68, { axis: "x", y: 0.5, a, sides: 16 }), rod(0.5, 0.68, 0.82, { axis: "x", y: 0.5, a, sides: 16 })]),
      ]), f, -5.2, 0));
    }
    const yard = { row: [start - 20, start - 20 + Math.floor((end + 40 - start) / 46) * 46, 46, -9.4], glow: [26, 38, 40, 9.2] };
    for (let f = yard.row[0]; f <= yard.row[1] + 1; f += 46) {
      standing.push({ at: beside(f, -9.4, 9.2), tint: [0.62, 0.9, 1], power: 0, size: 0.75 });
      ironWork.push(put(weld([rod(0.13, -0.6, 9.6, { axis: "y", sides: 6, end: 0.07 }), box(1.4, 0.07, 0.07, 0.6, 9.5, 0), box(0.5, 0.12, 0.3, 1.2, 9.4, 0)]), f, -10.6, 0));
    }
    stationRow.yard = yard;
    const tower = from + 150;
    ironWork.push(put(weld([
      rod(2.6, 7.2, 10.6, { axis: "y", sides: 18 }), turned([[2.75, 10.6], [1.2, 11.5], [0, 11.7]], { axis: "y", sides: 18 }),
      ...[[1.7, 1.7], [-1.7, 1.7], [1.7, -1.7], [-1.7, -1.7]].map(([x, a]) => box(0.28, 8, 0.28, x, 3.4, a)),
      box(3.7, 0.2, 0.2, 0, 4.2, 1.7), box(3.7, 0.2, 0.2, 0, 4.2, -1.7), box(0.2, 0.2, 3.7, 1.7, 2.2, 0), box(0.2, 0.2, 3.7, -1.7, 2.2, 0),
    ]), tower, -11, 0));
    const gantry = end + 26;
    ironWork.push(put(weld([
      box(0.3, 8.4, 0.3, 4.6, 3.6, 0), box(0.3, 8.4, 0.3, -8.6, 3.6, 0), box(13.6, 0.16, 0.5, -2, 7.3, 0), box(13.6, 0.1, 0.1, -2, 8.2, 0),
      ...[-7.4, -5.2, -3, -0.8, 1.4, 3.6].map((x) => box(0.06, 1.0, 0.06, x, 7.75, 0).rotateZ(0)),
      box(0.14, 2.6, 0.14, 0, 9.5, 0), box(1.2, 0.26, 0.05, -0.55, 10.5, 0.1), box(0.14, 2.6, 0.14, -5.2, 9.5, 0), box(1.2, 0.26, 0.05, -5.75, 10.3, 0.1).rotateZ(0),
    ]), gantry, 0, 0));
    standing.push({ at: beside(gantry - 0.3, 0.25, 9.9), tint: [0.2, 1, 0.5], power: 0, size: 0.5, signal: true });
    standing.push({ at: beside(gantry - 0.3, -4.95, 9.9), tint: [1, 0.12, 0.08], power: 0, size: 0.5, signal: true });
    add(stoneWork, stone, depot);
    add(floor, flags, depot);
    add(ironWork, iron, depot);
    add(glass, lit, depot);
  }

  function setRoute(next) {
    route = next;
    for (const mesh of [...built.children, ...depot.children]) mesh.geometry?.dispose();
    built.clear();
    depot.clear();
    stationRow = null;
    standing = [];
    tunnelRows = [];
    const stoneWork = [];
    for (const [from, to] of route.tunnels) {
      stoneWork.push(portal(from, 1), portal(to, -1));
      const first = from + 20, last = first + Math.floor((to - 14 - first) / 30) * 30;
      if (last >= first) {
        tunnelRows.push({ range: [from - 40, to + 40], row: [first, last, 30, BORE - 0.25], glow: [9, 6, 2.6, 3.4] });
        for (let f = first; f <= last + 1; f += 30) standing.push({ at: beside(f, BORE - 0.25, 3.4), tint: [1, 0.7, 0.36], power: 24, size: 0.3 });
      }
    }
    add(stoneWork, stone);
    if (route.viaduct) viaduct(route.viaduct);
    for (const range of route.stations) station(range);
    // A signal wherever the country changes, showing clear.
    const posts = [];
    route.zones.forEach((zone, i) => {
      if (!i || ["tunnel", "viaduct", "station"].includes(zone.kind) || ["tunnel", "viaduct"].includes(route.zones[i - 1].kind)) return;
      posts.push(put(weld([rod(0.1, -0.6, 6.4, { axis: "y", sides: 6, end: 0.07 }), box(1.25, 0.28, 0.05, -0.5, 5.9, 0.12), box(0.3, 0.5, 0.2, 0, 5.4, 0.05)]), zone.from, -3.7, 0));
      standing.push({ at: beside(zone.from - 0.25, -3.7, 5.4), tint: [0.2, 1, 0.5], power: 0, size: 0.42, signal: true });
    });
    add(posts, iron);
    if (route.loop) {
      // The same station again at the end of the lap.
      const again = depot.clone();
      again.position.z = -route.lap;
      depot.add(again);
      for (const lamp of standing.slice()) standing.push({ ...lamp, at: lamp.at.clone().setZ(lamp.at.z - route.lap) });
    }
    lamps.begin();
    for (const { at, tint, size, signal } of standing) lamps.add(at, tint[0] * (signal ? 5 : 7), tint[1] * (signal ? 5 : 7), tint[2] * (signal ? 5 : 7), size);
    lamps.commit(720);
  }

  const focus = new THREE.Vector3();
  function update(state, engine) {
    const { camera } = state;
    const f = -camera.position.z;
    liner.material.uniforms.origin.value = Math.round(camera.position.z / 4) * 4;
    poles.material.uniforms.origin.value = camera.position.z;
    // The tunnel nearest the camera gets the lining.
    let best = null, gap = Infinity;
    for (const [from, to] of route.tunnels) {
      const d = Math.max(from - f, f - to, 0);
      if (d < gap) [best, gap] = [[from, to], d];
    }
    liner.visible = !!best && gap < 700;
    if (best) liner.material.uniforms.bore.value.set(best[0], best[1]);
    // The rows of lamps the land's shaders light from: whichever is near.
    const u = air.uniforms;
    const lap = route.loop && f > route.lap / 2 ? route.lap : 0;
    const near = (range) => f - lap > range[0] - 300 && f - lap < range[1] + 300;
    const rows = [];
    if (stationRow && near(stationRow.range)) rows.push(stationRow, stationRow.yard);
    for (const row of tunnelRows) if (near(row.range) && rows.length < 2) rows.push(row);
    for (let i = 0; i < 2; i++) {
      const row = rows[i];
      if (row) {
        u.rows.value[i].set(row.row[0] + lap, row.row[1] + lap, row.row[2], row.row[3]);
        u.rowGlow.value[i].set(...row.glow);
      } else u.rows.value[i].set(1e6, 1e6, 10, 0);
    }
    lamps.height = state.pixels;
    lights.forEach((light, j) => {
      // Two keep to the engine and two to whatever the camera is beside.
      if (j < 2) focus.setFromMatrixPosition(engine.matrixWorld);
      else focus.copy(camera.position);
      let lamp = null, range = 60 * 60;
      for (let i = j; i < standing.length; i += 4) {
        const d = standing[i].at.distanceToSquared(focus);
        if (standing[i].power && d < range) [lamp, range] = [standing[i], d];
      }
      light.intensity = lamp ? lamp.power : 0;
      if (lamp) {
        light.position.copy(lamp.at);
        light.color.setRGB(...lamp.tint);
      }
    });
  }

  return {
    group, setRoute, update,
    dispose() {
      for (const mesh of [...built.children, ...depot.children]) mesh.geometry?.dispose();
    },
  };
}
