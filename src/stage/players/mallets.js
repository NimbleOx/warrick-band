// Players of things with a bar for every note: marimba, vibraphone, xylophone,
// glockenspiel, tubular bells, and a kalimba.
//
// Every bar is there, and the one that's hit lights up. The player holds a
// mallet in each hand, walks along the instrument to where the notes are, and
// the mallets land on the right bars at the right moments.
import * as THREE from "three";
import { ACCENT, BLACK, CHROME, SILVER, V, WOOD, box, clamp, cylinder, gloss, group, lerp, lit, matte, mesh, metal, rod, sphere } from "../parts.js";
import { Line, Sounding, loudness, shareHands } from "../score.js";
import { Striker, flash, groove, lookAt, makePlayer, stick, sway } from "./common.js";

const isBlack = (midi) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
const UPWARDS = V(0, 1, 0);

const BARS = {
  marimba: { lo: 36, hi: 96, wide: 0.046, long: [0.4, 0.19], thick: 0.022, high: 0.9, bar: () => gloss(0x5a2616, 0.45), tubes: [0.62, 0.1], tube: () => metal(0x9a7a3a, 0.5), head: 0x8a2f3a },
  vibraphone: { lo: 53, hi: 89, wide: 0.052, long: [0.33, 0.2], thick: 0.013, high: 0.88, bar: () => metal(0x7d7050, 0.62), tubes: [0.5, 0.16], tube: () => metal(0x8e929b, 0.45), head: 0x2f6f73 },
  xylophone: { lo: 65, hi: 108, wide: 0.038, long: [0.3, 0.14], thick: 0.02, high: 0.88, bar: () => gloss(0x7a3d1f, 0.45), tubes: [0.3, 0.06], tube: () => metal(0x8e929b, 0.45), head: 0xe8dcc6 },
  glockenspiel: { lo: 79, hi: 108, wide: 0.03, long: [0.19, 0.09], thick: 0.01, high: 0.96, bar: () => metal(0x7d828b, 0.6), head: 0xd9a441 },
};

// The bars of a keyboard of them, the low notes on the player's left (+x), the
// naturals nearest the player. Returns { made, spot(midi), light(list), wide }.
function barsOf(spec, eclipse) {
  const made = group([], { name: "bars" });
  const { lo, hi, wide, thick, high } = spec;
  const naturals = [];
  for (let midi = lo; midi <= hi; midi++) if (!isBlack(midi)) naturals.push(midi);
  const total = naturals.length * wide;
  const x = new Map();
  naturals.forEach((midi, i) => x.set(midi, total / 2 - (i + 0.5) * wide));
  for (let midi = lo; midi <= hi; midi++) if (isBlack(midi)) x.set(midi, ((x.get(midi - 1) ?? total / 2) + (x.get(midi + 1) ?? -total / 2)) / 2);
  const count = hi - lo + 1;
  const near = 0.34 + spec.long[0] / 2; // the middle of the front row
  const far = near + (spec.long[0] + spec.long[1]) / 4 + 0.13;
  const spots = new Map();
  const concert = eclipse && spec === BARS.vibraphone ? eclipse.vibraphone(spec, total, near, far) : null;
  const cube = concert?.barShape ?? new THREE.BoxGeometry(1, 1, 1);
  const bars = new THREE.InstancedMesh(cube, concert?.bar ?? spec.bar(), count);
  const tubes = spec.tubes ? new THREE.InstancedMesh(concert?.tubeShape ?? new THREE.CylinderGeometry(0.5, 0.5, 1, 10), concert?.tube ?? spec.tube(), count) : null;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let midi = lo; midi <= hi; midi++) {
    const t = (midi - lo) / (count - 1);
    const long = lerp(spec.long[0], spec.long[1], t);
    const black = isBlack(midi);
    const z = black ? far : near;
    const y = high + (black ? 0.028 : 0);
    const size = V(wide * (black ? 0.8 : 0.86), thick, long);
    bars.setMatrixAt(midi - lo, m.compose(V(x.get(midi), y - thick / 2, z), q, size));
    if (tubes) {
      const deep = lerp(spec.tubes[0], spec.tubes[1], t ** 0.7);
      tubes.setMatrixAt(midi - lo, m.compose(V(x.get(midi), y - thick - 0.03 - deep / 2, z), q, V(wide * 0.8, deep, wide * 0.8)));
    }
    // A black bar is hit on the end nearest the player
    spots.set(midi, { at: V(x.get(midi), y, black ? z - long * 0.3 : z), normal: UPWARDS, size, middle: V(x.get(midi), y - thick / 2, z) });
  }
  for (const each of [bars, tubes]) {
    if (!each) continue;
    each.castShadow = each.receiveShadow = true;
    made.add(each);
  }
  if (concert) made.add(concert.frame);
  else addFrame(made, spec, total, near, far);

  const lamps = [...Array(8)].map(() => {
    const lamp = mesh(cube, lit(ACCENT, { base: 0xf2a65a, strength: 5 }), { shadow: false, receive: false });
    lamp.visible = false;
    made.add(lamp);
    return lamp;
  });
  const fold = (midi) => {
    midi = Math.round(midi);
    while (midi < lo) midi += 12;
    while (midi > hi) midi -= 12;
    return midi;
  };
  return {
    made, wide: total,
    spot: (midi) => spots.get(fold(midi)),
    light(list) {
      lamps.forEach((lamp, i) => {
        const on = list[i];
        lamp.visible = Boolean(on);
        if (!on) return;
        const spot = spots.get(fold(on[0]));
        lamp.position.copy(spot.middle);
        lamp.position.y += 0.002;
        lamp.scale.copy(spot.size).multiplyScalar(1.02);
        lamp.material.glow = on[1];
      });
    },
  };
}

// A rail under each end of each row, ends, and legs on wheels.
function addFrame(made, spec, total, near, far) {
  const { high, thick } = spec;
  const dark = gloss(BLACK, 0.5);
  const edge = total / 2 + 0.05;
  for (const [z, shift] of [[near, 0], [far, 0.028]]) {
    for (const side of [-1, 1]) {
      made.add(rod([edge, high - thick - 0.012 + shift, z + side * spec.long[0] * 0.3], [-edge, high - thick - 0.012 + shift, z + side * spec.long[1] * 0.3], 0.011, dark, { sides: 6 }));
    }
  }
  const back = far + spec.long[0] / 2 + 0.03;
  const front = near - spec.long[0] / 2 - 0.03;
  for (const side of [-1, 1]) {
    const wideEnd = side > 0 ? 1 : spec.long[1] / spec.long[0] + 0.15;
    const mid = (front + back) / 2;
    const half = ((back - front) / 2) * Math.min(1, wideEnd);
    made.add(mesh(box(0.035, 0.07, half * 2, 0.008), dark, { at: [side * edge, high - 0.05, mid] }));
    for (const z of [mid - half + 0.03, mid + half - 0.03]) {
      made.add(rod([side * edge, high - 0.08, z], [side * edge, 0.07, z], 0.014, metal(CHROME, 0.4)));
      made.add(mesh(sphere(0.035, 10), dark, { at: [side * edge, 0.035, z] }));
    }
  }
  made.add(rod([edge, 0.3, (front + back) / 2], [-edge, 0.3, (front + back) / 2], 0.012, metal(CHROME, 0.4)));
}

// Tubular bells: a rack of tubes, hit on the top with a hammer
function chimesOf() {
  const made = group([], { name: "chimes" });
  const lo = 60;
  const hi = 77;
  const spots = new Map();
  const top = 1.62;
  const tubes = [];
  for (let midi = lo; midi <= hi; midi++) {
    const black = isBlack(midi);
    const i = midi - lo;
    const x = 0.5 - (i / (hi - lo)) * 1.0;
    const z = black ? 0.58 : 0.5;
    const long = lerp(1.45, 0.92, i / (hi - lo));
    const tube = mesh(cylinder(0.017, 0.017, long, 12), lit(ACCENT, { base: 0x8a6a2a, metalness: 1, roughness: 0.4, strength: 1.6 }), { at: [x, top - long / 2 + (black ? 0.06 : 0), z] });
    made.add(tube);
    tubes[i] = tube;
    spots.set(midi, { at: V(x, top - 0.03 + (black ? 0.06 : 0), z - 0.02), normal: V(0, 0.25, -1).normalize(), tube });
  }
  // The rack they hang in
  const dark = metal(CHROME, 0.4);
  for (const x of [-0.6, 0.6]) {
    made.add(rod([x, 0.03, 0.54], [x, top + 0.14, 0.54], 0.016, dark));
    made.add(rod([x, 0.03, 0.3], [x, 0.03, 0.8], 0.016, dark));
  }
  made.add(rod([-0.6, top + 0.12, 0.54], [0.6, top + 0.12, 0.54], 0.014, dark), rod([-0.6, 0.5, 0.54], [0.6, 0.5, 0.54], 0.012, dark));
  const fold = (midi) => {
    midi = Math.round(midi);
    while (midi < lo) midi += 12;
    while (midi > hi) midi -= 12;
    return midi;
  };
  return {
    made, wide: 1.0, high: true,
    spot: (midi) => spots.get(fold(midi)),
    light(list) {
      for (const tube of tubes) tube.material.glow = 0;
      for (const [midi, level] of list) spots.get(fold(midi)).tube.material.glow = level;
    },
  };
}

function createBarsPlayer(part, index, ctx) {
  const spec = BARS[part.model] ?? BARS.marimba;
  const inst = part.model === "chimes" ? chimesOf() : barsOf(spec, ctx.eclipse);
  const { fig, root, p } = makePlayer(ctx);
  root.add(inst.made);

  // Which mallet plays what: the left takes the low side, quick notes go hand to hand
  const hits = part.notes.map((note) => ({ t: note.start, v: note.velocity, target: inst.spot(note.midi) }));
  const half = inst.wide / 2;
  const [left, right] = shareHands(hits, (hand, target) => 0.35 * clamp(((hand === 0 ? -1 : 1) * target.at.x) / half + 0.15), ctx.sps, { quick: 0.16 });
  const yarn = spec.head ?? 0xe8dcc6;
  const strikers = [left, right].map((events, i) => {
    const side = i === 0 ? 1 : -1;
    const mallet = inst.high ? stick(0.3, { head: 0.022, headColor: 0xd9c7a0, thick: 0.008, grip: 0.08 }) : stick(0.4, { head: 0.017, headColor: yarn, color: 0xd9c39a, thick: 0.004, grip: 0.1 });
    fig.hands[i === 0 ? "L" : "R"].add(mallet);
    return new Striker({
      hand: i === 0 ? "L" : "R", events, reach: mallet.userData.reach,
      // The mallet points away from the player wherever the bar is: the player goes to it
      from: (target) => V(target.at.x + side * 0.13, target.at.y + (inst.high ? -0.12 : 0.34), target.at.z - 0.6),
      rest: { at: V(side * 0.2, inst.high ? 1.15 : spec.high + 0.16, 0.2), dir: V(-side * 0.25, -0.15, 1).normalize() },
      swing: 0.8, raise: 0.09, drop: inst.high ? 0 : 0.25, peak: 0.9, restLift: 0.2,
    });
  });
  const sounding = new Sounding(part.notes, 0.45 / ctx.sps);
  const loud = new Line(part.notes.map((note) => ({ t: note.start, d: 0, v: note.velocity })));
  const seed = ctx.random();
  const feel = groove(seed, part);
  const on = [];
  const eyes = V();
  const reach = half - 0.25;

  function update(f) {
    fig.neutral(p, 0);
    const [L, R] = strikers.map((striker) => striker.play(f, p));
    // Stand where the mallets are
    const busy = 2 - L.slack - R.slack;
    const middle = busy > 0.01 ? (L.tip.x * (1 - L.slack) + R.tip.x * (1 - R.slack)) / busy : 0;
    const x = clamp(middle * 0.9, -reach, reach) * Math.min(1, busy);
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;
    p.hips.x = x + g.shift;
    p.hips.y -= 0.02 + g.bounce;
    p.lean = inst.high ? 0.02 : 0.16 + level * 0.05;
    p.sway = sway(f, seed, 0.5) * 0.02 + g.sway;
    p.footL.at.x += x;
    p.footR.at.x += x;
    // A step wider when the hands are far apart
    const apart = clamp(Math.abs(L.tip.x - R.tip.x) * 0.25, 0, 0.12);
    p.footL.at.x += apart;
    p.footR.at.x -= apart;
    eyes.set(middle, inst.high ? 1.5 : spec.high, 0.45);
    lookAt(p, fig, eyes, { nod: g.nod });
    p.head.yaw -= Math.atan2(x, 1) * 0.5;
    p.head.roll += g.sway * 0.5;
    fig.pose(p, f.dt);

    on.length = 0;
    sounding.each(f.pos, (note, age) => {
      if (f.live > 0.4 && on.length < 8) on.push([note.midi, clamp(0.4 + 0.6 * note.velocity) * Math.exp((-age * f.sps) / 0.3)]);
    });
    inst.light(on);
  }

  return { root, update };
}

// A kalimba: a box of metal tongues held in both hands and played with the thumbs
function createKalimbaPlayer(part, index, ctx) {
  const { fig, root, p, look } = makePlayer(ctx);
  const s = look.height;
  const made = group([], { at: [0, 1.17 * s, 0.3], turn: [0.9, 0, 0] });
  made.add(mesh(box(0.14, 0.035, 0.18, 0.008), gloss(WOOD.maple, 0.4)));
  made.add(mesh(cylinder(0.022, 0.022, 0.004, 16), matte(0x120d0a), { at: [0, 0.018, 0.03], shadow: false }));
  made.add(mesh(box(0.125, 0.008, 0.012, 0.002), metal(SILVER, 0.4), { at: [0, 0.024, -0.04] }));
  const tines = [...Array(13)].map((_, i) => {
    const long = 0.1 - Math.abs(i - 6) * 0.007;
    const tine = mesh(box(0.0065, 0.002, long), lit(ACCENT, { base: 0x9da2ab, metalness: 1, roughness: 0.35, strength: 3 }), { at: [(i - 6) * 0.0095, 0.03, -0.045 + long / 2], shadow: false });
    made.add(tine);
    return tine;
  });
  root.add(made);
  const line = new Line(part.notes.map((note) => ({ t: note.start, d: 0, v: note.velocity, midi: note.midi })));
  const sounding = new Sounding(part.notes, 0.4 / ctx.sps);
  // A kalimba's notes go out from the middle, left and right by turns
  const tineOf = (midi) => {
    const step = ((Math.round(midi) % 12) + 12) % 12;
    return clamp(6 + (step % 2 ? 1 : -1) * Math.ceil(step / 2), 0, 12);
  };
  const near = {};
  const seed = ctx.random();
  const feel = groove(seed, "kalimba");
  const eyes = V(0, 1.17 * s, 0.3);

  function update(f) {
    fig.neutral(p, 0);
    const a = line.around(f.pos, f.sps, near);
    const hit = a.prev ? flash(a.since, a.prev.v, 0.09) * f.live : 0;
    const side = a.prev && tineOf(a.prev.midi) > 6 ? "R" : "L";
    const g = feel.at(f);
    for (const [name, x] of [["L", 1], ["R", -1]]) {
      const hand = p[name];
      const mine = name === side ? hit : 0;
      hand.at.set(x * 0.1, 1.12 * s - mine * 0.006, 0.2);
      hand.dir.set(-x * 0.55, 0.45, 0.7);
      hand.palm.set(-x * 0.8, 0.3, -0.3);
      hand.grip = 0.55 + mine * 0.3;
    }
    p.lean = 0.05;
    p.sway = sway(f, seed, 0.5) * 0.03 + g.sway;
    p.hips.y -= g.bounce;
    p.hips.x += g.shift;
    lookAt(p, fig, eyes, { nod: g.nod });
    p.head.roll += g.sway * 0.5;
    fig.pose(p, f.dt);
    for (const tine of tines) tine.material.glow = 0;
    sounding.each(f.pos, (note, age) => {
      const tine = tines[tineOf(note.midi)];
      tine.material.glow = Math.max(tine.material.emissiveIntensity / 3, f.live * clamp(0.4 + 0.6 * note.velocity) * Math.exp((-age * f.sps) / 0.25));
    });
  }

  return { root, update };
}

export const createMalletPlayer = (part, index, ctx) => (part.model === "kalimba" ? createKalimbaPlayer : createBarsPlayer)(part, index, ctx);
