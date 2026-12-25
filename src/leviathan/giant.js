import * as THREE from "three";
import { dice, lerp, smoothstep, surfaces, tau, v } from "./geometry.js";
import { skin, iris } from "./skin.js";

const { sin, cos, exp, PI } = Math;
const bell = (x) => exp(-x * x);

// Each cross-section starts at the lip and wraps around to the other
// side. The lower jaw has its own profile and can breathe independently.
function profile(x) {
  const shoulder = smoothstep(x, 0, 10);
  const taper = 1 - smoothstep(x, 11, 36) * 0.93;
  const nose = Math.sqrt(1 - exp(-x * 1.18));
  return {
    width: (3.6 + shoulder * 2) * nose * taper,
    height: (1.35 + 3.7 * shoulder) * nose * taper,
    depth: (2.65 + 1.35 * shoulder) * nose * taper,
    lip: 0.3 - 0.95 * bell((x - 6.2) / 3.3) + 0.62 * bell((x - 0.3) / 1.7)
      - 3.6 * smoothstep(x, 14, 36),
  };
}

function hide(x, a, offset = 0) {
  const { width, height, depth, lip } = profile(x);
  const top = a >= 0;
  const radius = top ? height : depth;
  // Knotted, longitudinal folds on the throat and the crown.
  const pleat = top
    ? (0.04 + 0.055 * sin(13 * a + 0.33 * x)) * sin(28 * a + 0.45 * x)
    : 0.064 * sin(56 * a + 1.4 * sin(x * 0.42));
  const relief = offset + smoothstep(x, 0, 2) * (pleat + 0.038 * sin(x * 2.8 + 9 * a));
  const gap = 1 - smoothstep(x, 3, 8);
  return v(x, lip + (radius + relief) * sin(a) + (top ? 0.06 : -0.27) * gap,
    (width + relief) * cos(a));
}

function anatomy() {
  const { sheet, spine, geometry } = surfaces();
  const rng = dice(546);
  const crest = (t) => [0.012 + 0.51 * t ** 6, 0.45 + 0.65 * t, 0.15 * t];
  for (const sign of [1, -1]) {
    sheet(178, 76, (u, s) => {
      const x = 37 * u * u;
      const a = sign * PI * s;
      const p = hide(x, a);
      const edge = Math.min(s, 1 - s);
      const seam = smoothstep(edge, 0, 0.056) + smoothstep(x, 6, 10);
      // Fold the lip over a dark inset, just inside the teeth.
      if (edge < 0.01) p.z *= 0.94;
      return [p, 0, 0.26 + 0.74 * Math.min(1, seam)];
    });

    // Baleen comb, individual glass teeth and the darker interior.
    const side = (p) => p.multiply(v(1, 1, sign));
    sheet(92, 3, (u, s) => {
      const x = u * 9;
      const p = hide(x, 0);
      p.z *= 0.84;
      p.y += lerp(-0.75, 0.32, s);
      return [side(p), 0, 0.01];
    });
    for (let i = 0; i < 63; i++) {
      const x = (i + 0.2) * 0.106;
      const root = side(hide(x, 0));
      root.z *= 0.972;
      const length = (0.16 + 0.28 * rng()) * (1 - smoothstep(x, 3, 7));
      spine([root, root.clone().add(v(0.12, -length, -sign * 0.08))],
        (t) => 0.044 * (1 - t), (t) => [0.015 + 0.095 * t, 0.9], 3, 4);
    }

    // Beaded lines of photophores follow the sweep of the jaw.
    const spots = dice(89);
    for (let i = 0; i < 68; i++) {
      const above = i < 27;
      const x = above ? 0.12 + i * 0.19 : 0.2 + (i - 27) * 0.29;
      const a = above ? 0.24 + 0.11 * sin(x * 0.95) : -0.31 - 0.086 * cos(x * 0.78);
      const p = side(hide(x + 0.096 * spots(), a + (spots() - 0.5) * 0.083, 0.006));
      const radius = (above ? 0.042 : 0.054) * (0.42 + 1.19 * rng());
      const shine = 0.11 + 0.61 * spots();
      sheet(8, 5, (u, t) => {
        const r = radius * sin(PI * t);
        const d = v(r * cos(u * tau) * 1.48, r * sin(u * tau), radius * cos(PI * t));
        return [d.add(p), shine, 0.7];
      });
    }

    // The opercula overlap, with light coming through their edges.
    for (let i = 0; i < 7; i++) {
      sheet(14, 30, (u, s) => {
        const arch = sin(PI * s);
        const x = 8.7 + i * 1.45 + 2.4 * arch + s * 0.8 + 1.84 * (u - 0.5);
        const a = -0.43 + s * 1.82;
        const rim = smoothstep(u, 0.74, 1);
        const p = side(hide(x, a, -0.19 + (0.25 + 0.6 * u) * arch));
        return [p, (0.07 + 0.56 * rim) * arch ** 3 * smoothstep(u, 0.56, 1),
          0.19 + 0.91 * smoothstep(u, 0.27, 0.98)];
      });
    }

    // Horns sweep back from the brow. Smaller spurs continue over the spine.
    for (let i = 0; i < 19; i++) {
      const x = 2.35 + 1.21 * i;
      const a = 1.32 - 0.3 * sin(i * 0.76) + rng() * 0.18;
      const p = side(hide(x, a, -0.15));
      const h = (0.6 + rng() * 1.25 + 1.8 * bell((x - 8) / 3)) * (1 - smoothstep(x, 14, 26));
      const length = h * (1.24 + rng());
      spine([p, p.clone().add(v(length * 0.24, h * 0.6, sign * 0.52)),
        p.clone().add(v(length * 0.63, h * 0.79, sign * 0.89)),
        p.clone().add(v(length, h, sign * 1.1))], (t) => (0.26 + 0.12 * h) * (1 - t) ** 1.6, crest);
    }

    // Ribbed, scalloped pectoral sails, swept down and aft.
    for (let n = 0; n < 2; n++) {
      const base = side(hide(10.7 + n * 6, -0.27, -0.4));
      sheet(62, 36, (u, t) => {
        const flute = cos(u * 20 * PI);
        const span = (1 - n * 0.36) * t;
        const p = base.clone().add(v(
          span * 15 + u * (1 - t) * 7 - 0.42 * sin(PI * t) * flute,
          -span * (6.8 + 2 * sin(t * PI)) + u * 0.6 + 0.16 * flute,
          sign * (span * (6 + 1.8 * sin(t * PI)) - u * u * 3.5 * (1 - t))));
        return [p, (0.035 + 0.12 * flute ** 8 + 0.44 * (1 - u) ** 26) * t, 0.66, t * 1.6];
      });
    }

    // Sensory filaments beneath the jaw.
    for (let i = 0; i < 22; i++) {
      const x = 0.55 + i * 0.3;
      const start = side(hide(x, -(0.35 + rng() * 0.85), -0.21));
      const length = (2.3 + 7.5 * rng()) * (1 - i / 32);
      const bend = rng() * 2.1;
      const path = [start];
      for (let j = 1; j <= 6; j++) {
        const t = j / 6;
        path.push(start.clone().add(v((t * 1.18 - 0.21) * length * t,
          -length * t * (1 - t * 0.41) + 0.32 * t * sin(7 * t + i), sign * t * (bend + sin(6 * t + i)))));
      }
      const r = 0.048 + rng() * 0.056;
      spine(path, (t) => r * (1 - t * 0.94 + 1.65 * exp(-17 * t)),
        (t) => [0.022 * smoothstep(t, 0, 0.36) + 0.93 * t ** 6, 0.68, 0.65 * t * t], 27, 6);
    }
  }
  return geometry();
}

function socket() {
  const { sheet, spine, geometry } = surfaces();
  // Concentric folds around the cornea fade into the cheek.
  sheet(90, 18, (u, t) => {
    const a = u * tau;
    const r = 0.61 + 1.12 * t;
    return [v(cos(a) * r * (1.42 + t * 0.23), sin(a) * r * 0.95,
      0.51 - 1.58 * t ** 1.32 + 0.042 * cos(t * 29 + 2 * sin(4 * a))),
      0, 0.18 + 0.82 * smoothstep(t, 0, 0.34), -((1 - t) ** 4)];
  });
  for (let i = 0; i < 3; i++) {
    spine([v(-2, 0.39, -0.47), v(-0.62, 0.77, 0.23), v(0.38, 0.95, 0.22),
      v(2, 1.4 + i * 0.35, 0.09), v(6, 2.3 + i * 0.56, -0.26)],
      (t) => sin(PI * t) * (0.33 - 0.058 * i),
      (t) => [t ** 3 * 0.18, 0.9]);
  }
  return geometry();
}

export function createGiant(scene, grain) {
  const root = new THREE.Group();
  const uniforms = {
    clock: { value: 0 }, pulse: { value: 0 }, rise: { value: 0 }, shadow: { value: 0 },
    lamp: { value: v() }, grain: { value: grain },
  };
  const shell = skin(uniforms);
  root.add(new THREE.Mesh(anatomy(), shell));
  const eye = new THREE.Group();
  eye.position.copy(hide(6.6, 0.32, 0.14));
  eye.rotation.order = "YXZ";
  eye.rotation.set(-0.19, -0.44, 0.16);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.96, 48, 32), iris(uniforms));
  globe.scale.set(1, 0.92, 0.68);
  eye.add(new THREE.Mesh(socket(), shell), globe);
  root.add(eye);
  scene.add(root);
  return {
    root,
    update({ time, bass, rise, craft, shadow }) {
      uniforms.clock.value = time;
      uniforms.pulse.value = bass;
      uniforms.rise.value = rise;
      uniforms.lamp.value.copy(craft);
      uniforms.shadow.value = shadow;
    },
  };
}
