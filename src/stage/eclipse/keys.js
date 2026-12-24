// Detailed keyboard instruments for Eclipse. The models use the same
// keyboard, seat and hand positions as their counterparts in Band.
import * as THREE from "three";
import { V, WOOD, box, cylinder, gloss, group, lathe, lerp, matte, merged, mesh, metal, rod, sheet, slab, torus } from "../parts.js";

const brass = metal(0xf6be66, 0.28);
const quarter = Math.PI / 2;

// The case, harp, hinges and all the strings are rigid. Bake them once,
// by finish, leaving the moving parts and player outside the batch.
const cases = new Map();
function cabinet(name, build) {
  if (!cases.has(name)) {
    const model = build();
    const batches = new Map();
    model.updateMatrixWorld();
    model.traverse(part => {
      if (!part.isMesh) return;
      const g = part.geometry;
      const copy = g.index ? g.toNonIndexed() : g.clone();
      copy.deleteAttribute("uv").applyMatrix4(part.matrixWorld);
      if (!batches.has(part.material)) batches.set(part.material, []);
      batches.get(part.material).push(copy);
    });
    const made = group([], { name });
    for (const [material, shapes] of batches) {
      const geometry = merged(shapes);
      geometry.userData.shared = true;
      made.add(mesh(geometry, material));
    }
    cases.set(name, made);
  }
  return cases.get(name).clone();
}

// Looking down into a grand. The flat side (+x) carries the hinges.
// Follow the round tail through the waist and back to the treble end.
function caseOutline(half, long) {
  const curve = new THREE.Path();
  curve.moveTo(half, long * 0.8);
  curve.bezierCurveTo(half, long * 0.96, 0.84 * half, long, 0.54 * half, long);
  curve.bezierCurveTo(0.08 * half, long, 0.11 * half, long * 0.77, -0.28 * half, long * 0.69);
  curve.bezierCurveTo(-0.75 * half, long * 0.59, -half, long * 0.62, -half, long * 0.36);
  const points = [new THREE.Vector2(half, 0), ...curve.getPoints(14), new THREE.Vector2(-half, 0)];
  // Miter adjacent normals so the soundboard stays inside the waist of
  // the case and the binding is the same width throughout the curve.
  const edges = points.map((p, i) => points[(i + 1) % points.length].clone().sub(p).normalize());
  return points.map((p, i) => {
    const a = edges[(i + edges.length - 1) % edges.length], b = edges[i];
    const miter = a.clone().add(b).divideScalar(1 + a.dot(b));
    return [p.x, p.y, -miter.y, miter.x];
  });
}

// The cast plate sits down inside the rim. The bass strings cross above
// the steel courses, which fan out to bridges following the bent side.
function pianoHarp(half, outline, harpsichord) {
  const made = group();
  const plate = gloss(0x986433, 0.38);
  const copper = metal(0xf7a458, 0.35);
  const steel = metal(0xe4dcc8, 0.34);
  const felt = matte(0x791521);
  const bridge = gloss(WOOD.rosewood, 0.42);
  const end = x => {
    const i = outline.findIndex(p => p[0] < x);
    const [a, za] = outline[i - 1];
    const [b, zb] = outline[i];
    return lerp(za, zb, (x - a) / (b - a)) - 0.14;
  };
  const pin = cylinder(0.004, 0.004, 0.044, 6);
  const count = harpsichord ? 61 : 88;
  let prev;
  for (let i = 0; i < count; i++) {
    const bass = !harpsichord && i < 20;
    const x = half * (0.86 - 1.72 * i / (count - 1));
    const tx = x + half * (harpsichord ? 0 : bass ? -0.26 : 0.18);
    const tz = end(tx);
    const y = bass ? -0.009 : -0.029;
    const z = 0.13 + (i % 3) * 0.017;
    const a = V(x, y, z), b = V(tx, y, tz);
    const courses = harpsichord || bass ? 2 : 3;
    for (let j = 0; j < courses; j++) {
      const offset = (j - (courses - 1) / 2) * 0.004;
      const wire = mesh(box(1, 1, 1), bass ? copper : steel, {
        at: [(x + tx) / 2 + offset, y, (z + tz) / 2],
        scale: [bass ? 0.0026 : 0.0016, 0.0015, a.distanceTo(b)],
        turn: [0, Math.atan2(tx - x, tz - z), 0],
      });
      made.add(wire);
    }
    made.add(mesh(pin, steel, { at: [x, y - 0.013, z] }), mesh(pin, brass, { at: [tx, y - 0.013, tz] }));
    if (prev && prev.y === b.y) {
      made.add(mesh(box(1, 1, 1), bridge, {
        at: [(prev.x + tx) / 2, (y - 0.063) / 2, (prev.z + tz) / 2],
        scale: [0.024, y + 0.063, b.distanceTo(prev) + 0.003],
        turn: [0, Math.atan2(tx - prev.x, tz - prev.z), 0],
      }));
    }
    prev = b;
  }
  made.add(mesh(box(half * 1.84, 0.052, 0.15, 0.008, 2), harpsichord ? bridge : plate, { at: [0, -0.062, 0.13] }));
  made.add(mesh(box(half * 1.82, 0.016, 0.022), felt, { at: [0, -0.032, 0.21] }));
  if (harpsichord) {
    made.add(mesh(cylinder(0.069, 0.069, 0.005), bridge, { at: [-0.05, -0.061, 0.58] }));
    for (const r of [0.064, 0.05, 0.023]) made.add(mesh(torus(r, 0.004), brass, { at: [-0.05, -0.057, 0.58], turn: [quarter, 0, 0] }));
  } else {
    for (const t of [-0.82, -0.37, 0.08, 0.55, 0.88]) {
      const tx = half * (t + (t > 0.5 ? -0.15 : 0.15));
      const z = end(tx) + 0.05;
      const x = half * t;
      const length = Math.hypot(tx - x, z - 0.1);
      made.add(group([
        mesh(box(0.032, 0.014, length, 0.005, 1), plate),
        mesh(box(0.012, 0.006, length), brass, { at: [0, 0.008, 0] }),
      ], { at: [(x + tx) / 2, 0.002, (z + 0.1) / 2], turn: [0, Math.atan2(tx - x, z - 0.1), 0] }));
      for (const [px, pz] of [[tx, z], [x, 0.1]]) {
        made.add(mesh(cylinder(0.027, 0.035, 0.076), plate, { at: [px, -0.025, pz] }));
        made.add(mesh(cylinder(0.009, 0.009, 0.005, 6), brass, { at: [px, 0.015, pz] }));
      }
    }
  }
  return made;
}

export function concertGrand(harpsichord, keyWidth) {
  const color = harpsichord ? gloss(WOOD.cherry, 0.28) : gloss(0x100f13, 0.14);
  const half = harpsichord ? 0.5 : 0.73;
  const top = harpsichord ? 0.86 : 0.98;
  const base = harpsichord ? 0.64 : 0.68;
  const front = 0.44, long = 1.5;
  const made = cabinet(harpsichord ? "harpsichord" : "piano", () => {
    const body = group();
    const outline = caseOutline(half, long);
    const flat = (thick, material, y, inset = 0) => {
      const edge = outline.map(([x, z, nx, nz]) => [x + nx * inset, z + nz * inset]);
      return mesh(slab(edge, thick, { bevel: 0.004, curved: false }), material, { at: [0, y, front], turn: [quarter, 0, 0] });
    };
    // Sweep the moulding section around the same outline for the rolled
    // rim and the matching brass rules on the underside of the lid.
    const moulding = (profile, material) => mesh(sheet([...outline, outline[0]], profile, ([x, z, nx, nz], [inset, y], p) => {
      p.set(x + nx * inset, y, front + z + nz * inset);
    }), material);
    const rim = group([
      flat(top - base - 0.07, color, (top + base - 0.068) / 2, 0.012),
      flat(0.009, matte(harpsichord ? WOOD.spruce : 0x80431e, 0.63), top - 0.066, 0.012),
      moulding([[0.022, base], [0, base], [-0.004, base + 0.004], [-0.004, top - 0.01], [0, top], [0.043, top], [0.049, top - 0.006], [0.049, top - 0.064]], color),
      moulding([[-0.005, top - 0.023], [-0.005, top - 0.017]], brass),
      moulding([[-0.005, base + 0.013], [-0.005, base + 0.017]], brass),
      moulding([[0.027, top + 0.001], [0.035, top + 0.001]], brass),
    ]);
    const harp = pianoHarp(half, outline, harpsichord);
    harp.position.set(0, top, front);
    body.add(rim, harp);

    const angle = harpsichord ? -0.5 : -0.62;
    const lid = group([
      flat(0.029, color, 0),
      moulding([[0.041, -0.015], [0.035, -0.015]], brass),
      moulding([[0.054, -0.015], [0.052, -0.015]], brass),
      moulding([[-0.005, -0.007], [-0.005, -0.003]], brass),
    ], { at: [-half, 0, -front] });
    const hinge = group([lid], { at: [half, top + 0.028, front], turn: [0, 0, angle] });
    body.add(hinge);
    for (const z of [front + 0.09, front + 0.53, front + 1.1]) {
      body.add(mesh(box(0.012, 0.056, 0.09, 0.002, 1), brass, { at: [half + 0.003, top, z] }));
      body.add(mesh(cylinder(0.012, 0.012, 0.11), brass, { at: [half, top + 0.028, z], turn: [quarter, 0, 0] }));
    }
    // Both sockets follow the hinge angle, including on the narrower harpsichord.
    const foot = V(-half + 0.022, top, front + 0.32);
    const tip = V(-half * 1.66, -0.024, 0.32);
    hinge.add(mesh(box(0.073, 0.021, 0.065, 0.007, 2), brass, { at: tip.toArray() }));
    tip.applyQuaternion(hinge.quaternion).add(hinge.position);
    body.add(rod(foot.toArray(), tip.toArray(), 0.013, color, { radiusB: 0.009 }));
    for (const p of [foot, tip]) body.add(rod(p.toArray(), p.clone().lerp(p === foot ? tip : foot, 0.055).toArray(), 0.016, brass));

    // The key bed stops short of the player's knees.
    const width = half * 2;
    const cheek = half - (harpsichord ? 18 : 26) * keyWidth;
    body.add(mesh(box(width, 0.093, 0.24, 0.009, 2), color, { at: [0, base + 0.046, front - 0.115] }));
    for (const s of [-1, 1]) body.add(mesh(box(cheek, 0.166, 0.239, 0.011, 2), color, { at: [s * (half - cheek / 2), base + 0.083, front - 0.118] }));
    body.add(mesh(box(width, top - base - 0.09, 0.047, 0.008, 2), color, { at: [0, (top + base + 0.09) / 2, front - 0.022] }));
    body.add(mesh(box(width - 0.04, 0.007, 0.007), brass, { at: [0, base + 0.132, front - 0.046] }));
    if (!harpsichord) {
      const desk = group([
        mesh(box(0.58, 0.168, 0.016, 0.005, 2), color, { at: [0, 0.084, 0] }),
        mesh(box(0.64, 0.018, 0.067, 0.005, 2), color),
        mesh(box(0.565, 0.004, 0.018), brass, { at: [0, 0.15, 0] }),
      ], { at: [0, top + 0.005, front - 0.022], turn: [0.18, 0, 0] });
      body.add(desk);
    }

    // Turned legs, brass ferrules and castors.
    const leg = lathe([[0.024, 0.053], [0.03, 0.074], [0.049, base - 0.12], [0.058, base - 0.106], [0.058, base - 0.09], [0.049, base - 0.084], [0.052, base - 0.043], [0.067, base - 0.036], [0.069, base]], 20);
    for (const [x, z] of [[half - 0.09, front - 0.048], [-half + 0.09, front - 0.048], [half * 0.52, front + long - 0.19]]) {
      body.add(mesh(leg, color, { at: [x, 0, z] }));
      body.add(mesh(cylinder(0.06, 0.06, 0.01), brass, { at: [x, base - 0.098, z] }));
      body.add(mesh(cylinder(0.032, 0.03, 0.05), brass, { at: [x, 0.069, z] }));
      body.add(mesh(cylinder(0.029, 0.029, 0.05), brass, { at: [x, 0.029, z], turn: [0, 0, quarter] }));
    }
    // The bench sits back by the same amount as the player.
    body.add(mesh(box(0.69, 0.056, 0.335, 0.022, 2), gloss(0x151318, 0.68), { at: [0, 0.472, -0.2] }));
    body.add(mesh(box(0.68, 0.055, 0.32, 0.006, 2), color, { at: [0, 0.422, -0.2] }));
    for (const s of [-1, 1]) {
      body.add(mesh(cylinder(0.028, 0.028, 0.035), brass, { at: [s * 0.355, 0.424, -0.2], turn: [0, 0, quarter] }));
      for (const z of [-0.33, -0.07]) {
        body.add(mesh(cylinder(0.031, 0.02, 0.385, 4), color, { at: [s * 0.306, 0.207, z], turn: [0, quarter / 2, 0] }));
        body.add(mesh(cylinder(0.02, 0.02, 0.022), brass, { at: [s * 0.306, 0.011, z] }));
      }
    }
    if (!harpsichord) {
      for (const s of [-1, 1]) {
        body.add(rod([s * 0.076, base, front - 0.05], [s * 0.07, 0.1, front - 0.04], 0.018, color));
        body.add(rod([s * 0.13, base, front + 0.4], [s * 0.07, 0.1, front - 0.01], 0.006, brass));
      }
      body.add(mesh(box(0.24, 0.072, 0.105, 0.012, 2), color, { at: [0, 0.081, front - 0.04] }));
      for (const x of [-0.07, 0, 0.07]) {
        body.add(rod([x, base, front - 0.02], [x, 0.1, front - 0.02], 0.004, brass));
        body.add(mesh(box(0.032, 0.015, 0.13, 0.006, 2), brass, { at: [x, 0.061, front - 0.15], turn: [0.13, 0, 0] }));
      }
    }
    return body;
  });
  return { made, keys: [0, base + 0.115, front - 0.2], seat: 0.5, ownSeat: true, lo: harpsichord ? 29 : 21, hi: harpsichord ? 89 : 108 };
}

// Finish the X-stand at the floor and keyboard, and fit out the rear panel
// facing the audience. The moving keys and screen belong to the player.
export function synthHardware(wide, high, small) {
  return cabinet("stand:" + wide, () => {
    const black = matte(0x101116, 0.7);
    const steel = metal(0x9298a1, 0.34);
    const stand = group();
    const pivot = lerp(0.02, high - 0.08, 0.44 / 0.8);
    stand.add(rod([0, pivot, 0.36], [0, pivot, 0.64], 0.022, steel));
    for (const sign of [-1, 1]) {
      const top = sign * wide * 0.36, foot = sign * wide * 0.44;
      stand.add(rod([top, high - 0.091, 0.345], [top, high - 0.091, 0.655], 0.017, black));
      stand.add(rod([foot, 0.022, 0.26], [foot, 0.022, 0.74], 0.017, steel));
      for (const z of [0.29, 0.71]) stand.add(mesh(cylinder(0.022, 0.022, 0.068), black, { at: [foot, 0.022, z], turn: [quarter, 0, 0] }));
      stand.add(mesh(cylinder(0.046, 0.046, 0.026), black, { at: [0, pivot, 0.5 + sign * 0.13], turn: [quarter, 0, 0] }));
      stand.add(mesh(cylinder(0.02, 0.02, 0.018, 6), steel, { at: [0, pivot, 0.5 + sign * 0.15], turn: [quarter, 0, 0] }));
    }
    const y = high - 0.039;
    stand.add(mesh(box(wide - 0.095, 0.047, 0.008, 0.003, 1), black, { at: [0, y, 0.68] }));
    for (let i = 0; i < 6; i++) {
      const x = wide / 2 - 0.076 - i * 0.034;
      stand.add(mesh(cylinder(0.011, 0.011, 0.008, 8), steel, { at: [x, y, 0.687], turn: [quarter, 0, 0] }));
      stand.add(mesh(cylinder(0.007, 0.007, 0.004, 8), black, { at: [x, y, 0.691], turn: [quarter, 0, 0] }));
    }
    for (let i = 0; i < 10; i++) stand.add(mesh(box(0.006, 0.025, 0.004), steel, { at: [0.073 - wide / 2 + i * 0.017, y, 0.685] }));
    if (!small) stand.add(mesh(box(wide - 0.078, 0.008, 0.11, 0.003, 1), black, { at: [0, high, 0.611] }));
    return stand;
  });
}
