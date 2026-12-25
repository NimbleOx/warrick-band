import * as THREE from "three";
import { AIR, dice } from "./air.js";
import { TOWER, TREE, fbm, heightAt, noise } from "./ground.js";
import { SUN_AZIMUTH } from "./wheel.js";

const tau = Math.PI * 2;

// The banks: a sheet that is finest round the channel where the camera
// works. Seen from above it is the top of the reed beds, combed by the wind.
function banks(air) {
  const size = 320;
  const spread = (u, reach) => Math.sign(u) * reach * Math.abs(u) ** 2.2;
  const geometry = new THREE.PlaneGeometry(2, 2, size, size);
  const at = geometry.attributes.position;
  const lift = new Float32Array(at.count);
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i), v = at.getY(i);
    const x = spread(u, 1500), z = 30 + (v > 0 ? spread(v, 420) : spread(v, 1650));
    const ground = heightAt(x, z);
    at.setXYZ(i, x, ground, z);
    lift[i] = Math.min(1, Math.max(0, ground * 5));
  }
  geometry.setAttribute("bed", new THREE.BufferAttribute(lift, 1));
  geometry.computeVertexNormals();
  const material = new THREE.ShaderMaterial({
    uniforms: air.uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float bed;
      varying vec3 vWorld, vNormal;
      varying float vBed;
      void main() {
        vWorld = position;
        vNormal = normal;
        vBed = bed;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld, vNormal;
      varying float vBed;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 n = normalize(vNormal);
        if (n.y < 0.) n = -n;
        float grain = fbm(vWorld.xz * .9);
        // Wet peat at the water's edge, dry litter above, straw where the
        // sheet stands in for a reed bed.
        vec3 mud = vec3(.022, .018, .014) * (.6 + .8 * grain);
        float combed = fbm(vWorld.xz * vec2(.5, .11) + 3. * fbm(vWorld.xz * .03));
        vec3 straw = mix(vec3(.2, .14, .07), vec3(.46, .35, .17), combed) * (.6 + .5 * fbm(vWorld.xz * .06));
        float reed = smoothstep(.15, .85, vBed);
        vec3 albedo = mix(mud, straw, reed);
        // Reed tops take the low sun whichever way the ground faces.
        float sun = max(dot(n, uSun), 0.) + reed * (.32 + .5 * pow(max(dot(normalize(vWorld - cameraPosition), uSun), 0.), 2.));
        vec3 col = albedo * (uAmbient * .8 + uLight * sun);
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
  return new THREE.Mesh(geometry, material);
}

// Still water. It shows the mirrored pass, pulled about by small ripples
// and smeared downwards as real reflections are, with ruffled patches
// where a breath of wind reaches it and the sun's glitter path across them.
function water(air, mirror) {
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, uReflection: { value: mirror.texture }, uMirrorMatrix: { value: mirror.matrix } },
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
      varying vec3 vWorld;
      varying vec4 vMirror;
      void main() {
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 view = toEye / dist;
        vec2 p = vWorld.xz;
        float t = uMist.w;
        float ruffle = smoothstep(.42, .7, fbm(p * .011 + vec2(t * .004, 0.)));
        vec2 fine = texture2D(uNoise, p * .09 + vec2(t * .011, t * .006)).rg + texture2D(uNoise, p * .23 - vec2(t * .017, t * .009)).gb - 1.;
        vec2 swell = texture2D(uNoise, p * .013 + t * .003).rg - .5;
        vec2 slope = fine * mix(.012, .075, ruffle) + swell * .02;
        vec3 n = normalize(vec3(slope.x, 1., slope.y));

        // Reflections stretch towards the eye far more than they spread sideways.
        vec2 uv = vMirror.xy / vMirror.w;
        float grazing = 1. - max(view.y, 0.);
        vec2 pull = vec2(slope.x * .6, slope.y * 2.2 + abs(slope.x) * 1.4) * (.25 + .75 * grazing) * min(1., 9. / (dist * .06 + 1.));
        vec3 seen = texture2D(uReflection, uv + pull).rgb * .62 + texture2D(uReflection, uv + pull * vec2(.4, 1.9)).rgb * .38;
        seen = min(seen, vec3(5.));

        float fresnel = .16 + .84 * pow(1. - max(dot(n, view), 0.), 3.4);
        vec3 depth = vec3(.012, .02, .022) + uAmbient * vec3(.03, .05, .05);
        vec3 col = mix(depth, seen, fresnel);
        // The glitter path: only ruffled water is rough enough to carry it.
        vec3 mirror = reflect(-view, normalize(vec3(slope.x * 2.4, 1., slope.y * 2.4)));
        float glint = pow(max(dot(mirror, uSun), 0.), 1100.) * 16. + pow(max(dot(mirror, uSun), 0.), 140.) * .22;
        col += uLight * uDisc * glint * (.25 + .75 * ruffle);
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), material);
  sheet.renderOrder = 1;
  return sheet;
}

// One reed: a stem, three leaves and a seed head. It is flat and turns to
// face the camera about its own stem. `position.x` is half a width,
// `position.y` the height along the stem and `position.z` how far a leaf
// or the plume leans away from it, all as fractions of the reed's height.
function reedShape() {
  const points = [], parts = [], faces = [];
  const add = (x, y, z, part) => {
    points.push(x, y, z);
    parts.push(part);
    return points.length / 3 - 1;
  };
  const strip = (count, at, part) => {
    let last;
    for (let i = 0; i <= count; i++) {
      const [w, y, z] = at(i / count);
      const pair = [add(-w, y, z, part), add(w, y, z, part)];
      if (last) faces.push(last[0], last[1], pair[0], pair[0], last[1], pair[1]);
      last = pair;
    }
  };
  strip(5, (t) => [0.0034 * (1 - 0.6 * t), t * 0.9, 0], 0);
  [[0.3, 1], [0.48, -1], [0.66, 1]].forEach(([from, side]) =>
    strip(4, (t) => [0.0046 * Math.sin(Math.PI * Math.min(1, t + 0.1)) + 0.0004, from + 0.3 * t - 0.2 * t * t, side * (0.03 + 0.24 * t)], 1));
  strip(5, (t) => [0.0085 * Math.sin(Math.PI * (0.06 + 0.92 * t)) ** 0.7 + 0.0006, 0.84 + 0.22 * t - 0.09 * t * t, 0.005 + 0.13 * t * t], 2);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("part", new THREE.Float32BufferAttribute(parts, 1));
  geometry.setIndex(faces);
  return geometry;
}

function reeds(air, count, frame) {
  const rng = dice(5117);
  const roots = new Float32Array(count * 4), traits = new Float32Array(count * 4);
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 30; tries++) {
    // Thickest round the channel, thinning out to where the banks take over.
    const away = 4 + 170 * rng() ** 1.7, bearing = rng() * tau;
    const x = -5 + away * Math.cos(bearing), z = 30 + away * Math.sin(bearing) * (Math.sin(bearing) > 0 ? 0.62 : 1);
    const ground = heightAt(x, z);
    if (ground < -0.28 * rng()) continue;
    // Reeds grow in stands, with gaps.
    if (fbm(x / 9, z / 9) < 0.3 + 0.25 * rng()) continue;
    const edge = Math.min(1, ground * 2.2 + 0.25);
    roots.set([x, Math.max(-0.1, ground), z, (1.75 + 1.45 * rng() * rng() + 0.6 * noise(x / 14, z / 14)) * (0.7 + 0.3 * edge)], placed * 4);
    // Further stalks stand for several: wider, so the bed keeps its weight.
    traits.set([rng() * tau, rng(), 1 + away / 55, rng()], placed * 4);
    placed++;
  }
  const geometry = reedShape();
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, uPixel: frame.pixel },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform vec4 uMist;
      uniform float uPixel;
      attribute vec4 root, trait;
      attribute float part;
      varying vec3 vWorld;
      varying float vPart, vUp, vCover, vTone;
      void main() {
        float tall = root.w;
        float y = position.y;
        vec2 lean = vec2(cos(trait.x), sin(trait.x));
        // A light wind from the right; every stand answers a little late.
        float t = uMist.w;
        float gust = .5 + .5 * sin(t * .55 + root.x * .045 + root.z * .03) + .25 * sin(t * 2.1 + trait.y * 6.283 + root.x * .5);
        vec2 wind = vec2(-.9, .35) * (.035 + .075 * gust) * y * y;
        vec3 world = vec3(root.x, root.y, root.z) + vec3(lean.x * position.z + wind.x, y, lean.y * position.z + wind.y) * tall
          + vec3(lean.x, 0., lean.y) * .3 * y * y * tall * (trait.w - .5);
        vec4 eye = viewMatrix * vec4(world, 1.);
        float half_ = position.x * tall * trait.z;
        float pixels = abs(half_) * uPixel / max(.1, -eye.z);
        // Never thinner than a pixel, so a far bed is solid and doesn't sparkle.
        float grow = max(1., .5 / max(pixels, 1e-4));
        vCover = 1.;
        eye.x += half_ * grow;
        vWorld = world;
        vPart = part;
        vUp = y;
        vTone = trait.w;
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld;
      varying float vPart, vUp, vCover, vTone;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 view = normalize(vWorld - cameraPosition);
        // Winter reed: straw stems, paler leaves, and seed heads that take
        // the light like down when the sun is behind them.
        vec3 stem = mix(vec3(.13, .095, .05), vec3(.3, .22, .1), vTone);
        vec3 albedo = vPart < .5 ? stem : vPart < 1.5 ? stem * vec3(1.2, 1.18, 1.05) : vec3(.36, .27, .2);
        float through = pow(max(dot(view, uSun), 0.), 2.5);
        float thin = vPart < .5 ? .12 : vPart < 1.5 ? .5 : 1.7;
        float open = .16 + .84 * smoothstep(.0, .85, vUp);
        vec3 col = albedo * open * (uAmbient * .55 + uLight * (.14 + .22 * (1. - through) + thin * through * .8));
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, placed);
  geometry.setAttribute("root", new THREE.InstancedBufferAttribute(roots, 4));
  geometry.setAttribute("trait", new THREE.InstancedBufferAttribute(traits, 4));
  mesh.frustumCulled = false;
  return mesh;
}

// A stand of reeds drawn once: stems, a few leaves and nodding seed heads.
// Beyond the nearest banks the beds are made of cards of it.
function standTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const rng = dice(1489);
  ctx.strokeStyle = ctx.fillStyle = "#fff";
  ctx.lineCap = "round";
  for (let i = 0; i < 96; i++) {
    const x = rng() * 512, tall = 110 + 130 * rng() * rng() + 30 * rng(), lean = (rng() - 0.4) * 34;
    const top = [x + lean, 256 - tall];
    ctx.lineWidth = 1.1 + 1.3 * rng();
    ctx.globalAlpha = 0.75 + 0.25 * rng();
    for (const shift of [0, 512, -512]) {
      ctx.beginPath();
      ctx.moveTo(x + shift, 258);
      ctx.quadraticCurveTo(x + shift + lean * 0.2, 256 - tall * 0.55, top[0] + shift, top[1]);
      ctx.stroke();
      // Leaves leave the stem upwards and fall away.
      for (let k = 0; k < 3; k++) {
        const at = 0.3 + 0.2 * k + 0.1 * rng(), side = rng() < 0.5 ? -1 : 1, long = 18 + 22 * rng();
        const lx = x + shift + lean * at * at, ly = 256 - tall * at;
        ctx.lineWidth = 0.9 + rng();
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(lx + side * long * 0.5, ly - long * 0.6, lx + side * long, ly - long * 0.15 + 8 * rng());
        ctx.stroke();
      }
      if (i % 3) {
        // The plume hangs to leeward in a dozen strokes.
        for (let k = 0; k < 12; k++) {
          const t = k / 12;
          ctx.lineWidth = 2.6 * (1 - t) + 0.7;
          ctx.beginPath();
          ctx.moveTo(top[0] + shift - 9 * t * t * 2, top[1] + 22 * t - 6);
          ctx.lineTo(top[0] + shift - 4 - 16 * t + 5 * rng(), top[1] + 22 * t + 3 - 6);
          ctx.stroke();
        }
      }
    }
  }
  // The foot of a bed is solid.
  const foot = ctx.createLinearGradient(0, 256, 0, 196);
  foot.addColorStop(0, "rgba(255,255,255,0.95)");
  foot.addColorStop(1, "rgba(255,255,255,0)");
  ctx.globalAlpha = 1;
  ctx.fillStyle = foot;
  ctx.fillRect(0, 196, 512, 60);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

function stands(air, count) {
  const rng = dice(8803);
  const roots = new Float32Array(count * 4), traits = new Float32Array(count * 4);
  let placed = 0;
  for (let tries = 0; placed < count && tries < count * 40; tries++) {
    const away = 60 + 760 * rng() ** 1.45, bearing = rng() * tau;
    const x = -5 + away * Math.cos(bearing), z = 30 + away * Math.sin(bearing) * (Math.sin(bearing) > 0 ? 0.45 : 1);
    const ground = heightAt(x, z);
    if (ground < 0.02 - 0.12 * rng()) continue;
    if (fbm(x / 16, z / 16) < 0.24 + 0.2 * rng()) continue;
    roots.set([x, Math.max(-0.05, ground) - 0.1, z, 2.5 + 1.5 * rng() + 0.7 * noise(x / 30, z / 30)], placed * 4);
    traits.set([5.5 + 4 * rng(), rng(), rng() < 0.5 ? -1 : 1, rng()], placed * 4);
    placed++;
  }
  const map = standTexture();
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  geometry.setAttribute("root", new THREE.InstancedBufferAttribute(roots, 4));
  geometry.setAttribute("trait", new THREE.InstancedBufferAttribute(traits, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: { ...air.uniforms, uStand: { value: map } },
    side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: /* glsl */`
      uniform vec4 uMist;
      attribute vec4 root, trait;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vTone, vNear;
      void main() {
        vec3 foot = root.xyz;
        // Turn about the foot to face the eye.
        vec2 toEye = normalize(cameraPosition.xz - foot.xz);
        vec3 across = vec3(-toEye.y, 0., toEye.x);
        float t = uMist.w;
        float gust = .5 + .5 * sin(t * .55 + foot.x * .045 + foot.z * .03);
        vec3 world = foot + across * position.x * trait.x + vec3(0., position.y * root.w, 0.)
          + vec3(-.9, 0., .35) * (.1 + .22 * gust) * position.y * position.y;
        vWorld = world;
        vUv = vec2(trait.y + uv.x * trait.z * trait.x / 9., uv.y);
        vTone = trait.w;
        vNear = smoothstep(55., 110., distance(cameraPosition, foot));
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      uniform sampler2D uStand;
      varying vec3 vWorld;
      varying vec2 vUv;
      varying float vTone, vNear;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        // Cards give way to single stalks close to.
        // Far beds close up into a solid band with a ragged top; cards give
        // way to single stalks close to.
        float far = smoothstep(120., 420., distance(cameraPosition, vWorld));
        float cover = texture2D(uStand, vUv).a * 1.5 + far * (1.6 - 2.1 * vUv.y);
        cover = smoothstep(.3, .7, cover) * vNear;
        if (cover < .04) discard;
        vec3 view = normalize(vWorld - cameraPosition);
        float through = pow(max(dot(view, uSun), 0.), 2.5);
        vec3 albedo = mix(vec3(.2, .145, .07), vec3(.42, .31, .14), vTone) * mix(.22, 1.15, smoothstep(.05, .95, vUv.y));
        vec3 col = albedo * (uAmbient * .6 + uLight * (.2 + .5 * (1. - through) + (.2 + 1.2 * smoothstep(.55, 1., vUv.y)) * through));
        gl_FragColor = vec4(inMist(col, vWorld), cover);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, placed);
  mesh.frustumCulled = false;
  return mesh;
}

// Stone and wood share one material: coursed blocks where `stone` is set,
// bark where it isn't.
function masonry(air) {
  return new THREE.ShaderMaterial({
    uniforms: air.uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 face;
      varying vec3 vWorld, vNormal, vFace;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        vNormal = mat3(modelMatrix) * normal;
        vFace = face;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld, vNormal, vFace;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 n = normalize(vNormal);
        vec3 view = normalize(cameraPosition - vWorld);
        if (dot(n, view) < 0.) n = -n;
        vec3 albedo;
        if (vFace.z > .5) {
          // Courses of block with staggered joints, darker with damp low down.
          vec2 block = vec2(vFace.x / .9 + .5 * floor(vFace.y / .45), vFace.y / .45);
          vec2 cell = floor(block), in_ = fract(block);
          float joint = smoothstep(.0, .07, in_.x) * smoothstep(1., .93, in_.x) * smoothstep(.0, .12, in_.y) * smoothstep(1., .88, in_.y);
          float tone = hash11(cell.x * 17. + cell.y * 131.);
          // Too far to see the blocks, they average out.
          float near = 1. - smoothstep(.12, .5, fwidth(vFace.y) / .45);
          albedo = mix(vec3(.26, .225, .185), mix(vec3(.2, .17, .14), vec3(.38, .33, .27), tone) * (.35 + .65 * joint), near);
          albedo *= .55 + .45 * smoothstep(0., 5., vWorld.y) + .2 * fbm(vFace.xy * 1.7);
          albedo = mix(albedo, vec3(.1, .12, .05), .5 * smoothstep(.55, .8, fbm(vFace.xy * .6 + 9.)) * (1. - vFace.z * 0. ));
        } else {
          albedo = vec3(.1, .08, .065) * (.6 + .8 * fbm(vec2(vFace.x * 9., vFace.y * 1.4)));
        }
        float sun = max(dot(n, uSun), 0.);
        vec3 col = albedo * (uAmbient * (.5 + .5 * n.y) + uLight * sun);
        // A rim of warm light where a surface turns away from the eye towards the sun.
        col += albedo * uLight * .6 * pow(1. - max(dot(n, view), 0.), 3.) * max(dot(-view, uSun), 0.);
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  });
}

// A round tower with the top third gone: two skins of masonry, a broken
// crown stepped in courses, and openings the sky shows through.
function tower(material) {
  const rng = dice(331);
  const columns = 48, course = 0.45, full = 21;
  const crown = Array.from({ length: columns }, (_, i) => {
    const a = i / columns * tau;
    const jag = 0.5 + 0.5 * Math.sin(a * 2 + 0.6) * Math.cos(a - 1.9) + 0.36 * Math.sin(a * 5 + 2) + 0.24 * (rng() - 0.5);
    return Math.round(full * (0.6 + 0.4 * Math.max(0, Math.min(1, jag))) / course);
  });
  const hole = (i, j) => {
    const y = j * course;
    // A door at the foot and two windows that face each other across the well.
    if (y < 2.7 && (i === 13 || i === 14)) return true;
    if (y > 9.4 && y < 12.6 && [3, 4, 27, 28].includes(i)) return true;
    return y > 14.6 && y < 16.8 && [16, 40].includes(i);
  };
  const points = [], normals = [], faces = [];
  const radius = (y, inner) => 3.9 - 0.05 * y - (inner ? 0.85 : 0);
  const corner = (i, y, inner) => {
    const a = i / columns * tau, r = radius(y, inner);
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  const quad = (a, b, c, d, normal, uv) => {
    for (const [p, st] of [[a, uv[0]], [b, uv[1]], [c, uv[2]], [a, uv[0]], [c, uv[2]], [d, uv[3]]]) {
      points.push(...p);
      normals.push(...normal);
      faces.push(st[0], st[1], 1);
    }
  };
  for (let i = 0; i < columns; i++) {
    const next = (i + 1) % columns;
    const mid = (i + 0.5) / columns * tau;
    const out = [Math.cos(mid), 0.05, Math.sin(mid)];
    const s0 = i / columns * tau * 3.6, s1 = (i + 1) / columns * tau * 3.6;
    for (let j = 0; j < crown[i]; j++) {
      if (hole(i, j)) continue;
      const y0 = j * course, y1 = y0 + course;
      const uv = [[s0, y0], [s1, y0], [s1, y1], [s0, y1]];
      for (const inner of [false, true]) {
        quad(corner(i, y0, inner), corner(next, y0, inner), corner(next, y1, inner), corner(i, y1, inner), inner ? out.map((v) => -v) : out, uv);
      }
    }
    // The top of this column of wall, and the broken edge down to its neighbour.
    const top = crown[i] * course;
    quad(corner(i, top, false), corner(next, top, false), corner(next, top, true), corner(i, top, true), [0, 1, 0], [[s0, 0], [s1, 0], [s1, 0.8], [s0, 0.8]]);
    const drop = crown[next] * course;
    if (drop !== top) {
      const lo = Math.min(top, drop), hi = Math.max(top, drop);
      const side = [-Math.sin(mid) * Math.sign(top - drop), 0, Math.cos(mid) * Math.sign(top - drop)];
      quad(corner(next, lo, false), corner(next, lo, true), corner(next, hi, true), corner(next, hi, false), side, [[0, lo], [0.8, lo], [0.8, hi], [0, hi]]);
    }
  }
  // What is left of a wall that ran off towards the water.
  for (let k = 0; k < 14; k++) {
    const h = Math.max(0.45, Math.round((3.6 - 0.2 * k + 1.5 * (rng() - 0.5)) / course) * course);
    const x0 = 3.5 + k * 0.9, x1 = x0 + 0.9;
    for (const z of [-0.4, 0.4]) {
      quad([x0, 0, z], [x1, 0, z], [x1, h, z], [x0, h, z], [0, 0, Math.sign(z)], [[x0, 0], [x1, 0], [x1, h], [x0, h]]);
    }
    quad([x0, h, -0.4], [x1, h, -0.4], [x1, h, 0.4], [x0, h, 0.4], [0, 1, 0], [[x0, 0], [x1, 0], [x1, 0.8], [x0, 0.8]]);
    quad([x1, 0, -0.4], [x1, 0, 0.4], [x1, h, 0.4], [x1, h, -0.4], [1, 0, 0], [[0, 0], [0.8, 0], [0.8, h], [0, h]]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("face", new THREE.Float32BufferAttribute(faces, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(TOWER[0], heightAt(TOWER[0], TOWER[1]) - 0.5, TOWER[1]);
  mesh.rotation.y = 0.9;
  return mesh;
}

// A bare alder leaning away from the weather.
function tree(material) {
  const rng = dice(907);
  const points = [], normals = [], faces = [];
  const up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3(), q = new THREE.Quaternion();
  function limb(from, direction, length, thick, depth) {
    const to = from.clone().addScaledVector(direction, length);
    const taper = depth ? 0.62 : 0.3;
    q.setFromUnitVectors(up, direction);
    const sides = depth > 3 ? 6 : depth > 1 ? 4 : 3;
    for (let s = 0; s < sides; s++) {
      const ring = (k, at, r) => a.set(Math.cos(k / sides * tau) * r, 0, Math.sin(k / sides * tau) * r).applyQuaternion(q).add(at).clone();
      const p = [ring(s, from, thick), ring(s + 1, from, thick), ring(s + 1, to, thick * taper), ring(s, to, thick * taper)];
      b.set(Math.cos((s + 0.5) / sides * tau), 0.1, Math.sin((s + 0.5) / sides * tau)).applyQuaternion(q);
      for (const i of [0, 1, 2, 0, 2, 3]) {
        points.push(p[i].x, p[i].y, p[i].z);
        normals.push(b.x, b.y, b.z);
        faces.push(s / sides, p[i].y, 0);
      }
    }
    if (!depth) return;
    const shoots = depth > 4 ? 2 : 2 + (rng() < 0.55 ? 1 : 0);
    for (let k = 0; k < shoots; k++) {
      const bend = new THREE.Vector3(rng() - 0.5, rng() * 0.5 + 0.08, rng() - 0.5).normalize();
      const next = direction.clone().multiplyScalar(0.72).addScaledVector(bend, 0.62 + 0.25 * rng()).add(new THREE.Vector3(-0.1, 0.1, 0.04)).normalize();
      limb(from.clone().lerp(to, 0.55 + 0.45 * (k ? rng() : 1)), next, length * (0.62 + 0.2 * rng()), thick * taper * (k ? 0.75 : 0.95), depth - 1);
    }
  }
  limb(new THREE.Vector3(0, -0.4, 0), new THREE.Vector3(-0.14, 1, 0.05).normalize(), 3.6, 0.3, 6);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("face", new THREE.Float32BufferAttribute(faces, 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(TREE[0], heightAt(TREE[0], TREE[1]), TREE[1]);
  return mesh;
}

// The far side of the marsh: two belts of trees and a line of low hills,
// each a ragged strip that the haze separates.
function horizon(air) {
  const points = [], shades = [];
  const belt = (radius, low, high, grain, shade, steps) => {
    for (let i = 0; i < steps; i++) {
      const edge = (k) => {
        const angle = k / steps * tau;
        const crowns = fbm(Math.cos(angle) * grain + 5, Math.sin(angle) * grain + 9);
        const stands = fbm(Math.cos(angle) * grain * 0.17 + 31, Math.sin(angle) * grain * 0.17);
        const r = radius * (1 + 0.1 * Math.sin(angle * 3 + radius));
        const x = Math.cos(angle) * r, z = Math.sin(angle) * r - 150;
        // The marsh opens to the estuary where the sun goes down.
        const bearing = Math.atan2(x, -(z - 80));
        const open = THREE.MathUtils.smoothstep(Math.abs(bearing - SUN_AZIMUTH), 0.1, 0.42);
        return [x, low * open + (high - low) * open * Math.max(0, crowns * 0.6 + stands * 0.9 - 0.42), z];
      };
      const [x0, y0, z0] = edge(i), [x1, y1, z1] = edge(i + 1);
      points.push(x0, -2, z0, x1, -2, z1, x1, y1, z1, x0, -2, z0, x1, y1, z1, x0, y0, z0);
      for (let k = 0; k < 6; k++) shades.push(shade);
    }
  };
  belt(760, 4, 34, 46, 0.035, 1400);
  belt(1250, 6, 52, 30, 0.05, 1100);
  belt(2900, 14, 150, 5, 0.08, 500);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute("shade", new THREE.Float32BufferAttribute(shades, 1));
  return new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms: air.uniforms, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute float shade;
      varying vec3 vWorld;
      varying float vShade;
      void main() {
        vWorld = position;
        vShade = shade;
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld;
      varying float vShade;
      void main() {
        if (uMirror > .5 && vWorld.y < 0.) discard;
        vec3 col = vec3(.5, .62, .42) * vShade * (uAmbient + uLight * .12);
        gl_FragColor = vec4(inMist(col, vWorld), 1.);
      }`,
  }));
}

// Mist lying in sheets over the water. Seen from the bank they are long
// pale bands across the far reeds; from above, drifts with the marsh
// showing through.
function mist(air) {
  const material = new THREE.ShaderMaterial({
    uniforms: air.uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      varying vec3 vWorld;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.);
        vWorld = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 vWorld;
      void main() {
        vec3 ray = vWorld - cameraPosition;
        float dist = length(ray);
        vec3 dir = ray / dist;
        float t = uMist.w;
        vec2 p = vWorld.xz * .0042 + vec2(t * .0035, vWorld.y * .37);
        float drift = smoothstep(.36, .82, fbm(p) + .25 * fbm(p * 3.7 - t * .004));
        // Thin to nothing close to and where the eye passes through a sheet.
        float alpha = drift * smoothstep(30., 190., dist) * (1. - smoothstep(900., 2400., dist));
        alpha *= smoothstep(.4, 4.5, abs(cameraPosition.y - vWorld.y)) * (1. - smoothstep(.0, .5, abs(dir.y)) * .75);
        // From above a sheet shows where it meets the ground, so let it go.
        alpha *= 1. - .85 * smoothstep(1., 9., cameraPosition.y - vWorld.y);
        gl_FragColor = vec4(hazeColour(dir) * 1.06, alpha * .5 * min(1., uMist.y * 400.));
      }`,
  });
  const group = new THREE.Group();
  [3.4, 6, 10, 16].forEach((height, i) => {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), material);
    sheet.position.set(i * 130, height, -200 - i * 90);
    sheet.renderOrder = 8 + i;
    group.add(sheet);
  });
  return group;
}

/** Everything that stays put. `mirror` is the reflected pass the water shows. */
export function createMarsh(scene, air, mirror, frame) {
  const stone = masonry(air);
  const still = [banks(air), reeds(air, 90000, frame), stands(air, 52000), tower(stone), tree(stone), horizon(air)];
  const pool = water(air, mirror);
  const veils = mist(air);
  for (const mesh of still) mesh.frustumCulled = false;
  scene.add(...still, pool, veils);
  return {
    // The water can't appear in its own reflection, and the mist sheets
    // would be doubled by it.
    hide(hidden) {
      pool.visible = veils.visible = !hidden;
    },
  };
}
