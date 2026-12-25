import * as THREE from "three";
import { dice, surfaces, tau, v } from "./geometry.js";
import { plates } from "./plates.js";
import { fan } from "./fan.js";
import { chimneys } from "./chimneys.js";

const { sin, cos, PI } = Math;

// Round, fluted mushroom caps on stems of different lengths. A ring of
// pearls around each mouth catches light as the cap opens.
function bells() {
  const { sheet, geometry } = surfaces();
  const rng = dice(876);
  for (let i = 0; i < 13; i++) {
    const a = i * 2.4, d = Math.sqrt(i / 13);
    const h = 0.91 - d * 0.51 + 0.15 * rng();
    const x = cos(a) * d * 0.43, z = sin(a) * d * 0.37;
    const r = 0.128 + rng() * 0.047;
    sheet(18, 12, (s, t) => {
      const u = tau * s, rim = Math.exp(-((t - 0.84) ** 2) * 110);
      const rib = cos(9 * u);
      const radius = r * (0.22 + 0.86 * rim + 0.048 * rib) * (1 - t ** 21);
      const y = (h + 0.2) * t - 0.2 - 0.07 * t ** 15;
      const p = v(x * t + radius * cos(u), y - 0.06 * sin(u) * rim, z * t + radius * sin(u));
      return [p, t * (0.13 + 0.26 * t + (0.93 + 0.74 * rib) * rim) + 2.4 * t ** 23, t, t * t];
    });
  }
  return geometry();
}

// A family of soft corals. The thin whips draw quick subdivisions, and
// the longer fronds form a thicket with glowing, scalloped edges.
function polyps(plume = false) {
  const { sheet, geometry } = surfaces();
  const rng = dice(298);
  const count = plume ? 14 : 28;
  for (let i = 0; i < count; i++) {
    const a = i * 2.4, d = Math.sqrt(i / count);
    const x = cos(a) * d, z = sin(a) * d;
    const len = 0.83 + 0.28 * rng() - 0.27 * d;
    const curl = 0.23 * (rng() - 0.5);
    const brightness = 0.54 + 0.63 * rng();
    sheet(plume ? 8 : 5, plume ? 24 : 15, (s, t) => {
      const tip = Math.exp(-((t - 0.93) ** 2) * 450);
      const ripple = (1 + cos(t * 63)) / 2;
      const width = plume ? 0.02 + (0.056 + 0.023 * ripple) * sin(PI * t) : 0.041 - t * 0.017 + 0.018 * tip;
      const r = width * (1 - t ** 30);
      const stem = 0.09 + 0.38 * t * t;
      const p = v(x * stem + curl * sin(6 * t) * t + r * cos(s * tau),
        (len + 0.18) * t - 0.18, z * stem + r * sin(s * tau) * (plume ? 0.34 : 1));
      const lamp = plume ? 0.98 * ripple * cos(tau * s) ** 6 : 1.52 * tip;
      return [p, (0.07 + 0.31 * t + lamp) * brightness, t, t * t];
    });
  }
  return geometry();
}

const bodies = { polyps, plume: () => polyps(true), bells, chimneys, fan, plates };

// One instanced draw per species. Paint holds light, distance from the root
// and flexibility. Signal carries this instrument's envelope and selection.
export function colony(species, count) {
  const shape = bodies[species]();
  const signal = new THREE.InstancedBufferAttribute(new Float32Array(4 * count), 4);
  shape.setAttribute("signal", signal.setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({
    uniforms: { clock: { value: 0 } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float clock;
      attribute vec3 paint;
      attribute vec4 signal;
      varying vec3 color;

      void main() {
        vec3 p = position;
        float level = signal.x, attack = signal.y, pitch = signal.z;
        float t = paint.y, flex = paint.z;
        float phase = instanceMatrix[3].x * 2.4;
        float wave = sin(clock * 1.47 + phase - 4. * t);
        p.x += (.071 * wave + .047 * sin(clock * 1.8 + 9. * p.z) + .087 * pitch) * flex;
        p.xz *= 1. + attack * .23 * flex;
        // Let the same species lean and branch differently as it colonises
        // different faces of the rock. All deformation fades at the foot.
        p.x += .075 * sin(phase + 6. * p.z + p.y * 2.) * flex;
        p.y += (.19 * attack + .14 * pitch) * flex;
        vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
        float edge = pow(max(0., 1. - abs(n.z)), 2.);
        float key = abs(dot(n, vec3(-.32, .83, .46)));
        float caustic = smoothstep(.74, 1., sin(clock * 3.3 - 8. * t + phase));
        float light = paint.x * (.173 + level * (.57 + .44 * caustic) + attack * 1.05 + signal.w * .52);
        float pore = sin(63. * position.y + 36. * position.z + phase) * sin(27. * position.x + phase);
        light *= (.57 + .56 * key + .1 * pore) * smoothstep(-.13, .48, p.y);
        color = instanceColor * (light + edge * t * (.035 + .12 * level));
        color += vec3(.006, .065, .1) * t * (edge + .26 * key) + .1 * max(light - 1.5, 0.);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 color;
      void main() { gl_FragColor = vec4(vec3(.002, .008, .013) + color, 1.); }`,
  });
  const mesh = new THREE.InstancedMesh(shape, material, count);
  mesh.frustumCulled = false;
  return mesh;
}
