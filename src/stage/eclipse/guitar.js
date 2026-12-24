// The bridge is the origin and +Y points up the neck. Build in millimetres
// so the frets, tuning machines and even the string gauges are readable.
import * as THREE from "three";
import { V, WOOD, box, dice, gloss, group, lit, merged, mesh, metal, painted } from "../parts.js";

const chrome = metal(0xd7d7d1, 0.22);
const brass = metal(0xdca562, 0.31);
const black = gloss(0x121217, 0.35);
const bone = gloss(0xefdfbe, 0.38);
const maple = gloss(WOOD.maple, 0.35);
const rosewood = gloss(WOOD.rosewood, 0.4);
const wire = Symbol("strings");

// The grain runs along the neck. The dye gets darker towards the binding.
function finish(model) {
  const random = dice(model);
  const colors = {
    bass: ["#153541", "#246274", "#0d303f", "#071623"],
    electric: ["#fdab49", "#b44317", "#731b0b", "#210d0d"],
    acoustic: ["#f1b966", "#d78c3f", "#af5124", "#5a1a0c"],
    nylon: ["#f7ca80", "#efb768", "#e5ad5f", "#bd743a"],
  }[model];
  const map = painted(512, (ctx, n) => {
    ctx.translate(n / 2, n / 2);
    ctx.scale(0.84, 1.2);
    const stain = ctx.createRadialGradient(0, 20, 0, 0, 0, n * 0.48);
    [0, 0.58, 0.82, 1].forEach((r, i) => stain.addColorStop(r, colors[i]));
    ctx.fillStyle = stain;
    ctx.fillRect(-n, -n, 2 * n, 2 * n);
    for (let x = -320; x < 320; x++) {
      ctx.fillStyle = random() < 0.5 ? "#2314051b" : "#ffda9314";
      ctx.fillRect(x, -n, random() * 1.5, 2 * n);
    }
    if (model === "bass" || model === "electric") {
      for (let y = -220; y < 220; y += 2 + 6 * random()) {
        ctx.strokeStyle = random() < 0.5 ? "#00071329" : "#d4ebee1d";
        ctx.lineWidth = 1 + 3 * random();
        ctx.beginPath();
        ctx.moveTo(-310, y);
        ctx.bezierCurveTo(-100, y + random() * 50, 120, y - random() * 50, 310, y);
        ctx.stroke();
      }
    }
  }, { shared: true });
  const varnish = new THREE.MeshStandardMaterial({ map, roughness: 0.22, metalness: 0.09 });
  varnish.userData.shared = true;
  return varnish;
}

function outline(electric, bass) {
  const s = new THREE.Shape();
  s.moveTo(0, -142);
  if (electric) {
    // Offset waist with a long upper horn and a deep treble cutaway.
    s.bezierCurveTo(-146, -144, -188, -54, -134, 75);
    s.bezierCurveTo(-80, 211, -177, 240, -125, bass ? 396 : 335);
    s.bezierCurveTo(-112, bass ? 432 : 371, -78, bass ? 435 : 368, -80, bass ? 393 : 322);
    s.bezierCurveTo(-83, 260, -46, 263, -23, 264);
    s.lineTo(27, 264);
    s.bezierCurveTo(42, 199, 74, 198, 96, 264);
    s.bezierCurveTo(124, 336, 166, 277, 128, 175);
    s.bezierCurveTo(91, 75, 169, 69, 163, -12);
    s.bezierCurveTo(157, -100, 113, -142, 0, -142);
  } else {
    s.bezierCurveTo(-150, -142, -231, -36, -170, 93);
    s.bezierCurveTo(-147, 142, -90, 156, -130, 222);
    s.bezierCurveTo(-187, 317, -95, 347, 0, 347);
    s.bezierCurveTo(95, 347, 187, 317, 130, 222);
    s.bezierCurveTo(90, 156, 147, 142, 170, 93);
    s.bezierCurveTo(231, -36, 150, -142, 0, -142);
  }
  return s;
}

const extrude = (shape, depth, bevel) => new THREE.ExtrudeGeometry(shape, {
  depth: depth - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 9,
}).translate(0, 0, bevel - depth);
const circle = (r, h, n = 14) => new THREE.CylinderGeometry(r, r, h, n).rotateX(Math.PI / 2);

// One draw per finish for each instrument. The strings share geometry but
// get their own material in guitar(), since each player's glow is different.
function build(model, scale, spread, deep, count) {
  const bass = model === "bass";
  const electric = bass || model === "electric";
  const batches = new Map();
  const add = (material, shape, x = 0, y = 0, z = 0) => {
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push((shape.index ? shape.toNonIndexed() : shape.clone()).translate(x, y, z));
  };
  const plate = (material, w, h, d, x, y, z, r = 0) => add(material, box(w, h, d, r, 1), x, y, z);
  const string = (a, b, radius) => {
    const delta = b.clone().sub(a);
    const path = new THREE.CylinderGeometry(radius, radius, delta.length(), 7, 1, true);
    path.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), delta.normalize()));
    add(wire, path, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  };

  const shape = outline(electric, bass);
  const edge = electric ? gloss(bass ? 0x0c2330 : 0x47140a, 0.21) : rosewood;
  add(edge, extrude(shape, deep, electric ? 9 : 4));
  add(electric ? brass : bone, extrude(shape, 2, 0.8), 0, 0, 0.7);
  const face = new THREE.ShapeGeometry(shape, 10);
  const { uv, position } = face.attributes;
  for (let i = 0; i < position.count; i++) uv.setXY(i, 0.5 + position.getX(i) / 420, (position.getY(i) + 150) / 590);
  add(finish(model), face, 0, 0, 1);

  if (electric) {
    const guard = new THREE.Shape();
    guard.moveTo(-49, 34);
    guard.bezierCurveTo(-44, 187, -106, 235, -104, 313);
    guard.bezierCurveTo(-80, 255, -73, 233, -25, 227);
    guard.lineTo(26, 227);
    guard.bezierCurveTo(97, 168, 120, 214, 112, 110);
    guard.bezierCurveTo(111, 64, 62, 40, 46, 34);
    guard.closePath();
    add(bone, extrude(guard, 1.8, 0.7), 0, 0, 2.6);
    add(bass ? gloss(0x20252a, 0.3) : gloss(0xe3d8ba, 0.4), extrude(guard, 1.4, 0.4), 0, 0, 3.6);
    for (const [x, y] of [[-42, 44], [43, 44], [100, 115], [91, 175], [-76, 220]]) add(chrome, circle(2.7, 1.6, 8), x, y, 4);
    for (const y of [61, bass ? 164 : 132]) {
      plate(chrome, 94, 38, 5, 0, y, 5, 2);
      plate(black, 87, 32, 6, 0, y, 6.5, 2.7);
      for (let i = 0; i < count; i++) {
        const x = (i / (count - 1) - 0.5) * spread;
        for (const t of [-8, 8]) add(chrome, circle(2.8, 1, 8), x, y + t, 10);
      }
    }
    plate(chrome, 83, 39, 5, 0, -9, 3, 2);
    plate(black, 72, 28, 2, 0, -9, 6);
    for (const [x, y] of [[114, -46], [102, -5], [87, 34]]) {
      add(brass, circle(14, 3), x, y, 3);
      add(black, circle(12, 13), x, y, 10);
      add(chrome, circle(10, 2), x, y, 17);
      plate(black, 1.8, 7, 1, x, y + 5, 18);
    }
  } else {
    // Inlaid rosette, sound hole and pin bridge.
    for (const [i, material] of [rosewood, bone, brass, rosewood, bone, black].entries()) {
      add(material, circle(57 - 2 * i, 0.4, 56), 0, 144, 1.3 + i * 0.35);
    }
    plate(rosewood, 154, 36, 10, 0, -6, 5.5, 4);
    plate(bone, 77, 4, 6, 0, 0, 10, 1);
  }

  // A tapered rosewood board, with nickel fret wire and pearl inlays.
  const nut = model === "nylon" ? 52 : 44;
  const last = electric ? 22 : 19;
  const fret = (n) => scale * 2 ** (-n / 12);
  const start = fret(last) - 9;
  const width = (y) => nut + (scale - y) / (scale - start) * (65 - nut);
  const board = new THREE.Shape([[-32.5, start], [32.5, start], [nut / 2, scale], [-nut / 2, scale]].map(([x, y]) => new THREE.Vector2(x, y)));
  add(maple, extrude(board, 21, 2), 0, 0, 2);
  add(rosewood, extrude(board, 6, 0.7), 0, 0, 8);
  plate(bone, nut + 1, 5, 7, 0, scale, 9);
  for (let n = 1; n <= last; n++) {
    const y = fret(n);
    plate(chrome, width(y), 2, 1.7, 0, y, 8.7);
    if ([3, 5, 7, 9, 12, 15, 17, 19, 21].includes(n)) {
      for (const x of n === 12 ? [-12, 12] : [0]) add(bone, circle(4.2, 0.8, 10), x, (y + fret(n - 1)) / 2, 8.2);
    }
  }

  // A swept headstock with four inline machines or three on each side.
  const head = new THREE.Shape();
  head.moveTo(-nut / 2, 0);
  if (bass) {
    head.bezierCurveTo(-34, 42, -34, 126, -8, 188);
    head.bezierCurveTo(0, 211, 48, 206, 41, 174);
    head.bezierCurveTo(37, 149, 3, 88, 18, 38);
    head.lineTo(nut / 2, 0);
  } else {
    head.bezierCurveTo(-22, 24, -43, 7, -32, 70);
    head.lineTo(-30, 151);
    head.lineTo(0, 165);
    head.lineTo(30, 151);
    head.lineTo(32, 70);
    head.bezierCurveTo(43, 7, 22, 24, nut / 2, 0);
  }
  head.closePath();
  add(maple, extrude(head, 18, 2), 0, scale, 2);
  add(edge, new THREE.ShapeGeometry(head), 0, scale, 2.3);
  for (const d of [-7, 0, 7]) add(brass, new THREE.BoxGeometry(17, 4, 1).rotateZ(0.38), bass ? 15 : 0, scale + (bass ? 179 : 144) + d, 3);
  for (let i = 0; i < count; i++) {
    const side = bass || i < 3 ? -1 : 1;
    const order = bass || i < 3 ? i : 5 - i;
    const pegX = bass ? -17 + i * 8 : side * 21;
    const y = scale + 31 + order * 40;
    add(chrome, circle(10, 4), pegX, y, 4);
    add(brass, circle(6, 12), pegX, y, 10);
    add(chrome, circle(5, 2), pegX, y, 16);
    plate(chrome, 18, 24, 10, pegX, y, -20, 4);
    add(chrome, new THREE.CylinderGeometry(3, 3, 32, 8).rotateZ(Math.PI / 2), pegX + side * 18, y, -18);
    plate(chrome, 15, bass ? 25 : 21, 9, pegX + side * 36, y, -18, 4);
    const offset = i / (count - 1) - 0.5;
    const x = spread * offset;
    if (electric) {
      plate(chrome, 8, 23, 6, x, -6, 9, 1.5);
      add(brass, circle(3, 1, 8), x, -14, 12);
    } else add(bone, circle(3.4, 2, 8), x, -15, 11);
    const radius = (bass ? 1.65 : 1.04) * (1 - i / count * 0.57);
    const stop = V(offset * (nut - 9), scale, 13);
    string(V(x, -14, 13), stop, radius);
    string(stop, V(pegX, y, 11), radius);
  }
  return [...batches].map(([material, shapes]) => {
    const geometry = merged(shapes).scale(0.001, 0.001, 0.001);
    geometry.userData.shared = true;
    return { geometry, material };
  });
}

const models = new Map();
export function guitar(model) {
  const bass = model === "bass";
  const scale = bass ? 860 : 645;
  const deep = bass || model === "electric" ? 45 : 100;
  const spread = bass ? 55 : 52;
  const opens = bass ? [28, 33, 38, 43] : [40, 45, 50, 55, 59, 64];
  const strings = lit(0xfff1d6, { base: 0xcbc9bf, metalness: 0.94, roughness: 0.29, strength: 0.9 });
  if (!models.has(model)) models.set(model, build(model, scale, spread, deep, opens.length));
  const made = group([], { name: model });
  for (const { geometry, material } of models.get(model)) {
    made.add(mesh(geometry, material === wire ? strings : material, { shadow: material !== wire }));
  }
  return { made, scale: scale / 1000, wire: strings, opens, spread: spread / 1000, frets: bass ? 14 : 15, body: deep / 1000 };
}
