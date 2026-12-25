import * as THREE from "three";
import { crackPath, strike, surfaceAt } from "./fracture.js";

const BUDGET = 52000; // segments
// One colour per fracture track, so a snare and a clap can be told apart.
const TINTS = [[0.75, 0.97, 1], [0.86, 0.8, 1], [0.7, 1, 0.86], [1, 0.9, 0.8], [0.6, 0.85, 1]];

/**
 * Every crack the song will ever make, built once. Each vertex knows the
 * step its blow lands on and how far light must run to reach it, so the
 * shader shows the right ones, at the right stage, for any position.
 */
export function createCracks(u) {
  const uniforms = { ...u, now: { value: 0 }, sps: { value: 0.1 }, scars: { value: 0 }, calm: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      attribute vec4 run;   // step of the blow, distance from it, step it falls away, side of the line
      attribute vec3 mark;  // width, brightness, kind (0 fracture, 1 fissure, 2 a slab's outline)
      attribute vec3 tint;
      attribute vec2 across;
      uniform float now, sps, scars, calm, mirror;
      varying vec3 colour;
      varying float edge, light;
      void main() {
        float born = (now - run.x) * sps;
        float age = max(born, 0.);
        float front = age * (mark.z > 1.5 ? 60. : 130.);
        float reached = smoothstep(run.y - 1.5, run.y + .5, front);
        float lead = (front - run.y) / 6.;
        float head = exp(-lead * lead);
        float flash = exp(-age / (mark.z > .5 ? .16 : .34));
        // A scar is left along the trunk of a fracture. It catches whatever
        // light there is and dulls over the next minute.
        float scar = mark.z < .5 ? scars * smoothstep(.1, .2, mark.x) * (.2 + .8 * exp(-age / 45.)) : 0.;
        float lively = 2.6 * flash * (1. - .6 * calm);
        light = reached * (lively + scar) + 4.5 * head * exp(-age * 2.5) * (1. - .7 * calm);
        light *= mark.y * step(0., born) * step(now, run.z - .001);
        colour = tint;
        edge = run.w;
        vec3 p = position;
        vec4 view = viewMatrix * vec4(p, 1.);
        // Never thinner than a pixel and a half, however far the wall is.
        float width = mark.x * max(1., -view.z / 110.) * (.4 + .6 * min(1., flash * 3.) + .9 * head);
        p.xy += across * run.w * width;
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
        if (light < .002 || (mirror > .5 && p.y < 0.)) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 colour;
      varying float edge, light;
      void main() {
        float core = exp(-edge * edge * 5.);
        vec3 col = colour * light * (.35 * core + 1.4 * core * core * core);
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;

  /** `fractures` and `glitters` are cast parts; `focusAt(step)` is where the camera looks. */
  function build({ fractures, glitters, slabs, opened, focusAt, sps }) {
    const position = [], run = [], mark = [], tint = [], across = [], index = [];
    function line(ax, ay, bx, by, from, to, width, born, bright, kind, colour) {
      const a = surfaceAt(ax, ay, born, slabs, opened), b = surfaceAt(bx, by, born, slabs, opened);
      if (!a || !b) return;
      const until = Math.min(a.until, b.until);
      let nx = -(by - ay), ny = bx - ax;
      const length = Math.hypot(nx, ny) || 1;
      nx /= length;
      ny /= length;
      const first = position.length / 3;
      for (const [x, y, z, d] of [[ax, ay, a.z, from], [bx, by, b.z, to]]) {
        for (const side of [-1, 1]) {
          position.push(x, y, z + 0.25);
          run.push(born, d, until, side);
          mark.push(width, bright, kind);
          tint.push(...colour);
          across.push(nx, ny);
        }
      }
      index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
    }

    // Spend the budget on the fractures first; fissures get what is left.
    const blows = fractures.reduce((n, p) => n + p.line.events.length, 0);
    const ticks = glitters.reduce((n, p) => n + p.line.events.length, 0);
    const reachOf = Math.min(1, (BUDGET * 0.7) / Math.max(1, blows * 24));
    const fine = Math.min(1, (BUDGET * 0.3) / Math.max(1, ticks * 7));
    for (const part of fractures) {
      const colour = TINTS[part.slot % TINTS.length];
      part.line.events.forEach((e, i) => {
        if (e.reverse) return;
        const seed = part.track * 7919 + i * 31 + 5;
        const { x, y } = strike(seed, focusAt(e.start), part.across, 0.5, 0.3);
        const reach = (9 + 17 * e.velocity) * (0.45 + 0.55 * reachOf);
        for (const [ax, ay, bx, by, from, to, w] of crackPath(seed, x, y, reach)) {
          line(ax, ay, bx, by, from, to, 0.06 + 0.15 * w, e.start, 0.5 + 0.5 * e.velocity, 0, colour);
        }
      });
    }
    for (const part of glitters) {
      part.line.events.forEach((e, i) => {
        if (e.reverse || (fine < 1 && (i * 0.618) % 1 > fine)) return;
        const seed = part.track * 6151 + i * 17 + 3;
        const { x, y } = strike(seed, focusAt(e.start), part.across, 0.72, 0.22);
        for (const [ax, ay, bx, by, from, to, w] of crackPath(seed, x, y, 2 + 3.4 * e.velocity, { branches: 1, step: 0.9, wander: 0.9 })) {
          line(ax, ay, bx, by, from, to, 0.04 + 0.05 * w, e.start, 0.35 + 0.5 * e.velocity, 1, [0.85, 0.96, 1]);
        }
      });
    }
    // Light runs round a slab just before it lets go.
    for (const slab of slabs) {
      const born = slab.step - 0.45 / sps;
      const x0 = slab.x - slab.w / 2, x1 = slab.x + slab.w / 2, y0 = Math.max(0.8, slab.y), y1 = slab.y + slab.h;
      const corners = [[x0, y0], [x0, y1], [x1, y1], [x1, y0], [x0, y0]];
      let gone = 0;
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = corners[k], [bx, by] = corners[k + 1];
        const length = Math.hypot(bx - ax, by - ay), pieces = Math.max(1, Math.round(length / 2.5));
        for (let j = 0; j < pieces; j++) {
          const s = j / pieces, t = (j + 1) / pieces;
          const far = Math.min(gone + s * length, 2 * (slab.w + slab.h) - gone - s * length);
          const z = slab.z + slab.d;
          const first = position.length / 3;
          const nx = -(by - ay) / length, ny = (bx - ax) / length;
          for (const f of [s, t]) {
            // A break is never ruler-straight.
            const along = gone + f * length;
            const wobble = 0.55 * Math.sin(along * 1.7 + slab.x) + 0.35 * Math.sin(along * 4.3 + slab.h);
            for (const side of [-1, 1]) {
              position.push(ax + (bx - ax) * f + nx * wobble, ay + (by - ay) * f + ny * wobble, z + 0.3);
              run.push(born, far + (f - s) * length, slab.step + 0.2 / sps, side);
              mark.push(0.16, slab.kind === "curtain" ? 1.3 : 1, 2);
              tint.push(0.8, 0.97, 1);
              across.push(nx, ny);
            }
          }
          index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
        }
        gone += length;
      }
    }

    mesh.geometry.dispose();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
    geo.setAttribute("run", new THREE.Float32BufferAttribute(run, 4));
    geo.setAttribute("mark", new THREE.Float32BufferAttribute(mark, 3));
    geo.setAttribute("tint", new THREE.Float32BufferAttribute(tint, 3));
    geo.setAttribute("across", new THREE.Float32BufferAttribute(across, 2));
    geo.setIndex(index);
    mesh.geometry = geo;
    uniforms.sps.value = sps;
    return index.length / 6;
  }

  return {
    mesh,
    uniforms,
    build,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
