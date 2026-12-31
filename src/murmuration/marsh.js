import * as THREE from "three";
import { AIR } from "./air.js";
import { CUTOUT, dice, tau } from "./gl.js";
import { ABBEY, COTTAGE, JETTY, channel, fbm, heightAt, noise, shore } from "./ground.js";
import { STANDS } from "./shots.js";
import { createForm, createMatter, createShadow } from "./matter.js";
import { buildHomestead, createDistance, createFlames, plantTrees } from "./props.js";
import { buildAbbey } from "./ruin.js";

export const RINGS = 6; // ripples spreading on the water at once

// The banks. One sheet two metres to the square where the camera works, and
// a coarser one from there to the hills.
function banks(air) {
  const material = new THREE.ShaderMaterial({
    uniforms: air, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float back;
      varying vec3 vWorld, vNormal;
      varying float vBack;
      void main() {
        vWorld = position;
        vNormal = normal;
        vBack = back;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld, vNormal;
      varying float vBack;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 n = normalize(vNormal), view = normalize(cameraPosition - vWorld);
        if (n.y < 0.) n = -n;
        float grain = fbm(vWorld.xz * 1.7), clump = fbm(vWorld.xz * .34 + 5.);
        // Wet mud at the edge, then trodden litter, then sedge and winter
        // grass in tussocks; green and grazed on the islands.
        vec3 mud = vec3(.045, .036, .028) * (.6 + .8 * grain);
        vec3 litter = mix(vec3(.13, .09, .05), vec3(.27, .2, .1), grain);
        vec3 sedge = mix(vec3(.17, .12, .055), vec3(.33, .26, .12), fbm(vWorld.xz * vec2(.9, .25) + clump * 3.));
        vec3 turf = mix(vec3(.075, .09, .03), vec3(.17, .165, .06), clump);
        float dry = smoothstep(.02, .3, vWorld.y + .12 * (clump - .5));
        vec3 albedo = mix(mud, mix(litter, sedge, smoothstep(.35, .6, clump)), dry);
        albedo = mix(albedo, turf, smoothstep(.85, 1.5, vWorld.y) * .85);
        // The heads of the grass lean and catch the light.
        float tuft = noise2(vWorld.xz * 6.) + .5 * noise2(vWorld.xz * 13.);
        n = normalize(n + vec3(noise2(vWorld.xz * 4.) - .5, 0., noise2(vWorld.xz * 4. + 31.) - .5) * .9 * dry);
        albedo *= .62 + .5 * tuft;
        float sunny = sunlit(vWorld);
        vec3 col = lit(albedo, n, vWorld, .25 * dry, sunny);
        col += albedo * uLight * .35 * dry * pow(clamp(dot(-view, uSun), 0., 1.), 3.) * sunny;
        // Mud holds a film of water that mirrors the sky.
        float wet = (1. - dry) * smoothstep(.42, .7, grain + .1) * (1. - uMirror) * smoothstep(.5, .1, vBack * .3);
        vec3 r = reflect(-view, normalize(mix(n, vec3(0., 1., 0.), .85)));
        col += clearSky(vec3(r.x, abs(r.y), r.z), 1.) * wet * (.03 + .3 * pow(clamp(1. - view.y, 0., 1.), 4.));
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
  const sheet = (columns, rows, at, sink) => {
    const geometry = new THREE.PlaneGeometry(1, 1, columns, rows);
    const p = geometry.attributes.position, back = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const [x, z] = at(p.getX(i) * 2, p.getY(i) * 2);
      const water = shore(x, z);
      p.setXYZ(i, x, heightAt(x, z, water) - sink(x, z), z);
      back[i] = -water;
    }
    geometry.setAttribute("back", new THREE.BufferAttribute(back, 1));
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, material);
  };
  const near = sheet(380, 360, (u, v) => [u * 380, -140 - v * 340], () => 0);
  const spread = (u, reach) => Math.sign(u) * reach * Math.abs(u) ** 2.1;
  const far = sheet(260, 260, (u, v) => [spread(u, 3600), -140 - spread(v, 3600)],
    (x, z) => (Math.abs(x) < 366 && Math.abs(z + 140) < 326 ? 1.6 : 0));
  return [near, far];
}

// Still water. It shows the mirrored pass, pulled about by ripples and drawn
// out towards the eye as real reflections are; ruffled where a breath of
// wind reaches it; and ringed where the bass lands.
function water(air, mirror, rings) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, uReflection: { value: mirror.texture }, uMirrorMatrix: { value: mirror.matrix }, uRings: rings },
    vertexShader: /* glsl */`
      uniform mat4 uMirrorMatrix;
      varying vec3 vWorld;
      varying vec4 vMirror;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        vMirror = uMirrorMatrix * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform sampler2D uReflection;
      uniform vec4 uRings[${RINGS}]; // where, how old in seconds, how strong
      varying vec3 vWorld;
      varying vec4 vMirror;
      void main() {
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 view = toEye / dist;
        vec2 p = vWorld.xz;
        float t = uMist.w, fade = 1. / (1. + dist * .012);
        float ruffle = smoothstep(.5, .72, fbm(p * vec2(.009, .021) + vec2(t * .008, 0.)));
        vec2 fine = texture2D(uNoise, p * .075 + vec2(t * .009, t * .005)).rg + texture2D(uNoise, p * .19 - vec2(t * .014, t * .008)).gb
          + .6 * texture2D(uNoise, p * .51 + vec2(-t * .02, t * .017)).ar - 1.3;
        vec2 swell = vec2(noise2(p * .16 + vec2(t * .16, 0.)), noise2(p * .16 + vec2(9., t * .13))) - .5;
        vec2 slope = fine * mix(.011, .085, ruffle) * fade + swell * .022;
        for (int i = 0; i < ${RINGS}; i++) {
          vec4 r = uRings[i];
          if (r.w < .004) continue;
          vec2 out_ = p - r.xy;
          float d = length(out_), front = d - r.z * 9.;
          float wave = sin(front * 1.5) * exp(-front * front * .035) * r.w * smoothstep(0., 3., d) * exp(-r.z * .55);
          slope += out_ / max(d, .1) * wave * .075;
        }
        vec3 n = normalize(vec3(slope.x, 1., slope.y));
        vec2 uv = vMirror.xy / vMirror.w;
        float grazing = 1. - clamp(view.y, 0., 1.);
        vec2 pull = vec2(slope.x * .5, slope.y * 1.9 + abs(slope.x) * .9) * (.25 + .75 * grazing) / (1. + dist * .004);
        float soft = 1.2 + 2.6 * ruffle;
        vec3 seen = textureLod(uReflection, uv + pull, soft * .5).rgb * .55
          + textureLod(uReflection, uv + pull * vec2(.6, 1.7), soft).rgb * .28 + textureLod(uReflection, uv + pull * vec2(1.3, 2.7), soft + .6).rgb * .17;
        float cosine = clamp(dot(n, view), 0., 1.);
        float fresnel = .021 + .979 * pow(1. - cosine, 4.2);
        // Peat water: brown where the light gets down, black where it doesn't.
        vec3 depth = vec3(.016, .013, .008) * (skylight(vec3(0., 1., 0.)) * 1.5 + uLight * .12 * max(uSun.y * 3., 0.));
        vec3 col = mix(depth, seen, min(1., fresnel + .1));
        // The sun's path across the ruffled parts.
        vec3 ray = reflect(-view, normalize(vec3(slope.x * 1.8, 1., slope.y * 1.8)));
        float along = max(dot(ray, uSun), 0.);
        col += uLight * (pow(along, 2200.) * 22. + pow(along, 260.) * .7) * (.12 + .88 * ruffle) * sunlit(vWorld);
        col += lamplight(vWorld, n) * .02;
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000).rotateX(-Math.PI / 2), material);
  sheet.renderOrder = 1;
  return sheet;
}

// One reed: a stem, blades that spring from it and fold over, and a plume.
// It is flat, and turns about its own stem to face the eye. `position.x` is
// half a width, `y` the height along the stem and `z` how far it leans out,
// all as fractions of its height. The plume is a wide strip that the shader
// combs into feathers.
function reedShape(fine) {
  const points = [], parts = [], faces = [];
  const add = (x, y, z, part, across, along) => {
    points.push(x, y, z);
    parts.push(part, across, along);
    return points.length / 3 - 1;
  };
  const strip = (count, at, part) => {
    let last;
    for (let i = 0; i <= count; i++) {
      const [w, y, z] = at(i / count);
      const pair = [add(-w, y, z, part, -1, i / count), add(w, y, z, part, 1, i / count)];
      if (last) faces.push(last[0], last[1], pair[0], pair[0], last[1], pair[1]);
      last = pair;
    }
  };
  // From across the water a reed is a stem, three blades and a plume.
  const blades = [[0.2, 1, 0.3], [0.36, -1, 0.36], [0.5, 1, 0.34], [0.63, -1, 0.28], [0.75, 1, 0.2]];
  strip(fine ? 5 : 1, (t) => [0.0026 * (1 - 0.55 * t), t * 0.9, 0], 0);
  (fine ? blades : blades.slice(1, 4)).forEach(([from, side, long]) =>
    strip(fine ? 5 : 2, (t) => [0.0052 * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.08)) ** 0.7 + 0.0002, from + long * (0.95 * t - 0.86 * t * t), side * (0.01 + long * 0.78 * t)], 1));
  strip(fine ? 7 : 3, (t) => [0.03 * Math.sin(Math.PI * (0.06 + 0.93 * t)) ** 0.75 + 0.0006, 0.83 + 0.21 * t - 0.115 * t * t, 0.16 * t * t], 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("part", new THREE.Float32BufferAttribute(parts, 3));
  geometry.setIndex(faces);
  return geometry;
}

// Nothing grows where people have kept it clear, nor right in the camera's way.
function clear(x, z) {
  if (STANDS.some(([sx, sz, r]) => Math.hypot(x - sx, z - sz) < r)) return true;
  const dx = x - ABBEY.x - 6, dz = z - ABBEY.z - 4;
  if (Math.hypot(dx, dz) < 29) return true;
  if (Math.hypot(x - COTTAGE.x, z - COTTAGE.z - 2) < 13) return true;
  const [fx, fz] = JETTY.from, [tx, tz] = JETTY.to;
  const t = Math.max(-0.4, Math.min(1.1, ((x - fx) * (tx - fx) + (z - fz) * (tz - fz)) / ((tx - fx) ** 2 + (tz - fz) ** 2)));
  return Math.hypot(x - fx - (tx - fx) * t, z - fz - (tz - fz) * t) < 1.7;
}
// How thick the reeds stand: a dense wall from the water's edge back, thinning
// into the shallows and giving out inland.
function growth(water, x, z) {
  const back = -water;
  const patch = fbm(x / 13, z / 13);
  if (back < 0) return Math.max(0, 1 - water / 3.4) ** 2 * (patch > 0.46 ? 0.6 : 0.16);
  return Math.min(1, 0.35 + back / 3) * THREE.MathUtils.smoothstep(patch, 0.2 + back * 0.006, 0.44 + back * 0.006) * (1 - 0.75 * THREE.MathUtils.smoothstep(back, 16, 52));
}
const tallAt = (x, z) => 0.62 + 0.55 * noise(x / 17, z / 17) + 0.3 * noise(x / 5, z / 5);

const REED_LIGHT = /* glsl */`
  // Winter reed: straw stems, paler blades, and plumes that take the light
  // like down when the sun is behind them.
  vec3 reedColour(vec3 world, float up, float tone, float plume, float thin) {
    vec3 view = normalize(world - cameraPosition);
    vec3 albedo = mix(mix(vec3(.2, .135, .06), vec3(.42, .31, .145), tone), vec3(.36, .265, .18), plume);
    // Sedge and rush among the reed, in drifts.
    float drift = noise2(world.xz * .024 + 4.) * .7 + noise2(world.xz * .09) * .35;
    albedo *= mix(vec3(1.), vec3(.5, .66, .56), smoothstep(.48, .74, drift));
    float ahead = clamp(dot(view, uSun), 0., 1.);
    float deep = mix(.1, 1., smoothstep(0., .8, up));
    float sun = sunlit(world);
    vec3 light = skylight(vec3(0., .55, 0.) - view * .6) * deep * 1.25;
    light += uLight * .3183 * sun * deep * (.34 + .5 * (1. - ahead) + thin * (1.1 * pow(ahead, 3.) + 3.2 * pow(ahead, 24.)));
    light += lamplight(world, -view) * .3183 * (.4 + .6 * up);
    return albedo * light;
  }`;

function reeds(air, count) {
  const rng = dice(5117);
  // Two kinds: whole ones near where the camera stands, plainer ones elsewhere.
  const kinds = [{ roots: [], traits: [] }, { roots: [], traits: [] }];
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 14; tries++) {
    // Thickest along the channel, where the camera goes.
    let x, z;
    if (rng() < 0.62) {
      z = 128 - 200 * rng();
      const [centre, half] = channel(z);
      x = centre + (rng() < 0.5 ? -1 : 1) * (half - 5 + 34 * rng() ** 1.7);
    } else {
      const away = 14 + 190 * rng() ** 0.9, bearing = rng() * tau;
      x = -8 + away * Math.cos(bearing);
      z = 18 + away * Math.sin(bearing);
    }
    const water = shore(x, z);
    if (rng() > growth(water, x, z) || clear(x, z)) continue;
    const away = Math.hypot(x + 3, z - 60);
    const kind = kinds[STANDS.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 15) ? 0 : 1];
    kind.roots.push(x, Math.max(-0.35, heightAt(x, z, water)), z, (1.75 + 0.9 * rng()) * tallAt(x, z) * (water > 0 ? 0.82 : 1));
    // Farther stalks stand for several: wider, so that the bed keeps its weight.
    kind.traits.push(rng() * tau, rng(), 1 + Math.min(3, away / 70), rng());
    placed++;
  }
  const material = new THREE.ShaderMaterial({
    uniforms: air, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform vec4 uMist;
      uniform float uPixel;
      attribute vec4 root, trait;
      attribute vec3 part;
      varying vec3 vWorld;
      varying vec4 vPart;
      varying float vUp, vTone, vNear;
      void main() {
        float tall = root.w, y = position.y;
        vec2 lean = vec2(cos(trait.x), sin(trait.x));
        // Blades point all ways; plumes stream downwind.
        if (part.x > 1.5) lean = normalize(vec2(-.95, .3) + lean * .45);
        // A light wind from the right; every stand answers a little late.
        float t = uMist.w;
        float gust = .5 + .5 * sin(t * .62 + root.x * .05 + root.z * .035) + .22 * sin(t * 2.3 + trait.y * 6.283 + root.x * .5);
        vec2 wind = vec2(-.93, .3) * (.03 + .085 * gust) * y * y;
        vec3 world = root.xyz + vec3(lean.x * position.z + wind.x, y, lean.y * position.z + wind.y) * tall
          + vec3(cos(trait.y * 40.), 0., sin(trait.y * 40.)) * .17 * y * y * tall * trait.w;
        vec4 eye = viewMatrix * vec4(world, 1.);
        float half_ = position.x * tall * trait.z;
        float pixels = abs(half_) * uPixel / max(.1, -eye.z);
        eye.x += half_ * max(1., .5 / max(pixels, 1e-4));
        vWorld = world;
        vPart = vec4(part, trait.y);
        vUp = y;
        vTone = trait.w;
        vNear = smoothstep(46., 12., -eye.z);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${REED_LIGHT}
      varying vec3 vWorld;
      varying vec4 vPart;
      varying float vUp, vTone, vNear;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        float plume = step(1.5, vPart.x), across = abs(vPart.y), dark = 1.;
        if (plume > .5) {
          // Combed into strands that part towards the edge and the tip.
          float strand = noise2(vec2(vPart.y * 9. + vPart.z * 5., vPart.z * 7. + vPart.w * 90.)) * .6 + noise2(vec2(vPart.y * 23. + vPart.z * 9., vPart.z * 15. + vPart.w * 50.)) * .5;
          if (strand < mix(-.1, .95, across) * mix(.72, 1., vNear) - .02) discard;
          dark = .62 + .6 * strand;
        } else dark = .8 + .2 * across;
        float thin = plume > .5 ? 1.25 : vPart.x > .5 ? .62 : .12;
        gl_FragColor = vec4(inMist(reedColour(vWorld, vUp, vTone, plume, thin) * dark, vWorld), 1.);
      }`,
  });
  return kinds.map(({ roots, traits }, i) => {
    const geometry = reedShape(i === 0);
    geometry.setAttribute("root", new THREE.InstancedBufferAttribute(new Float32Array(roots), 4));
    geometry.setAttribute("trait", new THREE.InstancedBufferAttribute(new Float32Array(traits), 4));
    return new THREE.InstancedMesh(geometry, material, roots.length / 4);
  });
}

// Beyond the nearest banks the beds are made of cards of this: a stand of
// reeds drawn once, with how far up each stroke belongs kept in the colour.
function standTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const rng = dice(1489);
  ctx.lineCap = "round";
  for (let i = 0; i < 330; i++) {
    const x = rng() * 1024, tall = 90 + 118 * rng() + 34 * rng() ** 3, lean = (rng() - 0.62) * 40;
    const tone = Math.floor(120 + 135 * rng());
    ctx.strokeStyle = `rgb(${tone}, 0, 0)`;
    for (const shift of [0, 1024, -1024]) {
      const top = [x + lean + shift, 256 - tall];
      ctx.lineWidth = 1 + 0.9 * rng();
      ctx.beginPath();
      ctx.moveTo(x + shift, 258);
      ctx.quadraticCurveTo(x + shift + lean * 0.2, 256 - tall * 0.55, ...top);
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const at = 0.25 + 0.18 * k + 0.08 * rng(), side = rng() < 0.5 ? -1 : 1, long = 16 + 22 * rng();
        const lx = x + shift + lean * at * at, ly = 256 - tall * at;
        ctx.lineWidth = 0.8 + 0.9 * rng();
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx + side * long * 0.5, ly - long * 0.75, lx + side * long, ly - long * 0.2 + 10 * rng());
        ctx.stroke();
      }
      if (i % 4 === 3) continue;
      ctx.strokeStyle = `rgb(${tone}, 255, 0)`;
      for (let k = 0; k < 14; k++) {
        const t = k / 14;
        ctx.lineWidth = 2.2 * (1 - t) + 0.6;
        ctx.beginPath();
        ctx.moveTo(top[0] - 16 * t * t, top[1] + 20 * t - 7);
        ctx.lineTo(top[0] - 3 - 17 * t + 5 * rng(), top[1] + 20 * t - 3);
        ctx.stroke();
      }
      ctx.strokeStyle = `rgb(${tone}, 0, 0)`;
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

function stands(air, count) {
  const rng = dice(8803);
  const roots = new Float32Array(count * 4), traits = new Float32Array(count * 4);
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 12; tries++) {
    const away = 24 + 900 * rng() ** 1.5, bearing = rng() * tau;
    const x = -8 + away * Math.cos(bearing), z = 20 + away * Math.sin(bearing) * (Math.sin(bearing) > 0 ? 0.3 : 1);
    const water = shore(x, z);
    if (rng() > growth(water, x, z) * 1.2 || clear(x, z)) continue;
    roots.set([x, Math.max(-0.3, heightAt(x, z, water)) - 0.08, z, (2.1 + 0.8 * rng()) * tallAt(x, z) * (water > 0 ? 0.8 : 1)], placed * 4);
    traits.set([(3.4 + 2.6 * rng()) * (1 + away / 700), rng(), rng() < 0.5 ? -1 : 1, rng()], placed * 4);
    placed++;
  }
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  geometry.setAttribute("root", new THREE.InstancedBufferAttribute(roots, 4));
  geometry.setAttribute("trait", new THREE.InstancedBufferAttribute(traits, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air, uStand: { value: standTexture() } }, side: THREE.DoubleSide, ...CUTOUT,
    vertexShader: /* glsl */`
      uniform vec4 uMist;
      attribute vec4 root, trait;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vTone, vNear, vFar, vSteep, vSide;
      void main() {
        vec3 foot = root.xyz;
        vec2 toEye = normalize(cameraPosition.xz - foot.xz + vec2(1e-3));
        // Not quite square to the eye, each its own way, or they'd fall into rows.
        float askew = (fract(trait.w * 7.31) - .5) * 1.5;
        toEye = mat2(cos(askew), -sin(askew), sin(askew), cos(askew)) * toEye;
        vec3 across = vec3(-toEye.y, 0., toEye.x);
        float t = uMist.w;
        float gust = .5 + .5 * sin(t * .62 + foot.x * .05 + foot.z * .035);
        // Seen from above, a card leans back to go on facing the eye, so a
        // bed keeps its nap instead of showing its edges.
        float steep = clamp((cameraPosition.y - foot.y) / distance(cameraPosition, foot), 0., 1.);
        vec3 rise = normalize(vec3(0., 1., 0.) - vec3(toEye.x, 0., toEye.y) * steep * 1.7);
        vec3 world = foot + across * position.x * trait.x * (1. + .5 * steep) + rise * position.y * root.w * (1. + .5 * steep)
          + vec3(-.93, 0., .3) * (.06 + .2 * gust) * position.y * position.y;
        vWorld = world;
        vSteep = steep;
        vSide = position.x * 2.;
        vUv = vec2(trait.y + uv.x * trait.z * trait.x / 9., uv.y);
        vTone = trait.w;
        float far = distance(cameraPosition, foot);
        vNear = smoothstep(16., 44., far);
        vFar = smoothstep(110., 420., far);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      ${REED_LIGHT}
      uniform sampler2D uStand;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vTone, vNear, vFar, vSteep, vSide;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec4 t = texture2D(uStand, vUv);
        // Far beds close up towards the foot; cards give way to single
        // stalks close to.
        float cover = t.a * 1.5 + vFar * (1.1 - 1.7 * vUv.y) + .8 * smoothstep(.3, 0., vUv.y);
        cover += .5 * smoothstep(.22, 0., vUv.y);
        // From above, a card has no foot and no ends: only tops, thinning out.
        float above = smoothstep(.12, .4, vSteep), torn = noise2(vWorld.xz * 2.3) * .5;
        cover -= above * (1.5 * smoothstep(.42 + torn * .4, .02, vUv.y) + 1.6 * smoothstep(.5 + torn, 1., abs(vSide)));
        cover = smoothstep(.34, .72, cover) * vNear;
        if (cover < .05) discard;
        float tone = clamp(mix(t.r / max(t.a, .1), .7, vFar * .6) * .7 + .5 * vTone - .1, 0., 1.);
        float plume = t.g / max(t.a, .1) * smoothstep(.3, .6, vUv.y);
        gl_FragColor = vec4(inMist(reedColour(vWorld, vUv.y, tone, plume, .4 + .8 * plume), vWorld), cover);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, placed);
  mesh.frustumCulled = false;
  return mesh;
}

/** Everything that stays put. `mirror` is the reflected pass the water shows. */
export function createMarsh(renderer, scene, air, mirror) {
  const hearth = { value: 0 }, rings = { value: Array.from({ length: RINGS }, () => new THREE.Vector4()) };
  const matter = createMatter(air, { uHearth: hearth });
  const stone = createForm(), wood = createForm();
  buildAbbey(stone);
  buildHomestead(wood);
  const solid = [stone, wood].map((form) => new THREE.Mesh(form.geometry(), matter));
  const trees = plantTrees(matter);
  const plants = [...reeds(air, 78000), stands(air, 46000)], counts = plants.map((mesh) => mesh.count);
  const pool = water(air, mirror, rings);
  const still = [...banks(air), ...createDistance(air), ...solid, ...trees, ...plants, createFlames(air)];
  for (const mesh of still) mesh.frustumCulled = false;
  scene.add(...still, pool);
  const shadow = createShadow(renderer, air);
  for (const mesh of [...solid, ...trees]) shadow.cast(mesh);
  // Plants are placed in no order, so any prefix of them is a thinner marsh.
  const thin = (share) => plants.forEach((mesh, i) => { mesh.count = Math.round(counts[i] * share); });
  let share = 1;
  return {
    shadow, rings, hearth,
    set plants(value) { share = value; },
    // The water can't appear in its own reflection, and a mirrored reed
    // doesn't need its every neighbour.
    mirrored(on) {
      pool.visible = !on;
      thin(on ? share * 0.6 : share);
    },
    dispose: () => shadow.dispose(),
  };
}
