// Each garment is cut once at a standard size. Sleeves and trouser legs
// run along +y from the joint, with their cuffs overlapping the next piece.
// Scale the finished pieces to the player, keeping the geometry shared.
import * as THREE from "three";
import { dice, gloss, group, matte, merged, mesh, metal, once, sheet, smooth, ticks } from "../parts.js";

const STYLES = ["titanium", "ceramic", "bronze", "pewter", "vermillion", "midnight"];
const JACKETS = [0x364550, 0x3c4046, 0x24494b, 0x6a2d30, 0xb5aa93, 0x342e28, 0x24232b];
const TROUSERS = [0x1f2126, 0x252c34, 0x302e2b];

/** A song's band is the same each time. */
export function makeEclipseLook(random, available) {
  const pick = (list) => list[Math.floor(random() * list.length)];
  if (!available.length) available.push(...STYLES);
  return {
    style: available.splice(Math.floor(random() * available.length), 1)[0],
    top: pick(JACKETS),
    bottom: pick(TROUSERS),
    sleeves: random() < 0.55 ? "long" : "short",
    harness: random() < 0.6,
    height: 0.95 + random() * 0.11,
    build: 0.92 + random() * 0.2,
  };
}

// Tailoring measurements here are millimetres. Each row gives height, half
// width, half depth, amount of creasing and the fore/aft offset. The ripples
// travel diagonally, gathering into deeper folds at the elbows and waist.
function pointAt([y, w, d = w, fold = 0, z = 0], a, out, lift = 0) {
  const ripple = Math.sin(5 * a + y * 0.025) + 0.5 * Math.sin(9 * a - y * 0.04);
  const radius = lift + fold * ripple;
  const rise = fold * (2.1 * Math.sin(2 * a + y * 0.012) + Math.sin(3 * a - y * 0.014));
  out.set((w + radius) * Math.sin(a), y + rise, z + (d + radius) * Math.cos(a));
}

function cut(rows, sides = 20) {
  return sheet(ticks(-Math.PI, Math.PI, sides), rows.slice().reverse(), (a, row, p) => pointAt(row, a, p));
}

// A raised strip follows the folds of the underlying cut. Roll its edges
// back into the cloth so there's no gap in profile.
function binding(rows, center, width, height) {
  return sheet([-1, -0.82, 0, 0.82, 1], rows.slice().reverse(), (u, row, p) => {
    const a = center(row[0]) + u * width / (2 * row[1]);
    pointAt(row, a, p, Math.abs(u) === 1 ? -0.5 : height);
  });
}

function band(y, w, d, h, lip = 2) {
  return cut([[y, w - 6, d - 6], [y + lip, w, d], [y + h - lip, w, d], [y + h, w - 6, d - 6]]);
}

function tab(w, h, d, x, y, z, roll = 0, turn = 0) {
  return new THREE.BoxGeometry(w, h, d).deleteAttribute("uv").rotateZ(roll).rotateY(turn).translate(x, y, z);
}

// Seams, fasteners and straps of one finish on a moving piece share a draw.
function piece(name, material, shape, shadow = false) {
  const geometry = once("wardrobe:" + name, shape);
  if (material.map && !geometry.hasAttribute("uv")) {
    const points = geometry.attributes.position;
    const uv = new Float32Array(2 * points.count);
    for (let i = 0; i < points.count; i++) {
      uv[2 * i] = (points.getX(i) + 0.5 * points.getZ(i)) / 180;
      uv[2 * i + 1] = (points.getY(i) - 0.3 * points.getZ(i)) / 180;
    }
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  }
  return mesh(geometry, material, { shadow });
}

// A single tile breaks up the broad highlights on the cloth. The pale
// flecks are worn fibres, darker ones show the smoother finish underneath.
function grainMap() {
  const random = dice("woven");
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const grain = 157 + random() * 74 + ((i + Math.floor(i / size)) % 4 ? 0 : 24);
    data.set([grain, grain, grain, 255], 4 * i);
  }
  const map = new THREE.DataTexture(data, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.userData.shared = true;
  map.needsUpdate = true;
  return map;
}

const grain = grainMap();
const fabric = (color, roughness) => new THREE.MeshStandardMaterial({ color, roughness, map: grain, roughnessMap: grain });
const leather = gloss(0x1b1c21, 0.43);
const webbing = matte(0x101115, 0.89);
const hardware = metal(0xc4ad8b, 0.36);
const rubber = matte(0x101216, 0.7);

const jacket = [
  [-138, 126, 83], [-135, 143, 96], [-110, 146, 98], [-106, 143, 96],
  [-99, 155, 103, 2], [-84, 157, 106, 3], [-73, 151, 99, 3], [-68, 151, 100, 3],
  [-59, 157, 106, 3], [-48, 155, 102, 3], [-31, 145, 96, 3], [-15, 151, 101, 3],
  [4, 144, 98, 2], [37, 147, 100, 3], [78, 153, 105, 2], [129, 169, 114, 2],
  [173, 182, 121, 2], [213, 192, 119, 1], [236, 192, 115, 1], [253, 196, 113],
  [278, 202, 103], [296, 198, 94], [312, 176, 86], [328, 121, 81], [343, 67, 63],
];

function torso(outer, pants, harness) {
  const chest = group([
    piece("jacket", outer, () => cut(jacket, 32), true),
    piece("trim", leather, () => merged([
      band(-136, 148, 100, 30),
      // High stand collar and the flexible seal under the helmet
      cut([[305, 96, 89], [332, 97, 90, 2], [363, 99, 91], [369, 95, 89], [368, 67, 63], [384, 61], [433, 54]]),
      binding(jacket, y => 0.06 + 0.42 * smooth(y, 40, 332), 29, 4),
      ...[-1, 1].map(side => binding(jacket, y => side * (0.86 + 0.16 * Math.cos(y / 65)), 9, 3)),
    ])),
    piece("zip", hardware, () => merged([
      binding(jacket, y => 0.06 + 0.42 * smooth(y, 40, 332), 5, 6),
      tab(11, 34, 7, 66, 244, 115, -0.21),
      tab(55, 6, 5, 103, 199, 103, 0.15, 0.43),
      tab(8, 15, 5, 124, 192, 95, 0.15, 0.43),
    ])),
    piece("yoke", webbing, () => merged([
      binding(jacket.slice(16), () => -0.72, 50, 6),
      binding(jacket.slice(16), () => 0.86, 35, 6),
      band(339, 98, 92, 10),
    ])),
  ]);
  if (harness) {
    chest.add(
      piece("harness", webbing, () => binding(jacket.slice(1, 23), y => 0.42 - 0.004 * y, 47, 12)),
      piece("clasp", hardware, () => merged([
        tab(58, 8, 6, -63, 194, 127, 0.62, -0.28),
        tab(58, 8, 6, -50, 176, 129, 0.62, -0.28),
        tab(6, 25, 6, -78, 170, 122, 0.62, -0.28),
        tab(6, 25, 6, -36, 200, 134, 0.62, -0.28),
      ])),
    );
  }
  const belly = group([
    piece("waist", webbing, () => cut([[-96, 123, 82], [-54, 138, 94], [-10, 139, 94], [53, 134, 86], [90, 121, 76]]), true),
    piece("belt", leather, () => merged([
      band(-69, 155, 108, 47),
      ...[-1, 1].map(side => cut([[-36, 0], [-33, 30, 15], [-20, 36, 20], [9, 36, 19], [12, 38, 23], [27, 38, 23], [31, 0]], 12)
        .rotateY(side * 0.76).translate(side * 124, -54, 78)),
    ])),
    piece("buckle", hardware, () => merged([
      tab(57, 33, 6, 0, -45, 109),
      ...[-1, 1].map(side => tab(14, 12, 6, side * 139, -42, 94, 0, side * 0.76)),
      ...[-1, 1].map(side => tab(9, 41, 5, side * 67, -45, 98, 0, side * 0.38)),
    ])),
  ]);
  const pelvis = piece("seat", pants, () => cut([
    [-125, 0], [-110, 107, 73, 3, -9], [-84, 146, 96, 4, -9], [-61, 163, 109, 3, -9],
    [-23, 165, 109, 2, -8], [12, 159, 106, 1, -6], [67, 145, 98], [92, 126, 85],
  ], 28), true);
  return { chest, belly, pelvis };
}

function arm(outer, short, side) {
  const upper = group([
    piece("sleeve", outer, () => cut([
      [-45, 0], [-41, 32], [-32, 50], [-20, 63, 63, 1], [3, 68, 69, 2],
      [32, 67, 68, 2], [76, 60, 60, 2], [127, 59, 58, 2], [172, 55, 54, 2],
      [191, 57, 54, 3], [204, 50, 51, 3], [217, 56, 54, 3], [228, 48, 50, 2],
      [242, 54, 53, 2], [265, 50, 49, 2], [285, 46], [305, 41], [322, 26], [329, 0],
    ]), true),
    piece("armband", leather, () => merged([band(75, 64, 64, 40), band(119, 62, 62, 9)])),
  ]);
  if (short) upper.add(piece("turnup", leather, () => cut([
    [219, 49], [221, 58], [227, 58], [231, 56], [260, 56], [265, 52], [284, 48], [319, 35], [331, 0],
  ])));
  if (side > 0) upper.add(piece("rank", hardware, () => band(92, 65, 65, 10)));
  const fore = group([
    piece("forearm", short ? leather : outer, () => cut([
      [-41, 0], [-35, 30], [-22, 43], [1, 48], [21, 51, 52, 2], [35, 47, 48, 2],
      [44, 52, 51, 3], [57, 49, 52, 3], [74, 53, 51, 2], [94, 48, 47, 2],
      [131, 44, 42, 2], [165, 40, 39, 2], [175, 44, 43, 2], [195, 40, 39, 2],
      [221, 36], [252, 31], [269, 27], [278, 0],
    ]), true),
    piece("cuff", webbing, () => merged([band(190, 44, 44, 22), band(210, 41, 41, 34)])),
    piece("wrist", hardware, () => band(212, 42, 42, 7)),
  ]);
  return { upper, fore };
}

function leg(pants, side) {
  const thigh = group([
    piece("thigh", pants, () => cut([
      [-81, 0], [-63, 63, 65], [-32, 86, 97], [5, 93, 105, 3], [34, 93, 104, 3],
      [55, 85, 99, 3], [68, 89, 102, 3], [95, 84, 94, 3], [167, 78, 87, 2], [202, 75, 83, 2],
      [259, 69, 74, 2], [302, 65, 68, 3], [327, 67, 69, 3], [341, 61, 61, 3],
      [353, 65, 66, 3], [365, 61, 62, 2], [392, 61, 62], [420, 56], [448, 49], [463, 36], [475, 0],
    ]), true),
  ]);
  if (side < 0) {
    thigh.add(piece("thighStrap", webbing, () => merged([
      band(159, 81, 90, 29), band(197, 79, 88, 8),
      cut([[119, 0], [126, 49, 21], [148, 50, 22], [152, 48, 18], [207, 47, 20], [216, 0]], 14)
        .rotateY(1.23).translate(71, 0, 32),
    ])));
  }
  const shin = group([
    piece("shin", pants, () => cut([
      [-56, 0], [-51, 26], [-38, 43], [-17, 56], [14, 58], [42, 59, 61, 2],
      [59, 57, 62, 2, -5], [76, 62, 67, 3, -8], [95, 57, 63, 3, -9],
      [126, 60, 68, 2, -11], [177, 58, 65, 2, -12], [210, 52, 60, 2, -11],
      [235, 54, 59, 2, -9], [249, 50, 56, 3, -9], [263, 54, 57, 2, -8], [298, 47, 48],
    ]), true),
    piece("greave", leather, () => merged([
      cut([[267, 49, 50, 0, -6], [270, 58, 63, 0, -6], [287, 58, 62, 0, -6],
        [297, 53, 59, 1, -6], [348, 48, 51], [384, 54, 56, 2], [400, 49, 54], [426, 50, 56]]),
      // The knee pad cups the front of the joint and tucks into the shin
      cut([[-40, 0, 0, 0, 34], [-33, 40, 22, 0, 36], [0, 56, 31, 0, 34],
        [40, 50, 31, 0, 35], [66, 39, 25, 0, 35], [73, 0, 0, 0, 36]], 16),
    ]), true),
    piece("buckleBoot", hardware, () => merged([tab(29, 8, 7, 0, 278, 58), tab(23, 5, 7, 0, 292, 56)])),
  ]);
  return { thigh, shin };
}

// The boot runs heel to toe. Its sole, tread and vamp follow the same last.
function boot(name) {
  const sole = piece("sole", rubber, () => merged([
    cut([[-80, 0, 0, 0, 64], [-80, 54, 132, 0, 64], [-78, 57, 135, 0, 64], [-61, 58, 135, 0, 64], [-55, 56, 134, 0, 64]], 28),
    ...Array.from({ length: 8 }, (_, i) => tab(108 - Math.pow(i - 3.5, 2) * 2.8, 10, 16, 0, -74, -39 + i * 30)),
  ]));
  const upper = piece("boot", leather, () => cut([
    [-61, 54, 132, 0, 64], [-51, 56, 131, 0, 64], [-34, 53, 125, 0, 61],
    [-25, 50, 116, 0, 54], [-16, 50, 93, 0, 34], [3, 50, 71, 1, 12],
    [19, 50, 58], [39, 52, 54], [45, 47, 50],
  ], 28), true);
  const laces = piece("laces", webbing, () => merged([
    tab(53, 6, 14, 0, -15, 114, 0.06), tab(53, 6, 14, 0, -8, 98, -0.06),
    tab(53, 6, 14, 0, 0, 84, 0.06), tab(53, 6, 14, 0, 9, 70, -0.06),
  ]));
  return group([upper, sole, laces], { name: "foot-" + name });
}

export function wardrobe(look) {
  const outer = fabric(look.top, 0.62);
  const pants = fabric(look.bottom, 0.94);
  const torsoParts = torso(outer, pants, look.harness);
  const scale = 0.001 * look.height;
  for (const part of Object.values(torsoParts)) part.scale.set(scale * look.build, scale, scale * look.build);
  return {
    ...torsoParts,
    limbs(name, side) {
      const parts = { ...arm(outer, look.sleeves === "short", side), ...leg(pants, side), foot: boot(name) };
      for (const part of Object.values(parts)) part.scale.setScalar(scale);
      return parts;
    },
  };
}
