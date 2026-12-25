import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { dice, lathe, tau } from "./kit.js";

export const HALL = 34; // radius of the rotunda
// Daylight falls from five lancets high in the back wall, over the machine
// and onto the floor in front of it.
export const SUN = new THREE.Vector3(0.1, -0.44, 0.9).normalize();
const WINDOW = { width: 3.4, height: 14, sill: 14.5 };
const windows = [-0.5, -0.25, 0, 0.25, 0.5].map((bearing) => {
  const r = HALL - 0.4;
  return new THREE.Vector3(r * Math.sin(bearing), WINDOW.sill + WINDOW.height / 2, -r * Math.cos(bearing));
});

function lancet(width, height, grow = 0) {
  const w = width / 2 + grow, h = height / 2 + grow, spring = h - width * 0.9;
  const shape = new THREE.Shape();
  shape.moveTo(-w, -h);
  shape.lineTo(w, -h);
  shape.lineTo(w, spring);
  shape.quadraticCurveTo(w * 0.9, h * 0.94, 0, h);
  shape.quadraticCurveTo(-w * 0.9, h * 0.94, -w, spring);
  shape.closePath();
  return shape;
}

// Stone, laid in courses round the wall and in rings and spokes on the floor.
function stone(grain, { floor = false, color = 0x77726a, roughness = 0.82 }) {
  const material = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 hallPosition;")
      .replace("#include <project_vertex>", `#include <project_vertex>
        vec4 placed = vec4(transformed, 1.);
        #ifdef USE_INSTANCING
          placed = instanceMatrix * placed;
        #endif
        hallPosition = (modelMatrix * placed).xyz;`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", /* glsl */`#include <common>
        varying vec3 hallPosition;
        uniform highp sampler3D grain;
        float joint;
        float polish;`)
      .replace("#include <color_fragment>", /* glsl */`#include <color_fragment>
        vec3 q = hallPosition;
        float radius = length(q.xz), bearing = atan(q.x, q.z);
        ${floor ? /* glsl */`
          // Rings of flags that widen outwards, and brass let into the stone.
          float ring = pow(radius, .78) * 1.05;
          float row = floor(ring);
          float count = floor(8. + row * 5.);
          vec2 cell = vec2(fract(ring), fract(bearing / 6.2832 * count + row * .37));
          float edge = min(min(cell.x, 1. - cell.x) * 1.9, min(cell.y, 1. - cell.y) * radius * 6.2832 / count);
          joint = 1. - smoothstep(.0, .05, edge);
          float slab = fract(sin(row * 37.1 + floor(bearing / 6.2832 * count + row * .37) * 91.7) * 4375.5);
          polish = .55 + .45 * slab;
          float inlay = (1. - smoothstep(.03, .075, abs(radius - 13.4)))
            + (1. - smoothstep(.02, .05, abs(radius - 20.)))
            + (1. - smoothstep(.02, .05, abs(radius - 20.9)))
            + step(20., radius) * step(radius, 20.9) * (1. - smoothstep(.008, .016, abs(fract(bearing / 6.2832 * 60.) - .5) * radius / 60. * .6));
          inlay = min(1., inlay);
        ` : /* glsl */`
          float row = floor(q.y / 1.15);
          vec2 cell = vec2(fract(q.y / 1.15), fract(bearing * 5.4 * (radius / 34.) + row * .5));
          float edge = min(min(cell.x, 1. - cell.x) * 1.15, min(cell.y, 1. - cell.y) * 1.9);
          joint = 1. - smoothstep(.0, .04, edge);
          polish = fract(sin(row * 17.3 + floor(bearing * 5.4 * (radius / 34.) + row * .5) * 53.1) * 937.3);
          float inlay = 0.;
        `}
        float mottle = texture(grain, q * .045).r * .6 + texture(grain, q * .37).g * .4;
        diffuseColor.rgb *= (.5 + .7 * mottle) * (.72 + .28 * polish) * (1. - .4 * joint);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.83, .58, .27), inlay);`)
      .replace("#include <roughnessmap_fragment>", /* glsl */`#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor ${floor ? "- .16 * polish" : ""} + .3 * joint + (mottle - .5) * .26 - inlay * .2, .34, 1.);`)
      .replace("#include <metalnessmap_fragment>", /* glsl */`#include <metalnessmap_fragment>
        metalnessFactor = inlay;`);
  };
  material.customProgramCacheKey = () => `orrery-stone-${floor}`;
  return material;
}

/** The stone hall: floor, wall, columns, the windows and what their light does to the air. */
export function createHall(scene, grain, clock) {
  const root = new THREE.Group();
  scene.add(root);
  const ambience = { shafts: { value: 0.5 }, glow: { value: 0 }, sparkle: { value: 0 }, core: { value: 0 }, height: { value: 600 } };

  const floor = new THREE.Mesh(new THREE.CircleGeometry(HALL + 2, 96), stone(grain, { floor: true, color: 0x4a494d, roughness: 0.6 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const wallStone = stone(grain, { color: 0x4d4a47 });
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(HALL, HALL, 54, 96, 1, true), wallStone);
  wall.material.side = THREE.BackSide;
  wall.position.y = 27;
  root.add(floor, wall);

  // Columns stand clear of the wall, between the windows and round the hall.
  const columns = 18;
  const shaft = lathe([[1.5, 0], [1.5, 0.5], [1.32, 0.62], [1.32, 0.95], [1.12, 1.15], [1.05, 19.5], [1.22, 19.8], [1.22, 20.1],
    [1.5, 20.9], [1.5, 21.5], [0, 21.5]], 20);
  const arcade = new THREE.InstancedMesh(shaft, wallStone, columns);
  const placed = new THREE.Object3D();
  for (let i = 0; i < columns; i++) {
    const bearing = ((i + 0.5) / columns) * tau;
    placed.position.set((HALL - 3.6) * Math.sin(bearing), 0, (HALL - 3.6) * Math.cos(bearing));
    placed.updateMatrix();
    arcade.setMatrixAt(i, placed.matrix);
  }
  arcade.receiveShadow = true;
  const cornice = new THREE.Mesh(lathe([[HALL, 24.4], [HALL - 4.6, 23.6], [HALL - 4.6, 22.7], [HALL - 5.2, 22.4], [HALL - 5.2, 21.5], [HALL, 21.5]], 96), wallStone);
  root.add(arcade, cornice);

  // The glass: brightest low in the lancet, leaded into small panes.
  const glass = new THREE.ShaderMaterial({
    uniforms: { glow: ambience.glow, clock },
    vertexShader: /* glsl */`
      varying vec2 pane;
      void main() {
        pane = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 pane;
      uniform float glow, clock;
      void main() {
        // Diamond quarries between two stone mullions, with a border of
        // deeper glass down each side.
        vec2 q = vec2(pane.x + pane.y * .5, pane.x - pane.y * .5) * 2.1;
        vec2 lead = abs(fract(q) - .5);
        float quarry = smoothstep(.0, .07, .5 - max(lead.x, lead.y));
        float tint = fract(sin(dot(floor(q), vec2(12.99, 78.23))) * 43758.5);
        float mullion = smoothstep(.04, .1, abs(abs(pane.x) - .58)) * smoothstep(.0, .09, abs(fract(pane.y / 3.5) - .5) * 3.5 - .02);
        float border = smoothstep(1.15, 1.3, abs(pane.x));
        vec3 colour = mix(vec3(.5, .75, 1.), vec3(.72, .9, .96), tint);
        colour = mix(colour, vec3(.95, .8, .5), step(.9, tint) * .7);
        colour = mix(colour, vec3(.2, .42, .95), border);
        float sky = .7 + .3 * sin(pane.y * .31 + pane.x * 1.7 + clock * .05);
        vec3 light = colour * (1.5 + .9 * glow) * sky * (.12 + .88 * quarry * mullion);
        gl_FragColor = vec4(light * (.5 + .5 * smoothstep(-8., 6., pane.y)), 1.);
      }`,
  });
  const paneShape = new THREE.ShapeGeometry(lancet(WINDOW.width, WINDOW.height), 10);
  const reveal = new THREE.ShapeGeometry(lancet(WINDOW.width, WINDOW.height, 0.55), 10);
  const jamb = new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.9 });
  for (const at of windows) {
    const pane = new THREE.Mesh(paneShape, glass);
    pane.position.copy(at);
    pane.lookAt(0, at.y, 0);
    const frame = new THREE.Mesh(reveal, jamb);
    frame.position.copy(at).multiplyScalar(1.004).setY(at.y);
    frame.lookAt(0, at.y, 0);
    root.add(frame, pane);
  }

  // Only what comes through the lancets reaches the hall: an unseen wall
  // with the same openings stands in the sun's way.
  const sun = new THREE.DirectionalLight(0xa9cdff, 3.4);
  const aim = new THREE.Vector3(0, 7, 5);
  sun.position.copy(aim).addScaledVector(SUN, -62);
  sun.target.position.copy(aim);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 27, bottom: -27, near: 2, far: 130 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  const screen = new THREE.Shape();
  screen.moveTo(-70, -40);
  screen.lineTo(70, -40);
  screen.lineTo(70, 60);
  screen.lineTo(-70, 60);
  screen.closePath();
  const mask = new THREE.Vector3();
  for (const at of windows) {
    // Where this lancet's light crosses the screen.
    mask.copy(at).addScaledVector(SUN, (-31 - at.z) / SUN.z);
    const hole = new THREE.Path(lancet(WINDOW.width, WINDOW.height).getPoints(8).map((p) => new THREE.Vector2(p.x + mask.x, p.y + mask.y)));
    screen.holes.push(hole);
  }
  const gobo = new THREE.Mesh(new THREE.ShapeGeometry(screen, 8), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  gobo.position.z = -31;
  gobo.castShadow = true;
  gobo.frustumCulled = false;
  root.add(sun, sun.target, gobo);

  // The shafts themselves: a soft-edged column of lit dust from each lancet.
  const across = new THREE.Vector3().crossVectors(SUN, new THREE.Vector3(0, 1, 0)).normalize();
  const up = new THREE.Vector3().crossVectors(across, SUN).normalize();
  const beam = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true);
  beam.translate(0, 0.5, 0);
  const air = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { grain: { value: grain }, clock, level: ambience.shafts, core: ambience.core },
    vertexShader: /* glsl */`
      varying vec3 local, normalView, toEye, world;
      void main() {
        local = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        world = (modelMatrix * vec4(position, 1.)).xyz;
        normalView = normalize(normalMatrix * normal);
        toEye = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 local, normalView, toEye, world;
      uniform highp sampler3D grain;
      uniform float clock, level, core;
      void main() {
        float facing = abs(dot(normalize(normalView), toEye));
        float soft = pow(facing, 1.7);
        // Streaks run the length of the shaft and drift slowly across it.
        float streak = texture(grain, vec3(local.x * .42, local.z * .42, clock * .011)).r;
        float motes = texture(grain, vec3(local.xz * .9, local.y * 3. - clock * .02)).g;
        float along = smoothstep(0., .05, local.y) * (1. - smoothstep(.55, 1., local.y)) * smoothstep(-.5, 3.5, world.y);
        float light = soft * along * (.3 + .9 * streak * streak + .25 * motes) * level;
        gl_FragColor = vec4(mix(vec3(.42, .68, 1.), vec3(1., .82, .58), core * .5) * light * .085, 1.);
      }`,
  });
  const basis = new THREE.Matrix4();
  const shafts = new THREE.Group();
  for (const at of windows) {
    const shaftMesh = new THREE.Mesh(beam, air);
    basis.makeBasis(across.clone().multiplyScalar(WINDOW.width * 0.5), SUN.clone().multiplyScalar(72), up.clone().multiplyScalar(WINDOW.height * 0.47));
    shaftMesh.matrix.copy(basis).setPosition(at);
    shaftMesh.matrixAutoUpdate = false;
    shaftMesh.frustumCulled = false;
    shaftMesh.renderOrder = 3;
    shafts.add(shaftMesh);
  }
  root.add(shafts);

  // Daylight hanging in the dust at the far end of the hall, so the machine
  // stands against something brighter than the wall.
  const haze = new THREE.Mesh(new THREE.PlaneGeometry(96, 64), new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: { level: ambience.shafts },
    vertexShader: "varying vec2 st; void main() { st = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */`
      varying vec2 st;
      uniform float level;
      void main() {
        float r = length(st * vec2(1.7, 2.));
        gl_FragColor = vec4(vec3(.1, .2, .36) * pow(max(0., 1. - r), 2.2) * (.22 + .5 * level), 1.);
      }`,
  }));
  haze.position.set(0, 19, -HALL + 5);
  haze.renderOrder = 2;
  root.add(haze);

  // Motes everywhere, bright only where a shaft or the open core finds them.
  const rng = dice(2203);
  const motes = [];
  for (let i = 0; i < 5200; i++) motes.push(52 * (rng() - 0.5), 30 * rng(), 60 * rng() - 33);
  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.Float32BufferAttribute(motes, 3));
  const dust = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    uniforms: {
      clock, sparkle: ambience.sparkle, core: ambience.core, height: ambience.height, level: ambience.shafts,
      lancets: { value: windows }, sun: { value: SUN }, across: { value: across }, up: { value: up },
      heart: { value: new THREE.Vector3(0, 12, 0) },
    },
    vertexShader: /* glsl */`
      uniform float clock, sparkle, core, height, level;
      uniform vec3 lancets[5];
      uniform vec3 sun, across, up, heart;
      varying vec3 light;
      varying float blur;
      void main() {
        float seed = fract(sin(position.x * 23.687 + position.z * 7.31) * 2456.);
        vec3 p = position;
        p.y = mod(p.y - clock * (.05 + .12 * seed), 30.);
        p.x += .8 * sin(.3 * p.y + seed * 32. + clock * .17);
        p.z += .8 * cos(.23 * p.y + seed * 19. + clock * .13);
        float lit = 0.;
        for (int i = 0; i < 5; i++) {
          vec3 d = p - lancets[i];
          vec2 q = vec2(dot(d, across) / ${(WINDOW.width * 0.52).toFixed(2)}, dot(d, up) / ${(WINDOW.height * 0.47).toFixed(2)});
          lit += (1. - smoothstep(.45, 1.05, dot(q, q))) * step(0., dot(d, sun));
        }
        float reach = length(p - heart);
        float warm = core * 26. / (6. + reach * reach);
        float twinkle = .55 + .45 * sin(clock * (1.1 + 2.3 * seed) + seed * 87.);
        light = vec3(.55, .78, 1.) * lit * level * (.9 + 2.2 * pow(seed, 3.) + 1.2 * sparkle * twinkle) * (.6 + .4 * twinkle)
          + vec3(1., .74, .42) * (.004 + warm) * (.5 + twinkle);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mv;
        blur = 1. - smoothstep(2., 9., -mv.z);
        gl_PointSize = max(1.4, height * (.03 + .09 * blur) * (.5 + seed) / max(1., -mv.z));
        light *= (1. - .8 * blur) * smoothstep(.3, 1.5, -mv.z);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 light;
      varying float blur;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        gl_FragColor = vec4(light * (1. - smoothstep(.1 + .5 * blur, 1., r)), 1.);
      }`,
  });
  const cloud = new THREE.Points(dustGeometry, dust);
  cloud.frustumCulled = false;
  cloud.renderOrder = 5;
  root.add(cloud);

  return {
    ambience,
    sun,
    dustHeart: dust.uniforms.heart.value,
    dispose() {
      // The scene's own sweep frees the meshes. These are shared or unseen.
      paneShape.dispose();
      reveal.dispose();
      beam.dispose();
    },
  };
}

/**
 * What the brass reflects: a dim vault with the cold windows behind, warm
 * lamps round the hall and a paler floor. Filtered once into an environment.
 */
export function createEnvironment(renderer) {
  const room = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: "varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: /* glsl */`
      varying vec3 dir;
      void main() {
        vec3 d = normalize(dir);
        float bearing = atan(d.x, -d.z);
        vec3 c = mix(vec3(.05, .045, .04), vec3(.012, .014, .02), smoothstep(-.2, .7, d.y));
        c += vec3(.09, .07, .05) * smoothstep(.1, -.7, d.y);
        // Five lancets behind and above.
        float slot = smoothstep(.07, .03, abs(fract(bearing / .25 + .5) - .5) * .25) * step(abs(bearing), .63);
        c += vec3(.55, .8, 1.) * 1.3 * slot * smoothstep(.2, .32, d.y) * smoothstep(.62, .5, d.y) * step(0., -d.z);
        // Lamps in a ring at eye level, and one warm wall of them in front.
        float lamp = pow(max(0., cos(bearing * 9.)), 40.) * smoothstep(.16, .0, abs(d.y - .04));
        c += vec3(1., .6, .25) * 3. * lamp;
        c += vec3(1., .66, .34) * .5 * smoothstep(.5, 1., d.z) * smoothstep(.5, -.1, abs(d.y));
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  room.add(sky);
  const filter = new THREE.PMREMGenerator(renderer);
  const target = filter.fromScene(room, 0.03);
  filter.dispose();
  sky.geometry.dispose();
  sky.material.dispose();
  return target;
}

/**
 * Brass lanterns on long chains, two of them where the front lamps' light
 * comes from. Returns a function that sets how brightly they burn.
 */
export function createLanterns(scene, metals, halos, lamps) {
  const sites = [...lamps.slice(0, 2).map((l) => l.position.toArray()), [-25, 11, -4], [25, 11, -4], [-15, 13, -20], [15, 13, -20], [-12, 16, 26], [12, 16, 26]];
  const cage = mergeGeometries([
    lathe([[0, -0.75], [0.16, -0.7], [0.3, -0.5], [0.34, -0.42], [0.34, -0.36]], 8),
    lathe([[0.34, 0.36], [0.34, 0.42], [0.2, 0.62], [0.06, 0.8], [0.06, 0.95], [0, 0.95]], 8),
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.BoxGeometry(0.03, 0.74, 0.03).translate(0.33 * Math.cos((i / 8) * tau), 0, 0.33 * Math.sin((i / 8) * tau))),
    new THREE.CylinderGeometry(0.015, 0.015, 40, 5).translate(0, 20.9, 0),
  ]);
  const frames = new THREE.InstancedMesh(cage, metals.metal({ color: 0xb98a45, roughness: 0.4, wear: 0.7, seat: 5 }), sites.length);
  const flame = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const flames = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 8).scale(1, 1.5, 1), flame, sites.length);
  const at = new THREE.Object3D();
  const glows = sites.map(([x, y, z], i) => {
    at.position.set(x, y, z);
    at.updateMatrix();
    frames.setMatrixAt(i, at.matrix);
    flames.setMatrixAt(i, at.matrix);
    return halos.add();
  });
  frames.frustumCulled = flames.frustumCulled = false;
  scene.add(frames, flames);
  const warm = new THREE.Color(1, 0.6, 0.26);
  return (level, time) => {
    flame.color.setRGB(3.2 * level, 1.9 * level, 0.8 * level);
    sites.forEach(([x, y, z], i) => glows[i](x, y, z, warm, level * (0.42 + 0.05 * Math.sin(time * 9 + i * 2.1)), 2.6));
  };
}
