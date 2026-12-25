import * as THREE from "three";
import { AIR } from "./air.js";

// Lamps as points of light: the bloom in the lens does the rest. Positions
// are in the world, so a set can belong to the train or stand by the line.
export function createLamps(air, most) {
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(most * 3), 3);
  const tint = new THREE.BufferAttribute(new Float32Array(most * 4), 4);
  position.setUsage(THREE.DynamicDrawUsage);
  tint.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("tint", tint);
  geometry.setDrawRange(0, 0);
  const uniforms = { ...air.uniforms, height: { value: 720 } };
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
      attribute vec4 tint;
      uniform float height;
      varying vec3 world, colour;
      void main() {
        world = position;
        colour = tint.rgb;
        vec4 mv = viewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(tint.a * height * projectionMatrix[1][1] / max(.5, -mv.z), 2., 220.);
      }`,
    fragmentShader: /* glsl */`
      ${AIR}
      varying vec3 world, colour;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = smoothstep(.32, .12, r) + .22 * pow(max(0., 1. - r), 2.5);
        gl_FragColor = vec4(colour * core * airClear(world), 1.);
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 8;
  let count = 0;
  return {
    points,
    begin() { count = 0; },
    /** `size` is the lamp's glow across, in metres. */
    add(p, r, g, b, size) {
      if (count >= most) return;
      position.setXYZ(count, p.x, p.y, p.z);
      tint.setXYZW(count++, r, g, b, size);
    },
    commit(height) {
      geometry.setDrawRange(0, count);
      position.needsUpdate = tint.needsUpdate = true;
      uniforms.height.value = height;
    },
    set height(value) { uniforms.height.value = value; },
  };
}
