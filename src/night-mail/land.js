import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { AIR, dice } from "./air.js";

// Rows along the line, finest around the camera. Every spacing divides
// SNAP, so a row is always at the same place in the world when it exists.
const SNAP = 48;
function rows(bands) {
  const list = [0];
  let reach = 0;
  for (const [spacing, limit] of bands) {
    for (reach += spacing; reach <= limit; reach += spacing) list.push(reach, -reach);
    reach -= spacing;
  }
  return list.sort((a, b) => a - b);
}

// A sheet of (across, along) points. The vertex shader places it on the map.
function sheet(across, along, extra = () => 0) {
  const position = [], index = [];
  along.forEach((z) => across.forEach((u, i) => position.push(u, extra(i), z)));
  const w = across.length;
  for (let j = 0; j < along.length - 1; j++) {
    for (let i = 0; i < w - 1; i++) {
      const a = j * w + i;
      index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setIndex(index);
  return geometry;
}

const COMMON = /* glsl */`
  uniform float origin;
  varying vec3 world;
`;

function createGround(air) {
  const half = [1.8, 3.6, 5, 6.5, 8.5, 11, 14, 18, 23, 30, 40, 52, 68, 90, 120, 160, 215, 290, 390, 520, 700, 950, 1300, 1800];
  const across = [...half.map((u) => -u).reverse(), 0, ...half];
  const along = rows([[3, 216], [6, 360], [12, 600], [24, 1080], [48, 2160]]);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 } },
    vertexShader: /* glsl */`
      ${COMMON}
      ${AIR}
      varying vec3 norm;
      varying vec4 country;
      void main() {
        float z = origin + position.z;
        vec2 p = vec2(trackX(-z) + position.x, z);
        vec4 other, here;
        float h = landHeight(p, here);
        country = here;
        float e = max(1.2, .07 * abs(position.x));
        float dx = landHeight(p + vec2(e, 0.), other) - landHeight(p - vec2(e, 0.), other);
        float dz = landHeight(p + vec2(0., e), other) - landHeight(p - vec2(0., e), other);
        norm = vec3(-dx, 2. * e, -dz);
        world = vec3(p.x, h, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${AIR}
      varying vec3 norm;
      varying vec4 country;
      void main() {
        float f = -world.z, u = world.x - trackX(f);
        // The bore of a tunnel, cut through the hill.
        if (covered(f, .6) > .5 && abs(u) < 4.2 && world.y < 3. + sqrt(max(0., 17.64 - u * u))) discard;
        vec4 coarse = soft(world.xz * .22 + world.y * vec2(.31, .17));
        vec4 fine = soft(world.xz * 3.1 + world.y * vec2(2.3, 1.7));
        float nearby = 1. / (1. + .03 * length(cameraPosition - world));
        vec3 n = normalize(norm);
        float steep = smoothstep(.2, .5, 1. - n.y + (coarse.a - .5) * .16);
        n = normalize(n + vec3(coarse.r - .5, 0., coarse.g - .5) * .5 + vec3(fine.b - .5, 0., fine.a - .5) * .45 * nearby);
        vec3 turf = mix(vec3(.028, .04, .026), vec3(.062, .056, .034), coarse.b);
        vec3 rock = mix(vec3(.065, .066, .068), mix(vec3(.052, .054, .06), vec3(.092, .09, .088), fine.r), nearby);
        vec3 tint = mix(turf, rock, steep);
        tint = mix(tint, vec3(.013, .019, .014), country.z * .8 * (1. - steep));
        // Cinders beside the track, damp sand at the water's edge.
        tint = mix(tint, vec3(.03, .029, .03), smoothstep(7., 3.5, abs(u)));
        vec3 v = normalize(cameraPosition - world);
        vec3 col = tint * allLight(world, n) + wetShine(world, n, v, 50.) * (.012 + .07 * steep);
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(sheet(across, along), material);
  mesh.frustumCulled = false;
  return mesh;
}

// The formation: ballast with sleepers bedded in it, and the two rails.
function createTrack(air) {
  const along = rows([[1.5, 192], [6, 480], [24, 1200]]);
  const place = /* glsl */`
    ${COMMON}
    ${AIR}
    varying float run, across;
    void main() {
      float z = origin + position.z, f = -z;
      float m = trackSlope(f), n = inversesqrt(1. + m * m);
      run = f;
      across = position.x;
      world = vec3(trackX(f) + position.x * n, position.y, z + position.x * m * n);
      gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
    }`;
  const bedShape = [[-3.5, -0.66], [-2.25, -0.2], [-1.35, -0.175], [-0.72, -0.175], [0, -0.175], [0.72, -0.175], [1.35, -0.175], [2.25, -0.2], [3.5, -0.66]];
  const bed = new THREE.Mesh(sheet(bedShape.map((p) => p[0]), along, (i) => bedShape[i][1]), new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 } },
    vertexShader: place,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${AIR}
      varying float run, across;
      void main() {
        vec4 stones = texture2D(grain, vec2(across, run) * .11);
        vec4 stains = texture2D(grain, vec2(across * .011, run * .002));
        // Sleepers every 65 cm, a little proud of the ballast.
        float tie = abs(fract(run / .65) - .5) * .65;
        float sleeper = smoothstep(.135, .115, tie) * smoothstep(1.32, 1.28, abs(across));
        vec3 n = normalize(vec3(stones.r - .5, 1.4, stones.g - .5));
        n = mix(n, normalize(vec3(0., 1., (fract(run / .65) - .5) * 1.5 * smoothstep(.09, .13, tie))), sleeper);
        float slope = smoothstep(2.2, 3.4, abs(across));
        n = normalize(n + vec3(sign(across) * slope * .7, 0., 0.));
        vec3 tint = mix(vec3(.05, .047, .045), vec3(.105, .1, .095), stones.b) * (.55 + .6 * stains.r);
        tint = mix(tint, vec3(.028, .022, .018) * (.7 + .6 * stones.a), sleeper);
        // Oil and brake dust between the rails.
        tint *= 1. - .45 * smoothstep(.75, .2, abs(across)) * stains.g;
        vec3 v = normalize(cameraPosition - world);
        vec3 col = tint * allLight(world, n) + wetShine(world, n, v, 36.) * (.03 + .1 * sleeper);
        // Rail joints ring under the wheels.
        float t = (world.z - stripRange.x) * stripRange.y;
        float ring = t > 0. && t < 1. ? texture2D(strip, vec2(t, .5)).a : 0.;
        col += tint * vec3(.5, .8, 1.) * ring * 14. * exp(-3.5 * abs(abs(across) - .72));
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  }));
  bed.frustumCulled = false;

  const head = [[-0.05, -0.17], [-0.035, -0.02], [-0.03, 0], [0.03, 0], [0.035, -0.02], [0.05, -0.17]];
  const rail = (x) => sheet(head.map((p) => x + p[0]), along, (i) => head[i][1]);
  const rails = new THREE.Mesh(mergeGeometries([rail(-0.7525), rail(0.7525)]), new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 } },
    vertexShader: place,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${AIR}
      varying float run, across;
      void main() {
        float lane = abs(across) - .7525;
        float top = smoothstep(.034, .028, abs(lane));
        float m = trackSlope(run), k = inversesqrt(1. + m * m);
        vec3 n = normalize(mix(vec3(sign(lane) * k, .25, sign(lane) * m * k), vec3(lane * 9., 1., 0.), top));
        vec3 v = normalize(cameraPosition - world);
        // Rust on the web, a polished running surface.
        vec3 tint = mix(vec3(.05, .032, .022), vec3(.2, .21, .23), top);
        vec3 col = tint * allLight(world, n) + wetShine(world, n, v, mix(18., 240., top)) * mix(.08, 1.1, top);
        // The sky runs along the railhead towards the horizon.
        vec3 r = reflect(-v, n);
        col += top * hazeColor(r) * .7 * pow(1. - max(0., dot(n, v)), 3.) * openSky(world);
        float t = (world.z - stripRange.x) * stripRange.y;
        float ring = t > 0. && t < 1. ? texture2D(strip, vec2(t, .5)).a : 0.;
        col += vec3(.55, .82, 1.) * ring * 5. * top;
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  }));
  rails.frustumCulled = false;
  return [bed, rails];
}

// Conifers on a jittered grid that moves with the camera. A cell's tree is
// always the same tree, and it stands only where the country is wooded.
function createTrees(air, { cell, wide, deep, tiers, seed }) {
  const rng = dice(seed);
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.016, 0.03, 0.34, 5, 1, true);
  trunk.translate(0, 0.17, 0);
  parts.push(trunk);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const cone = new THREE.ConeGeometry(0.2 * (1 - 0.74 * t) + 0.018, 0.44 - 0.14 * t, 9, 1, true);
    // Ragged skirts: boughs of different lengths, drooping at the tips.
    const ring = cone.getAttribute("position");
    for (let v = 0; v < ring.count; v++) {
      if (ring.getY(v) > 0) continue;
      const reach = 0.62 + 0.62 * rng();
      ring.setXYZ(v, ring.getX(v) * reach, ring.getY(v) - 0.05 * rng() - 0.06 * (reach - 0.9), ring.getZ(v) * reach);
    }
    cone.computeVertexNormals();
    cone.rotateY(rng() * 6.28);
    cone.translate(0.012 * (rng() - 0.5), 0.3 + 0.7 * t * (1 - 0.14 * t) + 0.1, 0.012 * (rng() - 0.5));
    parts.push(cone);
  }
  const tree = mergeGeometries(parts);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = tree.index;
  geometry.setAttribute("position", tree.getAttribute("position"));
  geometry.setAttribute("normal", tree.getAttribute("normal"));
  const cells = [];
  for (let j = -deep; j < deep; j++) for (let i = -wide; i < wide; i++) cells.push(i, j);
  geometry.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
  geometry.instanceCount = cells.length / 2;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 }, grid: { value: cell } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      ${COMMON}
      ${AIR}
      uniform float grid;
      attribute vec2 cell;
      varying vec3 norm;
      varying float lift, bark;
      vec4 hash4(vec2 p) {
        vec4 q = fract(vec4(p.xyxy) * vec4(.1031, .1030, .0973, .1099));
        q += dot(q, q.wzxy + 33.33);
        return fract((q.xxyz + q.yzzw) * q.zywx);
      }
      void main() {
        vec2 id = vec2(cell.x, floor(origin / grid + .5) + cell.y);
        vec4 h = hash4(id + 113.);
        float z = (id.y + h.x) * grid;
        float u = (cell.x + h.y) * grid;
        vec2 p = vec2(trackX(-z) + u, z);
        vec4 land;
        float ground = landHeight(p, land);
        // Clear of the line, the water and the bare gorge floor.
        float keep = step(h.z, land.z * (.35 + .65 * smoothstep(8., 30., abs(u))));
        keep *= step(10.5, abs(u)) * (land.x < -30. ? step(-72., ground) : step(-4.1, ground));
        float size = 11. + 13. * h.w * h.w + grid * .5;
        // A camera among the trees never finds itself inside one.
        size *= keep * step(4. + .36 * size, distance(p, cameraPosition.xz));
        float spin = h.w * 40.;
        vec3 q = position * vec3(1. + .5 * h.z, 1., 1. + .5 * h.z);
        q.xz = mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * q.xz;
        world = vec3(p.x, ground - .4, p.y) + q * size;
        norm = vec3(mat2(cos(spin), sin(spin), -sin(spin), cos(spin)) * normal.xz, normal.y + .25).xzy;
        lift = position.y;
        bark = step(position.y, .3) * step(length(position.xz), .035);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${AIR}
      varying vec3 norm;
      varying float lift, bark;
      void main() {
        vec3 n = normalize(norm);
        vec3 v = normalize(cameraPosition - world);
        float needles = texture2D(grain, vec2(world.x + world.z, world.y) * .02).r;
        vec3 tint = mix(vec3(.01, .02, .014), vec3(.026, .042, .024), needles) * (.5 + .7 * lift);
        tint = mix(tint, vec3(.045, .034, .026), bark);
        // Needles take light from either side, and the moon edges them.
        vec3 two = allLight(world, n) + allLight(world, -n) * .55;
        float rim = pow(1. - abs(dot(n, v)), 2.) * max(0., dot(-v, moonDir) * .5 + .5);
        vec3 col = tint * two * 1.5 + moonLight * rim * .03 * openSky(world);
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.userData.snap = cell;
  tree.dispose();
  for (const part of parts) part.dispose();
  return mesh;
}

// Still water: the lake beside the moor, pools in the forest and the river
// under the viaduct. It carries the moon, the sky and the train's lights.
function createWater(air, level, gorge) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, origin: { value: 0 }, level: { value: level }, gorge: { value: gorge ? 1 : 0 } },
    vertexShader: /* glsl */`
      ${COMMON}
      uniform float level;
      void main() {
        world = vec3(position.x + cameraPosition.x, level, position.z + cameraPosition.z);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${COMMON}
      ${AIR}
      uniform float gorge;
      void main() {
        float f = -world.z;
        vec4 land = landAt(f);
        if (gorge > .5 ? land.x > -30. : land.x < -12.) discard;
        vec3 v = normalize(cameraPosition - world);
        float far = length(cameraPosition - world);
        vec2 flow = gorge > .5 ? vec2(clock * .06, 0.) : vec2(clock * .004);
        vec4 a = texture2D(grain, world.xz * .045 + flow), b = texture2D(grain, world.xz * .19 - flow * 1.7);
        float calm = 1. / (1. + far * .012);
        vec3 n = normalize(vec3((a.r - .5) * .22 + (b.g - .5) * .16 * calm, 1., (a.b - .5) * .22 + (b.a - .5) * .16 * calm));
        vec3 r = reflect(-v, n);
        r.y = abs(r.y);
        float fresnel = .04 + .96 * pow(1. - max(0., dot(n, v)), 5.);
        vec3 sky = mix(hazeColor(r), zenith + dawn * vec3(.02, .07, .17), 1. - exp(-4.2 * r.y));
        float m = max(0., dot(r, moonDir));
        sky += vec3(1., .95, .84) * (pow(m, 1400.) * 60. + pow(m, 90.) * .5) + vec3(.3, .42, .7) * pow(m, 12.) * .25;
        vec3 col = vec3(.004, .008, .012) + sky * fresnel * openSky(world);
        // The train's windows and fire, drawn down into the water.
        float u = world.x - trackX(f);
        float reach = abs(r.x) > 1e-3 ? -u / r.x : -1.;
        if (reach > 0. && reach < 400.) {
          vec3 hit = world + r * reach;
          float t = (hit.z - stripRange.x) * stripRange.y;
          float band = smoothstep(.6, 1.6, hit.y) * smoothstep(5.2, 3.2, hit.y);
          if (t > 0. && t < 1.) col += texture2D(strip, vec2(t, .5)).rgb * band * fresnel * 1.1;
        }
        gl_FragColor = vec4(airFog(col, world), 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4400, 4400, 1, 1).rotateX(-Math.PI / 2), material);
  mesh.frustumCulled = false;
  return mesh;
}

export const LAKE = -4.7, RIVER = -80.5;

export function createLand(air) {
  const group = new THREE.Group();
  const ground = createGround(air);
  const [bed, rails] = createTrack(air);
  const near = createTrees(air, { cell: 6, wide: 13, deep: 44, tiers: 5, seed: 31 });
  const far = createTrees(air, { cell: 16, wide: 26, deep: 44, tiers: 3, seed: 77 });
  const lake = createWater(air, LAKE, false), river = createWater(air, RIVER, true);
  const follow = [[ground, SNAP], [bed, 24], [rails, 24], [near, 6], [far, 16]];
  group.add(lake, river, ground, bed, rails, near, far);
  return {
    group,
    update(camera) {
      for (const [mesh, snap] of follow) mesh.material.uniforms.origin.value = Math.round(camera.position.z / snap) * snap;
    },
  };
}
