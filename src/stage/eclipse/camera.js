// Live coverage. Start with the whole band, then cut to the musician
// carrying a phrase. Use song time so a seek always lands on the same shot.
import * as THREE from "three";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { V, clamp, smooth } from "../parts.js";

// During portrait shots keep the subject and their hands sharp and let the
// stage lamps fall out of focus. Read the actual scene depth from the same
// render, so haze, reflections and light shafts need no second geometry pass.
export class ConcertPass extends RenderPass {
  constructor(scene, camera) {
    super(scene, camera);
    this.focus = 0;
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, samples: 2, depthTexture: new THREE.DepthTexture(1, 1),
    });
    this.lens = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null }, depth: { value: null }, aperture: { value: new THREE.Vector2() },
        focus: { value: 0 }, near: { value: camera.near }, far: { value: camera.far },
      },
      vertexShader: /* glsl */`
        varying vec2 coord;
        void main() {
          coord = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 coord;
        uniform sampler2D tDiffuse, depth;
        uniform vec2 aperture;
        uniform float focus, near, far;
        void main() {
          float z = texture2D(depth, coord).x;
          float invDistance = (1. - z) / near + z / far;
          float coc = smoothstep(0.13, 0.84, abs(1. - focus * invDistance));
          vec3 sum = texture2D(tDiffuse, coord).rgb;
          if (coc > 0.01) {
            vec2 off = vec2(1., 0.);
            for (int i = 0; i < 20; i++) {
              off = mat2(-0.73737, 0.67549, -0.67549, -0.73737) * off;
              vec2 sampleAt = coord + aperture * coc * sqrt(float(i + 1) * 0.05) * off;
              sum += texture2D(tDiffuse, sampleAt).rgb;
            }
            sum /= 21.;
          }
          vec2 edge = coord - 0.5;
          gl_FragColor = vec4(sum * (1. - 0.62 * dot(edge, edge)), 1.);
        }`,
    });
  }

  release() {
    this.target.dispose();
  }

  render(renderer, write, read) {
    if (!this.focus) return super.render(renderer, write, read);
    this.target.setSize(read.width, read.height);
    super.render(renderer, write, this.target);
    this.lens.uniforms.depth.value = this.target.depthTexture;
    this.lens.uniforms.focus.value = this.focus;
    this.lens.uniforms.aperture.value.set(0.009 / this.camera.aspect, 0.009);
    this.lens.render(renderer, read, this.target);
  }
}

// A sightline to the instrument, in the player's local coordinate system.
// Each camera tracks slightly across the shot rather than orbiting the head.
function portrait({ seat, part }) {
  const { role, model } = part;
  const side = seat.x < 0 ? -1 : 1;
  // Target x, height, depth, yaw, pitch and distance.
  if (model === "piano" || model === "harpsichord") return [-0.42, 0.99, 0.06, -0.68, 0.31, 3.35];
  if (role === "drums") return [0, 1.0, -0.05, 0.43 * side, 0.32, 3.32];
  if (role === "harp") return [0, 1.04, 0.17, -0.32, 0.08, 3.33];
  if (role === "strings" || role === "cello") return [0.06, 0.99, 0.21, 0.34, 0.11, 2.96];
  if (role === "upright") return [0.07, 1.28, 0.21, -0.47, 0.02, 3.36];
  if (role === "keys" && !model.includes("synth")) return [0, 0.95, 0.23, side * 0.59, 0.32, 3.42];
  if (role === "keys" || role === "mallets") return [0, 1.23, 0.33, side * 0.54, 0.33, 3.12];
  if (role === "guitar" || role === "bass") return [0.08, 1.29, 0.12, 0.46, 0.02, 2.9];
  return [0, 1.33, 0.2, side * 0.49, 0.06, 2.88];
}

function feature(players, start) {
  const choices = [];
  for (const player of players) {
    const { seat, part, line } = player;
    if (seat.index || part.role === "orchestra") continue;
    // Count active beats, not the individual keys of a chord. Avoid
    // cutting to a musician who's about to spend most of the shot resting.
    const beats = new Set();
    for (const note of line.events) {
      if (note.t >= start + 32) break;
      if (note.t + note.d < start) continue;
      const first = Math.max(0, Math.floor((note.t - start) / 4));
      const last = Math.min(7, Math.floor((note.t + note.d - start) / 4));
      for (let beat = first; beat <= last; beat++) beats.add(beat);
    }
    if (beats.size < 3 || !(beats.has(0) || beats.has(1))) continue;
    const [x, y, z, angle, pitch, distance] = portrait(player);
    const target = V(x, y, z).applyAxisAngle(V(0, 1, 0), seat.yaw).add(player.root.position);
    // Reject an angle that would shoot through a nearer performer or rig.
    const blocked = (yaw) => players.some(({ seat: other }) => {
      if (other === seat) return false;
      const dx = other.x - target.x;
      const dz = other.z - target.z;
      const along = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const across = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      return along > 0.28 && along < distance + 0.6 && Math.abs(across) < other.wide * 0.51 + 0.32;
    });
    const angles = seat.row ? [angle, -angle, 0, -0.88, 0.88] : [angle];
    const yaw = angles.map((a) => seat.yaw + a).find((a) => !blocked(a));
    if (yaw !== undefined) choices.push({ target, yaw, pitch, distance, weight: beats.size + (part.id === "synth-lead" || part.role === "violin" ? 2 : 0) });
  }
  if (!choices.length) return null;
  choices.sort((a, b) => b.weight - a.weight);
  return choices[Math.floor(start / 128) % choices.length];
}

export function direct(players, seating) {
  const count = seating.rows.length;
  // Centre of attention, downward pitch and minimum dolly distance.
  const [height, z, pitch, minimum] = [
    [1.42, 0, 0.132, 7.03],
    [1.47, 0.36, 0.132, 9.55],
    [1.75, -0.63, 0.144, 12.18],
  ][count - 1];
  const shots = new Map();
  const centre = V(0, height, z);
  return (camera, view, { time, calm, pos, playing }) => {
    const start = Math.floor(pos / 128) * 128 + 64;
    const cutting = playing && !calm && !view.manual && pos >= start && pos < start + 32;
    if (cutting && !shots.has(start)) shots.set(start, feature(players, start));
    const shot = cutting && shots.get(start);
    const slide = smooth((pos - start) / 32);
    const target = shot ? shot.target : centre;
    const drift = calm || view.manual ? 0 : Math.sin(time * 0.12);
    const yaw = shot ? shot.yaw + (slide - 0.5) * 0.18 : view.dragYaw + 0.031 * drift;
    const angle = shot ? shot.pitch - slide * 0.045 : clamp(pitch + view.dragPitch + 0.004 * drift, -0.025, 0.95);
    let distance = shot ? shot.distance * (1.05 - 0.1 * slide) : minimum;
    if (!shot) {
      // Fit the actual depth of each section. A wide riser at the back
      // should not make the musicians downstage look tiny.
      const tan = Math.tan(camera.fov * Math.PI / 360) * camera.aspect;
      for (const s of seating.seats) {
        distance = Math.max(distance, (Math.abs(s.x) + s.wide / 2 + 0.46) / tan + s.z - centre.z + 0.33);
      }
      if (!calm && !view.manual) distance += 0.09 * (1 - Math.cos(time * 0.18));
    }
    camera.position.set(Math.sin(yaw) * Math.cos(angle), Math.sin(angle), Math.cos(yaw) * Math.cos(angle));
    camera.position.multiplyScalar(distance).add(target);
    camera.lookAt(target);
    return shot ? distance : 0;
  };
}
