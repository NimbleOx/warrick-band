import * as THREE from "three";
import { LIMITS } from "./cast.js";
import { fall } from "./calve.js";
import { weather } from "./glsl.js";
import { LIGHT, SHELF, bay, clamp, crest, faceZ, hash, noise, topY } from "./shape.js";

const GLOWS = LIMITS.thuds;
const STRATA = LIMITS.basses;

// The wall, the lip and the snow behind it as one sheet: `face` rows up the
// wall from below the waterline, then `top` rows back across the plateau.
function shelfGeometry() {
  const columns = 560, face = 58, top = 16;
  const rows = face + top;
  const positions = [], cave = [], faces = [];
  for (let i = 0; i <= columns; i++) {
    const s = i / columns * 2 - 1;
    // Half-metre columns in the middle of the picture, four metres at the ends.
    const x = SHELF.half * (0.27 * s + 0.73 * s * Math.abs(s) ** 1.3);
    const lip = crest(x);
    for (let j = 0; j <= rows; j++) {
      let y, z;
      if (j <= face) {
        y = -4 + (lip + 4) * j / face;
        z = faceZ(x, y);
      } else {
        const t = (j - face) / top;
        const z0 = faceZ(x, lip);
        z = z0 - (2 * t + (-SHELF.back + z0 - 2) * t ** 3.2);
        y = topY(x, z) + 1.4 * (1 - Math.exp(-(z0 - z) / 2.5)) + 0.5 * (noise(x / 5, z / 5) - 0.5);
      }
      // The bay's side walls run away from us: break them up sideways.
      const flank = 4 * bay(x) * (1 - bay(x));
      positions.push(x + flank * 2.6 * (hash(Math.floor(z / 5.5), Math.floor(y / 9)) - 0.5 + noise(y / 3, z / 3) - 0.5), y, z);
      // How far this point is set back from the wall around it. Light has
      // come further through the ice to reach a recess, so it is bluer.
      const around = (faceZ(x - 5, y) + faceZ(x + 5, y) + faceZ(x, y + 5) + faceZ(x, Math.max(0, y - 5))) / 4;
      cave.push(j <= face ? clamp(Math.max((around - z) / 3.5, bay(x))) : 0);
      if (i && j) {
        const n = i * (rows + 1) + j, w = n - rows - 1;
        faces.push(w - 1, n - 1, n, n, w, w - 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("cave", new THREE.Float32BufferAttribute(cave, 1));
  geo.setIndex(faces);
  geo.computeVertexNormals();
  return geo;
}

// A block with a broken front. Every vertex moves by a function of where
// it is, so the corners shared between sides stay closed.
function slabGeometry({ x, y, z, w, h, d, kind }) {
  const ragged = kind === "curtain" ? 0 : 1;
  const geo = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 0.9), Math.ceil(h / 1.1), 6);
  geo.translate(0, h / 2, d / 2);
  const p = geo.attributes.position;
  const cave = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
    const wx = x + px, wy = y + py;
    const front = pz / d;
    const chip = 1.5 * hash(Math.floor(wx / 2.1), Math.floor(wy / 3.4)) + 0.9 * (noise(wx / 1.7, wy / 2.3) - 0.5);
    const edge = Math.min(1, (w / 2 - Math.abs(px)) / 0.8) * Math.min(1, (h - py) / 0.8);
    const side = px / (w / 2), up = py / h;
    p.setXYZ(i,
      px + side * (ragged * 1.5 * (noise(wy / 6.1, x + 3 * Math.sign(px)) - 0.6) + 0.5 * (noise(wy / 1.9, pz / 2 + x) - 0.2)),
      py + up * (1.6 * (noise(wx / 3.1, x) - 0.5) + 1.5 * (noise(wx / 2.2, pz / 2.4) - 0.5)) - (1 - up) * 1.2 * noise(wx / 2.6, x + 9),
      pz + front * (chip - 1.2) * (0.35 + 0.65 * edge));
    cave[i] = 0.2 + 0.3 * (1 - front);
  }
  geo.setAttribute("cave", new THREE.BufferAttribute(cave, 1));
  geo.computeVertexNormals();
  return geo;
}

// A growler: a lump of old ice riding low in the water.
function bergGeometry(seed, size) {
  const geo = new THREE.IcosahedronGeometry(1, 4);
  const p = geo.attributes.position;
  const cave = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const lump = 0.62 + 0.5 * noise(x * 1.7 + seed, z * 1.7 + y * 1.3) + 0.22 * hash(Math.floor(x * 3.1 + seed), Math.floor(z * 3.1 + y * 2.3));
    // Sheared flat on top, where it broke off.
    const top = Math.min(y, 0.34 + 0.2 * noise(x * 2.3, z * 2.3 + seed));
    p.setXYZ(i, x * lump, top * 0.9 * lump, z * lump * 0.8);
    cave[i] = 0.25 * (1 - lump);
  }
  geo.setAttribute("cave", new THREE.BufferAttribute(cave, 1));
  geo.scale(size, size, size);
  geo.computeVertexNormals();
  return geo;
}
// Clear of every path the camera takes, on either side of the bay.
const BERGS = [[-92, 78, 8], [100, 64, 6], [30, 190, 7], [-150, 120, 10], [160, 150, 9], [-30, 250, 6], [75, 230, 8], [-200, 60, 9], [215, 90, 7]];

function iceMaterial(u, own, slab) {
  return new THREE.ShaderMaterial({
    uniforms: { ...u, ...own },
    defines: slab ? { SLAB: 1 } : {},
    vertexShader: /* glsl */`
      attribute float cave;
      uniform vec3 home;
      varying vec3 wp, wn, lp, ln;
      varying float recess;
      void main() {
        ln = normal;
        vec4 world = modelMatrix * vec4(position, 1.);
        wp = world.xyz;
        wn = normalize(mat3(modelMatrix) * normal);
        // The grain of the ice stays with a slab as it falls.
        lp = position + home;
        recess = cave;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      uniform vec4 glowAt[${GLOWS}];
      uniform vec3 glowLight[${GLOWS}];
      uniform vec4 strata[${STRATA}];
      uniform vec3 strataLight[${STRATA}];
      uniform float glitter, ambient, clarity, lampInside, pane;
      uniform sampler2D interior;
      uniform vec2 screen, focus;
      uniform vec3 home;
      varying vec3 wp, wn, lp, ln;
      varying float recess;

      vec2 hash2(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973));
        q += dot(q, q.yzx + 33.33);
        return fract((q.xx + q.yz) * q.zy);
      }
      // Broken ice: which shard a point is on (a random pair that is the
      // same all over the shard) and how near it is to the shard's edge.
      vec3 shards(vec2 p) {
        vec2 cell = floor(p), f = fract(p), id = vec2(0.);
        float nearest = 8., next = 8.;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j));
          vec2 o = hash2(cell + g);
          vec2 r = g + o - f;
          float d = dot(r, r);
          if (d < nearest) { next = nearest; nearest = d; id = o; }
          else if (d < next) next = d;
        }
        return vec3(id, sqrt(next) - sqrt(nearest));
      }

      void main() {
        if (mirror > .5 && wp.y < 0.) discard;
        vec3 V = normalize(cameraPosition - wp);
        vec3 facet = normalize(cross(dFdx(wp), dFdy(wp)));
        if (dot(facet, wn) < 0.) facet = -facet;
        vec4 coarse = texture(grain, lp * .021);
        vec4 mid = texture(grain, lp * .083 + .37);
        vec4 fine = texture(grain, lp * .43);
        // Tall shards a few metres across, each tilted its own way, with
        // smaller ones inside them: detail finer than the mesh can carry.
        bool side = abs(wn.x) > .75, level = ln.y > .75;
        vec2 plane = side ? lp.zy : level ? lp.xz : lp.xy;
        vec3 big = shards(plane * vec2(.2, .1) + 1.6 * (coarse.xy - .5));
        vec3 small = shards(plane * vec2(.72, .43) + 7.3);
        vec2 lean = (big.xy - .5) * .5 + (small.xy - .5) * .3;
        vec3 tilt = side ? vec3(0., lean.y, lean.x) : level ? vec3(lean.x, 0., lean.y) : vec3(lean, 0.);
        float seam = level ? 0. : .7 * smoothstep(.05, 0., big.z) + .3 * smoothstep(.045, 0., small.z);
        vec3 N = normalize(mix(wn, facet, .55) + tilt * (level ? .25 : 1.) + .06 * (mid.xyz - .5) + .05 * (fine.xyz - .5));
        float facing = max(dot(N, V), 0.);

        // Snow lies on anything level. The wall is frosted pale where it
        // faces the weather and clear blue where it has sheared or sits back.
        float snow = smoothstep(.5, .78, ln.y + .3 * (mid.a - .5));
        float patches = smoothstep(.2, .85, coarse.r * .75 + mid.g * .25);
        float frost = clamp(snow + (.2 + .4 * patches + .3 * (big.x - .5)) * (1. - .85 * recess) * (1. - .6 * seam) + .08 * (fine.a - .5), .04, 1.);

        // Look into the ice: three steps along the bent ray pick up veils of
        // trapped air and the strata it was laid down in.
        vec3 R = refract(-V, N, .76);
        float veil = 0.;
        for (int k = 1; k <= 3; k++) {
          vec3 q = lp + R * (2.4 * float(k));
          veil += texture(grain, q * vec3(.034, .013, .034) + .21 * float(k)).r / float(k);
        }
        veil /= 1.83;
        float band = texture(grain, vec3(lp.y * .027 + .05 * coarse.g, lp.x * .0016, .4)).b;
        float deep = clamp(.25 + .6 * recess + .22 * (band - .4) + .5 * (veil - .5), 0., 1.);
        vec3 body = mix(vec3(.13, .5, .7), vec3(.006, .09, .28), deep);

        // Light arriving through the ice: the sky above, and whatever the
        // music has lit inside.
        float lift = smoothstep(-4., 46., lp.y);
        vec3 through = (zenith * 1.9 + horizon * .5 + aurora * .35) * (.3 + .7 * lift);
        vec3 inner = vec3(0.);
        for (int i = 0; i < ${GLOWS}; i++) {
          vec3 d = wp - glowAt[i].xyz;
          float r = glowAt[i].w;
          float near = 1. / (1. + dot(d, d) / (r * r));
          inner += glowLight[i] * near * near * (.4 + 1.2 * veil);
        }
        // Bass lights a seam in the ice that climbs with the note. It is
        // strongest in front of the camera and runs out along the wall.
        float along = (lp.x - focus.x) / (focus.y * 1.2);
        float near = .2 + .8 * exp(-along * along);
        for (int i = 0; i < ${STRATA}; i++) {
          float wave = 2.5 * sin(lp.x * .045 + float(i) * 2.1 + clock * .2) + 7. * (coarse.b - .5);
          float off = (lp.y - strata[i].x - wave) / strata[i].y;
          float fibre = texture(grain, vec3(lp.x * .011 + clock * .003, lp.y * .11, .3 + .21 * float(i))).r;
          inner += strataLight[i] * (exp(-off * off * 2.5) + .3 * exp(-off * off * .3)) * (.25 + 1.5 * fibre * veil) * near;
        }
        // The lamp, turning somewhere inside.
        vec3 toLamp = wp - lampPos;
        float reach = length(toLamp);
        float sweep = pow(max(0., abs(dot(toLamp / reach, lampDir))), 6.);
        vec3 lamp = LAMP * lampPower * (.25 + 2.6 * sweep) / (1. + reach * reach * mix(.006, .0035, lampFree));
        lamp *= mix(lampInside, .7, lampFree) * (.4 + .9 * veil);
        inner += vec3(.06, .34, .7) * ambient * (.3 + .7 * deep) * (.2 + .8 * veil);

        // Lamplight keeps its warmth through the ice rather than turning green.
        vec3 col = body * (through * (.5 + .9 * (1. - deep)) + inner) + lamp * mix(vec3(.5, .42, .34), body, .35);

        // The surface: frost and snow take the light of the sky, with the
        // brightest part of it as a soft key from over the water.
        vec3 sky = skyLight(N);
        float key = pow(max(dot(N, normalize(vec3(-.45, .52, .73))), 0.), 1.4);
        // The last of the day still reaches the top of the wall.
        vec3 keyLight = (horizon * 1.1 + zenith * .4) * (1. - .6 * night) + dusk * 1.3 * lift * lift + aurora * .4;
        float shade = (.5 + .5 * smoothstep(-.3, .9, N.y)) * (1. - .7 * recess) * (1. - .35 * seam);
        vec3 pale = vec3(.76, .85, .94);
        vec3 surface = pale * (sky * 1.15 + keyLight * key * 1.7) * shade;
        // Wet, hard ice throws back a glint of the brightest sky.
        vec3 halfway = normalize(V + normalize(vec3(-.45, .52, .73)));
        float glint = pow(max(dot(N, halfway), 0.), 70.) * (1. - .7 * snow);
        surface += pale * LAMP * lampPower * lampFree * 1.2 * beamAt(wp) * max(0., dot(N, -toLamp / reach));
        col = mix(col, surface + .3 * body * inner, frost) + keyLight * glint * .9;

        #ifdef SLAB
        // A slab in front of the bay shows what stands behind it, blurred by
        // however cloudy the ice still is.
        vec2 st = gl_FragCoord.xy / screen + N.xy * .012;
        float lod = 5.4 * (1. - clarity);
        vec3 behind = mix(textureLod(interior, st, lod).rgb, textureLod(interior, st, lod + 1.5).rgb, .4);
        float clear = pane * (.1 + .55 * clarity) * (1. - .6 * frost) * (1. - mirror) * (.5 + .5 * veil)
          * (1. - smoothstep(.55, 1., abs(wp.x) / ${SHELF.bay.toFixed(1)})) * (1. - smoothstep(34., 54., wp.y));
        col = mix(col, behind * vec3(.66, .93, 1.), clear);
        #endif

        // Glancing rays reflect the sky. Flecks of frost flash on the hats.
        float fresnel = .02 + .98 * pow(clamp(1. - facing, 0., 1.), 5.);
        vec3 bounce = reflect(-V, N);
        vec3 env = mix(horizon, zenith * 1.4, smoothstep(-.1, .6, bounce.y)) + aurora * (.35 + .65 * smoothstep(0., .7, bounce.y));
        col += env * fresnel * (1. - .6 * frost);
        float fleck = step(.992, fine.r) * step(.6, mid.b) * pow(max(0., dot(reflect(-V, normalize(N + fine.xyz - .5)), vec3(0., .5, .86))), 2.);
        col += vec3(.8, .95, 1.) * (.3 + 7. * glitter) * fleck * (sky.g + .03) * frost * smoothstep(240., 70., length(cameraPosition - wp));

        // The sea darkens the foot of the wall.
        col *= .45 + .55 * smoothstep(-.5, 2.2, wp.y + 1.2 * (mid.r - .5));
        gl_FragColor = vec4(fogged(col, wp), 1.);
      }`,
  });
}

export function createIce(u) {
  const own = {
    glowAt: { value: Array.from({ length: GLOWS }, () => new THREE.Vector4(0, 0, 0, 1)) },
    glowLight: { value: Array.from({ length: GLOWS }, () => new THREE.Color(0, 0, 0)) },
    strata: { value: Array.from({ length: STRATA }, () => new THREE.Vector4(0, 6, 0, 0)) },
    strataLight: { value: Array.from({ length: STRATA }, () => new THREE.Color(0, 0, 0)) },
    glitter: { value: 0 },
    ambient: { value: 0 },
    clarity: { value: 0 },
    lampInside: { value: 0 },
    interior: { value: null },
    screen: { value: new THREE.Vector2(1, 1) },
    focus: { value: new THREE.Vector2(0, 100) },
  };
  const zero = { value: new THREE.Vector3() };
  const shelf = new THREE.Mesh(shelfGeometry(), iceMaterial(u, { ...own, home: zero }, false));
  shelf.frustumCulled = false;
  shelf.layers.enable(1);
  const group = new THREE.Group();
  group.add(shelf);
  const bergs = BERGS.map(([x, z, size], i) => {
    const home = { value: new THREE.Vector3(x, 0, z) };
    const mesh = new THREE.Mesh(bergGeometry(i * 7.3, size), iceMaterial(u, { ...own, home, pane: { value: 0 } }, true));
    mesh.frustumCulled = false;
    group.add(mesh);
    return { mesh, x, z, size, phase: i * 2.4 };
  });
  let blocks = [];
  const lean = new THREE.Quaternion(), turn = new THREE.Euler();
  const pivot = new THREE.Vector3();

  function clear() {
    for (const { mesh } of blocks) {
      group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    blocks = [];
  }

  return {
    group,
    uniforms: own,
    /** Hang this song's slabs on the wall. */
    hang(slabs) {
      clear();
      blocks = slabs.map((slab) => {
        const home = { value: new THREE.Vector3(slab.x, slab.y, slab.z) };
        const pane = { value: slab.kind === "curtain" ? 1 : 0 };
        const mesh = new THREE.Mesh(slabGeometry(slab), iceMaterial(u, { ...own, home, pane }, true));
        mesh.frustumCulled = false;
        group.add(mesh);
        return { slab, mesh };
      });
    },
    /** Put every slab where the song has it at this step. */
    pose(step, sps) {
      for (const { slab, mesh } of blocks) {
        const { drop, out, tip, twist, gone } = fall(slab, (step - slab.step) * sps);
        mesh.visible = !gone;
        if (gone) continue;
        // Tip about the foot of the front face.
        turn.set(tip, twist, 0.6 * twist);
        lean.setFromEuler(turn);
        pivot.set(0, 0, slab.d).applyQuaternion(lean);
        mesh.quaternion.copy(lean);
        mesh.position.set(slab.x - pivot.x, slab.y - drop - pivot.y, slab.z + out + slab.d - pivot.z);
      }
    },
    /** Let the growlers ride the swell and the rings from a calving. */
    float(time, swell, still, rings) {
      const lift = (0.2 + 0.7 * swell) * (1 - 0.85 * still);
      for (const { mesh, x, z, size, phase } of bergs) {
        let y = lift * Math.sin(time * 0.31 + phase);
        for (const ring of rings) {
          const d = Math.hypot(x - ring.x, z - ring.z), front = d - 11 * ring.age;
          y += ring.size * Math.exp(-front * front / (30 + 14 * ring.age)) / (1 + 0.04 * d) * Math.exp(-ring.age * 0.22) * Math.sin(front * 0.7);
        }
        mesh.position.set(x, y - 0.08 * size, z);
        mesh.rotation.set(0.03 * lift * Math.sin(time * 0.27 + phase), phase, 0.03 * lift * Math.cos(time * 0.23 + phase));
      }
    },
    dispose() {
      clear();
      for (const { mesh } of bergs) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
      shelf.geometry.dispose();
      shelf.material.dispose();
    },
  };
}

export const lampAt = new THREE.Vector3(LIGHT.x, LIGHT.lamp, LIGHT.z);
