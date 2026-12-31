import * as THREE from "three";
import { tau, v3 } from "./build.js";
import { overChunk } from "./film.js";

// Telemetry trails: one ribbon in the wake for each melodic line. A point
// on the ribbon is the part as it was a moment ago, so pitch draws the
// trail's shape and each note travels down it as a bright stretch.
const POINTS = 76, SPAN = 3.4; // seconds of history
// Width, and the ribbon's cross-section, for each kind of instrument.
const STYLES = { strings: [1.15, 0], brass: [1.3, 1], wind: [1.1, 2], synth: [0.8, 3] };

const material = (over) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { tint: { value: new THREE.Color() }, style: { value: 0 }, ...over },
  vertexShader: /* glsl */`
    attribute vec3 mark; // edge, distance along, level
    varying vec3 at;
    void main() {
      at = mark;
      gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);
    }`,
  fragmentShader: /* glsl */`${overChunk}
    varying vec3 at;
    uniform vec3 tint;
    uniform float style;
    void main() {
      float edge = abs(at.x), along = at.y;
      float shape;
      if (style < .5) shape = smoothstep(.34, 0., abs(edge - .62)) + .12 * (1. - edge);   // two filaments
      else if (style < 1.5) shape = (1. - edge * edge) * .45 + smoothstep(.5, .1, edge) * .7;     // a broad band
      else if (style < 2.5) shape = smoothstep(.5, 0., edge) * (.25 + .75 * smoothstep(.2, .5, abs(fract(along * 26.) - .5))); // beads
      else shape = smoothstep(.2, 0., edge) * 1.5 + smoothstep(.12, 0., abs(edge - .7)) * .35 + .07 * (1. - edge);                    // a hard line in a halo
      float fade = pow(clamp(1. - along, 0., 1.), 1.6) * smoothstep(0., .03, along);
      gl_FragColor = vec4(tint * shape * fade * (.08 + 3. * at.z * at.z) * seen(.5), 1.);
    }`,
});

export function createTrails(over) {
  const group = new THREE.Group();
  let trails = [];
  const a = v3(), b = v3(), side = v3(), out = v3(), wake = v3(), eye = v3(), anchor = v3();

  function clear() {
    for (const { mesh } of trails) {
      group.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    trails = [];
  }

  /** `members`: the cast's trail elements with their baked parts. */
  function assign(members) {
    clear();
    trails = members.map(({ slot, count, style, color, part }) => {
      const geometry = new THREE.BufferGeometry();
      const position = new THREE.Float32BufferAttribute(new Float32Array(POINTS * 6), 3);
      const mark = new THREE.Float32BufferAttribute(new Float32Array(POINTS * 6), 3);
      position.setUsage(THREE.DynamicDrawUsage);
      mark.setUsage(THREE.DynamicDrawUsage);
      const index = [];
      for (let k = 0; k < POINTS - 1; k++) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2);
      geometry.setAttribute("position", position);
      geometry.setAttribute("mark", mark);
      geometry.setIndex(index);
      const skin = material(over);
      const [width, shape] = STYLES[style] ?? STYLES.synth;
      skin.uniforms.tint.value.setRGB(color[0], color[1], color[2]);
      skin.uniforms.style.value = shape;
      const mesh = new THREE.Mesh(geometry, skin);
      mesh.frustumCulled = false;
      mesh.renderOrder = 5;
      group.add(mesh);
      return { mesh, position, mark, part, width, angle: 0.5 + slot * tau / Math.max(3, count), points: Array.from({ length: POINTS }, () => v3()) };
    });
  }

  /**
   * `wind` is where the wake goes, in the world, in metres per second;
   * `sps` seconds per sixteenth; `reach` how far pitch throws the trail.
   */
  function update({ root, step, sps, wind, base, radius, reach, thickness, camera, calm, pixel }) {
    eye.copy(camera.position);
    for (const trail of trails) {
      const { part, points, position, mark } = trail;
      out.set(Math.cos(trail.angle), 0, Math.sin(trail.angle)).applyQuaternion(root.quaternion);
      anchor.set(0, base, 0).applyQuaternion(root.quaternion).addScaledVector(out, radius);
      for (let k = 0; k < POINTS; k++) {
        const ago = k / (POINTS - 1) * SPAN;
        const then = step - ago / sps;
        // The line is stiff: it settles into a smoother curve the older it is.
        const soft = (0.05 + 0.16 * ago) / sps;
        const pitch = calm ? 0.5 : (part.pitch(then - 2 * soft) + 2 * part.pitch(then - soft) + 3 * part.pitch(then) + 2 * part.pitch(then + soft) + part.pitch(then + 2 * soft)) / 9;
        points[k].copy(anchor).addScaledVector(wind, ago)
          .addScaledVector(out, (pitch - 0.5) * reach * (0.35 + 0.65 * Math.min(1, ago * 4)) * (1 + 0.35 * ago));
      }
      for (let k = 0; k < POINTS; k++) {
        const ago = k / (POINTS - 1) * SPAN;
        const then = step - ago / sps;
        const level = Math.min(1.4, part.level(then) * 0.75 + part.attack(then) * 0.6);
        a.copy(points[Math.min(POINTS - 1, k + 1)]).sub(points[Math.max(0, k - 1)]);
        b.copy(eye).sub(points[k]);
        // Never thinner than a couple of pixels, however far the camera is.
        const wide = Math.max(thickness * (0.6 + 0.7 * level) * (1 + 0.3 * ago), b.length() * pixel * 1.1) * trail.width * Math.min(1, 0.25 + ago * 1.6);
        side.crossVectors(a, b).normalize().multiplyScalar(wide);
        position.setXYZ(k * 2, points[k].x + side.x, points[k].y + side.y, points[k].z + side.z);
        position.setXYZ(k * 2 + 1, points[k].x - side.x, points[k].y - side.y, points[k].z - side.z);
        mark.setXYZ(k * 2, 1, k / (POINTS - 1), level);
        mark.setXYZ(k * 2 + 1, -1, k / (POINTS - 1), level);
      }
      position.needsUpdate = mark.needsUpdate = true;
    }
    wake.copy(wind);
  }

  return { group, assign, update, dispose: clear };
}
