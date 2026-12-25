import * as THREE from "three";
import { RING, STEP, STONES, dice, mason, polar, tau, v3 } from "./hall.js";
import { FAMILIES, stand } from "./cast.js";

const BASE = 0.34; // height of a socket

// A loop of points round the vertical: `sides` corners, rx by rz, at height
// y, optionally turned and shifted. With four sides the faces look along the
// axes, and local +z is turned to face the plate.
const loop = (sides, rx, rz, y, turn = 0, ox = 0, oz = 0, tilt = 0) => Array.from({ length: sides }, (_, j) => {
  const a = turn + (tau * (j + 0.5)) / sides;
  const k = sides === 4 ? Math.SQRT2 : 1;
  const x = Math.sin(a) * rx * k, z = Math.cos(a) * rz * k;
  return v3(x + ox, y + tilt * x, z + oz);
});

// One form per family, each a few stacked loops. `front` marks the facets
// that carry inlay, as panel(j, i) → cells across.
const SHAPES = {
  // Bass: a broad slab, the widest thing in the hall.
  slab(lay) {
    lay([loop(4, 1.4, 0.48, 0), loop(4, 1.36, 0.46, 3.0), loop(4, 1.22, 0.36, 3.34)], {
      rows: 5, panel: (j, i) => (i === 0 && j % 2 === 1 ? [0, 4] : null),
    });
    return 3.34;
  },
  // Growling basses: a leaning splinter, cut off at a slant.
  shard(lay) {
    lay([loop(4, 0.74, 0.56, 0), loop(4, 0.66, 0.5, 1.6, 0.1, 0.16), loop(4, 0.54, 0.42, 3.2, 0.24, 0.42),
      loop(4, 0.4, 0.34, 4.25, 0.34, 0.6, 0, 0.9)], {
      rows: 6, panel: (j, i) => (i < 3 && j === 3 ? [0, 2] : null),
    });
    return 4.3;
  },
  // Keys: a stepped stele, a flight of three registers.
  stele(lay) {
    const tiers = [[1.02, 0.58, 0, 1.5], [0.82, 0.48, 1.5, 3.05], [0.6, 0.38, 3.05, 4.4]];
    tiers.forEach(([rx, rz, y0, y1]) => lay([loop(4, rx, rz, y0), loop(4, rx * 0.97, rz * 0.97, y1)], {
      rows: 2, panel: (j) => (j === 3 ? [0, Math.round(rx * 3)] : null),
    }));
    return 4.4;
  },
  // Strings: a tall three-sided blade that turns as it rises.
  blade(lay) {
    lay(Array.from({ length: 9 }, (_, i) => loop(3, 0.78 - 0.052 * i, 0.78 - 0.052 * i, i * 0.7, Math.PI / 3 + i * 0.075)), {
      rows: 6, panel: () => [0, 1],
    });
    return 5.6;
  },
  // Brass: an eight-sided horn, waisted and flaring at the mouth.
  horn(lay) {
    const radius = [0.62, 0.52, 0.45, 0.42, 0.47, 0.62, 0.9, 1.02];
    lay(radius.map((r, i) => loop(8, r, r, [0, 0.9, 1.8, 2.6, 3.2, 3.7, 4.1, 4.3][i])), {
      rows: 7, panel: (j, i) => (j % 2 === 1 && i < 5 ? [0, 1] : null),
    });
    return 4.3;
  },
  // Winds: a slender six-sided reed with collars at the finger holes.
  reed(lay) {
    const rings = [];
    for (let i = 0; i < 4; i++) {
      const y = i * 1.3;
      rings.push(loop(6, 0.44, 0.44, y), loop(6, 0.42, 0.42, y + 1.08), loop(6, 0.6, 0.6, y + 1.12), loop(6, 0.6, 0.6, y + 1.26));
    }
    rings.push(loop(6, 0.4, 0.4, 5.2), loop(6, 0.34, 0.34, 5.5));
    lay(rings, { rows: 10, panel: (j, i) => (i % 4 === 0 && i < 16 && j % 2 === 1 ? [0, 1] : null) });
    return 5.5;
  },
  // Mallets and bells: a stack of drums, each a different note.
  drums(lay) {
    let y = 0;
    for (const [r, h] of [[0.92, 1.05], [0.7, 0.85], [0.84, 0.95], [0.58, 0.8], [0.72, 0.5]]) {
      lay([loop(12, r, r, y + 0.07), loop(12, r, r, y + h - 0.07)], { rows: 1, panel: (j) => [j * 0.5, (j + 1) * 0.5] });
      lay([loop(12, r - 0.09, r - 0.09, y), loop(12, r, r, y + 0.07)], { caps: "none" });
      lay([loop(12, r, r, y + h - 0.07), loop(12, r - 0.09, r - 0.09, y + h)], {});
      y += h;
    }
    return y;
  },
  // Voices and pads: a tuning fork, two prongs over one foot.
  fork(lay) {
    lay([loop(4, 0.98, 0.5, 0), loop(4, 0.94, 0.47, 1.25)], { rows: 2, panel: (j) => (j === 3 ? [0, 3] : null) });
    for (const side of [-1, 1]) {
      lay([loop(4, 0.3, 0.4, 1.25, 0, side * 0.62), loop(4, 0.27, 0.36, 4.7, 0, side * 0.62), loop(4, 0.16, 0.24, 5.0, 0, side * 0.62)], {
        rows: 6, panel: (j, i) => (i === 0 && j === 3 ? [0, 1] : null),
      });
    }
    return 5;
  },
  // Leads: a five-sided obelisk drawn to a point.
  obelisk(lay) {
    lay([loop(5, 0.66, 0.66, 0), loop(5, 0.44, 0.44, 4.35), loop(5, 0.02, 0.02, 5.25)], {
      rows: 8, panel: (j, i) => (i === 0 && (j === 4 || j === 0) ? [0, 1] : null),
    });
    return 5.25;
  },
};

/**
 * The monoliths of one song and the sockets they stand in. `set(parts)`
 * rebuilds them; `update` lifts and lights them from the score.
 */
export function createStones(world, materials) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), materials.color);
  const shadow = new THREE.Mesh(mesh.geometry, materials.depth);
  mesh.frustumCulled = shadow.frustumCulled = false;
  let standing = [];
  const turn = new THREE.Matrix4(), color = new THREE.Color();

  function set(parts) {
    const places = stand(parts.slice(0, STONES));
    const sockets = places[0]?.sockets ?? 12;
    const m = mason();
    const rng = dice(451);
    // Every socket is there whether or not a stone stands in it.
    m.style.shade = (p) => Math.min(1, 0.6 + (p.y - STEP) / 0.5);
    for (let k = 0; k < sockets; k++) {
      const at = polar((tau * (k + 0.5)) / sockets, RING, STEP);
      const r = sockets > 16 ? 0.95 : 1.42;
      m.lathe(at, [[r + 0.16, 0], [r + 0.1, 0.2], [r, 0.22], [r - 0.04, BASE], [r - 0.3, BASE], [r - 0.34, BASE - 0.07], [0.01, BASE - 0.07]], 20);
    }
    standing = places.map((place, i) => {
      const { family, shade, angle } = place;
      const { shape, colors } = FAMILIES[family];
      const size = (sockets > 16 ? 0.66 : sockets > 12 ? 0.86 : 1) * (0.94 + 0.12 * rng());
      const foot = polar(angle, RING, STEP + BASE);
      // Local +z faces the plate.
      turn.makeRotationY(angle + Math.PI);
      const lay = (rings, options) => {
        for (const ring of rings) for (const p of ring) p.multiplyScalar(size).applyMatrix4(turn).add(foot);
        m.loft(rings, { caps: "top", kind: 2, ...options });
      };
      m.style.owner = i;
      m.style.shade = (p) => Math.min(1, 0.72 + (p.y - foot.y) / 2.5);
      let top = 1;
      m.style.height = (p) => (p.y - foot.y) / (top * size);
      // Measure first: the pulse of light needs to know how tall the stone is.
      top = SHAPES[shape](() => {});
      SHAPES[shape](lay);
      m.style.height = null;
      const high = top * size;
      world.feet.value[i].set(foot.x, high, foot.z, angle);
      color.setHex(colors[shade % colors.length]);
      world.lampColors.value[i].copy(color);
      const inward = polar(angle, RING - 0.7 * size, 0);
      return { foot, high, inward, family, name: parts[i].name, angle, lift: 0, size };
    });
    for (let i = standing.length; i < STONES; i++) {
      world.stones.value[i].set(0, 0, 0, 99);
      world.lamps.value[i].set(0, 0, 0, 0);
    }
    mesh.geometry.dispose();
    mesh.geometry = shadow.geometry = m.geometry();
  }

  /** `notes` is score().parts; `hover` lifts every stone a little (the climax). */
  function update(notes, { dt, calm, playing, hover = 0, stir = 0, sink = 0, time }) {
    standing.forEach((stone, i) => {
      const note = notes[i];
      const live = playing && note ? 1 : 0;
      const aloft = live * note.aloft;
      // Pitch decides how high: low notes hang near the base.
      let want = aloft * (0.5 + 0.95 * (0.5 + 0.5 * note.pitch)) * (1 - 0.5 * sink);
      // In a build the resting stones stir on their bases, and at the climax
      // all of them are in the air.
      want = Math.max(want, hover * (0.55 + 0.25 * Math.sin(time * 0.7 + i * 2.1)), 0.1 * stir * (0.5 + 0.5 * Math.sin(time * 5 + i)));
      stone.lift = THREE.MathUtils.damp(stone.lift, calm ? Math.min(want, 0.5) : want, want > stone.lift ? 5 : 1.6, dt);
      const bob = calm ? 0 : 0.035 * Math.sin(time * 1.3 + i * 1.9) * Math.min(1, stone.lift * 3);
      const level = live * note.level, attack = calm ? 0 : live * note.attack;
      world.stones.value[i].set(stone.lift + bob, level, attack, live ? note.hits[0] : 99);
      world.lamps.value[i].set(stone.inward.x, stone.foot.y + stone.lift + stone.high * 0.45, stone.inward.z,
        0.3 * level + 0.9 * attack + 0.03 * hover);
    });
  }

  return {
    mesh, shadow, set, update,
    get standing() { return standing; },
    dispose() { mesh.geometry.dispose(); },
  };
}
