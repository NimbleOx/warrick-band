import * as THREE from "three";
import { CHROME, V, WOOD, box, cylinder, gloss, group, lerp, lit, matte, mesh, metal, pipe, rod, slab, dice, lathe, merged, once, painted, sheet, sphere, ticks } from "../parts.js";

// The curved top and back each overhang the narrower ribs of the sound box.
function soundBox({ long, lower, upper, below, waist, deep }, k) {
  const points = [[0, 0], [0.35 * lower, 0.012], [0.74 * lower, 0.05],
    [0.96 * lower, 0.12], [lower, 0.206], [0.94 * lower, 0.286],
    [0.77 * lower, 0.365], [0.79 * lower, 0.393], [0.6 * lower, 0.404],
    [waist, 0.479], [1.05 * waist, 0.555], [0.71 * lower, 0.597],
    [0.69 * lower, 0.622], [0.94 * upper, 0.693], [upper, 0.77],
    [0.92 * upper, 0.85], [0.61 * upper, 0.95], [0.29 * upper, 0.991], [0, 1]];
  const rim = points.concat(points.slice(1, -1).reverse().map(([x, y]) => [-x, y]));
  const curve = new THREE.CatmullRomCurve3(rim.map(([x, y]) => V(x * 0.5, long * y - below, 0)), true, "catmullrom", 0.34);
  const profile = [[0, 0], [0.32, -0.002], [0.64, -0.008], [0.84, -0.014], [0.94, -0.016],
    [0.995, -0.015], [1, -0.016], [1, -0.019], [0.966, -0.02], [0.966, -0.021]];
  const front = profile.map(([r, z]) => [r, z * k]);
  const back = [front.at(-1), ...profile.reverse().map(([r, z]) => [r, -deep - (0.036 + z) * k])];
  return merged([front, back].map((bands, face) => {
    const plate = sheet(ticks(0, 1, rim.length * 3), bands, (u, [r, z], p) => {
      curve.getPoint(u, p).multiplyScalar(r);
      p.z = z;
    });
    const { position } = plate.attributes;
    const uv = [];
    for (let i = 0; i < position.count; i++) {
      uv.push((position.getX(i) / lower + 0.5 + face) / 2, (position.getY(i) + below) / long);
    }
    plate.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    return plate;
  }));
}

// Flame maple, darker under the edges of the varnish. The f-holes follow
// the arch of the soundboard, with a nick on each side marking the bridge.
const finishes = new Map();
function varnish(size, dims) {
  if (finishes.has(size)) return finishes.get(size);
  const random = dice("maple");
  const map = painted(768, (ctx, n) => {
    ctx.scale(0.5, 1);
    const wood = ctx.createRadialGradient(n * 0.47, n * 0.54, 0, n * 0.5, n * 0.5, n * 0.56);
    for (const [r, color] of [[0, "#7b2d10"], [0.45, "#bc531c"], [0.76, "#da7930"], [0.94, "#7e2a10"], [1, "#47190e"]]) wood.addColorStop(r, color);
    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = random() < 0.48 ? "#53100022" : "#ffd49119";
      ctx.fillRect(i, 0, random() * 2, n);
    }
    for (let y = 0; y < n; y += 2 + random() * 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(n * 0.5, y + random() * 70 - 35, n, y + 5);
      ctx.strokeStyle = random() < 0.5 ? "#41170922" : "#fecd851c";
      ctx.lineWidth = random() * 4;
      ctx.stroke();
    }
    // The right half of the map is for the unpierced back and sides.
    ctx.drawImage(ctx.canvas, 0, 0, n / 2, n, n, 0, n, n);
    ctx.translate(n / 2, n * (1 - dims.below / dims.long));
    ctx.scale(n, n);
    ctx.fillStyle = ctx.strokeStyle = "#170907";
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(0.132, -0.114);
      ctx.bezierCurveTo(0.191, -0.144, 0.139, 0.041, 0.23, 0.068);
      ctx.bezierCurveTo(0.245, 0.075, 0.24, 0.104, 0.208, 0.1);
      ctx.lineWidth = 0.021;
      ctx.stroke();
      for (const [x, y, r] of [[0.13, -0.114, 0.021], [0.208, 0.1, 0.026]]) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.fillRect(0.148, -0.004, 0.065, 0.008);
      ctx.restore();
    }
  }, { shared: true });
  const finish = new THREE.MeshStandardMaterial({ map, roughness: 0.31, color: size === "upright" ? 0xe5b694 : 0xffead9 });
  finish.userData.shared = true;
  finishes.set(size, finish);
  return finish;
}

// Violin, cello and double bass share the same construction. Small parts
// are measured on a violin and scaled by k, except for the neck and pegs.
export function fiddle(size) {
  const dims = {
    violin: { long: 0.355, below: 0.16, lower: 0.205, waist: 0.112, upper: 0.166, deep: 0.036, scale: 0.325, opens: [55, 62, 69, 76], neck: 0.026 },
    cello: { long: 0.75, below: 0.335, lower: 0.44, waist: 0.24, upper: 0.345, deep: 0.115, scale: 0.69, opens: [36, 43, 50, 57], neck: 0.04 },
    upright: { long: 1.08, below: 0.46, lower: 0.64, waist: 0.37, upper: 0.5, deep: 0.19, scale: 1.0, opens: [28, 33, 38, 43], neck: 0.05 },
  }[size];
  const { long, below, deep, scale, neck } = dims;
  const k = long / 0.355;
  const made = group([], { name: size });
  const wire = lit(0xffdd99, { base: 0xd6cbb8, metalness: 0.8, roughness: 0.28, strength: 1.2 });
  const ebony = gloss(WOOD.ebony, 0.36);
  const maple = gloss(0x873b17, 0.3);
  const brass = metal(0xd9a464, 0.28);
  const spread = 0.034 * k;
  const height = (fraction) => k * lerp(0.032, 0.002, fraction);
  made.add(mesh(once(`body:${size}`, () => soundBox(dims, k)), varnish(size, dims)));

  // Cut-away bridge, ebony tailpiece and the saddle at the bottom.
  const bridge = [[-0.021, -0.003], [-0.011, -0.003], [-0.01, 0.008], [0, 0.011], [0.01, 0.008], [0.011, -0.003], [0.021, -0.003],
    [0.021, 0.002], [0.015, 0.005], [0.013, 0.016], [0.021, 0.022], [0.019, 0.03], [0, 0.033], [-0.019, 0.03], [-0.021, 0.022],
    [-0.013, 0.016], [-0.015, 0.005], [-0.021, 0.002]];
  made.add(mesh(once("bridge", () => slab(bridge, 0.005, { bevel: 0.0005, curved: false })), matte(0xebbd78), { scale: k, turn: [Math.PI / 2, 0, 0] }));
  const tail = [[0, -0.16], [0.008, -0.155], [0.01, -0.11], [0.022, -0.06], [0.02, -0.052], [0, -0.048],
    [-0.02, -0.052], [-0.022, -0.06], [-0.01, -0.11], [-0.008, -0.155]];
  made.add(mesh(once("tailpiece", () => slab(tail, 0.008, { bevel: 0.001, curved: false })), ebony, { scale: k, at: [0, 0, 0.027 * k], turn: [0.25, 0, 0] }));
  made.add(mesh(box(0.033 * k, 0.008 * k, 0.011 * k, 0.002, 1), ebony, { at: [0, -below, -0.015 * k] }));
  if (size === "violin") made.add(mesh(sphere(1, 16), ebony, { at: [0.039, -0.126, 0.004], scale: [0.042, 0.032, 0.012] }));

  // Tapered fingerboard over the neck, ending at the nut.
  const joint = long - below;
  made.add(mesh(box(neck * 0.93, scale - joint + 0.042 * k, neck, 0.012, 2), maple, {
    at: [0, (scale + joint) / 2 - 0.018 * k, -neck * 0.52], turn: [-0.09, 0, 0],
  }));
  const fingerboard = once(`fingerboard:${size}`, () => {
    const edges = [[-spread * 0.66, scale * 0.18], [spread * 0.66, scale * 0.18], [neck / 2, scale], [-neck / 2, scale]];
    return slab(edges, 0.008 * k, { bevel: 0.001 * k, curved: false });
  });
  made.add(mesh(fingerboard, ebony, { at: [0, 0, 0.023 * k], turn: [-0.03 * k / scale, 0, 0] }));
  made.add(mesh(box(neck, 0.004 * k, 0.005 * k), ebony, { at: [0, scale, -0.001 * k] }));

  // The pegbox curves back towards the scroll, with four tuning keys.
  const pegbox = group([], { at: [0, scale, -0.009 * k], turn: [-0.26, 0, 0] });
  made.add(pegbox);
  pegbox.add(mesh(box(neck, 0.07 * k, 0.025 * k, 0.009, 2), maple, { at: [0, 0.032 * k, -0.004 * k] }));
  pegbox.add(mesh(box(neck * 0.64, 0.046 * k, 0.006 * k, 0.002, 1), ebony, { at: [0, 0.03 * k, 0.006 * k] }));
  const scroll = once("scroll", () => lathe([[0, -0.018], [0.007, -0.017], [0.008, -0.014], [0.006, -0.013], [0.012, -0.012], [0.014, -0.008],
    [0.013, 0], [0.014, 0.008], [0.012, 0.012], [0.006, 0.013], [0.008, 0.014], [0.007, 0.017], [0, 0.018]], 18));
  pegbox.add(mesh(scroll, maple, { at: [0, 0.072 * k, 0], turn: [0, 0, Math.PI / 2], scale: k }));
  const shafts = [];
  const keys = [];
  const wires = [];
  const segment = (a, b, r) => {
    const line = rod(a, b, r, wire, { sides: 6 });
    line.updateMatrix();
    wires.push(line.geometry.clone().applyMatrix4(line.matrix));
  };
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    const y = (0.009 + i * 0.013) * k;
    shafts.push(cylinder(0.003 * k, 0.003 * k, neck * 1.8, 8).clone().rotateZ(Math.PI / 2).translate(side * neck * 0.27, y, 0));
    keys.push(sphere(1, 10).clone().scale(neck * 0.27, k * 0.009, k * 0.004).rotateX(i * 0.9).translate(side * neck * 1.2, y, 0));
    const x = i / 3 - 0.5;
    const saddle = [spread * x, 0, height(0)];
    const nut = [neck * x * 0.8, scale, height(1)];
    const thickness = 0.00075 * Math.sqrt(k) * (1.35 - i * 0.16);
    segment([spread * x * 0.88, -0.056 * k, 0.017 * k], saddle, thickness);
    segment(saddle, nut, thickness);
    segment(nut, [neck * x * 0.55, scale + y, -0.002 * k - y * 0.26], thickness);
  }
  pegbox.add(mesh(merged(shafts), brass), mesh(merged(keys), size === "upright" ? brass : ebony));
  made.add(mesh(merged(wires), wire, { shadow: false }));
  return { made, scale, wire, opens: dims.opens, spread, frets: size === "violin" ? 12 : 14, height, below, deep };
}

// The horsehair pulls the curved stick straight between its tip and frog.
export function bow(long) {
  const made = group([], { at: [0, 0.05, -0.02] });
  const wood = gloss(0x64381e, 0.31);
  const silver = metal(CHROME);
  made.add(mesh(once(`bow:${long}`, () => pipe([[0, -0.04, 0], [0, 0.035, 0], [0, long * 0.53, -0.008], [0, long - 0.038, 0.001]], 0.0036)), wood));
  made.add(mesh(box(0.009, long - 0.05, 0.0018), matte(0xead5a6), { at: [0, long / 2 - 0.021, -0.016], shadow: false }));
  made.add(mesh(box(0.012, 0.045, 0.02, 0.003, 1), gloss(WOOD.ebony, 0.4), { at: [0, -0.015, -0.007] }));
  made.add(mesh(box(0.009, 0.015, 0.023, 0.003, 1), wood, { at: [0, long - 0.042, -0.006], turn: [-0.35, 0, 0] }));
  made.add(mesh(cylinder(0.005, 0.005, 0.037, 10), silver, { at: [0, 0.024, 0] }));
  made.add(mesh(cylinder(0.006, 0.006, 0.014, 10), silver, { at: [0, -0.044, 0] }));
  return made;
}
