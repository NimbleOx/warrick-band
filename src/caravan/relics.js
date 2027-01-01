import * as THREE from "three";
import { dice, lerp, tau, v3 } from "./gl.js";
import { forge, PAINT } from "./kit.js";
import { LENGTH, lines } from "./spots.js";

// The rest of their kind. One lies where it fell, its lamp long out and the
// sand most of the way up it. The others are only seen at the end, far off
// in the dark, by their beacons.

/** The wreck: ribs like a cathedral's, two legs still standing, its tower down across the sand. It lies along x. */
function wreck() {
  const f = forge(), rng = dice(907);
  f.paint(PAINT.wreck);
  // Ribs in pairs over a broken keel, leaning, shorter where the sand is deeper.
  for (let i = 0; i < 13; i++) {
    const x = -78 + i * 13 + 2 * rng(), size = (0.62 + 0.38 * Math.sin(Math.PI * (i + 1.5) / 15)) * (0.9 + 0.2 * rng()), lean = (rng() - 0.5) * 7;
    for (const side of [1, -1]) {
      if (rng() < 0.12) continue;
      const broken = rng() < 0.45 ? 0.5 + 0.35 * rng() : 1, path = [];
      for (let k = 0; k <= 12; k++) {
        const t = k / 12 * broken, a = -0.5 + t * 2.12;
        path.push(v3(x + lean * t * t, 44 * size * Math.sin(a) + 2, side * (33 * size * Math.cos(a) ** 0.8 || 0)));
      }
      f.tube(path, (t) => 1.7 - 0.95 * t, 6, true);
      for (let k = 2; k < path.length - 1; k += 2) f.at(path[k].x, path[k].y, path[k].z, 0, () => f.box(0, -1, 0, 2.6, 2, 2.6, 0, true));
    }
  }
  // Stringers that still hold some of them together, and plates that hang off.
  for (const [h, w, from, to] of [[31, 29.5, -78, 10], [18, 33.5, -40, 70], [41, 12, -30, 50]]) {
    for (const side of [1, -1]) f.tube(Array.from({ length: 9 }, (_, i) => { const x = lerp(from, to, i / 8); return v3(x, h * (0.72 + 0.28 * Math.sin(Math.PI * (x + 80) / 170)) + (rng() - 0.5), side * w * (0.75 + 0.25 * Math.sin(Math.PI * (x + 80) / 170))); }), 0.7, 5);
  }
  for (let i = 0; i < 26; i++) {
    const x = -70 + 150 * rng(), side = rng() < 0.5 ? 1 : -1, a = 0.1 + 0.8 * rng(), w = 4 + 6 * rng(), h = 3 + 6 * rng();
    f.at(x, 38 * Math.sin(a), side * 32 * Math.cos(a), side > 0 ? 0 : Math.PI, () => f.box(0, -h / 2, 0, w, h, 0.4, 0.1, true), (rng() - 0.5) * 0.5, a * 0.8);
  }
  // Two legs that never fell, knees against the sky.
  for (const [x, z, lean, turn] of [[44, 74, 0.12, 0.3], [-52, 66, -0.2, -0.4]]) {
    f.at(x, -8, z, turn, () => {
      const knee = v3(0, 88, -26), hip = v3(3, 58, -52);
      f.tube([v3(0, 0, 0), v3(0, 40, -9), knee], (t) => 3.6 - 1.7 * t, 10);
      f.at(knee.x, knee.y, knee.z, 0, () => f.under(new THREE.Matrix4().makeRotationZ(Math.PI / 2), () => f.lathe([[0, -5.4], [2.4, -5.2], [4, -3.8], [4.2, 0], [4, 3.8], [2.4, 5.2], [0, 5.4]], 14, { sharp: true })));
      for (const s of [-2.6, 2.6]) f.bar(v3(s, 86, -27), v3(hip.x + s, hip.y, hip.z), 1.6, 2.4);
      for (let k = 0; k < 5; k++) f.bar(v3(-2.6, 84 - k * 5.4, -31 - k * 4.4), v3(2.6, 80 - k * 5.4, -34 - k * 4.4), 0.7);
      for (const y of [12, 26, 48, 68]) f.at(0, y, y < 40 ? -y * 0.225 : -9 - (y - 40) * 0.354, 0, () => f.lathe([[3.6 - y * 0.02, -0.6], [4.4 - y * 0.02, 0], [3.6 - y * 0.02, 1.2]], 10, { sharp: true }));
    }, lean);
  }
  // The tower, broken across the sand, and the cage where its light was.
  f.at(-4, -7, -66, 0.16, () => {
    f.under(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - 0.09), () => {
      f.lathe([[7.6, 0], [6.6, 26], [5.6, 52], [4.7, 76], [7.8, 80], [8, 81], [0, 81]], 16);
      for (let k = 0; k < 8; k++) { const a = k / 8 * tau; f.bar(v3(3.8 * Math.cos(a), 81, 3.8 * Math.sin(a)), v3(3.4 * Math.cos(a) + (k % 3 ? 0 : 1.2), 91 - (k % 3 ? 0 : 3), 3.4 * Math.sin(a)), 0.5); }
      f.lathe([[4.6, 90.5], [3.9, 92], [1, 97], [0, 100]], 12);
    });
  });
  for (let i = 0; i < 40; i++) f.at(-120 + 240 * rng(), -0.6, (rng() - 0.5) * 150, rng() * tau, () => f.box(0, 0, 0, 1 + 5 * rng() ** 2, 0.8 + 2.4 * rng(), 0.8 + 3 * rng() ** 2, 0.2), (rng() - 0.5) * 0.8);
  return f.geometry();
}

/** Another city, as much of it as can be seen from miles away. */
function kin() {
  const f = forge();
  f.paint(PAINT.umber);
  for (let i = 0; i < 12; i++) {
    const x = -114 + i * 19.6, { beam, keel, deck } = lines(x + 4);
    f.box(x + 9, keel, 0, 19.7, deck - keel, beam * 1.7);
    const h = 16 + 26 * Math.exp(-(((x + 50) / 34) ** 2)) + 10 * Math.sin(i * 2.1) ** 2;
    if (Math.abs(x) < LENGTH - 20) f.box(x + 9, deck, 0, 17, h, beam * 1.2, 0.15);
  }
  f.at(-60, 90, 0, 0, () => f.lathe([[7, 0], [4.4, 96], [8, 98], [8, 99], [3.6, 99], [3.6, 108], [0, 116]], 10));
  f.paint(PAINT.red);
  for (let leg = 0; leg < 12; leg++) {
    const x = -100 + 40 * (leg >> 1), side = leg & 1 ? -1 : 1, step = 12 * Math.sin(leg * 1.9);
    f.bar(v3(x, 48, side * 34), v3(x + step * 0.5, 86, side * 62), 6, 5).bar(v3(x + step * 0.5, 86, side * 62), v3(x + step, 0, side * 84), 4.5, 5).at(x + step, 0, side * 84, 0, () => f.lathe([[3, 6], [10, 0]], 8));
  }
  for (const [x, w, h] of [[86, 34, 92], [52, 28, 80], [-96, 32, 80]]) {
    const y = 60;
    f.quad(v3(x, y + 14, 0), v3(x - w, y + 17, 5), v3(x - w * 0.86, y + h, 5), v3(x, y + h * 0.8, 0));
  }
  return f.geometry();
}

export function createRelics(solid, matter) {
  const bones = new THREE.Mesh(wreck(), matter);
  const others = new THREE.InstancedMesh(kin(), matter, 3);
  for (const mesh of [bones, others]) {
    mesh.frustumCulled = false;
    solid.add(mesh);
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = v3(0, 1, 0), one = v3(1, 1, 1);
  return {
    begin() { bones.visible = others.visible = false; },
    lay(x, y, z, yaw, pitch = 0, roll = 0) {
      bones.visible = true;
      bones.position.set(x, y, z);
      bones.rotation.set(roll, yaw, pitch, "YZX");
    },
    stand(list) {
      others.visible = true;
      others.count = Math.min(3, list.length);
      list.slice(0, 3).forEach(([x, y, z, yaw], i) => others.setMatrixAt(i, m.compose(v3(x, y, z), q.setFromAxisAngle(up, yaw), one)));
      others.instanceMatrix.needsUpdate = true;
    },
  };
}
