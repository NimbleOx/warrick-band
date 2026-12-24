// The drummer and the kit.
//
// Every drum hit in the song is somebody's: a kick is the right foot's, the
// hi-hat's pedal the left's, and the hands share the rest between them the
// way a drummer would (see shareHands). The kit answers back: heads flash,
// cymbals swing, the hi-hat opens, the beater strikes.
import * as THREE from "three";
import { CHROME, CREAM, V, clamp, cylinder, ease, gloss, group, lathe, lerp, lit, matte, mesh, metal, painted, rod, sphere, torus, box } from "../parts.js";
import { Line, shareHands, strike } from "../score.js";
import { Striker, flash, groove, lookAt, makePlayer, stand, stick, stool, sway, wobble } from "./common.js";

const SEAT = 0.53;
const SHELL = 0xb9642a; // the kit's colour: the site's orange, as a lacquer

// The band's name on the front of the kick, like any band's
const logo = (eclipse) =>
  painted(512, (ctx, size) => {
    ctx.fillStyle = eclipse ? "#1b1b20" : "#ece6d8";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = eclipse ? "rgba(190,160,120,0.55)" : "rgba(20, 20, 26, 0.5)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.41, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `750 ${size * 0.125}px ui-sans-serif, system-ui, -apple-system, sans-serif`;
    ctx.textBaseline = "middle";
    const first = ctx.measureText("warrick").width;
    const second = ctx.measureText(".band").width;
    const left = (size - first - second) / 2;
    ctx.fillStyle = eclipse ? "#ece6d8" : "#17181d";
    ctx.fillText("warrick", left, size / 2);
    ctx.fillStyle = "#d8802f";
    ctx.fillText(".band", left + first, size / 2);
  });

// A drum: a shell with a head top and bottom and a hoop round each, its top
// head at the origin, facing +y.
function drum(radius, depth, { shell = gloss(SHELL, 0.25), snare = false } = {}) {
  const head = lit(CREAM, { base: 0xb8b2a6, roughness: 0.8, strength: 0.9 });
  const hoop = metal(CHROME, 0.25);
  const made = group();
  made.add(mesh(cylinder(radius, radius, depth, 32, true), snare ? metal(CHROME, 0.22) : shell, { at: [0, -depth / 2, 0] }));
  made.add(mesh(cylinder(radius * 0.985, radius * 0.985, 0.006, 32), head, { at: [0, -0.003, 0] }));
  made.add(mesh(cylinder(radius * 0.985, radius * 0.985, 0.006, 32), matte(0xd8d2c4), { at: [0, -depth + 0.003, 0] }));
  for (const y of [0.002, -depth - 0.002]) made.add(mesh(torus(radius + 0.004, 0.009), hoop, { at: [0, y, 0], turn: [Math.PI / 2, 0, 0] }));
  // Lugs round the shell
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    made.add(mesh(box(0.018, Math.min(0.07, depth * 0.5), 0.014, 0.004), hoop, { at: [Math.cos(a) * (radius + 0.006), -depth / 2, Math.sin(a) * (radius + 0.006)], turn: [0, -a, 0] }));
  }
  return { drum: made, head };
}

// A cymbal: turned like the real thing, with a bell in the middle. It hangs
// from the origin and can swing.
function cymbal(radius, { color = 0xc9a24c } = {}) {
  const bronze = lit(0xffd9a0, { base: color, metalness: 1, roughness: 0.5, strength: 0.45 });
  const profile = [[0.006, 0.03], [radius * 0.1, 0.03], [radius * 0.2, 0.018], [radius * 0.6, 0.006], [radius, -0.012], [radius - 0.002, -0.0145], [radius * 0.6, 0.0035], [radius * 0.2, 0.0155], [0.006, 0.0275]];
  const disc = mesh(lathe(profile, 40), bronze, { at: [0, -0.02, 0] });
  const made = group([disc]);
  return { cymbal: made, bronze };
}

const up = (x, y, z) => V(x, y, z).normalize();

/**
 * `part.hits` are the kit's hits: { start, velocity, target }, the target one of
 * kick, snare, rim, hat, hatOpen, hatPedal, tom, tomLow, ride, bell, crash.
 */
export function createDrummer(part, index, ctx) {
  const { fig, root, p, look } = makePlayer(ctx, { seat: SEAT, look: { headphones: ctx.random() < 0.4, sleeves: "short" } });
  const kit = group([], { name: "kit" });
  // The drummer sits back from the middle of their patch of stage, the kit in front
  root.add(group([fig.group, kit, stool(SEAT, { wide: 0.18 })], { at: [0, 0, -0.55] }));

  // A rug, as under every kit
  kit.add(mesh(box(2.25, 0.016, 2.0, 0.008), matte(ctx.eclipse ? 0x131313 : 0x3b1e27, 0.95), { at: [0, 0.008, 0.6], shadow: false }));
  kit.add(mesh(box(2.05, 0.017, 1.8, 0.008), matte(ctx.eclipse ? 0x271c1b : 0x4d2730, 0.95), { at: [0, 0.009, 0.6], shadow: false }));

  // ── The drums ──
  const chrome = metal(CHROME, 0.28);
  const pieces = {};
  const place = (name, made, at, tilt) => {
    made.position.set(...at);
    made.rotation.set(...tilt);
    kit.add(made);
    // Which way is up off the head, for the hand that hits it
    return V(0, 1, 0).applyEuler(made.rotation);
  };

  const hardware = ctx.eclipse?.drums;
  const makeDrum = hardware?.drum ?? drum;
  const makeCymbal = hardware?.cymbal ?? cymbal;
  const mount = hardware?.stand ?? stand;
  const snare = makeDrum(0.178, 0.14, { snare: true });
  const snareUp = place("snare", snare.drum, [0.04, 0.7, 0.5], [-0.1, 0, 0.04]);
  kit.add(mount([0.04, 0.55, 0.51], { legs: 0.2 }));
  pieces.snare = { at: V(0.04, 0.705, 0.46), normal: snareUp, glow: snare.head };
  pieces.rim = { at: V(0.14, 0.712, 0.38), normal: snareUp, glow: snare.head, soft: true };

  const tom = makeDrum(0.152, 0.2);
  const tomUp = place("tom", tom.drum, [0.15, 0.95, 0.86], [-0.5, 0, 0.1]);
  kit.add(hardware?.tomMount() ?? rod([0.08, 0.6, 1.0], [0.15, 0.82, 0.94], 0.012, chrome));
  pieces.tom = { at: V(0.15, 0.955, 0.82), normal: tomUp, glow: tom.head };

  const floor = makeDrum(0.2, 0.37);
  const floorAt = [-0.6, 0.67, 0.36];
  const floorUp = place("tomLow", floor.drum, floorAt, [-0.06, 0, -0.08]);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    kit.add(rod([floorAt[0] + Math.cos(a) * 0.215, 0.5, floorAt[2] + Math.sin(a) * 0.215], [floorAt[0] + Math.cos(a) * 0.27, 0.01, floorAt[2] + Math.sin(a) * 0.27], 0.008, chrome));
  }
  pieces.tomLow = { at: V(floorAt[0] + 0.04, 0.675, floorAt[2] - 0.03), normal: floorUp, glow: floor.head };

  // The kick lies on its side, its front head (the one with the name on) to the audience
  const kickRadius = 0.285;
  const kick = group([], { at: [-0.1, kickRadius + 0.012, 1.14] });
  const batter = lit(CREAM, { base: 0xb8b2a6, roughness: 0.8, strength: 0.8 });
  const front = new THREE.MeshStandardMaterial({ map: logo(ctx.eclipse), roughness: 0.7 });
  if (hardware) kick.add(hardware.kickShell(kickRadius));
  else {
    kick.add(mesh(cylinder(kickRadius, kickRadius, 0.4, 40, true), gloss(SHELL, 0.25), { turn: [Math.PI / 2, 0, 0] }));
    for (const z of [-0.2, 0.2]) kick.add(mesh(torus(kickRadius + 0.006, 0.014), gloss(0x2a1a12, 0.3), { at: [0, 0, z] }));
  }
  kick.add(mesh(cylinder(kickRadius * 0.985, kickRadius * 0.985, 0.006, 40), batter, { at: [0, 0, -0.2], turn: [Math.PI / 2, 0, 0] }));
  kick.add(mesh(new THREE.CircleGeometry(kickRadius * 0.985, 48), front, { at: [0, 0, 0.201] }));
  for (const side of [-1, 1]) kick.add(rod([side * 0.2, -0.16, 0.12], [side * 0.36, -kickRadius, 0.24], 0.009, chrome));
  kit.add(kick);
  // The pedal: a board under the foot and a beater that swings at the head
  const pedal = group([], { at: [-0.1, 0, 0.8] });
  pedal.add(mesh(box(0.11, 0.012, 0.32, 0.004), chrome, { at: [0, 0.008, -0.04] }));
  const board = group([mesh(box(0.085, 0.012, 0.28, 0.004), metal(0x8e929b, 0.4), { at: [0, 0, -0.14] })], { at: [0, 0.03, 0.1] });
  const beater = group([rod([0, 0, 0], [0, 0.2, 0], 0.005, chrome), mesh(sphere(0.028, 12), matte(0xe9e2d2, 0.95), { at: [0, 0.2, 0] })], { at: [0, 0.06, 0.1] });
  pedal.add(board, beater, rod([-0.05, 0.01, 0.1], [-0.05, 0.09, 0.1], 0.006, chrome), rod([0.05, 0.01, 0.1], [0.05, 0.09, 0.1], 0.006, chrome));
  kit.add(pedal);

  // ── The cymbals ──
  const hang = (radius, at, lean, options) => {
    const made = makeCymbal(radius, options);
    const pivot = group([made.cymbal], { at });
    pivot.rotation.set(...lean);
    kit.add(pivot);
    return { ...made, pivot, lean, up: V(0, 1, 0).applyEuler(pivot.rotation) };
  };
  const hatAt = [0.6, 0.94, 0.48];
  const hatTop = hang(0.178, hatAt, [-0.04, 0, 0]);
  const hatBottom = makeCymbal(0.178);
  hatBottom.cymbal.position.set(hatAt[0], hatAt[1] - 0.012, hatAt[2]);
  hatBottom.cymbal.rotation.x = Math.PI;
  kit.add(hatBottom.cymbal, mount([hatAt[0], hatAt[1] + 0.12, hatAt[2]], { legs: 0.22 }));
  const hatPedal = group([mesh(box(0.08, 0.012, 0.26, 0.004), metal(0x8e929b, 0.4), { at: [0, 0, -0.13] })], { at: [hatAt[0], 0.03, hatAt[2] + 0.02] });
  kit.add(hatPedal);
  pieces.hat = { at: V(hatAt[0] - 0.09, hatAt[1] + 0.004, hatAt[2] - 0.08), normal: hatTop.up, glow: hatTop.bronze, swing: hatTop, size: 0.05 };
  pieces.hatOpen = { ...pieces.hat };

  const ride = hang(0.262, [-0.66, 1.06, 0.84], [-0.26, 0, -0.16]);
  kit.add(mount([-0.66, 1.04, 0.84], { legs: 0.28 }));
  pieces.ride = { at: V(-0.58, 1.055, 0.68), normal: ride.up, glow: ride.bronze, swing: ride, size: 0.05 };
  pieces.bell = { at: V(-0.65, 1.095, 0.81), normal: ride.up, glow: ride.bronze, swing: ride, size: 0.03 };

  const crash = hang(0.225, [0.5, 1.29, 0.98], [-0.24, 0, 0.14]);
  kit.add(mount([0.5, 1.27, 0.98], { legs: 0.28 }));
  pieces.crash = { at: V(0.45, 1.282, 0.81), normal: crash.up, glow: crash.bronze, swing: crash, size: 0.26 };
  const crash2 = hang(0.2, [-0.32, 1.36, 1.16], [-0.3, 0, -0.1]);
  kit.add(mount([-0.32, 1.34, 1.16], { legs: 0.28, boom: 0.16 }));

  // ── Who plays what ──
  const hits = part.hits.map((hit) => ({ t: hit.start, v: hit.soft ? hit.velocity * 0.45 : hit.velocity, name: hit.target, target: pieces[hit.target] }));
  // Two tracks' versions of one hit (a kick's click and its body) are one hit
  const seen = new Map();
  const single = hits.filter((hit) => {
    const key = hit.name === "hatOpen" ? "hat" : hit.name;
    const before = seen.get(key);
    if (before && hit.t - before.t < 0.1) {
      before.v = Math.max(before.v, hit.v);
      return false;
    }
    seen.set(key, hit);
    return true;
  });
  const kicks = new Line(single.filter((hit) => hit.name === "kick"));
  const chicks = new Line(single.filter((hit) => hit.name === "hatPedal"));
  const handHits = single.filter((hit) => hit.target);
  // The hi-hat's the left hand's, the ride and the floor tom the right's:
  // nobody has to cross their arms
  const awkward = {
    hat: [0, 1.6], hatOpen: [0, 1.6], snare: [0.5, 0], rim: [0.6, 0], tom: [0.3, 0.2], tomLow: [1.8, 0], ride: [2.4, 0], bell: [2.4, 0], crash: [0, 1.0],
  };
  const names = new Map(Object.entries(pieces).map(([name, piece]) => [piece, name]));
  const [left, right] = shareHands(handHits, (hand, target) => awkward[names.get(target)]?.[hand] ?? 0.5, ctx.sps);

  // Sticks
  const sticks = { L: stick(0.41, { grip: 0.13 }), R: stick(0.41, { grip: 0.13 }) };
  fig.hands.L.add(sticks.L);
  fig.hands.R.add(sticks.R);
  const reach = sticks.L.userData.reach;
  // A forearm and its stick make one line from the elbow to the drum, so each
  // hand comes at a drum from where its elbow hangs
  const elbowHigh = SEAT + 0.3 * look.height;
  const strikers = [
    new Striker({ hand: "L", events: left, reach, from: V(0.31, elbowHigh, 0), rest: { at: V(0.25, 0.8, 0.22), dir: up(-0.3, -0.12, 1) } }),
    new Striker({ hand: "R", events: right, reach, from: V(-0.31, elbowHigh, 0), rest: { at: V(-0.25, 0.8, 0.22), dir: up(0.36, -0.12, 1) } }),
  ];

  // What each piece of the kit has been hit with lately, for its flash and swing
  const struck = {};
  for (const name of ["snare", "tom", "tomLow", "kick", "hat", "ride", "crash"]) struck[name] = new Line();
  const family = { rim: "snare", hatOpen: "hat", bell: "ride" };
  for (const hit of single) struck[family[hit.name] ?? hit.name]?.events.push(hit);
  // When the hi-hat's open: from just before an open hit to the next closed one
  const opens = [];
  const hats = single.filter((hit) => hit.name === "hat" || hit.name === "hatOpen" || hit.name === "hatPedal");
  hats.forEach((hit, i) => {
    if (hit.name !== "hatOpen") return;
    const shut = hats.slice(i + 1).find((other) => other.name !== "hatOpen");
    opens.push({ t: hit.t - 0.07 / ctx.sps, end: Math.min(shut ? shut.t : Infinity, hit.t + 0.7 / ctx.sps) });
  });
  const open = new Line(opens);

  const near = {};
  const motion = {};
  const eyes = V(0, 0.8, 0.6);
  const seed = ctx.random();
  const feel = groove(seed, "drums");
  let openNow = 0;

  function update(f) {
    fig.neutral(p, SEAT);
    const g = feel.at(f);
    for (const striker of strikers) striker.play(f, p);
    const [lh, rh] = strikers;

    // The body follows the hands: it turns towards where they're playing
    const busy = (1 - lh.slack) + (1 - rh.slack);
    const middle = busy > 0.01 ? (lh.tip.x * (1 - lh.slack) + rh.tip.x * (1 - rh.slack)) / busy : 0;
    p.twist = clamp(middle * 0.55, -0.32, 0.32) * f.live;
    p.lean = 0.13 + 0.03 * f.live + g.nod * 0.35;
    p.sway = sway(f, seed, 0.5) * 0.02 + g.sway;
    p.hips.y -= g.bounce;
    for (const striker of strikers) striker.play(f, p); // again, now the shoulders have moved
    eyes.lerp(V((lh.tip.x + rh.tip.x) / 2, 0.75, 0.75), 0.2);
    lookAt(p, fig, eyes, { nod: g.nod });
    p.head.roll += g.sway * 0.5;
    p.L.elbow = V(0.9, -0.55, -0.35);
    p.R.elbow = V(-0.9, -0.55, -0.35);

    // The right foot plays the kick: heel up, and down with the beater
    const k = kicks.around(f.pos, f.sps, near);
    const stroke = strike(k.since, k.until, motion, { rest: 0.3, peak: 1 });
    const raised = stroke.lift * f.live;
    p.footR.at.set(-0.1, 0.105 + raised * 0.035, 0.68);
    p.footR.tip = 0.1 + raised * 0.3;
    p.footR.yaw = 0;
    board.rotation.x = 0.2 + raised * 0.22;
    beater.rotation.x = 0.55 + raised * 0.75;
    batter.glow = flash(k.since, k.prev?.v, 0.12);
    kick.scale.setScalar(1 + flash(k.since, k.prev?.v, 0.06) * 0.012);

    // The left foot holds the hi-hat shut, and lets it open
    const o = open.around(f.pos, f.sps, near);
    const wanted = o.prev && f.pos < o.prev.end ? 1 : 0;
    openNow = ease(openNow, wanted * f.live, f.dt, 0.05);
    const c = chicks.around(f.pos, f.sps, near);
    const stomp = strike(c.since, c.until, motion, { rest: 0, peak: 0.8 }).lift * f.live;
    const footUp = Math.max(openNow, stomp);
    p.footL.at.set(hatAt[0] - 0.04, 0.105 + footUp * 0.02, hatAt[2] - 0.14);
    p.footL.tip = 0.08 + footUp * 0.22;
    p.footL.yaw = 0.1;
    hatPedal.rotation.x = 0.16 + footUp * 0.16;
    fig.pose(p, f.dt);

    // The kit answers
    for (const [name, piece] of [["snare", pieces.snare], ["tom", pieces.tom], ["tomLow", pieces.tomLow]]) {
      const s = struck[name].around(f.pos, f.sps, near);
      piece.glow.glow = flash(s.since, s.prev?.v, 0.11);
    }
    for (const [name, piece, size, rate, fade] of [["hat", hatTop, 0.07, 3.4, 0.3], ["ride", ride, 0.07, 2.2, 0.9], ["crash", crash, 0.3, 1.9, 1.1]]) {
      const s = struck[name].around(f.pos, f.sps, near);
      const swing = wobble(s.since, s.prev?.v ?? 0, size, rate, fade);
      piece.pivot.rotation.set(piece.lean[0] + swing, piece.lean[1], piece.lean[2] + swing * 0.6);
      piece.bronze.glow = flash(s.since, s.prev?.v, 0.25);
    }
    crash2.pivot.rotation.x = crash2.lean[0] + wobble(struck.crash.around(f.pos, f.sps, near).since, 0.2, 0.2, 1.7, 1.2);
    hatTop.pivot.position.y = hatAt[1] + openNow * 0.028;
  }

  return { root, update, seat: SEAT, footprint: 2.3 };
}
