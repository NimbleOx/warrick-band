import * as THREE from "three";
import { v3 } from "./build.js";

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
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.);
    place = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }`;

const fragmentShader = /* glsl */`
  precision highp float;
  varying vec3 place;
  uniform mat3 turn;            // world to plume space
  uniform vec3 origin;          // the nozzle plane, in the world
  uniform vec4 engines[${MAX}]; // x, z, radius, drive
  uniform vec4 bounds;          // radius and length of this volume, floor below the nozzles, time
  uniform vec4 shape;           // spread in thin air, flame length, turbulence, diamonds
  uniform vec4 kicks;           // age and strength of the last two kicks
  uniform vec3 hot, cool, sunTint;
  uniform float pitchOf, power, dim;
  uniform sampler2D grain;

  float noise(vec2 p) { return texture2D(grain, p).r; }

  #ifdef SPLASH
  // Fire and lit steam driven along the trench, hugging the ground.
  vec3 field(vec3 p) {
    float lift = p.y + bounds.z;                 // height above the trench floor
    float reach = 26. + 96. * power;
    float wide = p.x / (8. + .05 * abs(p.z));
    float body = exp(-wide * wide) * exp(-abs(p.z) / reach) * smoothstep(-1., 2.5, lift);
    float roll = noise(vec2(p.x * .0016 + bounds.w * .011, abs(p.z) * .0011 - bounds.w * .07)) * .65
      + noise(vec2(p.x * .0045 + lift * .003, abs(p.z) * .0034 - bounds.w * .19) + .37) * .35;
    float height = (5. + 10. * roll) * (.6 + .5 * smoothstep(0., 70., abs(p.z)));
    float tall = lift / height;
    float flame = body * exp(-tall * tall) * (.35 + 1.3 * roll);
    float centre = exp(-(p.x * p.x + p.z * p.z) / 150.) * exp(-lift / 7.);
    flame += centre * 2.2;
    return (hot * flame + vec3(1., .9, .8) * flame * flame * .5) * power * 6.;
  }
  #else
  vec3 field(vec3 p) {
    float s = -p.y;
    if (s < -.4 || s > bounds.z) return vec3(0.);
    float spread = shape.x;
    #ifdef VEIL
      float widen = (.02 + .5 * spread) * 1.15;
    #else
      float widen = .028 + .2 * spread;
    #endif
    float swirl = noise(vec2(atan(p.z, p.x) * .012 + s * .0003, s * .0011 - bounds.w * .55));
    float fine = noise(vec2(p.x * .0046 + p.z * .0031, s * .0048 - bounds.w * 1.7) + .5);
    float rough = shape.z * smoothstep(1., 40., s);
    vec3 sum = vec3(0.);
    for (int i = 0; i < ${MAX}; i++) {
      vec4 e = engines[i];
      if (e.w <= 0.) continue;
      float radius = e.z * .92 + s * widen;
      float d = length(p.xz - e.xy) * (1. + rough * (swirl - .5) * 1.5);
      float across = exp(-2.2 * d * d / (radius * radius));
      float thin = pow(e.z / radius, 1.25);
      #ifdef VEIL
        // Sparse gas far behind: mostly sunlight, with a little of its own.
        float tail = exp(-s / (bounds.y * .42)) * smoothstep(0., 60., s);
        float wisp = .55 + .9 * swirl;
        sum += (sunTint * .012 + cool * .04) * e.w * across * tail * wisp * pow(e.z / radius, .5) * spread;
      #else
        float len = shape.y * (.35 + .65 * e.w) * (.55 + e.z * .22);
        float along = exp(-s / len) * smoothstep(-.4, .5, s);
        float body = across * along * thin * (1. - rough * .8 * fine);
        // Mach diamonds stand in the first few widths, while there is air.
        float gap = e.z * 2.3 * (1. + .5 * pitchOf);
        float cell = pow(.5 + .5 * cos(6.2832 * (s / gap - .28)), 3.);
        float core = exp(-9. * d * d / (radius * radius)) * exp(-s / (gap * 4.5));
        float diamonds = cell * core * (.2 + 1.1 * shape.w) * (1. - spread);
        // Each kick sends a bright front down the flame.
        vec2 front = (s - kicks.xz * 340.) / (14. + 60. * kicks.xz);
        float beat = kicks.y * exp(-kicks.x * 3.4 - front.x * front.x) + kicks.w * exp(-kicks.z * 3.4 - front.y * front.y);
        float heat = (body * e.w * (1.6 + 2.4 * beat) + diamonds * e.w) * dim;
        vec3 flame = mix(hot, cool, smoothstep(0., 1., spread));
        sum += flame * heat * 3. + vec3(1., .96, .9) * heat * heat * 4.5;
      #endif
    }
    return sum * power;
  }
  #endif

  void main() {
    vec3 ro = turn * (cameraPosition - origin);
    vec3 rd = normalize(turn * (place - cameraPosition));
    // Clip the ray to this volume: a cylinder about the axis, or the box
    // along the trench.
    float t0 = 0., t1 = 1e6;
    #ifdef SPLASH
      vec3 lo = vec3(-34., -bounds.z - 1., -bounds.y), hi = vec3(34., -bounds.z + 30., bounds.y);
      vec3 a = (lo - ro) / rd, b = (hi - ro) / rd;
      vec3 near = min(a, b), far = max(a, b);
      t0 = max(0., max(near.x, max(near.y, near.z)));
      t1 = min(far.x, min(far.y, far.z));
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
    if (t1 <= t0) discard;
    const int STEPS = ${32};
    float jitter = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584))) + bounds.w * 7.);
    float dt = (t1 - t0) / float(STEPS);
    vec3 sum = vec3(0.);
    for (int i = 0; i < STEPS; i++) sum += field(ro + rd * (t0 + (float(i) + jitter) * dt));
    gl_FragColor = vec4(sum * dt * .12, 1.);
  }`;

export function createPlume(noise) {
  const shared = {
    turn: { value: new THREE.Matrix3() },
    origin: { value: v3() },
    engines: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) },
    shape: { value: new THREE.Vector4() },
    kicks: { value: new THREE.Vector4(9, 0, 9, 0) },
    hot: { value: new THREE.Color(1, 0.42, 0.12) },
    cool: { value: new THREE.Color(0.5, 0.66, 1) },
    sunTint: { value: new THREE.Color(0, 0, 0) },
    pitchOf: { value: 0.5 },
    dim: { value: 1 },
    power: { value: 0 },
    grain: { value: noise },
  };
  function volume(define, geometry) {
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared, bounds: { value: new THREE.Vector4(1, 1, 1e5, 0) } },
      defines: define ? { [define]: "" } : {},
      vertexShader, fragmentShader,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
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
  function update({ root, engines, exit, floor, spread, length, turbulence, diamonds, pitch, power, dim, time, camera, pad, sunTint, hot, cool, kicks }) {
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
    shared.sunTint.value.copy(sunTint);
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
      mesh.material.depthTest = !inside;
    };
    const reach = length * 4.2;
    place(jet, widest * 1.6 + reach * (0.028 + 0.2 * spread) * 1.5, reach);
    veil.visible = spread > 0.02;
    if (veil.visible) {
      const far = 500 + 2600 * spread;
      place(veil, widest * 2 + far * (0.02 + 0.5 * spread) * 1.7, far);
    }
    // The trench only matters while the flame still reaches it.
    splash.visible = floor < 160;
    if (splash.visible) {
      const run = 120;
      splash.material.uniforms.bounds.value.set(0, run, floor, time);
      splash.material.uniforms.power.value = power * Math.exp(-(floor - 6.4) / 45);
      splash.position.copy(pad).add(local.set(0, -12 + 14.5, 0));
      splash.quaternion.identity();
      splash.scale.set(68, 31, run * 2);
      const eye = local.copy(camera.position).sub(splash.position);
      const inside = Math.abs(eye.x) < 35 && Math.abs(eye.y) < 16 && Math.abs(eye.z) < run + 1;
      splash.material.side = inside ? THREE.BackSide : THREE.FrontSide;
      splash.material.depthTest = !inside;
    }
  }

  function dispose() {
    tube.dispose();
    splash.geometry.dispose();
    for (const mesh of [jet, veil, splash]) mesh.material.dispose();
  }
  return { group, update, dispose };
}
