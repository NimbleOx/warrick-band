import * as THREE from "three";
import { dice, smoothstep, surfaces, tau, v } from "./geometry.js";

// The same eroded rock surface supports the reef and the instrument corals.
// Sloping fingers of rock descend from opposite sides of a narrow cleft.
export function seabed(x, z) {
  const { sin, cos, exp, abs } = Math;
  const ridge = (u, width) => exp(-((u / width) ** 2));
  const shore = smoothstep(abs(x), 1.6, 9.8);
  const sill = 1.54 * ridge(x + 6 + 0.71 * (z - 13), 1.74) + 1.23 * ridge(x - 4.7 + 0.45 * (z - 12), 1.38);
  const relief = 0.32 * sin(x * 1.58 + z * 0.93) + 0.21 * cos(z * 2.53 - x)
    + 0.13 * sin(x * 4.63 + z * 1.44) + 0.055 * cos(7 * x - 5 * z);
  const channel = 0.92 * ridge(x - 5.27, 2.62) * (1 - smoothstep(z, 12.1, 14.6));
  return -6.34 + 2.57 * shore - channel + (sill + 0.65) * (1 - smoothstep(z, 11.9, 16.7))
    + relief - 2.8 * ridge(x - 0.88, 1.19) - 0.43 * (z - 13.2)
    - 3.7 * (1 - smoothstep(z, 9, 11.35)) - 2.1 * smoothstep(z, 16.7, 19);
}

// The near wall of the trench moves past the lens on the descent. Small
// colonies of filter feeders light up at the tips of the branching coral.
export function createReef(scene, grain) {
  const rng = dice(6472);
  const { sheet, spine, geometry } = surfaces();
  const { sin, cos } = Math;

  function fan(p, angle, size, forks) {
    const bend = rng() - 0.5;
    const mid = p.clone().add(v(sin(angle), cos(angle), bend).multiplyScalar(size * 0.57));
    const tip = mid.clone().add(v(sin(angle + bend), cos(angle + bend), rng() - 0.5).multiplyScalar(size * 0.56));
    const tint = rng() < 0.72 ? 0.27 : 1.26;
    spine([p, mid, tip], (t) => (0.017 + size * 0.054) * (1 - 0.6 * t) + (forks ? 0 : 0.024 * t ** 5),
      (t) => [forks ? 0 : tint * t ** 5, 0.18 + 0.52 * t, 0.02], 4, 4);
    if (forks) {
      fan(mid, angle + 0.37 + rng() * 0.66, size * 0.69, forks - 1);
      fan(tip, angle - rng() * 0.66, size * 0.74, forks - 1);
      if (rng() < 0.53) fan(tip, angle + 0.37 + rng() * 0.54, size * 0.63, forks - 1);
    }
  }
  function tuft(p, height) {
    for (let i = 0; i < 10; i++) {
      const t = rng() * tau, len = height * (0.2 + 0.68 * rng());
      const width = len * (0.23 + 0.6 * rng());
      const end = p.clone().add(v(width * sin(t), len, width * cos(t)));
      const r = 0.006 + rng() * 0.021, power = 0.19 + 1.3 * rng() ** 3;
      spine([p, p.clone().lerp(end, 0.59).add(v(0.18 * len, 0, 0)), end],
        (u) => r * (0.64 + 1.26 * Math.sin(3.55 * u) ** 6 + 1.5 * u ** 9) * (1 - u ** 21),
        (u) => [power * u ** 6, 0.2 + u, 0.13 * u ** 2], 8, 5);
    }
  }

  // A fine mesh in the foreground, continuing under the edges of wide views.
  sheet(246, 80, (u, t) => {
    const f = 2 * u - 1, x = 12 * f + 40 * f ** 15;
    const z = 9 + 11 * t, ridge = (rng() - 0.5) * 0.161;
    return [v(x, seabed(x, z) + ridge, z), 0, 0.69 + ridge * 3];
  });

  // Broken basalt with small outgrowths between the rocks. The dark
  // vegetation silhouettes the glowing tips, particularly on sparse songs.
  for (let i = 0; i < 560; i++) {
    const x = (rng() - 0.5) * 22, z = 11.23 + 5.55 * rng();
    const r = 0.076 + rng() ** 3 * 0.48;
    const y = seabed(x, z) - r * 0.32;
    const tilt = rng() * 1.2 - 0.6;
    sheet(7, 4, (s, t) => {
      const a = tau * s, b = Math.PI * t;
      const d = r * (0.87 + 0.3 * rng()) * sin(b);
      return [v(x + d * cos(a) + r * tilt * cos(b), y + r * cos(b) * 0.73, z + d * sin(a)), 0, 0.52 + 0.34 * rng()];
    });
    if (i % 6 === 0) tuft(v(x, y, z), r + 0.23 + rng() * 0.53);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 17; i++) {
      const x = side * (2.3 + 7.8 * rng()), z = 11.2 + 5 * rng();
      const outer = Math.abs(x) > 8.15;
      fan(v(x, seabed(x, z) - 0.21, z), -side * (0.12 + 0.56 * rng()),
        outer ? 0.49 + 0.55 * rng() : 0.18 + 0.33 * rng(), outer ? 4 : 3);
    }
  }

  const mat = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 }, flash: { value: 0 }, field: { value: grain } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec3 paint, reflection;
      varying vec3 bounce, positionOnReef;
      varying vec3 tint, n;
      varying float shade;
      uniform float clock;
      void main() {
        vec3 p = position;
        p.x += paint.z * sin(clock * 1.4 + p.x * .7 + p.y);
        tint = paint;
        bounce = reflection;
        positionOnReef = position;
        n = normal;
        shade = p.x + p.z * .39;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 tint, n;
      varying float shade;
      varying vec3 bounce, positionOnReef;
      uniform float flash, clock;
      uniform highp sampler3D field;
      void main() {
        vec3 p = positionOnReef;
        vec3 pores = texture(field, p * .51).rgb - .5;
        vec3 mineral = texture(field, p * .091).rgb - .5;
        vec3 N = normalize(n + .37 * pores + .28 * mineral) * (gl_FrontFacing ? 1. : -1.);
        float rim = pow(max(0., dot(N, normalize(vec3(-.25, .75, -.58)))), 3.);
        vec3 stone = vec3(.003, .01, .018) + vec3(.009, .14, .22) * rim;
        float grain = 1.7 * pores.y + mineral.r;
        float vein = sin(9. * p.x + 6. * p.y + 2. * sin(8. * p.z) + 3. * mineral.z);
        float ripple = sin(4. * p.x - 7. * p.z + sin(9. * p.y + 1.7 * clock) + clock);
        stone += vec3(.002, .025, .043) * (.36 + .64 * max(0., N.y)) * (.5 + .5 * vein);
        stone *= (.93 + .28 * grain + .34 * ripple);
        vec3 glow = mix(vec3(.04, .67, 1.), vec3(.65, .065, 1.), .5 + .5 * sin(shade * 1.27 + .21 * clock));
        gl_FragColor = vec4(stone * tint.y + bounce * (.48 + .13 * grain + rim) + glow * tint.x * (.53 + .55 * flash), 1.);
      }`,
  });
  const rocks = geometry();
  scene.add(new THREE.Mesh(rocks, mat));

  // Cache only the vertices close enough to catch each colony's light.
  const points = rocks.attributes.position;
  const reflection = new THREE.BufferAttribute(new Float32Array(points.count * 3), 3);
  rocks.setAttribute("reflection", reflection.setUsage(THREE.DynamicDrawUsage));
  const lamps = [];
  function illuminate(residents) {
    lamps.length = 0;
    const point = v();
    for (const r of residents) {
      const vertices = [], weights = [];
      for (let i = 0; i < points.count; i++) {
        const d = point.fromBufferAttribute(points, i).distanceToSquared(r.centre) / (r.size * r.size);
        if (d > 1.65) continue;
        vertices.push(3 * i);
        weights.push((1 - d / 1.65) ** 3);
      }
      lamps.push({ r, vertices, weights });
    }
  }
  function update({ time, beat }) {
    mat.uniforms.clock.value = time;
    mat.uniforms.flash.value = beat;
    const light = reflection.array;
    light.fill(0);
    for (const { r, vertices, weights } of lamps) {
      const power = 0.06 + 0.4 * r.level + 0.24 * r.attack;
      for (let j = 0; j < vertices.length; j++) {
        const i = vertices[j], amount = power * weights[j];
        light[i] += r.color.r * amount;
        light[i + 1] += r.color.g * amount;
        light[i + 2] += r.color.b * amount;
      }
    }
    reflection.needsUpdate = true;
  }
  return { illuminate, update };
}
