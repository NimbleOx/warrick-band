// Percussionists: one at the congas, bongos, blocks and bells (who also
// claps), one with a shaker or a tambourine, and the orchestra's, among the
// timpani, a bass drum, a gong and a cymbal.
//
// Only what the song uses is put on stage.
import { ACCENT, BLACK, BLUE, CHROME, V, box, clamp, cylinder, gloss, group, lathe, lit, mesh, metal, rod, sphere, torus } from "../parts.js";
import { Line, loudness, shareHands, strike } from "../score.js";
import { Striker, flash, groove, lookAt, makePlayer, stand, stick, sway, wobble } from "./common.js";

const UPWARDS = V(0, 1, 0);
const head = (color = BLUE) => lit(color, { base: 0xb8b2a6, roughness: 0.7, strength: 0.7 });

// Keeps track of when each thing was last hit, to light it up
function hitLines(hits) {
  const by = new Map();
  for (const hit of hits) {
    if (!by.has(hit.target)) by.set(hit.target, []);
    by.get(hit.target).push({ t: hit.start, v: hit.velocity });
  }
  const lines = new Map([...by].map(([name, events]) => [name, { line: new Line(events), near: {} }]));
  /** Seconds since `name` was hit, and how hard: writes { since, v } into `out`. */
  return (name, f, out) => {
    const kept = lines.get(name);
    out.since = Infinity;
    out.v = 0;
    if (!kept) return out;
    const a = kept.line.around(f.pos, f.sps, kept.near);
    if (a.prev) {
      out.since = a.since;
      out.v = a.prev.v;
    }
    return out;
  };
}

// ── Hand drums, blocks and bells ────────────────────────────

function congaDrum(high, wide, color) {
  const made = group();
  const r = wide / 2;
  const skin = head();
  made.add(mesh(lathe([[r * 0.62, 0], [r * 0.8, high * 0.2], [r * 1.08, high * 0.62], [r * 1.02, high * 0.9], [r, high - 0.01]], 24), gloss(color, 0.3)));
  made.add(mesh(cylinder(r * 0.98, r * 0.98, 0.012, 24), skin, { at: [0, high - 0.004, 0] }));
  made.add(mesh(torus(r, 0.008), metal(CHROME, 0.4), { at: [0, high - 0.012, 0], turn: [Math.PI / 2, 0, 0] }));
  for (const y of [0.25, 0.7]) made.add(mesh(torus(r * (y < 0.5 ? 0.86 : 1.07), 0.004), metal(CHROME, 0.4), { at: [0, high * y, 0], turn: [Math.PI / 2, 0, 0] }));
  return { made, skin };
}

function createHandDrummer(part, hits, ctx) {
  const { fig, root, p } = makePlayer(ctx);
  const used = new Set(hits.map((hit) => hit.target));
  const has = (...names) => names.some((name) => used.has(name));
  const congas = has("conga", "congaLow", "congaHigh");
  // What can be hit: where, and what lights up
  const things = {};
  const add = (name, at, skin, normal = UPWARDS) => (things[name] = { at: V(...at), normal, skin });
  if (congas) {
    for (const [name, x, z, high, wide, color] of [["conga", 0, 0.44, 0.8, 0.29, 0x8a3a22], ["congaLow", -0.33, 0.38, 0.78, 0.32, 0x7a2e1c], ["congaHigh", 0.32, 0.38, 0.82, 0.26, 0x9a4526]]) {
      if (!used.has(name) && name !== "conga") continue;
      const drum = congaDrum(high, wide, color);
      drum.made.position.set(x, 0, z);
      root.add(drum.made);
      add(name, [x, high + 0.004, z - wide * 0.2], drum.skin);
    }
  }
  if (has("bongoHigh", "bongoLow")) {
    const x = congas ? 0.62 : 0;
    const z = congas ? 0.2 : 0.42;
    const y = congas ? 1.0 : 0.95;
    for (const [name, dx, wide] of [["bongoHigh", 0.11, 0.18], ["bongoLow", -0.12, 0.22]]) {
      const skin = head();
      root.add(mesh(cylinder(wide / 2, wide * 0.44, 0.17, 20), gloss(0xb9642a, 0.3), { at: [x + dx, y - 0.085, z] }), mesh(cylinder(wide * 0.49, wide * 0.49, 0.01, 20), skin, { at: [x + dx, y, z] }));
      add(name, [x + dx, y + 0.006, z - 0.02], skin);
    }
    root.add(mesh(box(0.08, 0.04, 0.05, 0.01), gloss(BLACK, 0.5), { at: [x, y - 0.09, z] }), stand([x, y - 0.1, z + 0.04]));
  }
  if (has("block", "bell")) {
    const x = congas || has("bongoHigh", "bongoLow") ? -0.52 : -0.2;
    root.add(stand([x, 1.0, 0.3]), rod([x - 0.14, 1.0, 0.3], [x + 0.14, 1.0, 0.3], 0.009, metal(CHROME, 0.4)));
    if (used.has("block")) {
      const wood = lit(ACCENT, { base: 0x9a5a2a, roughness: 0.5, strength: 0.9 });
      root.add(mesh(box(0.17, 0.05, 0.07, 0.008), wood, { at: [x + 0.1, 1.04, 0.3] }));
      add("block", [x + 0.1, 1.066, 0.3], wood);
    }
    if (used.has("bell")) {
      const steel = lit(ACCENT, { base: 0x55585f, metalness: 1, roughness: 0.4, strength: 0.9 });
      root.add(mesh(cylinder(0.035, 0.055, 0.16, 4), steel, { at: [x - 0.1, 1.05, 0.34], turn: [1.2, Math.PI / 4, 0], scale: [1, 1, 0.6] }));
      add("bell", [x - 0.1, 1.085, 0.33], steel);
    }
  }
  // Clapping: each hand has the other for a target
  const palms = [{ at: V(0.012, 1.24, 0.27), normal: V(1, 0.15, -0.2).normalize() }, { at: V(-0.012, 1.24, 0.27), normal: V(-1, 0.15, -0.2).normalize() }];
  const spot = (hand, name) => (name === "clap" ? palms[hand] : (things[name] ?? things.conga ?? Object.values(things)[0] ?? palms[hand]));
  const [left, right] = shareHands(
    hits.map((hit) => ({ t: hit.start, v: hit.velocity, target: hit.target })),
    (hand, name) => 0.5 * clamp(((hand === 0 ? -1 : 1) * spot(hand, name).at.x) / 0.4 + 0.3),
    ctx.sps, { quick: 0.11, both: (name) => name === "clap" },
  );
  const strikers = [left, right].map((events, i) => {
    const side = i === 0 ? 1 : -1;
    return new Striker({
      hand: i === 0 ? "L" : "R", events: events.map((hit) => ({ ...hit, target: spot(i, hit.target) })), reach: 0.15,
      from: V(side * 0.3, 1.45, -0.1), rest: { at: V(side * 0.22, congas ? 0.98 : 1.02, 0.24), dir: V(-side * 0.3, -0.25, 1).normalize() },
      swing: 0.75, raise: 0.12, drop: 0.12, peak: 0.8, restLift: 0.18,
    });
  });
  const lastHit = hitLines(hits);
  const loud = new Line(hits.map((hit) => ({ t: hit.start, d: 0, v: hit.velocity })));
  const seed = ctx.random();
  const feel = groove(seed, "percussion");
  const eyes = V();
  const hit = {};

  function update(f) {
    fig.neutral(p, 0);
    const [L, R] = strikers.map((striker) => striker.play(f, p));
    p.L.grip = p.R.grip = 0.12;
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;
    const busy = 2 - L.slack - R.slack;
    const middle = busy > 0.01 ? (L.tip.x * (1 - L.slack) + R.tip.x * (1 - R.slack)) / busy : 0;
    p.twist = clamp(middle * 0.9, -0.6, 0.6) * Math.min(1, busy);
    p.lean = (congas ? 0.12 : 0.04) + level * 0.05;
    p.hips.y -= 0.02 + g.bounce;
    p.hips.x += g.shift;
    p.sway = sway(f, seed, 0.6) * 0.025 + g.sway;
    eyes.set(middle, 0.9, 0.5);
    lookAt(p, fig, eyes, { nod: g.nod, weight: congas ? 0.5 : 0.2 });
    p.head.roll += g.sway * 0.5;
    fig.pose(p, f.dt);
    for (const [name, thing] of Object.entries(things)) {
      lastHit(name, f, hit);
      thing.skin.glow = flash(hit.since, hit.v, 0.16) * f.live;
    }
  }
  return { root, update };
}

// ── Shakers and tambourines ─────────────────────────────────

function createShaker(part, hits, ctx) {
  const { fig, root, p } = makePlayer(ctx);
  const tambourine = hits.filter((hit) => /tambourine|sleigh/i.test(hit.from?.name ?? "")).length > hits.length / 2;
  const glowing = lit(ACCENT, { base: tambourine ? 0x8a5a2a : 0x2f6f73, roughness: 0.5, strength: 0.8 });
  const held = group([], { at: [0, 0.075, -0.035] });
  if (tambourine) {
    held.add(mesh(torus(0.115, 0.014, Math.PI * 2, 24), glowing, { at: [0, 0.1, 0], scale: [1, 1, 1.8] }));
    for (let i = 0; i < 7; i++) held.add(mesh(cylinder(0.02, 0.02, 0.005, 10), metal(0xb8862f, 0.4), { at: [Math.cos(i * 0.9 + 0.5) * 0.115, 0.1 + Math.sin(i * 0.9 + 0.5) * 0.115, 0], turn: [Math.PI / 2, 0, 0] }));
  } else {
    held.add(mesh(cylinder(0.032, 0.032, 0.15, 14), glowing, { turn: [0, 0, Math.PI / 2] }));
  }
  fig.hands.R.add(held);
  const line = new Line(hits.map((hit) => ({ t: hit.start, d: 0, v: hit.velocity })));
  const near = {};
  const motion = {};
  const seed = ctx.random();
  const feel = groove(seed, "shaker");

  function update(f) {
    fig.neutral(p, 0);
    const a = line.around(f.pos, f.sps, near);
    const m = strike(a.since, a.until, motion, { rest: 0.35, peak: 0.5 + 0.5 * clamp(a.next?.v ?? 0.5) });
    const g = feel.at(f);
    const back = m.lift * f.live;
    // Thrown forward on each hit, drawn back between
    p.R.at.set(-0.24, 1.22 + back * 0.05, 0.36 - back * 0.13);
    p.R.dir.set(0.25, 0.35 + back * 0.5, 1);
    p.R.palm.set(1, 0, 0);
    p.R.grip = 1;
    // The other hand keeps time
    p.L.at.set(0.27, 1.02 + g.beat * 0.03, 0.16);
    p.L.dir.set(-0.2, 0.2, 1);
    p.L.palm.set(-0.4, -0.9, 0);
    p.hips.y -= 0.015 + g.bounce;
    p.hips.x += g.shift;
    p.sway = sway(f, seed, 0.7) * 0.03 + g.sway;
    p.twist = -0.12;
    p.head.pitch = g.nod;
    p.head.yaw = sway(f, seed + 0.4, 0.3) * 0.25;
    p.head.roll = g.sway * 0.5;
    fig.pose(p, f.dt);
    glowing.glow = (a.prev ? flash(a.since, a.prev.v, 0.12) : 0) * f.live;
  }
  return { root, update };
}

/** A percussion part's player. When it has two, the second has the shaker. */
export function createPercussionist(part, index, ctx) {
  const shaken = part.hits.filter((hit) => hit.target === "shake");
  const struck = part.hits.filter((hit) => hit.target !== "shake");
  const shaking = part.players > 1 ? index === 1 : shaken.length > struck.length;
  return shaking ? createShaker(part, shaken, ctx) : createHandDrummer(part, struck, ctx);
}

// ── The orchestra's percussion ──────────────────────────────

// Where things stand round the player: an angle (0 straight ahead, positive
// to the player's left) and how far out
const round = (angle, far, y) => [Math.sin(angle) * far, y, Math.cos(angle) * far];

export function createOrchestraPercussionist(part, index, ctx) {
  const { fig, root, p } = makePlayer(ctx);
  const used = new Set(part.hits.map((hit) => hit.target));
  const things = {};
  const copper = gloss(0x9a4a22, 0.3);
  const chrome = metal(CHROME, 0.4);

  // The timpani: as many kettles as there are notes, up to four, the lowest on the left
  const pitches = [...new Set(part.hits.filter((hit) => hit.target === "timpani").map((hit) => hit.midi))].sort((a, b) => a - b);
  const kettles = Math.min(4, pitches.length);
  const kettleOf = (midi) => Math.min(kettles - 1, Math.floor((pitches.indexOf(midi) / pitches.length) * kettles));
  for (let i = 0; i < kettles; i++) {
    const angle = ((kettles - 1) / 2 - i) * 0.68;
    const r = 0.29 - i * 0.022;
    const [x, , z] = round(angle, 0.86, 0);
    const skin = head();
    const kettle = group([
      mesh(lathe([[0.03, 0], [r * 0.55, 0.03], [r * 0.88, 0.14], [r, 0.3], [r, 0.4]], 28), copper, { at: [0, 0.44, 0] }),
      mesh(cylinder(r * 0.99, r * 0.99, 0.012, 28), skin, { at: [0, 0.842, 0] }),
      mesh(torus(r + 0.004, 0.009), chrome, { at: [0, 0.835, 0], turn: [Math.PI / 2, 0, 0] }),
    ], { at: [x, 0, z] });
    for (let leg = 0; leg < 3; leg++) kettle.add(rod([Math.cos(leg * 2.1) * r * 0.8, 0.62, Math.sin(leg * 2.1) * r * 0.8], [Math.cos(leg * 2.1) * r * 1.05, 0.01, Math.sin(leg * 2.1) * r * 1.05], 0.012, chrome));
    root.add(kettle);
    // Hit a hand's width in from the edge nearest the player
    things[`timpani${i}`] = { at: V(x - Math.sin(angle) * r * 0.62, 0.85, z - Math.cos(angle) * r * 0.62), normal: UPWARDS, skin };
  }
  // The rest go wherever there's room: in front if there are no timpani, or round the sides
  const slots = kettles ? [-1.5, 1.5, -2.2, 2.2] : [0, -0.95, 0.95, -1.9];
  const place = () => slots.shift() ?? 2.6;
  if (used.has("snareDrum") || used.has("tom") || used.has("tomLow")) {
    const angle = place();
    const drums = [["snareDrum", 0.17, 0.14], ["tom", 0.16, 0.2], ["tomLow", 0.19, 0.26]].filter(([name]) => used.has(name));
    drums.forEach(([name, r, deep], i) => {
      const [x, y, z] = round(angle + (i - (drums.length - 1) / 2) * 0.5, 0.62, 0.86);
      const skin = head();
      root.add(mesh(cylinder(r, r, deep, 24), name === "snareDrum" ? chrome : gloss(0x7a2e1c, 0.3), { at: [x, y - deep / 2, z] }), mesh(cylinder(r * 0.98, r * 0.98, 0.01, 24), skin, { at: [x, y, z] }), stand([x, y - deep, z], { legs: 0.2 }));
      things[name] = { at: V(x * 0.9, y + 0.006, z * 0.9), normal: UPWARDS, skin };
    });
  }
  if (used.has("cymbal")) {
    const [x, y, z] = round(place(), 0.66, 1.16);
    const bronze = lit(0xffd9a0, { base: 0x8a6a2a, metalness: 1, roughness: 0.38, strength: 0.9 });
    const plate = group([mesh(lathe([[0.012, 0.035], [0.06, 0.026], [0.09, 0.012], [0.23, 0]], 32), bronze)], { at: [x, y, z] });
    plate.children[0].material.side = 2;
    root.add(plate, stand([x, y, z]));
    things.cymbal = { at: V(x * 0.8, y + 0.012, z * 0.8), normal: UPWARDS, skin: bronze, plate };
  }
  if (used.has("bassDrum")) {
    const angle = place();
    const [x, y, z] = round(angle, 0.92, 1.0);
    const skin = head();
    const inward = V(-Math.sin(angle), 0, -Math.cos(angle));
    const drum = group([
      mesh(cylinder(0.43, 0.43, 0.4, 32), gloss(0x3a1f14, 0.3), { turn: [Math.PI / 2, 0, 0] }),
      mesh(cylinder(0.42, 0.42, 0.012, 32), skin, { at: [0, 0, -0.2], turn: [Math.PI / 2, 0, 0] }),
      mesh(torus(0.435, 0.012), chrome, { at: [0, 0, -0.195] }),
    ], { at: [x, y, z], turn: [0, angle, 0] });
    root.add(drum, rod([x - 0.3 * Math.cos(angle), 0.02, z + 0.3 * Math.sin(angle)], [x, y - 0.42, z], 0.016, chrome), rod([x + 0.3 * Math.cos(angle), 0.02, z - 0.3 * Math.sin(angle)], [x, y - 0.42, z], 0.016, chrome));
    things.bassDrum = { at: V(x, y, z).addScaledVector(inward, 0.21), normal: inward, skin };
  }
  if (used.has("gong")) {
    const angle = place();
    const [x, y, z] = round(angle, 0.95, 1.15);
    const inward = V(-Math.sin(angle), 0, -Math.cos(angle));
    const bronze = lit(0xffd9a0, { base: 0x7a5a22, metalness: 1, roughness: 0.42, strength: 0.9 });
    const plate = group([mesh(cylinder(0.36, 0.36, 0.012, 36), bronze, { turn: [Math.PI / 2, 0, 0] }), mesh(torus(0.36, 0.014), bronze), mesh(sphere(0.06, 14), bronze, { scale: [1, 1, 0.35] })], { at: [x, y, z], turn: [0, angle, 0] });
    const frame = group([rod([-0.46, 0.02, 0], [-0.46, 1.68, 0], 0.016, chrome), rod([0.46, 0.02, 0], [0.46, 1.68, 0], 0.016, chrome), rod([-0.46, 1.66, 0], [0.46, 1.66, 0], 0.016, chrome), rod([-0.46, 0.02, -0.25], [-0.46, 0.02, 0.25], 0.016, chrome), rod([0.46, 0.02, -0.25], [0.46, 0.02, 0.25], 0.016, chrome)], { at: [x, 0, z], turn: [0, angle, 0] });
    root.add(plate, frame);
    things.gong = { at: V(x, y, z).addScaledVector(inward, 0.02), normal: inward, skin: bronze, plate };
  }

  const nameOf = (hit) => (hit.target === "timpani" ? `timpani${kettleOf(hit.midi)}` : hit.target);
  const fallback = Object.values(things)[0] ?? { at: V(0, 0.9, 0.5), normal: UPWARDS };
  const hits = part.hits.map((hit) => ({ t: hit.start, v: hit.velocity, target: things[nameOf(hit)] ?? fallback, target0: nameOf(hit) }));
  const angleOf = (target) => Math.atan2(target.at.x, target.at.z);
  const [left, right] = shareHands(hits, (hand, target) => 0.4 * clamp((hand === 0 ? -1 : 1) * angleOf(target) + 0.3), ctx.sps, { quick: 0.14 });
  const strikers = [left, right].map((events, i) => {
    const side = i === 0 ? 1 : -1;
    const mallet = stick(0.36, { head: 0.021, headColor: 0xe9e2d2, color: 0xd9c39a, thick: 0.0055, grip: 0.09 });
    fig.hands[i === 0 ? "L" : "R"].add(mallet);
    return new Striker({
      hand: i === 0 ? "L" : "R", events, reach: mallet.userData.reach,
      from: (target) => V(target.at.x * 0.2, target.normal.y > 0.5 ? 1.25 : target.at.y + 0.1, target.at.z * 0.2),
      rest: { at: V(side * 0.22, 1.02, 0.22), dir: V(-side * 0.2, -0.2, 1).normalize() },
      swing: 0.9, raise: 0.1, drop: 0.2, peak: 1, restLift: 0.2,
    });
  });
  const lastHit = hitLines(hits.map((hit) => ({ target: hit.target0, start: hit.t, velocity: hit.v })));
  const loud = new Line(hits.map((hit) => ({ t: hit.t, d: 0, v: hit.v })));
  const seed = ctx.random();
  const feel = groove(seed, "orchestra");
  const eyes = V();
  const hit = {};

  function update(f) {
    fig.neutral(p, 0);
    const [L, R] = strikers.map((striker) => striker.play(f, p));
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;
    // Turn to face whatever's being played
    const busy = 2 - L.slack - R.slack;
    const facing = busy > 0.01 ? (Math.atan2(L.tip.x, L.tip.z) * (1 - L.slack) + Math.atan2(R.tip.x, R.tip.z) * (1 - R.slack)) / busy : 0;
    const turn = clamp(facing * 0.8, -1.9, 1.9) * Math.min(1, busy);
    p.turn = turn * 0.75;
    p.twist = turn * 0.25;
    for (const [foot, side] of [[p.footL, 1], [p.footR, -1]]) {
      foot.yaw = side * 0.18 + turn * 0.6;
      foot.at.applyAxisAngle(UPWARDS, turn * 0.6);
    }
    p.lean = 0.08 + level * 0.06;
    p.hips.y -= 0.02 + g.bounce;
    p.sway = sway(f, seed, 0.4) * 0.02 + g.sway;
    eyes.set(Math.sin(facing) * 0.7, 0.9, Math.cos(facing) * 0.7);
    lookAt(p, fig, eyes, { nod: g.nod, weight: 0.7 });
    fig.pose(p, f.dt);
    for (const [name, thing] of Object.entries(things)) {
      lastHit(name, f, hit);
      thing.skin.glow = flash(hit.since, hit.v, thing.plate ? 0.9 : 0.2) * f.live;
      if (thing.plate) thing.plate.rotation.x = wobble(hit.since, hit.v, name === "gong" ? 0.06 : 0.16, name === "gong" ? 0.9 : 2.4, 1.4);
    }
  }
  return { root, update };
}
