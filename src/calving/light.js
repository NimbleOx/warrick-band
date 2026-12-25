import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { weather } from "./glsl.js";
import { LIGHT, dice, noise, tau } from "./shape.js";

// What the shelf closed over: a lighthouse on its rock, the lamp still
// turning. `part` says what each piece is made of: 0 masonry, 1 ironwork,
// 2 the lantern's glass, 3 rock, 4 ice.
const SCALE = LIGHT.lamp / 37.6;

function towerGeometry() {
  const pieces = [];
  const tag = (geo, part) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.deleteAttribute("uv");
    g.setAttribute("part", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1));
    pieces.push(g);
  };
  const lathe = (profile, part, segments = 40) =>
    tag(new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), part);

  // The rock, with the sea round it.
  const rock = new THREE.IcosahedronGeometry(1, 3);
  const p = rock.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.75 + 0.6 * noise(x * 2.1 + 5, z * 2.1 + y * 1.7) + 0.2 * noise(x * 6, z * 6 + y * 5);
    p.setXYZ(i, x * 10.5 * k, (y * 4.6 + 0.4) * k, z * 8 * k);
  }
  rock.computeVertexNormals();
  tag(rock, 3);
  // The tower, flared at the foot, with its gallery and lantern.
  lathe([[5.1, 1.2], [4.5, 3.4], [4.05, 6.5], [3.6, 14], [3.2, 23], [2.85, 32], [2.95, 32.6], [3.5, 33.3]], 0);
  lathe([[3.5, 33.3], [4.25, 33.9], [4.25, 34.35], [2.2, 34.35], [2.2, 35.5], [2.3, 35.5], [2.3, 35.75], [2.05, 35.75]], 1);
  lathe([[2.05, 35.75], [2.05, 39.5]], 2, 12);
  lathe([[2.05, 39.5], [2.75, 39.6], [2.6, 40.1], [1.5, 41.3], [0.45, 42.5], [0.3, 43.1], [0.5, 43.5], [0.3, 43.9], [0.05, 45.4]], 1);
  // Rail, stanchions and the bars of the lantern.
  const rail = new THREE.TorusGeometry(4.1, 0.055, 6, 48);
  rail.rotateX(Math.PI / 2);
  for (const y of [35.5, 34.95]) tag(rail.clone().translate(0, y, 0), 1);
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * tau;
    tag(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 5).translate(Math.cos(a) * 4.1, 34.95, Math.sin(a) * 4.1), 1);
  }
  for (let i = 0; i < 12; i++) {
    const a = (i + 0.5) / 12 * tau;
    tag(new THREE.BoxGeometry(0.09, 3.75, 0.09).translate(Math.cos(a) * 2.07, 37.62, Math.sin(a) * 2.07), 1);
  }
  // Windows up the seaward side, and a door.
  for (const [y, r] of [[8, 4.0], [15.5, 3.6], [23, 3.25], [29.5, 3.0]]) {
    tag(new THREE.BoxGeometry(0.75, 1.5, 0.5).translate(0, y, r - 0.12), 1);
  }
  // Icicles under the gallery and rime down the weather side.
  const rng = dice(613);
  for (let i = 0; i < 46; i++) {
    const a = rng() * tau, long = 0.5 + 3.4 * rng() ** 2.2;
    tag(new THREE.ConeGeometry(0.07 + 0.09 * rng(), long, 5).rotateX(Math.PI).translate(Math.cos(a) * 4.15, 33.9 - long / 2, Math.sin(a) * 4.15), 4);
  }
  for (let i = 0; i < 9; i++) {
    const a = rng() * tau, long = 0.4 + 1.6 * rng();
    tag(new THREE.ConeGeometry(0.08, long, 5).rotateX(Math.PI).translate(Math.cos(a) * 2.65, 39.6 - long / 2, Math.sin(a) * 2.65), 4);
  }
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  rock.dispose();
  rail.dispose();
  merged.scale(SCALE, SCALE, SCALE);
  merged.translate(LIGHT.x, 0, LIGHT.z);
  return merged;
}

export function createLighthouse(u) {
  const own = { free: { value: 0 }, bright: { value: 0 } };
  const tower = new THREE.Mesh(towerGeometry(), new THREE.ShaderMaterial({
    uniforms: { ...u, ...own },
    vertexShader: /* glsl */`
      attribute float part;
      varying vec3 wp, wn;
      varying float kind, high;
      void main() {
        wp = position;
        wn = normal;
        kind = part;
        high = position.y / ${SCALE.toFixed(4)};
        gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      varying vec3 wp, wn;
      varying float kind, high;
      void main() {
        if (mirror > .5 && wp.y < 0.) discard;
        vec3 V = normalize(cameraPosition - wp);
        vec3 N = normalize(wn);
        if (kind > 2.5 && kind < 3.5) {
          vec3 facet = cross(dFdx(wp), dFdy(wp));
          N = normalize(dot(facet, wn) < 0. ? -facet : facet);
        }
        vec4 worn = texture(grain, wp * .09);
        vec4 fine = texture(grain, wp * .47);
        // White masonry with one dark band, a black lantern, wet black rock.
        float band = smoothstep(.25, 0., abs(high - 19.) - 3.6);
        vec3 paint = mix(vec3(.5, .52, .54), vec3(.16, .035, .03), band) * (.6 + .5 * worn.r);
        float courses = smoothstep(.06, 0., abs(fract(high * .9) - .5) - .44) * .25;
        vec3 albedo = paint * (1. - courses);
        if (kind > .5) albedo = vec3(.035, .04, .045);
        if (kind > 2.5) albedo = vec3(.05, .055, .06) * (.5 + worn.g);
        // Rime on whatever faces the weather.
        float rime = smoothstep(.45, .75, worn.b + .5 * dot(N, normalize(vec3(-.6, .35, .7))) + .25 * (fine.a - .5));
        if (kind > 2.5 && kind < 3.5) rime = smoothstep(.2, .8, N.y + .4 * (worn.b - .5)) * smoothstep(-1., 3., wp.y);
        albedo = mix(albedo, vec3(.72, .82, .9), clamp(rime, 0., 1.) * .85);
        if (kind > 3.5) albedo = vec3(.5, .78, .88);

        vec3 light = skyLight(N) * 1.5;
        // The lantern lights its own gallery and roof, and the bay round it.
        vec3 toLamp = lampPos - wp;
        float reach = length(toLamp);
        light += LAMP * lampPower * (1.2 + 3. * pow(max(0., abs(dot(-toLamp / reach, lampDir))), 8.))
          * max(0., dot(N, toLamp / reach) * .7 + .3) / (1. + reach * reach * .03);
        vec3 col = albedo * light;
        col += (horizon + aurora) * pow(1. - max(dot(N, V), 0.), 4.) * (kind > 3.5 ? .9 : .12);
        if (kind > 1.5 && kind < 2.5) {
          // The glass: a steady glow, and a blaze as a beam swings past us.
          vec2 level = normalize(V.xz);
          float aim = abs(dot(level, normalize(lampDir.xz)));
          float flare = pow(aim, 90.) * 60. + pow(aim, 12.) * 5.;
          col = LAMP * lampPower * (2.2 + flare * mix(.25, 1., lampFree)) * (.55 + .45 * smoothstep(35.8, 37.6, high));
        }
        gl_FragColor = vec4(fogged(col, wp), 1.);
      }`,
  }));
  tower.frustumCulled = false;
  tower.layers.enable(1);

  // Two beams, back to back. The edges of each cone fade, so it reads as
  // lit air rather than a solid.
  const cone = new THREE.CylinderGeometry(15, 0.75, 290, 28, 24, true);
  cone.rotateX(Math.PI / 2);
  cone.translate(0, 0, 145 + 2.2);
  const back = cone.clone().rotateY(Math.PI);
  const both = mergeGeometries([cone, back]);
  cone.dispose();
  back.dispose();
  const beams = new THREE.Mesh(both, new THREE.ShaderMaterial({
    uniforms: { ...u, ...own },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float free;
      varying vec3 wp, wn;
      varying float along;
      void main() {
        along = abs(position.z) / 292.;
        // Inside the ice the beams reach no further than the bay.
        vec3 p = position;
        p.z *= mix(.07, 1., free);
        vec4 world = modelMatrix * vec4(p, 1.);
        wp = world.xyz;
        wn = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * world;
      }`,
    fragmentShader: /* glsl */`
      ${weather}
      uniform float free;
      varying vec3 wp, wn;
      varying float along;
      void main() {
        if (mirror > .5 && wp.y < 0.) discard;
        vec3 V = normalize(cameraPosition - wp);
        float through = abs(dot(normalize(wn), V));
        float motes = .55 + .9 * texture(grain, wp * .013 + vec3(clock * .01, 0., clock * .006)).r * texture(grain, wp * .05).g;
        float power = pow(through, 1.6) * motes * (1. - along) * (1. - along) / (1. + 10. * along);
        power *= smoothstep(0., .012, along) * lampPower * mix(.5, 1., free);
        gl_FragColor = vec4(LAMP * power * .5, 1.);
      }`,
  }));
  beams.frustumCulled = false;
  beams.renderOrder = 6;
  beams.layers.enable(1);

  // The glow of the lamp in the air around it.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: true, transparent: true, color: 0xffffff,
  }));
  const glow = (() => {
    const size = 128, data = new Uint8Array(size * size * 4);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const r = Math.hypot(i - size / 2 + 0.5, j - size / 2 + 0.5) / (size / 2);
      const v = Math.max(0, 1 - r) ** 2.4 * 255;
      data.set([v, v * 0.6, v * 0.25, 255], (j * size + i) * 4);
    }
    const texture = new THREE.DataTexture(data, size, size);
    texture.magFilter = texture.minFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  })();
  halo.material.map = glow;
  halo.position.set(LIGHT.x, LIGHT.lamp, LIGHT.z);
  halo.renderOrder = 6;
  halo.layers.enable(1);

  const group = new THREE.Group();
  group.add(tower, beams, halo);
  beams.position.set(LIGHT.x, LIGHT.lamp, LIGHT.z);
  const aim = new THREE.Vector3();
  return {
    group,
    update(u, free) {
      own.free.value = free;
      beams.lookAt(aim.copy(beams.position).add(u.lampDir.value));
      const power = u.lampPower.value * (0.35 + 0.65 * free);
      halo.scale.setScalar(16 + 16 * free);
      halo.material.color.setScalar(0.5 * power);
    },
    dispose() {
      tower.geometry.dispose();
      tower.material.dispose();
      both.dispose();
      beams.material.dispose();
      halo.material.dispose();
      glow.dispose();
    },
  };
}
