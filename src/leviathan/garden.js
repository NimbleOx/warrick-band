import * as THREE from "three";
import { dice, tau } from "./geometry.js";
import { speciesOf } from "./species.js";
import { colony } from "./colony.js";
import { createReef, seabed } from "./reef.js";

const pigments = {
  plates: [0x4bbaff, 0x947eff, 0x5bffcc],
  chimneys: [0xffa74d, 0xff738a, 0xffcf74],
  fan: [0xff6fbb, 0xcc89ff, 0x77ffa6],
  bells: [0x68ffdc, 0xffdd70, 0x79ceff],
  plume: [0xbd94ff, 0xff93dc, 0x6bdeff],
  polyps: [0x7bffaf, 0x73d6ff, 0xeba3fe],
};

// Crevices on the two outcrops (x, depth, spread). A few tall colonies
// catch the current on the ridge. Others nestle in the lee of a neighbour.
// Leave the deep channel open for the schools.
const sites = [
  [-5.63, 13.62, 1.54], [6.25, 12.65, 1.34], [4.08, 14.46, 1.38],
  [-3.36, 12.35, 1.22], [-7.79, 13.25, 1.23], [7.17, 14.33, 1.06],
  [-5.91, 11.8, 1.21], [4.28, 11.6, 1.12], [-1.94, 13.33, 1.02],
  [-6.4, 14.98, 0.93], [8.28, 13.13, 1.03], [-4.4, 14.23, 0.98],
  [-4.59, 11.68, 0.87], [2.59, 11.66, 0.95], [2.12, 13.07, 0.81],
  [-1.78, 11.54, 0.96], [-0.91, 11.88, 1.05], [-3.21, 14.07, 0.77],
  [-7.69, 14.94, 0.75], [-5.24, 15.04, 0.82], [-1.03, 13.37, 0.84],
  [-5.43, 14.11, 0.78], [-6.99, 12.35, 0.81], [6.44, 13.24, 0.75],
  [-4.5, 13.18, 0.73], [5.99, 14.77, 0.79], [-6.72, 14.69, 0.74],
  [5.44, 11.62, 0.76], [-4.47, 12.48, 0.69], [7.53, 12.99, 0.72],
];

export function planting(tracks) {
  // Interleave the parts, keeping each link to its original recording.
  const hits = [], pitched = [];
  tracks.forEach((track, i) => (track.kind === "hits" ? hits : pitched).push(i));
  const order = [];
  while (hits.length || pitched.length) {
    if (pitched.length) order.push(pitched.shift());
    if (hits.length) order.push(hits.shift());
  }
  const roots = [];
  order.forEach((index, i) => {
    const [x, z, spread] = sites[i] ?? [(i % 2 ? 1 : -1) * (2 + (i % 17) * 0.34), 13.2, 0.62];
    const size = spread * (tracks.length <= 4 ? 1.25 : tracks.length < 10 ? 1.09 : 1);
    roots[index] = { x, y: seabed(x, z) - 0.075, z, size };
  });
  return roots;
}

function traits(track, species, i) {
  const { name, kind } = track;
  if (kind !== "hits") {
    const palette = pigments[species];
    return { color: palette[i % palette.length], length: species === "plates" ? 1.18 : 1, decay: species === "plates" ? 6 : 10 };
  }
  if (species === "bells") return { color: i % 2 ? 0xffad5b : 0xff7940, length: 0.94, decay: 7 };
  if (species === "chimneys") return { color: i % 2 ? 0xfe689a : 0xf48aaa, length: 1.08, decay: 12 };
  if (/hat|shaker|ride|crash/i.test(name)) return { color: i % 2 ? 0x78e2dc : 0xffbf62, length: 1.4, decay: 17 };
  return { color: i % 2 ? 0xff8b61 : 0xe093fe, length: 1.17, decay: 11 };
}

export function createGarden(scene, canvas, grain) {
  const reef = createReef(scene, grain);
  const root = new THREE.Group();
  const projected = new THREE.Vector3();
  scene.add(root);
  const transform = new THREE.Object3D();
  const residents = [];
  const label = document.createElement("span");
  label.hidden = true;
  label.className = "leviathan-label";
  canvas.after(label);
  let hovered, pinned, press, shown;
  let margin = 0;

  function locate(e) {
    const box = canvas.getBoundingClientRect();
    let nearest, distance = Infinity;
    for (const r of residents) {
      const d = Math.hypot(e.clientX - box.left - r.left, e.clientY - box.top - r.top);
      if (d < distance && d < Math.max(15, r.radius * 1.3)) {
        distance = d;
        nearest = r;
      }
    }
    return nearest;
  }
  canvas.addEventListener("pointerdown", (e) => { press = { x: e.clientX, y: e.clientY }; });
  canvas.addEventListener("pointermove", (e) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 5) press = null;
    hovered = e.buttons || e.pointerType === "touch" ? null : locate(e);
    canvas.style.cursor = hovered ? "pointer" : "";
  });
  canvas.addEventListener("pointerleave", () => { hovered = null; });
  canvas.addEventListener("click", (e) => {
    if (!press) return; // a camera drag
    press = null;
    const hit = locate(e);
    pinned = pinned === hit ? null : hit;
  });

  function clear() {
    hovered = pinned = press = shown = null;
    canvas.style.cursor = "";
    label.hidden = true;
    residents.length = 0;
    for (const mesh of root.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      mesh.dispose();
    }
    root.clear();
  }

  function cast(tracks) {
    clear();
    const rng = dice(324);
    const roots = planting(tracks);
    const groups = new Map();
    tracks.forEach((track, index) => {
      const species = speciesOf(track);
      const hit = track.kind === "hits";
      if (!groups.has(species)) groups.set(species, []);
      const group = groups.get(species);
      const i = group.length;
      const type = traits(track, species, i);
      const color = new THREE.Color(type.color);
      const readable = track.name.replace(/(.)(Synth|Sampler)$/, "$1")
        .replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase();
      const sample = !hit && track.sample?.replaceAll("-", " ");
      const name = sample && sample !== readable ? readable + " · " + sample : readable;
      const { x, y, z, size } = roots[index];
      const height = type.length * size;
      const turn = species === "chimneys" || species === "fan" ? (rng() - 0.5) * 1.04 : rng() * tau;
      transform.position.set(x, y, z);
      transform.scale.set(size, height, size);
      transform.rotation.set(0.08, turn, (rng() - 0.5) * 0.43 + 0.09 * Math.sign(x), "ZXY");
      transform.updateMatrix();
      group.push({ index, i, name, type, color, size, matrix: transform.matrix.clone(),
        centre: new THREE.Vector3(0, species === "plates" ? 0.43 : 0.59, 0).applyMatrix4(transform.matrix), level: 0, attack: 0, pitch: 0 });
    });
    for (const [species, group] of groups) {
      const mesh = colony(species, group.length);
      root.add(mesh);
      for (const r of group) {
        mesh.setMatrixAt(r.i, r.matrix);
        mesh.setColorAt(r.i, r.color);
        r.mesh = mesh;
        residents.push(r);
      }
    }
    reef.illuminate(residents);
  }

  function update({ time, dt, playing, calm, camera, beat }, parts) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const focus = hovered ?? pinned;
    camera.updateMatrixWorld();
    for (const mesh of root.children) {
      mesh.material.uniforms.clock.value = time;
      mesh.geometry.attributes.signal.needsUpdate = true;
    }
    for (const r of residents) {
      const note = parts[r.index];
      const level = playing ? Math.sqrt(note.level) : 0;
      const attack = playing && !calm ? note.attack ** (r.type.decay / 10) : 0;
      r.level = THREE.MathUtils.damp(r.level, level, calm ? 3 : 19, dt);
      r.attack = Math.max(attack, r.attack * Math.exp(-dt * r.type.decay));
      r.pitch = THREE.MathUtils.damp(r.pitch, playing && !calm ? note.pitch : 0, 7, dt);
      r.mesh.geometry.attributes.signal.setXYZW(r.i, r.level, r.attack, r.pitch, focus === r ? 1 : 0);

      // Project the crown through the current lens for picking and labels.
      projected.copy(r.centre).applyMatrix4(camera.matrixWorldInverse);
      r.radius = r.size * h * camera.projectionMatrix.elements[5] * 0.26 / -projected.z;
      projected.applyMatrix4(camera.projectionMatrix);
      r.left = (0.5 + 0.5 * projected.x) * w;
      r.top = (0.5 - 0.5 * projected.y) * h;
    }
    reef.update({ time, beat });
    if (shown !== focus) {
      shown = focus;
      label.hidden = !focus;
      if (focus) {
        label.textContent = focus.name;
        label.style.setProperty("--tint", "#" + focus.color.getHexString());
        margin = 6 + label.offsetWidth / 2;
      }
    }
    if (focus) {
      const x = Math.max(margin, Math.min(w - margin, focus.left));
      const y = Math.max(30, focus.top - focus.radius - 11);
      label.style.transform = `translate(calc(${x}px - 50%), calc(${y}px - 100%))`;
      label.style.setProperty("--level", (0.4 + 0.6 * focus.level).toFixed(2));
    }
  }

  return { cast, update, locate, dispose() { clear(); label.remove(); } };
}
