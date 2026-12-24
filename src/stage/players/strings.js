// Players of instruments with a neck: guitars, bass guitar, and the violin
// family (a violin, a cello, a double bass, and the string section they make).
//
// The left hand goes where the note is on the neck, as it would on a real
// one: each note is put on a string, at the fret nearest where the hand
// already is. The right hand strums, picks, plucks or bows.
import * as THREE from "three";
import { BLACK, CHROME, V, WOOD, box, clamp, cylinder, gloss, group, hash, lerp, lit, matte, mesh, metal, pipe, rod, slab, smooth, torus } from "../parts.js";
import { Line, chords, idle, loudness, strike } from "../score.js";
import { groove, lookAt, makePlayer, stand, sway } from "./common.js";

// ── The instruments ─────────────────────────────────────────
// Each is built lying on its back: the strings run up +y from the bridge
// (the origin) to the nut, and its front faces +z.

// Half the width of a body along its length: bottom, lower bout, waist, upper bout, top
function bodyOutline(long, below, lower, waist, upper) {
  const half = [[0, 0.3 * lower], [0.035, 0.72 * lower], [0.11, 0.95 * lower], [0.22, lower], [0.36, 0.88 * lower], [0.47, 1.06 * waist], [0.55, waist],
    [0.63, 1.07 * waist], [0.73, 0.93 * upper], [0.82, upper], [0.92, 0.84 * upper], [0.975, 0.5 * upper], [1, 0.22 * upper]];
  const right = half.map(([t, w]) => [w / 2, t * long - below]);
  return [...right, ...right.reverse().map(([x, y]) => [-x, y])];
}

function strings(count, spread, long, high, material, thick = 0.0012) {
  const made = group();
  for (let i = 0; i < count; i++) {
    const x = count > 1 ? (i / (count - 1) - 0.5) * spread : 0;
    made.add(rod([x, 0, high], [x * 0.8, long, high], thick * (1.5 - i / count), material, { sides: 5 }));
  }
  return made;
}

// The head of a guitar or a bass: a paddle with pegs
function headstock(long, wide, pegs, wood) {
  const made = group([mesh(box(wide, long, 0.016, 0.006), wood, { at: [0, long / 2, -0.004] })], { turn: [-0.18, 0, 0] });
  for (let i = 0; i < pegs; i++) {
    const side = i % 2 ? 1 : -1;
    made.add(mesh(cylinder(0.006, 0.006, 0.03, 8), metal(CHROME, 0.3), { at: [side * (wide / 2 + 0.008), long * (0.25 + 0.6 * (Math.floor(i / 2) / Math.max(1, pegs / 2 - 1 || 1))), -0.004], turn: [0, 0, Math.PI / 2] }));
  }
  return made;
}

function guitar(model) {
  const bass = model === "bass";
  const electric = bass || model === "electric";
  const scale = bass ? 0.86 : 0.645;
  const made = group([], { name: model });
  const wire = lit(0xfff1d6, { base: 0x9a9da6, metalness: 1, roughness: 0.35, strength: 0.9 });
  const deep = electric ? 0.045 : 0.1;
  const finish = bass ? gloss(0x1d2b3a, 0.22) : model === "electric" ? gloss(0xb9642a, 0.2) : gloss(model === "nylon" ? WOOD.spruce : 0xc98a4a, 0.3);
  const side = electric ? finish : gloss(model === "nylon" ? WOOD.rosewood : WOOD.walnut, 0.35);
  const outline = electric ? bodyOutline(bass ? 0.5 : 0.44, bass ? 0.14 : 0.13, bass ? 0.34 : 0.33, 0.25, bass ? 0.3 : 0.28) : bodyOutline(0.5, 0.15, 0.39, 0.25, 0.29);
  made.add(mesh(slab(outline, deep, { bevel: electric ? 0.012 : 0.008 }), side, { at: [0, 0, -deep / 2 - 0.004] }));
  // The top: on an acoustic, a lighter wood with a hole in it
  if (!electric) {
    made.add(mesh(slab(outline.map(([x, y]) => [x * 0.985, y * 0.99 + 0.001]), 0.006, { bevel: 0 }), finish, { at: [0, 0, -0.002] }));
    made.add(mesh(cylinder(0.046, 0.046, 0.004, 24), matte(0x0d0c0b), { at: [0, 0.16, 0.002], turn: [Math.PI / 2, 0, 0], shadow: false }));
    made.add(mesh(torus(0.05, 0.004), matte(WOOD.rosewood), { at: [0, 0.16, 0.003], shadow: false }));
    made.add(mesh(box(0.15, 0.03, 0.01, 0.003), matte(WOOD.ebony), { at: [0, 0, 0.004] }));
  } else {
    made.add(mesh(box(bass ? 0.07 : 0.085, 0.03, 0.014, 0.004), metal(CHROME, 0.3), { at: [0, 0, 0.004] }));
    for (const y of bass ? [0.13] : [0.06, 0.16]) made.add(mesh(box(bass ? 0.075 : 0.085, 0.034, 0.012, 0.005), gloss(0x101013, 0.4), { at: [0, y, 0.004] }));
    if (!bass) made.add(mesh(slab(bodyOutline(0.3, 0.02, 0.2, 0.16, 0.18).map(([x, y]) => [x * 0.9 - 0.06, y]), 0.003, { bevel: 0 }), gloss(0xece4d2, 0.4), { at: [0, 0, 0.0015], shadow: false }));
    for (const [x, y] of [[-0.1, -0.05], [-0.12, 0.0]]) made.add(mesh(cylinder(0.011, 0.012, 0.012, 12), metal(CHROME, 0.3), { at: [x, y, 0.008], turn: [Math.PI / 2, 0, 0] }));
  }
  // The neck and its fingerboard
  const joint = electric ? (bass ? 0.3 : 0.26) : 0.3;
  const neckWide = bass ? 0.045 : 0.05;
  made.add(mesh(box(neckWide, scale - joint + 0.02, 0.022, 0.009), electric ? gloss(WOOD.maple, 0.35) : gloss(WOOD.walnut, 0.4), { at: [0, (scale + joint) / 2, -0.008] }));
  made.add(mesh(box(neckWide, scale - joint * 0.55, 0.006, 0.002), matte(WOOD.rosewood, 0.6), { at: [0, (scale + joint * 0.55) / 2, 0.005] }));
  const head = headstock(bass ? 0.2 : 0.17, bass ? 0.075 : 0.07, bass ? 4 : 6, electric ? gloss(WOOD.maple, 0.35) : gloss(WOOD.walnut, 0.4));
  head.position.set(0, scale, -0.006);
  made.add(head);
  const count = bass ? 4 : 6;
  made.add(strings(count, bass ? 0.055 : 0.052, scale, 0.011, wire, bass ? 0.002 : 0.0011));
  return { made, scale, wire, opens: bass ? [28, 33, 38, 43] : [40, 45, 50, 55, 59, 64], spread: bass ? 0.055 : 0.052, frets: bass ? 14 : 15, body: deep };
}

// A violin, a cello or a double bass: the same shape at three sizes
function fiddle(size) {
  const dims = {
    violin: { long: 0.355, below: 0.16, lower: 0.205, waist: 0.112, upper: 0.166, deep: 0.036, scale: 0.325, opens: [55, 62, 69, 76], neck: 0.026 },
    cello: { long: 0.75, below: 0.335, lower: 0.44, waist: 0.24, upper: 0.345, deep: 0.115, scale: 0.69, opens: [36, 43, 50, 57], neck: 0.04 },
    upright: { long: 1.08, below: 0.46, lower: 0.64, waist: 0.37, upper: 0.5, deep: 0.19, scale: 1.0, opens: [28, 33, 38, 43], neck: 0.05 },
  }[size];
  const { long, below, deep, scale } = dims;
  const made = group([], { name: size });
  const wire = lit(0xfff1d6, { base: 0x9a9da6, metalness: 1, roughness: 0.35, strength: 0.9 });
  const varnish = gloss(size === "violin" ? 0xa5521f : size === "cello" ? 0x8a3f1b : 0x7a3a1c, 0.22);
  const outline = bodyOutline(long, below, dims.lower, dims.waist, dims.upper);
  const k = long / 0.355; // how much bigger than a violin
  made.add(mesh(slab(outline, deep, { bevel: Math.min(0.012, deep * 0.25) }), varnish, { at: [0, 0, -deep / 2 - 0.006 * k] }));
  // The f-holes, the bridge and the tailpiece
  for (const side of [-1, 1]) made.add(mesh(box(0.006 * k, 0.07 * k, 0.002, 0.001), matte(0x0d0b0a), { at: [side * 0.04 * k, 0.005 * k, -0.005 * k], turn: [0, 0, side * 0.12], shadow: false }));
  made.add(mesh(box(0.042 * k, 0.004 * k, 0.03 * k, 0.001), matte(0xd9c7a0), { at: [0, 0, 0.008 * k] }));
  made.add(mesh(box(0.03 * k, 0.1 * k, 0.008 * k, 0.003 * k), gloss(WOOD.ebony, 0.4), { at: [0, -0.085 * k, 0.008 * k], turn: [0.06, 0, 0] }));
  if (size === "violin") made.add(mesh(cylinder(0.04, 0.04, 0.012, 16), gloss(WOOD.ebony, 0.4), { at: [0.045, -0.13, 0.008], turn: [Math.PI / 2, 0, 0] }));
  // The fingerboard runs out over the body; the neck ends in a scroll
  const over = long - below; // where the body stops
  made.add(mesh(box(dims.neck * 0.95, scale * 0.82, 0.008 * k, 0.003), gloss(WOOD.ebony, 0.35), { at: [0, scale * 0.59, 0.013 * k], turn: [0.03, 0, 0] }));
  made.add(mesh(box(dims.neck * 0.8, scale - over + 0.02 * k, 0.022 * k, 0.008), varnish, { at: [0, (scale + over) / 2, -0.002 * k] }));
  made.add(mesh(box(dims.neck, 0.07 * k, 0.026 * k, 0.008), varnish, { at: [0, scale + 0.035 * k, -0.008 * k], turn: [-0.2, 0, 0] }));
  made.add(mesh(cylinder(0.014 * k, 0.014 * k, dims.neck * 1.05, 14), varnish, { at: [0, scale + 0.078 * k, -0.02 * k], turn: [0, 0, Math.PI / 2] }));
  for (let i = 0; i < 4; i++) made.add(mesh(cylinder(0.004 * k, 0.005 * k, dims.neck * 2.4, 8), gloss(WOOD.ebony, 0.4), { at: [0, scale + (0.015 + i * 0.014) * k, -0.008 * k], turn: [0, 0, Math.PI / 2] }));
  made.add(strings(4, 0.034 * k, scale, 0.021 * k, wire, 0.0007 * k));
  // A spike to the floor for the big ones
  if (size !== "violin") made.add(rod([0, -below, -deep / 2], [0, -below - (size === "cello" ? 0.3 : 0.14), -deep / 2], 0.006, metal(CHROME, 0.3)));
  return { made, scale, wire, opens: dims.opens, spread: 0.034 * k, frets: size === "violin" ? 12 : 14, body: deep };
}

// A bow, held in the hand: the stick runs along the hand, past the fingers
function bow(long) {
  const made = group([], { at: [0, 0.05, -0.02] });
  made.add(mesh(cylinder(0.003, 0.0045, long, 6), gloss(WOOD.rosewood, 0.3), { at: [0, long / 2 - 0.04, 0] }));
  made.add(mesh(box(0.006, long - 0.03, 0.002), matte(0xe9e4d6), { at: [0, long / 2 - 0.035, -0.012], shadow: false }));
  made.add(mesh(box(0.012, 0.045, 0.018, 0.003), gloss(WOOD.ebony, 0.4), { at: [0, -0.015, -0.007] }));
  made.add(mesh(box(0.008, 0.02, 0.018, 0.002), gloss(WOOD.rosewood, 0.3), { at: [0, long - 0.045, -0.006] }));
  return made;
}

function chair(seat) {
  const made = group();
  const dark = gloss(0x17181d, 0.5);
  made.add(mesh(box(0.42, 0.04, 0.4, 0.012), dark, { at: [0, seat - 0.02, -0.02] }));
  made.add(mesh(box(0.4, 0.3, 0.03, 0.012), dark, { at: [0, seat + 0.33, -0.22], turn: [-0.1, 0, 0] }));
  for (const [x, z] of [[-0.18, -0.19], [0.18, -0.19], [-0.18, 0.15], [0.18, 0.15]]) made.add(rod([x, z < 0 ? seat + 0.2 : seat - 0.03, z], [x, 0.01, z], 0.012, metal(0x8e929b, 0.4)));
  return made;
}

// A music stand, the music on it
function musicStand(at) {
  const made = group([], { at });
  made.add(stand([0, 0.98, 0], { legs: 0.2, thick: 0.009, material: gloss(BLACK, 0.5) }));
  made.add(mesh(box(0.46, 0.3, 0.012, 0.004), gloss(BLACK, 0.5), { at: [0, 1.1, -0.02], turn: [0.3, 0, 0] }));
  made.add(mesh(box(0.4, 0.26, 0.004), matte(0xe6e0d0, 0.9), { at: [0, 1.105, -0.027], turn: [0.3, 0, 0], shadow: false }));
  return made;
}

// ── How each is held ────────────────────────────────────────
// In the player's own space (they face +z, y is measured from the floor for
// somebody of ordinary height): where the bridge is, which way the strings
// run from it, and which way the front of the instrument faces. `hand` is
// where the left wrist sits relative to the note it's stopping, `pluck` is
// how far up the strings the right hand plays.

const HOLD = {
  guitar: { bridge: [-0.2, 1.02, 0.2], along: [0.93, 0.36, 0.07], front: [-0.04, 0.14, 1], hand: [0.0, -0.075, -0.02], pluck: 0.19, elbow: [0.3, -1, -0.5] },
  bass: { bridge: [-0.3, 0.98, 0.2], along: [0.92, 0.39, 0.06], front: [-0.04, 0.14, 1], hand: [0.0, -0.075, -0.02], pluck: 0.13, elbow: [0.3, -1, -0.5] },
  upright: { bridge: [0.2, 0.84, 0.3], along: [0.1, 0.98, -0.17], front: [-0.42, 0.08, 1], hand: [0.075, -0.01, -0.035], pluck: 0.34, bowAt: 0.11, elbow: [1, -0.3, -0.3] },
  cello: { seat: 0.47, bridge: [0.0, 0.6, 0.36], along: [0.27, 0.92, -0.33], front: [-0.16, 0.33, 1], hand: [0.07, 0.0, -0.04], pluck: 0.36, bowAt: 0.09, elbow: [1, -0.25, -0.3] },
  violin: { bridge: [0.155, 1.432, 0.17], along: [0.6, -0.05, 0.8], front: [-0.3, 0.94, 0.06], hand: [0.01, -0.07, 0.0], pluck: 0.3, bowAt: 0.12, elbow: [-0.55, -1, 0.25] },
};

/**
 * Somebody playing `kind` (guitar, bass, upright, cello or violin). `notes` are
 * theirs alone (a section's notes are dealt out before this is called).
 * `how` is how the right hand plays: "strum", "pick", "pluck" or "bow"
 * (a note can say otherwise: a bowed bass plucks a note marked `plucked`).
 */
// (`moves` and `together` are for groove(): whose way of moving to the music
// this is, and a number shared by those who move as one.)
function createNecked(kind, notes, ctx, { model = kind, how = "bow", seat, music = false, moves = kind, together } = {}) {
  const hold = HOLD[kind];
  const sitting = seat ?? hold.seat ?? 0;
  const { fig, root, p, look } = makePlayer(ctx, { seat: sitting });
  const s = look.height;
  const fretted = kind === "guitar" || kind === "bass";
  const carved = ctx.eclipse && !fretted;
  const inst = fretted
    ? (ctx.eclipse ? ctx.eclipse.guitar(model) : guitar(model))
    : (carved ? ctx.eclipse.fiddle(kind) : fiddle(kind));
  // A seated violinist's violin is as much lower as they are
  const drop = kind === "violin" && sitting ? fig.size.hip - 0.012 - (sitting + 0.085 * s) : 0;
  const tall = kind === "violin" || kind === "guitar" || kind === "bass" ? s : 1;
  const bridge = V(hold.bridge[0], hold.bridge[1] * tall - drop, hold.bridge[2]);
  const Y = V(...hold.along).normalize();
  const Z = V(...hold.front).normalize();
  const X = V().crossVectors(Y, Z).normalize();
  Z.crossVectors(X, Y);
  inst.made.position.copy(bridge);
  inst.made.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  // What goes from side to side with the player when they sway
  const carried = group([inst.made]);
  root.add(carried);
  if (sitting) root.add(chair(sitting));
  if (music) {
    const desk = musicStand([-0.3, 0, 0.75]);
    if (ctx.eclipse) desk.scale.set(0.86, 0.84, 1);
    root.add(desk);
  }
  // A point on the instrument, in the player's space
  const on = (x, y, z, out = V()) => out.copy(bridge).addScaledVector(X, x).addScaledVector(Y, y).addScaledVector(Z, z);

  const pinned = carved && kind !== "violin";
  if (pinned) {
    // Make the endpin exactly long enough to touch the floor at this tilt.
    const z = -inst.deep / 2;
    const end = -(bridge.y + Z.y * z) / Y.y;
    inst.made.add(rod([0, -inst.below + 0.01, z], [0, end, z], 0.007, metal(CHROME)));
    inst.made.add(mesh(cylinder(0.012, 0.017, 0.021, 12), matte(BLACK), { at: [0, end + 0.01, z] }));
  }

  // A strap over the shoulder, for the ones that hang from it
  if (fretted) {
    const tail = on(0, -0.14, -inst.body / 2);
    const heel = on(0, 0.3, -inst.body);
    carried.add(mesh(pipe([heel, V(0.17, 1.44 * s, 0.03), V(0.02, 1.27 * s, -0.14), V(-0.2, 1.05 * s, -0.1), tail], 0.012, { steps: 8, sides: 6 }), matte(0x17181d, 0.9), { shadow: false }));
  }

  // ── The left hand: where each note is on the neck ──
  const events = chords(notes, ctx.sps);
  let handFret = 3;
  const stops = events.map((chord) => {
    // The lowest note of a chord decides where the hand goes
    let midi = Math.min(...chord.notes.map((note) => note.midi));
    while (midi < inst.opens[0]) midi += 12;
    let best = null;
    inst.opens.forEach((open, string) => {
      const fret = midi - open;
      if (fret < 0 || fret > inst.frets + 7) return;
      const cost = Math.abs(fret - handFret) + (fret > inst.frets ? 6 : 0) + (fret === 0 ? 1.5 : 0);
      if (!best || cost < best.cost) best = { fret, string, cost };
    });
    best ??= { fret: 12, string: inst.opens.length - 1 };
    if (best.fret > 0) handFret = best.fret;
    // An open string leaves the hand where it was
    const fret = best.fret || handFret;
    // Eclipse measures the vibrating string from the bridge. Keep the
    // original Band's choreography, which measured from the other end.
    const length = 2 ** (-(fret - (carved ? 0 : 0.4)) / 12);
    const y = inst.scale * (ctx.eclipse ? length : 1 - length);
    return { t: chord.t, d: chord.d, v: chord.v, y, x: (best.string / (inst.opens.length - 1) - 0.5) * inst.spread * 0.8, many: chord.notes.length };
  });
  const left = new Line(stops);

  // ── The right hand ──
  // Each stroke goes the other way from the last: down, up, down
  const strokes = events.map((chord, i) => {
    const plucked = how !== "bow" || chord.notes.some((note) => note.from?.plucked);
    const seconds = chord.d * ctx.sps;
    return { t: chord.t, d: chord.d, v: chord.v, way: i % 2 ? -1 : 1, many: chord.notes.length, plucked, short: chord.notes.some((note) => note.from?.short) || seconds < 0.16, span: clamp(seconds * 0.6, 0.1, 0.72) };
  });
  // A strummed chord on the beat goes down, off the beat up, like a real right hand
  if (how === "strum") for (const stroke of strokes) stroke.way = Math.round(stroke.t) % 2 ? -1 : 1;
  const right = new Line(strokes);
  const bows = how === "bow" || notes.some((note) => note.from?.bowed);
  const bowLong = kind === "violin" ? 0.62 : 0.6;
  const stickOfBow = bows ? (carved ? ctx.eclipse.bow : bow)(bowLong) : null;
  if (stickOfBow) fig.hands.R.add(stickOfBow);
  // The bow crosses the strings: across the instrument, its tip to the player's left
  const B = V().copy(X).multiplyScalar(X.x >= 0 ? 1 : -1);
  if (kind === "violin") B.addScaledVector(Y, -0.12).normalize();
  const bowAt = hold.bowAt ?? 0.1;
  const contact = on(0, inst.scale * bowAt, carved ? inst.height(bowAt) + 0.036 : (kind === "violin" ? 0.03 : 0.035 * (inst.scale / 0.325) * 0.6) + 0.012);
  const pluckAt = on(0, inst.scale * hold.pluck, carved ? inst.height(hold.pluck) : 0.02 + (kind === "upright" || kind === "cello" ? 0.04 : 0));
  const across = V().copy(X).multiplyScalar(X.y <= 0 ? 1 : -1); // across the strings, downwards
  if (kind === "upright" || kind === "cello") across.copy(B).negate();

  const nearL = {};
  const nearR = {};
  const motion = {};
  const loud = new Line(events);
  const seed = ctx.random();
  const feel = groove(seed, moves, together ?? seed);
  const tmp = V();
  const eyes = V();
  const handOff = V(...hold.hand);
  const elbow = V(...hold.elbow);
  const atEase = carved ? B.clone().addScaledVector(Y, 0.15).normalize() : V(0.35, 0.75, 0.3);
  const standing = !sitting;
  let bowU = 0.4;

  // Where along the bow the strings are: 0 at the hand, 1 at the tip
  function bowing(f, a) {
    const stroke = a.prev;
    if (!stroke) return 0.3;
    const at = (f.pos - stroke.t) / Math.max(stroke.d, 0.01);
    const centre = 0.44;
    const from = centre - (stroke.way * stroke.span) / 2;
    const to = centre + (stroke.way * stroke.span) / 2;
    let u = lerp(from, to, smooth(clamp(at)));
    // After it, get ready for the next: its start is the other end of its own stroke
    if (at >= 1 && a.next) {
      const begin = centre - (a.next.way * a.next.span) / 2;
      u = lerp(to, begin, smooth(a.since - stroke.d * f.sps, 0, Math.min(0.12, Math.max(0.02, a.until + a.since - stroke.d * f.sps))));
    }
    return u;
  }

  function update(f) {
    fig.neutral(p, sitting);
    const g = feel.at(f);
    const level = loudness(loud, f.pos, f.sps) * f.live;

    // The body: standing players move with the beat, sitting ones lean into the bow
    if (standing) {
      p.hips.y -= 0.012 * (0.5 + f.live) + g.bounce;
      p.sway = sway(f, seed, 0.5) * 0.02 + g.sway;
      p.lean = kind === "upright" ? 0.1 + (bows ? 0.1 : 0) : 0.03 + level * 0.03;
      p.hips.z = kind === "upright" ? -0.08 : -0.02;
      p.hips.x = (kind === "upright" ? -0.12 : 0) + g.shift;
      p.turn = kind === "upright" ? 0.35 : kind === "violin" ? -0.25 : 0;
      if (pinned) {
        p.lean = 0.18 + level * 0.04;
        p.hips.x += 0.045;
        p.footR.at.x = -0.25;
      }
    } else {
      p.lean = 0.06 + level * 0.04;
      p.sway = sway(f, seed, 0.45) * 0.02 + g.sway;
      p.turn = kind === "violin" ? -0.2 : 0;
    }

    // Left hand
    const l = left.around(f.pos, f.sps, nearL);
    const m = strike(l.since, l.until, motion, {});
    const yPrev = l.prev?.y ?? l.next?.y ?? inst.scale * 0.2;
    const yNext = l.next?.y ?? yPrev;
    const y = lerp(yPrev, yNext, l.prev && l.next ? m.move : 0);
    on((l.prev ?? l.next)?.x ?? 0, y, carved ? inst.height(y / inst.scale) : 0.012, tmp);
    if (pinned) {
      p.L.at.copy(tmp).addScaledVector(X, 0.092).addScaledVector(Z, 0.018).addScaledVector(Y, -0.055);
      p.L.dir.copy(X).negate().addScaledVector(Y, 0.45).addScaledVector(Z, 0.23);
      p.L.palm.copy(Z).negate();
      p.L.grip = 0.66;
    } else {
      p.L.at.copy(tmp).add(handOff);
      p.L.dir.copy(handOff).negate().addScaledVector(Y, -0.15).normalize();
      p.L.palm.copy(p.L.dir);
      p.L.dir.addScaledVector(Z, 0.9).addScaledVector(Y, 0.2);
      p.L.grip = 0.75;
    }
    p.L.elbow = elbow;

    // Right hand
    const r = right.around(f.pos, f.sps, nearR);
    const stroke = r.prev;
    const slack = stroke || r.next ? Math.max(1 - f.live, idle(stroke ? r.since - stroke.d * f.sps : Infinity, r.until, 1.4, 1.2)) : 1;
    const plucking = !bows || (r.until < r.since ? r.next : stroke)?.plucked;
    if (bows && !plucking) {
      bowU = bowing(f, r);
      // Short notes bounce the bow off the string
      const hop = stroke?.short || r.next?.short ? strike(Math.max(0, r.since), r.until, motion, { rest: 0.5, peak: 0.6 }).lift * 0.035 : 0;
      p.R.at.copy(contact).addScaledVector(B, -(0.05 + bowU * (bowLong - 0.08))).addScaledVector(Z, hop + slack * 0.05);
      p.R.dir.copy(B);
      p.R.palm.copy(Z).negate().addScaledVector(B, 0.2);
      p.R.grip = 0.86;
      // The bow comes off the strings and the arm drops in a long rest
      if (slack > 0) {
        if (carved) tmp.copy(contact).addScaledVector(B, -0.3).addScaledVector(Z, 0.036);
        else tmp.set(-0.3, (sitting ? sitting + 0.28 : fig.size.hip + 0.1), 0.3);
        p.R.at.lerp(tmp, smooth(slack));
        p.R.dir.lerp(atEase, smooth(slack)).normalize();
      }
    } else {
      // Strumming and picking: across the strings and back; plucking: a pull to one side
      const wide = how === "strum" ? 0.05 : kind === "upright" ? 0.035 : 0.014;
      const reach = (stroke?.many ?? 1) >= 3 || how === "strum" ? wide : wide * 0.5;
      let sweep = 0;
      if (stroke || r.next) {
        const half = Math.min(0.05, Math.max(0.012, (r.since + r.until) / 3));
        if (r.until < half && r.next) sweep = -r.next.way * (1 - smooth(half - r.until, 0, half) * 0.999);
        else if (stroke && r.since < half) sweep = stroke.way * smooth(r.since, -half, half) * 2 - stroke.way;
        else if (stroke) sweep = lerp(stroke.way, r.next ? -r.next.way : stroke.way, smooth(r.since, half, Math.max(half * 1.5, r.since + r.until - half)));
      }
      const off = sweep * reach * (1 - slack);
      p.R.palm.copy(Z).negate();
      if (pinned) {
        // Approach the strings from outside the bout with the fingertips.
        p.R.at.copy(pluckAt).addScaledVector(X, off - 0.125).addScaledVector(Z, 0.047).addScaledVector(Y, 0.05);
        p.R.dir.copy(X).addScaledVector(Y, -0.38);
        p.R.grip = 0.46;
      } else {
        p.R.at.copy(pluckAt).addScaledVector(across, off - 0.075).addScaledVector(Z, 0.035 + (bows ? 0.03 : 0));
        p.R.dir.copy(across).addScaledVector(Y, 0.35).addScaledVector(Z, -0.25).normalize();
        p.R.grip = 0.55;
      }
      if (bows) p.R.dir.copy(B).addScaledVector(Y, 0.8).normalize(); // the bow, held out of the way
    }

    // Looking at the left hand, mostly, and nodding along
    eyes.copy(p.L.at).lerp(pluckAt, kind === "violin" ? 0.2 : 0.45);
    lookAt(p, fig, eyes, { nod: g.nod, weight: kind === "violin" ? 0.6 : 0.8 });
    if (kind === "violin") {
      p.head.roll = -0.22;
      p.head.yaw += 0.35;
    }
    p.head.roll += g.sway * 0.5;
    // The instrument goes where the body goes, and the hands with it
    const carry = pinned ? 0 : g.sway * (standing ? 0.85 : 0.35);
    carried.position.x = carry;
    p.L.at.x += carry;
    p.R.at.x += carry;
    if (sitting) {
      // Feet flat, knees apart (a cello stands between them)
      const apart = kind === "cello" ? 0.3 : 0.17;
      p.footL.at.set(apart, fig.size.ankle, 0.36);
      p.footR.at.set(-apart, fig.size.ankle, 0.36);
      p.footL.splay = p.footR.splay = kind === "cello" ? 0.7 : 0.3;
      p.footL.yaw = kind === "cello" ? 0.5 : 0.1;
      p.footR.yaw = kind === "cello" ? -0.5 : -0.1;
    }
    fig.pose(p, f.dt);
    inst.wire.glow = Math.min(1, level * 1.2);
  }

  return { root, update };
}

// ── The parts ───────────────────────────────────────────────

export function createGuitarist(part, index, ctx) {
  // Mostly chords is strumming; mostly single notes is picking
  const thick = part.notes.length / Math.max(1, chords(part.notes, ctx.sps).length);
  return createNecked("guitar", part.notes, ctx, { model: part.model, how: thick > 1.8 ? "strum" : "pick", moves: part });
}

export const createBassist = (part, index, ctx) => createNecked("bass", part.notes, ctx, { model: "bass", how: "pick" });

export function createUpright(part, index, ctx) {
  const bowed = part.tracks.some((track) => track.bowed) && !part.plucked;
  return createNecked("upright", part.notes, ctx, { how: bowed || part.tracks.every((track) => track.bowed) ? "bow" : "pluck" });
}

export const createViolinist = (part, index, ctx) => createNecked("violin", part.notes, ctx, { how: "bow" });
export const createCellist = (part, index, ctx) => createNecked("cello", part.notes, ctx, { how: "bow" });

// A section's notes, dealt out: of each chord the first player takes the top
// note, the last the bottom, and anybody between takes what's between.
const dealt = new WeakMap();
function deal(part, sps) {
  if (!dealt.has(part)) {
    const voices = [...Array(part.players)].map(() => []);
    for (const chord of chords(part.notes, sps)) {
      const notes = [...chord.notes].sort((a, b) => b.midi - a.midi);
      voices.forEach((voice, i) => {
        const pick = part.players === 1 ? 0 : Math.round((i / (part.players - 1)) * (notes.length - 1));
        voice.push(notes[pick]);
      });
    }
    dealt.set(part, voices);
  }
  return dealt.get(part);
}

/** One of a string section: violins, with a cello at the bottom. */
export function createSectionPlayer(part, index, ctx) {
  const notes = deal(part, ctx.sps)[index];
  const cello = part.players > 1 && index === part.players - 1;
  const how = part.tracks.every((track) => track.plucked) ? "pluck" : "bow";
  return createNecked(cello ? "cello" : "violin", notes, ctx, { how, seat: 0.47, music: true, moves: "strings", together: hash(part.id) });
}

export { deal };
