import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { band, clamp, damp, gearGeometry, lathe, smoothstep, tau } from "./kit.js";
import { chimeAngle, chimes } from "./cast.js";
import { createLine, onsets } from "./score.js";
import { createPendulum, hammer, ring } from "./motion.js";

const SHINE = 4.6; // how hot a struck chime burns, for the bloom to catch
const REACH = 0.62; // a hammer leans this far in to touch its chime
const SWING = 6.4; // metres the pendulum travels to either side
const ROD = 24;

const colourOf = ([r, g, b]) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const post = (r, h, x = 0, y = 0, z = 0, sides = 10) => new THREE.CylinderGeometry(r, r, h, sides).translate(x, y + h / 2, z);

// Sharp-edged solids of revolution: each face keeps its own normals.
function faces(profile, segments = 96) {
  const parts = [];
  for (let i = 1; i < profile.length; i++) parts.push(lathe([profile[i - 1], profile[i]], segments));
  const merged = mergeGeometries(parts);
  parts.forEach((p) => p.dispose());
  return merged;
}
function merge(parts) {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));
  parts.forEach((p) => p.dispose());
  return merged;
}

// Chimes stand on the origin, one unit tall, and are scaled to their pitch.
const chimeGeometry = {
  rods: () => new THREE.CylinderGeometry(0.03, 0.03, 1, 8, 6).translate(0, 0.5, 0),
  tubes: () => new THREE.CylinderGeometry(0.075, 0.075, 1, 14, 1, true).translate(0, 0.5, 0),
  wires: () => new THREE.CylinderGeometry(0.012, 0.012, 1, 5, 14).translate(0, 0.5, 0),
  // A bell hung mouth down, its lip level with the hammer.
  bells: () => lathe([[0.93, 0.02], [1, 0], [1, 0.07], [0.84, 0.3], [0.66, 0.68], [0.58, 1], [0.46, 1.2], [0.2, 1.31], [0.09, 1.33],
    [0.09, 1.6], [0.2, 1.66], [0, 1.7]], 20),
  bass: () => {
    const arch = new THREE.Shape();
    arch.moveTo(-0.5, 0);
    arch.lineTo(0.5, 0);
    arch.lineTo(0.5, 0.62);
    arch.absarc(0, 0.62, 0.5, 0, Math.PI);
    arch.closePath();
    return new THREE.ShapeGeometry(arch, 8);
  },
};
const hammerGeometry = () => merge([
  box(0.018, 0.3, 0.018, 0, 0.15, 0),
  new THREE.CylinderGeometry(0.032, 0.032, 0.09, 10).rotateX(Math.PI / 2).translate(0, 0.3, 0),
  new THREE.SphereGeometry(0.03, 8, 6),
]);
// [hammer scale, where the head meets the chime, seconds the glow rings on]
const strike = { rods: [0.85, 0.03, 0.5], bells: [0.95, 0, 0.75], wires: [0.6, 0.014, 0.42], tubes: [1.15, 0.075, 0.65] };

// Raked teeth for the pallets to catch, fifteen of them.
function escapeWheel() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 15; i++) {
    const a = (i / 15) * tau, step = tau / 15;
    shape[i ? "lineTo" : "moveTo"](0.47 * Math.cos(a), 0.47 * Math.sin(a));
    shape.lineTo(0.6 * Math.cos(a + step * 0.3), 0.6 * Math.sin(a + step * 0.3));
    shape.lineTo(0.47 * Math.cos(a + step * 0.42), 0.47 * Math.sin(a + step * 0.42));
  }
  shape.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.41, 0, tau, true);
  shape.holes.push(hole);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.035, bevelEnabled: false, curveSegments: 40 }).translate(0, 0, -0.0175);
}

const plinth = () => lathe([[0.66, 0], [0.66, 0.1], [0.52, 0.18], [0.46, 0.6], [0.58, 0.7], [0, 0.7]], 24);
const stationGeometry = {
  hammer: {
    frame: () => merge([plinth(), post(0.045, 0.72, -0.24, 0.7, -1), post(0.045, 0.72, 0.24, 0.7, -1), box(0.62, 0.07, 0.07, 0, 1.42, -1),
      box(0.5, 0.5, 0.42, 0, 0.45, -1)]),
    glow: () => lathe([[0, 0.72], [0.2, 0.74], [0.38, 0.85], [0.48, 1.02], [0.5, 1.2], [0.46, 1.2], [0.43, 1.03], [0.33, 0.9], [0.17, 0.81], [0, 0.8]], 28),
    mover: () => merge([box(0.05, 0.05, 0.6, 0, 0, 0.3), new THREE.CylinderGeometry(0.085, 0.1, 0.24, 12).translate(0, -0.08, 0.56)]),
    pivot: [0, 1.42, -1], rest: -0.5, decay: 0.34, halo: [0, 1.25, 0],
  },
  escapement: {
    frame: () => merge([plinth(), box(0.07, 1.75, 0.07, -0.66, 1.57, 0), box(0.07, 1.75, 0.07, 0.66, 1.57, 0), box(1.4, 0.07, 0.07, 0, 2.42, 0),
      new THREE.CylinderGeometry(0.03, 0.03, 0.3, 8).rotateX(Math.PI / 2).translate(0, 1.5, 0), box(1.32, 0.05, 0.05, 0, 1.5, -0.12),
      box(0.05, 0.9, 0.05, 0, 1.95, -0.12)]),
    glow: () => merge([escapeWheel(), new THREE.CylinderGeometry(0.07, 0.07, 0.08, 12).rotateX(Math.PI / 2),
      ...[0, 1, 2].map((i) => box(0.86, 0.035, 0.028).rotateZ((i / 3) * Math.PI))]),
    mover: () => merge([box(0.5, 0.045, 0.05).rotateZ(0.5).translate(-0.24, -0.1, 0), box(0.5, 0.045, 0.05).rotateZ(-0.5).translate(0.24, -0.1, 0),
      box(0.05, 0.16, 0.05, -0.47, -0.28, 0), box(0.05, 0.16, 0.05, 0.47, -0.28, 0), box(0.04, 0.3, 0.04, 0, 0.15, 0),
      new THREE.SphereGeometry(0.07, 10, 8).translate(0, 0.33, 0)]),
    pivot: [0, 2.3, 0], decay: 0.13, halo: [0, 1.5, 0.1],
  },
  gong: {
    frame: () => merge([plinth(), box(1.9, 0.1, 0.5, 0, 0.75, 0), post(0.05, 1.95, -0.9, 0.7, 0), post(0.05, 1.95, 0.9, 0.7, 0), box(2, 0.08, 0.08, 0, 2.66, 0),
      post(0.012, 0.42, -0.35, 2.2, 0, 5), post(0.012, 0.42, 0.35, 2.2, 0, 5), box(0.06, 0.06, 0.3, 0, 2.66, 0.14)]),
    glow: () => lathe([[0, -0.02], [0.7, -0.02], [0.7, 0.06], [0.66, 0.02], [0.2, 0.02], [0.16, 0.06], [0, 0.07]], 36).rotateX(Math.PI / 2).translate(0, 1.55, 0),
    mover: () => merge([post(0.022, 0.95, 0, -0.95, 0), new THREE.SphereGeometry(0.11, 12, 10).translate(0, -0.95, 0)]),
    pivot: [0, 2.5, 0.25], rest: -0.55, decay: 1.5, halo: [0, 1.55, 0.2],
  },
};

/** The machine: built again for each song from its cast, moved by its score. */
export function createMachine(scene, metals, halos, clock, grain) {
  const { metal } = metals;
  const root = new THREE.Group();
  const built = new THREE.Group(); // remade for every song
  root.add(built);
  scene.add(root);

  const brass = metal({ color: 0xd9a655, roughness: 0.27, wear: 0.55, engrave: true });
  const gold = metal({ color: 0xf6c56e, roughness: 0.24, wear: 0.3, seat: 3, side: THREE.DoubleSide, engrave: true });
  const bronze = metal({ color: 0x55432f, roughness: 0.5, wear: 0.9, patina: 0x17241f, seat: 7 });
  const iron = metal({ color: 0x8e8880, roughness: 0.42, wear: 0.65, patina: 0x1c1916, seat: 11 });
  const chimeMetal = {
    rods: metal({ color: 0xd2dce6, roughness: 0.15, wear: 0.12, spark: true, quiver: "rod" }),
    bells: metal({ color: 0xffc660, roughness: 0.14, wear: 0.22, spark: true, side: THREE.DoubleSide }),
    wires: metal({ color: 0xf3f5f7, roughness: 0.2, wear: 0, spark: true, quiver: "wire" }),
    tubes: metal({ color: 0xe8926a, roughness: 0.17, wear: 0.3, spark: true, side: THREE.DoubleSide }),
    bass: metal({ color: 0x1c1410, roughness: 0.28, wear: 0.15, metalness: 0.5, spark: true }),
  };
  const stoneStep = new THREE.MeshStandardMaterial({ color: 0x6f6b66, roughness: 0.7 });
  const kept = [stoneStep];

  const place = new THREE.Object3D();
  const seat = new THREE.Matrix4();
  const white = new THREE.Color(1, 1, 1);

  // ── The heart: a star in a shell of brass petals, opened at the alignment ──
  const heart = new THREE.Group();
  const starLight = new THREE.Color();
  // What the machine was tracking: a small sun, its surface always turning over.
  const star = new THREE.Mesh(new THREE.SphereGeometry(0.6, 40, 24), new THREE.ShaderMaterial({
    uniforms: { grain: { value: grain }, clock, fire: { value: 1 }, open: { value: 0 } },
    vertexShader: /* glsl */`
      varying vec3 at, facing, toEye;
      void main() {
        at = position;
        vec4 mv = modelViewMatrix * vec4(position, 1.);
        facing = normalize(normalMatrix * normal);
        toEye = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 at, facing, toEye;
      uniform highp sampler3D grain;
      uniform float clock, fire, open;
      void main() {
        vec3 q = at * .55 + vec3(0., clock * .012, clock * .007);
        float cells = texture(grain, q).r * .55 + texture(grain, q * 2.3 + .31).g * .3 + texture(grain, q * 5.1).b * .15;
        float limb = pow(max(0., dot(normalize(facing), toEye)), .55);
        vec3 ember = mix(vec3(1., .3, .05), vec3(1., .78, .4), smoothstep(.35, .62, cells));
        vec3 blaze = mix(vec3(1., .62, .25), vec3(1., .95, .82), smoothstep(.3, .7, cells));
        gl_FragColor = vec4(mix(ember, blaze, open) * fire * (.45 + .55 * limb) * (.6 + .8 * cells), 1.);
      }`,
  }));
  const petals = [];
  for (let i = 0; i < 8; i++) {
    const phi = ((i + 0.5) / 8) * tau;
    const hinge = new THREE.Group();
    hinge.position.y = -0.92;
    const petal = new THREE.Mesh(new THREE.SphereGeometry(0.92, 6, 14, (i / 8) * tau + 0.035, tau / 8 - 0.07, 0.05, Math.PI - 0.12), gold);
    petal.position.y = 0.92;
    petal.castShadow = true;
    hinge.add(petal);
    heart.add(hinge);
    petals.push({ hinge, axis: new THREE.Vector3(Math.sin(phi), 0, Math.cos(phi)) });
  }
  const lamp = new THREE.PointLight(0xffd6a0, 0, 0, 1.35); // gentler than daylight on the rings beside it
  heart.add(star, lamp);
  root.add(heart);
  const heartHalo = halos.add();
  const flare = halos.add();

  // ── The great pendulum, behind the machine at the height of the heart ──
  const pendulum = new THREE.Group();
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, ROD, 8).translate(0, -ROD / 2, 0), brass);
  const bob = new THREE.Mesh(merge([
    lathe([[0, -0.2], [0.55, -0.18], [1, -0.09], [1.16, 0], [1, 0.09], [0.55, 0.18], [0, 0.2]], 48).rotateX(Math.PI / 2),
    band(1.16, 0.09, 0.12, 64).rotateX(Math.PI / 2),
    box(0.16, 1.5, 0.1, 0, 1.6, 0),
  ]).translate(0, -ROD, 0), gold);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.26, 20, 14).translate(0, -ROD, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x1a0d04, emissive: 0xffb04a, emissiveIntensity: 0, roughness: 0.1, metalness: 0.2 }));
  kept.push(eye.material);
  rod.castShadow = bob.castShadow = true;
  pendulum.add(rod, bob, eye);
  root.add(pendulum);
  const eyeHalo = halos.add();
  const reserved = halos.used;
  const bassLight = new THREE.PointLight(0xff7a30, 0, 0, 2);
  root.add(bassLight);

  let machine = null, tiers = [], rings = [], stations = [], swing = null, hammers = null, pinions = null, sps = 0.125;
  let live = 0, kick = 0, bassLevel = 0;

  function crowd(geometry, material, count, { spark = false, moving = false, shadow = true } = {}) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    if (spark) {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute("spark", attribute);
      mesh.spark = attribute;
    }
    if (moving) mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    built.add(mesh);
    return mesh;
  }

  function clear() {
    built.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      node.geometry?.dispose();
      if (node.material?.userData.own) node.material.dispose();
    });
    built.clear();
    tiers = [];
    rings = [];
    stations = [];
  }

  function jewel(size, colour) {
    const material = new THREE.MeshStandardMaterial({ color: colour.clone().multiplyScalar(0.35), emissive: colour, emissiveIntensity: 0.5,
      roughness: 0.08, metalness: 0.3, flatShading: true });
    material.userData.own = true;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(size, 0).scale(1, 1.35, 1), material);
    return gem;
  }
  // A planet of enamel, lit from within.
  function planet(size, colour) {
    const material = new THREE.MeshStandardMaterial({ color: colour.clone().multiplyScalar(0.5), emissive: colour, emissiveIntensity: 0.5,
      roughness: 0.16, metalness: 0.15 });
    material.userData.own = true;
    return new THREE.Mesh(new THREE.SphereGeometry(size, 20, 14), material);
  }
  function enamel(colour) {
    const material = new THREE.MeshStandardMaterial({ color: 0x090807, emissive: colour, emissiveIntensity: 0.2, roughness: 0.55, metalness: 0 });
    material.userData.own = true;
    return material;
  }

  /** Build the machine for this cast: { tiers, rings, stations, pendulum, radius, top, centre }. */
  function build(cast, timing) {
    clear();
    halos.reset(reserved);
    machine = cast;
    sps = timing.sps;
    const { radius, top, centre } = cast;
    const lineOf = (part, slots = 1, slotOf) => createLine(part.notes, { slots, slotOf, ...timing });

    // The stair itself, dark so the chimes stand out against each riser.
    const profile = [[radius, 0.48]];
    for (let i = cast.tiers.length - 1; i >= 0; i--) {
      const t = cast.tiers[i];
      profile.push([t.rOut, t.y], [t.rIn, t.y]);
    }
    profile.push([cast.tiers[0]?.rIn ?? radius, top], [0, top]);
    const body = new THREE.Mesh(faces(profile), bronze);
    const dais = new THREE.Mesh(faces([[radius + 1.7, 0], [radius + 1.7, 0.24], [radius + 0.85, 0.24], [radius + 0.85, 0.48], [radius - 0.1, 0.48]]), stoneStep);
    body.castShadow = body.receiveShadow = dais.receiveShadow = true;
    // Brass beading at the foot and the head of every riser, and rings let
    // into the platform under the armillary.
    const beads = [band(1.9, 0.07, 0.03).translate(0, top, 0), band(2.35, 0.12, 0.03).translate(0, top, 0), band(radius + 0.02, 0.05, 0.06).translate(0, 0.52, 0)];
    for (const t of cast.tiers) {
      beads.push(band(t.rIn + 0.012, 0.03, 0.045).translate(0, t.y + 0.03, 0), band(t.rIn + 0.012, 0.035, 0.06).translate(0, t.y + t.riser - 0.05, 0));
    }
    const trim = new THREE.Mesh(merge(beads), brass);
    built.add(body, dais, trim);

    // ── Rings: a gear that carries the part's planet, and a row of chimes ──
    const spots = { rods: [], bells: [], wires: [], tubes: [], bass: [] };
    let struckCount = 0;
    cast.tiers.forEach((t, order) => {
      const w = t.rOut - t.rIn, heavy = t.kind === "bass";
      const k = heavy ? w / 1.2 : w / 0.8;
      const inner = t.rIn + (heavy ? 0.3 : 0.46) * w, outer = t.rOut + 0.03, mid = (inner + outer) / 2;
      const thick = heavy ? 0.2 : 0.09 + 0.03 * k;
      const colour = colourOf(t.part.colour);
      // Graduations round the rim: a long mark every thirty degrees.
      const marks = [];
      for (let m = 0; m < 72; m++) {
        const long = m % 6 === 0, length = (long ? 0.26 : 0.13) * (outer - inner);
        marks.push(box(heavy ? 0.035 : 0.02, 0.02, length, 0, thick + 0.004, outer - 0.03 - length / 2).rotateY((m / 72) * tau));
      }
      const rotor = new THREE.Mesh(merge([gearGeometry(inner, outer, Math.round((tau * outer) / (heavy ? 0.52 : 0.3)), heavy ? 0.13 : 0.075, thick, heavy ? 0.03 : 0.014), ...marks]), heavy ? gold : brass);
      rotor.position.y = t.y + 0.015;
      rotor.castShadow = rotor.receiveShadow = true;
      const channel = new THREE.Mesh(new THREE.RingGeometry(mid - (heavy ? 0.035 : 0.03) * w, mid + (heavy ? 0.035 : 0.03) * w, 160).rotateX(-Math.PI / 2), enamel(colour));
      channel.position.y = thick + 0.004;
      const size = heavy ? 0.24 : 0.12 + 0.06 * k;
      const gem = planet(size, colour);
      const lift = thick + size * 2.1;
      gem.position.set(0, lift, mid);
      const stem = new THREE.Mesh(merge([post(0.02 + 0.012 * k, lift - thick - size * 0.8, 0, thick, mid, 8),
        band(size * 1.5, size * 0.3, size * 0.1, 32).rotateX(0.42).translate(0, lift, mid),
        new THREE.ConeGeometry(size * 0.55, size * 0.5, 8, 1, true).rotateX(Math.PI).translate(0, lift - size * 0.95, mid)]), gold);
      stem.castShadow = true;
      rotor.add(channel, gem, stem);
      built.add(rotor);

      const tier = {
        t, heavy, k, rotor, channel: channel.material, gem: gem.material, colour, mid, lift: t.y + 0.015 + lift,
        line: lineOf(t.part, t.slots, t.slotOf), out: undefined, sign: order % 2 ? -1 : 1,
        angle: null, glow: new Float32Array(t.slots), pose: new Float32Array(t.slots).fill(NaN), level: 0,
        first: spots[t.kind].length, strikes: struckCount, slots: [], halo: halos.add(), halos: [],
      };
      const [scale, meet, decay] = strike[t.kind] ?? [0, 0, 1.1];
      tier.decay = decay;
      for (let s = 0; s < t.slots; s++) {
        const a = chimeAngle(t, s), low = clamp((86 - t.pitches[s]) / 52, 0, 1);
        const sin = Math.sin(a), cos = Math.cos(a);
        const spot = { tier, a, sin, cos, r: t.at, y: t.y, low };
        if (heavy) {
          spot.width = Math.min(0.62, t.gap * t.at * 0.74);
          spot.height = (t.riser * 0.74) / 1.12;
          spot.haloAt = [sin * (t.rIn + 0.1), t.y + t.riser * 0.45, cos * (t.rIn + 0.1), 0.5 + 0.5 * k];
        } else {
          const size = scale * k;
          spot.size = size;
          // Taller for lower notes, and stepping down along the row like organ pipes.
          spot.height = t.riser * (0.48 + 0.44 * (0.5 * low + 0.5 * (t.slots > 1 ? 1 - s / (t.slots - 1) : 0.5)));
          if (t.kind === "bells") {
            spot.bell = Math.min(0.12 + 0.11 * low, 0.46 * t.gap * t.at, 0.25 * w + 0.04);
            spot.r = t.rIn + spot.bell + 0.035;
            spot.raise = 0.25 * size;
          }
          const touch = (t.kind === "bells" ? spot.bell : meet) + 0.045 * size;
          spot.pivot = spot.r + touch + 0.3 * size * Math.sin(REACH);
          spot.haloAt = [sin * (spot.r + 0.04), t.y + 0.25 * size + (spot.bell ?? 0) * 0.6, cos * (spot.r + 0.04), 0.3 + 0.36 * size + 1.2 * (spot.bell ?? 0)];
          struckCount++;
        }
        tier.slots.push(spot);
        tier.halos.push(halos.add());
        spots[t.kind].push(spot);
      }
      tiers.push(tier);
    });

    const chimeMeshes = {};
    for (const [kind, list] of Object.entries(spots)) {
      if (!list.length) continue;
      const mesh = chimeMeshes[kind] = crowd(chimeGeometry[kind](), chimeMetal[kind], list.length, { spark: true, shadow: kind !== "wires" && kind !== "bass" });
      list.forEach((spot, i) => {
        const { t } = spot.tier;
        place.rotation.set(0, spot.a, 0);
        place.scale.set(1, spot.height, 1);
        place.position.set(spot.sin * spot.r, spot.y, spot.cos * spot.r);
        if (kind === "bells") {
          place.scale.setScalar(spot.bell);
          place.position.y += spot.raise;
        } else if (kind === "wires") {
          // From a peg on the tread up to the riser behind.
          const back = spot.r - t.rIn - 0.03;
          place.rotation.set(-Math.atan2(back, spot.height), spot.a, 0, "YXZ");
          place.scale.y = Math.hypot(back, spot.height);
        } else if (kind === "bass") {
          place.position.set(spot.sin * (t.rIn + 0.014), spot.y + t.riser * 0.1, spot.cos * (t.rIn + 0.014));
          place.scale.set(spot.width, spot.height, 1);
        }
        place.updateMatrix();
        mesh.setMatrixAt(i, place.matrix);
        mesh.spark.setXYZW(i, spot.tier.colour.r, spot.tier.colour.g, spot.tier.colour.b, 0);
      });
      for (const tier of tiers) if (tier.t.kind === kind) tier.mesh = mesh;
    }
    if (spots.bass.length) {
      // A brass surround for each furnace port.
      const frames = crowd(chimeGeometry.bass(), brass, spots.bass.length, { shadow: false });
      spots.bass.forEach((spot, i) => {
        const { t } = spot.tier;
        place.rotation.set(0, spot.a, 0);
        place.position.set(spot.sin * (t.rIn + 0.006), spot.y + t.riser * 0.1 - 0.03, spot.cos * (t.rIn + 0.006));
        place.scale.set(spot.width + 0.07, spot.height + 0.06, 1);
        place.updateMatrix();
        frames.setMatrixAt(i, place.matrix);
      });
    }
    hammers = struckCount ? crowd(hammerGeometry(), gold, struckCount, { moving: true }) : null;

    // A lantern pinion on a shaft either side of each ring, turned by the
    // teeth of the gear above it.
    const driven = tiers.slice(0, -1).flatMap((tier) => [-1, 1].map((side) => ({ tier, side })));
    pinions = null;
    if (driven.length) {
      pinions = crowd(merge([gearGeometry(0.05, 0.16, 9, 0.06, 0.07).translate(0, -0.05, 0), post(0.028, 1, 0, -1, 0, 6),
        new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12).translate(0, 0.05, 0)]), gold, driven.length, { moving: true });
      pinions.list = driven.map(({ tier, side }) => {
        const a = side * (2.05 + 0.13 * (tier.t.turns % 3)), r = tier.t.rOut + 0.03 + 0.075 + 0.2;
        return { tier, x: Math.sin(a) * r, z: Math.cos(a) * r, y: tier.t.y + 0.09, ratio: Math.round((tau * (tier.t.rOut + 0.03)) / 0.3) / 9 };
      });
    }

    // Blind arches round the rest of each riser, where no chime stands.
    const niches = [];
    for (const { t } of tiers) {
      const count = Math.round((tau * t.rIn) / 0.62), clear = ((t.slots + 1) * t.gap) / 2 + 0.3 / t.rIn;
      for (let n = 0; n < count; n++) {
        let a = (n / count) * tau;
        if (a > Math.PI) a -= tau;
        if (Math.abs(a) > clear) niches.push([t, a]);
      }
    }
    if (niches.length) {
      const arch = new THREE.Shape();
      arch.moveTo(-0.5, 0);
      arch.lineTo(0.5, 0);
      arch.lineTo(0.5, 0.62);
      arch.absarc(0, 0.62, 0.5, 0, Math.PI);
      arch.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-0.38, 0.1);
      hole.lineTo(-0.38, 0.62);
      hole.absarc(0, 0.62, 0.38, Math.PI, 0, true);
      hole.lineTo(0.38, 0.1);
      hole.closePath();
      arch.holes.push(hole);
      const arcade = crowd(new THREE.ExtrudeGeometry(arch, { depth: 0.025, bevelEnabled: false, curveSegments: 6 }), brass, niches.length, { shadow: false });
      niches.forEach(([t, a], i) => {
        place.rotation.set(0, a, 0);
        place.position.set(Math.sin(a) * (t.rIn + 0.004), t.y + t.riser * 0.14, Math.cos(a) * (t.rIn + 0.004));
        place.scale.set(0.44, (t.riser * 0.64) / 1.12, 1);
        place.updateMatrix();
        arcade.setMatrixAt(i, place.matrix);
      });
    }

    // ── The armillary: one ring for each pad or voice, round the heart ──
    const reach = (cast.rings.at(-1)?.radius ?? 1.45) + 0.32;
    heart.position.set(0, centre, 0);
    const cradle = new THREE.Mesh(merge([
      band(reach, 0.11, 0.07).rotateX(Math.PI / 2),
      band(reach + 0.2, 0.22, 0.045),
      lathe([[1.6, 0], [1.6, 0.14], [1.15, 0.3], [0.5, 0.5], [0.3, (centre - reach - top) * 0.6], [0.46, centre - reach - top - 0.25],
        [0.2, centre - reach - top], [0, centre - reach - top]], 32).translate(0, top - centre, 0),
      post(0.06, reach - 0.9, 0, -reach, 0),
    ]), brass);
    cradle.position.y = centre;
    cradle.castShadow = cradle.receiveShadow = true;
    built.add(cradle);
    cast.rings.forEach((ring, i) => {
      const colour = colourOf(ring.part.colour);
      const pivot = new THREE.Group();
      pivot.position.y = centre;
      pivot.rotation.order = "YXZ";
      const spinner = new THREE.Group();
      const hoop = new THREE.Mesh(band(ring.radius, 0.15, 0.045), brass);
      const inlay = new THREE.Mesh(band(ring.radius, 0.055, 0.056), enamel(colour));
      const gem = jewel(0.09, colour);
      gem.position.set(0, 0, -ring.radius);
      hoop.castShadow = true;
      spinner.add(hoop, inlay, gem);
      pivot.add(spinner);
      built.add(pivot);
      // The chord's centre leans the ring: read which of its pitches sound.
      const voicing = chimes(ring.part.notes, 24);
      rings.push({ ring, pivot, spinner, colour, inlay: inlay.material, gem: gem.material, halo: halos.add(),
        line: lineOf(ring.part, voicing.pitches.length, voicing.slotOf), out: undefined, level: 0, pitch: 0,
        lean: (i % 2 ? -1 : 1) * (0.42 + 0.2 * (i % 3)) });
    });

    // ── The pendulum ──
    pendulum.position.set(0, centre + ROD, -(cast.tiers[0]?.rIn ?? 2.7) - 2.3);
    pendulum.visible = !!cast.pendulum;
    swing = cast.pendulum ? createPendulum(onsets(cast.pendulum.notes).filter((e) => !e.reverse), timing) : null;

    // ── Drums on the floor ──
    const groups = { hammer: [], escapement: [], gong: [] };
    for (const station of cast.stations) groups[station.kind].push(station);
    for (const [kind, list] of Object.entries(groups)) {
      if (!list.length) continue;
      const shape = stationGeometry[kind];
      const frames = crowd(shape.frame(), kind === "gong" ? bronze : iron, list.length);
      const glow = crowd(shape.glow(), chimeMetal.bells, list.length, { spark: true, moving: kind === "escapement" });
      const movers = crowd(shape.mover(), gold, list.length, { moving: true });
      list.forEach((station, i) => {
        const size = 1.3;
        place.position.set(station.radius * Math.sin(station.angle), 0, station.radius * Math.cos(station.angle));
        place.rotation.set(0, station.angle * 0.62, 0);
        place.scale.setScalar(size);
        place.updateMatrix();
        const base = place.matrix.clone();
        frames.setMatrixAt(i, base);
        if (kind !== "escapement") glow.setMatrixAt(i, base);
        const colour = colourOf(station.part.colour);
        glow.spark.setXYZW(i, colour.r, colour.g, colour.b, 0);
        stations.push({ kind, shape, i, base, glow, movers, colour, line: lineOf(station.part), halo: halos.add(), turn: null, rock: 0, pose: NaN, out: undefined,
          haloAt: new THREE.Vector3(...shape.halo).applyMatrix4(base), size });
      });
    }
    bassLight.position.set(0, 1.4, radius + 1.2);
    // Lay everything out before the first frame of a paused song.
    update({ step: 0, dt: 1, calm: false, playing: false, direct: timing.direct(0), turnAt: timing.direct.turn, pulse: 0, time: 0 });
  }

  function update(state) {
    if (!machine) return;
    const { step, dt, calm, playing, direct, turnAt } = state;
    live = damp(live, playing ? 1 : 0.3, 5, dt);
    const move = calm ? 0 : 1;
    const { align, open, aligned } = direct;
    const coming = smoothstep(align, 0.5, 1);
    // A ring turns to where the clock stands when its part last played, so it
    // ticks round with its own rhythm and spins to catch up after a rest.
    const turnOf = (last) => {
      if (calm) return direct.turn;
      const then = turnAt(Math.max(last === -Infinity ? 0 : last, aligned));
      return then + (direct.turn - then) * coming;
    };
    const ease = (now, target, rate) => (now === null || Math.abs(target - now) > 9 ? target : now + (target - now) * (1 - Math.exp(-dt * rate)));
    let hammerMoved = false, lowest = 0;

    for (const tier of tiers) {
      const { t, heavy, colour } = tier;
      const r = tier.out = tier.line.read(step, tier.out);
      tier.angle = ease(tier.angle, tier.sign * tau * t.turns * turnOf(r.last), calm ? 3 : 15);
      tier.rotor.rotation.y = tier.angle;
      let loudest = 0;
      for (let s = 0; s < t.slots; s++) {
        const spot = tier.slots[s];
        let glow = ring(r.since[s], r.struck[s], r.held[s], tier.decay);
        if (heavy) {
          // A furnace takes a moment to catch and longer to die down.
          const fed = Math.max(r.held[s], 0.8 * r.struck[s] * Math.exp(-r.since[s] / 0.5));
          glow = tier.glow[s] = damp(tier.glow[s], fed, fed > tier.glow[s] ? 14 : 3.2, dt);
        }
        glow *= live;
        loudest = Math.max(loudest, glow);
        tier.mesh.spark.setW(tier.first + s, glow * (heavy ? 2.6 : SHINE));
        const [x, y, z, size] = spot.haloAt;
        tier.halos[s](x, y, z, colour, glow * (heavy ? 0.5 : 0.9), size * (0.7 + 0.5 * glow));
        if (heavy) continue;
        const pose = move * hammer(r.since[s], r.until[s]);
        if (pose !== tier.pose[s]) {
          tier.pose[s] = pose;
          const angle = pose >= 0 ? 0.2 - (0.2 + REACH) * pose : 0.2 - 0.5 * pose;
          place.position.set(spot.sin * spot.pivot, spot.y + 0.012, spot.cos * spot.pivot);
          place.rotation.set(angle, spot.a, 0, "YXZ");
          place.scale.setScalar(spot.size);
          place.updateMatrix();
          hammers.setMatrixAt(tier.strikes + s, place.matrix);
          hammerMoved = true;
        }
      }
      tier.mesh.spark.needsUpdate = true;
      tier.level = damp(tier.level, loudest, loudest > tier.level ? 18 : heavy ? 2.5 : 5, dt);
      if (heavy) lowest = Math.max(lowest, tier.level);
      tier.channel.emissiveIntensity = 0.1 + (heavy ? 3.4 : 2.2) * tier.level + 0.8 * align;
      tier.gem.emissiveIntensity = 0.45 + 1.6 * tier.level + 2.4 * align;
      const a = tier.angle;
      tier.halo(Math.sin(a) * tier.mid, tier.lift, Math.cos(a) * tier.mid, colour, 0.22 + 0.5 * tier.level + 0.9 * align, 0.55 + 0.5 * tier.k + 0.5 * align);
    }
    if (hammerMoved) hammers.instanceMatrix.needsUpdate = true;
    if (pinions) {
      pinions.list.forEach((p, i) => {
        place.position.set(p.x, p.y, p.z);
        place.rotation.set(0, -p.tier.angle * p.ratio, 0);
        place.scale.set(1, 1, 1);
        place.updateMatrix();
        pinions.setMatrixAt(i, place.matrix);
      });
      pinions.instanceMatrix.needsUpdate = true;
    }
    bassLevel = damp(bassLevel, lowest, lowest > bassLevel ? 10 : 2.5, dt);
    bassLight.intensity = 55 * bassLevel;

    for (const g of rings) {
      const r = g.out = g.line.read(step, g.out);
      let sounding = 0, weight = 0, middle = 0;
      for (let i = 0; i < g.line.slots; i++) {
        const voice = Math.max(r.held[i], r.struck[i] * Math.exp(-r.since[i] / 0.9));
        sounding = Math.max(sounding, voice);
        weight += voice;
        middle += voice * i;
      }
      g.level = damp(g.level, sounding * live, sounding * live > g.level ? 3.2 : 1.4, dt);
      // The ring leans with the chord, turns about the heart with the clock,
      // and comes upright and square to the front for the alignment.
      const pitch = weight && g.line.slots > 1 ? (2 * middle) / weight / (g.line.slots - 1) - 1 : 0;
      g.pitch = damp(g.pitch, calm ? 0 : pitch, 1.6, dt);
      const tilt = g.lean + 0.34 * g.pitch;
      g.pivot.rotation.x = tilt + (Math.PI / 2 - tilt) * align;
      g.pivot.rotation.y = tau * g.ring.turns * 0.25 * direct.turn;
      g.spinner.rotation.y = tau * g.ring.turns * 0.5 * direct.turn;
      g.inlay.emissiveIntensity = 0.25 + 3 * g.level + 0.8 * align;
      g.gem.emissiveIntensity = 0.8 + 2.5 * g.level + 2 * align;
      g.pivot.updateMatrixWorld();
      place.position.set(0, 0, -g.ring.radius).applyMatrix4(g.spinner.matrixWorld);
      g.halo(place.position.x, place.position.y, place.position.z, g.colour, 0.25 + 0.7 * g.level + 0.6 * align, 0.6);
    }

    for (const s of stations) {
      const r = s.line.read(step, s.out);
      s.out = r;
      const { shape, kind } = s;
      const glow = ring(r.since[0], r.struck[0], r.held[0] * 2, shape.decay) * live;
      s.glow.spark.setW(s.i, glow * (kind === "escapement" ? 0.45 : 0.8));
      s.glow.spark.needsUpdate = true;
      s.halo(s.haloAt.x, s.haloAt.y, s.haloAt.z, s.colour, glow * 0.75, s.size * (1.1 + 0.6 * glow));
      let pose;
      if (kind === "escapement") {
        // One tooth for every tick, the anchor rocking from pallet to pallet.
        // Any tooth looks like the next, so a seek only settles the last one.
        const tooth = tau / 15, target = r.count * tooth;
        if (s.turn === null || calm || Math.abs(target - s.turn) > 2.5 * tooth) s.turn = target;
        s.turn += (target - s.turn) * (1 - Math.exp(-dt * 34));
        s.rock = damp(s.rock, move * (r.count % 2 ? 0.17 : -0.17), 30, dt);
        pose = s.turn + s.rock;
        place.position.set(0, 1.5, 0);
        place.rotation.set(0, 0, -s.turn);
        place.scale.setScalar(1);
        place.updateMatrix();
        seat.multiplyMatrices(s.base, place.matrix);
        s.glow.setMatrixAt(s.i, seat);
        s.glow.instanceMatrix.needsUpdate = true;
        place.rotation.set(0, 0, s.rock);
      } else {
        pose = move * hammer(r.since[0], r.until[0]);
        place.rotation.set(pose >= 0 ? shape.rest * (1 - pose) : shape.rest * (1 - 0.8 * pose), 0, 0);
      }
      if (pose === s.pose) continue;
      s.pose = pose;
      place.position.set(...shape.pivot);
      place.scale.setScalar(1);
      place.updateMatrix();
      seat.multiplyMatrices(s.base, place.matrix);
      s.movers.setMatrixAt(s.i, seat);
      s.movers.instanceMatrix.needsUpdate = true;
    }

    // The pendulum and the heart.
    if (swing) {
      const { x, since, velocity } = swing(step);
      kick = (playing ? velocity * Math.exp(-since / 0.22) : 0);
      pendulum.rotation.z = Math.asin(clamp((calm ? 0.25 * x : x) * SWING / ROD, -1, 1));
      eye.material.emissiveIntensity = 0.5 + 6 * kick;
      eyeHalo(Math.sin(pendulum.rotation.z) * ROD, pendulum.position.y - Math.cos(pendulum.rotation.z) * ROD, pendulum.position.z + 0.3,
        eye.material.emissive, 0.2 + 1.1 * kick, 1.6 + 1.2 * kick);
    } else eyeHalo(0, -50, 0, white, 0, 0);
    const beat = Math.max(kick, state.pulse * 0.6) * live;
    for (const { hinge, axis } of petals) hinge.quaternion.setFromAxisAngle(axis, open * 1.85);
    star.material.uniforms.fire.value = 1.4 + 0.6 * beat + 0.25 * Math.sin(state.time * 1.7) + open * (0.5 + 0.4 * beat);
    star.material.uniforms.open.value = open;
    star.scale.setScalar(1 + 0.05 * beat + 0.12 * open);
    lamp.intensity = 3 + 5 * beat + open * (11 + 4 * beat);
    heartHalo(0, machine.centre, 0, starLight.setRGB(1, 0.66, 0.34), 0.2 + 0.14 * beat + 0.12 * open, 2.2 + 1.6 * open);
    flare(0, machine.centre, 0, starLight.setRGB(1, 0.8, 0.56), 0.035 * open, 9 * open);
    halos.flush();
    return { kick, bass: bassLevel, open };
  }

  return {
    build,
    update,
    dispose() {
      clear();
      for (const material of kept) material.dispose();
    },
  };
}
