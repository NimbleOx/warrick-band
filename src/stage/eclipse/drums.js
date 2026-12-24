// The Eclipse kit. The batter heads, cymbal pivots and stand heights match
// the player's reach in players/drums.js. All the hardware on a single
// shell is rigid, so its tension rods, lugs and flanges share one draw.
import * as THREE from "three";
import { CREAM, cylinder, dice, gloss, group, lathe, lit, matte, merged, mesh, metal, once, painted, rod, torus } from "../parts.js";

const chrome = metal(0xd9d8df, 0.24);
const rubber = matte(0x141319, 0.76);
const turn = Math.PI / 2;
let maple;
let grooves;

function lacquer() {
  if (maple) return maple;
  const random = dice("red maple");
  const map = painted(512, (ctx, n) => {
    const tint = ctx.createLinearGradient(0, 0, 0, n);
    for (const [stop, color] of [[0, "#200b12"], [0.22, "#781621"], [0.54, "#b73420"], [0.77, "#751323"], [1, "#22080e"]]) tint.addColorStop(stop, color);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(n * 0.25, y + 18 * random(), n * 0.8, y - 24 * random(), n, y);
      ctx.strokeStyle = random() < 0.5 ? "#20050b38" : "#ffad6d28";
      ctx.lineWidth = 0.5 + random() * 2;
      ctx.stroke();
    }
    for (let x = 0; x < n; x++) {
      ctx.fillStyle = random() < 0.5 ? "#1b020f1f" : "#ff96511c";
      ctx.fillRect(x, 0, random() * 2, n);
    }
  }, { shared: true });
  maple = new THREE.MeshStandardMaterial({ map, roughness: 0.21, metalness: 0.13 });
  maple.userData.shared = true;
  return maple;
}

// A turned rim with a rolled lip. Kick hoops are deeper, with claws
// gripping the outside of the lacquered wood instead of a steel flange.
function shell(radius, depth, { snare = false, kick = false } = {}) {
  const name = kick ? "kick" : snare ? "snare" : "tom";
  const key = `drums:${name}:${radius}:${depth}`;
  const count = kick || snare ? 10 : 8;
  const rim = once(key + ":rim", () => {
    const height = kick ? 0.026 : 0.011;
    const profile = [[-0.004, -0.014], [0.008, -0.014], [0.01, -0.01], [0.01, height - 0.002],
      [0.008, height], [0.001, height], [-0.002, height - 0.002], [-0.002, -0.014]];
    const hoop = lathe(profile.map(([w, y]) => [radius + w, y]), 56);
    return merged([hoop, hoop.clone().rotateX(Math.PI).translate(0, -depth, 0)]);
  });
  const fittings = once(key + ":lugs", () => {
    const reach = Math.min(depth * 0.38, 0.096);
    const lug = merged([
      new THREE.CylinderGeometry(0.004, 0.004, reach, 8).translate(0, -reach / 2, 0.015),
      new THREE.CylinderGeometry(0.007, 0.008, 0.014, 6).translate(0, 0.006, 0.015),
      new THREE.BoxGeometry(0.021, kick ? 0.033 : 0.01, 0.019).translate(0, kick ? 0.011 : -0.005, 0.013),
      new THREE.BoxGeometry(0.021, 0.037, 0.014).translate(0, -reach, 0.005),
      lathe([[0, -0.027], [0.009, -0.02], [0.011, 0.012], [0.008, 0.019], [0.007, 0.025], [0, 0.025]], 8)
        .translate(0, -reach, 0.014),
    ]).translate(0, 0, radius);
    const pairs = [];
    for (let i = 0; i < count; i++) {
      const angle = (i + 0.5) * Math.PI * 2 / count;
      pairs.push(lug.clone().rotateY(angle), lug.clone().rotateZ(Math.PI).translate(0, -depth, 0).rotateY(angle));
    }
    return merged(pairs);
  });
  return group([
    mesh(cylinder(radius, radius, depth, 56, true), snare ? metal(0x84868f, 0.31) : lacquer(), { at: [0, -depth / 2, 0] }),
    mesh(rim, kick ? gloss(0x371416, 0.29) : chrome),
    mesh(fittings, chrome, { shadow: false }),
  ]);
}

export function drum(radius, depth, options) {
  const made = shell(radius, depth, options);
  const head = lit(CREAM, { base: 0xaea89f, roughness: 0.8, strength: 0.9 });
  const skin = cylinder(radius, radius, 0.006, 56);
  made.add(mesh(skin, head, { at: [0, -0.003, 0] }));
  made.add(mesh(skin, matte(0xa9a296), { at: [0, -depth + 0.003, 0] }));
  return { drum: made, head };
}

export function kickShell(radius) {
  const body = shell(radius, 0.4, { kick: true });
  body.rotation.x = turn;
  body.position.z = 0.2;
  const port = [0.111, -0.122, 0.204];
  return group([
    body,
    mesh(torus(0.055, 0.006), rubber, { at: port }),
    mesh(torus(0.05, 0.002), metal(0xbb9773, 0.33), { at: port }),
    mesh(once("drums:port", () => new THREE.CircleGeometry(0.052, 32)), matte(0x050405), { at: port, shadow: false }),
  ]);
}

// The rack tom clamps to a post on the crown of the kick. The horizontal
// arm ends on the side of the shell, clear of both vibrating heads.
export function tomMount() {
  const mount = once("drums:tom-mount", () => merged([
    lathe([[0.037, 0.56], [0.037, 0.589], [0.026, 0.596], [0.013, 0.596],
      [0.013, 0.802], [0.022, 0.802], [0.022, 0.84], [0, 0.84]], 16),
    new THREE.CylinderGeometry(0.012, 0.012, 0.116, 10).rotateZ(turn).translate(0.058, 0.821, 0),
    new THREE.BoxGeometry(0.026, 0.056, 0.049).translate(0.109, 0.821, 0),
  ]));
  return mesh(mount, chrome, { at: [-0.1, 0, 0.963] });
}

// Both faces of the cymbal have the same concentric lathe marks. Use
// radius for the texture coordinate so the grooves follow the bell.
export function cymbal(radius) {
  if (!grooves) {
    const random = dice("hammered bronze");
    grooves = painted(512, (ctx, n) => {
      for (let i = 0; i < n; i++) {
        const b = (i < 0.21 * n ? 181 : 206) + random() * 46;
        ctx.fillStyle = "rgb(" + b + "," + b + "," + b + ")";
        ctx.fillRect(0, i, n, 1);
      }
    }, { shared: true });
  }
  const bronze = lit(0xffd9a0, { base: 0xffc267, metalness: 0.84, roughness: 0.36, strength: 0.45 });
  bronze.map = grooves;
  const disc = once("drums:cymbal:" + radius, () => {
    const top = [[0.006, 0.035], [0.021, 0.035], [0.032, 0.032], [0.045, 0.021], [0.055, 0.015],
      [radius * 0.54, 0.009], [radius * 0.91, -0.003], [radius, -0.005]];
    const bottom = top.map(([r, h]) => [r, h - 0.0025]);
    const shape = lathe([...bottom, ...top.reverse()], 64);
    const { uv, position } = shape.attributes;
    for (let i = 0; i < uv.count; i++) uv.setY(i, Math.hypot(position.getX(i), position.getZ(i)) / radius);
    return shape;
  });
  const clutch = once("drums:clutch", () => merged([
    lathe([[0.009, -0.036], [0.009, -0.01], [0.013, -0.008], [0.013, 0.002], [0.006, 0.004], [0.006, 0.054], [0, 0.055]], 12),
    new THREE.BoxGeometry(0.035, 0.009, 0.007).translate(0, 0.053, 0),
  ]));
  const made = group([
    mesh(disc, bronze), mesh(clutch, chrome, { shadow: false }),
    mesh(cylinder(0.014, 0.016, 0.011, 12), rubber, { at: [0, 0.04, 0], shadow: false }),
  ]);
  return { cymbal: made, bronze };
}

// Telescopic tubes and braced tripod legs with rubber feet. A short boom
// lets the high crash reach over the bass drum without crossing its shell.
export function stand([x, h, z], { legs = 0.24, boom = 0 } = {}) {
  const key = `drums:stand:${h}:${legs}:${boom}`;
  const poles = once(key, () => {
    const shapes = [lathe([[0.014, 0.03], [0.014, h * 0.57], [0.019, h * 0.57], [0.019, h * 0.57 + 0.026],
      [0.009, h * 0.57 + 0.027], [0.009, h - 0.03], [0.013, h - 0.03], [0.013, h], [0, h]], 12)];
    const bar = (a, b, r) => {
      const part = rod(a, b, r, chrome, { sides: 8 });
      part.updateMatrix();
      shapes.push(part.geometry.clone().applyMatrix4(part.matrix));
    };
    if (boom) bar([-0.06, h - 0.1, 0], [boom, h, 0], 0.009);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * 2 * i / 3 + 0.9;
      const dx = legs * Math.cos(a), dz = legs * Math.sin(a);
      bar([0, 0.29, 0], [dx, 0.027, dz], 0.009);
      bar([0, 0.084, 0], [dx * 0.58, 0.138, dz * 0.58], 0.005);
    }
    return merged(shapes);
  });
  const feet = once(key + ":feet", () => {
    const shapes = [new THREE.CylinderGeometry(0.019, 0.019, 0.032, 10).translate(0, 0.29, 0)];
    for (let i = 0; i < 3; i++) {
      const a = Math.PI * 2 * i / 3 + 0.9;
      shapes.push(new THREE.CylinderGeometry(0.014, 0.018, 0.026, 10).translate(legs * Math.cos(a), 0.03, legs * Math.sin(a)));
    }
    return merged(shapes);
  });
  return group([mesh(poles, chrome), mesh(feet, rubber)], { at: [x - boom, 0, z] });
}
