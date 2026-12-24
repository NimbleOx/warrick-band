// The helmets share three castings. Each has a wrap-around optical strip
// and a separate, voice-driven light behind the grille at the mouthpiece.
import * as THREE from "three";
import { clamp, gloss, group, lathe, lerp, matte, merged, mesh, metal, sheet, smooth, ticks } from "../parts.js";

const AMBER = 0xff6508;
const ICE = 0x13c6ff;
const FINISH = {
  titanium:   { form: "sweep", shell: metal(0xbdc5c9, 0.26), light: AMBER },
  ceramic:    { form: "blade", shell: gloss(0xd6d2c5, 0.33), light: ICE },
  bronze:     { form: "arc",   shell: metal(0xd38e53, 0.26), light: AMBER },
  pewter:     { form: "arc",   shell: metal(0x96a4b5, 0.31), light: ICE },
  vermillion: { form: "blade", shell: gloss(0xad331c, 0.28), light: AMBER },
  midnight:   { form: "sweep", shell: metal(0x465067, 0.32), light: ICE },
};
const castings = new Map();

function cast(form) {
  const arc = form === "arc";
  const blade = form === "blade";
  const crown = blade ? 121 : 128;
  const flat = arc ? 0.04 : blade ? 0.26 : 0.16;
  const frame = [], shell = [], trim = [], lens = [], strip = [], grille = [];

  // Coordinates on the shell. Heights and offsets are in millimetres.
  // The upper dome rounds off above the temples, the jaw tapers to the chin.
  function surface(point, angle, y, offset) {
    const cap = Math.sqrt(Math.max(0, 1 - (Math.max(0, y - 20) / (crown - 20)) ** 2));
    const jaw = (Math.max(0, -y) / 110) ** 1.6;
    const s = Math.sin(angle), c = Math.cos(angle);
    const x = s * (1 + flat * c * c) * (96 - 32 * jaw + offset) * cap;
    const z = c * (1 + flat * s * s) * (111 - 26 * jaw + offset) * cap + 5 * jaw;
    point.set(x, y, z).multiplyScalar(0.001);
  }

  // An arc on the shell, cropped to two contour lines. Fold the edges
  // into the liner for a tight bevel along the rim of each plate.
  function plate(parts, start, end, top, base, depth, rows, bevel = 0) {
    const around = ticks(0, 1, Math.ceil((end - start) * 10), 0.035, bevel ? "ab" : "");
    const down = ticks(0, 1, rows);
    if (bevel) down.push(0.02, 0.98);
    parts.push(sheet(around, down.sort((a, b) => a - b), (t, v, p) => {
      const u = lerp(start, end, t);
      const y = lerp(top(Math.abs(u)), base(Math.abs(u)), v);
      const inset = t === 0 || t === 1 || v === 0 || v === 1;
      surface(p, u, y, inset ? depth - bevel : depth);
    }));
  }

  // A dark pressure seal under all the plates, turned under at the neck.
  const heights = [crown - 1, 115, 100, 76, 56, 30, 0, -32, -60, -88, -102, -109];
  frame.push(sheet(ticks(-Math.PI, Math.PI, 48), [...heights, -114, -118, -120], (u, y, p) => {
    surface(p, u, Math.max(-109, y), 0);
    if (y < -109) {
      p.multiplyScalar(y === -114 ? 0.91 : y === -118 ? 0.74 : 0);
      p.y = y / 1000;
    }
  }));

  const brow = u => (arc ? 75 : blade ? 42 : 52) - (arc ? 40 : 16) * smooth(u, 0, 1.45) - 36 * smooth(u, 1.48, 2.95);
  const cheek = u => (arc ? -43 : blade ? -23 : -37) + (blade ? 9 : 23) * clamp((u - 0.33) / 0.64);
  const slit = u => arc ? 11 : blade ? 12 - 10 * smooth(u, 0.88, 1.1) : 4 + 15 * clamp((u - 0.15) / 0.9);
  const dome = ticks(0, 1, 13).map(t => 1 - Math.cos(t * Math.PI / 2));
  // Panel gaps run over the crown and stop at the raised brow.
  for (const [a, b] of [[-Math.PI, -0.5], [-0.471, 0.471], [0.5, Math.PI]]) {
    shell.push(sheet(ticks(0, 1, Math.round((b - a) * 10)), dome, (t, v, p) => {
      const u = lerp(a, b, t);
      surface(p, u, lerp(crown, brow(Math.abs(u)), v), 5);
    }));
  }
  plate(trim, -1.42, 1.42, brow, u => brow(u) - 3, 6, 1);
  plate(lens, -1.41, 1.41, u => brow(u) - 4, cheek, 4, 10, 4);
  const half = blade ? 5.5 : 4.5;
  // A thin bright core spills a little light onto the smoked glass.
  // Keep this glow when rendering without a bloom pass.
  const colors = [];
  const bands = [[3, 0], [1.45, 0.03], [1.04, 0.07], [0.88, 0.65]];
  const rows = [...bands, [0, 1], ...bands.reverse().map(([y, light]) => [-y, light])];
  const angles = ticks(-1.04, 1.04, 36);
  const bar = new THREE.PlaneGeometry(1, 1, angles.length - 1, rows.length - 1);
  const p = new THREE.Vector3();
  for (const [v, light] of rows) {
    for (const u of angles) {
      surface(p, u, slit(Math.abs(u)) + v * half, 5.7);
      bar.attributes.position.setXYZ(colors.length / 3, p.x, p.y, p.z);
      colors.push(light, light, light);
    }
  }
  bar.deleteAttribute("uv");
  bar.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  strip.push(bar);
  if (blade) plate(strip, -0.32, 0.32, () => 1, () => -1, 5.7, 1);

  for (const side of [-1, 1]) {
    // Keep both halves wound outwards as the angles cross the nose.
    const span = (a, b) => side < 0 ? [-b, -a] : [a, b];
    plate(strip, ...span(1.08, 1.24), u => slit(u) + 3, u => slit(u) - 3, 5.7, 1);
    const jaw = u => -103 + 45 * smooth(u, 0.2, 1.7);
    plate(shell, ...span(0.25, 1.47), u => cheek(u) - 3, jaw, 5, 6, 5);
    plate(trim, ...span(0.27, 1.16), u => jaw(u) + 6, u => jaw(u) + 3, 6, 1);
    plate(shell, ...span(1.81, 3.10), u => brow(u) - 6, u => -43 + 14 * Math.sin(u), 5, 4, 5);
    plate(trim, ...span(1.26, 2.69), u => -72 + 11 * Math.sin(u), u => -77 + 11 * Math.sin(u), 2, 1);
    for (let i = 0; i < 3; i++) {
      const vent = u => -40 - i * 8 + (u - 0.62) * 28;
      plate(frame, ...span(0.62, 0.95), vent, u => vent(u) - 4, 6, 1);
    }
    // Concentric rings of the in-ear monitor housings.
    function ear(parts, profile) {
      const g = lathe(profile.map(([r, h]) => [r / 1000, h / 1000]), 28);
      g.rotateZ(-side * Math.PI / 2).translate(0, -0.008, -0.019);
      g.deleteAttribute("uv");
      parts.push(g);
    }
    ear(frame, [[43, 76], [43, 95], [41, 99], [0, 99]]);
    ear(trim, [[39, 98], [38, 102], [36, 103], [34, 103], [34, 99]]);
    ear(shell, [[31, 98], [30, 105], [27, 107], [18, 107], [16, 104], [16, 99]]);
    ear(strip, [[13, 100], [10, 100]]);
  }
  for (let i = 0; i < 5; i++) {
    const top = -48 - 6 * i;
    plate(grille, -0.18, 0.18, () => top, () => top - 3, 1.8, 1);
  }
  plate(shell, -0.22, 0.22, () => -81, () => -103, 4, 2, 4);

  // Only one draw per finish. Reuse the same geometry across all songs.
  for (const g of strip) {
    if (!g.attributes.color) g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  }
  return [frame, shell, trim, lens, strip, grille].map(parts => {
    const geometry = merged(parts);
    geometry.userData.shared = true;
    return geometry;
  });
}

export function makeHead(look) {
  const { form, shell, light } = FINISH[look.style] ?? FINISH.titanium;
  if (!castings.has(form)) castings.set(form, cast(form));
  const visor = new THREE.MeshBasicMaterial({
    color: new THREE.Color(light).multiplyScalar(4.2), vertexColors: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const voice = new THREE.MeshStandardMaterial({ color: 0x505661, metalness: 0.75, roughness: 0.36, emissive: light, emissiveIntensity: 0 });
  const finishes = [matte(0x14171d), shell, metal(0xc7bba5, 0.22), metal(0x334150, 0.14), visor, voice];
  const head = group(castings.get(form).map((geometry, i) => mesh(geometry, finishes[i], { shadow: i < 2 })), { name: "head" });
  return { head, mouth(open) { voice.emissiveIntensity = clamp(open) * 5; } };
}
