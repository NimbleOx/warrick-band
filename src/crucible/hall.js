import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { HALL } from "./cast.js";
import { dice, forge } from "./kit.js";
import { lighting, worldVertex, TRACKS } from "./light.js";

export const RUNNERS = 28;
const DEG = Math.PI / 180;

// The mountain: basalt that cooled into six-sided columns. They close the
// cavern in as cliffs behind the top tier and hang from the roof over it.
function columns(light) {
  const rng = dice(2203);
  const R = 1.32, dz = 1.5 * R, dx = Math.sqrt(3) * R;
  const prism = new THREE.CylinderGeometry(1, 1, 1, 6, 1).toNonIndexed();
  prism.translate(0, 0.5, 0);
  prism.computeVertexNormals();
  const wave = (a, b) => Math.sin(a * 0.071 + 1.3) * Math.cos(b * 0.043 - 0.4) + 0.5 * Math.sin(a * 0.19 + b * 0.11);
  const matrices = [], seeds = [];
  const m = new THREE.Matrix4();
  function column(x, z, y, height, girth = 1) {
    m.makeScale(R * girth, height, R * girth).setPosition(x, y, z);
    matrices.push(m.clone());
    seeds.push(rng());
  }
  const holes = light.shafts.value.map(({ x, y: z, z: radius }) => {
    // Follow each shaft back up to where it comes through the roof.
    const d = light.shaftDir.value, lift = 46 / -d.y;
    return [x - d.x * lift, z - d.z * lift, radius * 0.75];
  });
  for (let j = -32; j <= 47; j++) {
    const z = j * dz;
    for (let i = -27; i <= 27; i++) {
      const x = (i + (j & 1 ? 0.5 : 0)) * dx;
      const ragged = 2.2 * wave(z + x, 40 + x * 0.6);
      // How far into the rock this spot is: the cavern is a round chamber
      // about the bell with a broad passage out to the gate.
      const round = Math.hypot(x, z) - (HALL.rim + 1.5 + ragged);
      const gate = z > HALL.front && Math.abs(x) > 8 + 2 * rng() ? z - HALL.front : -1;
      const passage = z > 0 ? Math.max(Math.abs(x) - (HALL.wide + ragged), gate) : 99;
      const depth = Math.min(round, passage);
      const roof = 50 - 0.0052 * x * x - 0.0016 * z * z + 2.6 * wave(x, z);
      if (depth > 9) continue;
      if (depth > 0) {
        const height = 7 + depth * 7.5 + 4.2 * rng() + 3 * wave(z * 2, x) + (z < -20 ? 12 : 0);
        column(x, z, -1, Math.min(height, roof + 2));
      }
      // The roof: a shallow vault of hanging columns, open where the light comes in.
      const long = rng() ** 3;
      const drop = 1.2 + 7 * long + (rng() < 0.03 ? 9 : 0);
      if (depth < 6 && !holes.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r)) column(x, z, roof - drop, drop + 6);
    }
  }
  // Fallen and broken columns along the foot of the cliffs.
  for (let i = 0; i < 90; i++) {
    const a = (40 + 105 * rng()) * DEG * (i % 2 ? 1 : -1), r = HALL.rim - 0.4 + 1.8 * rng();
    column(r * Math.sin(a), r * Math.cos(a), HALL.tiers[2].y - 0.2, 0.4 + 2.6 * rng() ** 2, 0.45 + 0.5 * rng());
  }

  const material = new THREE.ShaderMaterial({
    uniforms: light,
    vertexShader: /* glsl */`
      attribute float seed;
      varying vec3 world, facing, local;
      varying float chance;
      void main() {
        vec4 at = modelMatrix * instanceMatrix * vec4(position, 1.);
        world = at.xyz;
        facing = normal;
        local = position;
        chance = seed;
        gl_Position = projectionMatrix * viewMatrix * at;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 world, facing, local;
      varying float chance;
      ${lighting}
      void main() {
        vec3 N = normalize(facing);
        vec3 V = normalize(cameraPosition - world);
        float a = atan(local.x, local.z);
        float wall = 1. - abs(N.y);
        // Corners are worn round and catch the light first.
        float corner = mix(1., smoothstep(0., .3, abs(sin(3. * a))), wall);
        float rim = length(local.xz) * cos(mod(a, 1.0472) - .5236) / .866;
        corner = mix(corner, 1. - smoothstep(.8, 1., rim), 1. - wall);
        vec3 radial = normalize(vec3(local.x, N.y * .6, local.z));
        N = normalize(mix(radial, N, .35 + .65 * corner));

        // Each column is cracked across into drums of its own shade.
        float course = world.y / (2.1 + 1.9 * chance) + chance * 17.;
        float joint = min(fract(course), 1. - fract(course));
        float drum = fract(sin(floor(course) * 91.7 + chance * 311.) * 4375.5);
        vec3 pores = texture(field, world * .37).rgb - .5;
        vec3 seams = texture(field, world * .061).rgb - .5;
        float seep = texture(field, vec3(world.xz * .8, world.y * .035)).b;
        N = normalize(N + .2 * pores + .24 * seams);

        vec3 stone = mix(vec3(.06, .058, .066), vec3(.078, .066, .058), drum) * (.62 + .5 * chance + .5 * seams.r);
        stone *= mix(.3, 1., smoothstep(0., .045, joint) * wall + (1. - wall));
        stone *= .55 + .45 * corner;
        // Soot settles on the ledges; a film of damp runs down from the roof.
        stone = mix(stone, vec3(.011), .7 * smoothstep(.62, .85, seep + .25 * N.y));
        float gloss = .1 + .9 * smoothstep(.45, .8, seep) * wall + .25 * (1. - corner);
        vec3 col = illuminate(world, N, V, stone, gloss, 46.);
        gl_FragColor = vec4(haze(col, world), 1.);
      }`,
  });
  const mesh = new THREE.InstancedMesh(prism, material, matrices.length);
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  prism.setAttribute("seed", new THREE.InstancedBufferAttribute(new Float32Array(seeds), 1));
  mesh.frustumCulled = false;
  return mesh;
}

// The stepped tiers: for each side and level a floor, the riser below it and
// the two end walls where the arc stops.
function tiers() {
  const position = [], normal = [];
  const quad = (a, b, c, d, n) => {
    for (const p of [a, b, c, a, c, d]) {
      position.push(...p);
      normal.push(...n);
    }
  };
  const outer = HALL.rim + 4;
  for (const side of [-1, 1]) {
    const at = (r, angle, y) => [side * r * Math.sin(angle), y, r * Math.cos(angle)];
    HALL.tiers.forEach(({ r, y }, k) => {
      const below = k ? HALL.tiers[k - 1].y : 0;
      const far = HALL.tiers[k + 1]?.r ?? outer;
      const steps = 46, span = (HALL.apse - HALL.open) / steps;
      for (let i = 0; i < steps; i++) {
        const a = HALL.open + i * span, b = a + span;
        quad(at(r, a, y), at(far, a, y), at(far, b, y), at(r, b, y), [0, 1, 0]);
        const mid = (a + b) / 2;
        quad(at(r, a, below), at(r, a, y), at(r, b, y), at(r, b, below), [-side * Math.sin(mid), 0, -Math.cos(mid)]);
      }
      for (const [angle, sign] of [[HALL.open, -1], [HALL.apse, 1]]) {
        quad(at(r, angle, below), at(outer, angle, below), at(outer, angle, y), at(r, angle, y),
          [sign * side * Math.cos(angle), 0, -sign * Math.sin(angle)]);
      }
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return geometry;
}

// The floor, the tiers and the island under the bell are one stone surface.
// The river is not modelled: the floor shader looks down through the opening
// to the metal a little below, which keeps its banks crisp.
function ground(light) {
  const runner = { value: Array.from({ length: RUNNERS }, () => new THREE.Vector4()) };
  const runnerOf = { value: new Float32Array(RUNNERS).fill(-1) };
  const strip = (geometry) => {
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    if (plain !== geometry) geometry.dispose();
    plain.deleteAttribute("uv");
    return plain;
  };
  const parts = [new THREE.PlaneGeometry(140, 156).rotateX(-Math.PI / 2).translate(0, 0, 18), tiers()];
  // The island: three shallow steps up to where the mould stands.
  [[9.5, 0.7, 0], [8.7, 0.7, 0.7], [7.9, 0.6, 1.4]].forEach(([radius, height, y]) => {
    parts.push(new THREE.CylinderGeometry(radius, radius, height, 72, 1, true).translate(0, y + height / 2, 0));
    parts.push(new THREE.RingGeometry(radius - 0.9, radius, 72).rotateX(-Math.PI / 2).translate(0, y + height, 0));
  });
  parts.push(new THREE.CircleGeometry(7.1, 72).rotateX(-Math.PI / 2).translate(0, 2, 0));
  const plain = parts.map(strip);
  const geometry = mergeGeometries(plain);
  plain.forEach((part) => part.dispose());
  const material = new THREE.ShaderMaterial({
    uniforms: { ...light, runner, runnerOf },
    side: THREE.DoubleSide,
    vertexShader: worldVertex,
    fragmentShader: /* glsl */`
      #define RUNNERS ${RUNNERS}
      varying vec3 world, facing;
      uniform vec4 runner[RUNNERS];
      uniform float runnerOf[RUNNERS];
      ${lighting}

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      // Molten metal seen from above: bright where it runs, with rafts of
      // darker slag that break up when the bass comes in.
      vec3 metal(vec2 q, float edge) {
        float r = length(q);
        float speed = 1.3 + 2.6 * river.y + .8 * river.x;
        vec2 uv = r < 13.2 ? vec2(r - 11.25, abs(atan(q.x, -q.y)) * 11.25) : q;
        uv.y -= clock * speed;
        vec3 n1 = texture(field, vec3(uv * vec2(.07, .045), clock * .012)).rgb;
        vec3 n2 = texture(field, vec3(uv * vec2(.21, .15) + (n1.xy - .5) * (.5 + river.y), clock * .03 + .4)).rgb;
        vec3 n3 = texture(field, vec3(uv * .62 + (n2.xy - .5) * .35, clock * .08)).rgb;
        float rafts = n1.r * .55 + n2.g * .34 + n3.b * .2;
        float shore = smoothstep(-1.2, 0., edge);
        float slag = smoothstep(.43, .58, rafts + .17 * shore - .16 * river.x - .08 * river.y);
        float veins = pow(1. - abs(2. * n2.r - 1.), 6.);
        float t = mix(.52 + .15 * river.x + .07 * n3.r, .15 + .12 * river.x + .5 * veins * (.3 + river.x), slag);
        t += .22 * river.z * (1. - .6 * slag) + .18 * river.y * pow(n3.g, 3.);
        return fire(t) * (.7 + .22 * river.x);
      }

      void main() {
        vec3 N = normalize(facing);
        vec3 V = normalize(cameraPosition - world);
        vec3 p = world;
        float level = step(p.y, .01) * step(.9, N.y);
        float edge = level > .5 ? channel(p.xz) : 9.;
        vec3 glow = riverGlow();
        vec3 col;
        if (edge < 0.) {
          // Inside the opening: follow the eye down to the surface of the metal.
          float depth = 1.15 - .55 * river.w;
          vec3 q = p - V * (depth / max(.06, V.y));
          float under = channel(q.xz);
          if (under < 0.) col = metal(q.xz, under);
          else {
            float f = edge / (edge - under);
            float rock = texture(field, vec3(q.xz * .9, f)).r;
            col = glow * (.05 + .55 * f * f) * (.5 + rock) + fire(.55) * 1.2 * smoothstep(.9, 1., f);
          }
        } else {
          // Flagstones on the flat, coursed blocks on the faces.
          float lying = step(.5, N.y);
          vec2 g = lying > .5 ? p.xz / vec2(2.6, 1.7) : vec2(atan(p.x, p.z) * length(p.xz) / 2.3, p.y / .8);
          g.x += .5 * floor(g.y);
          vec2 cell = floor(g), f = fract(g);
          float joint = min(min(f.x, 1. - f.x) * 2.4, min(f.y, 1. - f.y) * (lying > .5 ? 1.7 : .8));
          float tone = hash(cell);
          vec3 grit = texture(field, p * .19).rgb - .5;
          vec3 wear = texture(field, p * .052 + .3).rgb;
          N = normalize(N + vec3(hash(cell + 3.) - .5, 0., hash(cell + 7.) - .5) * .06 + grit * .09);
          vec3 stone = vec3(.07, .065, .063) * (.75 + .4 * tone) * (.85 + .3 * wear.r) * mix(.25, 1., smoothstep(0., .05, joint));
          // Risers are streaked with soot and dark where they meet the floor.
          float streak = texture(field, vec3(atan(p.x, p.z) * 9., p.y * .03, .2)).r;
          stone *= mix(.42 * (.45 + .9 * streak) * smoothstep(-.3, 1.6, fract(p.y / 5.5 + .73) * 5.5), 1., lying);
          // Oil, soot and polish from a century of boots and barrows.
          float gloss = (.3 + .7 * wear.g * smoothstep(0., .08, joint)) * lying + .12;
          // An iron kerb lines the channels, hot along its inner edge.
          float kerb = 1. - smoothstep(.34, .42, edge);
          stone = mix(stone, vec3(.02, .018, .017), kerb);
          gloss = mix(gloss, 1.1, kerb);

          vec3 spill = glow * (.5 * exp(-edge / .5) + .12 * exp(-edge / 3.2)), emit = vec3(0.);
          // Runners carry each station's metal down the tiers to the moat.
          for (int i = 0; i < RUNNERS; i++) {
            if (runnerOf[i] < 0.) continue;
            vec2 a = runner[i].xy, b = runner[i].zw;
            float along = clamp(dot(p.xz - a, b - a) / dot(b - a, b - a), 0., 1.);
            float d = distance(p.xz, mix(a, b, along));
            if (d > 3.) continue;
            vec4 s = signal[int(runnerOf[i])];
            vec3 hue = tint[int(runnerOf[i])];
            // Each note sends a bright slug down the runner behind it.
            float run = fract(along * 2.4 - clock * .55);
            float t = .08 + .7 * s.x + .5 * s.y * (1. - along) + .22 * s.x * pow(run, 6.);
            float groove = 1. - smoothstep(.2, .27, d);
            stone = mix(stone, vec3(.004), groove);
            gloss *= 1. - groove;
            emit += hue * fire(t) * (.25 + 1.3 * s.x) * groove;
            spill += hue * fire(t) * .22 * s.x * exp(-d / .7) * (1. - groove);
          }
          // The lamps along each riser throw a pool of light on the stone round them.
          float reach = length(p.xz), bearing = abs(atan(p.x, p.z)) * 57.2958;
          vec3 pools = vec3(0.);
          if (bearing > 36. && bearing < 151.) {
            for (int k = 0; k < 3; k++) {
              float radius = float[3](${HALL.tiers.map(({ r }) => r.toFixed(1)).join(", ")})[k];
              float top = float[3](${HALL.tiers.map(({ y }) => y.toFixed(1)).join(", ")})[k];
              float foot = k == 0 ? 0. : float[3](${HALL.tiers.map(({ y }) => y.toFixed(1)).join(", ")})[k - 1];
              float every = k == 0 ? 10.5 : 7.;
              float arc = (fract((bearing - 40.) / every + .5) - .5) * every * .01745 * radius;
              vec3 off = vec3(arc, p.y - max(.8, min(top - .7, foot + 2.6)), reach - radius + .5);
              pools += vec3(1., .5, .19) * .8 / (1. + 1.2 * dot(off, off));
            }
          }
          col = illuminate(p, N, V, stone, gloss, 70.) + stone * (spill * 6. + pools) + emit;
        }
        gl_FragColor = vec4(haze(col, world), 1.);
      }`,
  });
  return { mesh: new THREE.Mesh(geometry, material), runner, runnerOf };
}

// Small things that give the hall its size: a lamp every few metres of
// riser, and chains hanging out of the dark over the tiers.
function fittings(light, iron) {
  const rng = dice(5519);
  const owner = TRACKS - 1;
  light.tint.value[owner].set(1, 0.62, 0.3);
  const f = forge().paint({ owner });
  for (const side of [-1, 1]) {
    HALL.tiers.forEach(({ r, y }, k) => {
      const below = k ? HALL.tiers[k - 1].y : 0;
      for (let deg = 40; deg <= 146; deg += k ? 7 : 10.5) {
        const a = deg * DEG, x = side * Math.sin(a), z = Math.cos(a);
        const h = Math.max(0.8, Math.min(y - 0.7, below + 2.6));
        f.box(0.1, 0.1, 0.5, [x * (r - 0.25), h + 0.25, z * (r - 0.25)], [0, Math.atan2(x, z), 0]);
        f.box(0.26, 0.34, 0.26, [x * (r - 0.5), h, z * (r - 0.5)], [0, Math.atan2(x, z), 0], { heat: [0.72 + 0.1 * rng(), 0, 0] });
      }
    });
    // Stock waiting on the tiers: ingots stacked while still warm, casks and crates.
    HALL.tiers.forEach(({ r, y }, k) => {
      for (const deg of [[43, 65, 91, 117, 142], [56, 80, 103, 126, 146], [42, 62, 82, 102, 122, 142]][k]) {
        const a = (deg + 3 * rng()) * DEG, back = r + 1.4 + 1.6 * rng();
        const turn = Math.atan2(side * Math.sin(a), Math.cos(a)) + Math.PI / 2;
        f.push([side * back * Math.sin(a), y, back * Math.cos(a)], [0, turn, 0]);
        if (rng() < 0.6) {
          const warm = rng() < 0.55 ? 0.2 + 0.25 * rng() : 0;
          for (let row = 0; row < 3; row++) {
            for (let n = 0; n < 4 - row; n++) {
              f.box(1.5, 0.3, 0.44, [0, 0.16 + 0.31 * row, (n - (3 - row) / 2) * 0.5], [0, 0.05 * (rng() - 0.5), 0],
                { heat: [warm * (0.6 + 0.4 * rng()), 0, 0] });
            }
          }
        } else {
          for (let n = 0; n < 3; n++) f.post(0.42, 0.42, 1.15, [0.2 * n, 0, (n - 1) * 0.95], undefined, 10);
          f.box(1, 1, 1, [-1.3, 0.5, 0.3], [0, 0.3, 0]);
        }
        f.pop();
      }
    });
    for (let i = 0; i < 34; i++) {
      const a = (38 + 110 * rng()) * DEG, r = 21 + 22 * rng();
      const x = side * r * Math.sin(a), z = r * Math.cos(a);
      const end = 20 + 16 * rng();
      f.box(0.09, 46 - end, 0.09, [x, (46 + end) / 2, z], [0, rng() * 3, 0]);
      f.box(0.3, 0.5, 0.3, [x, end - 0.2, z], [0, rng() * 3, 0]);
      f.ring(0.26, 0.05, [x, end - 0.7, z], [0, rng() * 3, 0], undefined, Math.PI * 1.5, 8);
    }
  }
  return new THREE.Mesh(f.build(), iron);
}

export function createHall(scene, light, iron) {
  const rock = columns(light);
  const floor = ground(light);
  scene.add(rock, floor.mesh, fittings(light, iron));
  return {
    /** Lay a runner from each station's basin to the moat: [{ index, x, z }]. */
    lay(feet) {
      floor.runnerOf.value.fill(-1);
      feet.slice(0, RUNNERS).forEach(({ index, x, z }, i) => {
        const reach = Math.hypot(x, z);
        floor.runner.value[i].set(x, z, x / reach * (HALL.moat[1] - 0.1), z / reach * (HALL.moat[1] - 0.1));
        floor.runnerOf.value[i] = index;
      });
    },
  };
}
