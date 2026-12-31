import * as THREE from "three";
import { v3 } from "./build.js";
import { overChunk } from "./film.js";

// The exhaust is marched through three volumes that share one field:
//   jet     the bright flame behind each engine, with its shock diamonds
//   veil    the wide, thin envelope the exhaust swells into in thin air,
//           lit by the sun before the ground below has seen it rise
//   splash  the fire turned along the flame trench while the vehicle is low
// All work in plume space: origin on the axis at the nozzle plane, with the
// exhaust leaving along -y.
const MAX = 4;

const vertexShader = /* glsl */`
  varying vec3 place;
  varying float ahead;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    place = world.xyz;
    vec4 seen = viewMatrix * world;
    ahead = -seen.z;
    gl_Position = projectionMatrix * seen;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  precision highp sampler3D;
  varying vec3 place;
  varying float ahead;
  uniform mat3 turn;            // world to plume space
  uniform vec3 origin;          // the nozzle plane, in the world
  uniform vec4 engines[${MAX}]; // x, z, radius, drive
  uniform vec4 bounds;          // radius and length of this volume, floor below the nozzles, time
  uniform vec4 shape;           // spread in thin air, flame length, turbulence, diamonds
  uniform vec4 kicks;           // age and strength of the last two kicks
  uniform vec3 hot, cool, dawnTint;
  uniform float pitchOf, power, dim;
  uniform sampler3D puffs;
  ${overChunk}

  // What burning gas gives off by how hot it is: deep red, orange, cream.
  vec3 blackbody(float h) {
    return vec3(1., .11, .012) * smoothstep(0., .25, h) * .5 + vec3(1., .34, .06) * h * 1.3 + vec3(1., .74, .42) * h * h * h * 3.4;
  }

  #ifdef SPLASH
  // Fire turned along the trench by the deflector, both ways.
  vec3 field(vec3 p) {
    float lift = p.y + bounds.z;                 // height above the trench floor
    float run = abs(p.z), reach = 20. + 78. * power;
    float wide = p.x / (7. + .1 * run);
    vec4 roll = textureLod(puffs, vec3(p.x, lift - bounds.w * 7., run - bounds.w * 95.) / 74., 0.);
    vec4 lick = textureLod(puffs, vec3(p.x, lift - bounds.w * 16., run - bounds.w * 130.) / 23., 0.);
    float tall = 3. + 13. * roll.r * smoothstep(0., 46., run) + 3. * roll.b;
    float body = max(1. - wide * wide, 0.) * max(1. - lift / tall, 0.) - run / reach * .8;
    float h = clamp(body * 1.3 - (1. - lick.g) * .75, 0., 1.) * step(-1., lift);
    float centre = exp(-dot(p.xz, p.xz) / 120.) * exp(-lift / 5.5);
    return (blackbody(h) * .55 + vec3(1., .62, .3) * centre * 1.6) * power;
  }
  #else
  vec3 field(vec3 p) {
    float s = -p.y;
    if (s < -.4 || s > bounds.z) return vec3(0.);
    float spread = shape.x;
    vec3 sum = vec3(0.);
    #ifdef VEIL
      // In thin air the exhaust swells into a bell hundreds of metres wide,
      // brightest where the eye looks along its skin, lit by the coming dawn.
      float mouth = 5. + pow(max(s, 0.), .6) * 5.6 * spread;
      float d = length(p.xz);
      vec4 roll = textureLod(puffs, vec3(p.x, p.y + bounds.w * 420., p.z) / 900., 0.);
      float skin = (d / mouth - .78 - .2 * (roll.b - .5)) / .17;
      float shell = exp(-skin * skin), fill = smoothstep(1.05, .2, d / mouth);
      float tail = exp(-s / (bounds.y * .22)) * smoothstep(0., 40., s) * smoothstep(bounds.y, bounds.y * .55, s);
      float drive = 0.;
      for (int i = 0; i < ${MAX}; i++) drive = max(drive, engines[i].w);
      vec3 tint = mix(cool * vec3(.55, .8, 1.1), dawnTint * 2.4 + vec3(.05, .09, .2), smoothstep(40., 900., s));
      sum = tint * (shell * .34 + fill * fill * .05) * (.35 + 1.1 * roll.r * roll.r) * tail * drive * 16. / (16. + mouth) * smoothstep(.02, .4, spread) * .4;
    #else
    float widen = .034 + .2 * spread;
    float near = smoothstep(1., 26., s);
    // The gas streams past faster than a tile of noise repeats.
    vec3 flow = vec3(p.x, p.y + bounds.w * 210., p.z);
    vec4 roll = textureLod(puffs, flow / 46., 0.);
    vec4 lick = textureLod(puffs, flow / 15. + roll.b * .3, 0.);
    float eaten = shape.z * near * ((1. - roll.r) * .8 + (1. - lick.g) * .75);
    for (int i = 0; i < ${MAX}; i++) {
      vec4 e = engines[i];
      if (e.w <= 0.) continue;
      float radius = e.z * .9 + s * widen;
      vec2 off = p.xz - e.xy * (1. - .5 * smoothstep(10., 90., s) * (1. - spread));
      float d = length(off) / radius;
      float thin = pow(clamp(e.z / radius, 0., 1.), 1.1);
      float len = shape.y * (.35 + .65 * e.w) * (.55 + e.z * .22);
      float along = s / len;
      float body = exp(-1.9 * d * d) * exp(-along * .85) * smoothstep(-.4, .5, s) * smoothstep(bounds.y, bounds.y * .5, s);
      // Mach diamonds stand in the first few widths, while there is air.
      float gap = e.z * 2.5 * (1. + .5 * pitchOf);
      float cell = fract(s / gap - .12);
      float cone = smoothstep(.42 * (1. - abs(2. * cell - 1.)) + .06, .0, d) * smoothstep(0., .2, cell) * smoothstep(1., .75, cell);
      float diamonds = cone * exp(-s / (gap * 3.6)) * (.25 + 1.5 * shape.w) * (1. - spread);
      // Each kick sends a bright front down the flame.
      vec2 front = (s - kicks.xz * 300.) / (10. + 50. * kicks.xz);
      float beat = kicks.y * exp(-kicks.x * 3.4 - front.x * front.x) + kicks.w * exp(-kicks.z * 3.4 - front.y * front.y);
      float h = clamp(body * (1.15 + .9 * beat) - eaten * (.1 + .5 * d * d + .28 * min(along, 1.4)), 0., 1.4) * (.45 + .75 * e.w);
      vec3 flame = blackbody(h) * mix(.5, 1., thin);
      vec3 blue = cool * (body * .5 + h * h * 1.2) + vec3(.9, .95, 1.) * h * h * h * 2.2;
      sum += (mix(flame, blue, smoothstep(0., .85, spread)) + mix(hot, vec3(1., .86, .66), .6) * diamonds * 2.4 * e.w) * dim * 3.1;
    }
    #endif
    return sum * power;
  }
  #endif

  void main() {
    vec3 ro = turn * (cameraPosition - origin);
    vec3 far = place - cameraPosition;
    float scale = length(far) / max(ahead, 1e-3);
    vec3 rd = normalize(turn * far);
    // Clip the ray to this volume: a cylinder about the axis, or the box
    // along the trench.
    float t0 = 0., t1 = 1e6;
    #ifdef SPLASH
      vec3 lo = vec3(-34., -bounds.z - 1., -bounds.y), hi = vec3(34., -bounds.z + 30., bounds.y);
      vec3 a = (lo - ro) / rd, b = (hi - ro) / rd;
      vec3 near = min(a, b), away = max(a, b);
      t0 = max(0., max(near.x, max(near.y, near.z)));
      t1 = min(away.x, min(away.y, away.z));
    #else
      float qa = dot(rd.xz, rd.xz), qb = dot(ro.xz, rd.xz), qc = dot(ro.xz, ro.xz) - bounds.x * bounds.x;
      float qd = qb * qb - qa * qc;
      if (qd < 0.) discard;
      float root = sqrt(qd);
      t0 = max(0., (-qb - root) / qa);
      t1 = (-qb + root) / qa;
      float ya = (.4 - ro.y) / rd.y, yb = (-bounds.y - ro.y) / rd.y;
      t0 = max(t0, min(ya, yb));
      t1 = min(t1, max(ya, yb));
    #endif
    t1 = min(t1, sceneDepth() * scale);
    if (t1 <= t0) discard;
    #ifdef VEIL
      const int STEPS = 30;
    #else
      const int STEPS = 44;
    #endif
    float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))) + bounds.w * 7.);
    float dt = (t1 - t0) / float(STEPS);
    vec3 sum = vec3(0.);
    for (int i = 0; i < STEPS; i++) sum += field(ro + rd * (t0 + (float(i) + jitter) * dt));
    sum *= dt * .12 * mix(smokeAhead(), 1., .18);
    float cover = clamp(dot(sum, vec3(1.)) * 2., 1e-4, 1.);
    gl_FragColor = vec4(sum / cover, cover);
  }`;

export function createPlume(puffs, over) {
  const shared = {
    ...over,
    puffs: { value: puffs },
    turn: { value: new THREE.Matrix3() },
    origin: { value: v3() },
    engines: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
    shape: { value: new THREE.Vector4() },
    kicks: { value: new THREE.Vector4(9, 0, 9, 0) },
    hot: { value: new THREE.Color(1, 0.42, 0.12) },
    cool: { value: new THREE.Color(0.5, 0.66, 1) },
    dawnTint: { value: new THREE.Color(0, 0, 0) },
    pitchOf: { value: 0.5 },
    dim: { value: 1 },
    power: { value: 0 },
  };
  function volume(define, geometry) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, bounds: { value: new THREE.Vector4(1, 1, 1e5, 0) } },
      defines: define ? { [define]: "" } : {},
      vertexShader, fragmentShader,
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    return mesh;
  }
  // Unit shapes, scaled to each volume's bounds every frame.
  const tube = new THREE.CylinderGeometry(1, 1, 1, 24, 1);
  tube.translate(0, -0.5, 0);
  const jet = volume(null, tube);
  const veil = volume("VEIL", tube);
  const splash = volume("SPLASH", new THREE.BoxGeometry(1, 1, 1));
  splash.material.uniforms.power = { value: 0 }; // fades as the vehicle climbs away
  const group = new THREE.Group();
  group.add(veil, jet, splash);
  const inverse = new THREE.Quaternion(), local = v3(), matrix = new THREE.Matrix4();

  /**
   * `rig`: root (the vehicle), engines for this stage with their drive,
   * the height of the nozzle plane, and how far below it the ground is.
   */
  function update({ root, engines, exit, floor, spread, length, turbulence, diamonds, pitch, power, dim, time, camera, pad, dawnTint, hot, cool, kicks }) {
    group.visible = power > 0.002;
    if (!group.visible) return;
    shared.origin.value.set(0, exit, 0).applyQuaternion(root.quaternion);
    inverse.copy(root.quaternion).invert();
    shared.turn.value.setFromMatrix4(matrix.makeRotationFromQuaternion(inverse));
    let widest = 0;
    for (let i = 0; i < MAX; i++) {
      const e = engines[i];
      shared.engines.value[i].set(e?.x ?? 0, e?.z ?? 0, e?.radius ?? 1, e?.drive ?? 0);
      if (e) widest = Math.max(widest, Math.hypot(e.x, e.z) + e.radius);
    }
    shared.shape.value.set(spread, length, turbulence, diamonds);
    shared.kicks.value.fromArray(kicks);
    shared.pitchOf.value = pitch;
    shared.dim.value = dim;
    shared.power.value = power;
    shared.dawnTint.value.copy(dawnTint);
    shared.hot.value.copy(hot);
    shared.cool.value.copy(cool);

    local.copy(camera.position).sub(shared.origin.value).applyQuaternion(inverse);
    const place = (mesh, radius, reach) => {
      const within = Math.min(reach, floor);
      mesh.material.uniforms.bounds.value.set(radius, within, floor, time);
      mesh.position.copy(shared.origin.value);
      mesh.quaternion.copy(root.quaternion);
      mesh.scale.set(radius, within, radius);
      mesh.translateY(0.4);
      // From inside the volume its back faces are all there is to draw.
      const inside = Math.hypot(local.x, local.z) < radius * 1.02 && local.y < 1 && local.y > -within - 1;
      mesh.material.side = inside ? THREE.BackSide : THREE.FrontSide;
    };
    const reach = length * 4.2;
    place(jet, widest * 1.6 + reach * (0.034 + 0.2 * spread) * 1.6, reach);
    veil.visible = spread > 0.02;
    if (veil.visible) {
      const far = 300 + 2600 * spread;
      place(veil, 10 + far ** 0.6 * 5.6 * spread * 1.3, far);
    }
    // The trench only matters while the flame still reaches it.
    splash.visible = floor < 160;
    if (splash.visible) {
      const run = 120;
      splash.material.uniforms.bounds.value.set(0, run, floor, time);
      splash.material.uniforms.power.value = power * Math.exp(-(floor - 6.4) / 38);
      splash.position.copy(pad).add(local.set(0, -12 + 14.5, 0));
      splash.quaternion.identity();
      splash.scale.set(68, 31, run * 2);
      const eye = local.copy(camera.position).sub(splash.position);
      const inside = Math.abs(eye.x) < 35 && Math.abs(eye.y) < 16 && Math.abs(eye.z) < run + 1;
      splash.material.side = inside ? THREE.BackSide : THREE.FrontSide;
    }
  }

  function dispose() {
    tube.dispose();
    splash.geometry.dispose();
    for (const mesh of [jet, veil, splash]) mesh.material.dispose();
  }
  return { group, update, dispose };
}
