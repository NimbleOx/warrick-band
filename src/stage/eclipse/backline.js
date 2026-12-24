// Touring equipment. The cases and wedges are identical from show to show.
// Only the position of the gear and the runs of cable depend on the band.
import * as THREE from "three";
import { V, box, cylinder, gloss, group, lit, merged, mesh, metal, painted, slab, smooth } from "../parts.js";

// A driver seen through perforated steel. Baking the perforations into a
// mipmapped texture keeps the holes from flickering in a wide shot.
function speakerCloth() {
  const map = painted(512, (ctx, size) => {
    const cone = ctx.createRadialGradient(252, 247, 0, 256, 256, 252);
    for (const [r, c] of [
      [0, "#555962"], [0.18, "#23252c"], [0.24, "#090c11"], [0.28, "#171a20"],
      [0.66, "#424852"], [0.69, "#22282f"], [0.73, "#12151a"], [0.78, "#555d65"],
      [0.84, "#111317"], [0.88, "#0b0c10"], [0.9, "#3c424e"], [0.91, "#111319"],
    ]) cone.addColorStop(r, c);
    ctx.fillStyle = cone;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = "rgba(4,5,8,0.62)";
    ctx.beginPath();
    for (let y = 0; y <= size; y += 6) {
      for (let x = (y % 12 ? 4 : 0); x <= size; x += 8) {
        ctx.moveTo(x + 2.8, y);
        ctx.arc(x, y, 2.8, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }, { shared: true });
  return new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: 0.008, roughness: 0.55, metalness: 0.32 });
}

const shell = gloss(0x282d35, 0.64);
const rubber = gloss(0x08090b, 0.45);
const steel = metal(0x89929c, 0.38);
const amber = lit(0xff7621, { strength: 4 });
amber.glow = 1;
amber.userData.shared = true;
const quarter = Math.PI / 2;
const panel = (w, h, d, r = 0) => box(w, h, d, r, 1);

// Bake all the hardware of each finish into one draw call. Shapes in
// parts.js may be indexed or not and can be shared with the instruments.
function assemble(name, build) {
  const batches = new Map();
  build((material, shape, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const geo = shape.index ? shape.toNonIndexed() : shape.clone();
    geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geo);
  });
  const made = group([], { name });
  for (const [material, shapes] of batches) {
    const geometry = merged(shapes);
    geometry.userData.shared = true;
    made.add(mesh(geometry, material, { shadow: material === shell }));
  }
  return made;
}

function makeWedge(cloth) {
  return assemble("foldback monitor", (add) => {
    // The loud side faces upstage. The audience sees the cooling fins,
    // patch bay and the rounded lip of the slanted grille.
    const profile = [[-0.2, 0.028], [-0.2, 0.07], [0.11, 0.295], [0.18, 0.295], [0.2, 0.27], [0.2, 0.04], [0.18, 0.028]];
    add(shell, slab(profile, 0.61, { curved: false, bevel: 0.008 }), 0, 0, 0, 0, -quarter);
    const slope = Math.atan2(0.225, 0.31);
    add(cloth, new THREE.PlaneGeometry(0.56, 0.368), 0, 0.191, -0.051, -quarter - slope);
    add(rubber, panel(0.55, 0.168, 0.014, 0.006), 0, 0.15, 0.211);
    add(shell, panel(0.532, 0.147, 0.008), 0, 0.15, 0.219);
    for (let i = 0; i < 16; i++) add(rubber, panel(0.009, 0.09, 0.006), -0.223 + 0.015 * i, 0.15, 0.225);
    for (const side of [-1, 1]) {
      add(rubber, panel(0.063, 0.024, 0.31, 0.005), side * 0.252, 0.012, 0);
      add(steel, panel(0.012, 0.011, 0.385, 0.003), side * 0.283, 0.19, -0.052, -slope);
      add(rubber, panel(0.008, 0.085, 0.165, 0.004), side * 0.306, 0.122, 0.05);
      add(steel, panel(0.014, 0.014, 0.13, 0.006), side * 0.311, 0.142, 0.05);
      for (const y of [0.091, 0.209]) add(steel, cylinder(0.005, 0.005, 0.005, 6), side * 0.25, y, 0.224, quarter);
    }
    for (const x of [0.102, 0.186]) {
      add(steel, cylinder(0.025, 0.025, 0.009, 12), x, 0.14, 0.225, quarter);
      add(rubber, cylinder(0.018, 0.014, 0.062, 12), x, 0.14, 0.26, quarter);
      add(steel, cylinder(0.016, 0.016, 0.012, 12), x, 0.14, 0.277, quarter);
    }
    add(amber, panel(0.056, 0.008, 0.005), 0.101, 0.194, 0.225);
    add(amber, panel(0.011, 0.008, 0.005), 0.146, 0.194, 0.225);
  });
}

function makeStack(cloth) {
  return assemble("PA stack", (add) => {
    // A shallow road case with corner protectors and rack amps.
    add(shell, panel(0.76, 0.255, 0.6, 0.018), 0, 0.137, 0);
    for (const y of [0.095, 0.185]) {
      add(rubber, panel(0.606, 0.081, 0.01), 0, y, 0.302);
      for (const s of [-1, 1]) {
        add(steel, cylinder(0.017, 0.017, 0.022, 12), s * 0.26, y, 0.313, quarter);
        for (let i = -1; i <= 1; i++) add(shell, panel(0.142, 0.008, 0.006), s * 0.142, y + i * 0.017, 0.31);
      }
      for (const x of [-0.034, -0.011, 0.012]) add(amber, panel(0.013, 0.01, 0.006), x, y, 0.31);
    }
    for (const y of [0.018, 0.256]) {
      add(steel, panel(0.763, 0.018, 0.605), 0, y, 0);
      for (const x of [-0.35, 0.35]) for (const z of [-0.275, 0.275]) {
        add(steel, panel(0.075, 0.036, 0.064, 0.009), x, y, z);
      }
    }
    for (const y of [0.621, 1.333]) {
      add(shell, panel(0.696, 0.705, 0.562, 0.025), 0, y, 0);
      add(rubber, panel(0.647, 0.656, 0.028, 0.012), 0, y, 0.279);
      add(cloth, new THREE.PlaneGeometry(0.622, 0.622), 0, y, 0.294);
      for (const s of [-1, 1]) {
        add(steel, panel(0.011, 0.623, 0.014), s * 0.321, y, 0.287);
        add(rubber, panel(0.012, 0.19, 0.29, 0.005), s * 0.348, y, 0);
        add(steel, panel(0.021, 0.025, 0.25, 0.009), s * 0.356, y + 0.04, 0);
        for (const end of [-1, 1]) {
          add(rubber, panel(0.073, 0.058, 0.577, 0.008), s * 0.319, y + end * 0.324, 0);
          add(steel, cylinder(0.006, 0.006, 0.012, 6), s * 0.321, y + end * 0.324, 0.291, quarter);
        }
      }
      add(rubber, panel(0.12, 0.05, 0.012), 0, y - 0.284, 0.298);
      for (const x of [-0.024, 0, 0.024]) add(steel, panel(0.014, 0.033, 0.005), x, y - 0.284, 0.306, 0, 0, -0.42);
    }
  });
}

let gear;
function equipment() {
  if (!gear) {
    const cloth = speakerCloth();
    cloth.userData.shared = true;
    gear = { wedge: makeWedge(cloth), stack: makeStack(cloth) };
  }
  return gear;
}

/** Position the gear after the seats have been assigned to the risers. */
export function createBackline({ seats }, glowMap) {
  const made = group([], { name: "backline" });
  if (!seats.length) return made;
  // Soft contact under the performers, including those on the risers.
  const shade = new THREE.MeshBasicMaterial({ color: 0x080b11, map: glowMap, transparent: true, opacity: 0.77, depthWrite: false });
  const patches = seats.map((seat) => new THREE.PlaneGeometry(Math.min(2.5, seat.wide * 1.28), 1.47)
    .rotateX(-Math.PI / 2).translate(seat.x, seat.y + 0.003, seat.z + 0.12));
  const shadows = mesh(merged(patches), shade, { shadow: false, receive: false });
  shadows.renderOrder = -2;
  made.add(shadows);
  const { wedge, stack } = equipment();
  const left = Math.min(...seats.map((s) => s.x - s.wide / 2));
  const right = Math.max(...seats.map((s) => s.x + s.wide / 2));
  const half = (right - left) / 2;
  const front = Math.max(...seats.map((s) => s.z));
  const back = Math.min(...seats.map((s) => s.z));
  // Keep the stacks outside the silhouettes of the front row, allowing
  // for perspective. Smaller groups are filmed from closer to the stage.
  const margin = Math.min(1.55, 0.94 + (front - back) * 0.1);
  const apron = front + 0.72 + 0.52 * smooth(half, 1.15, 2.2);
  const leads = [];
  const cable = (points) => leads.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 6 * points.length, 0.008, 7));
  for (const side of [-1, 1]) {
    const pa = stack.clone();
    const monitor = wedge.clone();
    const wing = side * Math.max(1.98, half + margin);
    pa.position.set(wing, 0, back - 1.28);
    pa.rotation.y = -side * 0.29;
    monitor.position.set(side * Math.max(1.36, 0.64 * half), 0, apron + side * 0.04);
    monitor.rotation.y = side > 0 ? 0.38 : -0.31;
    made.add(pa, monitor);

    // An output lead drops to the deck and loops back around the band.
    // A second lead runs to a stage box by the nearest player's feet.
    const leadIn = (x) => [V(x, 0.14, 0.287), V(x, 0.127, 0.36), V(x, 0.021, 0.47), V(x, 0.009, 0.51)]
      .map((p) => monitor.localToWorld(p));
    const power = leadIn(side > 0 ? 0.186 : 0.102);
    const end = power.at(-1);
    cable([...power, V(end.x + side * 0.2, 0.009, end.z + 0.16),
      V(wing + side * 0.18, 0.009, apron + 0.14), V(wing + side * 0.44, 0.009, apron - 0.62),
      V(wing + side * 0.28, 0.009, front - 0.1), V(wing + side * 0.46, 0.009, pa.position.z),
      V(wing + side * 0.32, 0.009, pa.position.z - 0.45), V(wing, 0.009, pa.position.z - 0.47),
      pa.localToWorld(V(0, 0.08, -0.28))]);
    const nearest = seats.filter((s) => !s.y).sort((a, b) => b.z - a.z + side * (b.x - a.x) * 0.5)[0];
    if (!nearest) continue;
    const x = nearest.x + side * 0.32;
    const z = nearest.z + 0.45;
    made.add(mesh(panel(0.144, 0.038, 0.116, 0.007), shell, { at: [x, 0.019, z] }));
    made.add(mesh(panel(0.068, 0.005, 0.012), steel, { at: [x, 0.039, z] }));
    const signal = leadIn(side > 0 ? 0.102 : 0.186);
    const tail = signal.at(-1);
    const loop = monitor.position.x - side * 0.49;
    // Leave a loose coil on one run, crossing over the outgoing cable.
    if (side < 0) signal.push(V(tail.x, 0.009, tail.z + 0.13),
      V(loop + 0.16, 0.009, apron + 0.49), V(loop + 0.12, 0.009, apron + 0.18),
      V(loop - 0.09, 0.009, apron + 0.2), V(loop - 0.07, 0.009, apron + 0.42),
      V(loop + 0.16, 0.026, apron + 0.36));
    else signal.push(V(tail.x - 0.03, 0.009, tail.z + 0.15), V(loop, 0.009, tail.z + 0.14));
    cable([...signal, V(loop - side * 0.18, 0.009, apron + 0.1),
      V(loop, 0.009, apron - 0.06), V(x, 0.009, z + 0.15), V(x, 0.015, z + 0.05)]);
  }
  made.add(mesh(merged(leads), rubber, { shadow: false }));
  return made;
}
